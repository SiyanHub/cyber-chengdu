import * as T from 'three'
import { shapes, StreamMesh, standard, glow } from '../assets/MeshBuilder'
export interface Figure {
  p: T.Vector3
  yaw: number
  color: number
  phase: number
  fallen: number
  armed: boolean
}
export class CrowdView {
  private torsos: StreamMesh
  private heads: StreamMesh
  private limbs: StreamMesh
  private detail: StreamMesh
  constructor(scene: T.Scene, n: number) {
    this.torsos = new StreamMesh(scene, shapes.box, standard(0xffffff), n)
    this.heads = new StreamMesh(scene, shapes.ball, standard('#c3a089'), n)
    this.limbs = new StreamMesh(scene, shapes.box, standard('#354056'), n * 5)
    this.detail = new StreamMesh(scene, shapes.box, glow, n)
  }
  render(actors: Figure[], focus: T.Vector3) {
    this.torsos.begin()
    this.heads.begin()
    this.limbs.begin()
    this.detail.begin()
    for (const a of actors) {
      if (a.p.distanceToSquared(focus) > 180 * 180) continue
      const { x, y, z } = a.p,
        dir = a.yaw,
        s = Math.sin(dir),
        c = Math.cos(dir),
        f = a.fallen
      if (f > 0.05) {
        this.torsos.add(x, y + 0.27, z, 0.53, 0.66, 0.32, 1.4, dir, 0, a.color)
        this.heads.add(x + s * 0.63, y + 0.25, z + c * 0.63, 0.36, 0.39, 0.35)
        this.limbs.add(x - s * 0.54, y + 0.19, z - c * 0.54, 0.38, 0.24, 0.77, 0, dir)
        continue
      }
      const swing = Math.sin(a.phase) * 0.48
      this.torsos.add(x, y + 1.22, z, 0.54, 0.66, 0.33, 0.025, dir, 0, a.color)
      this.heads.add(x, y + 1.75, z, 0.37, 0.43, 0.37)
      for (const side of [-1, 1]) {
        this.limbs.add(
          x + c * side * 0.16,
          y + 0.52,
          z - s * side * 0.16,
          0.19,
          0.86,
          0.22,
          swing * side,
          dir
        )
        this.limbs.add(
          x + c * side * 0.34 + s * (a.armed ? 0.16 : 0),
          y + 1.2,
          z - s * side * 0.34 + c * (a.armed ? 0.16 : 0),
          0.16,
          0.49,
          0.18,
          a.armed ? -1.05 : -swing * side,
          dir
        )
      }
      if (a.armed) this.limbs.add(x + s * 0.46, y + 1.23, z + c * 0.46, 0.13, 0.18, 0.48, 0, dir)
      this.detail.add(
        x - s * 0.18,
        y + 1.42,
        z - c * 0.18,
        0.39,
        0.04,
        0.04,
        0,
        dir,
        0,
        a.armed ? 0xff716b : 0x79ccbc
      )
    }
    this.torsos.end()
    this.heads.end()
    this.limbs.end()
    this.detail.end()
  }
}
