/** Scroll `el` into `container` without moving ancestor scrollports. */
export function scrollChildIntoContainer(
  container: HTMLElement,
  el: HTMLElement,
  behavior: ScrollBehavior = 'smooth',
): void {
  const cRect = container.getBoundingClientRect()
  const eRect = el.getBoundingClientRect()
  const nextTop = container.scrollTop + (eRect.top - cRect.top) - 8
  container.scrollTo({ top: Math.max(0, nextTop), behavior })
}
