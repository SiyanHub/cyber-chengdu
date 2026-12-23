import { EventBus } from '../core/EventBus'
import { clamp } from '../config/Constants'
import type { Vehicle } from '../entities/Vehicle'
export class AudioEngine {
  ctx: AudioContext | null = null
  master: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private volume = 0.55
  private motor: OscillatorNode[] = []
  private motorGain: GainNode | null = null
  private motorFilter: BiquadFilterNode | null = null
  private tire: GainNode | null = null
  private rain: GainNode | null = null
  private siren: OscillatorNode | null = null
  private sirenGain: GainNode | null = null
  private paused = false
  constructor(
    private bus: EventBus,
    volume: number
  ) {
    this.volume = volume
    bus.on('sound', (s) => this.effect(s.kind, s.amount ?? 1))
  }
  unlock() {
    if (!this.ctx) {
      try {
        this.init()
      } catch {
        return
      }
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {})
  }
  private init() {
    const c = (this.ctx = new AudioContext()),
      master = (this.master = c.createGain()),
      lim = c.createDynamicsCompressor()
    master.gain.value = this.volume * 0.58
    master.connect(lim)
    lim.connect(c.destination)
    this.noiseBuffer = c.createBuffer(1, Math.floor(c.sampleRate * 2), c.sampleRate)
    const data = this.noiseBuffer.getChannelData(0)
    let seed = 76545
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      data[i] = seed / 2147483648 - 1
    }
    this.motorGain = c.createGain()
    this.motorGain.gain.value = 0
    this.motorFilter = c.createBiquadFilter()
    this.motorFilter.type = 'lowpass'
    this.motorFilter.frequency.value = 230
    this.motorFilter.connect(this.motorGain).connect(master)
    for (const kind of ['sawtooth', 'triangle'] as const) {
      const osc = c.createOscillator()
      osc.type = kind
      osc.frequency.value = 32
      osc.connect(this.motorFilter)
      osc.start()
      this.motor.push(osc)
    }
    this.tire = this.loopNoise('bandpass', 1200)
    this.rain = this.loopNoise('lowpass', 3100)
    this.siren = c.createOscillator()
    this.siren.type = 'triangle'
    this.sirenGain = c.createGain()
    this.sirenGain.gain.value = 0
    this.siren.connect(this.sirenGain).connect(master)
    this.siren.start()
  }
  private loopNoise(type: BiquadFilterType, hz: number) {
    const c = this.ctx!,
      src = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain()
    src.buffer = this.noiseBuffer
    src.loop = true
    f.type = type
    f.frequency.value = hz
    g.gain.value = 0
    src.connect(f).connect(g).connect(this.master!)
    src.start()
    return g
  }
  setVolume(n: number) {
    this.volume = clamp(n, 0, 1)
    if (this.ctx) this.master!.gain.setTargetAtTime(this.volume * 0.58, this.ctx.currentTime, 0.035)
  }
  muteWorld(v: boolean) {
    this.paused = v
  }
  get now() {
    return this.ctx?.currentTime ?? 0
  }
  tone(
    hz: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    when = this.now,
    endHz = hz
  ) {
    const c = this.ctx
    if (!c || c.state !== 'running') return
    const at = Math.max(c.currentTime, when),
      osc = c.createOscillator(),
      g = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(hz, at)
    osc.frequency.exponentialRampToValueAtTime(Math.max(12, endHz), at + duration)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), at + Math.min(0.008, duration * 0.22))
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    osc.connect(g).connect(this.master!)
    osc.start(at)
    osc.stop(at + duration + 0.012)
    osc.onended = () => {
      osc.disconnect()
      g.disconnect()
    }
  }
  noise(duration: number, hz: number, volume: number, when = this.now, type: BiquadFilterType = 'bandpass') {
    const c = this.ctx
    if (!c || c.state !== 'running') return
    const at = Math.max(when, c.currentTime),
      src = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain()
    src.buffer = this.noiseBuffer
    f.type = type
    f.frequency.value = hz
    f.Q.value = 0.75
    g.gain.setValueAtTime(Math.max(0.0001, volume), at)
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    src.connect(f).connect(g).connect(this.master!)
    src.start(at, (at * 0.13) % 1)
    src.stop(at + duration)
    src.onended = () => {
      src.disconnect()
      f.disconnect()
      g.disconnect()
    }
  }
  effect(k: string, strength = 1) {
    if (!this.ctx) return
    const t = this.now,
      g = strength
    if (k.startsWith('weapon') || k === 'enemy') {
      const n = k === 'enemy' ? 1 : Number(k.slice(-1))
      if (!n) {
        this.noise(0.11, 480, 0.25 * g)
        this.tone(130, 0.09, 'sine', 0.21 * g, t, 42)
        return
      }
      this.noise(
        n === 3 ? 0.28 : n === 2 ? 0.075 : 0.13,
        n === 3 ? 840 : n === 2 ? 2700 : 1850,
        (n === 3 ? 0.8 : 0.55) * g
      )
      this.tone(
        n === 3 ? 150 : n === 2 ? 340 : 570,
        n === 3 ? 0.26 : 0.16,
        'sawtooth',
        0.27 * g,
        t,
        n === 3 ? 33 : 66
      )
      return
    }
    if (k === 'blast' || k === 'crash') {
      this.noise(k === 'blast' ? 0.8 : 0.33, k === 'blast' ? 630 : 1650, 0.75 * g)
      this.tone(k === 'blast' ? 112 : 185, k === 'blast' ? 0.85 : 0.28, 'triangle', 0.7 * g, t, 24)
      return
    }
    if (k === 'horn') {
      this.tone(345, 0.29, 'sawtooth', 0.13 * g)
      this.tone(430, 0.28, 'triangle', 0.15 * g)
      return
    }
    if (k === 'paint') {
      this.noise(1.15, 3900, 0.36)
      return
    }
    if (k === 'reload') {
      this.noise(0.12, 2200, 0.38)
      this.noise(0.09, 1500, 0.3, t + 0.28)
      return
    }
    if (k === 'laser') {
      this.tone(960, 0.24, 'sawtooth', 0.095 * g, t, 140)
      return
    }
    if (k === 'hit') {
      this.tone(1300, 0.055, 'square', 0.09)
      this.tone(1890, 0.07, 'sine', 0.11, t + 0.035)
      return
    }
    if (k === 'success' || k === 'cash' || k === 'accept') {
      const notes = k === 'cash' ? [659, 988] : k === 'accept' ? [392, 587, 784] : [523, 659, 784, 1046]
      notes.forEach((f, i) => this.tone(f, 0.17, 'triangle', 0.15 * g, t + i * 0.074))
      return
    }
    if (k === 'stunt') {
      this.tone(180, 0.65, 'triangle', 0.3 * g, t, 945)
      return
    }
    this.tone(
      k === 'chip' ? 1360 : k === 'checkpoint' ? 880 : 680,
      0.085,
      'sine',
      0.13 * g,
      t,
      k === 'chip' ? 1730 : 960
    )
  }
  update(car: Vehicle | null, wet: boolean, police: boolean) {
    const c = this.ctx
    if (!c || c.state !== 'running') return
    const t = c.currentTime,
      active = !this.paused
    const speed = car?.speed ?? 0,
      gear = car?.gear ?? 1,
      rpm = car ? 31 + (speed / Math.max(1, car.spec.top / 6) - (gear - 1)) * 51 + speed * 0.16 : 32
    this.motor[0].frequency.setTargetAtTime(rpm, t, 0.075)
    this.motor[1].frequency.setTargetAtTime(rpm * 1.52, t, 0.075)
    this.motorGain!.gain.setTargetAtTime(car && active ? 0.095 : 0, t, 0.09)
    this.motorFilter!.frequency.setTargetAtTime(170 + speed * 5, t, 0.1)
    this.tire!.gain.setTargetAtTime(car && active ? Math.min(0.13, car.slip * 0.017) : 0, t, 0.11)
    this.rain!.gain.setTargetAtTime(wet && active ? 0.038 : 0, t, 0.19)
    this.sirenGain!.gain.setTargetAtTime(active && (car?.siren || police) ? 0.085 : 0, t, 0.13)
    this.siren!.frequency.setTargetAtTime(640 + Math.sin(t * 4.1) * 238, t, 0.045)
  }
}
