import type { HarnessNotification } from '@deepseek-ai/dsh-sdk-client'

export type ProgressStepKind = 'tool' | 'subagent' | 'turn' | 'text' | 'other'

export type ProgressStep = {
  id: string
  label: string
  done?: boolean
  kind?: ProgressStepKind
  toolName?: string
  detail?: string
  parentId?: string
}

export type ProgressAgent = {
  id: string
  name: string
  status: 'running' | 'done' | 'error'
}

export type WorkingProgress = {
  kind: 'working'
  label: string
  steps: ProgressStep[]
  agents?: ProgressAgent[]
  draft?: string
}

export type ProgressObservation = {
  label?: string | null
  step?: Omit<ProgressStep, 'id'> & { id?: string }
  draft?: string | null
  agent?: ProgressAgent | null
}

/** Map a harness notification into a progress patch, or null if uninteresting. */
export function observeNotification(notification: HarnessNotification): ProgressObservation | null {
  const method = notification.method
  const params = notification.params

  if (method === 'subagent.started') {
    const id = stringField(params, 'childSessionId') || `sub-${Date.now()}`
    const name = stringField(params, 'name') || shortId(id) || '子代理'
    return {
      label: `子代理已启动：${name}`,
      step: { id: `agent:${id}:start`, label: `子代理已启动：${name}`, kind: 'subagent', parentId: id },
      agent: { id, name, status: 'running' },
    }
  }
  if (method === 'subagent.finished') {
    const id = stringField(params, 'childSessionId') || `sub-${Date.now()}`
    const name = stringField(params, 'name') || shortId(id) || '子代理'
    const status = stringField(params, 'status')
    const failed = status === 'error' || status === 'failed'
    const label = status ? `子代理已完成：${name}（${status}）` : `子代理已完成：${name}`
    return {
      label,
      step: { id: `agent:${id}:end`, label, kind: 'subagent', done: true, parentId: id },
      agent: { id, name, status: failed ? 'error' : 'done' },
    }
  }
  if (method !== 'session.event') return null

  const event = params.event
  if (!isRecord(event) || typeof event.type !== 'string') return null
  const data = isRecord(event.data) ? event.data : undefined

  switch (event.type) {
    case 'turn/start':
      return { label: '模型开始思考', step: { label: '模型开始思考', kind: 'turn' } }
    case 'tool/call': {
      const name = stringField(data, 'name') || stringField(data, 'toolName') || 'tool'
      if (name === 'subagent' || name === 'subagent_fork') {
        return {
          label: '正在委派子代理…',
          step: { label: '正在委派子代理…', kind: 'subagent', toolName: name, detail: sanitizeDetail(data?.arguments ?? data?.input) },
        }
      }
      if (name === 'workflow') {
        return {
          label: '正在运行工作流…',
          step: { label: '正在运行工作流…', kind: 'tool', toolName: name, detail: sanitizeDetail(data?.arguments ?? data?.input) },
        }
      }
      return {
        label: `调用工具：${name}`,
        step: {
          label: `调用工具：${name}`,
          kind: 'tool',
          toolName: name,
          detail: sanitizeDetail(data?.arguments ?? data?.input),
        },
      }
    }
    case 'tool/result': {
      const name = stringField(data, 'name') || stringField(data, 'toolName') || 'tool'
      if (name === 'subagent' || name === 'subagent_fork') {
        return {
          label: '子代理任务已受理',
          step: { label: '子代理任务已受理', kind: 'subagent', toolName: name, done: true, detail: sanitizeDetail(data?.result ?? data?.output) },
        }
      }
      return {
        label: `工具完成：${name}`,
        step: {
          label: `工具完成：${name}`,
          kind: 'tool',
          toolName: name,
          done: true,
          detail: sanitizeDetail(data?.result ?? data?.output),
        },
      }
    }
    case 'assistant/message': {
      const draft = extractAssistantText(data)
      return {
        label: draft ? '正在生成回复…' : null,
        step: draft ? { label: '正在生成回复…', kind: 'text' } : undefined,
        draft,
      }
    }
    case 'assistant/attempt': {
      const draft = extractStreamText(data)
      if (!draft) return null
      return { label: '正在生成回复…', draft }
    }
    default:
      return null
  }
}

/** @deprecated prefer observeNotification */
export function labelFromNotification(notification: HarnessNotification): string | null {
  return observeNotification(notification)?.label ?? null
}

