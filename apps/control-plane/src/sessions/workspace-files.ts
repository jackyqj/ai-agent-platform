import { accessSync, readFileSync, realpathSync, constants as fsConstants } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

const SESSION_ID = /^[A-Za-z0-9._-]+$/
const MAX_PREVIEW_BYTES = 1_000_000
const TEXT_EXT = new Set([
  '.md', '.markdown', '.txt', '.json', '.csv', '.tsv', '.yml', '.yaml',
  '.xml', '.html', '.htm', '.css', '.js', '.ts', '.tsx', '.jsx', '.py', '.sh', '.log',
])

export class WorkspaceFileError extends Error {
  constructor(
    message: string,
    readonly code: 'bad_path' | 'not_found' | 'too_large' | 'unsupported',
  ) {
    super(message)
    this.name = 'WorkspaceFileError'
  }
}

/**
 * Default workspaces parent aligned with task-worker `.sessions-worker/workspaces`.
 * Assumes process.cwd() is `apps/control-plane` (same as kb.service paths).
 */
export function resolveWorkspacesParent(
  sessionRootOverride = process.env.DSH_SESSION_ROOT,
  cwdOverride = process.env.DSH_CWD,
  processCwd = process.cwd(),
): string {
  const repoRoot = resolve(processCwd, '../..')
  const defaultRoot = join(repoRoot, 'dsh-source/apps/task-worker/.sessions-worker')
  const override = sessionRootOverride?.trim()
  const sessionRoot = override
    ? (isAbsolute(override) ? override : resolve(repoRoot, override))
    : defaultRoot
  const cwd = cwdOverride?.trim()
  if (cwd) return isAbsolute(cwd) ? cwd : resolve(sessionRoot, cwd)
  return join(sessionRoot, 'workspaces')
}

export function assertSafeSessionId(id: string): string {
  if (id === '.' || id === '..' || !SESSION_ID.test(id)) {
    throw new WorkspaceFileError(`invalid session id: ${JSON.stringify(id)}`, 'bad_path')
  }
  return id
}

/** Resolve a caller-supplied relative path under `<parent>/<sessionId>/cwd`. */
export function resolveWorkspaceFilePath(parent: string, sessionId: string, requestedPath: string): string {
  const id = assertSafeSessionId(sessionId)
  const rel = normalizeRelativeWorkspacePath(requestedPath)
  const workspace = resolve(parent, id, 'cwd')
  const candidate = resolve(workspace, rel)
  const relToWorkspace = relative(workspace, candidate)
  if (relToWorkspace === '' || relToWorkspace === '..' || relToWorkspace.startsWith(`..${sep}`) || isAbsolute(relToWorkspace)) {
    throw new WorkspaceFileError('path escapes session workspace', 'bad_path')
  }
  let realWorkspace: string
  let realFile: string
  try {
    realWorkspace = realpathSync(workspace)
    realFile = realpathSync(candidate)
  } catch {
    throw new WorkspaceFileError('file not found', 'not_found')
  }
  const confined = relative(realWorkspace, realFile)
  if (confined === '' || confined === '..' || confined.startsWith(`..${sep}`) || isAbsolute(confined)) {
    throw new WorkspaceFileError('path escapes session workspace', 'bad_path')
  }
  return realFile
}

export function normalizeRelativeWorkspacePath(raw: string): string {
  const trimmed = raw.trim().replace(/^file:\/\//i, '')
  if (!trimmed) throw new WorkspaceFileError('path required', 'bad_path')
  const unified = trimmed.replace(/\\/g, '/')
  const cwdMarker = '/cwd/'
  const cwdIdx = unified.lastIndexOf(cwdMarker)
  const afterCwd = cwdIdx >= 0 ? unified.slice(cwdIdx + cwdMarker.length) : unified
  const noQuery = afterCwd.split(/[#?]/)[0] ?? ''
  const decoded = decodeURIComponent(noQuery).replace(/^\/+/, '')
  if (!decoded || decoded.includes('\0')) throw new WorkspaceFileError('invalid path', 'bad_path')
  const parts = decoded.split('/').filter((p) => p && p !== '.')
  if (parts.some((p) => p === '..')) throw new WorkspaceFileError('path escapes session workspace', 'bad_path')
  if (parts.length === 0) throw new WorkspaceFileError('invalid path', 'bad_path')
  return parts.join('/')
}

export function readWorkspaceTextFile(
  absolutePath: string,
  relativePath: string,
): {
  path: string
  name: string
  content: string
  bytes: number
  truncated: boolean
} {
  try {
    accessSync(absolutePath, fsConstants.R_OK)
  } catch {
    throw new WorkspaceFileError('file not found', 'not_found')
  }
  const ext = extensionOf(absolutePath)
  if (!TEXT_EXT.has(ext)) {
    throw new WorkspaceFileError(`unsupported file type: ${ext || '(none)'}`, 'unsupported')
  }
  const buf = readFileSync(absolutePath)
  if (buf.byteLength > MAX_PREVIEW_BYTES) {
    throw new WorkspaceFileError(`file too large (>${MAX_PREVIEW_BYTES} bytes)`, 'too_large')
  }
  const content = buf.toString('utf8')
  const name = absolutePath.split(sep).pop() || 'file'
  return { path: relativePath, name, content, bytes: buf.byteLength, truncated: false }
}

function extensionOf(path: string): string {
  const base = path.split(sep).pop() || ''
  const dot = base.lastIndexOf('.')
  if (dot <= 0) return ''
  return base.slice(dot).toLowerCase()
}
