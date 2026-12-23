import { AudioEngine } from './AudioEngine'
import { EventBus } from '../core/EventBus'
export const CHANNELS = [
  'FM 99.1　赛博川剧电子',
  'FM 102.6　九眼桥 Synthwave',
  'FM 107.4　天府重低音 Trap',
  '电台关闭',
]
const scales = [
  [0, 2, 4, 7, 9, 12, 9, 7, 4, 2, 7, 9, 4, 7, 2, 0],
  [0, 7, 12, 14, 3, 7, 10, 15, 5, 9, 12, 17, 7, 10, 14, 19],
  [0, 0, 7, 3, 0, 10, 5, 0, 3, 7, 0, 0, 5, 3, 10, 7],
]
export class RadioSystem {
  channel = 0
  private next = 0
  private step = 0
  private playing = false
  constructor(
    private audio: AudioEngine,
    private bus: EventBus
  ) {}
  change() {
    this.channel = (this.channel + 1) % 4
    this.step = 0
    this.next = this.audio.now
    this.bus.emit('toast', CHANNELS[this.channel])
  }
  update(inCar: boolean) {
    const a = this.audio,
      t = a.now
    if (!inCar || !a.ctx || a.ctx.state !== 'running' || this.channel === 3) {
      this.playing = false
      return
    }
    if (!this.playing || this.next < t - 0.2) {
      this.next = t + 0.035
      this.playing = true
    }
    const ch = this.channel,
      bpm = [122, 110, 142][ch],
      len = 60 / bpm / 4
    while (this.next < t + 0.16) {
      const s = this.step % 16,
        when = this.next,
        bar = Math.floor(this.step / 16),
        scale = scales[ch],
        f =
          (ch === 0 ? 293.66 : ch === 1 ? 130.81 : 98) *
          2 ** ((scale[(s + bar) % 16] + (bar % 4 === 3 ? 2 : 0)) / 12)
      if (ch === 0) {
        if (s % 2 === 0 || s === 7) a.tone(f * 2, len * 1.7, 'triangle', 0.15, when, f * 2.012)
        if (s % 4 === 0) {
          a.noise(0.18, s % 8 ? 3100 : 1400, 0.2, when)
          a.tone(s % 8 ? 420 : 220, 0.18, 'sine', 0.13, when, 120)
        }
      }
      if (ch === 1) {
        a.tone(f * 2, len * 0.9, 'triangle', 0.1, when)
        if (s % 2 === 0) a.tone(65.4 * 2 ** (((bar % 4) * 2) / 12), len * 1.65, 'sawtooth', 0.14, when)
        if (s % 4 === 0) a.tone(145, 0.16, 'sine', 0.32, when, 39)
        if (s % 8 === 4) a.noise(0.16, 2000, 0.26, when)
      }
      if (ch === 2) {
        if ([0, 3, 8, 11, 14].includes(s)) a.tone(f * 0.54, 0.3, 'sine', 0.43, when, 36)
        a.noise(0.036, 7200, s % 2 ? 0.11 : 0.2, when, 'highpass')
        if (s === 13 || s === 15) a.noise(0.025, 8100, 0.12, when + len * 0.5, 'highpass')
        if (s % 8 === 4) a.noise(0.145, 2150, 0.31, when)
        if (s === 2 || s === 10) a.tone(f * 4, 0.19, 'triangle', 0.09, when)
      }
      this.step++
      this.next += len
    }
  }
}
