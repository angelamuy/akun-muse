import type { ProfileProtectionState } from '../../shared/types'

export interface HibernationDecision {
  canRelease: boolean
  reasons: string[]
}

/**
 * Evaluasi hibernasi 4 tingkat yang ramping untuk Cinema Studio:
 * Halaman tidak pernah dilepas bila sedang terlihat, login OAuth berlangsung,
 * mengunduh hasil video, ditandai `Sedang Render`, atau `Keep Awake` aktif.
 */
export function evaluateHibernationDecision(input: {
  isVisible: boolean
  protection: Omit<ProfileProtectionState, 'reasons'>
}): HibernationDecision {
  const reasons: string[] = []
  const p = input.protection

  if (p.hasActiveLogin) reasons.push('Proses login / popup OAuth aktif')
  if (p.hasActiveDownload) reasons.push('Unduhan video sedang berlangsung')
  if (p.isRendering) reasons.push('Sedang render video di Muse')
  if (p.keepAwake) reasons.push('Keep Awake aktif')

  if (reasons.length > 0) {
    return { canRelease: false, reasons }
  }
  if (input.isVisible) {
    return { canRelease: false, reasons: ['Halaman sedang terlihat'] }
  }
  return { canRelease: true, reasons: [] }
}

/**
 * Risiko nyata saat menutup aplikasi (dialog konfirmasi keluar).
 * Keep Awake saja TIDAK memunculkan dialog keluar.
 */
export function evaluateExitRisks(protection: Omit<ProfileProtectionState, 'reasons'>): string[] {
  const risks: string[] = []
  if (protection.hasActiveLogin) risks.push('Login OAuth masih berlangsung')
  if (protection.hasActiveDownload) risks.push('Unduhan video belum selesai')
  if (protection.isRendering) risks.push('Akun ditandai sedang render video')
  return risks
}
