import type { AppDraft, ContextContinuationItem, ContextContinuationPreview, MediaItem } from './types'

/**
 * CT-01 (P1): Susun pratinjau kelanjutan percakapan berdasarkan urutan prioritas:
 * 1. Instruksi terbaru, batasan, identitas karakter, gaya visual, rasio, durasi, resolusi.
 * 2. Prompt/jawaban terakhir & lampiran wajib.
 * 3. Ringkasan/lampiran pendukung lainnya.
 * Tidak pernah menghilangkan materi wajib tanpa pemberitahuan.
 */
export function buildContextContinuationPreview(input: {
  sourceProfileId: string
  targetProfileId: string
  draft: AppDraft | null
  extraText: string
  requiredMedia: MediaItem[]
  optionalMedia: MediaItem[]
  maxChars: number
}): ContextContinuationPreview {
  const maxChars = Math.max(200, input.maxChars)
  const items: ContextContinuationItem[] = []
  const chunks: Array<{ item: ContextContinuationItem; text: string }> = []

  const draftText = input.draft?.content.trim() ?? ''
  const extraText = input.extraText.trim()

  // Prioritas 1: Instruksi terbaru & batasan
  if (extraText) {
    const item: ContextContinuationItem = {
      id: 'extra-instruction',
      priority: 1,
      label: 'Instruksi terbaru & batasan',
      kind: 'instruction',
      sizeChars: extraText.length,
      required: true,
      included: false
    }
    chunks.push({ item, text: `[Instruksi Terbaru]\n${extraText}` })
  }

  // Prioritas 2: Lampiran wajib
  for (const m of input.requiredMedia) {
    const label = `Lampiran wajib: ${m.originalName}`
    const exists = m.existsOnDisk !== false
    const item: ContextContinuationItem = {
      id: `req-${m.id}`,
      priority: 2,
      label,
      kind: 'media_ref',
      sizeChars: m.originalName.length + 24,
      required: true,
      included: false,
      omissionReason: exists ? undefined : 'Berkas lokal tidak ditemukan di disk'
    }
    chunks.push({ item, text: `[Lampiran Wajib] ${m.originalName} (${m.relativePath})` })
  }

  // Prioritas 2: Prompt/draf terakhir
  if (draftText) {
    const item: ContextContinuationItem = {
      id: 'draft-content',
      priority: 2,
      label: input.draft?.title ? `Draf terakhir: ${input.draft.title}` : 'Draf terakhir',
      kind: 'recent_turn',
      sizeChars: draftText.length,
      required: false,
      included: false
    }
    chunks.push({ item, text: `[Konteks Draf Sebelumnya]\n${draftText}` })
  }

  // Prioritas 3: Lampiran pendukung opsional
  for (const m of input.optionalMedia) {
    const exists = m.existsOnDisk !== false
    const item: ContextContinuationItem = {
      id: `opt-${m.id}`,
      priority: 3,
      label: `Lampiran pendukung: ${m.originalName}`,
      kind: 'media_ref',
      sizeChars: m.originalName.length + 24,
      required: false,
      included: false,
      omissionReason: exists ? undefined : 'Berkas lokal tidak ditemukan di disk'
    }
    chunks.push({ item, text: `[Lampiran Pendukung] ${m.originalName} (${m.relativePath})` })
  }

  chunks.sort((a, b) => a.item.priority - b.item.priority)

  const assembled: string[] = []
  let used = 0

  for (const entry of chunks) {
    if (entry.item.omissionReason) {
      entry.item.included = false
      items.push(entry.item)
      continue
    }
    const separator = assembled.length > 0 ? 2 : 0
    if (used + separator + entry.text.length <= maxChars) {
      assembled.push(entry.text)
      used += separator + entry.text.length
      entry.item.included = true
    } else {
      entry.item.included = false
      entry.item.omissionReason = entry.item.required
        ? `Melebihi batas karakter (${maxChars}) — perlu ditinjau pengguna`
        : `Tidak muat dalam batas konteks (${maxChars} karakter)`
    }
    items.push(entry.item)
  }

  const assembledText = assembled.join('\n\n')
  return {
    sourceProfileId: input.sourceProfileId,
    targetProfileId: input.targetProfileId,
    sourceDraftId: input.draft?.id ?? null,
    items,
    omittedItems: items.filter((i) => !i.included),
    assembledText,
    totalChars: assembledText.length,
    maxChars
  }
}
