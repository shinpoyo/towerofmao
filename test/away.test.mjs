import assert from 'node:assert/strict'
import test from 'node:test'
import { Absence } from '../src/away.ts'
import { Game } from '../src/game.ts'
import { AWAY_BATTLE, OFFLINE_CAP, enemyLife, freshGame, timeAway } from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'

const NOON = 1.8e12
const army = (more = {}) => new Game({
  ...freshGame(33), started: true, floor: 40, reached: 40, best: 39, hp: enemyLife(40), rebirths: 1, autoTrain: true,
  levels: freshGame().levels.map((_, i) => i < 7 ? 25 : 0), gold: 5e4, ...more,
})
// The device clock stands still until a test moves it on. Time for the catching up itself is real.
const clock = t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOON })
  return seconds => t.mock.timers.tick(seconds * 1000)
}
function settle(absence, game) {
  let turns = 1
  while (!absence.catchUp(game, 20)) turns++
  return turns
}

test('an absence is an hour of battle followed by rest, eight hours in all', () => {
  assert.deepEqual(timeAway(90), { battle: 90, rest: 0, full: false })
  assert.deepEqual(timeAway(AWAY_BATTLE + 50), { battle: AWAY_BATTLE, rest: 50, full: false })
  assert.deepEqual(timeAway(OFFLINE_CAP * 3), { battle: AWAY_BATTLE, rest: OFFLINE_CAP - AWAY_BATTLE, full: true })
  for (const broken of [0, -5, NaN]) assert.deepEqual(timeAway(broken), { battle: 0, rest: 0, full: false })
})

test('while nobody watches the army fights exactly as it would have on screen, without a sound', t => {
  const pass = clock(t), watched = army(), alone = army(), absence = new Absence(), events = []
  const listen = e => events.push(e)
  alone.emit = listen
  absence.begin(alone)
  pass(1500)
  absence.elapse()
  settle(absence, alone)
  watched.advance(1500)
  assert.ok(watched.s.reached > 40, 'an army of this strength climbs on')
  assert.deepEqual(alone.s, watched.s)
  assert.deepEqual(events, [])
  assert.equal(alone.emit, listen, 'whatever happens from now on is seen again')
  assert.equal(absence.moment, NOON + 1500e3)
})

test('after an hour only the held floors pay, and the report adds everything up', t => {
  const pass = clock(t), game = army(), same = army(), absence = new Absence()
  const { earned, chests } = same.s
  absence.begin(game)
  pass(3 * 3600)
  absence.elapse()
  settle(absence, game)
  same.advance(3600)
  same.offline(2 * 3600)
  assert.deepEqual(game.s, same.s)
  assert.deepEqual(absence.report(game), {
    seconds: 3 * 3600, full: false, from: 40, to: same.s.reached, gold: same.s.earned - earned, chests: same.s.chests - chests,
  })
  // A whole night in the background, one minute at a time, is played to the end. A page that slept is not.
  absence.begin(game)
  for (let minute = 0; minute < 90; minute++) {
    pass(60)
    absence.elapse()
    settle(absence, game)
    same.advance(60)
  }
  assert.deepEqual(game.s, same.s)
  assert.equal(absence.report(game).seconds, 90 * 60)
  pass(20 * 3600)
  absence.elapse()
  assert.deepEqual([absence.report(game).seconds, absence.report(game).full], [90 * 60 + OFFLINE_CAP, true])
})

test('a page closed in the middle of catching up goes on from the same moment', t => {
  clock(t)
  const game = army(), absence = new Absence()
  absence.begin(game, NOON - 3600e3)
  absence.elapse()
  assert.equal(absence.moment, NOON - 3600e3, 'nothing has been played yet')
  assert.equal(absence.catchUp(game, 3), false)
  const { s, saved } = decode(encode(game.s, newOptions(), absence.moment))
  assert.ok(Math.abs(saved - (NOON - 3600e3 + s.seconds * 1000)) < 100)
  const reopened = new Game(s), later = new Absence()
  later.begin(reopened, saved)
  later.elapse()
  settle(later, reopened)
  assert.ok(Math.abs(reopened.s.seconds - 3600) < .1)
  assert.equal(later.moment, NOON)
})

test('a new beginning cancels what is owed; a clock set back and a tower without a battle owe nothing', t => {
  const pass = clock(t), game = army(), absence = new Absence()
  absence.begin(game)
  pass(3000)
  absence.elapse()
  absence.begin(game)
  const before = structuredClone(game.s)
  assert.equal(absence.catchUp(game, 20), true)
  assert.deepEqual(game.s, before)
  absence.begin(game, NOON + 9e6)
  assert.ok(absence.gap < 0)
  absence.elapse()
  assert.equal(absence.catchUp(game, 20), true)
  assert.deepEqual(game.s, before)
  assert.equal(absence.gap, 0)
  const fresh = new Game(freshGame(3)), untouched = structuredClone(fresh.s)
  absence.begin(fresh, NOON - 5e6)
  absence.elapse()
  settle(absence, fresh)
  assert.deepEqual(fresh.s, untouched)
})
