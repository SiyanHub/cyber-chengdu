import * as T from 'three'
import { CrowdView, type Figure } from './CrowdView'
import { Session } from '../core/Session'
import { type Target } from './Vehicle'
import { angleDelta, randomSeed } from '../config/Constants'
type Tactic = 'patrol' | 'alert' | 'chase' | 'cover' | 'fire' | 'down'
const sight = new T.Vector3(),
  victim = new T.Vector3(),
  muzzle = new T.Vector3()
export class Enemy implements Target, Figure {
  p = new T.Vector3()
  phase = 0
  fallen = 0
  armed = true
  alive = true
  width = 0.68
  height = 1.94
  depth = 0.58
  yaw = 0
  hp = 95
  tactic: Tactic = 'patrol'
  timer = 0.5
  shot = 1.3
  age = 0
  vx = 0
  vz = 0
  color: number
  seen = false
  constructor(
    public team: string,
    x: number,
    z: number,
    public id: number,
    public home: T.Vector3
  ) {
    this.p.set(x, 0, z)
    this.color = team === 'police' ? 0x49698e : 0xb45d60
  }
  hit(n: number, dx: number, dz: number) {
    if (!this.alive) return
    this.hp -= n
    this.vx += dx * 0.09
    this.vz += dz * 0.09
    this.tactic = 'alert'
    if (this.hp <= 0) {
      this.alive = false
      this.tactic = 'down'
      this.fallen = 1
      this.age = 0
    }
  }
}
export class EnemyAI {
  actors: Enemy[] = []
  private view: CrowdView
  private rng = randomSeed(650)
  constructor(private g: Session) {
    this.view = new CrowdView(g.engine.scene, 70)
  }
  spawn(x: number, z: number, team: string, id = -1) {
    const a = new Enemy(team, x, z, id, new T.Vector3(x, 0, z))
    this.g.city.physics.placeOpen(a.p, x, z, 0.75, 2)
    a.home.copy(a.p)
    a.shot = 0.9 + this.rng() * 2
    a.hp = team === 'police' ? 118 : 82
    this.actors.push(a)
    return a
  }
  clear(team: string) {
    for (let i = this.actors.length - 1; i >= 0; i--)
      if (this.actors[i].team === team) this.actors.splice(i, 1)
  }
  update(dt: number) {
    const g = this.g,
      focus = g.player.focus
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i]
      a.age += dt
      a.timer -= dt
      a.shot -= dt
      if (Math.abs(a.vx) + Math.abs(a.vz) > 0.05) {
        g.city.physics.slide(a.p, a.vx * dt, a.vz * dt, 0.34)
        a.vx *= 0.91
        a.vz *= 0.91
      }
      if (!a.alive) {
        if (a.age > 13) this.actors.splice(i, 1)
        continue
      }
      const dx = focus.x - a.p.x,
        dz = focus.z - a.p.z,
        dist = Math.hypot(dx, dz) || 0.01
      sight.copy(a.p)
      sight.y += 1.5
      victim.copy(focus)
      victim.y += 1.1
      a.seen = dist < 75 && g.city.physics.visible(sight, victim)
      if (a.timer <= 0) {
        if (dist > 82) a.tactic = 'patrol'
        else if (!a.seen || dist > 25) a.tactic = 'chase'
        else if (dist < 5) a.tactic = 'fire'
        else a.tactic = this.rng() > 0.42 ? 'fire' : 'cover'
        a.timer = 0.8 + this.rng() * 1.1
      }
      let mx = 0,
        mz = 0
      const sign = i % 2 ? 1 : -1
      if (a.tactic === 'patrol') {
        mx = Math.sin(a.age * 0.35 + i)
        mz = Math.cos(a.age * 0.35 + i)
      }
      if (a.tactic === 'chase' || a.tactic === 'alert') {
        mx = (dx / dist) * 4
        mz = (dz / dist) * 4
      }
      if (a.tactic === 'cover') {
        mx = (dz / dist) * sign * 2.4
        mz = (-dx / dist) * sign * 2.4
        if (a.team === 'police') {
          for (const car of g.fleet.cars) {
            if (car.driver !== 'police' || car.p.distanceToSquared(a.p) > 140) continue
            const cx = car.p.x - (dx / dist) * 2 + (dz / dist) * sign * 1.8,
              cz = car.p.z - (dz / dist) * 2 - (dx / dist) * sign * 1.8
            mx = (cx - a.p.x) * 0.9
            mz = (cz - a.p.z) * 0.9
            break
          }
        }
      }
      const wall = g.city.physics.slide(a.p, mx * dt, mz * dt, 0.33)
      if (wall) g.city.physics.slide(a.p, mz * dt * sign, -mx * dt * sign, 0.33)
      a.p.y = g.city.physics.ground(a.p.x, a.p.z)
      g.city.physics.recover(a.p)
      a.yaw += angleDelta(a.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 7)
      a.phase += Math.hypot(mx, mz) * dt * 3
      if (a.seen && dist < 45 && a.shot <= 0 && a.tactic !== 'cover') {
        muzzle.copy(sight)
        muzzle.y -= 0.18
        this.g.fx.trace(muzzle, victim, a.team === 'police' ? 0x72a5ff : 0xff6b85)
        a.shot = 1.4 + this.rng() * 1.7
        if (this.rng() < (g.player.sprinting ? 0.37 : 0.7)) {
          if (g.player.ride) g.player.ride.hit(4.5, 0, 0)
          else g.bus.emit('hurt', 4.5)
        }
        if (dist < 30) g.bus.emit('sound', { kind: 'enemy', amount: 0.25 })
      }
      const car = g.player.ride
      if (car && car.speed > 18 && car.p.distanceToSquared(a.p) < 5) {
        a.hit(car.speed * 2, car.v.x, car.v.z)
        if (a.team === 'police') g.bus.emit('crime', 16)
      }
    }
  }
  render() {
    this.view.render(this.actors, this.g.player.focus)
  }
}
