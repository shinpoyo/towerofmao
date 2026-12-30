import type { Options } from './save.ts'
import type { GameEvent } from './game.ts'

declare const MUSIC: string

// Short synth envelopes give instant feedback without an audio request on each tap. The music runs through the same context:
// with an <audio> element a phone takes the game for a music player, shows it as one and silences the music of other apps.
export class Sound {
  private context?: AudioContext
  private tune?: Promise<AudioBuffer>
  private music?: AudioBufferSourceNode
  // Where in the tune the music last started, and when that was.
  private place = 0
  private since = 0
  private options: Options
  private lastHit = 0
  private lastSpawn = 0
  private lastDeny = 0
  private lastClick = 0
  private lastEvolution = -Infinity
  private unlocked = false

  constructor(options: Options) {
    this.options = options
  }

  unlock() {
    this.unlocked = true
    this.sync()
  }

  sync() {
    const { sound, music } = this.options
    const audible = this.unlocked && !document.hidden && (sound || music)
    if (audible && typeof AudioContext !== 'undefined') this.context ??= new AudioContext()
    const ctx = this.context
    if (!ctx) return
    // At rest the context holds the music where it is and costs the device nothing.
    void (audible ? ctx.resume() : ctx.suspend()).catch(() => {})
    if (!music) this.stopMusic(ctx)
    else if (audible) void this.startMusic(ctx).catch(() => {})
  }

  private async startMusic(ctx: AudioContext) {
    if (this.music) return
    this.tune ??= fetch(MUSIC).then(r => r.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes))
    const buffer = await this.tune
    // Another tap may have started it in the meantime, or the player has changed their mind.
    if (this.music || !this.options.music) return
    const volume = ctx.createGain()
    volume.gain.value = 0.34
    volume.connect(ctx.destination)
    this.music = ctx.createBufferSource()
    this.music.buffer = buffer
    this.music.loop = true
    this.music.connect(volume)
    this.music.start(0, this.place)
    this.since = ctx.currentTime
  }

  private stopMusic(ctx: AudioContext) {
    if (!this.music) return
    this.place = (this.place + ctx.currentTime - this.since) % this.music.buffer!.duration
    this.music.stop()
    this.music = undefined
  }

  private effect(from: number, to: number, length: number, gain: number, type: OscillatorType = 'sine', delay = 0, swell = 0) {
    const ctx = this.context
    if (!this.options.sound || !ctx || document.hidden || ctx.state !== 'running') return
    const osc = ctx.createOscillator()
    const volume = ctx.createGain()
    const start = ctx.currentTime + delay
    osc.type = type
    osc.frequency.setValueAtTime(from, start)
    osc.frequency.exponentialRampToValueAtTime(to, start + length)
    volume.gain.setValueAtTime(0.0001, start)
    if (swell) volume.gain.linearRampToValueAtTime(gain, start + swell)
    else volume.gain.exponentialRampToValueAtTime(gain, start + 0.007)
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length)
    osc.connect(volume)
    volume.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + length + 0.003)
  }

  // A held button ticks. It never buzzes, however fast it repeats.
  click() {
    const t = performance.now()
    if (t - this.lastClick < 70) return
    this.effect(610, 330, 0.085, 0.04, 'triangle')
    this.lastClick = t
  }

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

  private goal() {
    this.effect(659, 659, 0.12, 0.05, 'triangle', 0)
    this.effect(880, 880, 0.12, 0.05, 'triangle', 0.07)
    this.effect(1318, 1318, 0.3, 0.05, 'sine', 0.14)
  }

  // Inward pull resolves into a full-screen burst and rising radiant chord.
  private rebirth() {
    this.effect(104, 660, 0.175, 0.052, 'triangle', 0, 0.14)
    this.effect(240, 62, 0.38, 0.068, 'triangle', 0.165)
    this.effect(523, 523, 0.85, 0.054, 'sine', 0.17)
    this.effect(659, 662, 0.78, 0.042, 'sine', 0.21)
    this.effect(784, 788, 0.72, 0.038, 'sine', 0.25)
    this.effect(1046, 1054, 0.68, 0.036, 'sine', 0.29)
    this.effect(1568, 1592, 0.62, 0.028, 'sine', 0.34)
  }

  private evolve(t: number, stage: number) {
    const gap = t - this.lastEvolution
    if (gap < 65) return
    this.lastEvolution = t
    const pitch = 620 + 56 * Math.min(stage, 5)
    // Rapid purchases keep the tactile tick without stacking the bright tails.
    if (gap < 400) {
      this.effect(pitch, pitch * 1.5, 0.105, 0.036, 'triangle')
      return
    }
    this.effect(310, pitch, 0.124, 0.046, 'triangle', 0, 0.055)
    this.effect(248, 120, 0.14, 0.044, 'triangle', 0.10)
    this.effect(pitch, pitch, 0.30, 0.046, 'sine', 0.10)
    this.effect(pitch * 2, pitch * 2.04, 0.25, 0.025, 'sine', 0.127)
  }

  private befriend() {
    this.effect(196, 1175, 0.42, 0.055, 'triangle', 0)
    this.effect(784, 784, 0.4, 0.05, 'triangle', 0.3)
    this.effect(988, 988, 0.4, 0.045, 'triangle', 0.34)
    this.effect(1175, 1175, 0.5, 0.05, 'sine', 0.38)
    this.effect(1568, 1600, 0.6, 0.04, 'sine', 0.46)
  }

  // A low growl when a strong enemy steps up.
  private threat() {
    this.effect(131, 82, 0.26, 0.05, 'sawtooth', 0)
    this.effect(98, 62, 0.4, 0.05, 'sawtooth', 0.17)
  }

  private coins() {
    for (let i = 0; i < 6; i++) this.effect(1400 + i * 130, 1900 + i * 150, 0.13, 0.03, 'sine', i * 0.055)
  }

  variant() {
    this.effect(660, 880, 0.09, 0.048, 'triangle', 0)
    this.effect(990, 1320, 0.16, 0.052, 'sine', 0.055)
  }

  chestOpen(first: boolean, discovery = false) {
    if (discovery) {
      // A glass strike with a pair of close overtones and two lighter reflections.
      this.effect(365, 175, 0.18, 0.04, 'triangle')
      this.effect(887, 880, 0.76, 0.053)
      this.effect(1754, 1760, 0.49, 0.024)
      this.effect(1767, 1763, 0.43, 0.017)
      this.effect(2220, 2200, 0.35, 0.019, 'sine', 0.094)
      this.effect(2640, 2630, 0.42, 0.014, 'sine', 0.182)
      return
    }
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
      case 'defeat':
        if (e.golden) this.coins()
        else this.effect(1350, 1930, 0.12, 0.023)
        break
      case 'golden': this.variant(); break
      case 'raid': if (e.won) this.breakthrough(); else this.threat(); break
      case 'record': this.breakthrough(); break
      case 'goal': case 'trophy': this.goal(); break
      case 'evolve': this.evolve(t, e.stage); break
      case 'befriend': this.befriend(); break
      case 'upgrade': this.effect(490, 935, 0.14, 0.048, 'triangle'); break
      case 'recruit': case 'blessing': case 'familiar': this.effect(250, 1220, 0.36, 0.065, 'triangle'); break
      case 'floor':
        if (e.chest) this.chestGet()
        break
      case 'rebirth': this.rebirth(); break
      case 'spell': this.effect(98, 1150, 0.65, 0.07, 'triangle'); break
    }
  }
}
