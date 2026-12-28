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

  private effect(from: number, to: number, length: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
    const ctx = this.context
    if (!this.options.sound || !ctx || document.hidden || ctx.state !== 'running') return
    const osc = ctx.createOscillator()
    const volume = ctx.createGain()
    const start = ctx.currentTime + delay
    osc.type = type
    osc.frequency.setValueAtTime(from, start)
    osc.frequency.exponentialRampToValueAtTime(to, start + length)
    volume.gain.setValueAtTime(0.0001, start)
    volume.gain.exponentialRampToValueAtTime(gain, start + 0.007)
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length)
    osc.connect(volume)
    volume.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + length + 0.003)
  }

  click() { this.effect(610, 330, 0.085, 0.04, 'triangle') }

  deny() {
    const t = performance.now()
    if (t - this.lastDeny < 180) return
    this.effect(165, 110, 0.095, 0.045, 'square')
    this.lastDeny = t
  }

  chestGet() {
    this.effect(587, 659, 0.11, 0.045, 'triangle', 0)
    this.effect(784, 880, 0.12, 0.048, 'triangle', 0.075)
    this.effect(1046, 1175, 0.24, 0.052, 'sine', 0.15)
  }

  chestShake() {
    this.effect(240, 310, 0.07, 0.04, 'triangle', 0)
    this.effect(310, 390, 0.07, 0.045, 'triangle', 0.08)
    this.effect(390, 490, 0.08, 0.05, 'triangle', 0.16)
  }

  breakthrough() {
    this.effect(440, 554, 0.12, 0.05, 'triangle', 0)
    this.effect(554, 659, 0.14, 0.052, 'triangle', 0.07)
    this.effect(880, 1108, 0.28, 0.058, 'sine', 0.14)
  }

  variant() {
    this.effect(660, 880, 0.09, 0.048, 'triangle', 0)
    this.effect(990, 1320, 0.16, 0.052, 'sine', 0.055)
  }

  chestOpen(first: boolean) {
    this.effect(523, 523, 0.26, 0.05, 'triangle', 0)
    this.effect(659, 659, 0.28, 0.048, 'triangle', 0.04)
    this.effect(784, 784, 0.34, 0.052, 'triangle', 0.08)
    this.effect(1046, 1080, 0.45, 0.06, 'sine', 0.13)
    if (first) {
      this.effect(1318, 1396, 0.48, 0.045, 'sine', 0.2)
      this.effect(1568, 1660, 0.52, 0.04, 'sine', 0.26)
    }
  }

  play(e: GameEvent) {
    const t = performance.now()
    switch (e.type) {
      case 'spawn':
        if (e.kind === 0 && e.variant > 0) {
          this.variant()
          this.lastSpawn = t
        } else if (e.kind === 0 && t - this.lastSpawn > 90) {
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
      case 'recruit': case 'blessing': case 'familiar': this.effect(250, 1220, 0.36, 0.065, 'triangle'); break
      case 'floor':
        if (e.chest) this.chestGet()
        break
      case 'spell': case 'rebirth': this.effect(98, 1150, 0.65, 0.07, 'triangle'); break
    }
  }
}
