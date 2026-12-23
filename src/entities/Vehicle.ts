import * as T from 'three'
import { CARS, carGeometry } from './VehicleCatalog'
import { PhysicsWorld } from '../core/PhysicsWorld'
import { EventBus } from '../core/EventBus'
import { ParticleSystem } from '../systems/ParticleSystem'
import { StreamMesh, shapes, glow, standard } from '../assets/MeshBuilder'
import { TextureFactory, canvasTexture } from '../assets/TextureFactory'
import { inWater } from '../world/WaterSystem'
import { clamp, GRAVITY } from '../config/Constants'
export type Driver = 'parked' | 'player' | 'traffic' | 'police' | 'racer' | 'mission'
export interface Target {
  p: T.Vector3
  yaw: number
  width: number
  height: number
  depth: number
  alive: boolean
  team: string
  hit: (amount: number, dx: number, dz: number) => void
}
export interface Drive {
  gas: number
  steer: number
  brake: boolean
  boost: boolean
}
export const coasting: Drive = { gas: 0, steer: 0, brake: false, boost: false }
export class Vehicle implements Target {
  p = new T.Vector3()
  v = new T.Vector3()
  yaw = 0
  steer = 0
  roll = 0
  lean = 0
  pitch = 0
  vy = 0
  long = 0
  slip = 0
  air = false
  nitro = 100
  boosting = false
  hp: number
  paint: number
  alive = true
  team = 'vehicle'
  sunk = false
  fuse = 0
  wreckAge = 0
  active = true
  siren = false
  driver: Driver = 'parked'
  skid = 0
  collisionWait = 0
  fx = 0
  drop = 0
  isBraking = false
  stolen = false
  missionId = -1
  get width() {
    return this.spec.w
  }
  get height() {
    return this.spec.h
  }
  get depth() {
    return this.spec.d
  }
  get spec() {
    return CARS[this.kind]
  }
  get speed() {
    return Math.hypot(this.v.x, this.v.z) * 3.6
  }
  get gear() {
    return Math.min(6, 1 + Math.floor((Math.max(0, this.long) * 3.6) / (this.spec.top / 6)))
  }
  constructor(
    public kind: number,
    x: number,
    z: number,
    yaw: number,
    private bus: EventBus
  ) {
    this.p.set(x, 0, z)
    this.yaw = yaw
    this.hp = this.spec.hp
    this.paint = this.spec.paint
  }
  hit(amount: number, dx: number, dz: number) {
    if (!this.alive) return
    this.hp = Math.max(0, this.hp - amount)
    this.v.x += dx * 0.035
    this.v.z += dz * 0.035
    if (!this.hp && !this.fuse) this.fuse = 2
  }
  launch(h: number) {
    this.vy = Math.max(this.vy, h)
    this.air = true
  }
  update(dt: number, d: Drive, physics: PhysicsWorld, fx: ParticleSystem) {
    this.collisionWait = Math.max(0, this.collisionWait - dt)
    this.skid = Math.max(0, this.skid - dt)
    this.fx += dt
    if (this.sunk) {
      this.p.y = Math.max(-5.6, this.p.y - dt * 1.6)
      this.wreckAge += dt
      return
    }
    if (!this.alive) {
      this.wreckAge += dt
      return
    }
    if (this.fuse > 0) {
      this.fuse -= dt
      if (this.fuse <= 0) {
        this.alive = false
        this.v.set(0, 0, 0)
        this.bus.emit('effect', { kind: 'blast', x: this.p.x, y: this.p.y + 0.9, z: this.p.z, amount: 65 })
        this.bus.emit('sound', { kind: 'blast' })
        this.bus.emit('trauma', 0.85)
        return
      }
    }
    const sp = this.spec,
      s = Math.sin(this.yaw),
      c = Math.cos(this.yaw)
    let f = this.v.x * s + this.v.z * c,
      side = this.v.x * c - this.v.z * s
    this.boosting = d.boost && d.gas > 0 && this.nitro > 0.4 && this.hp > 0 && !this.air
    this.isBraking = d.brake || (f > 1 && d.gas < 0)
    this.nitro = clamp(this.nitro + (this.boosting ? -23 : 7) * dt, 0, 100)
    if (!this.air) {
      const gas = this.hp > 0 ? d.gas : 0,
        tuned = this.kind === 2 && this.missionId === 0 ? 1.16 : 1,
        traction = (gas < 0 && f > 1 ? sp.accel * 2.3 : sp.accel) * tuned
      f += gas * traction * (this.boosting ? 1.85 : 1) * dt
      f *= Math.exp(-(gas ? 0.025 : 0.34) * dt)
      if (d.brake) f *= Math.exp(-0.72 * dt)
      f = clamp(f, -11, ((sp.top * tuned) / 3.6) * (this.boosting ? 1.12 : 1))
      side *= Math.exp(-sp.grip * (d.brake ? 0.35 : 1) * (this.skid ? 0.18 : 1) * dt)
    }
    this.steer += (d.steer - this.steer) * Math.min(1, dt * 7.5)
    const turn =
      ((this.steer * sp.turn * clamp(Math.abs(f) / 5, 0, 1)) / (1 + Math.abs(f) * 0.021)) *
      (d.brake ? 1.55 : 1) *
      Math.sign(f)
    this.yaw += turn * dt * (this.air ? 0.16 : 1)
    this.long = f
    this.slip = Math.abs(side) + Math.abs(turn * f) * (d.brake ? 0.27 : 0.04)
    this.v.set(s * f + c * side, 0, c * f - s * side)
    const hit = physics.slide(this.p, this.v.x * dt, this.v.z * dt, this.width * 0.49, this.height)
    if (hit) {
      const impact = Math.max(hit & 1 ? Math.abs(this.v.x) : 0, hit & 2 ? Math.abs(this.v.z) : 0)
      if (hit & 1) this.v.x *= -0.18
      if (hit & 2) this.v.z *= -0.18
      if (impact > 6 && !this.collisionWait) {
        this.hit(impact * 0.78, 0, 0)
        this.collisionWait = 0.55
        fx.burst('spark', this.p.x + s * 1.7, this.p.y + 0.5, this.p.z + c * 1.7, 12)
        if (this.driver === 'player') {
          this.bus.emit('trauma', 0.35)
          this.bus.emit('sound', { kind: 'crash' })
          this.bus.emit('alarm', { x: this.p.x, z: this.p.z })
        }
      }
    }
    const half = this.depth * 0.31,
      lat = this.width * 0.4,
      originY = this.p.y + 1.25
    const fl =
      originY - physics.castDown(this.p.x + s * half - c * lat, originY, this.p.z + c * half + s * lat, 24)
    const fr =
      originY - physics.castDown(this.p.x + s * half + c * lat, originY, this.p.z + c * half - s * lat, 24)
    const rl =
      originY - physics.castDown(this.p.x - s * half - c * lat, originY, this.p.z - c * half + s * lat, 24)
    const rr =
      originY - physics.castDown(this.p.x - s * half + c * lat, originY, this.p.z - c * half - s * lat, 24)
    const ax = (fl + fr) * 0.5,
      rear = (rl + rr) * 0.5,
      right = (fr + rr) * 0.5,
      left = (fl + rl) * 0.5
    const floor = Math.max(physics.ground(this.p.x, this.p.z), (ax + rear + right + left) * 0.25)
    if (inWater(this.p.x, this.p.z) && floor < -1.6 && this.p.y < 0.18) {
      this.sunk = true
      this.alive = false
      fx.burst('water', this.p.x, -1.35, this.p.z, 28)
      return
    }
    if (this.drop > 0) {
      this.drop = Math.max(0, this.drop - dt)
      this.air = true
    }
    if (this.p.y > floor + 0.11 || this.air) {
      this.vy -= GRAVITY * dt
      this.p.y += this.vy * dt
      if (this.p.y <= floor) {
        this.p.y = floor
        this.vy = 0
        this.air = false
      }
    } else {
      this.p.y = floor
      this.vy = 0
    }
    this.pitch += (clamp(-Math.atan2(ax - rear, half * 2), -0.38, 0.38) - this.pitch) * Math.min(1, dt * 9)
    this.lean +=
      ((this.kind === 2
        ? -turn * clamp(Math.abs(f) * 0.045, 0, 0.45)
        : turn * clamp(Math.abs(f) * 0.005, 0, 0.1)) -
        this.lean) *
      Math.min(1, dt * 7)
    this.roll += (f * dt) / 0.35
    if (this.fx > 0.085) {
      this.fx = 0
      const tailx = this.p.x - s * this.depth * 0.44,
        tailz = this.p.z - c * this.depth * 0.44
      if (d.brake && Math.abs(f) > 5) {
        fx.burst('smoke', tailx, this.p.y + 0.22, tailz, 2)
        fx.burst('mark', tailx, this.p.y, tailz, 1)
      }
      if (this.boosting) fx.burst('nitro', tailx, this.p.y + 0.34, tailz, 4)
      if (this.hp < sp.hp * 0.35) fx.burst('smoke', this.p.x + s, this.p.y + 1, this.p.z + c, 2)
      if (this.hp < sp.hp * 0.15) fx.burst('fire', this.p.x + s, this.p.y + 0.75, this.p.z + c, 3)
    }
    if (physics.recover(this.p)) {
      this.v.set(0, 0, 0)
      this.vy = 0
      this.air = false
    }
  }
}
const wheelQ = new T.Quaternion(),
  baseQ = new T.Quaternion(),
  wheelE = new T.Euler(),
  localEuler = new T.Euler()
