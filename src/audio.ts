import type { Options } from './save.ts'
import type { GameEvent } from './game.ts'
import { GIANT } from './rules.ts'

declare const MUSIC: string

type Tone = [from: number, to: number, length: number, gain: number, type?: OscillatorType, delay?: number, swell?: number]

interface VoiceSpec {
  from: number
  to: number
  mid?: number
  midAt?: number
  length: number
  gain: number
  type?: OscillatorType
  delay?: number
  attack?: number
  cutoff?: number
  cutoffTo?: number
  q?: number
  wet?: number
}

interface NoiseSpec {
  length: number
  gain: number
  delay?: number
  attack?: number
  filter: BiquadFilterType
  freq: number
  freqTo?: number
  q?: number
  wet?: number
}

interface Bus {
  dry: AudioNode
  wet?: GainNode
  noise?: AudioBuffer
}

// B major / G# minor tones matching moonmarch.mp3 so everyday effects sit naturally inside the music.
const NOTE = {
  E2: 82.41, Fs2: 92.50, Gs2: 103.83,
  B3: 246.94, Fs4: 369.99, Gs4: 415.30,
  B4: 493.88, Cs5: 554.37, Ds5: 622.25, Fs5: 739.99, Gs5: 830.61,
  B5: 987.77, Cs6: 1108.73, Ds6: 1244.51, Fs6: 1479.98, Gs6: 1661.22,
} as const

const UPGRADE_SCALE = [NOTE.B4, NOTE.Cs5, NOTE.Ds5, NOTE.Fs5, NOTE.Gs5, NOTE.B5, NOTE.Cs6] as const

const VARIANT_CHIMES: Record<number, readonly [number, number]> = {
  1: [NOTE.Ds5, NOTE.Gs5],
  2: [NOTE.Fs5, NOTE.B5],
  3: [NOTE.Gs5, NOTE.Cs6],
  4: [NOTE.Cs5, NOTE.Fs5],
}

// Deterministic noise generator so procedural buffers stay stable across loads.
function noiseData(length: number, seed: number) {
  let a = seed | 0
  const out = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    out[i] = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1
  }
  return out
}

// Short synth envelopes give instant feedback without an audio request on each tap. The music runs through the same context:
// with an <audio> element a phone takes the game for a music player, shows it as one and silences the music of other apps.
export class Sound {
  private context?: AudioContext
  private fx?: Bus
  private tune?: Promise<AudioBuffer>
  private music?: AudioBufferSourceNode
  // Where in the tune the music last started, and when that was.
  private place = 0
  private since = 0
  private options: Options
  private lastHit = 0
  private lastDefeat = 0
  private lastSpawn = 0
  private lastDeny = 0
  private lastClick = 0
  private lastUpgrade = -Infinity
  private upgradeStep = 0
  private lastEvolution = -Infinity
  private lastReveal = { time: -Infinity, rank: 0 }
  private stopShake?: () => void
  private stopRebirth?: () => void
  private unlocked = false
  private resting = false

  constructor(options: Options) {
    this.options = options
  }

  unlock() {
    this.unlocked = true
    this.sync()
  }

  // Nothing is heard while the game rests.
  rest(resting: boolean) {
    this.resting = resting
    this.sync()
  }

  private get silent() {
    return this.resting || document.hidden
  }

