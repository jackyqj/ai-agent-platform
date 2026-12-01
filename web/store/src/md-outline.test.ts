import { describe, expect, it } from 'vitest'
import { extractMdOutline, slugifyHeading } from './md-outline'

describe('md-outline', () => {
  it('slugifies and dedupes headings like rehype-slug', () => {
    expect(slugifyHeading('Hello World')).toBe('hello-world')
    const outline = extractMdOutline(`# 总览\n\n## API\n\n## API\n\n### 细节\n`)
    expect(outline).toEqual([
      { id: '总览', level: 1, text: '总览' },
      { id: 'api', level: 2, text: 'API' },
      { id: 'api-1', level: 2, text: 'API' },
      { id: '细节', level: 3, text: '细节' },
    ])
  })
})
