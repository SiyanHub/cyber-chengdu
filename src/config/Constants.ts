export const WORLD = 600,
  STEP = 1 / 60,
  MAX_DT = 0.05,
  GRAVITY = 19
export const SPAWN = { x: -7, z: -43 }
export const RIVER = { north: 200, south: 250, level: -1.8 }
export const CASH = { start: 500, food: 50, paint: 200, chip: 1000, stunt: 500 }
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export const dist2 = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2
export type Point = { x: number; z: number }
export function randomSeed(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export type Quality = 'high' | 'medium' | 'low'
export const TIME_NAMES = ['午夜', '阴雾午后', '紫霞黄昏', '晴朗清晨'] as const
export const WEATHER_NAMES = ['细雨', '薄雾', '晴朗'] as const