export class Fleet {
  cars: Vehicle[] = []
  private bodies: StreamMesh[]
  private plates: StreamMesh[]
  private wheels: StreamMesh
  private lamps: StreamMesh
  private shadow: StreamMesh
  private hubs: StreamMesh
  private markings: StreamMesh[] = []
  private riders: StreamMesh
  private helmets: StreamMesh
  private spots: T.SpotLight[] = []
  private flash: T.PointLight[] = []
  constructor(
    scene: T.Scene,
    tex: TextureFactory,
    private bus: EventBus
  ) {
    const body = standard(0xffffff, 0.47, 0.29)
    body.vertexColors = true
    this.bodies = CARS.map((_, i) => new StreamMesh(scene, carGeometry(i), body, 96))
    this.plates = CARS.map(
      (c, i) =>
        new StreamMesh(
          scene,
          shapes.plane,
          new T.MeshBasicMaterial({ map: tex.plate(c.plate, i === 1, i === 3), side: T.DoubleSide }),
          96
        )
    )
    for (const [name, ink, base] of [
      ['TAXI', '#163538', '#f7da81'],
      ['蓉城闪送', '#24373a', '#ffc63d'],
      ['蓉城特警', '#e5eced', '#24323b'],
    ]) {
      const decal = canvasTexture(256, 80, (c) => {
        c.fillStyle = base
        c.fillRect(0, 0, 256, 80)
        c.fillStyle = ink
        c.font = 'bold 53px "Microsoft YaHei",sans-serif'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(name, 128, 42, 245)
      })
      this.markings.push(
        new StreamMesh(scene, shapes.plane, new T.MeshBasicMaterial({ map: decal, side: T.DoubleSide }), 96)
      )
    }
    this.riders = new StreamMesh(scene, shapes.box, standard('#436775'), 96)
    this.helmets = new StreamMesh(scene, shapes.ball, standard('#f0cf75', 0.3, 0.42), 96)
    this.wheels = new StreamMesh(scene, shapes.tube, standard('#26303a', 0.2, 0.85), 500)
    this.hubs = new StreamMesh(scene, shapes.box, standard('#b3c0c3', 0.67, 0.3), 500)
    this.lamps = new StreamMesh(scene, shapes.box, glow, 600)
    const sh = new T.MeshBasicMaterial({
      color: 0x101a26,
      transparent: true,
      opacity: 0.43,
      depthWrite: false,
    })
    this.shadow = new StreamMesh(scene, shapes.ball, sh, 100)
    for (let i = 0; i < 2; i++) {
      const l = new T.SpotLight(0xc9f4ff, 45, 49, 0.38, 0.6, 1)
      scene.add(l, l.target)
      this.spots.push(l)
      const f = new T.PointLight(i ? 0x337bff : 0xff304e, 0, 11, 1.25)
      scene.add(f)
      this.flash.push(f)
    }
    this.add(0, -7, -37, 0)
    this.add(2, -12, -38, 0.14)
  }
  add(k: number, x: number, z: number, yaw = 0, driver: Driver = 'parked') {
    let old = this.cars.findIndex((c) => !c.active)
    if (old < 0 && this.cars.length >= 92) {
      let far = -1
      for (let i = 2; i < this.cars.length; i++) {
        const car = this.cars[i],
          distance = (car.p.x - x) ** 2 + (car.p.z - z) ** 2
        if (car.driver === 'parked' && car.missionId < 0 && distance > far) {
          far = distance
          old = i
        }
      }
      if (old >= 0) this.cars[old].active = false
    }
    const v = new Vehicle(k, x, z, yaw, this.bus)
    v.driver = driver
    if (old < 0) this.cars.push(v)
    else this.cars[old] = v
    return v
  }
  nearest(p: T.Vector3, limit = 7.2) {
    let best: Vehicle | null = null,
      min = limit * limit
    for (const v of this.cars) {
      if (!v.active || !v.alive || v.sunk) continue
      const d = v.p.distanceToSquared(p)
      if (d < min) {
        best = v
        min = d
      }
    }
    return best
  }
  free(x: number, z: number, r: number) {
    for (const v of this.cars) if (v.active && (v.p.x - x) ** 2 + (v.p.z - z) ** 2 < r * r) return false
    return true
  }
  render(t: number, focus: T.Vector3, ride: Vehicle | null) {
    for (const b of this.bodies) b.begin()
    for (const b of this.plates) b.begin()
    for (const b of this.markings) b.begin()
    this.riders.begin()
    this.helmets.begin()
    this.wheels.begin()
    this.lamps.begin()
    this.hubs.begin()
    this.shadow.begin()
    let cop: Vehicle | null = null,
      min = Infinity
    for (const v of this.cars) {
      if (!v.active || v.p.distanceToSquared(focus) > 320 * 320) continue
      const { x, y, z } = v.p,
        s = Math.sin(v.yaw),
        c = Math.cos(v.yaw),
        k = v.kind,
        w = v.width,
        d = v.depth,
        h = v.height
      this.bodies[k].add(x, y, z, 1, 1, 1, v.pitch, v.yaw, v.lean, v.alive ? v.paint : 0x383c43)
      this.shadow.add(x, Math.max(0.025, y - 0.08), z, w * 1.12, 0.04, d * 1.08, 0, v.yaw)
      this.plates[k].add(
        x - s * d * 0.504,
        y + h * 0.43,
        z - c * d * 0.504,
        k === 2 ? 0.39 : 0.72,
        k === 2 ? 0.14 : 0.24,
        1,
        0,
        v.yaw + Math.PI
      )
      if (k === 4) this.markings[0].add(x + s * 0.125, y + h + 0.16, z + c * 0.125, 0.73, 0.22, 1, 0, v.yaw)
      if (k === 2) {
        this.markings[1].add(x - s * 1.03, y + 0.96, z - c * 1.03, 0.69, 0.33, 1, 0, v.yaw + Math.PI)
        if (v.driver !== 'parked' && v.alive) {
          this.riders.add(x + s * 0.02, y + 1.12, z + c * 0.02, 0.47, 0.69, 0.33, 0.17, v.yaw, v.lean)
          this.helmets.add(x + s * 0.16, y + 1.64, z + c * 0.16, 0.39, 0.41, 0.42, 0, v.yaw)
        }
      }
      if (k === 3)
        for (const side of [-1, 1])
          this.markings[2].add(
            x + c * side * w * 0.51,
            y + 0.72,
            z - s * side * w * 0.51,
            0.95,
            0.27,
            1,
            0,
            v.yaw + (side * Math.PI) / 2
          )
      for (const end of [-1, 1])
        for (const side of [-1, 1]) {
          if (k === 2 && side === 1) continue
          const lat = k === 2 ? 0 : side * w * 0.45,
            front = end * d * (k === 2 ? 0.35 : 0.31)
          const xx = x + c * lat + s * front,
            zz = z - s * lat + c * front,
            sz = k === 2 ? 0.51 : 0.68,
            steer = end > 0 ? v.steer * 0.46 : 0
          baseQ.setFromEuler(localEuler.set(0, v.yaw + steer, Math.PI / 2, 'YXZ'))
          wheelQ.setFromAxisAngle(wheelAxis, v.roll)
          baseQ.multiply(wheelQ)
          wheelE.setFromQuaternion(baseQ, 'YXZ')
          this.wheels.add(xx, y + sz * 0.5, zz, sz, k === 2 ? 0.13 : 0.23, sz, wheelE.x, wheelE.y, wheelE.z)
          this.hubs.add(
            xx + c * side * 0.12,
            y + sz * 0.5,
            zz - s * side * 0.12,
            0.032,
            sz * 0.64,
            0.095,
            v.roll,
            v.yaw + steer,
            0
          )
        }
      if (v.alive) {
        for (const side of [-1, 1])
          for (const end of [-1, 1]) {
            if (k === 2 && side > 0) continue
            const lat = k === 2 ? 0 : w * 0.36 * side,
              off = end * d * 0.493
            this.lamps.add(
              x + c * lat + s * off,
              y + (k === 2 ? 0.94 : h * 0.54),
              z - s * lat + c * off,
              k === 2 ? 0.26 : w * 0.19,
              end < 0 && v.isBraking ? 0.15 : 0.095,
              0.075,
              0,
              v.yaw,
              0,
              end > 0 ? 0xc4ffff : v.long < -0.5 ? 0xf3fff5 : v.isBraking ? 0xff282e : 0xd83b51
            )
          }
        this.lamps.add(x, y + 0.17, z, w * 0.74, 0.065, d * 0.73, 0, v.yaw, 0, k === 0 ? 0x44f9e1 : 0x7ba2b4)
        if (k === 3 && v.siren) {
          const ds = v.p.distanceToSquared(focus)
          if (ds < min) {
            cop = v
            min = ds
          }
          this.lamps.add(
            x,
            y + h + 0.2,
            z,
            1.2,
            0.18,
            0.32,
            0,
            v.yaw,
            0,
            Math.sin(t * 17) > 0 ? 0xff344e : 0x498fff
          )
        }
      }
    }
    for (const b of this.bodies) b.end()
    for (const b of this.plates) b.end()
    for (const b of this.markings) b.end()
    this.riders.end()
    this.helmets.end()
    this.wheels.end()
    this.hubs.end()
    this.lamps.end()
    this.shadow.end()
    for (let i = 0; i < 2; i++) {
      const l = this.spots[i],
        f = this.flash[i]
      l.intensity = ride && ride.alive ? 54 : 0
      if (ride) {
        const s = Math.sin(ride.yaw),
          c = Math.cos(ride.yaw),
          a = (i - 0.5) * ride.width * 0.75
        l.position.set(ride.p.x + c * a + s * 1.7, ride.p.y + 0.85, ride.p.z - s * a + c * 1.7)
        l.target.position.set(l.position.x + s * 24, ride.p.y, l.position.z + c * 24)
      }
      f.intensity = cop && Math.sin(t * 17 + i * Math.PI) > 0 ? 15 : 0
      if (cop) f.position.set(cop.p.x + i - 0.5, cop.p.y + 2, cop.p.z)
    }
  }
}
const wheelAxis = new T.Vector3(0, 1, 0)
