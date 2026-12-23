import { CASH, SPAWN } from '../config/Constants'
export interface SavedVehicle {
  x: number
  y: number
  z: number
  yaw: number
  hp: number
  paint: number
  nitro: number
}
export interface ResumeJob {
  id: number
  step: number
  elapsed: number
  charge: number
  stage: number
  remaining?: number[]
  race?: number[]
  assigned?: SavedVehicle & { occupied: boolean }
  rivalCars?: SavedVehicle[]
}
export class GameState {
  cash: number = CASH.start
  hp = 100
  armor = 40
  stamina = 100
  gun = 1
  owned = [true, true, false, false]
  mags = [0, 12, 30, 6]
  ammo = [0, 72, 0, 0]
  chips: number[] = []
  jumps: number[] = []
  completed: number[] = []
  stats = { km: 0, shots: 0, arrests: 0, deaths: 0 }
  time = 0
  weather = 0
  heat = 0
  hacked = false
  x: number = SPAWN.x
  z: number = SPAWN.z
  y = 0
  yaw = 0
  ride = -1
  carHp = 100
  paint = -1
  nitro = 100
  job: ResumeJob | null = null
  retryJob = -1
  radio = 0
  spend(price: number) {
    if (this.cash < price) return false
    this.cash -= price
    return true
  }
  damage(n: number) {
    const absorb = Math.min(this.armor, n * 0.7)
    this.armor -= absorb
    this.hp = Math.max(0, this.hp - n + absorb)
  }
}
