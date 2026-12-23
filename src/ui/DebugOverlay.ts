import { Session } from '../core/Session'
import { Ecology } from '../core/Ecology'
import { ActivitySystem } from '../systems/ActivitySystem'
import { DISTRICTS } from '../config/ChengduLore'
import { CARS } from '../entities/VehicleCatalog'
export class DebugOverlay {
  el = document.createElement('section')
  private out: HTMLElement | null = null
  constructor(
    private g: Session,
    private eco: Ecology,
    private acts: ActivitySystem,
    private close: () => void
  ) {}
  open() {
    this.el.className = 'panel debug-panel'
    this.el.innerHTML = `<header><div><small>RUNTIME / TELEMETRY</small><h2>开发者面板</h2></div><button class="close" aria-label="关闭调试">×</button></header><p class="metrics"></p>
 <div class="button-grid"><button data-a="cash">+ ¥10,000</button><button data-a="clear">清除通缉</button><button data-a="max">五星通缉</button></div>
 <h3>载具调度</h3><div class="button-grid">${CARS.map((v, i) => '<button data-car="' + i + '">' + v.name + '</button>').join('')}<button data-a="all">全部六款</button></div>
 <h3>地标瞬移</h3><div class="button-grid">${DISTRICTS.map((d, i) => '<button data-zone="' + i + '">' + d.name + '</button>').join('')}</div><output></output>`
    this.out = this.el.querySelector('.metrics')
    this.metrics()
    this.el.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button')
      if (!b) return
      const g = this.g
      if (b.classList.contains('close')) {
        this.close()
        return
      }
      if (b.dataset.zone !== undefined) {
        const i = Number(b.dataset.zone),
          d = DISTRICTS[i]
        const [x, z, yaw, pitch] = [
          [d.x, d.z, 0, 0.12],
          [200, 66, 2.73, -0.47],
          [397, 489, Math.PI, -0.44],
          [18, 185, -0.42, 0.06],
          [-300, 14, 0, 0.08],
          [317, -302, 2.62, -0.12],
        ][i]
        g.player.teleport(x, g.city.physics.ground(x, z) + 0.06, z)
        g.player.yaw = yaw
        if (g.player.ride) g.player.ride.yaw = yaw
        g.camera.reset(yaw, pitch)
        g.bus.emit('toast', '已抵达 · ' + d.name)
        this.close()
        return
      }
      if (b.dataset.car !== undefined) this.acts.summon(Number(b.dataset.car))
      else if (b.dataset.a === 'all') {
        for (let i = 0; i < 6; i++) this.acts.summon(i)
      } else if (b.dataset.a === 'clear') this.eco.wanted.clear()
      else if (b.dataset.a === 'max') this.eco.wanted.setStars(5)
      else if (b.dataset.a === 'cash') g.state.cash += 10000
      this.el.querySelector('output')!.textContent = '已执行 · ' + b.textContent
      this.metrics()
    }
  }
  metrics() {
    const g = this.g,
      e = this.eco
    if (this.out)
      this.out.textContent =
        'FPS ' +
        g.engine.fps +
        '　/　DrawCalls ' +
        g.engine.calls +
        '　/　行人 ' +
        e.peds.actors.length +
        '　车辆 ' +
        g.fleet.cars.filter((v) => v.active).length +
        '　敌人 ' +
        (e.enemies.actors.length + e.drones.actors.length)
  }
}
