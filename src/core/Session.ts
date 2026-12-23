import { Engine } from './Engine'
import { GameState } from './GameState'
import { InputManager } from './InputManager'
import { EventBus } from './EventBus'
import { City } from '../world/City'
import { Player } from '../entities/Player'
import { CameraController } from '../entities/CameraController'
import { Fleet, coasting, type Drive, type Target } from '../entities/Vehicle'
import { WeaponSystem } from '../entities/WeaponSystem'
import { ParticleSystem } from '../systems/ParticleSystem'
export class Session {
  bus = new EventBus()
  city: City
  player: Player
  camera: CameraController
  fleet: Fleet
  weapons: WeaponSystem
  fx: ParticleSystem
  targets: Target[] = []
  drive: Drive = { gas: 0, steer: 0, brake: false, boost: false }
  constructor(
    public engine: Engine,
    public input: InputManager,
    public state: GameState
  ) {
    this.city = new City(engine.scene)
    this.city.weather.set(state.time, state.weather)
    this.fx = new ParticleSystem(engine.scene, this.bus)
    this.player = new Player(engine.scene, state, this.bus)
    this.camera = new CameraController(engine.camera, this.city.physics, this.bus)
    this.camera.reset(state.yaw)
    this.fleet = new Fleet(engine.scene, this.city.textures, this.bus)
    this.weapons = new WeaponSystem(this.city.physics, this.bus, this.fx)
    if (state.ride >= 0 && state.ride < 6) {
      const parked = this.fleet.nearest(this.player.p, 2.6)
      const car =
        parked?.kind === state.ride ? parked : this.fleet.add(state.ride, state.x, state.z, state.yaw)
      car.p.set(state.x, state.y, state.z)
      car.yaw = state.yaw
      car.hp = (car.spec.hp * state.carHp) / 100
      if (car.hp === 0) car.fuse = 2
      car.nitro = state.nitro
      if (state.paint >= 0) car.paint = state.paint
      this.player.enter(car)
    }
  }
  fixed(dt: number) {
    const { input, player: p, city, fleet } = this
    this.camera.input(dt, input, p)
    if (input.take('KeyF')) p.toggleRide(fleet, city.physics)
    this.drive.gas = input.axis('KeyW', 'KeyS')
    this.drive.steer = input.axis('KeyA', 'KeyD')
    this.drive.brake = input.down('Space')
    this.drive.boost = input.down('ShiftLeft') || input.down('ShiftRight')
    for (const car of fleet.cars) {
      if (!car.active) continue
      if (car === p.ride || car.driver === 'parked' || car.driver === 'mission' || car.sunk || !car.alive) {
        car.update(dt, car === p.ride ? this.drive : coasting, city.physics, this.fx)
      }
      if (car === p.ride && car.speed > 7 && city.props.strike(car.p, car.v.x, car.v.z, car.width * 0.7))
        this.bus.emit('sound', { kind: 'crash', amount: 0.45 })
    }
    if (p.ride) {
      this.state.stats.km += (p.ride.speed * dt) / 3600
      if (input.click(0)) {
        if (p.ride.kind === 3) p.ride.siren = !p.ride.siren
        else this.bus.emit('sound', { kind: 'horn' })
      }
    }
    p.update(dt, input, city.physics, this.camera.yaw)
    this.weapons.update(dt, p, input, this.engine.camera, this.targets)
    city.fixed(dt)
    this.fx.update(dt)
  }
  render(dt: number, advance: boolean) {
    this.city.render(dt, this.engine.camera, this.state.hacked, this.state.chips, advance)
    this.fleet.render(this.city.t, this.player.focus, this.player.ride)
  }
  sync() {
    const p = this.player,
      v = p.ride,
      s = this.state
    s.x = p.focus.x
    s.z = p.focus.z
    s.y = p.focus.y
    s.yaw = v?.yaw ?? p.yaw
    s.ride = v?.kind ?? -1
    s.carHp = v ? (100 * v.hp) / v.spec.hp : 100
    s.paint = v?.paint ?? -1
    s.nitro = v?.nitro ?? 100
    s.time = this.city.weather.time
    s.weather = this.city.weather.weather
  }
}
