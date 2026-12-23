import { Vector3 } from 'three'
import { WORLD, clamp, type Point } from '../config/Constants'
export interface Collider {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  bottom: number
  top: number
  stamp: number
}
export interface Incline extends Point {
  width: number
  length: number
  height: number
  yaw: number
  base: number
}
const rayVector = new Vector3(),
  localOrigin = new Vector3(),
  localDir = new Vector3()
const cell = 32,
  gridKey = (x: number, z: number) => x * 1024 + z
export function slab(
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  max: number
) {
  let lo = 0,
    hi = max
  for (let i = 0; i < 3; i++) {
    const o = i === 0 ? x : i === 1 ? y : z,
      d = i === 0 ? dx : i === 1 ? dy : dz,
      a = i === 0 ? x0 : i === 1 ? y0 : z0,
      b = i === 0 ? x1 : i === 1 ? y1 : z1
    if (Math.abs(d) < 1e-8) {
      if (o < a || o > b) return max
      continue
    }
    const p = (a - o) / d,
      q = (b - o) / d
    lo = Math.max(lo, Math.min(p, q))
    hi = Math.min(hi, Math.max(p, q))
    if (lo > hi) return max
  }
  return lo
}
export function rayOBB(
  origin: Vector3,
  dir: Vector3,
  center: Vector3,
  yaw: number,
  w: number,
  h: number,
  d: number,
  max: number
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  localOrigin.copy(origin).sub(center)
  const x = localOrigin.x,
    z = localOrigin.z
  localOrigin.set(c * x - s * z, localOrigin.y, s * x + c * z)
  localDir.set(c * dir.x - s * dir.z, dir.y, s * dir.x + c * dir.z)
  return slab(
    localOrigin.x,
    localOrigin.y,
    localOrigin.z,
    localDir.x,
    localDir.y,
    localDir.z,
    -w / 2,
    w / 2,
    0,
    h,
    -d / 2,
    d / 2,
    max
  )
}
export class PhysicsWorld {
  all: Collider[] = []
  private bins = new Map<number, Collider[]>()
  inclines: Incline[] = []
  private serial = 0
  surface: (x: number, z: number) => number = () => 0
  nearest: (x: number, z: number) => Point = (x, z) => ({ x: clamp(x, -500, 500), z: clamp(z, -500, 500) })
  add(x: number, z: number, w: number, d: number, top: number, bottom = 0) {
    const b: Collider = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      top,
      bottom,
      stamp: 0,
    }
    this.all.push(b)
    for (let i = Math.floor(b.minX / cell); i <= Math.floor(b.maxX / cell); i++)
      for (let j = Math.floor(b.minZ / cell); j <= Math.floor(b.maxZ / cell); j++) {
        const k = gridKey(i, j)
        let list = this.bins.get(k)
        if (!list) {
          list = []
          this.bins.set(k, list)
        }
        list.push(b)
      }
    return b
  }
  blocked(x: number, z: number, r: number, y: number, h = 1.6) {
    for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++)
      for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) {
        const list = this.bins.get(gridKey(i, j))
        if (!list) continue
        for (const b of list)
          if (
            y + h > b.bottom + 0.04 &&
            y < b.top - 0.18 &&
            x + r > b.minX &&
            x - r < b.maxX &&
            z + r > b.minZ &&
            z - r < b.maxZ
          )
            return true
      }
    return false
  }
  slide(pos: Vector3, dx: number, dz: number, r: number, h = 1.6) {
    let hit = 0
    const count = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / Math.max(0.45, r)))
    dx /= count
    dz /= count
    for (let i = 0; i < count; i++) {
      if (!this.blocked(pos.x + dx, pos.z, r, pos.y, h)) pos.x += dx
      else hit |= 1
      if (!this.blocked(pos.x, pos.z + dz, r, pos.y, h)) pos.z += dz
      else hit |= 2
    }
    return hit
  }
  ground(x: number, z: number) {
    let g = this.surface(x, z)
    for (const r of this.inclines) {
      const dx = x - r.x,
        dz = z - r.z
      if (Math.abs(dx) + Math.abs(dz) > r.width + r.length) continue
      const c = Math.cos(r.yaw),
        s = Math.sin(r.yaw),
        u = c * dx - s * dz,
        v = s * dx + c * dz
      if (Math.abs(u) <= r.width / 2 && Math.abs(v) <= r.length / 2)
        g = Math.max(g, r.base + r.height * (v / r.length + 0.5))
    }
    return g
  }
  castDown(x: number, y: number, z: number, max: number) {
    let top = this.ground(x, z)
    const list = this.bins.get(gridKey(Math.floor(x / cell), Math.floor(z / cell)))
    if (list)
      for (const b of list)
        if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.top <= y && b.top > top) top = b.top
    return clamp(y - top, 0, max)
  }
  recover(pos: Vector3) {
    if (
      Number.isFinite(pos.x + pos.y + pos.z) &&
      pos.y >= -6 &&
      Math.abs(pos.x) < WORLD &&
      Math.abs(pos.z) < WORLD
    )
      return false
    const n = this.nearest(Number.isFinite(pos.x) ? pos.x : 0, Number.isFinite(pos.z) ? pos.z : 0)
    pos.set(n.x, this.ground(n.x, n.z) + 0.08, n.z)
    return true
  }
  placeOpen(pos: Vector3, x: number, z: number, r: number, height: number, altitude = 0) {
    for (let ring = 0; ring <= 8; ring++) {
      const steps = ring ? 12 : 1
      for (let i = 0; i < steps; i++) {
        const a = (i * Math.PI * 2) / steps,
          px = x + Math.sin(a) * ring * 1.5,
          pz = z + Math.cos(a) * ring * 1.5,
          y = this.ground(px, pz) + altitude
        if (y >= -0.9 + altitude && !this.blocked(px, pz, r, y, height)) {
          pos.set(px, y, pz)
          return
        }
      }
    }
    const n = this.nearest(x, z)
    pos.set(n.x, this.ground(n.x, n.z) + altitude, n.z)
  }
  ray(origin: Vector3, dir: Vector3, max: number) {
    let result = max
    const stamp = ++this.serial
    const ix = Math.floor(origin.x / cell),
      iz = Math.floor(origin.z / cell),
      sx = Math.sign(dir.x),
      sz = Math.sign(dir.z)
    let x = ix,
      z = iz,
      tx = sx ? ((ix + (sx > 0 ? 1 : 0)) * cell - origin.x) / dir.x : Infinity,
      tz = sz ? ((iz + (sz > 0 ? 1 : 0)) * cell - origin.z) / dir.z : Infinity
    const stepx = sx ? cell / Math.abs(dir.x) : Infinity,
      stepz = sz ? cell / Math.abs(dir.z) : Infinity
    for (let i = 0; i < 128; i++) {
      const list = this.bins.get(gridKey(x, z))
      if (list)
        for (const b of list) {
          if (b.stamp === stamp) continue
          b.stamp = stamp
          result = Math.min(
            result,
            slab(
              origin.x,
              origin.y,
              origin.z,
              dir.x,
              dir.y,
              dir.z,
              b.minX,
              b.maxX,
              b.bottom,
              b.top,
              b.minZ,
              b.maxZ,
              result
            )
          )
        }
      if (Math.min(tx, tz) > result) break
      if (tx < tz) {
        x += sx
        tx += stepx
      } else {
        z += sz
        tz += stepz
      }
    }
    return result
  }
  rayScene(origin: Vector3, dir: Vector3, max: number) {
    const limit = this.ray(origin, dir, max)
    if (dir.y >= 0 || origin.y < this.ground(origin.x, origin.z)) return limit
    let previous = 0
    for (let travel = Math.min(3, limit); travel > previous; travel = Math.min(travel + 3, limit)) {
      const x = origin.x + dir.x * travel,
        z = origin.z + dir.z * travel
      if (origin.y + dir.y * travel <= this.ground(x, z)) {
        let low = previous,
          high = travel
        for (let i = 0; i < 8; i++) {
          const middle = (low + high) * 0.5
          if (origin.y + dir.y * middle > this.ground(origin.x + dir.x * middle, origin.z + dir.z * middle))
            low = middle
          else high = middle
        }
        return high
      }
      previous = travel
    }
    return limit
  }
  visible(a: Vector3, b: Vector3) {
    rayVector.subVectors(b, a)
    const n = rayVector.length()
    return n < 0.1 || this.ray(a, rayVector.multiplyScalar(1 / n), n) >= n - 0.25
  }
}
