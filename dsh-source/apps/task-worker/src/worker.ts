// 平台任务 Worker（19 工单）——独立进程，跑在 dsh-source 工作区
// 可靠性批：崩溃重试（BullMQ attempts+backoff）、超时、人工取消（含运行中）、
// 同用户串行（per-user 链）、孤儿任务回收（启动+周期扫描）
import { Worker, type Job } from 'bullmq'
import pg from 'pg'
import { DeepSeekHarness, type RunResult } from '@deepseek-ai/dsh-sdk-client'
import { lookupSecret } from '@deepseek-ai/dsh-credentials-pg'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolveDshSessionId } from './resolve-session-id.js'
import {
  ensureSessionWorkspace,
  resolveSessionRoot,
  resolveWorkspacesParent,
} from './workspace.js'
import { assertHostFlockAddon } from './flock-addon.js'
import { firstNonEmpty, officialModelOf, pickRuntimeRoute } from './runtime-route.js'
import { promptOnSessionUntilQuiet } from './session-open.js'
import { inquiryFromRequest, waitForInquiryAnswer, type TaskProgress } from './inquiry.js'
import { ProgressTracker } from './task-progress.js'
import { loadPlatformEnv } from './platform-env.js'
import { ensureSdkProfilePlugins, workerDshHome } from './profile-plugins.js'

loadPlatformEnv(import.meta.url)
ensureSdkProfilePlugins(workerDshHome())
assertHostFlockAddon()

const REDIS_URL = process.env.CP_REDIS_URL ?? 'redis://127.0.0.1:6379'
const DATABASE_URL =
  process.env.DATABASE_URL ??
  process.env.PG_DSN ??
  'postgres://adaptix:adaptix_password@127.0.0.1:5432/control_plane'
const pool = new pg.Pool({ connectionString: DATABASE_URL })

const cfg = {
  attempts: Number(process.env.CP_TASK_ATTEMPTS ?? 3),
  backoffMs: Number(process.env.CP_TASK_BACKOFF_MS ?? 3000),
  timeoutMs: Number(process.env.CP_TASK_TIMEOUT_MS ?? 5 * 60 * 1000),
  concurrency: Number(process.env.CP_WORKER_CONCURRENCY ?? 2),
  orphanGraceMs: Number(process.env.CP_ORPHAN_GRACE_MS ?? 10 * 60 * 1000),
  cancelPollMs: Number(process.env.CP_CANCEL_POLL_MS ?? 3000),
}
const requestedModel = process.env.DSH_MODEL ?? process.env.DS_API_MODEL ?? 'cloud/deepseek'
const officialModel = officialModelOf(requestedModel, process.env.DS_API_MODEL)
const sessionRoot = resolveSessionRoot(import.meta.url, process.env.DSH_SESSION_ROOT)
mkdirSync(sessionRoot, { recursive: true })
const workspacesParent = resolveWorkspacesParent(sessionRoot, process.env.DSH_CWD)
const runtime = {
  dshBin: process.env.CP_RUNTIME_BIN,
  cordis: process.env.CP_RUNTIME_CORDIS ?? fileURLToPath(new URL('../worker.cordis.yml', import.meta.url)),
  requestedModel,
  officialModel,
  sessionRoot,
  workspacesParent,
  gatewayBaseURL: process.env.GATEWAY_BASE_URL ?? 'http://127.0.0.1:4001/v1',
  deepseekBaseURL: process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com',
}

/** D20: vault first, then process env. Re-resolved per task for MCP child env. */
async function resolveRef(ref: string): Promise<string> {
  const master = process.env.SECRETS_MASTER_KEY || process.env.CP_JWT_SECRET || ''
  if (master) {
    try {
      const value = await lookupSecret(pool, master, ref)
      if (value) return value
    } catch {
      // table missing on a fresh DB — fall through to env
    }
  }
  return process.env[ref] || ''
}

async function resolveModelKeys(): Promise<{ gatewayKey: string; deepseekKey: string }> {
  return {
    gatewayKey: firstNonEmpty(
      await resolveRef('GATEWAY_KEY'),
      process.env.GATEWAY_KEY,
      process.env.LITELLM_MASTER_KEY,
    ),
    deepseekKey: firstNonEmpty(
      await resolveRef('DEEPSEEK_API_KEY'),
      process.env.DEEPSEEK_API_KEY,
      process.env.DS_API_KEY,
    ),
  }
}

