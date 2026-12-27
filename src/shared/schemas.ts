import { z } from 'zod'
import {
  DEFAULT_HIBERNATE_MINUTES,
  DEFAULT_MAX_ACTIVE_VIEWS,
  DEFAULT_MUSE_URL,
  MAX_ACTIVE_VIEWS,
  MAX_HIBERNATE_MINUTES,
  MAX_ZOOM,
  MIN_ACTIVE_VIEWS,
  MIN_HIBERNATE_MINUTES,
  MIN_ZOOM
} from './constants'
import type { WorkspaceData } from './types'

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

export const settingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).default('system'),
  sidebarCompact: z.boolean().default(false),
  defaultHibernateMinutes: z
    .number()
    .int()
    .min(MIN_HIBERNATE_MINUTES)
    .max(MAX_HIBERNATE_MINUTES)
    .default(DEFAULT_HIBERNATE_MINUTES),
  maxActiveViews: z
    .number()
    .int()
    .min(MIN_ACTIVE_VIEWS)
    .max(MAX_ACTIVE_VIEWS)
    .default(DEFAULT_MAX_ACTIVE_VIEWS),
  baseUrl: httpUrlSchema.default(DEFAULT_MUSE_URL)
})

export const settingsPatchSchema = z
  .object({
    theme: z.enum(['light', 'dark', 'system']),
    sidebarCompact: z.boolean(),
    defaultHibernateMinutes: z.number().int().min(MIN_HIBERNATE_MINUTES).max(MAX_HIBERNATE_MINUTES),
    maxActiveViews: z.number().int().min(MIN_ACTIVE_VIEWS).max(MAX_ACTIVE_VIEWS),
    baseUrl: httpUrlSchema
  })
  .partial()
  .strict()

export const folderSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  isCollapsed: z.boolean(),
  sortOrder: z.number().finite(),
  createdAt: z.number().finite()
})

export const profileSchema = z.object({
  id: z.string().min(1),
  folderId: z.string().nullable(),
  name: z.string().trim().min(1).max(80),
  avatarText: z.string().trim().min(1).max(2),
  avatarColor: hexColorSchema,
  lastUrl: httpUrlSchema,
  zoomFactor: z.number().min(MIN_ZOOM).max(MAX_ZOOM),
  isPinned: z.boolean(),
  sortOrder: z.number().finite(),
  lastOpenedAt: z.number().finite().nullable(),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite()
})

export const workspaceSchema = z.object({
  schemaVersion: z.literal(1),
  lastActiveProfileId: z.string().nullable(),
  settings: settingsSchema,
  folders: z.array(folderSchema),
  profiles: z.array(profileSchema)
})

// ---------------------------------------------------------------------------
// Payload IPC
// ---------------------------------------------------------------------------

export const idSchema = z.string().min(1).max(128)

export const createProfileSchema = z.object({
  name: z.string().trim().min(1, 'Nama akun wajib diisi').max(80),
  avatarText: z.string().trim().min(1).max(2),
  avatarColor: hexColorSchema,
  folderId: z.string().min(1).nullable()
})

export const updateProfilePatchSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    avatarText: z.string().trim().min(1).max(2),
    avatarColor: hexColorSchema,
    folderId: z.string().min(1).nullable(),
    isPinned: z.boolean(),
    sortOrder: z.number().finite()
  })
  .partial()
  .strict()

export const createFolderSchema = z.string().trim().min(1, 'Nama folder wajib diisi').max(60)

export const updateFolderPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    isCollapsed: z.boolean(),
    sortOrder: z.number().finite()
  })
  .partial()
  .strict()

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

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

export function createDefaultWorkspace(): WorkspaceData {
  return {
    schemaVersion: 1,
    lastActiveProfileId: null,
    settings: {
      theme: 'system',
      sidebarCompact: false,
      defaultHibernateMinutes: DEFAULT_HIBERNATE_MINUTES,
      maxActiveViews: DEFAULT_MAX_ACTIVE_VIEWS,
      baseUrl: DEFAULT_MUSE_URL
    },
    folders: [],
    profiles: []
  }
}

/**
 * Validasi data workspace. Jika ada bagian yang tidak valid tetapi bisa
 * diperbaiki (mis. folderId yatim), data dinormalisasi agar aplikasi tetap jalan.
 */
export function parseWorkspace(raw: unknown): WorkspaceData {
  const data = workspaceSchema.parse(raw)
  const folderIds = new Set(data.folders.map((f) => f.id))
  const profileIds = new Set(data.profiles.map((p) => p.id))
  return {
    ...data,
    lastActiveProfileId:
      data.lastActiveProfileId && profileIds.has(data.lastActiveProfileId) ? data.lastActiveProfileId : null,
    profiles: data.profiles.map((p) => ({
      ...p,
      folderId: p.folderId && folderIds.has(p.folderId) ? p.folderId : null
    }))
  }
}
