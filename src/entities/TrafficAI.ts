import * as T from 'three'
import { Session } from '../core/Session'
import { angleDelta, clamp, randomSeed, type Point } from '../config/Constants'
import { Vehicle, coasting, type Drive } from './Vehicle'
import { type RoadNode } from '../world/RoadNetwork'
const cmd: Drive = { gas: 0, steer: 0, brake: false, boost: false },
  target = { x: 0, z: 0 },
  eye = new T.Vector3(),
  ahead = new T.Vector3()
export function steerTo(v: Vehicle, x: number, z: number, speed: number, dt: number, g: Session) {
  const delta = angleDelta(v.yaw, Math.atan2(x - v.p.x, z - v.p.z))
  cmd.steer = clamp(delta * 1.8, -1, 1)
  const desired = Math.min(
    speed * (Math.abs(delta) > 1.3 ? 0.38 : Math.abs(delta) > 0.6 ? 0.68 : 1),
    Math.max(4, Math.hypot(x - v.p.x, z - v.p.z) * 0.65)
  )
  cmd.gas = v.long < desired ? 1 : v.long > desired + 1 ? -0.65 : 0
  cmd.brake = desired < 0.4 && v.speed < 7
  cmd.boost = false
  v.update(dt, cmd, g.city.physics, g.fx)
}
interface Route {
  v: Vehicle
  prev: RoadNode
  next: RoadNode
  wait: number
  congestion: number
}
function followingSpeed(p: Point, v: Vehicle, s: number, c: number, current: number) {
  const x = p.x - v.p.x,
    z = p.z - v.p.z,
    f = x * s + z * c
  return f > 0 && f < 14 && Math.abs(x * c - z * s) < 2.1
    ? Math.min(current, Math.max(0, (f - 4) * 0.9))
    : current
}
export class TrafficAI {
  routes: Route[] = []
  private rng = randomSeed(9901)
  private pairWait = 0
  constructor(private g: Session) {
    for (let i = 0; i < 34; i++) {
      const roads = g.city.roads,
        n =
          i < 12
            ? roads.nearest(((i % 4) - 1) * 100, (Math.floor(i / 4) - 1) * 100)
            : roads.nodes[Math.floor(this.rng() * roads.nodes.length)]
      const next = roads.nodes[n.links[Math.floor(this.rng() * n.links.length)]],
        dx = next.x - n.x,
        dz = next.z - n.z,
        len = Math.hypot(dx, dz),
        t = 0.18 + this.rng() * 0.58
      const k = [1, 4, 1, 2, 5, 4, 0][i % 7],
        v = g.fleet.add(
          k,
          n.x + t * dx - (dz / len) * 3.2,
          n.z + t * dz + (dx / len) * 3.2,
          Math.atan2(dx, dz),
          'traffic'
        )
      v.paint = [v.paint, 0xc7c6b2, 0x7399b0, 0xbc96a2][i % 4]
      this.routes.push({ v, prev: n, next, wait: 0, congestion: 0 })
    }
  }
  update(dt: number) {
    const { city, fleet, player } = this.g
    this.pairWait = Math.max(0, this.pairWait - dt)
    for (const r of this.routes) {
      const v = r.v
      if (v.driver !== 'traffic' || !v.alive || !v.active) {
        r.wait += dt
        if (r.wait >= 8) {
          let n = city.roads.nodes[Math.floor(this.rng() * city.roads.nodes.length)]
          if ((n.x - player.focus.x) ** 2 + (n.z - player.focus.z) ** 2 < 10000)
            n = city.roads.nodes[(n.id + 55) % city.roads.nodes.length]
          const next = city.roads.nodes[n.links[Math.floor(this.rng() * n.links.length)]],
            yaw = Math.atan2(next.x - n.x, next.z - n.z)
          if (!v.alive && v.p.distanceToSquared(player.focus) > 75 * 75) v.active = false
          r.prev = n
          r.next = next
          r.v = fleet.add(
            v.kind,
            n.x - Math.cos(yaw) * 3.2 + Math.sin(yaw) * 9,
            n.z + Math.sin(yaw) * 3.2 + Math.cos(yaw) * 9,
            yaw,
            'traffic'
          )
          r.wait = r.congestion = 0
        }
        continue
      }
      if (v.skid > 0) {
        v.update(dt, coasting, city.physics, this.g.fx)
        continue
      }
      const dx = r.next.x - r.prev.x,
        dz = r.next.z - r.prev.z,
        len = Math.hypot(dx, dz) || 1
      target.x = r.next.x - (dz / len) * 3.2
      target.z = r.next.z + (dx / len) * 3.2
      const dist = Math.hypot(target.x - v.p.x, target.z - v.p.z)
      let speed = 8 + (r.next.id % 7)
      if (dist < 19 && dist > 5 && !city.roads.green(r.next, Math.abs(dz) > 0))
        speed = Math.max(0, (dist - 10) * 0.9)
      if (dist < 5.5) {
        const links = r.next.links
        let pick = links[Math.floor(this.rng() * links.length)]
        if (pick === r.prev.id && links.length > 1) pick = links[(links.indexOf(pick) + 1) % links.length]
        r.prev = r.next
        r.next = city.roads.nodes[pick]
        continue
      }
      const s = Math.sin(v.yaw),
        c = Math.cos(v.yaw)
      eye.copy(v.p)
      eye.y += 0.75
      ahead.set(s, 0, c)
      const clearance = city.physics.ray(eye, ahead, 12)
      if (clearance < 9) speed = Math.min(speed, Math.max(0, (clearance - 2) * 0.85))
      for (const other of fleet.cars)
        if (other !== v && other.active && other.alive) speed = followingSpeed(other.p, v, s, c, speed)
      if (!player.ride) speed = followingSpeed(player.p, v, s, c, speed)
      r.wait = speed < 1 ? r.wait + dt : 0
      if (r.wait > 4 && v.p.distanceToSquared(player.focus) < 48 * 48) {
        this.g.bus.emit('sound', { kind: 'horn', amount: 0.28 })
        r.wait = -4
      }
      r.congestion = v.speed < 1 ? r.congestion + dt : 0
      if (r.congestion > 29 && v.p.distanceToSquared(player.focus) > 80 * 80) {
        v.p.set(r.prev.x - (dz / len) * 3, 0, r.prev.z + (dx / len) * 3)
        v.yaw = Math.atan2(dx, dz)
        r.congestion = 0
      }
      steerTo(v, target.x, target.z, speed, dt, this.g)
    }
    const active = player.ride
    if (active && active.speed > 8 && !this.pairWait) {
      for (const v of fleet.cars) {
        if (v === active || !v.active || !v.alive || Math.abs(active.p.y - v.p.y) > 2) continue
        const dx = v.p.x - active.p.x,
          dz = v.p.z - active.p.z
        if (Math.abs(dx) + Math.abs(dz) > 7) continue
        const s = Math.sin(v.yaw),
          c = Math.cos(v.yaw)
        if (
          Math.abs(dx * c - dz * s) > (v.width + active.width) * 0.48 ||
          Math.abs(dx * s + dz * c) > (v.depth + active.depth) * 0.47
        )
          continue
        const n = Math.hypot(dx, dz) || 1,
          impact = Math.hypot(v.v.x - active.v.x, v.v.z - active.v.z)
        if (impact < 2) continue
        v.v.addScaledVector(active.v, active.kind === 5 ? 0.95 : 0.55)
        v.skid = 1.35
        v.hit(impact * (active.kind === 5 ? 1.6 : 0.8), (dx / n) * 25, (dz / n) * 25)
        active.hit(impact * 0.39, 0, 0)
        active.v.multiplyScalar(0.7)
        city.physics.slide(v.p, (dx / n) * 0.65, (dz / n) * 0.65, v.width * 0.5)
        this.g.bus.emit('trauma', 0.35)
        this.g.bus.emit('sound', { kind: 'crash' })
        this.g.bus.emit('alarm', active.p)
        if (v.driver === 'police') this.g.bus.emit('crime', 12)
        this.pairWait = 0.6
        break
      }
    }
  }
}
