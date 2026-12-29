import type { Language } from './types'

const dict = {
  id: {
    appName: 'Akun Muse',
    studioTag: 'Workflow ZIP',
    navWorkflow: 'Alur Produksi',
    navMuse: 'Layar Muse',
    navPackages: 'Paket & Galeri',
    navAccounts: 'Akun & Sistem',
    addAccount: 'Tambah Akun',
    hibernateIdle: 'Tidurkan Idle',
    ready: 'Siap',
    rendering: 'Render',
    cooldown: 'Cooldown',
    loginRequired: 'Perlu Login',
    maxProfilesReached: 'Batas maksimal 20 akun tercapai.'
  },
  en: {
    appName: 'Akun Muse',
    studioTag: 'ZIP Workflow',
    navWorkflow: 'Production Flow',
    navMuse: 'Muse View',
    navPackages: 'Packages & Vault',
    navAccounts: 'Accounts & System',
    addAccount: 'Add Account',
    hibernateIdle: 'Sleep Idle',
    ready: 'Ready',
    rendering: 'Rendering',
    cooldown: 'Cooldown',
    loginRequired: 'Login Needed',
    maxProfilesReached: 'Maximum of 20 accounts reached.'
  }
} as const

export type I18nKey = keyof (typeof dict)['id']

export function t(lang: Language, key: I18nKey): string {
  return dict[lang]?.[key] ?? dict.id[key]
}
