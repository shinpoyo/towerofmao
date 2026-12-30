import assert from 'node:assert/strict'
import test from 'node:test'
import { Sound } from '../src/audio.ts'

const LENGTH = 64

// A browser that plays nothing and keeps count instead. Its time only passes while the sound is running.
function browser() {
  const heard = { contexts: 0, playing: [], effects: 0, noises: 0, filters: [], lastStop: 0, tones: [], buffers: 0 }
  const node = more => ({ connect() {}, ...more })
  const param = (value = 0) => ({ value, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} })
  class AudioContext {
    state = 'suspended'
    currentTime = 0
    sampleRate = 44100
    destination = {}
    constructor() { heard.contexts++; heard.context = this }
    async resume() { this.state = 'running' }
    async suspend() { this.state = 'suspended' }
    async decodeAudioData() { return { duration: LENGTH } }
    createGain() { return node({ gain: param(1) }) }
    createBiquadFilter() {
      const f = node({ type: 'lowpass', frequency: param(350), Q: param(1), gain: param(0) })
      heard.filters.push(f)
      return f
    }
    createDynamicsCompressor() {
      return node({ threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) })
    }
    createConvolver() { return node({ buffer: null }) }
    createBuffer(channels, length, sampleRate) {
      heard.buffers++
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      return { numberOfChannels: channels, length, sampleRate, getChannelData: ch => data[ch] }
    }
    createOscillator() {
      const tone = {}
      const osc = node({
        type: 'sine',
        frequency: param(440),
        start(at) { heard.effects++; tone.type = osc.type; tone.start = at },
        stop(end) { tone.stop = end; heard.lastStop = Math.max(heard.lastStop, end) },
      })
      const baseSet = osc.frequency.setValueAtTime
      osc.frequency.setValueAtTime = (val, at) => { tone.from ??= val; return baseSet(val, at) }
      heard.tones.push(tone)
      return osc
    }
    createBufferSource() {
      const source = node({
        loop: false,
        start(at, place) {
          if (source.loop) { heard.playing.push(source); source.place = place }
          else heard.noises++
        },
        stop() {
          const i = heard.playing.indexOf(source)
          if (i >= 0) heard.playing.splice(i, 1)
        },
      })
      return source
    }
  }
  const page = { hidden: false }
  Object.assign(globalThis, {
    MUSIC: 'tune', AudioContext, document: page, fetch: async () => ({ arrayBuffer: async () => new ArrayBuffer(8) }),
    // A phone would take the game for a music player.
    Audio: class { constructor() { assert.fail('no media element') } },
  })
  return {
    heard, page, settle: () => new Promise(resolve => setTimeout(resolve)),
    pass(seconds) { if (heard.context.state === 'running') heard.context.currentTime += seconds },
  }
}

test('the first touch starts the music once, through the sound of the game and not as a media player', async () => {
  const { heard, settle } = browser()
  const sound = new Sound({ sound: false, music: true })
  sound.sync()
  await settle()
  assert.equal(heard.contexts, 0, 'silence before the first touch')
  for (let i = 0; i < 3; i++) sound.unlock()
  await settle()
  assert.equal(heard.contexts, 1)
  assert.equal(heard.playing.length, 1)
  assert.equal(heard.playing[0].loop, true)
  assert.equal(heard.context.state, 'running')
  sound.click()
  assert.equal(heard.effects, 0, 'the effects stay off')
})

test('out of sight the sound rests, and back on the page the music goes on by itself', async () => {
  const { heard, page, pass, settle } = browser()
  const sound = new Sound({ sound: true, music: true })
  sound.unlock()
  await settle()
  const [music] = heard.playing
  pass(10)
  page.hidden = true
  sound.sync()
  assert.equal(heard.context.state, 'suspended')
  pass(500)
  assert.equal(heard.context.currentTime, 10)
  page.hidden = false
  sound.sync()
  await settle()
  assert.equal(heard.context.state, 'running')
  assert.deepEqual(heard.playing, [music], 'from where it was')
})

test('while the game rests nothing is heard, even on a page in sight', async () => {
  const { heard, settle } = browser()
  const sound = new Sound({ sound: true, music: true })
  sound.unlock()
  await settle()
  sound.rest(true)
  assert.equal(heard.context.state, 'suspended')
  sound.unlock()
  sound.deny()
  assert.deepEqual([heard.context.state, heard.effects], ['suspended', 0], 'not even with the next touch')
  sound.rest(false)
  await settle()
  sound.click()
  assert.deepEqual([heard.context.state, heard.effects, heard.playing.length], ['running', 1, 1])
})

