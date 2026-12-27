import { describe, expect, test } from 'vitest'
import { computeIdleEvictions, computeLruEvictions, HibernateManager } from '../src/main/hibernate-manager'

describe('computeLruEvictions', () => {
  test('tidak ada evicti jika view hidup ≤ batas', () => {
    const liveIds = ['aaa', 'bbb', 'ccc', 'ddd']
    const lastAt = { aaa: 1, bbb: 2, ccc: 3, ddd: 4 }
    expect(computeLruEvictions(liveIds, 'bbb', lastAt, 5)).toEqual([])
    expect(computeLruEvictions(liveIds, 'bbb', lastAt, 4)).toEqual([])
  })

  test('evicti terlama ketika melebihi batas', () => {
    const liveIds = ['aaa', 'bbb', 'ccc', 'ddd']
    const lastAt = { aaa: 1, bbb: 2, ccc: 3, ddd: 4 }
    expect(computeLruEvictions(liveIds, 'bbb', lastAt, 3)).toEqual(['aaa'])
    expect(computeLruEvictions(liveIds, 'bbb', lastAt, 2)).toEqual(['aaa', 'ccc'])
    expect(computeLruEvictions(liveIds, null, lastAt, 2)).toEqual(['aaa', 'bbb'])
  })

  test('profil aktif tidak pernah ditidurkan', () => {
    const liveIds = ['aaa', 'bbb']
    expect(computeLruEvictions(liveIds, 'aaa', { aaa: 1, bbb: 2 }, 1)).toEqual(['bbb'])
    expect(computeLruEvictions(['only'], 'only', { only: 1 }, 1)).toEqual([])
  })

  test('view hidup baru (tanpa timestamp) dianggap paling lama', () => {
    expect(computeLruEvictions(['new', 'old'], null, { old: 100 }, 1)).toEqual(['new'])
  })
})

describe('computeIdleEvictions', () => {
  const liveIds = ['aaa', 'bbb', 'ccc']
  const lastAt = { aaa: 1000, bbb: 2000, ccc: 3000 }
  const now = 10_000

  test('tidurkan yang diam ≥ timeout, kecuali yang aktif', () => {
    expect(computeIdleEvictions(liveIds, 'aaa', lastAt, now, 7000)).toEqual(['bbb', 'ccc'])
    expect(computeIdleEvictions(liveIds, 'ccc', lastAt, now, 7000)).toEqual(['aaa', 'bbb'])
  })

  test('timeout 0 berarti tidak pernah hibernasi otomatis', () => {
    expect(computeIdleEvictions(liveIds, 'aaa', lastAt, now, 0)).toEqual([])
  })

  test('list kosong', () => {
    expect(computeIdleEvictions([], null, {}, now, 1000)).toEqual([])
  })
})

describe('HibernateManager', () => {
  const makeDeps = (opts: { live: string[]; active: string | null; timeoutMs: number; maxActive: number }) => {
    const hibernated: string[] = []
    const deps = {
      getInactiveLiveIds: () => opts.live.filter((id) => id !== opts.active),
      getLiveIds: () => opts.live,
      getActiveId: () => opts.active,
      getLastActiveAt: () => ({}),
      getTimeoutMs: () => opts.timeoutMs,
      getMaxActiveViews: () => opts.maxActive,
      hibernate: (id: string) => {
        hibernated.push(id)
        opts.live = opts.live.filter((x) => x !== id)
        return true
      }
    }
    return { deps, hibernated }
  }

  test('enforceCap menidurkan berlebihan sesuai LRU', () => {
    const { deps, hibernated } = makeDeps({ live: ['a', 'b', 'c', 'd', 'e', 'f'], active: 'f', timeoutMs: 30 * 60_000, maxActive: 4 })
    const mgr = new HibernateManager({ ...deps, now: () => 5000 })
    expect(mgr.enforceCap()).toBe(2)
    expect(hibernated.sort()).toEqual(['a', 'b'])
    expect(deps.getLiveIds()).toEqual(['c', 'd', 'e', 'f'])
  })

  test('tick menidurkan yang melebihi timeout', () => {
    const { deps, hibernated } = makeDeps({ live: ['a', 'b'], active: 'a', timeoutMs: 1000, maxActive: 5 })
    const mgr = new HibernateManager({ ...deps, now: () => 10_000 })
    // lastActiveAt kosong → semua dianggap diam sejak epoch.
    expect(mgr.tick()).toBe(1)
    expect(hibernated).toEqual(['b'])
  })
})
