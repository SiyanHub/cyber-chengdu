import { GameState } from './GameState'
import { clamp, type Quality } from '../config/Constants'
export interface Prefs {
  quality: Quality
  volume: number
  sensitivity: number
}
const key = 'tianfu.world.v1',
  pref = 'tianfu.preferences.v1'
function objectAt(key: string): Record<string, unknown> | null {
  try {
    const obj = JSON.parse(localStorage.getItem(key) ?? 'null')
    return obj && typeof obj === 'object' ? obj : null
  } catch {
    return null
  }
}
function numbers(value: unknown, limit: number) {
  return Array.isArray(value)
    ? ([...new Set(value.filter((n) => Number.isInteger(n) && n >= 0 && n < limit))] as number[])
    : []
}
export class SaveSystem {
  get exists() {
    return objectAt(key)?.version === 1
  }
  load(): GameState {
    const s = new GameState(),
      o = objectAt(key)
    if (!o || o.version !== 1) return s
    for (const k of [
      'cash',
      'hp',
      'armor',
      'stamina',
      'gun',
      'time',
      'weather',
      'heat',
      'x',
      'y',
      'z',
      'yaw',
      'ride',
      'carHp',
      'paint',
      'nitro',
      'retryJob',
      'radio',
    ] as const)
      if (typeof o[k] === 'number' && Number.isFinite(o[k])) s[k] = o[k] as number
    s.hp = clamp(s.hp, 0, 100)
    s.armor = clamp(s.armor, 0, 100)
    s.nitro = clamp(s.nitro, 0, 100)
    s.cash = Math.max(0, Math.floor(s.cash))
    s.carHp = clamp(s.carHp, 0, 100)
    s.time = clamp(Math.floor(s.time), 0, 3)
    s.weather = clamp(Math.floor(s.weather), 0, 2)
    s.ride = clamp(Math.floor(s.ride), -1, 5)
    s.radio = clamp(Math.floor(s.radio), 0, 3)
    s.retryJob = clamp(Math.floor(s.retryJob), -1, 4)
    s.chips = numbers(o.chips, 10)
    s.jumps = numbers(o.jumps, 8)
    s.completed = numbers(o.completed, 5)
    s.hacked = o.hacked === true
    for (const k of ['owned', 'mags', 'ammo'] as const) {
      const a = o[k]
      if (Array.isArray(a) && a.length === 4) {
        if (k === 'owned') s.owned = a.map(Boolean)
        else s[k] = a.map((n) => Math.max(0, Math.floor(Number(n) || 0)))
      }
    }
    s.owned[0] = s.owned[1] = true
    if (!s.owned[s.gun]) s.gun = 1
    if (o.stats && typeof o.stats === 'object')
      for (const k of Object.keys(s.stats) as (keyof typeof s.stats)[]) {
        const n = (o.stats as Record<string, unknown>)[k]
        if (typeof n === 'number' && Number.isFinite(n)) s.stats[k] = n
      }
    const j = o.job as GameState['job']
    if (
      j &&
      [j.id, j.step, j.elapsed, j.charge, j.stage].every(Number.isFinite) &&
      Number.isInteger(j.id) &&
      j.id >= 0 &&
      j.id < 5
    ) {
      j.step = clamp(Math.floor(j.step), 0, j.id === 0 ? 4 : j.id === 1 ? 11 : 0)
      j.stage = clamp(Math.floor(j.stage), -1, 1)
      if (j.remaining !== undefined) j.remaining = numbers(j.remaining, 10)
      if (j.race !== undefined)
        j.race = Array.isArray(j.race)
          ? j.race.slice(0, 3).map((n) => (Number.isFinite(n) ? clamp(n, 0, 12) : 0))
          : undefined
      s.job = j
    }
    return s
  }
  save(s: GameState) {
    try {
      localStorage.setItem(key, JSON.stringify({ ...s, version: 1 }))
      return true
    } catch {
      return false
    }
  }
  prefs(): Prefs {
    const o = objectAt(pref)
    return {
      quality: o?.quality === 'low' || o?.quality === 'medium' ? o.quality : 'high',
      volume: clamp(Number(o?.volume ?? 0.55), 0, 1),
      sensitivity: clamp(Number(o?.sensitivity ?? 1), 0.3, 2.5),
    }
  }
  setPrefs(p: Prefs) {
    try {
      localStorage.setItem(pref, JSON.stringify(p))
    } catch {
      return false
    }
    return true
  }
}
