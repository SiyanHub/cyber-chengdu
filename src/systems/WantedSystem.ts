import * as T from 'three'
import { Session } from '../core/Session'
import { Vehicle } from '../entities/Vehicle'
import { EnemyAI } from '../entities/EnemyAI'
import { DroneAI } from '../entities/DroneAI'
import { steerTo } from '../entities/TrafficAI'
import { clamp, type Point } from '../config/Constants'
const thresholds = [0, 5, 35, 78, 135, 210]
const a = new T.Vector3(),
  b = new T.Vector3()
interface Unit {
  car: Vehicle
  deployed: boolean
  path: Point[]
  leg: number
  repath: number
}
export class WantedSystem {
  stars = 0
  escape = 0
  arrest = 0
  visible = false
  units: Unit[] = []
  private reinforce = 0
  private count = 0
  constructor(
    private g: Session,
    private enemies: EnemyAI,
    private drones: DroneAI
  ) {
    g.bus.on('crime', (n) => this.add(n))
    g.bus.on('paint', () => this.clear())
    this.add(0)
  }
  add(n: number) {
    const s = this.g.state
    s.heat = clamp(s.heat + n, 0, 275)
    this.stars = 0
    for (let i = 1; i <= 5; i++) if (s.heat >= thresholds[i]) this.stars = i
    if (n > 0) this.escape = 0
  }
  setStars(stars: number) {
    if (!stars) {
      this.clear()
      return
    }
    this.g.state.heat = thresholds[clamp(stars, 1, 5)]
    this.add(0)
    this.escape = 0
    this.reinforce = 0
  }
  clear() {
    this.stars = this.escape = this.arrest = this.g.state.heat = 0
    this.visible = false
    for (const u of this.units) {
      if (u.car.driver !== 'player') {
        u.car.driver = 'parked'
        u.car.active = false
      }
      u.car.siren = false
    }
    this.units.length = 0
    this.enemies.clear('police')
    this.drones.clear('police')
  }
  update(dt: number) {
    if (!this.stars) return
    const { player, city, fleet, bus } = this.g,
      p = player.focus
    this.reinforce -= dt
    if (this.reinforce <= 0) {
      this.reinforce = 5
      for (let i = this.units.length - 1; i >= 0; i--)
        if (!this.units[i].car.alive || this.units[i].car.driver !== 'police') this.units.splice(i, 1)
      const needed = [0, 1, 2, 2, 3, 4][this.stars]
      if (this.units.length < needed) {
        const n = this.count++,
          angle = n * 2.399 + 1.1,
          node = city.roads.nearest(p.x + Math.sin(angle) * 66, p.z + Math.cos(angle) * 66)
        const v = fleet.add(
          3,
          node.x + (n % 2 ? 4 : -4),
          node.z + 7,
          Math.atan2(p.x - node.x, p.z - node.z),
          'police'
        )
        v.siren = true
        this.units.push({ car: v, deployed: false, path: [], leg: 0, repath: 0 })
      }
      const air = this.stars < 3 ? 0 : this.stars - 2,
        live = this.drones.actors.filter((d) => d.faction === 'police' && d.alive).length
      if (live < air) {
        const i = this.count++
        this.drones.spawn(p.x + Math.sin(i * 2.4) * 57, p.z + Math.cos(i * 2.4) * 57, 'police')
      }
    }
    this.visible = false
    let close = false
    b.copy(p)
    b.y += 1.3
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i],
        v = u.car
      if (!v.alive || v.driver !== 'police') continue
      const dx = p.x - v.p.x,
        dz = p.z - v.p.z,
        dist = Math.hypot(dx, dz)
      a.copy(v.p)
      a.y += 1.45
      const seen = dist < 69 && city.physics.visible(a, b)
      this.visible ||= seen
      if (dist < 21 && !u.deployed && (this.stars >= 2 || dist < 9)) {
        u.deployed = true
        this.enemies.spawn(v.p.x + 2, v.p.z, 'police')
      }
      u.repath -= dt
      let tx = p.x + (i % 2 ? 2 : -2),
        tz = p.z
      if (!seen && dist > 22) {
        if (u.repath <= 0 || !u.path.length) {
          u.path = city.roads.path(v.p, p)
          u.leg = 1
          u.repath = 3.5
        }
        const point = u.path[Math.min(u.leg, u.path.length - 1)]
        if (point) {
          tx = point.x
          tz = point.z
          if ((tx - v.p.x) ** 2 + (tz - v.p.z) ** 2 < 49) u.leg++
        }
      }
      steerTo(
        v,
        tx,
        tz,
        dist < 4 || (u.deployed && dist < 15) ? 0 : Math.min(12 + this.stars * 4, dist * 0.8),
        dt,
        this.g
      )
    }
    for (const e of this.enemies.actors)
      if (e.team === 'police' && e.alive) {
        this.visible ||= e.seen
        if (e.seen && e.p.distanceToSquared(p) < 16) close = true
      }
    for (const d of this.drones.actors) if (d.faction === 'police' && d.alive) this.visible ||= d.seen
    this.escape = this.visible ? 0 : this.escape + dt
    if (this.escape >= 15) {
      this.clear()
      bus.emit('toast', '已摆脱追捕')
      return
    }
    this.arrest = close && (!player.ride || player.ride.speed < 5) ? this.arrest + dt : 0
    if (this.arrest >= 3) {
      this.clear()
      bus.emit('reset', 'arrest')
    }
  }
}
