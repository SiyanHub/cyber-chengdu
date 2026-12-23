import { Minimap } from './Minimap'
import { Navigation } from '../systems/Navigation'
import { clamp } from '../config/Constants'
export class WorldMapModal {
  element = document.createElement('section')
  canvas = document.createElement('canvas')
  zoom = 1
  cx = 0
  cz = 0
  private need = true
  private scale = 1
  private pressed = false
  private moved = false
  private sx = 0
  private sy = 0
  constructor(
    private radar: Minimap,
    private nav: Navigation,
    close: () => void
  ) {
    const el = this.element
    el.className = 'panel map-panel'
    el.setAttribute('aria-label', '全城地图')
    el.innerHTML =
      '<header><div><small>RONG CITY / NAVIGATION</small><h2>全城地图</h2></div><button class="close" aria-label="关闭地图">×</button></header><div class="map-area"></div><footer><div class="legend"><i class="job"></i>委托 <i class="food"></i>餐饮 <i class="arms"></i>军火 <i class="paint"></i>改车 <i class="air"></i>无人机</div><span>点击设点 · 拖动平移 · 滚轮缩放 · 右键清除</span></footer>'
    el.querySelector('.close')!.addEventListener('click', close)
    el.querySelector('.map-area')!.append(this.canvas)
    this.canvas.setAttribute('aria-label', '地图标点与路网')
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        const old = this.scale
        this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.0017), 0.85, 4)
        const r = this.canvas.getBoundingClientRect(),
          mx = e.clientX - r.left - r.width / 2,
          my = e.clientY - r.top - r.height / 2
        this.scale = (Math.min(r.width, r.height) / 1160) * this.zoom
        this.cx = clamp(this.cx + mx / old - mx / this.scale, -600, 600)
        this.cz = clamp(this.cz + my / old - my / this.scale, -600, 600)
        this.need = true
        this.draw()
      },
      { passive: false }
    )
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault()
      this.nav.set(null)
      this.need = true
      this.draw()
    })
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      this.pressed = true
      this.moved = false
      this.sx = e.clientX
      this.sy = e.clientY
      this.canvas.setPointerCapture(e.pointerId)
    })
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.pressed) return
      const dx = e.clientX - this.sx,
        dy = e.clientY - this.sy
      if (Math.abs(dx) + Math.abs(dy) > 3 || this.moved) {
        this.moved = true
        this.cx = clamp(this.cx - dx / this.scale, -600, 600)
        this.cz = clamp(this.cz - dy / this.scale, -600, 600)
        this.sx = e.clientX
        this.sy = e.clientY
        this.need = true
        this.draw()
      }
    })
    this.canvas.addEventListener('pointerup', (e) => {
      if (!this.pressed) return
      this.pressed = false
      if (this.moved) return
      const r = this.canvas.getBoundingClientRect()
      this.nav.set({
        x: clamp(this.cx + (e.clientX - r.left - r.width / 2) / this.scale, -580, 580),
        z: clamp(this.cz + (e.clientY - r.top - r.height / 2) / this.scale, -580, 580),
      })
      this.need = true
      this.draw()
    })
  }
  open() {
    this.need = true
    this.draw()
  }
  draw(force = false) {
    const r = this.canvas.getBoundingClientRect()
    if (r.width < 1) return
    const w = Math.round(r.width),
      h = Math.round(r.height)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
      this.need = true
    }
    if (!this.need && !force) return
    this.need = false
    this.scale = (Math.min(w, h) / 1160) * this.zoom
    this.radar.draw(this.canvas.getContext('2d')!, w, h, { x: this.cx, z: this.cz }, this.scale, 0, true)
  }
}
