import { Body, Controller, Get, HttpException, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common'
import { AuthGuard } from '../common/auth.guard.js'
import { PermissionPolicyService } from '../common/permission-policy.service.js'
import { SessionsService } from './sessions.service.js'
import {
  normalizeRelativeWorkspacePath,
  readWorkspaceTextFile,
  resolveWorkspaceFilePath,
  resolveWorkspacesParent,
  WorkspaceFileError,
} from './workspace-files.js'

@Controller('sessions')
@UseGuards(AuthGuard)
export class SessionsController {
  private readonly workspacesParent = resolveWorkspacesParent()

  constructor(
    private readonly sessions: SessionsService,
    private readonly policies: PermissionPolicyService,
  ) {}

  /** 创建/恢复会话（返回 routing token 供代理使用，shell §7） */
  @Post()
  async create(
    @Req() req: { user: { sub: string; role: string; dept: string } },
    @Body() body: { agentPresetId?: string },
  ) {
    const permissionMode = this.policies.resolve(req.user.role, req.user.dept)
    const s = await this.sessions.create(req.user.sub, body.agentPresetId, permissionMode)
    return { sessionId: s.id, routingSecret: s.routingSecret, agentPresetId: s.agentPresetId, permissionMode }
  }

  @Get()
  async list(@Req() req: { user: { sub: string } }) {
    return { sessions: await this.sessions.listForUser(req.user.sub) }
  }

  @Post(':id/close')
  async close(@Req() req: { user: { sub: string } }, @Param('id') id: string) {
    await this.sessions.close(id, req.user.sub)
    return { ok: true }
  }

  @Get(':id')
  async get(@Req() req: { user: { sub: string } }, @Param('id') id: string) {
    const s = await this.sessions.get(id)
    if (!s || s.userId !== req.user.sub) throw new HttpException('session not found', HttpStatus.NOT_FOUND)
    return { id: s.id, status: s.status, agentPresetId: s.agentPresetId }
  }

  /**
   * Read a text file from the session's worker workspace (`…/workspaces/<id>/cwd`).
   * Caller path may be workspace-relative or an absolute host path that ends under `/cwd/`.
   */
  @Get(':id/workspace/file')
  async workspaceFile(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Query('path') path?: string,
  ) {
    const s = await this.sessions.get(id)
    if (!s || s.userId !== req.user.sub) throw new HttpException('session not found', HttpStatus.NOT_FOUND)
    if (!path?.trim()) throw new HttpException('path required', HttpStatus.BAD_REQUEST)
    try {
      const relativePath = normalizeRelativeWorkspacePath(path)
      const absolute = resolveWorkspaceFilePath(this.workspacesParent, id, relativePath)
      return { file: readWorkspaceTextFile(absolute, relativePath) }
    } catch (e) {
      if (e instanceof WorkspaceFileError) {
        const status =
          e.code === 'not_found' ? HttpStatus.NOT_FOUND
            : e.code === 'unsupported' || e.code === 'too_large' ? HttpStatus.UNPROCESSABLE_ENTITY
              : HttpStatus.BAD_REQUEST
        throw new HttpException(e.message, status)
      }
      throw e
    }
  }
}
