import * as T from 'three'
import { Engine } from './Engine'
import { Session } from './Session'
import { GameState } from './GameState'
import { Ecology } from './Ecology'
import { SaveSystem, type Prefs } from './SaveSystem'
import { InputManager } from './InputManager'
import { MissionSystem, JOBS } from '../systems/MissionSystem'
import { ActivitySystem } from '../systems/ActivitySystem'
import { Navigation } from '../systems/Navigation'
import { AudioEngine } from '../audio/AudioEngine'
import { RadioSystem } from '../audio/RadioSystem'
import { HUD } from '../ui/HUD'
import { Minimap } from '../ui/Minimap'
import { WorldMapModal } from '../ui/WorldMapModal'
import { PhoneMenu } from '../ui/PhoneMenu'
import { ShopModal } from '../ui/ShopModal'
import { DebugOverlay } from '../ui/DebugOverlay'
import { Menus } from '../ui/Menus'
import { TIME_NAMES, WEATHER_NAMES } from '../config/Constants'
import { district } from '../config/ChengduLore'
type Mode =
  | 'title'
  | 'confirm'
  | 'intro'
  | 'play'
  | 'pause'
  | 'settings'
  | 'keys'
  | 'phone'
  | 'map'
  | 'debug'
  | 'shop'
  | 'hospital'
  | 'arrest'
const views = [
  [56, 45, -82, -1, 3, 0],
  [182, 48, 49, 235, 47, -42],
  [305, 83, 157, 407, 79, 356],
  [97, 31, 157, 31, 3, 228],
  [-256, 26, -1, -311, 4, 50],
  [273, 37, -255, 351, 17, -350],
]
const eye = new T.Vector3(),
  look = new T.Vector3()
