import { useState } from 'react'
import { Copy } from 'lucide-react'
import type { ContextContinuationPreview } from '../../../../shared/types'
import { useAppStore } from '../../store/useAppStore'
import { Modal, inputClass, labelClass, primaryBtnClass, secondaryBtnClass } from './Modal'

/** CT-01 (P1): Pratinjau kelanjutan percakapan berdasarkan prioritas tanpa menyalin arsip diam-diam. */
export function ContinueContextModal({
  sourceProfileId,
  onClose
}: {
  sourceProfileId: string
  onClose: () => void
}): React.JSX.Element {
  const snap = useAppStore((s) => s.snap)
  const showToast = useAppStore((s) => s.showToast)
  const drafts = snap.drafts.filter((d) => d.profileId === sourceProfileId)

  const [targetProfileId, setTargetProfileId] = useState(sourceProfileId)
  const [sourceDraftId, setSourceDraftId] = useState(drafts[0]?.id ?? '')
  const [extraText, setExtraText] = useState('')
  const [maxChars, setMaxChars] = useState(4000)
  const [preview, setPreview] = useState<ContextContinuationPreview | null>(null)

  const build = async (): Promise<void> => {
    const res = await window.akunMuse.drafts.previewContext({
      sourceProfileId,
      targetProfileId,
      sourceDraftId: sourceDraftId || null,
      maxChars,
      extraText,
      requiredMediaIds: [],
      optionalMediaIds: []
    })
    setPreview(res)
  }

  return (
    <Modal title="Lanjutkan Percakapan (CT-01)" subtitle="Susun pratinjau konteks berdasarkan prioritas. Perubahan profil tidak menyalin data secara otomatis." onClose={onClose} width={540}>
      <div className="space-y-3.5 text-[12.5px]">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Profil Tujuan
            </label>
            <select value={targetProfileId} onChange={(e) => setTargetProfileId(e.target.value)} className={inputClass}>
              {snap.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.alias}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
              Batas Karakter
            </label>
            <input type="number" min={200} max={50000} value={maxChars} onChange={(e) => setMaxChars(Number(e.target.value))} className={inputClass} />
          </div>
        </div>

        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Draf Asal
          </label>
          <select value={sourceDraftId} onChange={(e) => setSourceDraftId(e.target.value)} className={inputClass}>
            <option value="">(Tanpa draf)</option>
            {drafts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass} style={{ color: 'var(--text-muted)' }}>
            Instruksi Terbaru &amp; Batasan (Prioritas 1)
          </label>
          <textarea rows={3} value={extraText} onChange={(e) => setExtraText(e.target.value)} className="input-field w-full rounded-xl border p-3 text-[12.5px]" />
        </div>

        <button type="button" onClick={() => void build()} className={primaryBtnClass}>
          Buat Pratinjau Konteks
        </button>

        {preview && (
          <div className="space-y-2 rounded-2xl border p-3" style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <strong>Pratinjau ({preview.totalChars}/{preview.maxChars} karakter)</strong>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(preview.assembledText)
                  showToast('Konteks disalin ke clipboard.', 'success')
                }}
                className="flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                style={{ borderColor: 'var(--border)' }}
              >
                <Copy size={11} /> Salin
              </button>
            </div>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-xl border p-2.5 font-mono text-[11px]" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              {preview.assembledText || '(Kosong)'}
            </pre>
            {preview.omittedItems.length > 0 && (
              <div className="text-[11.5px]" style={{ color: 'var(--warn)' }}>
                <strong>Materi tidak ikut terbawa:</strong>
                <ul className="list-disc pl-4">
                  {preview.omittedItems.map((o) => (
                    <li key={o.id}>
                      {o.label}: {o.omissionReason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button type="button" onClick={onClose} className={secondaryBtnClass} style={{ borderColor: 'var(--border)' }}>
            Tutup
          </button>
        </div>
      </div>
    </Modal>
  )
}
