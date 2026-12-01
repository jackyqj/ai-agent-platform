import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  normalizeRelativeWorkspacePath,
  readWorkspaceTextFile,
  resolveWorkspaceFilePath,
  WorkspaceFileError,
} from './workspace-files.js'

function seedWorkspace(): { parent: string; sessionId: string; file: string } {
  const parent = mkdtempSync(join(tmpdir(), 'cp-ws-'))
  const sessionId = '2839a0f1-28ca-4857-93f7-3a061132f240'
  const cwd = join(parent, sessionId, 'cwd')
  mkdirSync(cwd, { recursive: true })
  const file = join(cwd, 'ai-agent-platform-design.md')
  writeFileSync(file, '# hello\n', 'utf8')
  return { parent, sessionId, file }
}

test('normalizeRelativeWorkspacePath strips host prefixes after /cwd/', () => {
  const abs =
    '/Users/jac/sw_dir/ai-agent-platform/dsh-source/apps/task-worker/.sessions-worker/workspaces/2839a0f1-28ca-4857-93f7-3a061132f240/cwd/ai-agent-platform-design.md'
  assert.equal(normalizeRelativeWorkspacePath(abs), 'ai-agent-platform-design.md')
  assert.equal(normalizeRelativeWorkspacePath('file:///tmp/x/cwd/docs/a.md'), 'docs/a.md')
  assert.equal(normalizeRelativeWorkspacePath('./notes/plan.md'), 'notes/plan.md')
})

test('normalizeRelativeWorkspacePath rejects traversal', () => {
  assert.throws(() => normalizeRelativeWorkspacePath('../secret.md'), (e: unknown) => e instanceof WorkspaceFileError)
  assert.throws(() => normalizeRelativeWorkspacePath('a/../../etc/passwd'), (e: unknown) => e instanceof WorkspaceFileError)
})

test('resolveWorkspaceFilePath confines reads to the session cwd', () => {
  const { parent, sessionId, file } = seedWorkspace()
  const realFile = realpathSync(file)
  assert.equal(
    resolveWorkspaceFilePath(parent, sessionId, 'ai-agent-platform-design.md'),
    realFile,
  )
  assert.equal(
    resolveWorkspaceFilePath(
      parent,
      sessionId,
      `/Users/me/.sessions-worker/workspaces/${sessionId}/cwd/ai-agent-platform-design.md`,
    ),
    realFile,
  )
  assert.throws(
    () => resolveWorkspaceFilePath(parent, sessionId, '../outside.md'),
    (e: unknown) => e instanceof WorkspaceFileError && e.code === 'bad_path',
  )
})

test('resolveWorkspaceFilePath refuses symlink escape', () => {
  const { parent, sessionId } = seedWorkspace()
  const outside = join(parent, 'secret.txt')
  writeFileSync(outside, 'nope', 'utf8')
  const link = join(parent, sessionId, 'cwd', 'escape.txt')
  symlinkSync(outside, link)
  assert.throws(
    () => resolveWorkspaceFilePath(parent, sessionId, 'escape.txt'),
    (e: unknown) => e instanceof WorkspaceFileError && e.code === 'bad_path',
  )
})

test('readWorkspaceTextFile returns utf8 content', () => {
  const { parent, sessionId } = seedWorkspace()
  const abs = resolveWorkspaceFilePath(parent, sessionId, 'ai-agent-platform-design.md')
  const got = readWorkspaceTextFile(abs, 'ai-agent-platform-design.md')
  assert.equal(got.content, '# hello\n')
  assert.equal(got.name, 'ai-agent-platform-design.md')
  assert.equal(got.path, 'ai-agent-platform-design.md')
})
