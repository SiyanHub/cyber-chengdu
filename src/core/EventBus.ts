export interface Events {
  toast: string
  sound: { kind: string; amount?: number }
  trauma: number
  crime: number
  hit: boolean
  hurt: number
  interact: undefined
  menu: string
  reset: 'hospital' | 'arrest'
  effect: { kind: string; x: number; y: number; z: number; amount?: number }
  alarm: { x: number; z: number }
  paint: undefined
}
export class EventBus {
  private slots = new Map<keyof Events, Set<(data: never) => void>>()
  on<K extends keyof Events>(type: K, fn: (data: Events[K]) => void) {
    let set = this.slots.get(type)
    if (!set) {
      set = new Set()
      this.slots.set(type, set)
    }
    set.add(fn as (data: never) => void)
    return () => set.delete(fn as (data: never) => void)
  }
  emit<K extends keyof Events>(type: K, data: Events[K]) {
    this.slots.get(type)?.forEach((fn) => fn(data as never))
  }
}
