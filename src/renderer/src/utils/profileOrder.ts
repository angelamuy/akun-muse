import type { WorkspaceData } from '../../../shared/types'

/** Urutan tampil profil di sidebar (pin dulu, lalu root, lalu tiap folder, sesuai sortOrder). */
export function getOrderedProfiles(data: WorkspaceData): string[] {
  const folders = [...data.folders].sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt)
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
