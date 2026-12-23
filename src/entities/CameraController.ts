import * as T from 'three'
import { PhysicsWorld } from '../core/PhysicsWorld'
import { InputManager } from '../core/InputManager'
import { EventBus } from '../core/EventBus'
import { angleDelta, clamp, mix } from '../config/Constants'
import { Player } from './Player'
import { underBridge } from '../world/WaterSystem'
const anchor = new T.Vector3(),
  desired = new T.Vector3(),
  look = new T.Vector3(),
  cast = new T.Vector3()
export class CameraController {
  yaw = 0
  pitch = 0.12
  mode = 0
  trauma = 0
  stunt = 0
  private still = 0
  private t = 0
  private dist = 3.8
  private snap = true
  private previousRide = false
  constructor(
    public camera: T.PerspectiveCamera,
    private physics: PhysicsWorld,
    bus: EventBus
  ) {
    bus.on('trauma', (n) => (this.trauma = Math.min(1, this.trauma + n)))
  }
  reset(yaw: number, pitch = 0.12) {
    this.yaw = yaw
    this.pitch = pitch
    this.still = 0
    this.snap = true
  }
  input(dt: number, input: InputManager, p: Player) {
    if (input.take('KeyC') && p.ride) this.mode = (this.mode + 1) % 3
    this.yaw -= input.dx * 0.0022 * input.sensitivity
    this.pitch = clamp(this.pitch + input.dy * 0.0019 * input.sensitivity, -0.73, 1.12)
    if (input.dx || input.dy) this.still = 0
    else this.still += dt
    if (p.ride && this.still > 2) {
      this.yaw += angleDelta(this.yaw, p.ride.yaw) * Math.min(1, dt * 3)
      this.pitch = mix(this.pitch, 0.14, Math.min(1, dt * 1.8))
    }
  }
  update(dt: number, p: Player) {
    this.t += dt
    const v = p.ride,
      cam = this.camera
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw)
    anchor.copy(p.focus)
    anchor.y += v ? v.height * 0.75 + 1 : 1.65
    const speed = v ? clamp(v.speed / v.spec.top, 0, 1) : 0
    let fov = v ? 64 + speed * 14 : p.aiming ? 45 : 63
    let distance = v ? (this.mode === 1 ? 12 : 7) + speed * 3.2 : p.aiming ? 2 : 3.8
    if (this.previousRide !== !!v) {
      this.snap = true
      this.previousRide = !!v
    }
    this.dist = mix(this.dist, distance, Math.min(1, dt * 9))
    if (v && this.stunt > 0) {
      desired.set(v.p.x + Math.cos(v.yaw) * 6.3, Math.max(v.p.y + 0.85, 1.2), v.p.z - Math.sin(v.yaw) * 6.3)
      look.copy(v.p)
      look.y += 0.85
      fov = 60
    } else if (v && this.mode === 2) {
      desired.copy(v.p)
      desired.x += Math.sin(v.yaw) * v.depth * 0.24
      desired.z += Math.cos(v.yaw) * v.depth * 0.24
      desired.y += v.height + 0.21
      look.copy(desired)
      look.x += s * 12
      look.y -= Math.sin(this.pitch) * 6
      look.z += c * 12
    } else {
      const shoulder = v ? 0 : 0.65
      anchor.x -= c * shoulder
      anchor.z += s * shoulder
      const horizontal = this.dist * Math.cos(this.pitch)
      desired.set(
        anchor.x - s * horizontal,
        anchor.y + this.dist * Math.sin(this.pitch) + (v ? 0.74 : 0),
        anchor.z - c * horizontal
      )
      look.set(anchor.x + s * 4, anchor.y - Math.sin(this.pitch) * 4, anchor.z + c * 4)
      cast.subVectors(desired, anchor)
      const len = cast.length()
      cast.multiplyScalar(1 / Math.max(len, 0.001))
      const safe = this.physics.ray(anchor, cast, len + 0.18)
      if (safe < len + 0.17) {
        desired.copy(anchor).addScaledVector(cast, Math.max(0.16, safe - 0.19))
        this.snap = true
      }
    }
    if (p.swimming && underBridge(p.p.x, p.p.y, p.p.z)) {
      desired.y = Math.min(-0.87, Math.max(-1.44, desired.y))
      look.y = -1.12
    } else desired.y = Math.max(desired.y, this.physics.ground(desired.x, desired.z) + 0.19)
    cam.position.lerp(desired, this.snap ? 1 : 1 - Math.exp(-dt * (v ? 13 : 19)))
    this.snap = false
    this.trauma = Math.max(0, this.trauma - dt * 1.32)
    const shake = this.trauma * this.trauma * 0.42
    cam.position.x += Math.sin(this.t * 51) * shake
    cam.position.y += Math.sin(this.t * 76) * shake
    cam.lookAt(look)
    cam.fov = mix(cam.fov, fov, Math.min(1, dt * 8))
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  overview(t: number) {
    const a = 0.55 + Math.sin(t * 0.027) * 0.19
    this.camera.position.set(37 + 145 * Math.sin(a), 85 + Math.sin(t * 0.05) * 5, -138 + 25 * Math.cos(a))
    this.camera.lookAt(117, 26, 80)
    this.camera.fov = 60
    this.camera.updateProjectionMatrix()
  }
  intro(progress: number, p: Player) {
    const u = progress * progress * (3 - 2 * progress)
    desired.set(
      mix(399, p.p.x, u),
      mix(167, p.p.y + 2.15, u) + Math.sin(u * Math.PI) * 23,
      mix(380, p.p.z - 3.8, u)
    )
    this.camera.position.copy(desired)
    this.camera.lookAt(mix(347, p.p.x, u), mix(69, p.p.y + 1.62, u), mix(311, p.p.z + 5, u))
    this.snap = true
  }
}
