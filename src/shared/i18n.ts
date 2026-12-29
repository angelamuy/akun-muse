import type { Language } from './types'

const dict = {
  id: {
    appName: 'Akun Muse',
    studioTag: 'Cinema Studio',
    navStudio: 'Cinema Studio',
    navMuse: 'Layar Muse',
    navVault: 'Galeri & Aset',
    navAccounts: 'Akun & Sistem',
    addAccount: 'Tambah Akun',
    hibernateIdle: 'Tidurkan Idle',
    ready: 'Siap',
    rendering: 'Render',
    cooldown: 'Cooldown',
    loginRequired: 'Perlu Login',
    sleeping: 'Tidur',
    copyPrompt: 'Salin Prompt',
    copied: 'Disalin!',
    launchInMuse: 'Buka & Siapkan di Muse',
    save: 'Simpan',
    cancel: 'Batal',
    close: 'Tutup',
    delete: 'Hapus',
    maxProfilesReached: 'Batas maksimal 20 akun tercapai.'
  },
  en: {
    appName: 'Akun Muse',
    studioTag: 'Cinema Studio',
    navStudio: 'Cinema Studio',
    navMuse: 'Muse View',
    navVault: 'Vault & Assets',
    navAccounts: 'Accounts & System',
    addAccount: 'Add Account',
    hibernateIdle: 'Sleep Idle',
    ready: 'Ready',
    rendering: 'Rendering',
    cooldown: 'Cooldown',
    loginRequired: 'Login Needed',
    sleeping: 'Sleeping',
    copyPrompt: 'Copy Prompt',
    copied: 'Copied!',
    launchInMuse: 'Open & Prep in Muse',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    delete: 'Delete',
    maxProfilesReached: 'Maximum of 20 accounts reached.'
  }
} as const

export type I18nKey = keyof (typeof dict)['id']

export function t(lang: Language, key: I18nKey): string {
  return dict[lang]?.[key] ?? dict.id[key]
}
