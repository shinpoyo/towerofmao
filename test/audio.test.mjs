import assert from 'node:assert/strict'
import test from 'node:test'
import { Sound } from '../src/audio.ts'

const LENGTH = 64

// A browser that plays nothing and keeps count instead. Its time only passes while the sound is running.
function browser() {
  const heard = { contexts: 0, playing: [], effects: 0 }
  const node = more => ({ connect() {}, ...more })
  const param = () => ({ setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} })
  class AudioContext {
    state = 'suspended'
    currentTime = 0
    destination = {}
    constructor() { heard.contexts++; heard.context = this }
    async resume() { this.state = 'running' }
    async suspend() { this.state = 'suspended' }
    async decodeAudioData() { return { duration: LENGTH } }
    createGain() { return node({ gain: param() }) }
    createOscillator() { return node({ frequency: param(), start() { heard.effects++ }, stop() {} }) }
    createBufferSource() {
      const source = node({
        start(_, place) { heard.playing.push(source); source.place = place },
        stop() { heard.playing.splice(heard.playing.indexOf(source), 1) },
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
