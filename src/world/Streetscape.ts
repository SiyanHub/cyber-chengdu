import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Batch, solid, glow, shapes, transform } from '../assets/MeshBuilder'
import { canvasTexture, palette } from '../assets/TextureFactory'
import { SIGNS } from '../config/ChengduLore'
import { randomSeed } from '../config/Constants'
import { WeatherSystem } from './WeatherSystem'
import { PhysicsWorld } from '../core/PhysicsWorld'
const font = (n: number) => 'bold ' + n + 'px "Microsoft YaHei",sans-serif'
export function plazaHeight(x: number, z: number) {
  const r = Math.hypot(x, z)
  if (r < 28) return -0.86 * Math.min(1, (28 - r) / 7)
  if (r >= 39 && r <= 47) {
    const a = Math.atan2(z, x)
    if (a > 0.24 && a < 2.68) return Math.min(1, (a - 0.24) / 0.48, (2.68 - a) / 0.48) * 3.1
  }
  return 0
}
export class Streetscape {
  constructor(scene: T.Scene, physics: PhysicsWorld, weather: WeatherSystem) {
    const rng = randomSeed(510107),
      b = new Batch(scene),
      faces: T.BufferGeometry[] = [],
      skins: T.BufferGeometry[] = []
    const vertical = canvasTexture(1024, 1024, (c) => {
      for (let i = 0; i < 32; i++) {
        const x = (i % 8) * 128,
          y = Math.floor(i / 8) * 256,
          color = palette[i % 6],
          txt = SIGNS[i].slice(0, 5)
        c.fillStyle = ['#163a43', '#51263e', '#35374b', '#254542'][i % 4]
        c.fillRect(x, y, 128, 256)
        c.strokeStyle = color
        c.lineWidth = 3
        c.strokeRect(x + 6, y + 6, 116, 244)
        c.strokeRect(x + 11, y + 11, 106, 234)
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = font(Math.min(59, Math.floor(199 / txt.length)))
        c.fillStyle = color
        ;[...txt].forEach((ch, j) => c.fillText(ch, x + 64, y + 29 + ((j + 0.5) * 191) / txt.length, 90))
        c.font = 'bold 10px monospace'
        c.fillText('CHENGDU', x + 64, y + 232)
      }
    })
    const shopTex = canvasTexture(1024, 1024, (c) => {
      for (let id = 0; id < 16; id++) {
        const x = (id % 4) * 256,
          y = Math.floor(id / 4) * 256
        c.fillStyle = '#293940'
        c.fillRect(x, y, 256, 256)
        const grad = c.createLinearGradient(0, y + 69, 0, y + 251)
        grad.addColorStop(0, ['#a77d68', '#758988', '#ae8d64', '#77969a'][id % 4])
        grad.addColorStop(1, '#444948')
        c.fillStyle = grad
        c.fillRect(x + 5, y + 68, 246, 183)
        for (let j = 0; j < 4; j++) {
          c.fillStyle = '#374447'
          c.fillRect(x + j * 65, y + 63, 5, 190)
        }
        for (let j = 0; j < 18; j++) {
          c.fillStyle = j % 3 ? '#775c50' : '#a98a69'
          c.fillRect(x + 7 + rng() * 226, y + 124 + rng() * 70, 6 + rng() * 12, 12 + rng() * 20)
        }
        for (let j = 0; j < 3; j++) {
          c.strokeStyle = '#a7b4a7'
          c.lineWidth = 3
          c.strokeRect(x + 6 + j * 80, y + 74, 72, 70)
          c.fillStyle = '#ffe3aa'
          c.fillRect(x + 14 + j * 81, y + 78, 57, 4)
        }
        c.fillStyle = '#273e44'
        c.fillRect(x + 3, y + 8, 250, 52)
        c.strokeStyle = palette[id % 6]
        c.lineWidth = 3
        c.strokeRect(x + 6, y + 10, 244, 48)
        c.fillStyle = palette[id % 6]
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = font(28)
        c.fillText(SIGNS[id], x + 128, y + 34, 218)
        c.fillStyle = '#73837c'
        c.fillRect(x, y + 235, 256, 13)
      }
    })
    const facade = (
      geos: T.BufferGeometry[],
      id: number,
      nx: number,
      ny: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      angle: number
    ) => {
      const g = shapes.plane.clone(),
        uv = g.attributes.uv
      for (let j = 0; j < uv.count; j++)
        uv.setXY(j, ((id % nx) + uv.getX(j)) / nx, (ny - 1 - Math.floor(id / nx) + uv.getY(j)) / ny)
      g.applyMatrix4(transform(x, y, z, w, h, 1, 0, angle))
      geos.push(g)
    }
    const storefront = (x: number, z: number, angle: number, id: number) => {
      const s = Math.sin(angle),
        c = Math.cos(angle),
        w = 8.6 + (id % 4),
        h = 4.2
      b.add('box', solid, '#354952', x, h / 2, z, w, h, 5, 0, angle)
      physics.add(x, z, Math.abs(c) * w + Math.abs(s) * 5, Math.abs(s) * w + Math.abs(c) * 5, h)
      facade(skins, id % 16, 4, 4, x + s * 2.53, h / 2, z + c * 2.53, w, h, angle)
      b.add('box', solid, '#546b6a', x + s * 2.93, 3.65, z + c * 2.93, w + 0.4, 0.17, 1.2, -0.11, angle)
      b.add('box', glow, palette[id % 6], x + s * 3.5, 3.55, z + c * 3.5, w + 0.3, 0.065, 0.09, 0, angle)
      if (id % 2 === 0) {
        const xx = x + c * w * 0.4 + s * 2,
          zz = z - s * w * 0.4 + c * 2
        b.add('box', solid, '#3c4b54', xx, 6.6, zz, 0.13, 5.2, 0.13)
        b.add('box', solid, '#304750', xx, 8.6, zz, 1.72, 4.4, 0.26, 0, angle)
        facade(faces, id % 32, 8, 4, xx + s * 0.15, 8.6, zz + c * 0.15, 1.65, 4.3, angle)
      }
    }
    // Human-scale retail along the plaza approaches and the commercial and riverside streets.
    for (let i = 0; i < 8; i++) {
      const z = -82 + i * 11.3
      if (z > -9) continue
      storefront(23, z, -Math.PI / 2, i)
      storefront(-26, z, Math.PI / 2, 9 + i)
    }
    for (let i = 0; i < 10; i++) {
      const a = 125 + i * 12,
        c = 41 + i * 12
      if (Math.abs(a - 200) > 17) storefront(a, -15.6, 0, 18 + i)
      if (Math.abs(c - 100) > 17) storefront(c, 172, Math.PI, 4 + i)
    }
    for (let i = 0; i < 5; i++)
      if (Math.abs(-351 + i * 13 + 300) > 14) storefront(-351 + i * 13, 81, 0, 26 + i)
    // Projecting signs turn at the boulevard, making their lettering readable from a moving car.
    for (const side of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const x = side * (19 + (j % 2) * 2),
          z = -60 + j * 9,
          h = 8.4 + (j % 3) * 1.9,
          id = (j + 5 + (side + 1) * 5) % 32
        b.add('box', solid, '#20343d', x, h, z, 2.25, 5.6, 0.32)
        facade(faces, id, 8, 4, x, h, z - 0.17, 2.15, 5.5, Math.PI)
        b.add('box', solid, '#53646c', x + side * 2, h + 2.5, z, 4, 0.13, 0.16)
        b.add('box', glow, palette[id % 6], x - side * 1.13, h, z, 0.08, 5.55, 0.27)
      }
    const addFaces = (groups: T.BufferGeometry[], tex: T.Texture, intensity: number) => {
      const m = new T.MeshStandardMaterial({
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: intensity,
        roughness: 0.55,
        side: T.DoubleSide,
      })
      weather.signs.push(m)
      scene.add(new T.Mesh(mergeGeometries(groups)!, m))
      groups.forEach((v) => v.dispose())
    }
    addFaces(faces, vertical, 1.2)
    addFaces(skins, shopTex, 0.5)
    const bell = canvasTexture(128, 256, (c, w, h) => {
      c.save()
      c.scale(0.5, 1)
      const grd = c.createRadialGradient(128, 128, 1, 128, 128, 124)
      grd.addColorStop(0, 'rgba(255,255,255,.61)')
      grd.addColorStop(0.3, 'rgba(255,255,255,.24)')
      grd.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = grd
      c.fillRect(0, 0, w * 2, h)
      c.restore()
      c.globalCompositeOperation = 'destination-out'
      for (let j = 0; j < 105; j++) {
        c.fillStyle = 'rgba(0,0,0,' + (0.2 + rng() * 0.72) + ')'
        c.fillRect(rng() * 75, j * 2.5, 40 + rng() * 84, 1 + rng() * 1.4)
      }
    })
    const reflected = new T.Group(),
      wet = new Batch(reflected)
    const mat = new T.MeshBasicMaterial({
      map: bell,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
      blending: T.AdditiveBlending,
    })
    for (let i = 0; i < 110; i++) {
      const x = (Math.floor(rng() * 10) - 5) * 100 + (rng() > 0.5 ? 8 : -8),
        z = (Math.floor(rng() * 10) - 5) * 100 + rng() * 64 - 32
      if (z > 185 && z < 268) continue
      wet.add('plane', mat, palette[i % 6], x, 0.055, z, 2 + rng() * 3, 8 + rng() * 9, 1, -Math.PI / 2)
    }
    for (let i = 0; i < 18; i++)
      wet.add(
        'plane',
        mat,
        palette[i % 6],
        (i % 2 ? 1 : -1) * (6 + rng() * 4),
        0.06,
        -80 + i * 4,
        2.6,
        10,
        1,
        -Math.PI / 2
      )
    wet.finish()
    scene.add(reflected)
    weather.reflections = reflected
    const skyline = canvasTexture(256, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, '#7897ba')
      g.addColorStop(0.44, '#b3c2c6')
      g.addColorStop(0.52, '#3d5360')
      g.addColorStop(1, '#283038')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 48; i++) {
        const x = i * 5.4,
          y = 44 + rng() * 15
        c.fillStyle = i % 4 ? '#374452' : '#515565'
        c.fillRect(x, y, 5, 68 - y)
        c.fillStyle = palette[i % 6]
        c.fillRect(x + 1, y + 2, 2, 6)
      }
    })
    skyline.mapping = T.EquirectangularReflectionMapping
    scene.environment = skyline
    const dark = new T.MeshBasicMaterial({
      color: 0x1c2733,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    })
    const shade = new T.Group(),
      sh = new Batch(shade)
    for (const c of physics.all) {
      if (c.top < 8 || c.bottom > 0) continue
      const height = Math.min(45, c.top * 0.6)
      sh.add(
        'plane',
        dark,
        0xffffff,
        (c.minX + c.maxX) / 2 + height * 0.32,
        0.19,
        (c.minZ + c.maxZ) / 2 + height * 0.45,
        c.maxX - c.minX,
        height + (c.maxZ - c.minZ),
        1,
        -Math.PI / 2,
        -0.19
      )
    }
    sh.finish()
    scene.add(shade)
    weather.shadows = shade
    // An elevated arc with two continuous graded approaches crosses the sunbird ring.
    for (let i = 0; i < 58; i++) {
      const a = 0.24 + ((i + 0.5) * 2.44) / 58,
        x = 43 * Math.cos(a),
        z = 43 * Math.sin(a),
        h = plazaHeight(x, z)
      b.add('box', solid, '#60717a', x, h - 0.16, z, 8, 0.31, 2.2, 0, -a)
      for (const r of [39.2, 46.8])
        b.add(
          'box',
          glow,
          r < 40 ? '#65bcae' : '#efb389',
          r * Math.cos(a),
          h + 0.12,
          r * Math.sin(a),
          0.14,
          0.16,
          2.16,
          0,
          -a
        )
      if (i % 6 === 0 && h > 1) b.add('tube', solid, '#536774', x, h * 0.45, z, 0.93, h, 1.24)
    }
    b.finish()
    weather.set(weather.time, weather.weather)
  }
}
