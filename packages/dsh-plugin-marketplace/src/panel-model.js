const STATE_LABEL = {
  missing: '未应用',
  current: '已应用',
  update: '可更新',
  conflict: '冲突',
}

export function badgeCount(snapshot) {
  const rows = [...(snapshot.skills ?? []), ...(snapshot.agents ?? [])]
  return rows.filter((row) => row.state === 'missing' || row.state === 'update').length
}

export function loginCommand(serverUrl) {
  const server = serverUrl && serverUrl.trim() !== '' ? serverUrl : '<控制面URL>/api'
  return `dsh-biene login --server ${server} --token <JWT>`
}

export function rowAction(state) {
  if (state === 'missing') return 'apply'
  if (state === 'update') return 'update'
  return null
}

export function stateLabel(state) {
  return STATE_LABEL[state] ?? state
}

/** Flatten skills + agents into one catalog list for the market page. */
export function catalogItems(snapshot) {
  const skills = (snapshot?.skills ?? []).map((row) => ({
    ...row,
    kind: row.kind ?? 'skill',
    key: row.slug ?? row.id,
  }))
  const agents = (snapshot?.agents ?? []).map((row) => ({
    ...row,
    kind: row.kind ?? 'agent',
    key: row.id,
  }))
  return [...skills, ...agents]
}

/**
 * Filter catalog by kind tab and free-text query (title, summary, tags, id/slug).
 * @param {object[]} items
 * @param {{ kind?: 'all' | 'skill' | 'agent' | 'actionable', query?: string }} opts
 */
export function filterCatalog(items, opts = {}) {
  const kind = opts.kind ?? 'all'
  const q = (opts.query ?? '').trim().toLowerCase()
  return items.filter((row) => {
    if (kind === 'skill' && row.kind !== 'skill') return false
    if (kind === 'agent' && row.kind !== 'agent') return false
    if (kind === 'actionable' && row.state !== 'missing' && row.state !== 'update') return false
    if (q === '') return true
    const hay = [
      row.title, row.summary, row.slug, row.id, row.key,
      ...(Array.isArray(row.tags) ? row.tags : []),
    ].filter(Boolean).join('\n').toLowerCase()
    return hay.includes(q)
  })
}
