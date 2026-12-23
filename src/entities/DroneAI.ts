import * as T from 'three'
import { Session } from '../core/Session'
import { StreamMesh, standard, shapes, glow } from '../assets/MeshBuilder'
import type { Target } from './Vehicle'
const eye = new T.Vector3(),
  end = new T.Vector3()
export class Drone implements Target {
  p = new T.Vector3()
  yaw = 0
  width = 2.1
  depth = 1.9
  height = 1.3
  alive = true
  team = 'drone'
  hp = 86
  phase: number
  shot = 2.5
  fall = 0
  age = 0
  seen = false
  constructor(
    x: number,
    z: number,
    public faction: 'gang' | 'police',
    public id: number
  ) {
    this.p.set(x, 8, z)
    this.phase = x * 0.47
  }
  hit(n: number) {
    this.hp -= n
    if (this.hp <= 0 && this.alive) {
      this.alive = false
      this.fall = 1
    }
  }
}
export class DroneAI {
  actors: Drone[] = []
  private bodies: StreamMesh
  private rotors: StreamMesh
  private eyes: StreamMesh
  private beams: StreamMesh
  constructor(private g: Session) {
    const scene = g.engine.scene
    this.bodies = new StreamMesh(scene, shapes.ball, standard('#566475', 0.7, 0.3), 35)
    this.rotors = new StreamMesh(scene, shapes.box, standard('#afbabf'), 140)
    this.eyes = new StreamMesh(scene, shapes.ball, glow, 35)
    const m = new T.MeshBasicMaterial({
      color: 0xef3659,
      transparent: true,
      opacity: 0.105,
      depthWrite: false,
      side: T.DoubleSide,
    })
    this.beams = new StreamMesh(scene, shapes.cone, m, 35)
  }
  spawn(x: number, z: number, faction: 'gang' | 'police', id = -1) {
    const d = new Drone(x, z, faction, id)
    this.g.city.physics.placeOpen(d.p, x, z, 1.15, 1.5, 8)
    this.actors.push(d)
    return d
  }
  clear(faction: string) {
    for (let i = this.actors.length - 1; i >= 0; i--)
      if (this.actors[i].faction === faction) this.actors.splice(i, 1)
  }
  update(dt: number) {
    const g = this.g,
      p = g.player.focus
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i]
      a.age += dt
      a.phase += dt
      a.shot -= dt
      if (!a.alive) {
        a.fall += dt * 13
        a.p.y -= a.fall * dt
        a.yaw += dt * 4
        if (a.p.y <= g.city.physics.ground(a.p.x, a.p.z) + 0.6) {
          g.bus.emit('effect', { kind: 'blast', x: a.p.x, y: a.p.y, z: a.p.z, amount: 28 })
          g.bus.emit('sound', { kind: 'blast', amount: 0.45 })
          this.actors.splice(i, 1)
        }
        continue
      }
      const dx = p.x - a.p.x,
        dz = p.z - a.p.z,
        dist = Math.hypot(dx, dz),
        chase = a.faction === 'police' || dist < 64
      const ux = chase ? p.x + Math.cos(a.phase * 0.36 + i) * 10 : a.p.x,
        uz = chase ? p.z + Math.sin(a.phase * 0.36 + i) * 10 : a.p.z
      const mx = ux - a.p.x,
        mz = uz - a.p.z,
        step = Math.min(1, (dt * (a.faction === 'police' ? 17 : 7)) / Math.max(1, Math.hypot(mx, mz)))
      const blocked = g.city.physics.slide(a.p, mx * step, mz * step, 0.68, 1.1)
      a.p.y += (p.y + 8 + Math.sin(a.phase * 1.5) * 1.3 + (blocked ? 9 : 0) - a.p.y) * Math.min(1, dt * 1.8)
      g.city.physics.recover(a.p)
      a.yaw = Math.atan2(dx, dz)
      eye.copy(a.p)
      eye.y += 0.4
      end.copy(p)
      end.y += 1.1
      a.seen = dist < 48 && g.city.physics.visible(eye, end)
      if (a.seen && dist < 34 && a.shot <= 0) {
        a.shot = a.faction === 'police' ? 3.1 : 2.7
        g.fx.trace(eye, end, 0xff355e)
        if (g.player.ride) g.player.ride.hit(6, 0, 0)
        else g.bus.emit('hurt', 6)
        g.bus.emit('sound', { kind: 'laser', amount: 0.36 })
      }
    }
  }
  render() {
    this.bodies.begin()
    this.rotors.begin()
    this.eyes.begin()
    this.beams.begin()
    for (const a of this.actors) {
      const { x, y, z } = a.p
      this.bodies.add(x, y + 0.46, z, 1.6, 0.78, 1.18, 0, a.yaw)
      this.eyes.add(
        x + Math.sin(a.yaw) * 0.62,
        y + 0.48,
        z + Math.cos(a.yaw) * 0.62,
        0.54,
        0.22,
        0.39,
        0,
        a.yaw,
        0,
        0xff435d
      )
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          this.rotors.add(x + sx * 0.9, y + 0.57, z + sz * 0.65, 1.02, 0.06, 0.15, 0, a.phase * 27 + sx)
      if (a.alive) {
        const h = Math.max(0.5, y)
        this.beams.add(x, y * 0.5, z, 6.4, h, 6.4, 0, 0, 0)
      }
    }
    this.bodies.end()
    this.rotors.end()
    this.eyes.end()
    this.beams.end()
  }
}
