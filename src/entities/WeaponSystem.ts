import * as T from 'three'
import { inputWeapons } from './WeaponValues'
import { Player } from './Player'
import { Target } from './Vehicle'
import { PhysicsWorld, rayOBB } from '../core/PhysicsWorld'
import { InputManager } from '../core/InputManager'
import { EventBus } from '../core/EventBus'
import { ParticleSystem } from '../systems/ParticleSystem'
import { randomSeed } from '../config/Constants'
const eye = new T.Vector3(),
  dir = new T.Vector3(),
  muzzle = new T.Vector3(),
  aim = new T.Vector3(),
  pellet = new T.Vector3(),
  end = new T.Vector3()
export class WeaponSystem {
  cooldown = 0
  reloadTime = 0
  private reloadGun = -1
  private rng = randomSeed(774)
  constructor(
    private physics: PhysicsWorld,
    private bus: EventBus,
    private fx: ParticleSystem
  ) {}
  update(dt: number, p: Player, input: InputManager, cam: T.PerspectiveCamera, targets: Target[]) {
    this.cooldown = Math.max(0, this.cooldown - dt)
    const s = p.state
    if (this.reloadTime > 0) {
      this.reloadTime -= dt
      if (this.reloadTime <= 0) {
        const g = this.reloadGun,
          n = Math.min(inputWeapons[g].mag - s.mags[g], s.ammo[g])
        s.mags[g] += n
        s.ammo[g] -= n
      }
    }
    if (p.ride) return
    for (let i = 0; i < 4; i++)
      if (input.take('Digit' + (i + 1))) {
        if (s.owned[i]) s.gun = i
        else this.bus.emit('toast', '前往橙色军火机购买' + inputWeapons[i].name)
      }
    if (input.wheel) {
      for (let i = 1; i <= 4; i++) {
        const g = (s.gun + i * Math.sign(input.wheel) + 8) % 4
        if (s.owned[g]) {
          s.gun = g
          break
        }
      }
    }
    const g = s.gun,
      w = inputWeapons[g]
    if (input.take('KeyR')) this.reload(p)
    const trigger = input.click(0) || (g === 2 && input.buttons.has(0))
    if (!trigger || this.cooldown > 0 || this.reloadTime > 0) return
    if (g && s.mags[g] <= 0) {
      this.reload(p)
      return
    }
    this.cooldown = w.interval
    p.combo = (p.combo + 1) % 3
    p.punch = g ? 0.16 : 0.29
    if (g) {
      s.mags[g]--
      s.stats.shots++
      this.bus.emit('crime', 5)
    }
    this.bus.emit('alarm', { x: p.p.x, z: p.p.z })
    this.bus.emit('sound', { kind: 'weapon' + g })
    if (g) this.bus.emit('trauma', 0.08)
    cam.getWorldPosition(eye)
    cam.getWorldDirection(dir)
    const range = g ? w.range : 7
    let best = this.physics.rayScene(eye, dir, range)
    for (const target of targets) {
      if (!target.alive) continue
      best = Math.min(
        best,
        rayOBB(eye, dir, target.p, target.yaw, target.width, target.height, target.depth, best)
      )
    }
    aim.copy(eye).addScaledVector(dir, best)
    p.muzzle(muzzle)
    if (g) this.fx.burst('fire', muzzle.x, muzzle.y, muzzle.z, 3)
    if (!g) {
      muzzle.copy(p.p)
      muzzle.y += 1.1
      aim.copy(muzzle)
      aim.x += Math.sin(p.yaw) * 3
      aim.z += Math.cos(p.yaw) * 3
    }
    let hit = false,
      head = false
    for (let i = 0; i < w.pellets; i++) {
      pellet.subVectors(aim, muzzle).normalize()
      if (g === 3) {
        pellet.x += (this.rng() - 0.5) * 0.11
        pellet.y += (this.rng() - 0.5) * 0.1
        pellet.z += (this.rng() - 0.5) * 0.11
        pellet.normalize()
      }
      let d = this.physics.rayScene(muzzle, pellet, w.range)
      let victim: Target | undefined
      for (const target of targets) {
        if (!target.alive) continue
        const expand = g === 0 ? 0.85 : 0.03
        const n = rayOBB(
          muzzle,
          pellet,
          target.p,
          target.yaw,
          target.width + expand,
          target.height,
          target.depth + expand,
          d
        )
        if (n < d) {
          d = n
          victim = target
        }
      }
      end.copy(muzzle).addScaledVector(pellet, d)
      if (victim) {
        const high = victim.team !== 'vehicle' && end.y > victim.p.y + victim.height * 0.8
        victim.hit(
          w.damage * (high ? 1.85 : 1),
          pellet.x * (g === 0 || g === 3 ? 52 : 9),
          pellet.z * (g === 0 || g === 3 ? 52 : 9)
        )
        hit = true
        head ||= high
        if (victim.team === 'police' || victim.team === 'drone') this.bus.emit('crime', 15)
        else if (victim.team === 'civilian') this.bus.emit('crime', 14)
      }
      if (d < w.range) this.fx.burst('spark', end.x, end.y, end.z, 4)
      if (g) this.fx.trace(muzzle, end, w.color)
    }
    if (hit) {
      this.bus.emit('hit', head)
      this.bus.emit('sound', { kind: 'hit' })
    }
  }
  reload(p: Player) {
    const s = p.state,
      g = s.gun
    if (!g || this.reloadTime > 0 || s.mags[g] >= inputWeapons[g].mag) return
    if (!s.ammo[g]) {
      this.bus.emit('toast', '备用弹药耗尽 · 军火机可补给')
      return
    }
    this.reloadGun = g
    this.reloadTime = g === 3 ? 1.45 : 1.02
    this.bus.emit('sound', { kind: 'reload' })
  }
}
