import * as T from 'three'
import { StreamMesh, shapes, glow, standard } from '../assets/MeshBuilder'
import { EventBus } from '../core/EventBus'
import { randomSeed } from '../config/Constants'
interface Particle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  max: number
  size: number
  kind: string
  color: number
}
const segment = new T.Vector3(),
  up = new T.Vector3(0, 1, 0),
  q = new T.Quaternion(),
  rot = new T.Euler()
export class ParticleSystem {
  private pool: Particle[] = Array.from({ length: 560 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    max: 0,
    size: 0,
    kind: '',
    color: 0,
  }))
  private tail = 0
  private rng = randomSeed(52051)
  private sparks: StreamMesh
  private dust: StreamMesh
  private marks: StreamMesh
  private lines: StreamMesh
  private shots = Array.from({ length: 72 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    l: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    life: 0,
    color: 0,
  }))
  private cursor = 0
  constructor(scene: T.Scene, bus: EventBus) {
    this.sparks = new StreamMesh(scene, shapes.ball, glow, 560)
    const smoke = standard(0xffffff, 0, 0.9)
    smoke.transparent = true
    smoke.opacity = 0.55
    smoke.depthWrite = false
    this.dust = new StreamMesh(scene, shapes.ball, smoke, 560)
    this.marks = new StreamMesh(scene, shapes.box, standard('#242832', 0, 0.92), 560)
    this.lines = new StreamMesh(scene, shapes.box, glow, 72)
    bus.on('effect', (e) => this.burst(e.kind, e.x, e.y, e.z, e.amount))
  }
  burst(kind: string, x: number, y: number, z: number, n = 8) {
    const rng = this.rng
    for (let i = 0; i < n; i++) {
      const p = this.pool[this.tail++ % this.pool.length]
      p.kind = kind
      p.x = x
      p.y = y
      p.z = z
      const force = kind === 'blast' ? 13 : kind === 'paint' ? 4 : kind === 'water' ? 2 : 3
      p.vx = (rng() - 0.5) * force
      p.vz = (rng() - 0.5) * force
      p.vy = rng() * force * 0.85 + 0.3
      p.life = p.max =
        kind === 'mark' ? 7 : kind === 'smoke' ? 1.1 : kind === 'blast' ? 1.2 : 0.24 + rng() * 0.26
      p.size =
        kind === 'blast'
          ? 0.35 + rng() * 0.85
          : kind === 'smoke'
            ? 0.3 + rng() * 0.45
            : kind === 'mark'
              ? 0.26
              : 0.08 + rng() * 0.12
      p.color =
        kind === 'smoke'
          ? 0x515967
          : kind === 'fire' || kind === 'blast'
            ? i % 2
              ? 0xff6935
              : 0xffd879
            : kind === 'water'
              ? 0x8ee5ed
              : kind === 'nitro'
                ? 0x55bcff
                : kind === 'paint'
                  ? i % 2
                    ? 0xff6acd
                    : 0x62f5ed
                  : 0xffd38a
    }
  }
  trace(a: T.Vector3, b: T.Vector3, color: number) {
    const s = this.shots[this.cursor++ % this.shots.length]
    s.x = (a.x + b.x) / 2
    s.y = (a.y + b.y) / 2
    s.z = (a.z + b.z) / 2
    segment.subVectors(b, a)
    s.l = segment.length()
    if (s.l < 0.01) return
    q.setFromUnitVectors(up, segment.normalize())
    rot.setFromQuaternion(q, 'YXZ')
    s.rx = rot.x
    s.ry = rot.y
    s.rz = rot.z
    s.life = 0.095
    s.color = color
  }
  update(dt: number) {
    this.dust.begin()
    this.sparks.begin()
    this.marks.begin()
    this.lines.begin()
    for (const p of this.pool) {
      if (p.life <= 0) continue
      p.life -= dt
      if (p.kind === 'mark') {
        this.marks.add(p.x, p.y + 0.025, p.z, 0.21, 0.025, 0.67, 0, 0, 0)
        continue
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      p.vy += (p.kind === 'smoke' ? 1.1 : -5) * dt
      const s = p.size * (p.kind === 'smoke' ? 2 - p.life / p.max : 0.5 + p.life / p.max)
      ;(p.kind === 'smoke' ? this.dust : this.sparks).add(
        p.x,
        p.y,
        p.z,
        s,
        s * (p.kind === 'spark' ? 2 : 1),
        s,
        0,
        0,
        0,
        p.color
      )
    }
    for (const s of this.shots) {
      if (s.life <= 0) continue
      s.life -= dt
      this.lines.add(s.x, s.y, s.z, 0.046, s.l, 0.046, s.rx, s.ry, s.rz, s.color)
    }
    this.dust.end()
    this.sparks.end()
    this.marks.end()
    this.lines.end()
  }
}
