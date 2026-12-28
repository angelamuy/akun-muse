import { useEffect } from 'react'
import { useAppStore } from '../store/useAppStore'
import { getOrderedProfiles } from '../utils/profileOrder'

/** Pintasan keyboard Windows sesuai PRD. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const ctrl = e.ctrlKey || e.metaKey
      if (!ctrl) return
      const s = useAppStore.getState()
      if (s.modal !== null) return
      const key = e.key.toLowerCase()

      // Ctrl + 1..9 → pindah cepat ke akun urutan 1–9
      if (!e.shiftKey && !e.altKey && key >= '1' && key <= '9') {
        const idx = Number(key) - 1
        const ids = getOrderedProfiles(s.data)
        const id = ids[idx]
        if (id) {
          e.preventDefault()
          void s.activateProfile(id)
        }
        return
      }

      if (e.altKey) return

      switch (key) {
        case 'n':
          if (!e.shiftKey) {
            e.preventDefault()
            s.setModal({ type: 'profile', mode: 'create', folderId: null })
          }
          break
        case 'b':
          if (!e.shiftKey) {
            e.preventDefault()
            void s.toggleSidebarCompact()
          }
          break
        case 'r':
          e.preventDefault()
          void window.akunMuse.view.navigate(e.shiftKey ? 'hard-reload' : 'reload')
          break
        case 'h':
          if (e.shiftKey) {
            e.preventDefault()
            void s.hibernateAllInactive()
          }
          break
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
