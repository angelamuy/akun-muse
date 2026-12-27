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

/**
 * Sinkronisasi bounds viewport DOM `#muse-viewport` ke WebContentsView di Main
 * lewat ResizeObserver + scroll/resize window.
 */
export function useViewportSync(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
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
      void window.akunMuse.view.syncBounds(b)
    }
    const schedule = (): void => {
      if (raf) return
      raf = requestAnimationFrame(send)
    }

    const ro = new ResizeObserver(schedule)
    ro.observe(el)
    window.addEventListener('resize', schedule)
    // Layout bisa bergeser tanpa resize elemen (mis. saat mount awal).
    schedule()

    return () => {
      ro.disconnect()
      window.removeEventListener('resize', schedule)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [ref])
}
