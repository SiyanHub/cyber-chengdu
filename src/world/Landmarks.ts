import * as T from 'three'
import { Batch, StreamMesh, shapes, glow, solid, standard, transform } from '../assets/MeshBuilder'
import { TextureFactory } from '../assets/TextureFactory'
import { PhysicsWorld, type Incline } from '../core/PhysicsWorld'
import { stairsX } from './WaterSystem'
export const JUMPS: Incline[] = [
  [-145, 185, Math.PI / 2],
  [300, 268, Math.PI / 2],
  [-200, 268, -Math.PI / 2],
  [400, -253, 0],
  [0, -154, Math.PI],
  [500, 350, 0],
  [-400, 137, Math.PI],
  [100, -355, Math.PI],
].map(([x, z, yaw]) => ({ x, z, yaw, width: 6.5, length: 16, height: 3.4, base: 0 }))
export const CHIPS = [
  { x: 85, y: 4, z: 140 },
  { x: 10, y: -1.7, z: 231 },
  { x: -296, y: 0.2, z: 63 },
  { x: 350, y: 0, z: -302 },
  { x: 455, y: 4, z: 286 },
  { x: 147, y: 0, z: -20 },
  { x: -148, y: 4, z: -48 },
  { x: 208, y: -1.7, z: 212 },
  { x: 130, y: 4, z: -156 },
  { x: 36, y: 0, z: 25 },
]
function wedgeGeometry() {
  const g = new T.BufferGeometry(),
    a = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0.5, -0.5, 1, 0.5, -0.5, 0, 0.5, 0.5, 0, 0.5]
  g.setAttribute('position', new T.Float32BufferAttribute(a, 3))
  g.setIndex([0, 3, 2, 0, 2, 1, 4, 5, 2, 4, 2, 3, 0, 4, 3, 1, 2, 5, 0, 1, 5, 0, 5, 4])
  g.computeVertexNormals()
  return g
}
const wedge = wedgeGeometry()
export class Landmarks {
  private screen: ReturnType<TextureFactory['screen']>
  private towers: ReturnType<TextureFactory['screen']>
  private chips: StreamMesh
  private fountain: StreamMesh
  constructor(scene: T.Scene, physics: PhysicsWorld, tex: TextureFactory) {
    const b = new Batch(scene)
    const box = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      col: string,
      lit = false,
      ry = 0,
      rx = 0,
      rz = 0
    ) => b.add('box', lit ? glow : solid, col, x, y, z, w, h, d, rx, ry, rz)
    const ell = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      col: string,
      lit = false
    ) => b.add('ball', lit ? glow : solid, col, x, y, z, w, h, d)
    const cyl = (x: number, y: number, z: number, w: number, h: number, d: number, col: string) =>
      b.add('tube', solid, col, x, y, z, w, h, d)
    const hoop = (x: number, y: number, z: number, d: number, col: string) =>
      b.add('ring', glow, col, x, y, z, d, d, 0.7, -Math.PI / 2)
    // The sunbird plaza is recessed between two walkable concentric terraces.
    const terrace = new T.LatheGeometry(
      [new T.Vector2(0.01, -0.86), new T.Vector2(21, -0.86), new T.Vector2(28, 0.015)],
      72
    )
    const stone = standard('#71818b', 0.2, 0.53)
    stone.side = T.DoubleSide
    scene.add(new T.Mesh(terrace, stone))
    hoop(0, -0.55, 0, 50, '#c99d5e')
    hoop(0, 0.07, 0, 77, '#6fadae')
    const sunbird = new T.Mesh(
      new T.PlaneGeometry(34, 34),
      new T.MeshBasicMaterial({ map: tex.totem, transparent: true, depthWrite: false })
    )
    sunbird.rotation.x = -Math.PI / 2
    sunbird.position.y = -0.82
    scene.add(sunbird)
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        x = 32 * Math.cos(a),
        z = 32 * Math.sin(a)
      if (Math.abs(x) < 10) continue
      cyl(x, 1.5, z, 1.1, 3, 1.1, '#705b58')
      ell(x, 3.25, z, 1.32, 0.7, 1.32, '#ffc776', true)
    }
    for (let i = 0; i < 3; i++)
      b.add(
        'ring',
        glow,
        ['#ffbe7a', '#ec937a', '#74eadc'][i],
        13,
        5 + i * 1.8,
        10,
        6,
        6,
        0.65,
        0.22 + i * 0.25,
        i * 0.9,
        0.32
      )
    cyl(13, 2.4, 10, 1.1, 4.8, 1.1, '#d3a377')
    this.fountain = new StreamMesh(scene, shapes.ball, glow, 42)
    const glass = standard('#688b9e', 0.36, 0.38)
    glass.map = tex.facade
    glass.emissiveMap = tex.facade
    glass.emissive.set('#778b9c')
    const ifsX = 246,
      ifsZ = -48
    b.add('box', glass, 0xffffff, ifsX, 34, ifsZ, 54, 68, 44)
    physics.add(ifsX, ifsZ, 54, 44, 68)
    for (let y = 3; y < 69; y += 4.5) box(ifsX, y, ifsZ, 54.4, 0.32, 44.4, '#91acad')
    box(ifsX, 68.2, ifsZ, 55, 0.45, 45, '#ffaf93', true)
    for (const x of [220, 231, 242, 253, 265, 273]) box(x, 34, -25.9, 0.4, 67, 0.4, '#4ec8d1', true)
    const dark = '#182330',
      white = '#e1e8e4'
    ell(238, 66, -22, 14, 17, 11, white)
    ell(237, 75, -24, 10.4, 9, 9.5, white)
    for (const s of [-1, 1]) {
      ell(237 + s * 4.6, 78.8, -24, 3.7, 3.8, 3.6, dark)
      ell(237 + s * 2.4, 75, -19.9, 2.8, 2.4, 1.2, dark)
      ell(238 + s * 6.4, 68.4, -24.7, 4.6, 8.4, 5.9, dark)
      ell(238 + s * 5, 59.4, -21, 4.7, 6.3, 5, dark)
    }
    box(237, 75, -19.2, 8, 0.72, 0.41, '#3cffff', true)
    ell(237, 72.8, -19.4, 1.7, 1, 1, dark)
    for (let k = 0; k < 12; k++) {
      const x = 251 + (k % 4) * 2,
        z = -54 + Math.floor(k / 4) * 2.2
      cyl(x, 72, z, 0.32, 8 + (k % 3), 0.32, '#65a77d')
      ell(x + 0.6, 75, z, 2.3, 0.7, 0.8, '#75edaa', true)
    }
    this.screen = tex.screen(false)
    this.towers = tex.screen(true)
    const tv = new T.MeshBasicMaterial({ map: this.screen.tex, side: T.DoubleSide, toneMapped: false })
    box(151, 12, -49, 48, 24, 36, '#354452')
    physics.add(151, -49, 48, 36, 24)
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = []
    const contour = [
      [-24, 18],
      [-15, 18],
      [-5, 18],
      [7, 18],
      [15, 18],
      [19, 17],
      [22, 15],
      [24, 11],
      [24, 2],
      [24, -8],
      [24, -17],
    ]
    for (let i = 0; i < contour.length; i++) {
      const [x, z] = contour[i]
      pos.push(151 + x, 8, -48.7 + z, 151 + x, 24, -48.7 + z)
      uv.push(i / (contour.length - 1), 0, i / (contour.length - 1), 1)
      if (i) idx.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i, 2 * i + 1, 2 * i - 1)
    }
    const screenG = new T.BufferGeometry()
    screenG.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    screenG.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    screenG.setIndex(idx)
    scene.add(new T.Mesh(screenG, tv))
    const towerMat = new T.MeshBasicMaterial({ map: this.towers.tex, toneMapped: false })
    for (const x of [354, 446]) {
      const profile = [
        new T.Vector2(18, 0),
        new T.Vector2(20, 24),
        new T.Vector2(18.7, 57),
        new T.Vector2(15.5, 99),
        new T.Vector2(13, 146),
        new T.Vector2(10, 174),
        new T.Vector2(7, 185),
        new T.Vector2(0, 185),
      ]
      const tower = new T.Mesh(new T.LatheGeometry(profile, 24), towerMat)
      tower.position.set(x, 0, 355)
      scene.add(tower)
      physics.add(x, 355, 33, 34, 184)
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4
        box(x + Math.sin(a) * 14.8, 90, 355 + Math.cos(a) * 14.8, 0.53, 180, 0.55, '#7ff8ff', true, a, -0.053)
      }
      hoop(x, 184.5, 355, 15, '#ffe6a3')
    }
    box(400, 109, 355, 77, 5.6, 8, '#6d9ab0')
    box(400, 106.6, 355, 78, 0.56, 8.5, '#5af8ef', true)
    physics.add(400, 355, 80, 8, 112, 106)
    for (const bx of [0, 200]) {
      box(bx, -0.31, 225, 26, 0.62, 57, '#a9a196')
      physics.add(bx, 225, 26, 50, 0, -0.62)
      for (const s of [-1, 1]) {
        const xx = bx + s * 11.5
        box(xx, 1.1, 225, 0.32, 0.42, 51, '#d7a471')
        for (let j = 0; j < 8; j++) {
          const z = 201 + j * 7
          cyl(xx, 2.95, z, 0.5, 5.9, 0.5, '#a34d42')
          ell(xx, 4.7, z + 1.8, 0.94, 1.14, 0.94, '#ff5742', true)
        }
        for (let j = 0; j < 3; j++) {
          const z = 208 + j * 17
          for (const sign of [-1, 1]) {
            box(xx + sign * 1.25, 6.25, z, 2.9, 0.33, 18, '#4b626d', false, 0, 0, -sign * 0.24)
            box(xx + sign * 2.55, 6.02, z, 0.18, 0.18, 18.4, '#ffc989', true)
          }
        }
      }
      for (const z of [205, 225, 245]) {
        for (const s of [-1, 1]) cyl(bx + s * 8.8, -1.85, z, 2.3, 3.8, 2.3, '#897e7d')
      }
    }
    for (let x = -585; x <= 585; x += 12)
      for (const z of [199.4, 250.6]) {
        if (Math.abs(x) < 18 || Math.abs(x - 200) < 18 || stairsX.some((n) => Math.abs(x - n) < 10)) continue
        box(x, 0.92, z, 11.3, 0.13, 0.19, '#aab6b8')
        cyl(x - 5.5, 0.57, z, 0.23, 1.13, 0.23, '#667782')
      }
    for (const x of stairsX)
      for (const s of [-1, 1])
        for (let i = 0; i < 9; i++)
          box(x, -0.18 - i * 0.26, s < 0 ? 200 + i * 0.83 : 250 - i * 0.83, 8, 0.29, 1, '#7e8b8d')
    for (let i = 0; i < 12; i++) {
      const x = 35 + i * 12
      box(x, 2.5, 174, 9, 5, 9, '#3f5067')
      box(x, 4.5, 179, 8.7, 0.7, 0.3, i % 2 ? '#f27c98' : '#6ae7da', true)
      box(x, 0.52, 183, 3, 1, 1.3, '#8c6070')
    }
    for (const s of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const x = -350 + j * 21,
          z = s < 0 ? 31 : 68
        if (Math.abs(x + 300) < 12) continue
        box(x, 3, z, 15, 6, 12, '#846454')
        physics.add(x, z, 15, 12, 6.8)
        for (const r of [-1, 1]) box(x, 6.42, z + r * 3, 17, 0.68, 7, '#465c69', false, 0, r * 0.26)
        box(x, 4.5, z - s * 6.13, 12, 1, 0.3, '#f6a568', true)
        cyl(x - 5, 3, z - s * 6.2, 0.45, 6, 0.45, '#9b4c41')
      }
    for (let i = 0; i < 29; i++) {
      const x = -365 + i * 4,
        z = 48 + Math.sin(i * 0.55) * 2
      ell(x, 6.3 + Math.cos(i * 0.25) * 0.6, z, 1.05, 1.45, 1.05, '#ff6048', true)
      box(x, 7.25, z, 4.1, 0.07, 0.09, '#575362')
    }
    for (const x of [-339.5, -318.5, -276.5])
      for (const side of [-1, 1]) {
        const bx = x + side * 0.94
        cyl(bx, 0.49, 40, 0.38, 0.98, 0.38, '#986d58')
        box(bx, 0.77, 40, 0.4, 0.07, 0.4, '#e9a165', true)
        physics.add(bx, 40, 0.4, 0.4, 0.98)
      }
    box(347, 8, -352, 57, 16, 36, '#995e4c')
    physics.add(347, -352, 57, 36, 16)
    for (let i = 0; i < 4; i++) {
      const x = 321 + i * 11
      cyl(x, 19, -367, 3.5, 38 + (i % 2) * 5, 3.5, '#aa7363')
      cyl(x, 33, -367, 3.7, 1.3, 3.7, '#ffd6a3')
      b.add('tube', glow, '#fe7464', x, 38 + (i % 2) * 2, -367, 3.8, 0.5, 3.8)
    }
    box(347, 13, -332, 50, 1.1, 1, '#70ecda', true)
    for (const j of JUMPS) {
      b.add(wedge, solid, '#66727c', j.x, 0, j.z, j.width, j.height, j.length, 0, j.yaw)
      physics.inclines.push(j)
      for (const v of [-0.25, 0, 0.25])
        for (const s of [-1, 1]) {
          const lx = s * 0.72,
            lz = v * j.length
          box(
            j.x + lx * Math.cos(j.yaw) + lz * Math.sin(j.yaw),
            j.height * (v + 0.5) + 0.1,
            j.z + lz * Math.cos(j.yaw) - lx * Math.sin(j.yaw),
            0.22,
            0.14,
            2.2,
            '#f9dc70',
            true,
            j.yaw - s * 0.53,
            -0.18
          )
        }
    }
    for (const chip of CHIPS.filter((c) => c.y === 4)) {
      box(chip.x, 2, chip.z, 10, 4, 9, '#63727c')
      box(chip.x, 4, chip.z, 10, 0.14, 9, '#71d8cd', true)
      const ramp = { x: chip.x, z: chip.z - 10, width: 7, length: 12, height: 4, base: 0, yaw: 0 }
      b.add(wedge, solid, '#849392', ramp.x, 0, ramp.z, 7, 4, 12)
      physics.inclines.push(ramp)
      physics.inclines.push({ x: chip.x, z: chip.z, width: 10, length: 9, height: 0, base: 4, yaw: 0 })
    }
    b.finish()
    this.chips = new StreamMesh(scene, shapes.box, glow, 10)
    this.update(0, false, [])
  }
  update(t: number, hacked: boolean, collected: number[]) {
    this.screen.update(t, hacked)
    this.towers.update(t, false)
    this.chips.begin()
    for (let i = 0; i < CHIPS.length; i++) {
      if (collected.includes(i)) continue
      const c = CHIPS[i]
      this.chips.add(
        c.x,
        c.y + 1.2 + Math.sin(t * 2 + i) * 0.22,
        c.z,
        0.82,
        0.82,
        0.26,
        0.15,
        t * 1.6,
        0.76,
        i % 2 ? '#ffe48c' : '#5cfbe2'
      )
    }
    this.chips.end()
    this.fountain.begin()
    for (let i = 0; i < 42; i++) {
      const a = i * 2.399,
        u = (t * 0.73 + i * 0.173) % 1,
        d = u * 4
      this.fountain.add(
        Math.sin(a) * d,
        -0.69 + u * (1 - u) * 15,
        Math.cos(a) * d,
        0.14,
        0.44,
        0.14,
        0,
        0,
        0,
        i % 3 ? '#82f5eb' : '#b5b6ff'
      )
    }
    this.fountain.end()
  }
}
