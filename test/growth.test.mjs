import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../src/game.ts'
import { RETURNING, goalAmount, goalAt, goalDone } from '../src/goals.ts'
import {
  LEVEL_CAP, STAGES, SUMMIT, UNITS, bondPower, enemyLife, evolveCost, formation, freshGame, isKnownUnit, rebirthStones,
  shopOrder, stagePower, unitCost, unitName, unitPower,
} from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'

const restored = s => decode(encode(s, newOptions(), 1234))?.s
function progress(floor, more = {}) {
  return { ...freshGame(19), started: true, floor, reached: floor, best: floor - 1, hp: enemyLife(floor), ...more }
}
// Attack values are whole numbers, so a multiple of one may be off by half that multiple.
const times = (a, b, factor) => assert.ok(Math.abs(a - b * factor) <= factor / 2 + 1, `${a} is not ${b} × ${factor}`)

test('each stage doubles one unit for a rising price; the slime takes twice the stones', () => {
  const g = new Game(progress(30, { stones: 45 }))
  g.s.levels[1] = g.s.levels[2] = 40
  assert.equal(g.evolve(3), false, 'an ally that was never hired cannot evolve')
  g.s.met[2] = 1
  const before = [0, 1, 2].map(i => unitPower(g.s, i))
  const events = []
  g.emit = e => events.push([e.type, e.index, e.stage])
  for (let stage = 1; stage <= STAGES; stage++) {
    assert.equal(evolveCost(g.s, 1), stage)
    assert.equal(evolveCost(g.s, 0), 2)
    assert.equal(g.evolve(1), true)
    times(unitPower(g.s, 1), before[1], 2 ** stage)
  }
  assert.equal(g.s.stones, 30)
  assert.deepEqual(events, [1, 2, 3, 4, 5].map(stage => ['evolve', 1, stage]))
  assert.equal(unitPower(g.s, 2), before[2], 'nobody else changes')
  assert.equal(unitName(g.s, 1), 'コウモリ+5')
  assert.equal(unitName(g.s, 2), 'ゴブリン')
  for (let stage = 1; stage <= STAGES; stage++) assert.ok(g.evolve(0))
  assert.equal(g.s.stones, 0)
  times(unitPower(g.s, 0), before[0], 32)
  for (const i of [0, 1, 2, -1, 0.5, 99, NaN]) assert.equal(g.evolve(i), false)
  assert.deepEqual(restored(g.s), g.s)
})

test('stages past the fifth keep their price and add a tenth, so stones never run out of use', () => {
  const g = new Game(progress(30, { stones: 5 * 200 }))
  g.s.evolved[1] = STAGES
  assert.equal(stagePower(STAGES), 32)
  assert.equal(stagePower(STAGES + 1), 35.2)
  for (let n = 0; n < 200; n++) assert.ok(g.evolve(1))
  assert.equal(g.s.stones, 0)
  assert.equal(stagePower(g.s.evolved[1]), 32 * 21)
  g.s.evolved.fill(1e6)
  g.s.relics.fill(250)
  g.s.blessings.fill(100)
  for (const i of UNITS.keys()) assert.ok(Number.isFinite(unitPower(g.s, i, LEVEL_CAP)))
})

test('evolution reaches the slime through the bond of the army and gold income, but not the price of an ally', () => {
  const s = progress(60, { magic: [0, 0, 0, 0, 0, 5, 0, 0, 0, 0] })
  s.levels[2] = 50
  const bond = bondPower(s), price = unitCost(2, 50, s)
  s.evolved[2] = 2
  assert.ok(bondPower(s) > bond * 3)
  assert.equal(unitCost(2, 50, s), price)
})

test('a rebirth pays stones by depth and tower; stages, stones and the memory of every ally outlast it', () => {
  for (const [floor, stones] of [[100, 0], [101, 4], [150, 4], [151, 5], [201, 6], [501, 12], [1001, 22]]) {
    assert.equal(rebirthStones(progress(floor)), stones)
    assert.equal(rebirthStones(progress(floor), true), Math.max(4, stones))
  }
  const top = progress(SUMMIT, { summit: true, hp: 0, tower: 3, rebirths: 4, stars: 4000, familiar: 0, best: 3 * SUMMIT })
  assert.equal(rebirthStones(top), 42 * 3)
  const g = new Game(progress(151, { gold: 1e9, stones: 2, tally: 3 }))
  assert.ok(g.train(2))
  g.s.stones = 1
  assert.ok(g.evolve(2))
  assert.equal(isKnownUnit(g.s, 5), false)
  g.s.stones = 2
  let event
  g.emit = e => { event = e }
  assert.ok(g.rebirth())
  assert.equal(event.stones, 5)
  assert.equal(g.s.stones, 7)
  assert.equal(g.s.evolved[2], 1)
  assert.equal(g.s.met[2], 1)
  assert.equal(g.s.levels[2], 0)
  assert.equal(g.s.tally, 3)
  assert.equal(isKnownUnit(g.s, 2), true, 'an evolved ally stays in sight before it is hired again')
  assert.ok(g.evolve(2), 'and can evolve further in the meantime')
  assert.deepEqual(restored(g.s), g.s)
})

test('automatic hiring remembers an ally exactly like a hand-made purchase', () => {
  const g = new Game(progress(120, { gold: 1e18, rebirths: 1, stars: 20, familiar: 0, autoTrain: true }))
  g.advance(11)
  g.s.levels.forEach((level, i) => assert.equal(g.s.met[i], Number(level > 0)))
})