  sync() {
    const { sound, music } = this.options
    if (!sound || this.silent) {
      this.stopShake?.()
      this.cancelRebirth()
    }
    const audible = this.unlocked && !this.silent && (sound || music)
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

  private get effectsContext() {
    return this.options.sound && this.context?.state === 'running' && !this.silent ? this.context : undefined
  }

  // Softly rolls off harsh highs and gently catches overlaps so busy battles never clip or pierce.
  private bus(ctx: AudioContext): Bus {
    if (this.fx) return this.fx
    let tail: AudioNode = ctx.destination
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -16
      limiter.knee.value = 18
      limiter.ratio.value = 4
      limiter.attack.value = 0.004
      limiter.release.value = 0.12
      limiter.connect(tail)
      tail = limiter
    }
    if (typeof ctx.createBiquadFilter === 'function') {
      const shelf = ctx.createBiquadFilter()
      shelf.type = 'highshelf'
      shelf.frequency.value = 4200
      shelf.gain.value = -3.5
      shelf.connect(tail)
      tail = shelf
    }
    const dry = ctx.createGain()
    dry.gain.value = 1
    dry.connect(tail)

    let noise: AudioBuffer | undefined
    let wet: GainNode | undefined
    if (typeof ctx.createBuffer === 'function' && ctx.sampleRate > 0) {
      const sr = ctx.sampleRate
      noise = ctx.createBuffer(1, Math.max(1, Math.floor(sr * 0.55)), sr)
      noise.getChannelData(0).set(noiseData(noise.length, 13579))

      if (typeof ctx.createConvolver === 'function') {
        const irLen = Math.max(1, Math.floor(sr * 0.30))
        const ir = ctx.createBuffer(2, irLen, sr)
        for (let ch = 0; ch < 2; ch++) {
          const raw = noiseData(irLen, 4242 + ch * 97)
          const dst = ir.getChannelData(ch)
          let lp = 0
          for (let i = 0; i < irLen; i++) {
            // Simple one-pole lowpass + exponential decay gives a warm stone-tower air tail.
            lp += (raw[i] - lp) * 0.22
            const env = Math.pow(1 - i / irLen, 2.7)
            dst[i] = lp * env
          }
        }
        const convolver = ctx.createConvolver()
        convolver.buffer = ir
        wet = ctx.createGain()
        wet.gain.value = 0.22
        wet.connect(convolver)
        convolver.connect(tail)
      }
    }
    return (this.fx = { dry, wet, noise })
  }

  private route(ctx: AudioContext, node: AudioNode, wet = 0) {
    const { dry, wet: send } = this.bus(ctx)
    node.connect(dry)
    if (wet > 0 && send) {
      const aux = ctx.createGain()
      aux.gain.value = wet
      node.connect(aux)
      aux.connect(send)
    }
  }

  private voice(ctx: AudioContext, spec: VoiceSpec) {
    const osc = ctx.createOscillator()
    const volume = ctx.createGain()
    const start = ctx.currentTime + (spec.delay ?? 0)
    const attack = Math.min(spec.attack ?? 0.01, spec.length * 0.45)
    osc.type = spec.type ?? 'sine'
    osc.frequency.setValueAtTime(spec.from, start)
    if (spec.mid !== undefined && spec.midAt !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(spec.mid, start + spec.midAt)
      osc.frequency.exponentialRampToValueAtTime(spec.to, start + spec.length)
    } else if (spec.to !== spec.from) {
      osc.frequency.exponentialRampToValueAtTime(spec.to, start + spec.length)
    }
    volume.gain.setValueAtTime(0.0001, start)
    volume.gain.linearRampToValueAtTime(spec.gain, start + attack)
    volume.gain.exponentialRampToValueAtTime(0.0001, start + spec.length)

    if (spec.cutoff && typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(spec.cutoff, start)
      if (spec.cutoffTo && spec.cutoffTo !== spec.cutoff) {
        filter.frequency.exponentialRampToValueAtTime(spec.cutoffTo, start + spec.length)
      }
      if (spec.q) filter.Q.value = spec.q
      osc.connect(filter)
      filter.connect(volume)
    } else {
      osc.connect(volume)
    }
    this.route(ctx, volume, spec.wet)
    osc.start(start)
    osc.stop(start + spec.length + 0.006)
  }

