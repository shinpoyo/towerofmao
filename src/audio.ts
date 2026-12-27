import type { Options } from './save.ts'
import type { GameEvent } from './game.ts'

declare const MUSIC: string

// Short synth envelopes give instant feedback without an audio request on each tap.
export class Sound {
  private context?: AudioContext
  private music?: HTMLAudioElement
  private options: Options
  private lastHit = 0
  private lastSpawn = 0
  private lastDeny = 0
  private unlocked = false

  constructor(options: Options) {
    this.options = options
  }

  unlock() {
    this.unlocked = true
    if (!this.context && this.options.sound && typeof AudioContext !== 'undefined') {
      this.context = new AudioContext()
    }
    if (this.context?.state === 'suspended') void this.context.resume().catch(() => {})
    this.sync()
  }

  sync() {
    if (this.options.music && this.unlocked && !document.hidden) {
      if (!this.music) {
        this.music = new Audio(MUSIC)
        this.music.volume = 0.34
        this.music.loop = true
      }
      if (this.music.paused) void this.music.play().catch(() => {})
    } else this.music?.pause()
  }

  private effect(from: number, to: number, length: number, gain: number, type: OscillatorType = 'sine') {
    const ctx = this.context
    if (!this.options.sound || !ctx || document.hidden || ctx.state !== 'running') return
    const osc = ctx.createOscillator()
    const volume = ctx.createGain()
    const now = ctx.currentTime
    osc.type = type
    osc.frequency.setValueAtTime(from, now)
    osc.frequency.exponentialRampToValueAtTime(to, now + length)
    volume.gain.setValueAtTime(0.0001, now)
    volume.gain.exponentialRampToValueAtTime(gain, now + 0.007)
    volume.gain.exponentialRampToValueAtTime(0.0001, now + length)
    osc.connect(volume)
    volume.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + length + 0.003)
  }

  click() { this.effect(610, 330, 0.085, 0.04, 'triangle') }

  deny() {
    const t = performance.now()
    if (t - this.lastDeny < 180) return
    this.effect(165, 110, 0.095, 0.045, 'square')
    this.lastDeny = t
  }

  play(e: GameEvent) {
    const t = performance.now()
    switch (e.type) {
      case 'spawn':
        if (e.kind === 0 && t - this.lastSpawn > 90) {
          this.effect(180, 560, 0.19, 0.056, 'triangle')
          this.lastSpawn = t
        }
        break
      case 'blocked':
        this.deny()
        break
      case 'hit':
        if (t - this.lastHit > 145) {
          this.effect(e.critical ? 345 : 184, 44, 0.105, e.critical ? 0.045 : 0.026, 'triangle')
          this.lastHit = t
        }
        break
      case 'defeat': this.effect(1350, 1930, 0.12, 0.023); break
      case 'upgrade': this.effect(490, 935, 0.14, 0.048, 'triangle'); break
      case 'recruit': case 'blessing': this.effect(250, 1220, 0.36, 0.065, 'triangle'); break
      case 'floor':
        if (e.relic >= 0) this.effect(670, 1950, 0.57, 0.041)
        break
      case 'spell': case 'rebirth': this.effect(98, 1150, 0.65, 0.07, 'triangle'); break
    }
  }
}