test('the first goals follow a new game, pay once and lead to the first evolution', () => {
  const g = new Game(freshGame(12))
  const paid = []
  g.emit = e => { if (e.type === 'goal') paid.push(e.prize) }
  assert.equal(g.claim(), false)
  for (let i = 0; i < 5; i++) g.summon()
  const gold = g.s.gold
  assert.ok(g.claim())
  assert.equal(g.s.gold, gold + 100)
  assert.equal(g.claim(), false, 'one reward per goal')
  g.s.gold = 1e6
  assert.ok(g.train(2) && g.claim())
  assert.ok(g.train(0, 10) && g.claim())
  Object.assign(g.s, { floor: 11, reached: 11, best: 10, hp: enemyLife(11), chests: 2 })
  assert.ok(g.claim())
  assert.equal(g.claim(), false, 'the chests are still closed')
  g.openAllChests()
  assert.ok(g.claim())
  assert.ok(g.cast(0) && g.claim() && g.claim())
  assert.ok(g.learn(0) && g.claim())
  assert.ok(g.bless(0) && g.claim())
  for (const i of [16, 3, 17, 4]) assert.ok(g.train(i))
  assert.ok(g.claim())
  assert.equal(g.s.stones, 1)
  assert.equal(goalAt(g.s.goal).place, 'evolve')
  assert.ok(g.evolve(1) && g.claim())
  assert.equal(g.s.chests, 2)
  assert.deepEqual(paid, ['gold', 'gold', 'gem', 'gem', 'gem', 'gem', 'gem', 'gem', 'chest', 'stone', 'chest'])
  assert.deepEqual(restored(g.s), g.s)
})

test('after the first goals ten more repeat for good, count from their start and stay within reach', () => {
  const start = RETURNING + 3
  for (let n = 0; n < 5000; n++) {
    const goal = goalAt(n)
    assert.ok(goal.text.length <= 11 && goal.need >= 1 && goal.need <= 300)
    assert.equal(!goal.deed, !!goal.have)
    if (n >= start) assert.ok(goal.deed)
  }
  const cycle = Array.from({ length: 10 }, (_, k) => goalAt(start + k))
  assert.equal(cycle.filter(g => g.prize === 'stone').length, 1)
  assert.equal(cycle.filter(g => g.prize === 'chest').length, 1)
  assert.ok(goalAt(start + 10).need > goalAt(start).need)
  // Whoever is stuck in front of a boss can finish the whole round on the floors right below it.
  const g = new Game(progress(50, { goal: start, gold: 0, levels: UNITS.map(u => !u.stars && u.hire < 4e5 ? 42 : 0) }))
  const army = shopOrder(g.s).filter(i => g.s.levels[i])
  let seconds = 0
  for (; g.s.goal < start + 10 && seconds < 3600; seconds++) {
    g.summon()
    g.cast(0)
    g.cast(1)
    for (const i of army) g.train(i)
    g.claim()
    for (let i = 0; i < 4; i++) {
      if (g.s.floor === 50) g.moveFloor(46)
      g.advance(0.25)
    }
    assert.ok(goalDone(g.s) <= goalAt(g.s.goal).need)
  }
  assert.ok(seconds < 1500, `goal ${g.s.goal - start} after ${seconds} seconds`)
  assert.equal(g.s.reached, 50)
  assert.equal(g.s.stones, 1)
  assert.equal(g.s.chests, 1)
})

test('gem rewards follow the best floor ever reached, whatever the current floor is', () => {
  const s = progress(5, { goal: RETURNING + 3, best: 1000, rebirths: 1, stars: 200, familiar: 0 })
  assert.equal(goalAmount(s), 200)
  assert.equal(goalAmount({ ...s, best: 30 }), 1)
  assert.equal(goalAmount({ ...s, goal: RETURNING }), 1)
})

test('saves from before evolution start with the stones, allies and goal they have earned', () => {
  const added = ['stones', 'evolved', 'met', 'goal', 'tally', 'laps', 'raids', 'morale', 'woundHp', 'woundTime', 'golden']
  const older = s => {
    const copy = structuredClone(s)
    for (const key of added) delete copy[key]
    return restored(copy)
  }
  const fresh = older(freshGame(3))
  assert.deepEqual(fresh, freshGame(3))
  const first = older(progress(61, { levels: UNITS.map((_, i) => i < 7 ? 30 : 0) }))
  assert.equal(first.stones, 0)
  assert.equal(first.goal, RETURNING)
  assert.deepEqual(first.met, UNITS.map((_, i) => Number(i < 7)))
  assert.ok(new Game(first).claim(), 'the first stone is waiting')
  // One rebirth at 100, one at 150 and one at 210 floors.
  const veteran = older(progress(41, { rebirths: 3, stars: 20 + 30 + 42, familiar: 0, best: 210, earned: 3e12 }))
  assert.equal(veteran.stones, 4 + 5 + 6)
  assert.equal(veteran.met[10], 1)
  assert.equal(veteran.met[12], 0)
  assert.equal(veteran.met[20], 0)
  assert.deepEqual(restored(veteran), veteran)
  // The squads of an unpublished version are dropped, together with an enemy that only existed there.
  const odd = older(progress(61, { tactics: { xp: [] }, hp: enemyLife(61) * 3 }))
  assert.equal(odd.hp, enemyLife(61))
  assert.equal('tactics' in odd, false)
})

test('impossible stones, stages and goals cannot enter the game', () => {
  const s = progress(41, { stones: 3, goal: 15, tally: 2 })
  assert.deepEqual(restored(s), s)
  for (const patch of [
    { stones: -1 }, { stones: 0.5 }, { stones: undefined }, { evolved: [] }, { evolved: UNITS.map(() => -1) },
    { met: UNITS.map(() => 2) }, { met: undefined }, { goal: -1 }, { goal: 1.5 }, { tally: 31 }, { tally: undefined },
  ]) assert.equal(restored({ ...s, ...patch }), undefined, JSON.stringify(patch))
  assert.equal(formation(41).length > s.target, true)
})
