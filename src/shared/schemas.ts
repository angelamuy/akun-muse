import { z } from 'zod'
import {
  ASPECT_RATIOS,
  DEFAULT_MUSE_URL,
  DURATIONS,
  MAX_ALIAS_LEN,
  MIN_ALIAS_LEN,
  PROFILE_ICONS,
  ZOOM_MAX,
  ZOOM_MIN
} from './constants'
import {
  APERTURES,
  ATMOSPHERE_TAGS,
  AUDIO_MODES,
  CAMERA_ANGLES,
  CAMERA_RIGS,
  LENS_FOCALS,
  LIGHTING_PRESETS,
  MOTION_SPEEDS,
  REFERENCE_ROLES,
  SHOT_SIZES
} from './cinema-catalog'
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

export const visualStyleSchema = z.object({
  cameraRig: z.enum(CAMERA_RIGS.map((r) => r.id) as [string, ...string[]]),
  lensFocal: z.enum(LENS_FOCALS.map((l) => l.id) as [string, ...string[]]),
  aperture: z.enum(APERTURES.map((a) => a.id) as [string, ...string[]]),
  lighting: z.enum(LIGHTING_PRESETS.map((l) => l.id) as [string, ...string[]]),
  atmosphere: z.array(z.enum(ATMOSPHERE_TAGS.map((a) => a.id) as [string, ...string[]])).max(10),
  consistencyRules: z.string().max(1000),
  negativeRules: z.string().max(600)
})

export const projectReferenceSchema = z.object({
  mediaId: idSchema,
  role: z.enum(REFERENCE_ROLES.map((r) => r.id) as [string, ...string[]]),
  note: z.string().max(400),
  applyToAllScenes: z.boolean()
})

export const workflowSceneSchema = z.object({
  id: z.string().min(1).max(80),
  stage: z.enum(['opening', 'buildup', 'climax', 'closing']),
  title: z.string().max(100),
  durationSec: z.number().refine((v): v is (typeof DURATIONS)[number] => (DURATIONS as readonly number[]).includes(v)),
  subjectAction: z.string().max(1500),
  setting: z.string().max(800),
  cameraMotionId: z.string().min(1).max(60),
  motionSpeed: z.enum(MOTION_SPEEDS.map((s) => s.id) as [string, ...string[]]),
  shotSize: z.enum(SHOT_SIZES.map((s) => s.id) as [string, ...string[]]),
  cameraAngle: z.enum(CAMERA_ANGLES.map((a) => a.id) as [string, ...string[]]),
  transition: z.enum(['clean_cut', 'match_cut', 'single_take', 'whip_pan', 'dissolve', 'fade_black']),
  audioDetail: z.string().max(600),
  referenceMediaIds: z.array(idSchema).max(20)
})

export const workflowProjectPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(80).optional(),
    storySummary: z.string().max(2000).optional(),
    templateId: z.string().nullable().optional(),
    aspectRatio: z.enum(ASPECT_RATIOS).optional(),
    audioMode: z.enum(AUDIO_MODES.map((a) => a.id) as [string, ...string[]]).optional(),
    visualStyle: visualStyleSchema.optional(),
    scenes: z.array(workflowSceneSchema).min(1).max(20).optional(),
    references: z.array(projectReferenceSchema).max(30).optional(),
    customHandoffPrompt: z.string().max(4000).nullable().optional(),
    currentStep: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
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
