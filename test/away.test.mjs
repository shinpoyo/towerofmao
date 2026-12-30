import assert from 'node:assert/strict'
import test from 'node:test'
import { Absence } from '../src/away.ts'
import { Game } from '../src/game.ts'
import { DEEP, OFFLINE_CAP, RELICS, enemyLife, freshGame, offlineReward } from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'

const NOON = 1.8e12, HOUR = 3600
const army = (more = {}) => new Game({
  ...freshGame(33), started: true, floor: 40, reached: 40, best: 39, hp: enemyLife(40), rebirths: 1, autoTrain: true,
  levels: freshGame().levels.map((_, i) => i < 7 ? 25 : 0), gold: 5e4, ...more,
})
// The device clock stands still until a test moves it on.
const clock = t => {
  t.mock.timers.enable({ apis: ['Date'], now: NOON })
  return seconds => t.mock.timers.tick(seconds * 1000)
}

test('while the game is not open the army climbs no floor: the held ones pay some gold, for eight hours at most', t => {
  const pass = clock(t), absence = new Absence(), game = army(), watched = army()
  watched.advance(1500)
  assert.ok(watched.s.reached > 40, 'on the screen this very army climbs on')
  for (const [hours, paid, full] of [[1 / 60, 1 / 60, false], [1, 1, false], [8, 8, false], [30, 8, true]]) {
    const before = structuredClone(game.s), gold = offlineReward(game.s, paid * HOUR), events = []
    assert.ok(gold > 0)
    game.emit = e => events.push(e)
    pass(hours * HOUR)
    assert.deepEqual(absence.settle(game), { seconds: paid * HOUR, full, gold })
    assert.deepEqual(game.s, { ...before, gold: before.gold + gold, earned: before.earned + gold })
    assert.deepEqual([absence.gap, events], [0, []])
  }
  // The first hour pays no more than the ones after it.
  assert.ok(Math.abs(offlineReward(game.s, HOUR) * 8 - offlineReward(game.s, 8 * HOUR)) <= 8)
})

test('the battle goes on exactly where it stood', t => {
  const pass = clock(t), absence = new Absence(), left = army({ autoTrain: false }), stayed = army({ autoTrain: false })
  for (const game of [left, stayed]) game.advance(47.3)
  absence.keepUp()
  assert.ok(left.army.length && left.s.hp < enemyLife(left.s.floor, left.s.target), 'in the middle of a fight')
  pass(5 * HOUR)
  const { gold } = absence.settle(left)
  assert.deepEqual(left.army, stayed.army)
  for (const game of [left, stayed]) game.advance(600)
  assert.deepEqual(left.s, { ...stayed.s, gold: left.s.gold, earned: left.s.earned })
  assert.ok(Math.abs(left.s.gold - stayed.s.gold - gold) <= 1e-9 * left.s.gold)
})

test('spells wear off and rest while nobody looks on, and none starts again', t => {
  const pass = clock(t), absence = new Absence()
  const game = army({ relics: RELICS.map((_, i) => i === DEEP.watch ? 10 : 0) }), events = []
  assert.ok(game.cast(0) && game.cast(1))
  const { cooldown } = structuredClone(game.s)
  game.emit = e => events.push(e)
  game.random = () => 0
  pass(100)
  absence.settle(game)
  assert.deepEqual([game.s.active, game.s.cooldown, events], [[0, 0], cooldown.map(c => c - 100), []])
})

test('a save goes on from its own moment, and no time is paid twice', t => {
  const pass = clock(t), absence = new Absence(), game = army()
  const reopen = raw => {
    const { s, saved } = decode(raw), later = new Absence()
    later.moment = saved
    return [new Game(s), later]
  }
  // Closed at noon, opened two hours later, closed at once and opened again.
  const closed = encode(game.s, newOptions(), absence.moment)
  pass(2 * HOUR)
  const [opened, second] = reopen(closed), { gold, seconds } = second.settle(opened)
  assert.equal(seconds, 2 * HOUR)
  assert.equal(opened.s.gold, game.s.gold + gold)
  const [again, third] = reopen(encode(opened.s, newOptions(), second.moment))
  assert.deepEqual(third.settle(again), { seconds: 0, full: false, gold: 0 })
  assert.deepEqual(again.s, opened.s)
})

test('a clock set back and a tower without a battle pay nothing', t => {
  const pass = clock(t), absence = new Absence(), game = army(), before = structuredClone(game.s)
  absence.moment = NOON + 9e6
  assert.deepEqual(absence.settle(game), { seconds: 0, full: false, gold: 0 })
  assert.equal(absence.moment, NOON, 'the new clock counts from now on')
  assert.deepEqual(game.s, before)
  for (const quiet of [new Game(freshGame(3)), army({ summit: true })]) {
    const untouched = structuredClone(quiet.s)
    absence.keepUp()
    pass(HOUR)
    assert.equal(absence.settle(quiet).gold, 0)
    assert.deepEqual(quiet.s, untouched)
  }
})
