import * as T from 'three'
import { shapes, standard } from '../assets/MeshBuilder'
import { InputManager } from '../core/InputManager'
import { PhysicsWorld } from '../core/PhysicsWorld'
import { GameState } from '../core/GameState'
import { EventBus } from '../core/EventBus'
import { angleDelta, clamp, GRAVITY } from '../config/Constants'
import { bankSteps, inWater, underBridge } from '../world/WaterSystem'
import { Fleet, Vehicle } from './Vehicle'
const cloth = standard('#334052', 0.29, 0.52),
  jacket = standard('#43535d', 0.36, 0.45),
  skin = standard('#c69580'),
  hair = standard('#232933'),
  pants = standard('#293549'),
  boot = standard('#354353'),
  cyan = standard('#7ef2dd', 0.22, 0.38, '#4af9da'),
  gunMat = standard('#526673', 0.7, 0.28)
function piece(
  parent: T.Object3D,
  g: keyof typeof shapes,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number
) {
  const mesh = new T.Mesh(shapes[g], m)
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  parent.add(mesh)
  return mesh
}
export class Player {
  p = new T.Vector3()
  yaw = 0
  vy = 0
  swimming = false
  grounded = true
  moving = 0
  aiming = false
  sprinting = false
  ride: Vehicle | null = null
  walk = 0
  hitFlash = 0
  combo = 0
  punch = 0
  cycle = 0
  rig = new T.Group()
  private torso = new T.Group()
  private arms: T.Group[] = []
  private legs: T.Group[] = []
  private elbows: T.Group[] = []
  private knees: T.Group[] = []
  private weapon = new T.Group()
  private barrel: T.Mesh
  private fabric = jacket.clone()
  private spray = 0
  constructor(
    scene: T.Scene,
    public state: GameState,
    private bus: EventBus
  ) {
    scene.add(this.rig)
    this.rig.add(this.torso)
    this.torso.position.y = 0.93
    piece(this.torso, 'bevel', this.fabric, 0, 0.34, 0, 0.66, 0.68, 0.4)
    piece(this.torso, 'bevel', cloth, 0, 0.36, -0.22, 0.41, 0.49, 0.115)
    piece(this.torso, 'bevel', pants, 0, -0.013, 0, 0.52, 0.2, 0.34)
    piece(this.torso, 'box', boot, 0, 0.045, -0.011, 0.56, 0.075, 0.355)
    piece(this.torso, 'box', cyan, 0, 0.59, -0.21, 0.58, 0.075, 0.052)
    piece(this.torso, 'box', cyan, -0.26, 0.37, -0.22, 0.045, 0.31, 0.045)
    piece(this.torso, 'ball', skin, 0, 0.89, 0.015, 0.4, 0.48, 0.37)
    piece(this.torso, 'ball', hair, 0, 1.04, -0.026, 0.43, 0.25, 0.4)
    piece(this.torso, 'bevel', hair, 0, 0.92, 0.183, 0.37, 0.1, 0.055)
    piece(this.torso, 'box', cyan, 0, 0.924, 0.208, 0.31, 0.029, 0.022)
    for (const side of [-1, 1]) {
      const arm = new T.Group()
      arm.position.set(side * 0.39, 0.57, 0)
      this.torso.add(arm)
      this.arms.push(arm)
      piece(arm, 'bevel', this.fabric, 0, -0.13, 0, 0.235, 0.3, 0.25)
      const elbow = new T.Group()
      arm.add(elbow)
      elbow.position.y = -0.27
      this.elbows.push(elbow)
      piece(elbow, 'bevel', cloth, 0, -0.095, 0.012, 0.182, 0.23, 0.19)
      piece(elbow, 'ball', skin, 0, -0.235, 0.026, 0.16, 0.17, 0.15)
      const leg = new T.Group()
      leg.position.set(side * 0.15, 0.96, 0)
      this.rig.add(leg)
      this.legs.push(leg)
      piece(leg, 'bevel', pants, 0, -0.19, 0, 0.25, 0.43, 0.28)
      const knee = new T.Group()
      leg.add(knee)
      knee.position.y = -0.4
      this.knees.push(knee)
      piece(knee, 'bevel', cloth, 0, -0.17, 0, 0.215, 0.4, 0.25)
      piece(knee, 'bevel', boot, 0, -0.42, 0.059, 0.26, 0.23, 0.405)
      piece(knee, 'box', cyan, side * 0.126, -0.43, 0.07, 0.015, 0.023, 0.16)
    }
    this.elbows[0].add(this.weapon)
    this.weapon.position.set(0, -0.235, 0.075)
    piece(this.weapon, 'bevel', gunMat, 0, 0, 0.06, 0.11, 0.14, 0.24)
    this.barrel = piece(this.weapon, 'box', cyan, 0, 0.05, 0.19, 0.07, 0.065, 0.25)
    this.teleport(state.x, state.y, state.z)
    this.yaw = state.yaw
    bus.on('hurt', (n) => {
      if (state.hp > 0) {
        state.damage(n)
        this.hitFlash = 0.33
        bus.emit('trauma', 0.18)
      }
    })
  }
  get focus() {
    return this.ride?.p ?? this.p
  }
  teleport(x: number, y: number, z: number) {
    this.p.set(x, y, z)
    if (this.ride) {
      this.ride.p.copy(this.p)
      this.ride.v.set(0, 0, 0)
      this.ride.vy = 0
    }
    this.vy = 0
    this.rig.position.copy(this.p)
  }
  enter(car: Vehicle) {
    if (this.ride) this.ride.driver = 'parked'
    this.ride = car
    car.driver = 'player'
    this.p.copy(car.p)
    this.yaw = car.yaw
    this.rig.visible = false
    this.swimming = false
  }
  exit(physics: PhysicsWorld) {
    const car = this.ride
    if (!car) return
    const s = Math.sin(car.yaw),
      c = Math.cos(car.yaw)
    let placed = false
    for (const sign of [1, -1])
      for (const offset of [0, -1, 1]) {
        if (placed) break
        const x = car.p.x + c * sign * (car.width / 2 + 0.86) + s * offset,
          z = car.p.z - s * sign * (car.width / 2 + 0.86) + c * offset,
          y = Math.max(physics.ground(x, z), inWater(x, z) ? -1.75 : car.p.y)
        if (!physics.blocked(x, z, 0.36, y)) {
          this.p.set(x, y, z)
          placed = true
        }
      }
    if (!placed) {
      const n = physics.nearest(car.p.x, car.p.z)
      this.p.set(n.x, physics.ground(n.x, n.z), n.z)
    }
    this.ride = null
    car.driver = 'parked'
    this.rig.visible = true
    this.vy = 0
    this.yaw = car.yaw
    this.rig.position.copy(this.p)
  }
  toggleRide(fleet: Fleet, physics: PhysicsWorld) {
    if (this.ride) {
      this.exit(physics)
      return
    }
    const car = fleet.nearest(this.p)
    if (!car) {
      this.bus.emit('toast', '靠近车辆后按 F 上车')
      return
    }
    if (car.driver === 'traffic' || car.driver === 'police' || car.driver === 'racer') {
      car.stolen = true
      this.bus.emit('alarm', { x: car.p.x, z: car.p.z })
      this.bus.emit('crime', 18)
    }
    this.enter(car)
    this.bus.emit('toast', car.spec.name + '　·　' + car.spec.plate)
  }
  update(dt: number, input: InputManager, physics: PhysicsWorld, viewYaw: number) {
    this.hitFlash = Math.max(0, this.hitFlash - dt)
    this.punch = Math.max(0, this.punch - dt)
    if (this.ride) {
      this.p.copy(this.ride.p)
      this.yaw = this.ride.yaw
      if (this.ride.sunk || !this.ride.alive) {
        const sunk = this.ride.sunk
        this.exit(physics)
        if (!sunk) this.bus.emit('hurt', 56)
      }
      return
    }
    let f = input.axis('KeyW', 'KeyS'),
      right = input.axis('KeyD', 'KeyA')
    const l = Math.hypot(f, right)
    if (l > 1) {
      f /= l
      right /= l
    }
    const sx = f * Math.sin(viewYaw) - right * Math.cos(viewYaw),
      sz = f * Math.cos(viewYaw) + right * Math.sin(viewYaw)
    this.moving = Math.min(1, l)
    this.aiming = input.buttons.has(2)
    this.swimming =
      underBridge(this.p.x, this.p.y, this.p.z) ||
      (inWater(this.p.x, this.p.z) && physics.ground(this.p.x, this.p.z) < -1 && this.p.y < -0.8)
    this.sprinting =
      l > 0 &&
      (input.down('ShiftLeft') || input.down('ShiftRight')) &&
      !this.aiming &&
      !this.swimming &&
      this.state.stamina > 1
    this.state.stamina = clamp(this.state.stamina + (this.sprinting ? -12 : 8) * dt, 0, 100)
    const speed = this.swimming ? 3.3 : this.sprinting ? 10 : this.aiming ? 2.8 : 5.6
    const oldZ = this.p.z
    physics.slide(this.p, sx * speed * dt, sz * speed * dt, 0.35, this.swimming ? 0.87 : 1.85)
    const beneath = underBridge(this.p.x, this.p.y, this.p.z)
    if (this.swimming && !inWater(this.p.x, this.p.z) && !beneath && !bankSteps(this.p.x)) this.p.z = oldZ
    const floor = beneath ? -3.9 : physics.ground(this.p.x, this.p.z)
    if (this.swimming) {
      this.vy = 0
      this.p.y = Math.max(floor, -1.68 + Math.sin(this.walk) * 0.065)
      this.spray += dt
      if (this.spray > 0.3 && l) {
        this.bus.emit('effect', { kind: 'water', x: this.p.x, y: -1.66, z: this.p.z, amount: 3 })
        this.spray = 0
      }
    } else {
      if (this.grounded && input.take('Space')) {
        this.vy = 7.2
        this.grounded = false
      }
      this.vy -= GRAVITY * dt
      this.p.y += this.vy * dt
      if (this.p.y <= floor) {
        this.p.y = floor
        this.vy = 0
        this.grounded = true
      } else this.grounded = false
    }
    if (l || this.aiming)
      this.yaw += angleDelta(this.yaw, this.aiming ? viewYaw : Math.atan2(sx, sz)) * Math.min(1, dt * 13)
    if (physics.recover(this.p)) this.vy = 0
    this.walk += dt * (l ? (this.sprinting ? 12 : 8) : 2.5)
    this.animate()
  }
  animate() {
    const phase = this.walk,
      swing = Math.sin(phase) * this.moving
    this.rig.position.copy(this.p)
    this.rig.rotation.y = this.yaw
    const blade = this.state.gun
    this.weapon.visible = blade > 0
    this.barrel.scale.z = blade === 1 ? 0.25 : blade === 2 ? 0.55 : 0.82
    this.torso.position.y = 0.94 + Math.sin(phase * 2) * (0.014 + this.moving * 0.025)
    this.torso.rotation.x = this.swimming ? 0.92 : this.sprinting ? 0.16 : 0.035
    this.torso.rotation.y =
      blade === 0 && this.punch > 0
        ? Math.sin((this.punch / 0.29) * Math.PI) * [0.27, -0.43, 0.55][this.combo]
        : swing * 0.045
    this.weapon.rotation.x = this.aiming || this.punch > 0 ? 1.42 : 0.28
    this.fabric.emissive.setHex(this.hitFlash > 0 ? 0xb32939 : 0)
    for (let i = 0; i < 2; i++) {
      const dir = i ? 1 : -1
      this.legs[i].rotation.x = this.swimming
        ? swing * dir * 0.35
        : this.grounded
          ? swing * dir * 0.62
          : -0.39 * dir
      const strike = this.punch > 0 && (blade ? i === 0 : this.combo % 2 === i)
      this.arms[i].rotation.x = this.swimming
        ? Math.sin(phase + i * Math.PI) * 1.9
        : this.aiming || strike
          ? -(this.combo === 2 && !blade ? 1.95 : 1.43)
          : swing * dir * -0.58
      this.elbows[i].rotation.x =
        this.aiming || strike ? (i === 0 ? -0.1 : -0.6) : this.sprinting ? -0.76 : -0.18
      this.knees[i].rotation.x = this.swimming
        ? 0.42 + swing * dir * 0.27
        : !this.grounded
          ? 0.52
          : Math.max(0, swing * dir) * 0.81
      this.arms[i].rotation.z = this.punch > 0 ? 0.18 * dir : 0.035 * dir
    }
  }
  muzzle(out: T.Vector3) {
    this.rig.updateMatrixWorld(true)
    return this.barrel.getWorldPosition(out)
  }
}