test('without music the effects remain, and switched on again it goes on from its place', async () => {
  const { heard, pass, settle } = browser()
  const options = { sound: true, music: true }
  const sound = new Sound(options)
  sound.unlock()
  await settle()
  pass(LENGTH + 20)
  options.music = false
  sound.sync()
  assert.equal(heard.playing.length, 0)
  assert.equal(heard.context.state, 'running')
  sound.click()
  assert.equal(heard.effects, 1)
  pass(30)
  options.music = true
  sound.sync()
  await settle()
  assert.equal(heard.playing.length, 1)
  assert.equal(heard.playing[0].place, 20)

  // Changed again before the tune is there: it stays silent.
  options.sound = options.music = false
  sound.sync()
  options.music = true
  sound.sync()
  options.music = false
  sound.sync()
  await settle()
  assert.equal(heard.playing.length, 0)
  assert.equal(heard.context.state, 'suspended')
})

test('a slime that the player calls is heard, one that comes out of the spring is not', async () => {
  const { heard, settle } = browser()
  const sound = new Sound({ sound: true, music: false })
  sound.unlock()
  await settle()
  await new Promise(resolve => setTimeout(resolve, 100))
  const spawn = { type: 'spawn', kind: 0, x: 0 }
  for (const variant of [0, 1, 5]) sound.play({ ...spawn, variant, auto: true })
  assert.equal(heard.effects, 0)
  sound.play({ ...spawn, variant: 0, auto: false })
  assert.ok(heard.effects > 0)
  assert.ok(heard.tones.every(t => t.type === 'sine'), 'ordinary slime summon uses only soft sine voices')
  assert.ok(heard.lastStop < 0.13, 'ordinary slime summon stays brief and unobtrusive')
})

test('rarer finds ring longer on both the first and the next copy, with a short tick for rapid repeats', () => {
  const { heard, pass } = browser()
  const sound = new Sound({ sound: true, music: false })
  sound.unlock()
  for (const first of [false, true]) {
    let previous = 0
    for (const rank of [0, 1, 2, 3]) {
      pass(2)
      sound.chestOpen(first, rank)
      const tail = heard.lastStop - heard.context.currentTime
      assert.ok(tail > previous && tail < 1.5)
      previous = tail
    }
  }
  const before = heard.effects
  sound.chestOpen(false, 2)
  assert.equal(heard.effects, before + 1)
  sound.chestOpen(false, 3)
  assert.ok(heard.effects > before + 2, 'a higher rank still gets the full effect')
})

test('rebirth and relics are silent when effects are disabled, even with the music on', async () => {
  const { heard, settle } = browser()
  const options = { sound: false, music: true, motion: true }
  const sound = new Sound(options)
  sound.unlock()
  await settle()
  sound.play({ type: 'rebirth' })
  sound.chestShake(1900)()
  for (const rank of [0, 1, 2, 3]) sound.chestOpen(true, rank)
  assert.equal(heard.effects, 0)
  assert.equal(heard.playing.length, 1)
  options.sound = true
  options.motion = false
  sound.chestShake(1900)()
  assert.equal(heard.effects, 0, 'motion off skips charging the chest')
  sound.play({ type: 'rebirth' })
  assert.ok(heard.tones.some(t => t.start === 0 && t.stop >= 1), 'the flash sounds immediately')
  assert.ok(heard.lastStop > 0.85 && heard.lastStop < 1.6)
})

test('all chests start alike, rising with each colour and going quiet before the reveal', () => {
  let prefix = []
  for (const duration of [420, 850, 1350, 1900]) {
    const { heard } = browser()
    const sound = new Sound({ sound: true, motion: true })
    sound.unlock()
    sound.chestShake(duration)
    assert.deepEqual(heard.tones.slice(0, prefix.length), prefix)
    assert.ok(heard.tones.length > prefix.length)
    const hush = duration - 1000 * heard.lastStop
    assert.ok(hush >= 130 && hush <= 230)
    prefix = heard.tones
  }
})

test('rebirth draws in the flame, pauses, then strikes with the flash', () => {
  const { heard } = browser()
  const sound = new Sound({ sound: true, motion: true })
  sound.unlock()
  sound.play({ type: 'rebirth' })
  const lead = heard.tones.filter(t => t.start < 1.15)
  const quiet = 1.15 - Math.max(...lead.map(t => t.stop))
  assert.ok(quiet >= 0.20 && quiet <= 0.25)
  assert.ok(heard.tones.some(t => t.start === 1.15))
  assert.ok(heard.lastStop > 2 && heard.lastStop < 2.5)
})

test('skipping a chest or rebirth also cuts off scheduled effects without muting the next reward', () => {
  for (const rebirth of [true, false]) {
    const { heard, pass } = browser()
    const sound = new Sound({ sound: true, motion: true })
    sound.unlock()
    if (rebirth) sound.play({ type: 'rebirth' })
    const stop = rebirth ? () => sound.cancelRebirth() : sound.chestShake(1900)
    pass(0.4)
    assert.ok(heard.tones.some(t => t.start > 0.4))
    stop()
    assert.ok(heard.tones.every(t => t.stop < 0.41))
    sound.chestOpen(true, 3)
    stop()
    assert.ok(heard.tones.some(t => t.start >= 0.4 && t.stop > 1.6))
  }
})