async function q<T>(text: string, args: unknown[] = []): Promise<{ rows: T[] }> {
  return pool.query(text, args)
}

function normalizeTaskPayload(raw: unknown): { task?: string; permissionMode?: string; sessionId?: string } {
  if (raw == null) return {}
  let value: unknown = raw
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return { task: value }
    }
  }
  if (typeof value !== 'object' || Array.isArray(value)) return {}
  const obj = value as Record<string, unknown>
  return {
    task: typeof obj.task === 'string' ? obj.task : undefined,
    permissionMode: typeof obj.permissionMode === 'string' ? obj.permissionMode : undefined,
    sessionId: typeof obj.sessionId === 'string' ? obj.sessionId : undefined,
  }
}

async function getTask(taskId: string): Promise<{
  id: string
  userId: string
  status: string
  payload: { task?: string; permissionMode?: string; sessionId?: string }
  progress?: unknown
} | undefined> {
  const { rows } = await q<{
    id: string
    userId: string
    status: string
    payload: unknown
    progress?: unknown
  }>(
    `SELECT id, user_id AS "userId", status, payload, progress FROM tasks WHERE id = $1`,
    [taskId],
  )
  const row = rows[0]
  if (!row) return undefined
  return { ...row, payload: normalizeTaskPayload(row.payload) }
}

/** rc.8 RunResult no longer carries finishReason; take it from the last turn/end. */
function finishReasonOf(result: RunResult): string | undefined {
  for (let i = result.events.length - 1; i >= 0; i--) {
    const event = result.events[i]
    if (event?.type === 'turn/end') return event.data.reason.kind
  }
  return undefined
}

/** Prefer provider error text when the turn ends without a usable assistant reply. */
function turnErrorMessage(result: RunResult): string | undefined {
  for (let i = result.events.length - 1; i >= 0; i--) {
    const event = result.events[i]
    if (event?.type !== 'turn/end') continue
    const reason = event.data.reason as { kind?: string; error?: { message?: string }; message?: string }
    if (reason.kind !== 'error') return undefined
    const msg = reason.error?.message || reason.message
    return msg?.trim() || '模型调用失败'
  }
  return undefined
}

async function patchTask(id: string, p: { status?: string; result?: unknown; error?: string; started?: boolean; finished?: boolean; progress?: TaskProgress }) {
  const sets: string[] = []
  const args: unknown[] = []
  if (p.status) { args.push(p.status); sets.push(`status = $${args.length}`) }
  if (p.result !== undefined) { args.push(JSON.stringify(p.result)); sets.push(`result = $${args.length}`) }
  if (p.error !== undefined) { args.push(p.error); sets.push(`error = $${args.length}`) }
  if (p.progress !== undefined) { args.push(JSON.stringify(p.progress)); sets.push(`progress = $${args.length}`) }
  if (p.started) sets.push('started_at = now()')
  if (p.finished) sets.push('finished_at = now()')
  if (sets.length === 0) return
  args.push(id)
  await pool.query(`UPDATE tasks SET ${sets.join(', ')} WHERE id = $${args.length}`, args)
}

async function audit(userId: string, eventType: string, payload: unknown) {
  await pool.query(
    `INSERT INTO audit_events (user_id, event_type, payload) VALUES ($1, $2, $3)`,
    [userId, eventType, JSON.stringify(payload)],
  ).catch(() => undefined)
}

