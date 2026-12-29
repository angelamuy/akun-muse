import { z } from 'zod'
import {
  DEFAULT_MUSE_URL,
  MAX_ALIAS_LEN,
  MIN_ALIAS_LEN,
  PROFILE_ICONS,
  ZOOM_MAX,
  ZOOM_MIN
} from './constants'
import type { AppSettings, ViewBounds } from './types'

export const idSchema = z.string().min(1).max(120)
export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Warna harus format hex #RRGGBB')
export const profileIconSchema = z.enum(PROFILE_ICONS)
export const zoomSchema = z.number().finite().min(ZOOM_MIN).max(ZOOM_MAX)
export const aliasSchema = z.string().trim().min(MIN_ALIAS_LEN).max(MAX_ALIAS_LEN)

export const createProfileSchema = z.object({
  alias: aliasSchema,
  avatarColor: hexColorSchema,
  icon: profileIconSchema.default('initials')
})

export const updateProfileSchema = z
  .object({
    alias: aliasSchema.optional(),
    avatarColor: hexColorSchema.optional(),
    icon: profileIconSchema.optional(),
    sortOrder: z.number().int().min(0).max(1000).optional()
  })
  .strict()

export const appSettingsPatchSchema = z
  .object({
    theme: z.enum(['light', 'dark', 'system']).optional(),
    language: z.enum(['id', 'en']).optional(),
    sidebarCompact: z.boolean().optional(),
    performanceMode: z.enum(['balanced', 'eco']).optional(),
    customMediaDir: z.string().min(1).nullable().optional(),
    assistDockOpen: z.boolean().optional()
  })
  .strict()

export const storedSettingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).default('dark'),
  language: z.enum(['id', 'en']).default('id'),
  sidebarCompact: z.boolean().default(false),
  performanceMode: z.enum(['balanced', 'eco']).default('balanced'),
  baseUrl: z.string().url().default(DEFAULT_MUSE_URL),
  customMediaDir: z.string().min(1).nullable().default(null),
  assistDockOpen: z.boolean().default(true)
})

export const projectReferenceSchema = z.object({
  mediaId: idSchema,
  note: z.string().max(400)
})

export const workflowProjectPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(80).optional(),
    promptText: z.string().max(12000).optional(),
    references: z.array(projectReferenceSchema).max(40).optional(),
    customHandoffPrompt: z.string().max(4000).nullable().optional(),
    lastPackageId: idSchema.nullable().optional(),
    assignedProfileId: idSchema.nullable().optional(),
    outputMediaId: idSchema.nullable().optional(),
    status: z.enum(['editing', 'packaged', 'in_muse', 'rendering', 'done']).optional()
  })
  .strict()

export const boundsSchema: z.ZodType<ViewBounds | null> = z
  .object({
    x: z.number().finite().min(-10000).max(20000),
    y: z.number().finite().min(-10000).max(20000),
    width: z.number().finite().min(0).max(20000),
    height: z.number().finite().min(0).max(20000)
  })
  .nullable()

export const navigateActionSchema = z.enum(['back', 'forward', 'reload', 'hard-reload', 'home'])

export function createDefaultSettings(): AppSettings {
  return {
    theme: 'dark',
    language: 'id',
    sidebarCompact: false,
    performanceMode: 'balanced',
    baseUrl: DEFAULT_MUSE_URL,
    customMediaDir: null,
    assistDockOpen: true
  }
}
