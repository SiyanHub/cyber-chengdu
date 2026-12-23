import * as T from 'three'
import { Session } from '../core/Session'
import { type Point, dist2 } from '../config/Constants'
import { StreamMesh, shapes, glow } from '../assets/MeshBuilder'
export class Navigation {
  marker: Point | null = null
  route: Point[] = []
  destination: Point | null = null
  private strips: StreamMesh
  private last = { x: 9999, z: 9999 }
  private dest = { x: 9999, z: 9999 }
  private tick = 0
  constructor(private g: Session) {
    this.strips = new StreamMesh(g.engine.scene, shapes.box, glow, 180)
  }
  set(p: Point | null) {
    this.marker = p
    this.last.x = 9999
  }
  update(dt: number, mission: Point | null) {
    const g = this.g,
      focus = g.player.focus
    this.tick -= dt
    if (this.marker && dist2(focus, this.marker) < 16) this.set(null)
    this.destination = this.marker ?? mission
    if (!this.destination) {
      if (this.route.length) {
        this.route = []
        this.strips.begin()
        this.strips.end()
      }
      this.dest.x = 9999
      return
    }
    if (dist2(this.dest, this.destination) < 1 && (this.tick > 0 || dist2(this.last, focus) < 75)) return
    this.tick = 0.65
    this.last.x = focus.x
    this.last.z = focus.z
    this.dest.x = this.destination.x
    this.dest.z = this.destination.z
    this.route = g.city.roads.path(focus, this.destination)
    this.strips.begin()
    for (let i = 1; i < this.route.length; i++) {
      const a = this.route[i - 1],
        b = this.route[i],
        dx = b.x - a.x,
        dz = b.z - a.z,
        len = Math.hypot(dx, dz)
      if (len < 0.2) continue
      const count = Math.ceil(len / 12)
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count,
          x = a.x + dx * t,
          z = a.z + dz * t
        this.strips.add(
          x,
          g.city.physics.ground(x, z) + 0.1,
          z,
          0.25,
          0.075,
          (len / count) * 0.82,
          0,
          Math.atan2(dx, dz),
          0,
          this.marker ? 0x65c5ee : 0xffc971
        )
      }
    }
    this.strips.end()
  }
}