/** 运行中取消：轮询任务状态，被 kill 则关闭 harness（杀掉运行时子进程）→ run 中止 */
async function runWithCancel(
  job: Job,
  taskId: string,
  taskText: string,
  attempt: number,
  permissionMode: string,
  storeSessionId?: string,
): Promise<void> {
  let harness: DeepSeekHarness | undefined
  const stopPolling = { active: true }
  const poller = setInterval(async () => {
    if (!stopPolling.active) return
    const t = await getTask(taskId).catch(() => undefined)
    if (t && t.status === 'killed') {
      stopPolling.active = false
      await harness?.close().catch(() => undefined) // 杀掉运行时 → run 抛 TransportClosed
    }
  }, cfg.cancelPollMs)

  try {
    const keys = await resolveModelKeys()
    const route = pickRuntimeRoute({
      requestedModel: runtime.requestedModel,
      gatewayKey: keys.gatewayKey,
      deepseekKey: keys.deepseekKey,
      officialModel: runtime.officialModel,
    })
    if (route.reason === 'gateway-fallback-official') {
      console.warn(`[worker] GATEWAY_KEY not configured; using official DeepSeek model=${route.model}`)
    }
    const sessionId = resolveDshSessionId({ storeSessionId, taskId, attempt })
    const workspace = ensureSessionWorkspace(runtime.workspacesParent, sessionId)
    const sessionHarness = new DeepSeekHarness({
      profile: 'sdk',
      patches: [runtime.cordis],
      ...runtime.dshBin === undefined ? {} : { dshBin: runtime.dshBin },
      cwd: workspace,
      processCwd: workspace,
      onUserQuestion: async (request, context) => {
        const inquiry = inquiryFromRequest(request)
        await patchTask(taskId, { progress: { kind: 'inquiry', inquiry } })
        try {
          return await waitForInquiryAnswer({
            requestId: request.requestId,
            read: () => getTask(taskId),
            signal: context.signal,
          })
        } finally {
          await patchTask(taskId, { progress: { kind: 'working', label: '继续处理', steps: [] } }).catch(() => undefined)
        }
      },
      env: {
        ...process.env,
        DATABASE_URL,
        PG_DSN: DATABASE_URL,
        SECRETS_MASTER_KEY: process.env.SECRETS_MASTER_KEY || process.env.CP_JWT_SECRET || '',
        CP_JWT_SECRET: process.env.CP_JWT_SECRET || '',
        DEEPSEEK_BASE_URL: runtime.deepseekBaseURL,
        GATEWAY_BASE_URL: runtime.gatewayBaseURL,
        DSH_CWD: workspace,
        DSH_SESSION_ROOT: runtime.sessionRoot,
        DSH_MODEL: route.model,
        EMBED_API_KEY: await resolveRef('EMBED_API_KEY'),
        GATEWAY_KEY: keys.gatewayKey,
        DEEPSEEK_API_KEY: keys.deepseekKey,
        DSH_PERMISSION_MODE: permissionMode,
      },
      provider: route.provider,
      model: route.model,
      maxTokens: 8192,
    })
    harness = sessionHarness
    console.log(
      `[worker] task ${taskId} spawning runtime session=${sessionId}`
      + ` workspace=${workspace}`
      + ` (storeSessionId=${storeSessionId?.trim() || 'none'})`,
    )
    // run() returns at the first parent idle; session/wait then collects subagent
    // settlement + the parent's summary turn before we mark the CP task done.
    const progress = new ProgressTracker(
      (next) => {
        void patchTask(taskId, { progress: next }).catch(() => undefined)
      },
      400,
      24,
      sessionId,
    )
    await patchTask(taskId, { progress: { kind: 'working', label: '正在处理', steps: [] } }).catch(() => undefined)
    let result: RunResult
    try {
      result = await Promise.race([
        promptOnSessionUntilQuiet(
          sessionHarness,
          sessionId,
          taskText,
          (id) => sessionHarness.session(id).setWorkingDirectory(workspace),
          (n) => progress.observe(n),
        ),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(Object.assign(new Error('task timeout'), { code: 'TIMEOUT' })), cfg.timeoutMs),
        ),
      ])
    } finally {
      progress.flush()
      progress.dispose()
    }
    const t = await getTask(taskId)
    if (t?.status === 'killed') {
      // 运行期间被取消：结果丢弃，状态保持 killed
      await patchTask(taskId, { status: 'killed', finished: true })
      await audit(t.userId, 'task.cancelled', { taskId, reason: 'cancelled-while-running' })
      return
    }
    const finishReason = finishReasonOf(result)
    const turnError = turnErrorMessage(result)
    const finalResponse = (result.finalResponse ?? '').trim()
    if (finishReason === 'error' || (!finalResponse && turnError)) {
      const error = turnError || '模型调用失败'
      await patchTask(taskId, {
        status: 'failed',
        error,
        result: { finalResponse: finalResponse || error, finishReason: finishReason ?? 'error' },
        finished: true,
      })
      await audit(t!.userId, 'task.failed', { taskId, sessionId, error, finishReason })
      console.log(`[worker] task ${taskId} failed (${finishReason ?? 'error'}): ${error}`)
      return
    }
    await patchTask(taskId, { status: 'done', result: { finalResponse, finishReason }, finished: true })
    await audit(t!.userId, 'task.completed', { taskId, sessionId })
    console.log(`[worker] task ${taskId} done (${finishReason ?? 'unknown'})`)
  } finally {
    stopPolling.active = false
    clearInterval(poller)
    await harness?.close().catch(() => undefined)
  }
}

