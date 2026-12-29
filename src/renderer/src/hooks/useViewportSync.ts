import { useEffect, type RefObject } from 'react'

function roundBounds(el: HTMLElement): { x: number; y: number; width: number; height: number } {
  const r = el.getBoundingClientRect()
  return {
    x: Math.round(r.left),
    y: Math.round(r.top),
    width: Math.round(r.width),
    height: Math.round(r.height)
  }
}

export function useViewportSync(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) {
      void window.akunMuse.view.syncBounds(null).catch(() => undefined)
      return
    }
    const el = ref.current
    if (!el) return

    let raf = 0
    let last = ''
    const send = (): void => {
      raf = 0
      const b = roundBounds(el)
      const key = `${b.x},${b.y},${b.width},${b.height}`
      if (key === last) return
      last = key
      void window.akunMuse.view.syncBounds(b).catch(() => undefined)
    }
    const schedule = (): void => {
      if (raf) return
      raf = requestAnimationFrame(send)
    }

    const ro = new ResizeObserver(schedule)
    ro.observe(el)
    window.addEventListener('resize', schedule)
    schedule()

    return () => {
      ro.disconnect()
      window.removeEventListener('resize', schedule)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [ref, active])
}
