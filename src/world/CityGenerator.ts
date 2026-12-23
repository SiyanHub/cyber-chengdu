import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  Batch,
  glow,
  solid,
  scaledFacade,
  standard,
  shapes,
  transform,
  StreamMesh,
} from '../assets/MeshBuilder'
import { TextureFactory, palette } from '../assets/TextureFactory'
import { district, SIGNS } from '../config/ChengduLore'
import { randomSeed } from '../config/Constants'
import { PhysicsWorld } from '../core/PhysicsWorld'
import { RoadNetwork, xs, zs } from './RoadNetwork'
import { WeatherSystem } from './WeatherSystem'
export interface Footprint {
  x: number
  z: number
  w: number
  d: number
}
export class CityGenerator {
  footprints: Footprint[] = []
  private lights: StreamMesh
  private last = -1
  private rng = randomSeed(982108)
  constructor(
    scene: T.Scene,
    private roads: RoadNetwork,
    physics: PhysicsWorld,
    tex: TextureFactory,
    weather: WeatherSystem
  ) {
    const batch = new Batch(scene),
      rnd = this.rng,
      signs: T.BufferGeometry[] = []
    const road = new T.MeshStandardMaterial({
      color: 0x738494,
      map: tex.asphalt,
      roughnessMap: tex.rough,
      metalness: 0.4,
      roughness: 0.14,
    })
    tex.asphalt.repeat.set(95, 45)
    tex.rough.repeat.copy(tex.asphalt.repeat)
    weather.road = road
    const north = new T.Shape()
    north.moveTo(-600, -200)
    north.lineTo(600, -200)
    north.lineTo(600, 600)
    north.lineTo(-600, 600)
    north.closePath()
    const opening = new T.Path()
    opening.absarc(0, 0, 28, 0, Math.PI * 2, true)
    north.holes.push(opening)
    const northGeo = new T.ShapeGeometry(north, 56),
      uvs = northGeo.attributes.uv
    for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) / 1200, uvs.getY(i) / 800)
    const northMesh = new T.Mesh(northGeo, road)
    northMesh.rotation.x = -Math.PI / 2
    scene.add(northMesh)
    const south = new T.Mesh(new T.PlaneGeometry(1200, 350), road)
    south.rotation.x = -Math.PI / 2
    south.position.z = 425
    scene.add(south)
    const facade = scaledFacade(tex.facade),
      brick = scaledFacade(tex.brick),
      tile = scaledFacade(tex.tiles)
    const lamp = standard('#d7e3de', 0.1, 0.42, '#ffe5b9')
    weather.lamps.push(lamp)
    weather.signs.push(facade, glow)
    const signMat = new T.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.signAtlas(),
      emissive: 0xffffff,
      emissiveMap: tex.signAtlas(),
      emissiveIntensity: 1.25,
      side: T.DoubleSide,
    })
    weather.signs.push(signMat)
    let signIndex = 0
    function panel(x: number, y: number, z: number, w: number, h: number, yaw: number) {
      const i = signIndex++ % SIGNS.length,
        g = shapes.plane.clone(),
        uv = g.attributes.uv
      for (let j = 0; j < uv.count; j++)
        uv.setXY(j, ((i % 4) + uv.getX(j)) / 4, (7 - Math.floor(i / 4) + uv.getY(j)) / 8)
      g.applyMatrix4(transform(x, y, z, w, h, 1, 0, yaw))
      signs.push(g)
    }
    const reserved = (x: number, z: number, w: number, d: number) =>
      [
        [0, 0, 95, 90],
        [245, -46, 86, 84],
        [222, 22, 49, 71],
        [151, -49, 69, 60],
        [400, 356, 145, 77],
        [-305, 49, 162, 75],
        [346, -351, 78, 77],
        [350, -306, 72, 25],
        [85, 140, 22, 28],
        [-148, -48, 25, 35],
        [455, 286, 30, 35],
        [130, -156, 30, 36],
      ].some(([a, b, c, e]) => Math.abs(x - a) < (w + c) / 2 && Math.abs(z - b) < (d + e) / 2)
    for (let j = 0; j < zs.length - 1; j++)
      for (let i = 0; i < xs.length - 1; i++) {
        const x0 = xs[i],
          x1 = xs[i + 1],
          z0 = zs[j],
          z1 = zs[j + 1]
        if (z0 === 185) continue
        const dz = z1 - z0
        if (dz < 37) continue
        const x = (x0 + x1) / 2,
          z = (z0 + z1) / 2,
          area = district(x, z)
        if (Math.abs(x) > 51 || Math.abs(z) > 51)
          batch.add('box', solid, '#566272', x, 0.075, z, 76, 0.15, dz - 24)
        for (const edge of [-1, 1]) {
          batch.add('box', solid, '#99a39f', x, 0.13, z + edge * (dz / 2 - 12.1), 76, 0.12, 0.25)
          batch.add('box', solid, '#8e999e', x + edge * 37.9, 0.13, z, 0.28, 0.12, dz - 24)
        }
        const count = dz > 59 ? 4 : 2
        for (let k = 0; k < count; k++) {
          const bx = x + (k % 2 ? 1 : -1) * 18 + (rnd() - 0.5) * 3,
            bz = z + (count === 4 ? (k < 2 ? -1 : 1) * (dz - 25) * 0.23 : 0)
          const w = 22 + rnd() * 8,
            d = Math.min(count === 4 ? (dz - 29) * 0.41 : dz - 29, 28 + rnd() * 6)
          if (reserved(bx, bz, w, d)) continue
          const h =
            area === 4
              ? 7 + rnd() * 8
              : area === 5
                ? 10 + rnd() * 15
                : area === 1
                  ? 22 + rnd() * 50
                  : area === 2
                    ? 34 + rnd() * 53
                    : 12 + rnd() * 39
          const old = area === 4,
            industrial = area === 5,
            col = ['#84969f', '#af9ba2', '#81a7b0', '#aaa6b7', '#a3b5b8'][Math.floor(rnd() * 5)]
          const by = 0.16
          batch.add('box', old || industrial ? brick : facade, col, bx, by + h / 2, bz, w, h, d)
          this.footprints.push({ x: bx, z: bz, w, d })
          physics.add(bx, bz, w, d, h + 0.2)
          batch.add('box', solid, old ? '#42535a' : '#273746', bx, h + 0.28, bz, w + 0.8, 0.6, d + 0.7)
          if (old) {
            for (const side of [-1, 1])
              batch.add(
                'box',
                tile,
                '#859099',
                bx,
                h + 1.1,
                bz + side * d * 0.26,
                w + 2,
                0.7,
                d * 0.55,
                side * 0.22
              )
          } else if (industrial) {
            batch.add('tube', brick, '#bd8477', bx + w * 0.3, h + 4, bz, 2.9, 9, 2.9)
            batch.add('tube', glow, '#ff895d', bx + w * 0.3, h + 8.4, bz, 3, 0.25, 3)
          } else {
            batch.add('box', facade, col, bx, h + 1.8, bz, w * 0.6, 3.1, d * 0.64)
            if (rnd() > 0.46) {
              const neon = palette[(i + j + k) % 6]
              batch.add('box', glow, neon, bx, h + 0.57, bz + d * 0.5, w, 0.19, 0.21)
              batch.add('box', glow, neon, bx - w * 0.5, h * 0.55, bz + d * 0.5, 0.16, h * 0.8, 0.16)
            }
          }
          const face = k < 2 ? -1 : 1
          panel(
            bx,
            old ? 4.1 : 5.1,
            bz + face * (d / 2 + 0.13),
            Math.min(w * 0.86, 19),
            old ? 2.6 : 3.8,
            face === 1 ? 0 : Math.PI
          )
          if (area === 1 || area === 4) {
            panel(bx + w / 2 + 0.08, 7, bz, 9, 2.5, Math.PI / 2)
            batch.add('box', solid, '#304652', bx, 3.1, bz + face * (d / 2 + 0.75), w * 0.84, 0.22, 1.55)
          }
        }
      }
    for (const [a, b] of roads.edges) {
      const vertical = a.x === b.x,
        mx = (a.x + b.x) / 2,
        mz = (a.z + b.z) / 2,
        len = Math.abs(a.x - b.x) + Math.abs(a.z - b.z)
      if (mz > 200 && mz < 250) continue
      for (const sign of [-1, 1]) {
        for (let q = 14; q < len - 12; q += 12) {
          const x = vertical ? a.x + sign * 5.7 : a.x + q,
            z = vertical ? a.z + q : a.z + sign * 5.7
          batch.add('box', solid, '#e1ded1', x, 0.029, z, vertical ? 0.13 : 4.4, 0.035, vertical ? 4.4 : 0.13)
        }
        if (len < 45) continue
        const xx = mx + (vertical ? sign * 13.7 : sign * 19),
          zz = mz + (vertical ? sign * 19 : sign * 13.7)
        batch.add('tube', solid, '#4f6475', xx, 3.5, zz, 0.22, 7, 0.22)
        batch.add(
          'box',
          solid,
          '#a5b5bb',
          xx - (vertical ? sign * 1.2 : 0),
          7,
          zz - (vertical ? 0 : sign * 1.2),
          vertical ? 2.6 : 0.25,
          0.18,
          vertical ? 0.25 : 2.6
        )
        batch.add(
          'box',
          lamp,
          0xffffff,
          xx - (vertical ? sign * 2.35 : 0),
          6.91,
          zz - (vertical ? 0 : sign * 2.35),
          0.9,
          0.11,
          0.8
        )
        if ((a.id + b.id) % 3) {
          const tx = xx + (vertical ? 0 : 4),
            tz = zz + (vertical ? 4 : 0)
          batch.add('tube', solid, '#716358', tx, 1.7, tz, 0.43, 3.4, 0.43)
          batch.add('ball', solid, '#395e58', tx, 4.1, tz, 3.8, 3.5, 3.6)
          batch.add('ball', solid, '#476f65', tx + 0.6, 5.3, tz, 2.1, 2, 2.1)
        }
      }
      if (len > 40)
        batch.add(
          'box',
          glow,
          a.id % 2 ? '#70bbb8' : '#a998ce',
          mx,
          0.045,
          mz,
          vertical ? 0.13 : len - 25,
          0.05,
          vertical ? len - 25 : 0.13
        )
    }
    for (const n of roads.nodes) {
      for (const sign of [-1, 1])
        for (let j = -4; j <= 4; j++) {
          batch.add('box', solid, '#c5d1cf', n.x + j * 2.1, 0.035, n.z + sign * 12.6, 0.98, 0.045, 2.6)
          batch.add('box', solid, '#c5d1cf', n.x + sign * 12.6, 0.035, n.z + j * 2.1, 2.6, 0.045, 0.98)
        }
      for (const s of [-1, 1]) {
        batch.add('tube', solid, '#485766', n.x + s * 11.7, 2.6, n.z + s * 11.7, 0.21, 5.2, 0.21)
        batch.add('box', solid, '#192832', n.x + s * 11.7, 5.25, n.z + s * 11.7, 0.8, 1.6, 0.8)
      }
    }
    batch.finish()
    if (signs.length) {
      const g = mergeGeometries(signs)!
      scene.add(new T.Mesh(g, signMat))
      for (const s of signs) s.dispose()
    }
    this.lights = new StreamMesh(scene, shapes.ball, glow, roads.nodes.length * 2)
    weather.set(weather.time, weather.weather)
    this.update()
  }
  update() {
    const tick = Math.floor(this.roads.time * 4)
    if (this.last === tick) return
    this.last = tick
    this.lights.begin()
    for (const n of this.roads.nodes)
      for (const s of [-1, 1]) {
        const green = this.roads.green(n, s > 0)
        this.lights.add(
          n.x + s * 11.7,
          green ? 5 : 5.63,
          n.z + s * 11.7,
          0.67,
          0.4,
          0.86,
          0,
          0,
          0,
          green ? '#4dffaf' : '#ff544d'
        )
      }
    this.lights.end()
  }
}
