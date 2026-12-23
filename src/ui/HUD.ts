import { Session } from '../core/Session'
import { Ecology } from '../core/Ecology'
import { Minimap } from './Minimap'
import { ActivitySystem } from '../systems/ActivitySystem'
import { MissionSystem, JOBS } from '../systems/MissionSystem'
import { inputWeapons } from '../entities/WeaponValues'
import { DISTRICTS, district } from '../config/ChengduLore'
import { CHANNELS, RadioSystem } from '../audio/RadioSystem'
export class HUD {
  el = document.createElement('div')
  private nodes: Record<string, HTMLElement> = {}
  private area = -1
  private regionTime = 0
  private msgTime = 0
  private hitTime = 0
  private first = 12
  private clock = 0
  private message = ''
  constructor(
    private g: Session,
    private eco: Ecology,
    private missions: MissionSystem,
    private acts: ActivitySystem,
    private map: Minimap,
    private radio: RadioSystem
  ) {
    this.el.className = 'hud'
    this.el.innerHTML = `<div class="hud-location"><b class="seal small-seal">蓉</b><div><small>RONG CITY</small><strong id="zone"></strong></div></div>
  <div class="first-tip" id="tip">WASD 移动　·　F 上下车　·　M 地图　·　P 手机　·　Esc 暂停</div>
  <div class="hud-money"><div id="cash"></div><div id="weapon"></div><div id="stars"></div><small id="escape"></small></div>
  <div class="reticle" id="aim"><i></i><i></i></div><div class="hitmark" id="hit">×</div><div id="region" class="region"></div>
  <div class="radar"><div class="radar-cap"><span>城区雷达</span><kbd>M</kbd></div><div id="radar"></div><div class="vitals"><i id="hp"></i><i id="armor"></i><i id="stamina"></i></div></div>
  <div class="drive" id="drive"><small id="car"></small><div><b id="speed"></b> <em>KM/H</em> <kbd id="gear"></kbd></div><div class="nitro"><i id="nitro"></i></div><small id="station"></small></div>
  <div class="assignment" id="assignment"></div><div class="action-hint" id="hint"></div><div class="toast" id="msg"></div><div class="arrest" id="arrest"></div>`
    this.el.querySelectorAll<HTMLElement>('[id]').forEach((n) => (this.nodes[n.id] = n))
    this.nodes.radar.append(map.canvas)
    g.bus.on('toast', (s) => {
      this.message = s
      this.msgTime = 3.4
    })
    g.bus.on('hit', (head) => {
      this.hitTime = 0.21
      this.nodes.hit.style.color = head ? '#ff647c' : '#fff'
    })
  }
  update(dt: number) {
    this.clock -= dt
    this.first -= dt
    this.msgTime -= dt
    this.regionTime -= dt
    this.hitTime -= dt
    const n = this.nodes
    n.msg.textContent = this.msgTime > 0 ? this.message : ''
    n.msg.hidden = this.msgTime <= 0
    n.hit.hidden = this.hitTime <= 0
    if (this.clock > 0) return
    this.clock = 0.085
    const g = this.g,
      s = g.state,
      p = g.player.focus,
      v = g.player.ride,
      w = this.eco.wanted
    const zone = district(p.x, p.z)
    if (zone !== this.area) {
      this.area = zone
      this.regionTime = 2.3
      n.zone.textContent = DISTRICTS[zone].name
      n.region.textContent = DISTRICTS[zone].name
    }
    n.region.hidden = this.regionTime <= 0
    n.tip.hidden = this.first <= 0
    n.cash.textContent = '¥ ' + Math.floor(s.cash).toLocaleString('en-US')
    n.weapon.textContent =
      inputWeapons[s.gun].name + (s.gun ? '　' + s.mags[s.gun] + ' / ' + s.ammo[s.gun] : '')
    n.stars.textContent = '★'.repeat(w.stars) + '☆'.repeat(5 - w.stars)
    n.stars.classList.toggle('pursuit', w.stars > 0)
    n.stars.classList.toggle('blink', w.escape > 0)
    n.escape.textContent = w.stars && w.escape > 0 ? '脱离视线　' + Math.ceil(15 - w.escape) + ' s' : ''
    n.arrest.hidden = w.arrest <= 0
    n.arrest.textContent = '正在被捕　' + Math.round((w.arrest / 3) * 100) + '%'
    n.hp.style.setProperty('--value', s.hp + '%')
    n.armor.style.setProperty('--value', s.armor + '%')
    n.stamina.style.setProperty('--value', s.stamina + '%')
    n.aim.hidden = !!v
    n.drive.hidden = !v
    if (v) {
      n.car.textContent = v.spec.name + '　/　' + Math.ceil((v.hp / v.spec.hp) * 100) + '%'
      n.speed.textContent = String(Math.floor(v.speed)).padStart(3, '0')
      n.gear.textContent = v.long < -0.5 ? 'R' : 'D' + v.gear
      n.nitro.style.width = v.nitro + '%'
      n.station.textContent = CHANNELS[this.radio.channel]
    }
    const j = this.missions.active
    n.assignment.hidden = !j && this.missions.failed < 0
    n.assignment.textContent = j
      ? JOBS[j.id].name + '　/　' + this.missions.text
      : this.missions.failed >= 0
        ? '任务失败　↵ 重试'
        : ''
    const near = this.missions.closest(p)
    let hint = this.acts.hint
    if (!j && near >= 0) hint = 'E　接取 · ' + JOBS[near].name
    else if (j && j.stage < 0 && near === j.id) hint = 'E　开始任务'
    else if (!hint && !v && g.fleet.nearest(p, 6.6)) hint = 'F　进入载具'
    n.hint.textContent = hint
    n.hint.hidden = !hint
    this.map.update()
  }
}
