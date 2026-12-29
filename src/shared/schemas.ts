import { z } from 'zod'
import {
  ASPECT_RATIOS,
  DEFAULT_MUSE_URL,
  DURATIONS,
  MAX_ALIAS_LEN,
  MAX_PROJECT_NAME_LEN,
  MAX_PROMPT_LEN,
  MAX_SHOT_TITLE_LEN,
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
  GENERATION_MODES,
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

export const shotBeatSchema = z.object({
  id: z.string().min(1).max(80),
  startSec: z.number().finite().min(0).max(60),
  endSec: z.number().finite().min(0).max(60),
  text: z.string().max(600)
})

export const shotReferenceSchema = z.object({
  mediaId: idSchema,
  role: z.enum(REFERENCE_ROLES.map((r) => r.id) as [string, ...string[]])
})

export const shotSpecSchema = z.object({
  mode: z.enum(GENERATION_MODES.map((m) => m.id) as [string, ...string[]]),
  aspectRatio: z.enum(ASPECT_RATIOS),
  durationSec: z.number().refine((v): v is (typeof DURATIONS)[number] => (DURATIONS as readonly number[]).includes(v), {
    message: 'Durasi harus 5, 8, 10, 15, 20, atau 30 detik'
  }),
  subject: z.string().max(1000),
  action: z.string().max(1000),
  setting: z.string().max(600),
  multiBeatEnabled: z.boolean(),
  beats: z.array(shotBeatSchema).max(12),
  cameraMotionId: z.string().min(1).max(60),
  motionSpeed: z.enum(MOTION_SPEEDS.map((s) => s.id) as [string, ...string[]]),
  shotSize: z.enum(SHOT_SIZES.map((s) => s.id) as [string, ...string[]]),
  cameraAngle: z.enum(CAMERA_ANGLES.map((a) => a.id) as [string, ...string[]]),
  cameraRig: z.enum(CAMERA_RIGS.map((r) => r.id) as [string, ...string[]]),
  lensFocal: z.enum(LENS_FOCALS.map((l) => l.id) as [string, ...string[]]),
  aperture: z.enum(APERTURES.map((a) => a.id) as [string, ...string[]]),
  lighting: z.enum(LIGHTING_PRESETS.map((l) => l.id) as [string, ...string[]]),
  atmosphere: z.array(z.enum(ATMOSPHERE_TAGS.map((a) => a.id) as [string, ...string[]])).max(10),
  audioMode: z.enum(AUDIO_MODES.map((a) => a.id) as [string, ...string[]]),
  ambienceSfx: z.string().max(500),
  dialogueLine: z.string().max(500),
  musicMood: z.string().max(500),
  references: z.array(shotReferenceSchema).max(20),
  negativeNotes: z.string().max(500)
})

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(MAX_PROJECT_NAME_LEN),
  description: z.string().max(400).default(''),
  defaultAspectRatio: z.enum(ASPECT_RATIOS).default('16:9'),
  defaultDurationSec: z
    .number()
    .refine((v): v is (typeof DURATIONS)[number] => (DURATIONS as readonly number[]).includes(v))
    .default(10)
})

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(MAX_PROJECT_NAME_LEN).optional(),
    description: z.string().max(400).optional(),
    defaultAspectRatio: z.enum(ASPECT_RATIOS).optional(),
    defaultDurationSec: z
      .number()
      .refine((v): v is (typeof DURATIONS)[number] => (DURATIONS as readonly number[]).includes(v))
      .optional()
  })
  .strict()

export const createShotSchema = z.object({
  projectId: idSchema,
  title: z.string().trim().min(1).max(MAX_SHOT_TITLE_LEN),
  spec: shotSpecSchema.optional()
})

export const updateShotSchema = z
  .object({
    title: z.string().trim().min(1).max(MAX_SHOT_TITLE_LEN).optional(),
    status: z.enum(['draft', 'in_muse', 'rendering', 'done']).optional(),
    spec: shotSpecSchema.optional(),
    customPromptOverride: z.string().max(MAX_PROMPT_LEN).nullable().optional(),
    assignedProfileId: idSchema.nullable().optional(),
    outputMediaId: idSchema.nullable().optional()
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
