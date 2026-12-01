import { describe, expect, it } from 'vitest';
import { displayFileName, isWorkspaceHref, workspaceRelativePath } from './workspace-path';

describe('workspace-path', () => {
  const abs =
    '/Users/jac/sw_dir/ai-agent-platform/dsh-source/apps/task-worker/.sessions-worker/workspaces/2839a0f1-28ca-4857-93f7-3a061132f240/cwd/ai-agent-platform-design.md';

  it('detects host workspace paths and ignores normal urls', () => {
    expect(isWorkspaceHref(abs)).toBe(true);
    expect(isWorkspaceHref('file:///tmp/x/cwd/a.md')).toBe(true);
    expect(isWorkspaceHref('./plan.md')).toBe(true);
    expect(isWorkspaceHref('https://example.com/a.md')).toBe(false);
    expect(isWorkspaceHref('#chat')).toBe(false);
  });

  it('strips host prefixes to a cwd-relative path', () => {
    expect(workspaceRelativePath(abs, '2839a0f1-28ca-4857-93f7-3a061132f240')).toBe(
      'ai-agent-platform-design.md',
    );
    expect(workspaceRelativePath('docs/out.md')).toBe('docs/out.md');
    expect(workspaceRelativePath('../secret.md')).toBeNull();
    expect(displayFileName('docs/out.md')).toBe('out.md');
  });
});
