import { useEffect } from 'react'
import { useAppStore } from '../store/useAppStore'

/** Urutan tampil profil di sidebar (pin dulu, lalu folder, lalu sortOrder). */
export function getOrderedProfiles(): string[] {
  const { data } = useAppStore.getState()
  const folders = [...data.folders].sort((a, b) => a.sortOrder - b.sortOrder)
  const bySort = (a: { sortOrder: number; createdAt: number }, b: { sortOrder: number; createdAt: number }): number =>
    a.sortOrder - b.sortOrder || a.createdAt - b.createdAt
  const pinned = data.profiles.filter((p) => p.isPinned).sort(bySort)
  const rest = data.profiles.filter((p) => !p.isPinned)
  const root = rest.filter((p) => p.folderId === null).sort(bySort)
  const ordered = [...pinned, ...root]
  for (const f of folders) {
    ordered.push(...rest.filter((p) => p.folderId === f.id).sort(bySort))
  }
  return ordered.map((p) => p.id)
}

/** Pintasan keyboard Windows sesuai PRD. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const ctrl = e.ctrlKey || e.metaKey
      if (!ctrl) return
      const s = useAppStore.getState()
      const key = e.key.toLowerCase()

      // Ctrl + 1..9 → pindah cepat ke akun urutan 1–9
      if (!e.shiftKey && !e.altKey && key >= '1' && key <= '9') {
        const idx = Number(key) - 1
        const ids = getOrderedProfiles()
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
