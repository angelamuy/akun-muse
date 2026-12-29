import type { Language } from './types'

const dict = {
  id: {
    appName: 'Akun Muse',
    studioTag: 'Prompt → ZIP',
    navCreate: 'Buat Paket',
    navMuse: 'Layar Muse',
    navManage: 'Akun & Paket',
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
    studioTag: 'Prompt → ZIP',
    navCreate: 'Create Pack',
    navMuse: 'Muse View',
    navManage: 'Accounts & Packs',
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
