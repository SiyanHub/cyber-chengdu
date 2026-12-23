import * as T from 'three'
import { Batch, StreamMesh, shapes, solid, glow } from '../assets/MeshBuilder'
import { PhysicsWorld } from '../core/PhysicsWorld'
import { randomSeed, type Point } from '../config/Constants'
export const STORES = [
  { type: 'food', name: '蜀韵茶馆', x: -282, z: 48 },
  { type: 'food', name: '老码头牛油火锅', x: 107, z: -14 },
  { type: 'food', name: '九眼桥火锅', x: 42, z: 184 },
  { type: 'arms', name: '军火贩卖机', x: -20, z: -42 },
  { type: 'arms', name: '锦里军火机', x: -285, z: 14 },
  { type: 'arms', name: '春熙补给站', x: 190, z: -80 },
  { type: 'paint', name: '蓉城霓虹改车铺', x: 350, z: -306 },
] as const
export interface Prop {
  p: T.Vector3
  home: Point
  v: T.Vector3
  spin: number
  age: number
  kind: number
}
export class PropsManager {
  props: Prop[] = []
  private streams: StreamMesh[]
  private beacon: StreamMesh
  constructor(
    scene: T.Scene,
    private physics: PhysicsWorld
  ) {
    const b = new Batch(scene),
      rnd = randomSeed(279)
    for (const s of STORES) {
      const col = s.type === 'food' ? '#72e9ac' : s.type === 'arms' ? '#ffa365' : '#53eedd'
      b.add(
        'ring',
        glow,
        col,
        s.x,
        0.12,
        s.z,
        s.type === 'paint' ? 11 : 4,
        s.type === 'paint' ? 11 : 4,
        0.5,
        -Math.PI / 2
      )
      if (s.type === 'paint') {
        for (const k of [-1, 1]) {
          b.add('box', solid, '#657a83', s.x + k * 6, 3.5, s.z, 1.1, 7, 5)
          b.add('box', glow, col, s.x + k * 6, 3.5, s.z + 2.55, 0.22, 6.8, 0.15)
        }
        b.add('box', solid, '#47656a', s.x, 7.4, s.z, 13, 1.1, 5)
      } else {
        b.add('box', solid, '#344b57', s.x + 2.8, 1.2, s.z, 1.1, 2.4, 1)
        b.add('box', glow, col, s.x + 2.8, 1.45, s.z + 0.52, 0.82, 1.14, 0.06)
      }
    }
    for (let i = 0; i < 145; i++) {
      const x = i < 25 ? -360 + i * 3.1 : (Math.floor(rnd() * 11) - 5) * 100 + (rnd() > 0.5 ? 14 : -14),
        z = i < 25 ? 48 + (i % 2 ? 4 : -4) : rnd() * 970 - 485
      if ((z > 190 && z < 260) || physics.blocked(x, z, 0.65, 0)) continue
      this.props.push({
        p: new T.Vector3(x, 0, z),
        home: { x, z },
        v: new T.Vector3(),
        spin: 0,
        age: 0,
        kind: i < 25 ? 2 : i % 4,
      })
    }
    b.finish()
    this.streams = [shapes.cone, shapes.box, shapes.box, shapes.tube].map(
      (g) => new StreamMesh(scene, g, solid, 150)
    )
    this.beacon = new StreamMesh(scene, shapes.ring, glow, STORES.length)
    this.update(0, 0)
  }
  strike(pos: T.Vector3, vx: number, vz: number, r: number) {
    let hits = 0
    for (const p of this.props) {
      if (p.age || Math.abs(p.p.y - pos.y) > 2 || (p.p.x - pos.x) ** 2 + (p.p.z - pos.z) ** 2 > r * r)
        continue
      p.v.set(vx * 0.55, 3 + Math.hypot(vx, vz) * 0.13, vz * 0.55)
      p.age = 0.01
      hits++
    }
    return hits
  }
  update(dt: number, t: number) {
    for (const s of this.streams) s.begin()
    for (const p of this.props) {
      if (p.age) {
        p.age += dt
        p.v.y -= 17 * dt
        p.p.addScaledVector(p.v, dt)
        p.spin += dt * (p.v.length() * 0.25)
        const g = this.physics.ground(p.p.x, p.p.z)
        if (p.p.y < g) {
          p.p.y = g
          p.v.y = Math.abs(p.v.y) * 0.19
          p.v.x *= 0.86
          p.v.z *= 0.86
        }
        if (p.age > 24 || this.physics.recover(p.p)) {
          p.p.set(p.home.x, 0, p.home.z)
          p.v.set(0, 0, 0)
          p.age = p.spin = 0
        }
      }
      const x = p.p.x,
        y = p.p.y,
        z = p.p.z,
        k = p.kind,
        s = this.streams[k],
        r = p.spin
      if (k === 0) s.add(x, y + 0.4, z, 0.56, 0.8, 0.56, r, 0, 0, '#ff7f4a')
      if (k === 1) s.add(x, y + 0.55, z, 2.45, 0.73, 0.44, r, 0, 0, '#d9b672')
      if (k === 2) {
        s.add(x, y + 0.45, z, 0.72, 0.18, 0.73, r, 0, 0, '#b89357')
        s.add(x, y + 0.73, z + 0.28, 0.7, 0.62, 0.14, r, 0, 0, '#c6a970')
        s.add(x, y + 0.19, z, 0.35, 0.42, 0.4, r, 0, 0, '#856d46')
      }
      if (k === 3) s.add(x, y + 0.55, z, 0.74, 1.1, 0.74, r, 0, 0, '#59757a')
    }
    for (const s of this.streams) s.end()
    this.beacon.begin()
    for (const s of STORES)
      this.beacon.add(
        s.x,
        1.7 + Math.sin(t * 2) * 0.25,
        s.z,
        1.1,
        1.1,
        0.43,
        0,
        t,
        0.2,
        s.type === 'paint' ? '#5cfde0' : s.type === 'food' ? '#85f3a1' : '#ffad66'
      )
    this.beacon.end()
  }
}
