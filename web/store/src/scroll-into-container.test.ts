import { describe, expect, it, vi } from 'vitest'
import { scrollChildIntoContainer } from './scroll-into-container'

describe('scrollChildIntoContainer', () => {
  it('scrolls the container only, using relative offsets', () => {
    const scrollTo = vi.fn()
    const container = {
      scrollTop: 40,
      getBoundingClientRect: () => ({ top: 100, left: 0, bottom: 400, right: 200, width: 200, height: 300 }),
      scrollTo,
    } as unknown as HTMLElement
    const el = {
      getBoundingClientRect: () => ({ top: 220, left: 0, bottom: 240, right: 200, width: 200, height: 20 }),
    } as unknown as HTMLElement
    scrollChildIntoContainer(container, el, 'auto')
    expect(scrollTo).toHaveBeenCalledWith({ top: 152, behavior: 'auto' })
  })
})
