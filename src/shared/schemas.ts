import { z } from 'zod'
import {
  DEFAULT_MUSE_URL,
  MAX_ALIAS_LEN,
  MAX_ZOOM,
  MIN_ALIAS_LEN,
  MIN_ZOOM,
  PROFILE_ICONS
} from './constants'
import type { AppSettings } from './types'

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

export const hexColorSchema = z.string().regex(HEX_COLOR, 'Warna harus berformat hex #RRGGBB')

export const httpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => {
    try {
      const u = new URL(v)
      return u.protocol === 'https:' || u.protocol === 'http:'
    } catch {
      return false
    }
  }, 'URL harus diawali http:// atau https://')

export const aliasSchema = z
  .string()
  .trim()
  .min(MIN_ALIAS_LEN, 'Alias wajib diisi')
  .max(MAX_ALIAS_LEN, `Alias maksimal ${MAX_ALIAS_LEN} karakter`)

export const profileIconSchema = z.enum(PROFILE_ICONS)

export const idSchema = z.string().min(1).max(128)

export const settingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).default('system'),
  language: z.enum(['id', 'en']).default('id'),
  sidebarCompact: z.boolean().default(false),
  performanceMode: z.enum(['balanced', 'eco']).default('balanced'),
  notificationsEnabled: z.boolean().default(true),
  autoUpdateCheck: z.boolean().default(false),
  baseUrl: httpUrlSchema.default(DEFAULT_MUSE_URL),
  customMediaDir: z.string().min(1).nullable().default(null),
  allowOfficialAutoSwitch: z.boolean().default(false)
})

export const settingsPatchSchema = z
  .object({
    theme: z.enum(['light', 'dark', 'system']),
    language: z.enum(['id', 'en']),
    sidebarCompact: z.boolean(),
    performanceMode: z.enum(['balanced', 'eco']),
    notificationsEnabled: z.boolean(),
    autoUpdateCheck: z.boolean(),
    baseUrl: httpUrlSchema,
    customMediaDir: z.string().min(1).nullable(),
    allowOfficialAutoSwitch: z.boolean()
  })
  .partial()
  .strict()

export const createProfileSchema = z.object({
  alias: aliasSchema,
  avatarColor: hexColorSchema,
  icon: profileIconSchema.default('initials')
})

export const updateProfilePatchSchema = z
  .object({
    alias: aliasSchema,
    avatarColor: hexColorSchema,
    icon: profileIconSchema,
    sortOrder: z.number().finite()
  })
  .partial()
  .strict()

export const recordObservationSchema = z.object({
  profileId: idSchema,
  quotaType: z.enum(['general', 'video']),
  status: z.enum(['unknown', 'available', 'limit']),
  remainingPct: z.number().finite().nullable().optional(),
  usedValue: z.number().finite().nullable().optional(),
  capacityValue: z.number().finite().nullable().optional(),
  unit: z.string().trim().max(32).nullable().optional(),
  periodRule: z.string().trim().max(32).nullable().optional(),
  planName: z.string().trim().max(64).nullable().optional(),
  officialResetAtUtc: z.number().finite().nullable().optional(),
  timeZone: z.string().trim().max(64).nullable().optional(),
  source: z.enum(['official', 'manual_observation', 'estimate']),
  sampleQuality: z
    .enum(['valid', 'excluded_topup', 'excluded_plan_change', 'excluded_correction', 'excluded_wide_range'])
    .optional(),
  isSharedSchedule: z.boolean().optional(),
  scheduleGroup: z.string().trim().max(64).nullable().optional(),
  validUntilUtc: z.number().finite().nullable().optional(),
  conflict: z.boolean().optional()
})

export const startJobSchema = z.object({
  attemptId: idSchema,
  profileId: idSchema,
  title: z.string().trim().min(1).max(120),
  promptSummary: z.string().trim().max(500),
  needsPage: z.boolean(),
  serverIndependent: z.boolean()
})

export const updateJobStatusSchema = z.object({
  status: z.enum([
    'draft',
    'sending',
    'processing',
    'needs_action',
    'uncertain',
    'completed',
    'rejected_or_failed',
    'closed_locally'
  ]),
  externalJobRef: z.string().trim().max(256).nullable().optional(),
  resultUrl: z.string().trim().max(2048).nullable().optional(),
  failureReason: z.string().trim().max(500).nullable().optional(),
  serverIndependent: z.boolean().optional(),
  needsPage: z.boolean().optional()
})

export const saveDraftSchema = z.object({
  id: idSchema.optional(),
  profileId: idSchema,
  title: z.string().trim().max(120),
  content: z.string().max(100_000),
  attachmentMediaIds: z.array(idSchema).max(50),
  sourceContextInfo: z.string().max(500).nullable().optional()
})

export const statsQuerySchema = z.object({
  profileId: idSchema.nullable(),
  quotaType: z.enum(['general', 'video']),
  granularity: z.enum(['daily', 'weekly', 'monthly'])
})

export const boundsSchema = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().min(0),
    height: z.number().finite().min(0)
  })
  .nullable()

export const navigateActionSchema = z.enum(['back', 'forward', 'reload', 'hard-reload', 'home'])
export const zoomSchema = z.number().finite().min(MIN_ZOOM).max(MAX_ZOOM)

export function createDefaultSettings(): AppSettings {
  return {
    theme: 'system',
    language: 'id',
    sidebarCompact: false,
    performanceMode: 'balanced',
    notificationsEnabled: true,
    autoUpdateCheck: false,
    baseUrl: DEFAULT_MUSE_URL,
    customMediaDir: null,
    allowOfficialAutoSwitch: false
  }
}