export class Game {
  saves = new SaveSystem()
  prefs: Prefs
  engine: Engine
  g: Session
  eco: Ecology
  jobs: MissionSystem
  acts: ActivitySystem
  nav: Navigation
  audio: AudioEngine
  radio: RadioSystem
  hud: HUD
  minimap: Minimap
  map: WorldMapModal
  phone: PhoneMenu
  shop: ShopModal
  debug: DebugOverlay
  menus: Menus
  mode: Mode = 'title'
  private layer = document.createElement('div')
  private parent: Mode = 'title'
  private live = false
  private seq = 0
  private sinceSave = 0
  private feed = 0
  private selected = 2
  private hasPlayed = false
  private titleTime = 0
  constructor(
    private root: HTMLElement,
    canvas: HTMLCanvasElement,
    forceFresh = false
  ) {
    this.prefs = this.saves.prefs()
    this.engine = new Engine(canvas, this.prefs.quality)
    const input = new InputManager(canvas)
    input.sensitivity = this.prefs.sensitivity
    this.g = new Session(this.engine, input, forceFresh ? new GameState() : this.saves.load())
    this.eco = new Ecology(this.g)
    this.jobs = new MissionSystem(this.g, this.eco)
    this.acts = new ActivitySystem(this.g, this.eco)
    this.nav = new Navigation(this.g)
    this.audio = new AudioEngine(this.g.bus, this.prefs.volume)
    input.unlock = () => this.audio.unlock()
    this.radio = new RadioSystem(this.audio, this.g.bus)
    this.radio.channel = this.g.state.radio
    this.minimap = new Minimap(this.g, this.eco, this.jobs, this.nav)
    this.hud = new HUD(this.g, this.eco, this.jobs, this.acts, this.minimap, this.radio)
    const resume = () => this.change('play')
    this.map = new WorldMapModal(this.minimap, this.nav, resume)
    this.shop = new ShopModal(this.g, this.acts, resume)
    this.phone = new PhoneMenu(this.g, this.acts, this.jobs, () => this.save(true), resume)
    this.debug = new DebugOverlay(this.g, this.eco, this.acts, resume)
    this.menus = new Menus({
      action: (a) => {
        this.audio.unlock()
        this.g.bus.emit('sound', { kind: 'ui' })
        if (a === 'new') {
          if (this.saves.exists && this.mode !== 'confirm') {
            this.change('confirm')
            return
          }
          if (this.mode === 'confirm') {
            sessionStorage.setItem('tianfu.fresh', '1')
            location.reload()
            return
          }
          this.start(false)
        } else if (a === 'continue') this.start(true)
        else if (a === 'resume' || a === 'skip') this.change('play')
        else if (a === 'back') this.back()
        else if (a === 'save') this.save(true)
        else if (a === 'title') {
          this.save(false)
          this.change('title')
        } else {
          this.parent = this.mode
          this.change(a)
        }
      },
      setPrefs: (p) => this.settings(p),
      preview: (i) => {
        this.selected = i
      },
    })
    input.lockLost = () => {
      if (this.mode === 'play') this.change('pause')
    }
    this.g.bus.on('menu', (s) => {
      if (s === 'shop' && this.mode === 'play') this.change('shop')
    })
    this.g.bus.on('reset', (why) => {
      if (this.mode === 'play') this.settle(why)
    })
    this.layer.className = 'layer'
    root.append(this.hud.el, this.layer)
    this.change('title')
    if (forceFresh) this.start(false)
    window.addEventListener('pagehide', () => {
      if (this.hasPlayed && this.mode !== 'hospital' && this.mode !== 'arrest') this.save(false)
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'play') {
        this.save(false)
        this.change('pause')
      }
    })
    this.eco.render()
    this.g.player.animate()
    this.engine.start(
      (dt) => this.fixed(dt),
      (dt, real) => this.frame(dt, real)
    )
  }
  private settings(p: Prefs) {
    if (p.quality !== this.prefs.quality) this.engine.setQuality(p.quality)
    this.audio.setVolume(p.volume)
    this.g.input.sensitivity = p.sensitivity
    this.prefs = p
    this.saves.setPrefs(p)
  }
  private start(continuing: boolean) {
    this.audio.unlock()
    this.hasPlayed = true
    if (continuing) {
      this.g.camera.reset(this.g.state.yaw)
      this.change('play')
    } else {
      this.seq = 0
      this.change('intro')
    }
  }
  private back() {
    if (this.mode === 'settings' || this.mode === 'keys')
      this.change(this.parent === 'pause' ? 'pause' : 'title')
    else if (this.mode === 'confirm') this.change('title')
    else if (this.mode === 'pause') this.change('play')
    else if (this.mode !== 'title') this.change('play')
  }
  change(m: Mode) {
    this.mode = m
    this.live = m === 'play'
    this.g.input.enable(this.live)
    this.audio.muteWorld(!this.live)
    this.hud.el.hidden = !this.live
    this.layer.replaceChildren()
    this.layer.hidden = this.live
    this.layer.className =
      m === 'intro' || m === 'title' || m === 'hospital' || m === 'arrest' ? 'overlay' : 'layer'
    if (m === 'play') {
      this.g.camera.update(0.05, this.g.player)
      return
    }
    let panel: HTMLElement = this.menus.el
    if (m === 'title') this.menus.title(this.saves.exists)
    else if (m === 'confirm') this.menus.confirmNew()
    else if (m === 'intro') this.menus.intro()
    else if (m === 'pause') this.menus.pause()
    else if (m === 'settings') this.menus.settings(this.prefs)
    else if (m === 'keys') this.menus.keys()
    else if (m === 'hospital' || m === 'arrest') this.menus.result(m === 'arrest')
    else if (m === 'phone') {
      this.phone.open()
      panel = this.phone.el
    } else if (m === 'debug') {
      this.debug.open()
      panel = this.debug.el
    } else if (m === 'shop') {
      this.shop.open()
      panel = this.shop.el
    } else if (m === 'map') panel = this.map.element
    this.layer.append(panel)
    if (m === 'map') this.map.open()
  }
  save(feedback: boolean) {
    this.g.sync()
    this.jobs.sync()
    this.g.state.radio = this.radio.channel
    const ok = this.saves.save(this.g.state)
    if (feedback) {
      const message = ok ? '进度已保存' : '当前浏览器未能写入存档'
      this.g.bus.emit('toast', message)
      const out = this.layer.querySelector('output')
      if (out) out.textContent = message
      this.g.bus.emit('sound', { kind: 'ui' })
    }
    return ok
  }
  private settle(mode: 'hospital' | 'arrest') {
    if (this.jobs.active) this.jobs.fail(mode === 'hospital' ? '重伤送医' : '已被带走')
    if (mode === 'hospital') {
      this.g.state.stats.deaths++
      this.g.state.cash -= Math.min(100, this.g.state.cash)
    } else this.g.state.stats.arrests++
    this.eco.wanted.clear()
    this.seq = 0
    this.engine.timeScale = 0.35
    this.acts.slow = 0
    this.g.camera.stunt = 0
    this.engine.renderer.domElement.style.filter = 'grayscale(.92)'
    this.change(mode)
  }
  private respawn() {
    const p = this.g.player,
      g = this.g
    if (p.ride) p.exit(g.city.physics)
    p.teleport(this.mode === 'hospital' ? -100 : 200, 0, this.mode === 'hospital' ? -22 : -88)
    g.state.hp = 100
    g.state.armor = 25
    g.state.stamina = 100
    p.yaw = 0
    p.swimming = false
    g.camera.reset(0)
    this.engine.timeScale = 1
    this.engine.renderer.domElement.style.filter = ''
    this.change('play')
    this.save(false)
  }
  fixed(dt: number) {
    const g = this.g,
      input = g.input,
      m = this.mode
    if (m === 'intro') {
      if (input.take('Space')) this.change('play')
      input.endStep()
      return
    }
    if (m !== 'play') {
      if (
        (m === 'map' && input.take('KeyM')) ||
        (m === 'phone' && (input.take('KeyP') || input.take('Tab'))) ||
        (m === 'debug' && input.take('F9'))
      )
        this.change('play')
      else if (input.take('Escape') && !['title', 'hospital', 'arrest'].includes(m)) this.back()
      else if (m === 'hospital' || m === 'arrest') {
        g.fx.update(dt)
        this.eco.traffic.update(dt)
      }
      input.endStep()
      return
    }
    const modal = input.take('Escape')
      ? 'pause'
      : input.take('KeyM')
        ? 'map'
        : input.take('KeyP') || input.take('Tab')
          ? 'phone'
          : input.take('F9')
            ? 'debug'
            : null
    if (modal) {
      this.change(modal)
      return
    }
    const w = g.city.weather
    if (input.take('KeyT')) {
      w.nextTime()
      g.bus.emit('toast', TIME_NAMES[w.time])
    }
    if (input.take('KeyY')) {
      w.set(w.time, (w.weather + 1) % 3)
      g.bus.emit('toast', WEATHER_NAMES[w.weather])
    }
    if (g.player.ride && input.take('KeyR')) this.radio.change()
    if (input.take('Enter')) this.jobs.retry()
    if (input.take('KeyE') && !this.jobs.interact()) this.acts.interact()
    if (this.mode !== 'play') {
      input.endStep()
      return
    }
    this.eco.targets()
    g.fixed(dt)
    this.eco.fixed(dt)
    if (this.mode !== 'play') {
      input.endStep()
      return
    }
    this.jobs.fixed(dt)
    this.acts.fixed(dt)
    this.nav.update(dt, this.jobs.target)
    if (g.state.hp <= 0) {
      this.settle('hospital')
      input.endStep()
      return
    }
    this.sinceSave += dt
    if (this.sinceSave >= 12) {
      this.sinceSave = 0
      this.save(false)
    }
    input.endStep()
  }
  private frame(dt: number, real: number) {
    const g = this.g,
      m = this.mode
    this.feed += real
    if (m === 'title' || m === 'confirm' || ((m === 'settings' || m === 'keys') && this.parent === 'title')) {
      const v = views[this.selected]
      this.titleTime += dt
      eye.set(
        v[0] + Math.sin(this.titleTime * 0.075) * 4,
        v[1] + Math.cos(this.titleTime * 0.065) * 1.7,
        v[2]
      )
      look.set(v[3], v[4], v[5])
      this.engine.camera.position.copy(eye)
      this.engine.camera.lookAt(look)
      this.engine.camera.fov = 62
      this.engine.camera.updateProjectionMatrix()
    } else if (m === 'intro') {
      this.seq += real
      g.camera.intro(Math.min(1, this.seq / 3), g.player)
      if (this.seq >= 3) this.change('play')
    } else if (m === 'hospital' || m === 'arrest') {
      this.seq += real
      if (this.seq >= 3) this.respawn()
    } else if (m === 'play') {
      g.camera.update(dt, g.player)
      this.acts.realFrame(real)
      this.hud.update(dt)
    } else if (m === 'map' && this.feed > 0.12) {
      this.nav.update(0.2, this.jobs.target)
      this.map.draw(true)
    } else if (m === 'debug' && this.feed > 0.2) this.debug.metrics()
    if (this.feed > 0.22) this.feed = 0
    this.eco.render()
    g.render(dt, this.live)
    this.jobs.render(g.city.t)
    this.audio.update(
      g.player.ride,
      g.city.weather.weather === 0,
      this.eco.wanted.units.some((u) => u.car.alive && u.car.p.distanceToSquared(g.player.focus) < 2500)
    )
    this.radio.update(this.live && !!g.player.ride)
  }
  snapshot() {
    const { g, engine: e } = this,
      p = g.player.focus
    return {
      mode: this.mode,
      frames: e.frames,
      calls: e.calls,
      fps: e.fps,
      x: p.x,
      y: p.y,
      z: p.z,
      zone: district(p.x, p.z),
      ride: g.player.ride?.kind ?? -1,
      time: g.city.weather.time,
      weather: g.city.weather.weather,
      hp: g.state.hp,
      cash: g.state.cash,
      stars: this.eco.wanted.stars,
      escape: this.eco.wanted.escape,
      arrest: this.eco.wanted.arrest,
      mission: this.jobs.active?.id ?? -1,
      step: this.jobs.active?.step ?? -1,
      missionName: this.jobs.active ? JOBS[this.jobs.active.id].name : '',
      channel: this.radio.channel,
      driverCount: this.eco.traffic.routes.length,
      people: this.eco.peds.actors.length,
    }
  }
}