test('a hidden tab drops the rest of the charge instead of resuming it later', () => {
  const { heard, page, pass } = browser()
  const sound = new Sound({ sound: true, motion: true })
  sound.unlock()
  sound.chestShake(1900)
  pass(0.2)
  page.hidden = true
  sound.sync()
  page.hidden = false
  sound.sync()
  assert.ok(heard.tones.every(t => t.stop < 0.21))
})

test('everyday effects stay gentle, distinct, and throttled when crowded', async () => {
  const { heard, pass } = browser()
  const sound = new Sound({ sound: true, music: false, motion: true })
  sound.unlock()
  await new Promise(resolve => setTimeout(resolve, 190))

  // Blocked summon avoids harsh square buzz and respects its cooldown.
  sound.play({ type: 'blocked' })
  const afterDeny = heard.tones.length
  assert.ok(afterDeny > 0)
  assert.ok(heard.tones.every(t => t.type !== 'square'))
  sound.play({ type: 'blocked' })
  assert.equal(heard.tones.length, afterDeny, 'rapid blocked presses do not stack')

  // Simultaneous normal defeats throttle instead of stacking sharp chimes, while golden defeats still sparkle.
  const beforeDefeat = heard.tones.length
  sound.play({ type: 'defeat', golden: false })
  const afterOneDefeat = heard.tones.length
  assert.ok(afterOneDefeat > beforeDefeat)
  sound.play({ type: 'defeat', golden: false })
  assert.equal(heard.tones.length, afterOneDefeat, 'crowded defeats throttle')
  sound.play({ type: 'defeat', golden: true })
  assert.ok(heard.tones.length > afterOneDefeat + 4, 'golden defeat plays its coin cascade')

  // Giant slime rings fuller and longer than a regular variant, which builds on the soft summon.
  pass(2)
  const beforeVar = heard.tones.length
  sound.play({ type: 'spawn', kind: 0, variant: 1, x: 0, auto: false })
  const varTones = heard.tones.slice(beforeVar)
  const varLen = Math.max(...varTones.map(t => t.stop)) - heard.context.currentTime
  pass(2)
  const beforeGiant = heard.tones.length
  sound.play({ type: 'spawn', kind: 0, variant: 5, x: 0, auto: false })
  const giantTones = heard.tones.slice(beforeGiant)
  const giantLen = Math.max(...giantTones.map(t => t.stop)) - heard.context.currentTime
  assert.ok(giantLen > varLen && giantTones.length > varTones.length)

  // Wrath and Golden Rain sound distinct, and clock encore rewinds before the main cast.
  pass(2)
  const beforeWrath = heard.tones.length
  sound.play({ type: 'spell', index: 0, again: false })
  const wrath = heard.tones.slice(beforeWrath)
  pass(2)
  const beforeRain = heard.tones.length
  sound.play({ type: 'spell', index: 1, again: false })
  const rain = heard.tones.slice(beforeRain)
  assert.notEqual(wrath.length, rain.length)
  assert.ok(Math.min(...wrath.map(t => t.from)) < Math.min(...rain.map(t => t.from)), 'wrath carries a low rumble')
  pass(2)
  const beforeEncore = heard.tones.length
  const encoreStart = heard.context.currentTime
  sound.play({ type: 'spell', index: 0, again: true })
  const encore = heard.tones.slice(beforeEncore)
  assert.ok(encore.length > wrath.length, 'clock encore adds rewind chimes before the spell')
  assert.ok(encore.some(t => t.start - encoreStart >= 0.17), 'the spell follows the brief rewind')

  // Rapid upgrades climb smoothly in pitch.
  pass(2)
  const firstUpIdx = heard.tones.length
  sound.play({ type: 'upgrade', index: 0, from: 1 })
  const firstPitch = heard.tones[firstUpIdx].from
  await new Promise(resolve => setTimeout(resolve, 80))
  const secondUpIdx = heard.tones.length
  sound.play({ type: 'upgrade', index: 0, from: 2 })
  const secondPitch = heard.tones[secondUpIdx].from
  assert.ok(secondPitch > firstPitch, 'consecutive upgrades rise along the scale')
})

test('effects bus and buffers stay unallocated when only music is enabled', async () => {
  const { heard, settle } = browser()
  const sound = new Sound({ sound: false, music: true })
  sound.unlock()
  await settle()
  sound.click()
  sound.play({ type: 'spawn', kind: 0, variant: 0, x: 0, auto: false })
  assert.equal(heard.buffers, 0)
  assert.equal(heard.noises, 0)
  assert.equal(heard.playing.length, 1)
})
