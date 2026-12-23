import * as T from 'three'
import { SIGNS } from '../config/ChengduLore'
import { randomSeed } from '../config/Constants'
type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number) => void
const font = (n: number) => '900 ' + n + 'px "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
export const palette = ['#56f6e1', '#ff638b', '#ffd77c', '#93bbff', '#ff9568', '#c796ff']
export function canvasTexture(w: number, h: number, paint: Painter) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  paint(ctx, w, h)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
function tiled(t: T.Texture) {
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
export class TextureFactory {
  private rng = randomSeed(6101)
  private plates = new Map<string, T.CanvasTexture>()
  private signs?: T.CanvasTexture
  asphalt = tiled(
    canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#505963'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 9500; i++) {
        const v = 42 + Math.floor(this.rng() * 60)
        c.fillStyle = 'rgba(' + v + ',' + (v + 4) + ',' + (v + 7) + ',.55)'
        c.fillRect(this.rng() * w, this.rng() * h, 1.2, 1.2)
      }
    })
  )
  rough = tiled(
    canvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = '#dadada'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 500; i++) {
        c.fillStyle = this.rng() > 0.5 ? '#98a2ae' : '#ffffff'
        c.fillRect(this.rng() * w, this.rng() * h, 3 + this.rng() * 18, 1)
      }
    })
  )
  facade = tiled(
    canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#374357'
      c.fillRect(0, 0, w, h)
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          const n = this.rng()
          c.fillStyle = n > 0.78 ? '#dcaa72' : n > 0.58 ? '#9bbac7' : n > 0.3 ? '#526e83' : '#27394b'
          c.fillRect(i * 32 + 3, j * 32 + 4, 26, 18)
          c.fillStyle = 'rgba(15,27,43,.6)'
          c.fillRect(i * 32 + 14, j * 32 + 3, 2, 22)
          c.fillRect(i * 32, j * 32 + 25, 32, 5)
        }
    })
  )
  tiles = tiled(
    canvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = '#425362'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 ? '#293948' : '#779098'
        c.fillRect(i * 16, 0, 5, h)
      }
      for (let j = 0; j < 4; j++) {
        c.fillStyle = '#243340'
        c.fillRect(0, j * 32, w, 2)
      }
    })
  )
  brick = tiled(
    canvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = '#60443e'
      c.fillRect(0, 0, w, h)
      for (let j = 0; j < 8; j++)
        for (let i = -1; i < 5; i++) {
          c.fillStyle = this.rng() > 0.5 ? '#9b634b' : '#b36e51'
          c.fillRect(i * 32 + (j % 2) * 16, j * 16, 30, 14)
        }
    })
  )
  signAtlas() {
    return (this.signs ??= canvasTexture(2048, 1024, (c) => {
      SIGNS.forEach((txt, i) => {
        const x = (i % 4) * 512,
          y = Math.floor(i / 4) * 128,
          col = palette[i % 6]
        c.fillStyle = ['#152c36', '#492437', '#272842', '#593c27'][i % 4]
        c.fillRect(x, y, 512, 128)
        c.strokeStyle = col
        c.lineWidth = 4
        c.strokeRect(x + 8, y + 8, 496, 112)
        c.fillStyle = col
        c.font = font(59)
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(txt, x + 256, y + 57, 469)
        c.font = '15px monospace'
        c.fillText('R O N G   C I T Y    /    成 都   2 0 7 7', x + 256, y + 100)
      })
    }))
  }
  plate(id: string, green = false, police = false) {
    const key = id + green + police
    let t = this.plates.get(key)
    if (t) return t
    t = canvasTexture(256, 80, (c) => {
      c.fillStyle = police ? '#efebdf' : green ? '#88dc96' : '#2157aa'
      c.fillRect(0, 0, 256, 80)
      c.strokeStyle = green || police ? '#22352e' : '#e6edf4'
      c.lineWidth = 4
      c.strokeRect(4, 4, 248, 72)
      c.fillStyle = c.strokeStyle
      c.font = font(45)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(id, 128, 42, 232)
    })
    this.plates.set(key, t)
    return t
  }
  totem = canvasTexture(512, 512, (c) => {
    c.translate(256, 256)
    c.strokeStyle = '#ffe4a3'
    c.fillStyle = '#ffca62'
    for (const r of [230, 218, 120, 110]) {
      c.lineWidth = r > 220 ? 9 : 4
      c.beginPath()
      c.arc(0, 0, r, 0, Math.PI * 2)
      c.stroke()
    }
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6)
      c.beginPath()
      c.moveTo(0, -30)
      c.quadraticCurveTo(64, -55, 10, -103)
      c.quadraticCurveTo(31, -57, 0, -30)
      c.fill()
    }
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2)
      c.beginPath()
      c.moveTo(-179, -36)
      c.bezierCurveTo(-123, -172, 21, -212, 81, -169)
      c.lineTo(115, -170)
      c.lineTo(86, -148)
      c.bezierCurveTo(-20, -167, -130, -89, -179, -36)
      c.fill()
    }
  })
  screen(tower: boolean) {
    const tex = canvasTexture(tower ? 256 : 640, tower ? 512 : 256, () => {})
    tex.generateMipmaps = false
    tex.minFilter = T.LinearFilter
    const c = (tex.image as HTMLCanvasElement).getContext('2d')!
    let last = -1
    return {
      tex,
      update: (t: number, hacked: boolean) => {
        const frame = Math.floor(t * (tower ? 10 : 15))
        if (frame === last) return
        last = frame
        const w = c.canvas.width,
          h = c.canvas.height
        const phase = t * 0.8,
          section = Math.floor(t / 4) % 3
        const color = hacked ? '#ff4865' : tower ? '#69f7ff' : palette[section * 2]
        c.fillStyle = hacked ? '#361028' : tower ? '#0c2941' : '#122836'
        c.fillRect(0, 0, w, h)
        c.strokeStyle = color
        c.lineWidth = 2
        for (let i = 0; i < (tower ? 40 : 18); i++) {
          c.beginPath()
          for (let x = 0; x <= w; x += 8) {
            let y = (i * h) / (tower ? 40 : 18) + Math.sin(x * 0.018 + phase + i * 0.14) * (tower ? 26 : 9)
            if (x === 0) c.moveTo(x, y)
            else c.lineTo(x, y)
          }
          c.stroke()
        }
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        if (tower) {
          c.fillStyle = '#d6fbff'
          for (let j = 0; j < 4; j++) {
            c.font = font(j % 2 ? 31 : 47)
            c.fillText(
              j % 2 ? 'CHENGDU 2077' : j ? '赛博成都' : '天府之国',
              w / 2,
              ((100 + j * 125 + t * 14) % 550) - 20,
              240
            )
          }
        } else {
          c.save()
          c.translate(155, 122 + Math.sin(phase) * 9)
          const oval = (x: number, y: number, a: number, b: number, col: string) => {
            c.fillStyle = col
            c.beginPath()
            c.ellipse(x, y, a, b, 0, 0, 7)
            c.fill()
          }
          if (hacked) {
            c.font = font(90)
            c.fillStyle = color
            c.fillText('⚡', 0, 0)
          } else if (section === 0) {
            oval(-52, -48, 26, 28, '#101424')
            oval(53, -48, 26, 28, '#101424')
            oval(0, 0, 73, 61, '#e5fff9')
            oval(-30, 0, 23, 22, '#112638')
            oval(30, 0, 23, 22, '#112638')
            oval(0, 26, 11, 7, '#172838')
            oval(81, -25 - Math.sin(t * 5) * 15, 23, 32, '#111f28')
          } else if (section === 1) {
            oval(0, 0, 62, 77, '#ea6756')
            for (const s of [-1, 1]) {
              oval(24 * s, -13, 25, 24, '#f3dbb2')
              oval(22 * s, -13, 12, 10, '#142434')
            }
            oval(0, 37, 22, 10, '#faf0c8')
          } else {
            oval(0, 13, 87, 44, '#d59d59')
            oval(0, 5, 83, 33, '#a52e26')
            for (let j = 0; j < 17; j++) oval(Math.sin(j * 5) * 65, Math.cos(j * 4 + t) * 19, 6, 4, '#ffb458')
          }
          c.restore()
          c.fillStyle = color
          c.font = font(43)
          c.fillText(
            hacked ? '系统接管' : section === 0 ? '赛博太古里' : section === 1 ? '霓虹变脸' : '牛油沸腾',
            430,
            99,
            340
          )
          c.font = 'bold 17px monospace'
          c.fillText(hacked ? 'HACKED BY TIANFU GHOST' : 'CYBER TAIKOO LI', 430, 152, 355)
          if (hacked) {
            for (let j = 0; j < 5; j++)
              c.fillRect((frame * 67 + j * 131) % w, (frame * 13 + j * 63) % h, 90, 4)
          }
        }
        tex.needsUpdate = true
      },
    }
  }
}
