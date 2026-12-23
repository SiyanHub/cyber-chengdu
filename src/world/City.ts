import * as T from 'three'
import { PhysicsWorld } from '../core/PhysicsWorld'
import { TextureFactory } from '../assets/TextureFactory'
import { RoadNetwork } from './RoadNetwork'
import { CityGenerator } from './CityGenerator'
import { Landmarks } from './Landmarks'
import { PropsManager } from './PropsManager'
import { WeatherSystem } from './WeatherSystem'
import { WaterSystem } from './WaterSystem'
import { Streetscape, plazaHeight } from './Streetscape'
export class City {
  physics = new PhysicsWorld()
  textures = new TextureFactory()
  roads = new RoadNetwork()
  weather: WeatherSystem
  blocks: CityGenerator
  landmarks: Landmarks
  water: WaterSystem
  props: PropsManager
  t = 0
  constructor(scene: T.Scene) {
    this.weather = new WeatherSystem(scene)
    this.water = new WaterSystem(scene)
    this.physics.surface = (x, z) =>
      Math.abs(x) < 49 && Math.abs(z) < 49 ? plazaHeight(x, z) : this.water.ground(x, z)
    this.physics.nearest = (x, z) => this.roads.nearest(x, z)
    this.blocks = new CityGenerator(scene, this.roads, this.physics, this.textures, this.weather)
    this.landmarks = new Landmarks(scene, this.physics, this.textures)
    new Streetscape(scene, this.physics, this.weather)
    this.props = new PropsManager(scene, this.physics)
  }
  fixed(dt: number) {
    this.roads.time += dt
    this.props.update(dt, this.t)
  }
  render(dt: number, camera: T.Camera, hacked: boolean, chips: number[], advance: boolean) {
    this.t += dt
    this.weather.update(dt, camera, advance)
    this.blocks.update()
    this.landmarks.update(this.t, hacked, chips)
    this.water.update(this.t, this.weather.time)
  }
}
