import { Session } from '../core/Session'
import { ActivitySystem } from '../systems/ActivitySystem'
import { MissionSystem, JOBS } from '../systems/MissionSystem'
import { TIME_NAMES, WEATHER_NAMES } from '../config/Constants'
export class PhoneMenu {
  el = document.createElement('section')
  constructor(
    private g: Session,
    private acts: ActivitySystem,
    private jobs: MissionSystem,
    private save: () => void,
    private close: () => void
  ) {}
  open() {
    const g = this.g,
      s = g.state,
      w = g.city.weather
    this.el.className = 'panel phone-panel'
    this.el.innerHTML = `<header><div><small>TIANFU / MOBILE</small><h2>赛博手机</h2></div><button class="close" data-do="close" aria-label="关闭手机">×</button></header>
 <div class="phone-body"><h3>叫车服务</h3><div class="button-grid"><button data-car="0">空投 GT-R</button><button data-car="2">空投闪送电瓶车</button>${s.chips.length === 10 ? '<button data-car="gold">黄金 GT-R</button>' : ''}</div>
 <h3>城市委托</h3><div class="jobs">${JOBS.map((j, i) => '<button data-job="' + i + '"><span>' + j.name + '</span><b>' + (s.completed.includes(i) ? '已完成' : this.jobs.active?.id === i ? '追踪中' : '¥' + j.reward) + '</b></button>').join('')}</div>
 ${this.jobs.active ? '<button data-do="abandon">放弃当前委托</button>' : ''}${this.jobs.failed >= 0 ? '<button data-do="retry">重试上次委托</button>' : ''}
 <h3>城市环境</h3><div class="button-grid"><button data-do="time">时段 · ${TIME_NAMES[w.time]}</button><button data-do="weather">天气 · ${WEATHER_NAMES[w.weather]}</button></div>
 <h3>探索进度</h3><p>熊猫芯片　<b>${s.chips.length}/10</b>　 飞车特技　<b>${s.jumps.length}/8</b></p><button class="primary" data-do="save">手动保存</button><output></output></div>`
    this.el.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button')
      if (!b) return
      g.bus.emit('sound', { kind: 'ui' })
      if (b.dataset.car !== undefined) {
        this.acts.summon(b.dataset.car === 'gold' ? 0 : Number(b.dataset.car), b.dataset.car === 'gold')
        this.close()
      } else if (b.dataset.job !== undefined) {
        if (this.jobs.request(Number(b.dataset.job))) this.close()
        else this.el.querySelector('output')!.textContent = '已有进行中的委托'
      } else
        switch (b.dataset.do) {
          case 'close':
            this.close()
            break
          case 'save':
            this.save()
            break
          case 'time':
            w.nextTime()
            this.open()
            break
          case 'weather':
            w.set(w.time, (w.weather + 1) % 3)
            this.open()
            break
          case 'abandon':
            this.jobs.abandon()
            this.open()
            break
          case 'retry':
            this.jobs.retry()
            this.close()
            break
        }
    }
  }
}
