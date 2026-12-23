import { Session } from '../core/Session'
import { Ecology } from '../core/Ecology'
import { MissionSystem, JOBS } from '../systems/MissionSystem'
import { Navigation } from '../systems/Navigation'
import { STORES } from '../world/PropsManager'
import { DISTRICTS } from '../config/ChengduLore'
import { type Point } from '../config/Constants'
export class Minimap {
  private base = document.createElement('canvas')
  canvas = document.createElement('canvas')
  constructor(
    private g: Session,
    private eco: Ecology,
    private missions: MissionSystem,
    private nav: Navigation
  ) {
    const c = this.base
    c.width = c.height = 1200
    const ctx = c.getContext('2d')!
    ctx.translate(600, 600)
    ctx.fillStyle = '#10222b'
    ctx.fillRect(-600, -600, 1200, 1200)
    ctx.strokeStyle = '#20353b'
    ctx.lineWidth = 1
    for (let i = -600; i <= 600; i += 25) {
      ctx.beginPath()
      ctx.moveTo(i, -600)
      ctx.lineTo(i, 600)
      ctx.moveTo(-600, i)
      ctx.lineTo(600, i)
      ctx.stroke()
    }
    ctx.fillStyle = '#28414a'
    for (const b of g.city.blocks.footprints) ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
    ctx.fillStyle = '#185768'
    ctx.fillRect(-600, 200, 1200, 50)
    ctx.strokeStyle = '#348092'
    ctx.strokeRect(-600, 200, 1200, 50)
    for (const wide of [true, false]) {
      ctx.strokeStyle = wide ? '#526269' : '#293d46'
      ctx.lineWidth = wide ? 14 : 10
      ctx.beginPath()
      for (const [a, b] of g.city.roads.edges) {
        ctx.moveTo(a.x, a.z)
        ctx.lineTo(b.x, b.z)
      }
      ctx.stroke()
    }
    ctx.strokeStyle = '#a18455'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(0, 0, 35, 0, 7)
    ctx.stroke()
    this.canvas.width = this.canvas.height = 270
    this.canvas.setAttribute('aria-label', '180 米旋转城区雷达')
  }
  draw(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    center: Point,
    scale: number,
    rotation: number,
    full: boolean
  ) {
    const { g, eco, missions, nav } = this
    ctx.save()
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = '#0b1b23'
    ctx.fillRect(0, 0, w, h)
    ctx.translate(w / 2, h / 2)
    ctx.rotate(rotation)
    ctx.scale(scale, scale)
    ctx.translate(-center.x, -center.z)
    ctx.drawImage(this.base, -600, -600)
    if (nav.route.length > 1) {
      ctx.strokeStyle = nav.marker ? '#61e3ee' : '#ffc469'
      ctx.lineWidth = (full ? 3 : 3.7) / scale
      ctx.lineJoin = 'round'
      ctx.beginPath()
      for (let i = 0; i < nav.route.length; i++) {
        const n = nav.route[i]
        if (i) ctx.lineTo(n.x, n.z)
        else ctx.moveTo(n.x, n.z)
      }
      ctx.stroke()
    }
    const dot = (p: Point, col: string, r: number, shape = 'circle') => {
      ctx.save()
      ctx.translate(p.x, p.z)
      ctx.rotate(-rotation)
      ctx.scale(1 / scale, 1 / scale)
      ctx.fillStyle = col
      ctx.strokeStyle = '#10212a'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      if (shape === 'diamond') {
        ctx.moveTo(0, -r)
        ctx.lineTo(r, 0)
        ctx.lineTo(0, r)
        ctx.lineTo(-r, 0)
        ctx.closePath()
      } else if (shape === 'square') {
        ctx.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6)
      } else ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
    for (const s of STORES)
      dot(
        s,
        s.type === 'arms' ? '#ff9768' : s.type === 'paint' ? '#68dce3' : '#7dd59b',
        full ? 4 : 4.3,
        'square'
      )
    for (const j of JOBS) dot(j.start, '#ffcb6a', full ? 5 : 6, 'diamond')
    if (missions.target) dot(missions.target, '#ffe8ac', 7, 'diamond')
    for (const u of eco.wanted.units)
      if (u.car.active) dot(u.car.p, Math.sin(g.city.t * 8) > 0 ? '#fc6576' : '#789ffa', 4)
    for (const d of eco.drones.actors) if (d.alive) dot(d.p, '#da91f4', 4, 'diamond')
    if (nav.marker) dot(nav.marker, '#59efea', 7, 'diamond')
    if (full) {
      ctx.font = 'bold ' + 13 / scale + 'px "Microsoft YaHei",sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (const d of DISTRICTS) {
        ctx.lineWidth = 4 / scale
        ctx.strokeStyle = '#10252e'
        ctx.strokeText(d.name, d.x, d.z - 18 / scale)
        ctx.fillStyle = '#cee3df'
        ctx.fillText(d.name, d.x, d.z - 18 / scale)
      }
    }
    const p = g.player.focus
    ctx.translate(p.x, p.z)
    ctx.rotate(-(g.player.ride?.yaw ?? g.player.yaw))
    ctx.scale(1 / scale, 1 / scale)
    ctx.fillStyle = '#e9fff7'
    ctx.strokeStyle = '#183d48'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, 9)
    ctx.lineTo(-6, -6)
    ctx.lineTo(0, -3)
    ctx.lineTo(6, -6)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  update() {
    this.draw(
      this.canvas.getContext('2d')!,
      270,
      270,
      this.g.player.focus,
      1.8,
      Math.PI + (this.g.player.ride?.yaw ?? this.g.camera.yaw),
      false
    )
  }
}