  private burst(ctx: AudioContext, spec: NoiseSpec) {
    const { noise } = this.bus(ctx)
    if (!noise) return
    const src = ctx.createBufferSource()
    src.buffer = noise
    const volume = ctx.createGain()
    const start = ctx.currentTime + (spec.delay ?? 0)
    const attack = Math.min(spec.attack ?? 0.005, spec.length * 0.45)
    volume.gain.setValueAtTime(0.0001, start)
    volume.gain.linearRampToValueAtTime(spec.gain, start + attack)
    volume.gain.exponentialRampToValueAtTime(0.0001, start + spec.length)

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter()
      filter.type = spec.filter
      filter.frequency.setValueAtTime(spec.freq, start)
      if (spec.freqTo && spec.freqTo !== spec.freq) {
        filter.frequency.exponentialRampToValueAtTime(spec.freqTo, start + spec.length)
      }
      if (spec.q) filter.Q.value = spec.q
      src.connect(filter)
      filter.connect(volume)
    } else {
      src.connect(volume)
    }
    this.route(ctx, volume, spec.wet)
    src.start(start)
    src.stop(start + spec.length + 0.006)
  }

  // Soft harp/bell note: warm sine fundamental plus a brief, filtered octave shimmer that fades faster.
  private chime(ctx: AudioContext, freq: number, length: number, gain: number, delay = 0, wet = 0.25) {
    this.voice(ctx, {
      from: freq, to: freq, length, gain, type: 'sine', delay, attack: 0.009,
      cutoff: Math.min(4400, freq * 3.5), wet,
    })
    this.voice(ctx, {
      from: freq * 2, to: freq * 2, length: length * 0.48, gain: gain * 0.19, type: 'triangle', delay, attack: 0.006,
      cutoff: Math.min(4200, freq * 3), cutoffTo: Math.max(600, freq * 1.4), wet,
    })
  }

  private effect(...tone: Tone) {
    const ctx = this.effectsContext
    if (ctx) this.schedule(ctx, this.bus(ctx).dry, tone)
  }

  private schedule(ctx: AudioContext, output: AudioNode, [from, to, length, gain, type = 'sine', delay = 0, swell = 0]: Tone) {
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
    volume.connect(output)
    osc.start(start)
    osc.stop(start + length + 0.003)
    return osc
  }

  // A skip fades the current sound and cancels even the strokes that have not started yet.
  private sequence() {
    const ctx = this.effectsContext
    if (!ctx) return
    const gate = ctx.createGain()
    gate.connect(this.bus(ctx).dry)
    const voices: OscillatorNode[] = []
    const play = (...tone: Tone) => voices.push(this.schedule(ctx, gate, tone))
    const stop = () => {
      if (!voices.length) return
      const now = ctx.currentTime
      gate.gain.setValueAtTime(1, now)
      gate.gain.linearRampToValueAtTime(0, now + 0.008)
      for (const osc of voices) osc.stop(now + 0.008)
      voices.length = 0
    }
    return { play, stop }
  }

  private jitter(span = 0.06) {
    return 1 + (Math.random() - 0.5) * span
  }

  // A held button ticks softly like a wooden bead. It never buzzes, however fast it repeats.
  click() {
    const t = performance.now()
    if (t - this.lastClick < 70) return
    this.lastClick = t
    const ctx = this.effectsContext
    if (!ctx) return
    const j = this.jitter(0.05)
    this.voice(ctx, {
      from: 510 * j, to: 355 * j, length: 0.042, gain: 0.028, type: 'sine',
      attack: 0.004, cutoff: 1350,
    })
    this.burst(ctx, {
      length: 0.015, gain: 0.009, attack: 0.002, filter: 'bandpass', freq: 1550 * j, q: 2.2,
    })
  }

  // Gentle muted wooden double-tap when the summon line is full.
  deny() {
    const t = performance.now()
    if (t - this.lastDeny < 180) return
    this.lastDeny = t
    const ctx = this.effectsContext
    if (!ctx) return
    this.voice(ctx, {
      from: 215, to: 165, length: 0.055, gain: 0.032, type: 'triangle',
      attack: 0.008, cutoff: 460,
    })
    this.voice(ctx, {
      from: 162, to: 122, length: 0.075, gain: 0.028, type: 'triangle',
      delay: 0.046, attack: 0.008, cutoff: 380,
    })
  }

  // Soft water-drop "puni" for regular slime summons: gentle, round and unobtrusive even while held.
  private summonSlime(scale = 1) {
    const ctx = this.effectsContext
    if (!ctx) return
    const j = this.jitter(0.065)
    const v = (0.92 + Math.random() * 0.16) * scale
    this.voice(ctx, {
      from: 255 * j, mid: 435 * j, midAt: 0.064, to: 385 * j,
      length: 0.115, gain: 0.046 * v, type: 'sine', attack: 0.014, cutoff: 1100,
    })
    this.voice(ctx, {
      from: 138 * j, to: 205 * j,
      length: 0.055, gain: 0.019 * v, type: 'sine', attack: 0.008, cutoff: 450,
    })
  }

  private summonVariant(kind: number) {
    const ctx = this.effectsContext
    if (!ctx) return
    if (kind === GIANT) {
      // Deep, plump jelly bounce with a warm harp chord for the rare giant slime.
      this.voice(ctx, {
        from: 148, mid: 260, midAt: 0.085, to: 205,
        length: 0.185, gain: 0.050, type: 'sine', attack: 0.016, cutoff: 720,
      })
      this.voice(ctx, {
        from: 96, to: 142, length: 0.085, gain: 0.024, type: 'sine', attack: 0.01, cutoff: 340,
      })
      const notes = [NOTE.B4, NOTE.Ds5, NOTE.Fs5, NOTE.B5]
      notes.forEach((n, i) => this.chime(ctx, n, 0.24 + i * 0.04, 0.022 + i * 0.002, 0.035 + i * 0.042, 0.42))
      return
    }
    this.summonSlime(0.72)
    const [a, b] = VARIANT_CHIMES[kind] ?? [NOTE.Fs5, NOTE.B5]
    this.chime(ctx, a, 0.13, 0.024, 0.018, 0.24)
    this.chime(ctx, b, 0.18, 0.023, 0.068, 0.28)
  }

  private hit(t: number, critical: boolean) {
    const gap = t - this.lastHit
    if (gap < (critical ? 105 : 145)) return
    this.lastHit = t
    const ctx = this.effectsContext
    if (!ctx) return
    const j = this.jitter(0.08)
    const v = 0.90 + Math.random() * 0.20
    if (critical) {
      this.voice(ctx, {
        from: 245 * j, to: 72 * j, length: 0.078, gain: 0.030, type: 'triangle',
        attack: 0.004, cutoff: 920, cutoffTo: 320,
      })
      this.burst(ctx, {
        length: 0.030, gain: 0.018, attack: 0.003, filter: 'bandpass', freq: 1750 * j, q: 1.6,
      })
      this.chime(ctx, NOTE.Fs5, 0.095, 0.017, 0.008, 0.2)
      this.chime(ctx, NOTE.B5, 0.125, 0.016, 0.038, 0.25)
      return
    }
    this.voice(ctx, {
      from: 168 * j, to: 66 * j, length: 0.064, gain: 0.023 * v, type: 'sine',
      attack: 0.005, cutoff: 560,
    })
    this.burst(ctx, {
      length: 0.026, gain: 0.015 * v, attack: 0.003, filter: 'lowpass', freq: 980 * j,
    })
  }

  private defeat(t: number, golden: boolean) {
    if (golden) {
      this.coins()
      return
    }
    if (t - this.lastDefeat < 85) return
    this.lastDefeat = t
    const ctx = this.effectsContext
    if (!ctx) return
    const j = this.jitter(0.04)
    this.voice(ctx, {
      from: NOTE.B5 * j, to: NOTE.B5 * j, length: 0.060, gain: 0.019, type: 'sine',
      attack: 0.006, cutoff: 2600, wet: 0.18,
    })
    this.voice(ctx, {
      from: NOTE.Ds6 * j, to: NOTE.Ds6 * j, length: 0.080, gain: 0.016, type: 'sine',
      delay: 0.022, attack: 0.006, cutoff: 2600, wet: 0.22,
    })
  }

  private coins() {
    const ctx = this.effectsContext
    if (!ctx) return
    const notes = [NOTE.Fs5, NOTE.Gs5, NOTE.B5, NOTE.Cs6, NOTE.Ds6, NOTE.Fs6]
    notes.forEach((f, i) => {
      const delay = i * 0.048
      this.voice(ctx, {
        from: f, to: f * 1.003, length: 0.16, gain: 0.023, type: 'sine',
        delay, attack: 0.005, cutoff: 3800, wet: 0.34,
      })
      // Subtle metallic inharmonic glint without piercing highs.
      this.voice(ctx, {
        from: f * 2.41, to: f * 2.41, length: 0.055, gain: 0.004, type: 'sine',
        delay, attack: 0.003, cutoff: 4200, wet: 0.24,
      })
    })
  }

  variant() {
    const ctx = this.effectsContext
    if (!ctx) return
    this.chime(ctx, NOTE.Fs5, 0.15, 0.025, 0, 0.30)
    this.chime(ctx, NOTE.B5, 0.18, 0.027, 0.052, 0.34)
    this.chime(ctx, NOTE.Ds6, 0.24, 0.026, 0.104, 0.38)
  }

  private upgrade(t: number) {
    if (t - this.lastUpgrade < 65) return
    this.upgradeStep = t - this.lastUpgrade < 450 ? Math.min(UPGRADE_SCALE.length - 1, this.upgradeStep + 1) : 0
    this.lastUpgrade = t
    const ctx = this.effectsContext
    if (!ctx) return
    const root = UPGRADE_SCALE[this.upgradeStep]
    const fifth = root * 1.498
    this.voice(ctx, {
      from: root * 0.96, to: root, length: 0.11, gain: 0.028, type: 'triangle',
      attack: 0.008, cutoff: 1650, cutoffTo: 900, wet: 0.18,
    })
    this.voice(ctx, {
      from: fifth, to: fifth, length: 0.145, gain: 0.024, type: 'sine',
      delay: 0.032, attack: 0.008, cutoff: 2600, wet: 0.22,
    })
  }

  private recruit() {
    const ctx = this.effectsContext
    if (!ctx) return
    this.voice(ctx, {
      from: NOTE.B3, to: NOTE.B3, length: 0.32, gain: 0.026, type: 'sine',
      attack: 0.015, cutoff: 700, wet: 0.25,
    })
    const notes = [NOTE.B4, NOTE.Ds5, NOTE.Fs5, NOTE.B5]
    notes.forEach((n, i) => this.chime(ctx, n, 0.20 + i * 0.05, 0.024 + i * 0.002, i * 0.046, 0.35))
  }

  private blessing() {
    const ctx = this.effectsContext
    if (!ctx) return
    const notes = [NOTE.Gs4, NOTE.B4, NOTE.Ds5, NOTE.Gs5, NOTE.B5]
    notes.forEach((n, i) => this.chime(ctx, n, 0.28 + i * 0.045, 0.021 + i * 0.002, i * 0.054, 0.48))
  }

  private familiar() {
    const ctx = this.effectsContext
    if (!ctx) return
    this.voice(ctx, {
      from: NOTE.Fs4, to: NOTE.Cs5, length: 0.09, gain: 0.026, type: 'sine',
      attack: 0.01, cutoff: 1400, wet: 0.2,
    })
    this.chime(ctx, NOTE.Fs5, 0.14, 0.023, 0.045, 0.26)
    this.chime(ctx, NOTE.B5, 0.20, 0.025, 0.092, 0.32)
  }

  private spell(index: number, again: boolean) {
    const ctx = this.effectsContext
    if (!ctx) return
    const offset = again ? 0.18 : 0
    if (again) {
      // Delicate clockwork rewind before the encore triggers.
      this.burst(ctx, { length: 0.014, gain: 0.015, attack: 0.002, filter: 'bandpass', freq: 2600, q: 4, wet: 0.2 })
      this.burst(ctx, { delay: 0.07, length: 0.014, gain: 0.013, attack: 0.002, filter: 'bandpass', freq: 2200, q: 4, wet: 0.2 })
      const rewind = [NOTE.B5, NOTE.Fs5, NOTE.Ds5]
      rewind.forEach((n, i) => this.chime(ctx, n, 0.09, 0.017, 0.015 + i * 0.046, 0.30))
    }
    if (index === 1) {
      // Golden Rain: shimmering breeze and cascading golden bell-harp droplets.
      this.burst(ctx, {
        delay: offset, length: 0.38, gain: 0.014, attack: 0.06,
        filter: 'bandpass', freq: 1300, freqTo: 2700, q: 1.8, wet: 0.45,
      })
      const rain = [NOTE.Gs5, NOTE.B5, NOTE.Ds6, NOTE.Fs6, NOTE.Gs6, NOTE.Ds6, NOTE.B5]
      rain.forEach((f, i) => {
        const d = offset + i * 0.048
        this.chime(ctx, f, 0.24, 0.022 + (i === 4 ? 0.004 : 0), d, 0.48)
        this.voice(ctx, {
          from: f * 2.41, to: f * 2.41, length: 0.05, gain: 0.0035, type: 'sine',
          delay: d, attack: 0.003, cutoff: 4200, wet: 0.3,
        })
      })
      return
    }
    // Demon Lord's Wrath: warm low rumble, soft fire whoosh, and a resonant G#m/B chord.
    this.voice(ctx, {
      from: 128, to: 60, length: 0.40, gain: 0.054, type: 'triangle',
      delay: offset, attack: 0.022, cutoff: 380, cutoffTo: 180, wet: 0.24,
    })
    this.burst(ctx, {
      delay: offset, length: 0.44, gain: 0.038, attack: 0.045,
      filter: 'bandpass', freq: 290, freqTo: 1050, q: 1.15, wet: 0.36,
    })
    const chord = [NOTE.Gs4, NOTE.Ds5, NOTE.Gs5]
    chord.forEach((n, i) => {
      const d = offset + 0.02 + i * 0.038
      this.voice(ctx, {
        from: n * 0.94, to: n, length: 0.46, gain: 0.026 + i * 0.002, type: 'triangle',
        delay: d, attack: 0.024, cutoff: 1950, cutoffTo: 740, wet: 0.42,
      })
      this.voice(ctx, {
        from: n, to: n, length: 0.50, gain: 0.019, type: 'sine',
        delay: d, attack: 0.03, cutoff: 2600, wet: 0.45,
      })
    })
  }

  chestGet() {
    const ctx = this.effectsContext
    if (!ctx) return
    this.voice(ctx, {
      from: 225, to: 155, length: 0.055, gain: 0.026, type: 'sine',
      attack: 0.006, cutoff: 550,
    })
    this.chime(ctx, NOTE.Ds5, 0.14, 0.026, 0.018, 0.28)
    this.chime(ctx, NOTE.Fs5, 0.16, 0.028, 0.085, 0.34)
    this.chime(ctx, NOTE.B5, 0.28, 0.032, 0.155, 0.44)
  }

  chestShake(durationMs: number) {
    this.stopShake?.()
    const cue = this.options.motion && this.sequence()
    if (!cue) return () => {}
    const { play, stop } = cue
    this.stopShake = stop
    // Each box starts with the same latch. A new colour adds a swell, then a hush before the reveal.
    play(240, 310, 0.07, 0.04, 'triangle')
    play(310, 390, 0.07, 0.045, 'triangle', 0.08)
    play(390, 490, 0.08, 0.05, 'triangle', 0.16)
    if (durationMs >= 850) {
      play(480, 960, 0.36, 0.038, 'triangle', 0.32, 0.31)
      play(1950, 1900, 0.16, 0.018, 'sine', 0.32)
    }
    if (durationMs >= 1350) {
      play(960, 1520, 0.40, 0.036, 'sine', 0.75, 0.34)
      play(145, 470, 0.40, 0.044, 'triangle', 0.75, 0.32)
    }
    if (durationMs >= 1900) {
      play(125, 68, 0.30, 0.061, 'triangle', 1.2)
      play(470, 1280, 0.48, 0.046, 'triangle', 1.2, 0.42)
      play(2600, 1280, 0.36, 0.023, 'sine', 1.32, 0.31)
    }
    return stop
  }

  breakthrough() {
    const ctx = this.effectsContext
    if (!ctx) return
    this.voice(ctx, {
      from: NOTE.B3, to: NOTE.B3, length: 0.36, gain: 0.025, type: 'sine',
      attack: 0.016, cutoff: 720, wet: 0.3,
    })
    const notes = [NOTE.B4, NOTE.Ds5, NOTE.Fs5, NOTE.B5]
    notes.forEach((n, i) => this.chime(ctx, n, 0.18 + i * 0.06, 0.027 + i * 0.003, i * 0.062, 0.35 + i * 0.04))
  }

  private goal() {
    const ctx = this.effectsContext
    if (!ctx) return
    this.chime(ctx, NOTE.Fs5, 0.18, 0.027, 0, 0.30)
    this.chime(ctx, NOTE.Gs5, 0.20, 0.028, 0.075, 0.35)
    this.chime(ctx, NOTE.B5, 0.36, 0.032, 0.15, 0.48)
  }

  cancelRebirth() {
    this.stopRebirth?.()
    this.stopRebirth = undefined
  }

  // Converge with the flame, fall silent, then strike as the light breaks out.
  private rebirth() {
    this.cancelRebirth()
    const cue = this.sequence()
    if (!cue) return
    const { play, stop } = cue
    this.stopRebirth = stop
    const flash = this.options.motion ? 1.15 : 0
    if (flash) {
      play(208, 92, 0.29, 0.049, 'triangle')
      play(104, 810, 0.92, 0.052, 'triangle', 0, 0.84)
      play(2050, 810, 0.54, 0.021, 'sine', 0.38, 0.46)
    }
    play(270, 55, 0.42, 0.068, 'triangle', flash)
    play(545, 530, 1.0, 0.052, 'sine', flash)
    play(1058, 1065, 0.83, 0.034, 'sine', flash)
    play(320, 1620, 0.28, 0.031, 'triangle', flash + 0.13, 0.11)
    play(420, 2140, 0.28, 0.024, 'sine', flash + 0.21, 0.12)
    play(1610, 1590, 0.72, 0.03, 'sine', flash + 0.35)
    play(2115, 2130, 0.58, 0.019, 'sine', flash + 0.47)
    play(1590, 1610, 0.55, 0.016, 'sine', flash + 0.59)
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

  // A warm, filtered low horn and drum when a raid fails.
  private threat() {
    const ctx = this.effectsContext
    if (!ctx) return
    this.voice(ctx, {
      from: NOTE.Gs2, to: NOTE.Fs2, length: 0.25, gain: 0.042, type: 'sawtooth',
      attack: 0.025, cutoff: 430, cutoffTo: 180, wet: 0.26,
    })
    this.voice(ctx, {
      from: 96, to: 48, length: 0.17, gain: 0.032, type: 'sine',
      attack: 0.008, cutoff: 220,
    })
    this.voice(ctx, {
      from: NOTE.Fs2, to: NOTE.E2, length: 0.40, gain: 0.044, type: 'sawtooth',
      delay: 0.26, attack: 0.03, cutoff: 360, cutoffTo: 150, wet: 0.34,
    })
  }

  chestOpen(first: boolean, rank = 0) {
    if (rank > 0) {
      const ctx = this.effectsContext
      if (!ctx) return
      // Skipping several shakes in a row keeps the impact. A better find always gets its full reveal.
      const quick = ctx.currentTime - this.lastReveal.time < 0.24 && rank <= this.lastReveal.rank
      this.lastReveal = { time: ctx.currentTime, rank }
      if (quick) {
        this.effect(860, 920 + rank * 260, 0.13, 0.04, 'triangle')
        return
      }
      // Glass, then a second bloom for purple and a deep impact with trailing glints for gold.
      this.effect(365, 175, 0.18, 0.04, 'triangle')
      this.effect(887, 880, 0.85, 0.053)
      this.effect(1754, 1760, 0.49, 0.024)
      this.effect(1767, 1763, 0.43, 0.017)
      if (first) this.effect(2220, 2200, 0.35, 0.019, 'sine', 0.094)
      this.effect(2640, 2630, 0.42, 0.014, 'sine', 0.182)
      if (rank >= 2) {
        this.effect(360, 1320, 0.32, 0.031, 'triangle', 0.04, 0.12)
        this.effect(1314, 1320, 0.84, 0.034, 'sine', 0.24)
        this.effect(2650, 2640, 0.49, 0.013, 'sine', 0.31)
      }
      if (rank === 3) {
        this.effect(245, 64, 0.42, 0.063, 'triangle')
        this.effect(441, 440, 1.28, 0.045, 'sine', 0, 0.06)
        this.effect(1760, 1775, 0.82, 0.026, 'sine', 0.40)
        this.effect(2200, 2220, 0.78, 0.017, 'sine', 0.57)
      }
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
        if (e.auto) break
        if (e.kind === 0 && e.variant > 0) {
          this.summonVariant(e.variant)
          this.lastSpawn = t
        } else if (e.kind === 0 && t - this.lastSpawn > 90) {
          this.summonSlime()
          this.lastSpawn = t
        }
        break
      case 'blocked':
        this.deny()
        break
      case 'hit':
        this.hit(t, e.critical)
        break
      case 'defeat':
        this.defeat(t, e.golden)
        break
      case 'golden': this.variant(); break
      case 'raid': if (e.won) this.breakthrough(); else this.threat(); break
      case 'record': this.breakthrough(); break
      case 'goal': case 'trophy': this.goal(); break
      case 'evolve': this.evolve(t, e.stage); break
      case 'befriend': this.befriend(); break
      case 'upgrade': this.upgrade(t); break
      case 'recruit': this.recruit(); break
      case 'blessing': this.blessing(); break
      case 'familiar': this.familiar(); break
      case 'floor':
        if (e.chest) this.chestGet()
        break
      case 'rebirth': this.rebirth(); break
      case 'spell':
        this.spell(e.index, e.again)
        break
    }
  }
}
