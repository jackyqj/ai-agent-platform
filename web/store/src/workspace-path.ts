const TEXT_FILE = /\.(?:md|markdown|txt|json|csv|tsv|ya?ml|xml|html?|css|js|tsx?|jsx|py|sh|log)$/i;

/** True when a markdown href is a host/workspace path, not an http(s)/mailto/# link. */
export function isWorkspaceHref(href: string | undefined): boolean {
  if (!href) return false;
  const h = href.trim();
  if (!h || h.startsWith('#') || h.startsWith('mailto:') || h.startsWith('http://') || h.startsWith('https://')) {
    return false;
  }
  if (h.startsWith('file:')) return true;
  const unified = h.replace(/\\/g, '/');
  if (unified.includes('/.sessions-worker/') || unified.includes('/workspaces/')) return true;
  if (/^\/(?:Users|home|var|tmp|opt|private)\//.test(unified) && TEXT_FILE.test(unified)) return true;
  if (/^(?:\.\/|\.\.\/)?[\w./-]+$/.test(unified) && TEXT_FILE.test(unified)) return true;
  return false;
}

/**
 * Map an absolute host path or relative mention to a path under the session cwd.
 * Returns null when the href is not a workspace file reference.
 */
export function workspaceRelativePath(href: string, sessionId?: string): string | null {
  if (!isWorkspaceHref(href)) return null;
  let unified = href.trim().replace(/^file:\/\//i, '').replace(/\\/g, '/');
  unified = unified.replace(/[#?].*$/, '');

  const cwdMarker = '/cwd/';
  const cwdIdx = unified.lastIndexOf(cwdMarker);
  if (cwdIdx >= 0) {
    const rel = decodeURIComponent(unified.slice(cwdIdx + cwdMarker.length)).replace(/^\/+/, '');
    return safeRel(rel);
  }

  if (sessionId) {
    const marker = `/workspaces/${sessionId}/`;
    const idx = unified.indexOf(marker);
    if (idx >= 0) {
      let rest = unified.slice(idx + marker.length).replace(/^cwd\//, '');
      rest = decodeURIComponent(rest).replace(/^\/+/, '');
      return safeRel(rest);
    }
  }

  if (unified.startsWith('/')) return null;
  return safeRel(unified.replace(/^\.\//, ''));
}

function safeRel(rel: string): string | null {
  if (!rel || rel.includes('\0')) return null;
  const parts = rel.split('/').filter((p) => p && p !== '.');
  if (parts.length === 0 || parts.some((p) => p === '..')) return null;
  return parts.join('/');
}

export function displayFileName(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] || path;
}