export class ProgressTracker {
  private label = '正在处理'
  private draft: string | undefined
  private readonly steps: ProgressStep[] = []
  private readonly agents = new Map<string, ProgressAgent>()
  private readonly seen = new Set<string>()
  private activeAgentId: string | undefined
  private lastWrite = 0
  private pending: WorkingProgress | null = null
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly write: (progress: WorkingProgress) => void | Promise<void>,
    private readonly minIntervalMs = 400,
    private readonly maxSteps = 24,
    /** When set, only root-session assistant text updates `draft` (children must not clobber it). */
    private readonly rootSessionId?: string,
  ) {}

  observe(notification: HarnessNotification): void {
    const patch = observeNotification(notification)
    if (!patch) return
    if (patch.label) this.label = patch.label
    if (patch.draft && this.acceptsDraft(notification)) this.draft = patch.draft
    if (patch.agent) {
      this.agents.set(patch.agent.id, patch.agent)
      this.activeAgentId = patch.agent.status === 'running' ? patch.agent.id : undefined
    }
    if (patch.step) {
      const parentId = patch.step.parentId
        ?? (patch.step.kind !== 'subagent' ? this.activeAgentId : undefined)
      const id = patch.step.id ?? `${patch.step.label}:${patch.step.done ? 'done' : 'run'}:${parentId ?? 'root'}`
      if (!this.seen.has(id)) {
        this.seen.add(id)
        this.steps.push({
          id,
          label: patch.step.label,
          done: patch.step.done,
          kind: patch.step.kind,
          toolName: patch.step.toolName,
          detail: patch.step.detail,
          parentId,
        })
        if (this.steps.length > this.maxSteps) this.steps.shift()
      } else if (patch.step.done) {
        const hit = this.steps.find((s) => s.id === id || s.label === patch.step!.label)
        if (hit) {
          hit.done = true
          if (patch.step.detail) hit.detail = patch.step.detail
        }
      } else if (patch.step.detail) {
        const hit = this.steps.find((s) => s.id === id || s.label === patch.step!.label)
        if (hit && !hit.detail) hit.detail = patch.step.detail
      }
    }
    this.scheduleWrite()
  }

  snapshot(): WorkingProgress {
    const agents = [...this.agents.values()]
    return {
      kind: 'working',
      label: this.label,
      steps: this.steps.map((s) => ({ ...s })),
      ...(agents.length > 0 ? { agents } : {}),
      ...(this.draft ? { draft: this.draft } : {}),
    }
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = undefined
    }
    const next = this.pending ?? this.snapshot()
    this.pending = null
    this.lastWrite = Date.now()
    void this.write(next)
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = undefined
    this.pending = null
  }

  private scheduleWrite(): void {
    this.pending = this.snapshot()
    const wait = Math.max(0, this.minIntervalMs - (Date.now() - this.lastWrite))
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = undefined
      const next = this.pending
      this.pending = null
      if (!next) return
      this.lastWrite = Date.now()
      void this.write(next)
    }, wait)
  }

  private acceptsDraft(notification: HarnessNotification): boolean {
    if (!this.rootSessionId) return true
    if (notification.method !== 'session.event') return true
    const sid = stringField(notification.params as Record<string, unknown>, 'sessionId')
    return !sid || sid === this.rootSessionId
  }
}

export function sanitizeDetail(value: unknown, max = 180): string | undefined {
  if (value == null) return undefined
  let text: string
  try {
    text = typeof value === 'string' ? value : JSON.stringify(value)
  } catch {
    return undefined
  }
  text = text
    .replace(/("?(?:api[_-]?key|token|secret|password|authorization)"?\s*[:=]\s*)("?)[^"'\\\s,}]+\2/gi, '$1$2***$2')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return undefined
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function extractAssistantText(data: Record<string, unknown> | undefined): string | null {
  if (!data) return null
  const fromStream = extractStreamText(data)
  if (fromStream) return fromStream
  const message = data.message
  if (!isRecord(message)) return null
  const content = message.content
  if (typeof content === 'string' && content.trim()) return content.trim()
  if (!Array.isArray(content)) return null
  const parts: string[] = []
  for (const block of content) {
    if (!isRecord(block)) continue
    if (block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  const joined = parts.join('').trim()
  return joined || null
}

function extractStreamText(data: Record<string, unknown> | undefined): string | null {
  if (!data) return null
  const stream = data.stream
  if (!Array.isArray(stream)) return null
  const parts: string[] = []
  for (const entry of stream) {
    if (!isRecord(entry)) continue
    if (entry.type === 'text-chunks' && Array.isArray(entry.texts)) {
      for (const t of entry.texts) if (typeof t === 'string') parts.push(t)
    }
    if (entry.type === 'chunk' && isRecord(entry.chunk)) {
      const chunk = entry.chunk
      if ((chunk.type === 'text' || chunk.type === 'text-delta') && typeof chunk.text === 'string') {
        parts.push(chunk.text)
      }
    }
  }
  const joined = parts.join('').trim()
  return joined || null
}

function stringField(value: Record<string, unknown> | undefined, key: string): string | undefined {
  if (!value) return undefined
  const raw = value[key]
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function shortId(value: string | undefined): string | undefined {
  if (!value) return undefined
  return value.length > 10 ? value.slice(-8) : value
}
