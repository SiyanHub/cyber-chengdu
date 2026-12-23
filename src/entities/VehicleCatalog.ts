import { merged, type Piece } from '../assets/MeshBuilder'
export const CARS = [
  {
    name: '天府 GT-R',
    top: 235,
    accel: 15,
    grip: 5.5,
    turn: 1.58,
    hp: 145,
    w: 2.12,
    d: 4.75,
    h: 1.21,
    paint: 0x64ded7,
    plate: '川A·88888',
  },
  {
    name: '蓉城新能源网约车',
    top: 155,
    accel: 9,
    grip: 7.5,
    turn: 1.45,
    hp: 115,
    w: 1.92,
    d: 4.48,
    h: 1.52,
    paint: 0xe3ebed,
    plate: '川A·D20771',
  },
  {
    name: '蓉城闪送电瓶车',
    top: 115,
    accel: 10,
    grip: 8.4,
    turn: 2.32,
    hp: 78,
    w: 0.76,
    d: 1.98,
    h: 1.3,
    paint: 0xf9b849,
    plate: '川A·E1026',
  },
  {
    name: '蓉城特警拦截车',
    top: 215,
    accel: 13,
    grip: 7,
    turn: 1.6,
    hp: 230,
    w: 2.14,
    d: 4.93,
    h: 1.57,
    paint: 0xc8d2db,
    plate: '川A·071警',
  },
  {
    name: '成都蓝白出租车',
    top: 150,
    accel: 8.8,
    grip: 7.25,
    turn: 1.6,
    hp: 124,
    w: 1.93,
    d: 4.49,
    h: 1.48,
    paint: 0x78b7e7,
    plate: '川A·T0991',
  },
  {
    name: '重型装甲 SUV',
    top: 165,
    accel: 9.2,
    grip: 6.1,
    turn: 1.24,
    hp: 355,
    w: 2.48,
    d: 5.26,
    h: 2.04,
    paint: 0xa1b3ad,
    plate: '川A·70519',
  },
] as const
export function carGeometry(k: number) {
  const v = CARS[k],
    w = v.w,
    d = v.d,
    h = v.h
  const a: Piece[] = []
  const part = (
    s: Piece['s'],
    c: number,
    x: number,
    y: number,
    z: number,
    wx: number,
    hy: number,
    dz: number,
    rx = 0,
    rz = 0
  ) => a.push({ s, c, p: [x, y, z], size: [wx, hy, dz], r: [rx, 0, rz] })
  if (k === 2) {
    part('box', 0x293b42, 0, 0.32, -0.04, 0.44, 0.16, 1.62)
    part('box', 0xffffff, 0, 0.68, 0.45, 0.43, 0.71, 0.29, -0.17)
    part('ball', 0x343c42, 0, 0.71, -0.14, 0.52, 0.28, 0.89)
    part('box', 0xffc246, 0, 0.92, -0.7, 0.75, 0.66, 0.64)
    part('box', 0xffe398, 0, 1.25, -0.7, 0.78, 0.07, 0.67)
    part('box', 0x889497, 0, 1.22, 0.59, 0.72, 0.08, 0.12)
    for (const side of [-1, 1]) {
      part('box', 0x83989e, side * 0.16, 0.56, 0.71, 0.075, 0.66, 0.09, -0.2)
      part('ball', 0x274957, side * 0.38, 1.34, 0.58, 0.19, 0.1, 0.12)
    }
  } else {
    part('bevel', 0x27333e, 0, 0.29, 0, w * 0.91, 0.21, d * 0.97)
    part('bevel', 0xffffff, 0, h * 0.44, 0, w, h * 0.3, d * 0.93)
    part('bevel', 0xcad9dd, 0, h * 0.48, d * 0.445, w * 0.92, h * 0.23, d * 0.12, -0.1)
    part('box', k === 3 ? 0x253240 : 0xdde5e7, 0, h * 0.6, -d * 0.36, w * 0.96, h * 0.22, d * 0.26)
    part('box', 0x284650, 0, h * 0.76, -d * 0.047, w * 0.77, h * 0.37, d * 0.41)
    part('box', 0x44616b, 0, h * 0.77, d * 0.178, w * 0.76, h * 0.39, d * 0.1, -0.48)
    part('box', 0x36505c, 0, h * 0.76, -d * 0.26, w * 0.75, h * 0.35, d * 0.09, 0.49)
    part('box', k === 3 || k === 5 ? 0x435057 : 0xe7e6da, 0, h * 0.992, -d * 0.055, w * 0.77, 0.075, d * 0.36)
    for (const s of [-1, 1]) {
      part('box', k === 4 ? 0xc5e3ff : 0x58616d, s * w * 0.49, h * 0.43, -0.12, 0.07, 0.13, d * 0.65)
      part('box', 0xb9c4c5, s * w * 0.395, h * 0.78, -0.12, 0.07, h * 0.32, 0.12)
      part('box', 0x374d59, s * w * 0.54, h * 0.73, d * 0.14, 0.22, 0.12, 0.25)
    }
    part('box', 0x182630, 0, h * 0.37, d * 0.494, w * 0.56, h * 0.15, 0.06)
    part('box', 0x1e2b36, 0, h * 0.32, -d * 0.49, w * 0.92, 0.15, 0.1)
    if (k === 0) {
      part('box', 0x33434f, 0, h * 0.88, -d * 0.43, w * 1.03, 0.095, 0.41)
      for (const s of [-1, 1]) part('box', 0x5b696d, s * w * 0.32, h * 0.69, -d * 0.43, 0.09, 0.39, 0.1)
    }
    if (k === 3) {
      part('box', 0x374450, 0, h + 0.09, 0, 1.35, 0.11, 0.36)
      part('box', 0xff394f, -0.36, h + 0.19, 0, 0.62, 0.17, 0.29)
      part('box', 0x4089ff, 0.36, h + 0.19, 0, 0.62, 0.17, 0.29)
    }
    if (k === 4) part('box', 0xffe395, 0, h + 0.16, -0.04, 0.74, 0.23, 0.31)
    if (k === 5) {
      for (const s of [-1, 1]) part('box', 0x444f51, s * w * 0.35, h + 0.08, 0, 0.12, 0.13, d * 0.57)
      part('box', 0x4a5556, 0, h * 0.45, d * 0.515, w, 0.26, 0.23)
    }
  }
  return merged(a)
}
