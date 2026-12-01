export type MdHeading = {
  id: string
  level: 1 | 2 | 3 | 4
  text: string
}

/** Slug compatible with rehype-slug's default github-style ids. */
export function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-')
}

/** Collect ATX headings for in-document navigation. */
export function extractMdOutline(markdown: string): MdHeading[] {
  const out: MdHeading[] = []
  const seen = new Map<string, number>()
  for (const line of markdown.split(/\r?\n/)) {
    const m = /^(#{1,4})\s+(.+?)\s*#*\s*$/.exec(line)
    if (!m) continue
    const level = m[1]!.length as 1 | 2 | 3 | 4
    const text = m[2]!.replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim()
    if (!text) continue
    let id = slugifyHeading(text)
    if (!id) id = `heading-${out.length + 1}`
    const n = (seen.get(id) ?? 0) + 1
    seen.set(id, n)
    // Match github-slugger / rehype-slug: first keeps bare id, later get -1, -2, …
    if (n > 1) id = `${id}-${n - 1}`
    out.push({ id, level, text })
  }
  return out
}
