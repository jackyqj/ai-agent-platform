// 任务 API（19 工单）：服务身份触发 + 用户查询 + 管理面
import { Body, Controller, Get, HttpException, HttpStatus, Param, Post, Req, Res, UseGuards } from '@nestjs/common'
import type { FastifyReply } from 'fastify'
import { AuthGuard } from '../common/auth.guard.js'
import { PermissionGuard } from '../common/permission.guard.js'
import { RequirePermission } from '../common/require-permission.decorator.js'
import { ApiKeyGuard, ScopeGuard, type ServiceRequest } from '../keys/api-key.guard.js'
import { TasksService } from './tasks.service.js'
import { RolesService } from '../common/roles.service.js'

@Controller()
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly roles: RolesService,
  ) {}

  /** 服务身份触发（内部系统/IM）：X-API-Key + scope=task:create */
  @Post('service/trigger')
  @UseGuards(ApiKeyGuard, new ScopeGuard('task:create'))
  async trigger(@Req() req: ServiceRequest, @Body() body: { task?: string; agentPresetId?: string }) {
    if (!body.task || !body.task.trim()) {
      throw new HttpException('task text required', HttpStatus.BAD_REQUEST)
    }
    const service = req.service!
    try {
      const record = await this.tasks.submit(service.keyId, body.agentPresetId ?? 'assistant', body.task)
      return { accepted: true, taskId: record.id, status: record.status, by: service.name, awaitingApproval: record.awaitingApproval ?? false }
    } catch (e) {
      const message = (e as Error).message
      // 配额拒绝 → 429；其余业务错误 → 400
      throw new HttpException(message, message.startsWith('配额') ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.BAD_REQUEST)
    }
  }

  /** 登录用户提交任务（商店对话） */
  @Post('tasks')
  @UseGuards(AuthGuard)
  async create(@Req() req: { user: { sub: string } }, @Body() body: { task?: string; agentPresetId?: string; sessionId?: string }) {
    if (!body.task || !body.task.trim()) {
      throw new HttpException('task text required', HttpStatus.BAD_REQUEST)
    }
    try {
      const record = await this.tasks.submit(req.user.sub, body.agentPresetId ?? 'assistant', body.task, {
        sessionId: body.sessionId,
      })
      return { accepted: true, taskId: record.id, status: record.status, awaitingApproval: record.awaitingApproval ?? false }
    } catch (e) {
      const message = (e as Error).message
      throw new HttpException(message, message.startsWith('配额') ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.BAD_REQUEST)
    }
  }

  /** 我的任务列表（用户） */
  @Get('tasks')
  @UseGuards(AuthGuard)
  async mine(@Req() req: { user: { sub: string } }) {
    return { tasks: await this.tasks.listForUser(req.user.sub) }
  }

  /** 任务详情 */
  @Get('tasks/:id')
  @UseGuards(AuthGuard)
  async get(@Req() req: { user: { sub: string } }, @Param('id') id: string) {
    const t = await this.tasks.get(id)
    if (!t || t.userId !== req.user.sub) throw new HttpException('task not found', HttpStatus.NOT_FOUND)
    return { task: t }
  }

  /**
   * 任务进度 SSE：服务端跟进 tasks 行变化并推给商店（替代纯客户端轮询）。
   * Worker 写 PG progress/status；本端短间隔读库，有变更就 data: 推送。
   */
  @Get('tasks/:id/events')
  @UseGuards(AuthGuard)
  async events(
    @Req() req: { user: { sub: string }; raw?: { on: (event: string, cb: () => void) => void } },
    @Res() res: FastifyReply,
    @Param('id') id: string,
  ) {
    const first = await this.tasks.get(id)
    if (!first || first.userId !== req.user.sub) throw new HttpException('task not found', HttpStatus.NOT_FOUND)

    const raw = res.raw
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })

    let closed = false
    let last = ''
    let timer: ReturnType<typeof setTimeout> | undefined
    const close = () => {
      if (closed) return
      closed = true
      if (timer) clearTimeout(timer)
      try { raw.end() } catch { /* already closed */ }
    }
    req.raw?.on('close', close)

    const tick = async () => {
      if (closed) return
      try {
        const task = await this.tasks.get(id)
        if (!task || task.userId !== req.user.sub) {
          raw.write(`event: error\ndata: ${JSON.stringify({ message: 'task not found' })}\n\n`)
          close()
          return
        }
        const payload = JSON.stringify({ task })
        if (payload !== last) {
          last = payload
          raw.write(`data: ${payload}\n\n`)
        }
        if (task.status === 'done' || task.status === 'failed' || task.status === 'killed') {
          close()
          return
        }
      } catch {
        close()
        return
      }
      timer = setTimeout(() => { void tick() }, 350)
    }
    void tick()
  }

  /** 回答当前挂起的问询（归属人） */
  @Post('tasks/:id/inquiry')
  @UseGuards(AuthGuard)
  async inquiry(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { cancelled?: boolean; answers?: { id: string; selected: string[]; custom?: string }[] },
  ) {
    try {
      const task = await this.tasks.answerInquiry(id, req.user.sub, body ?? {})
      return { task }
    } catch (e) {
      const message = (e as Error).message
      throw new HttpException(message, message === 'task not found' ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST)
    }
  }

  /** 人工取消（归属人或 admin） */
  @Post('tasks/:id/cancel')
  @UseGuards(AuthGuard)
  async cancel(@Req() req: { user: { sub: string; role: string } }, @Param('id') id: string) {
    const t = await this.tasks.get(id)
    if (!t) throw new HttpException('task not found', HttpStatus.NOT_FOUND)
    if (t.userId !== req.user.sub && !this.roles.can(req.user.role, 'task.view_all')) {
      throw new HttpException('forbidden', HttpStatus.FORBIDDEN)
    }
    try {
      const updated = await this.tasks.cancel(id, req.user.sub)
      return { task: updated, notice: t.status === 'queued' ? '已从队列移除' : '运行中任务将被终止' }
    } catch (e) {
      throw new HttpException((e as Error).message, HttpStatus.BAD_REQUEST)
    }
  }

  /** 管理面：全部任务 */
  @Get('admin/tasks')
  @UseGuards(AuthGuard, PermissionGuard)
  @RequirePermission('task.view_all')
  async all() {
    return { tasks: await this.tasks.listAll() }
  }
}
