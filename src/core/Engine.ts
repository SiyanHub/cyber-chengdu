import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { STEP, MAX_DT, type Quality } from '../config/Constants'
export class Engine {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(63, 1, 0.12, 1460)
  renderer: T.WebGLRenderer
  composer: EffectComposer
  bloom: UnrealBloomPass
  fps = 60
  calls = 0
  frames = 0
  quality: Quality = 'high'
  timeScale = 1
  private prev = 0
  private bank = 0
  private samples = 0
  private elapsed = 0
  constructor(canvas: HTMLCanvasElement, q: Quality) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = T.SRGBColorSpace
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.03
    this.renderer.info.autoReset = false
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new T.Vector2(800, 450), 0.72, 0.4, 0.78)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.setQuality(q)
    window.addEventListener('resize', () => this.resize())
    document.addEventListener('visibilitychange', () => {
      this.prev = 0
      this.bank = 0
    })
  }
  setQuality(q: Quality) {
    this.quality = q
    this.bloom.enabled = q !== 'low'
    this.resize()
  }
  private resize() {
    const w = innerWidth,
      h = innerHeight
    const ratio =
      Math.min(devicePixelRatio, 1.55) *
      (this.quality === 'high' ? 1 : this.quality === 'medium' ? 0.78 : 0.65)
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }
  start(fixed: (dt: number) => void, frame: (dt: number, real: number) => void) {
    this.renderer.setAnimationLoop((now: number) => {
      const raw = this.prev ? Math.max(0, (now - this.prev) / 1000) : STEP
      this.prev = now
      const dt = Math.min(raw, MAX_DT)
      this.bank += dt * this.timeScale
      while (this.bank + 1e-9 >= STEP) {
        fixed(STEP)
        this.bank -= STEP
      }
      frame(dt, raw)
      this.renderer.info.reset()
      if (this.quality === 'low') this.renderer.render(this.scene, this.camera)
      else this.composer.render(dt)
      this.calls = this.renderer.info.render.calls
      this.frames++
      this.samples++
      this.elapsed += raw
      if (this.elapsed >= 0.65) {
        this.fps = Math.round(this.samples / this.elapsed)
        this.samples = 0
        this.elapsed = 0
      }
    })
  }
  stop() {
    this.renderer.setAnimationLoop(null)
  }
}