/** 单次执行（BullMQ 会在失败时按 attempts/backoff 重试） */
async function execute(job: Job<{ taskId: string }>): Promise<void> {
  const taskId = job.data.taskId
  const task = await getTask(taskId)
  if (!task) throw new Error(`task ${taskId} not found`)
  if (task.status === 'killed') {
    // 入队后被取消但 job 未及时移除
    await patchTask(taskId, { status: 'killed', finished: true })
    return
  }
  if (task.status === 'done' || task.status === 'failed') {
    throw new Error(`task ${taskId} terminal (status=${task.status})`)
  }
  // queued（首次）或 running（重试中）都继续

  const attempt = job.attemptsMade + 1
  console.log(`[worker] task ${taskId} attempt ${attempt} starting`)
  if (attempt === 1) {
    await patchTask(taskId, { status: 'running', started: true })
  } else {
    await patchTask(taskId, { status: 'running' })
  }
  await runWithCancel(
    job,
    taskId,
    task.payload?.task ?? '',
    attempt,
    task.payload?.permissionMode ?? 'workspace-write',
    task.payload?.sessionId,
  )
}

// ── 同用户串行：同一 userId 的任务链式执行，不同用户可并行 ────────────────
const chains = new Map<string, Promise<unknown>>()
function serialize<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(userId) ?? Promise.resolve()
  const next = prev.then(fn, fn) // 前序失败不阻塞后续
  chains.set(userId, next.catch(() => undefined))
  return next
}

// ── 孤儿回收 ───────────────────────────────────────────────────────────────
async function sweepOrphans(label: string, graceMs: number): Promise<void> {
  const { rowCount } = await pool.query(
    `UPDATE tasks SET status = 'failed', error = $1, finished_at = now()
     WHERE status = 'running' AND started_at < now() - make_interval(secs => $2)`,
    [`orphaned: ${label}`, Math.max(1, graceMs / 1000)],
  )
  if (rowCount) console.log(`[worker] orphan sweep (${label}): ${rowCount} tasks marked failed`)
}

// ── 装配 ───────────────────────────────────────────────────────────────────
const worker = new Worker(
  'agent-tasks',
  async (job) => {
    const task = await getTask(job.data.taskId)
    const userId = task?.userId ?? 'unknown'
    await serialize(userId, () => execute(job))
  },
  {
    connection: { url: REDIS_URL },
    concurrency: cfg.concurrency,
    // 崩溃重试：3 次指数退避；失败（含超时/运行取消）由 'failed' 事件收尾
    attempts: cfg.attempts,
    backoff: { type: 'exponential', delay: cfg.backoffMs },
  },
)

worker.on('ready', async () => {
  console.log(`[worker] ready (redis=${REDIS_URL}, concurrency=${cfg.concurrency}, attempts=${cfg.attempts}, model=${runtime.requestedModel})`)
  await sweepOrphans('worker-startup', 0) // 启动即回收孤儿（单 worker 假设）
  setInterval(() => sweepOrphans('stuck', cfg.orphanGraceMs), 60_000)
})
worker.on('failed', async (job, err) => {
  const taskId = job?.data.taskId as string
  const task = await getTask(taskId).catch(() => undefined)
  if (task?.status === 'killed') return // 取消的任务不覆盖
  const total = job?.opts.attempts ?? cfg.attempts
  const made = job?.attemptsMade ?? 1
  const isFinal = made >= total
  const message = `${err.message} (attempts=${made}/${total})`
  if (isFinal) {
    await patchTask(taskId, { status: 'failed', error: message, finished: true }).catch(() => undefined)
    await audit(task?.userId ?? 'unknown', 'task.failed', { taskId, error: message })
    console.error(`[worker] task ${taskId} failed (final): ${message}`)
  } else {
    console.warn(`[worker] task ${taskId} attempt ${made}/${total} failed, will retry: ${message}`)
  }
})

process.on('SIGINT', async () => { await worker.close(); await pool.end(); process.exit(0) })
process.on('SIGTERM', async () => { await worker.close(); await pool.end(); process.exit(0) })
