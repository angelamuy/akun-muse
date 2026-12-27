import { app, BrowserWindow } from 'electron'
import { mkdtempSync, existsSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerIpcHandlers, type IpcContext } from '../src/main/ipc-handlers'
import { HibernateManager } from '../src/main/hibernate-manager'
import { SessionManager } from '../src/main/session-manager'
import { StoreManager } from '../src/main/store-manager'
import { ViewManager } from '../src/main/view-manager'

const phase = process.env.SMOKE_PHASE === '2' ? 2 : 1
const dir = process.env.SMOKE_USERDATA || mkdtempSync(join(tmpdir(), 'akun-muse-smoke-'))
app.setPath('userData', dir)
app.setPath('sessionData', dir)

const log = (...a: unknown[]): void => console.log('[SMOKE]', ...a)
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

async function main(): Promise<void> {
  await app.whenReady()
  const store = new StoreManager({ dir })
  await store.load()
  const sessions = new SessionManager({ partitionsDir: join(dir, 'Partitions') })

  if (phase === 2) {
    // Simulasi startup berikutnya: sapu partisi yatim sebelum sesi dibuat.
    const deletedDir = join(dir, 'Partitions', `profile_${process.env.SMOKE_DELETED_ID}`)
    log('phase2 deleted dir before sweep', existsSync(deletedDir))
    await sessions.purgeStalePartitions(store.getData().profiles.map((p) => p.id))
    log('phase2 deleted dir after sweep', existsSync(deletedDir))
    log(
      'phase2 partitions dir',
      existsSync(join(dir, 'Partitions')) ? readdirSync(join(dir, 'Partitions')).join(',') : '(none)'
    )
    log('userData dir', dir)
    app.exit(0)
    return
  }

  let win: BrowserWindow | null = null
  const getWindow = (): BrowserWindow | null => (win && !win.isDestroyed() ? win : null)
  const views = new ViewManager({
    getWindow,
    sessions,
    getBaseUrl: () => store.getData().settings.baseUrl,
    onRuntimeUpdate: () => undefined,
    onProfilePersist: () => undefined
  })
  const hibernate = new HibernateManager({
    getInactiveLiveIds: () => views.getInactiveLiveIds(),
    getLiveIds: () => views.getLiveIds(),
    getActiveId: () => views.getActiveId(),
    getLastActiveAt: () => views.getLastActiveAt(),
    getTimeoutMs: () => store.getData().settings.defaultHibernateMinutes * 60_000,
    getMaxActiveViews: () => store.getData().settings.maxActiveViews,
    hibernate: (id) => views.hibernate(id)
  })
  const ctx: IpcContext = { store, sessions, views, hibernate, getWindow }
  registerIpcHandlers(ctx)

  win = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      preload: join(__dirname, '../preload/index.js')
    }
  })
  await win.loadFile(join(__dirname, '../renderer/index.html'))
  await sleep(1500)

  const invoke = (path: string, ...args: unknown[]): Promise<unknown> =>
    win!.webContents.executeJavaScript(`(${path})(${args.map((a) => JSON.stringify(a)).join(',')})`)

  const snap = (await invoke('window.akunMuse.workspace.getAll')) as { data: { profiles: unknown[] } }
  log('initial profiles', snap.data.profiles.length)

  const p1 = (await invoke(
    'window.akunMuse.profiles.create',
    { name: 'nano', avatarText: 'NA', avatarColor: '#6366F1', folderId: null }
  )) as { id: string }
  await sleep(3000)
  const p2 = (await invoke(
    'window.akunMuse.profiles.create',
    { name: 'taspromo', avatarText: 'TA', avatarColor: '#10B981', folderId: null }
  )) as { id: string }
  log('created', p1.id.slice(0, 8), p2.id.slice(0, 8))

  await invoke('window.akunMuse.view.syncBounds', { x: 272, y: 36, width: 900, height: 700 })
  await sleep(5000)

  const rt = (await invoke('window.akunMuse.workspace.getAll')) as {
    runtime: Record<string, { state: string; currentUrl: string }>
  }
  log('runtime', JSON.stringify(rt.runtime))

  const ov = (await invoke('window.akunMuse.view.setOverlayMode', true)) as { snapshotDataUrl?: string }
  log('overlay snapshot?', !!ov.snapshotDataUrl, ov.snapshotDataUrl ? ov.snapshotDataUrl.length : 0)
  await invoke('window.akunMuse.view.setOverlayMode', false)

  await invoke('window.akunMuse.view.activate', p1.id)
  await invoke('window.akunMuse.view.hibernate', p2.id)
  const rt2 = (await invoke('window.akunMuse.workspace.getAll')) as { runtime: Record<string, { state: string }> }
  log('after hibernate', JSON.stringify(rt2.runtime))

  const t0 = Date.now()
  await invoke('window.akunMuse.profiles.delete', p2.id)
  log('delete took ms', Date.now() - t0)
  const snap3 = (await invoke('window.akunMuse.workspace.getAll')) as { data: { profiles: unknown[] } }
  log('after delete profiles', snap3.data.profiles.length)
  log('partitions dir after delete', existsSync(join(dir, 'Partitions')) ? readdirSync(join(dir, 'Partitions')).join(',') : '(none)')
  log('userData dir', dir)

  // Simpan konteks untuk fase 2 (startup berikutnya).
  writeFileSync(join(__dirname, 'phase2.json'), JSON.stringify({ dir, deletedId: p2.id }))

  win.destroy()
  app.exit(0)
}

void main().catch((e) => {
  console.error('[SMOKE] FAIL', e)
  app.exit(1)
})
