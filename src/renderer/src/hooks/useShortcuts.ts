import { useEffect } from 'react'
import { useAppStore } from '../store/useAppStore'

/**
 * UX-02: Pintasan keyboard aplikasi.
 * Nilai awal: Ctrl+N (tambah profil), Ctrl+K (pencarian), Ctrl+PageUp/PageDown (berpindah profil).
 * Tidak mengambil alih pintasan penulisan saat fokus di kolom input/textarea.
 */
export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const ctrl = e.ctrlKey || e.metaKey
      if (!ctrl || e.altKey || e.shiftKey) return
      const s = useAppStore.getState()
      if (s.modal !== null) return

      const key = e.key.toLowerCase()
      if (key === 'n') {
        e.preventDefault()
        if (s.snap.profiles.length < 20) {
          s.setModal({ type: 'profile', mode: 'create' })
        } else {
          s.showToast('Batas maksimal 20 profil tercapai.', 'error')
        }
      } else if (key === 'k') {
        e.preventDefault()
        s.triggerSearchFocus()
      } else if (key === 'pageup') {
        e.preventDefault()
        s.cycleProfile(-1)
      } else if (key === 'pagedown') {
        e.preventDefault()
        s.cycleProfile(1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
