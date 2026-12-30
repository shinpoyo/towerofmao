import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../src/game.ts'
import { RETURNING, guided, tasks } from '../src/goals.ts'
import {
  EVOLVE_COSTS, LATE_EVOLVE_STEP, STAGES, STAGE_CAP, STAGE_MULT, STONE_TO_GEMS, UNITS, bondPower, enemyLife, evolveCost,
  formation, freshGame, isKnownUnit, levelCap, rebirthGems, stagePower, unitCost, unitName, unitPower,
} from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'

const restored = s => decode(encode(s, newOptions(), 1234))?.s
function progress(floor, more = {}) {
  return { ...freshGame(19), started: true, floor, reached: floor, best: floor - 1, hp: enemyLife(floor), ...more }
}
// Attack values are whole numbers, so a multiple of one may be off by half that multiple.
const times = (a, b, factor) => assert.ok(Math.abs(a - b * factor) <= factor / 2 + 1, `${a} is not ${b} × ${factor}`)

test('each stage multiplies one unit for rising gem prices; the slime takes twice as many', () => {
  const oneUnit = EVOLVE_COSTS.reduce((a, b) => a + b, 0)
  const g = new Game(progress(30, { gems: oneUnit * 3 }))
  g.s.levels[1] = g.s.levels[2] = 40
  assert.equal(g.evolve(3), false, 'an ally that was never hired cannot evolve')
  g.s.met[2] = 1
  const before = [0, 1, 2].map(i => unitPower(g.s, i))
  const events = []
  g.emit = e => events.push([e.type, e.index, e.stage])
  for (let stage = 1; stage <= STAGES; stage++) {
    assert.equal(evolveCost(g.s, 1), EVOLVE_COSTS[stage - 1])
    assert.equal(evolveCost(g.s, 0), EVOLVE_COSTS[0] * 2)
    assert.equal(g.evolve(1), true)
    times(unitPower(g.s, 1), before[1], STAGE_MULT ** stage)
  }
  assert.equal(g.s.gems, oneUnit * 2)
  assert.deepEqual(events, [1, 2, 3, 4, 5].map(stage => ['evolve', 1, stage]))
  assert.equal(unitPower(g.s, 2), before[2], 'nobody else changes')
  assert.equal(unitName(g.s, 1), 'コウモリ+5')
  assert.equal(unitName(g.s, 2), 'ゴブリン')
  for (let stage = 1; stage <= STAGES; stage++) {
    assert.equal(evolveCost(g.s, 0), EVOLVE_COSTS[stage - 1] * 2)
    assert.ok(g.evolve(0))
  }
  assert.equal(g.s.gems, 0)
  times(unitPower(g.s, 0), before[0], STAGE_MULT ** STAGES)
  for (const i of [0, 1, 2, -1, 0.5, 99, NaN]) assert.equal(g.evolve(i), false)
  assert.deepEqual(restored(g.s), g.s)
})

test('stages past the fifth scale quadratically in gems and add a tenth, staying finite up to the cap', () => {
  const lateCost = n => EVOLVE_COSTS[STAGES - 1] + LATE_EVOLVE_STEP * n * n
  const total = Array.from({ length: 40 }, (_, k) => lateCost(k + 1)).reduce((a, b) => a + b, 0)
  const g = new Game(progress(30, { gems: total }))
  g.s.evolved[1] = STAGES
  const fifth = STAGE_MULT ** STAGES
  assert.equal(evolveCost(g.s, 1), lateCost(1))
  assert.ok(Math.abs(stagePower(STAGES) - fifth) < 1e-9)
  assert.ok(Math.abs(stagePower(STAGES + 1) - fifth * 1.1) < 1e-9)
  for (let n = 0; n < 40; n++) {
    assert.equal(evolveCost(g.s, 1), lateCost(n + 1))
    assert.ok(g.evolve(1))
  }
  assert.equal(g.s.gems, 0)
  assert.ok(Math.abs(stagePower(g.s.evolved[1]) - fifth * 5) < 1e-9)
  g.s.evolved.fill(STAGE_CAP - 1)
  g.s.met.fill(1)
  for (const i of UNITS.keys()) assert.ok(Number.isSafeInteger(evolveCost(g.s, i)))
  g.s.evolved.fill(STAGE_CAP)
  assert.equal(evolveCost(g.s, 1), 0)
  g.s.relics.fill(250)
  g.s.blessings.fill(100)
  for (const i of UNITS.keys()) assert.ok(Number.isFinite(unitPower(g.s, i, levelCap(i))))
})

test('evolution reaches the slime through the bond of the army and gold income, but not the price of an ally', () => {
  const s = progress(60, { magic: [0, 0, 0, 0, 0, 5, 0, 0, 0, 0] })
  s.levels[2] = 50
  const bond = bondPower(s), price = unitCost(2, 50, s)
  s.evolved[2] = 2
  assert.ok(bondPower(s) > bond * 2)
  assert.equal(unitCost(2, 50, s), price)
})

test('a rebirth pays one shared currency (gems); stages, gems and the memory of every ally outlast it', () => {
  const g = new Game(progress(151, { gold: 1e16, gems: 25, tally: 3 }))
  assert.ok(g.train(2))
  assert.ok(g.evolve(2))
  assert.ok(g.train(14))
  assert.ok(g.evolve(14))
  assert.equal(g.s.gems, 5)
  assert.equal(isKnownUnit(g.s, 5), false)
  const expected = rebirthGems(g.s)
  let event
  g.emit = e => { event = e }
  assert.ok(g.rebirth())
  assert.equal(event.gems, expected)
  assert.equal('stones' in event, false)
  assert.equal('stones' in g.s, false)
  assert.equal(g.s.gems, 5 + expected)
  assert.equal(g.s.evolved[2], 1)
  assert.equal(g.s.evolved[14], 1)
  assert.equal(g.s.met[2], 1)
  assert.equal(g.s.met[14], 1)
  assert.equal(g.s.levels[2], 0)
  assert.equal(g.s.levels[14], 0)
  assert.equal(g.s.tally, 3)
  assert.equal(isKnownUnit(g.s, 2), true, 'the immediate next hireable ally is visible')
  assert.equal(isKnownUnit(g.s, 14), false, 'an evolved future ally stays a silhouette until it becomes next to hire')
  assert.ok(g.evolve(14), 'and can still evolve from the evolution screen with the rebirth gems')
  assert.deepEqual(restored(g.s), g.s)
})

test('automatic hiring remembers an ally exactly like a hand-made purchase', () => {
  const g = new Game(progress(120, { gold: 1e18, rebirths: 1, familiar: 0, autoTrain: true }))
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
  assert.ok(g.cast(0) && g.claim() && g.claim())
  assert.equal(g.claim(), false, 'the chests are still closed')
  g.openAllChests()
  assert.ok(g.claim())
  assert.ok(g.learn(0) && g.claim())
  assert.ok(g.bless(0) && g.claim())
  const beforeHire = g.s.gems
  for (const i of [16, 3, 17, 4]) assert.ok(g.train(i))
  assert.ok(g.claim())
  assert.equal(g.s.gems, beforeHire + EVOLVE_COSTS[0])
  assert.equal(tasks(g.s)[0].place, 'evolve')
  assert.ok(guided(g.s))
  assert.ok(g.evolve(1) && g.claim())
  assert.equal(guided(g.s), false, 'from here on every day brings its own quests')
  assert.equal(g.s.gems, beforeHire)
  assert.equal(g.s.chests, 2)
  assert.deepEqual(paid, ['gold', 'gold', 'gem', 'gem', 'gem', 'gem', 'gem', 'gem', 'chest', 'gem', 'chest'])
  assert.deepEqual(restored(g.s), g.s)
})

test('legacy saves with evolution stones or from before evolution convert into gems once', () => {
  const withStones = { ...progress(120, { gems: 40, rebirths: 1, stars: 20, familiar: 0, pals: undefined }), stones: 4 }
  const converted = restored(withStones)
  assert.equal('stones' in converted, false)
  assert.equal(converted.gems, 40 + 4 * STONE_TO_GEMS)
  assert.deepEqual(restored(converted), converted, 'migrated saves never convert stones twice')

  const added = [
    'evolved', 'met', 'goal', 'tally', 'laps', 'raids', 'morale', 'woundHp', 'woundTime', 'golden',
    'slain', 'called', 'sent', 'news', 'gilded', 'skies', 'day', 'daily', 'trophies', 'pals',
  ]
  const older = s => {
    const copy = structuredClone(s)
    for (const key of added) delete copy[key]
    return restored(copy)
  }
  const fresh = older(freshGame(3))
  assert.deepEqual(fresh, freshGame(3))
  const first = older(progress(61, { levels: UNITS.map((_, i) => i < 7 ? 30 : 0) }))
  assert.equal(first.gems, 0)
  assert.equal(first.goal, RETURNING)
  assert.deepEqual(first.met, UNITS.map((_, i) => Number(i < 7)))
  assert.ok(new Game(first).claim(), 'the first evolution gems are waiting')
  assert.equal(first.gems, EVOLVE_COSTS[0])
  // One rebirth at 100, one at 150 and one at 210 floors.
  const veteran = older(progress(41, { rebirths: 3, stars: 20 + 30 + 42, familiar: 0, best: 210, earned: 3e12, gems: 12 }))
  assert.equal('stars' in veteran, false)
  assert.equal(veteran.gems, 12 + (4 + 5 + 6) * STONE_TO_GEMS)
  assert.equal(veteran.met[10], 1)
  assert.equal(veteran.met[12], 0)
  assert.equal(veteran.met[20], 0)
  assert.deepEqual(restored(veteran), veteran)
  // The squads of an unpublished version are dropped, together with an enemy that only existed there.
  const odd = older(progress(61, { tactics: { xp: [] }, hp: enemyLife(61) * 3 }))
  assert.equal(odd.hp, enemyLife(61))
  assert.equal('tactics' in odd, false)
})

test('the last three allies became far cheaper, and whoever had one already keeps its strength', () => {
  // Attack values of the version with the old prices.
  for (const [i, level, attack] of [
    [29, 1, 9.58e29], [29, 10, 3.13e30], [29, 25, 2.99e31], [30, 1, 8.08e36], [30, 10, 2.52e37], [31, 1, 7.82e43], [31, 25, 2.29e45],
  ]) {
    const s = freshGame(8)
    s.levels[28] = 40
    s.levels[i] = level
    s.met = s.levels.map(l => Number(l > 0))
    const old = JSON.parse(encode(s, newOptions(), 1234))
    delete old.prices
    const kept = decode(JSON.stringify(old)).s
    assert.ok(kept.levels[i] > level)
    assert.ok(unitPower(kept, i) >= attack && unitPower(kept, i) < attack * 1.2, `${UNITS[i].name} Lv.${level}`)
    assert.deepEqual({ ...kept, levels: 0 }, { ...s, levels: 0 })
    assert.deepEqual(kept.levels.with(i, level), s.levels, 'nobody else changes')
    assert.deepEqual(restored(kept), kept, 'and it happens once')
  }
})

test('nobody is weaker now that breakthroughs come every fifty levels; it takes a few levels at most', () => {
  // Attack values of the version where only the levels 100, 250, 500, 1,000 and so on were breakthroughs.
  for (const [i, level, attack, after] of [
    [1, 100, 0, 100], [1, 149, 7.278e11, 150], [1, 250, 7.686e18, 250], [1, 299, 1.228e22, 300], [1, 355, 5.625e25, 355], [1, 499, 1.46e35, 499],
    [15, 131, 2.574e28, 133], [0, 299, 1.7e22, 300], [2, 740, 6.394e51, 740], [1, 3040, 5.335e203, 3045],
  ]) {
    const s = freshGame(8)
    s.levels[i] = level
    s.met = s.levels.map(l => Number(l > 0))
    const old = { ...JSON.parse(encode(s, newOptions(), 1234)), prices: 2 }
    const kept = decode(JSON.stringify(old)).s
    assert.equal(kept.levels[i], after, `${UNITS[i].name} Lv.${level}`)
    assert.ok(unitPower(kept, i) >= attack * .999)
    assert.deepEqual(kept.levels.with(i, level), s.levels, 'nobody else changes')
    assert.deepEqual(restored(kept), kept, 'and it happens once')
  }
})

test('games from before the allies of the high floors get room for them, and nothing else changes', () => {
  const s = progress(421, { gold: 1e38, gems: 77, rebirths: 9, autoTrain: true })
  UNITS.forEach((_, i) => { if (i < 32) [s.levels[i], s.met[i], s.evolved[i], s.sent[i]] = [90 - i, 1, i % 4, 10 * i] })
  const old = { ...JSON.parse(encode(s, newOptions(), 1234)), prices: 2 }
  for (const key of ['levels', 'met', 'evolved', 'sent']) old.s[key].length = 32
  const kept = decode(JSON.stringify(old)).s
  assert.deepEqual(kept, s)
  assert.equal(isKnownUnit(kept, 32), true, 'the next ally comes into sight')
  assert.equal(isKnownUnit(kept, 33), false)
  assert.deepEqual(restored(kept), kept)
  for (const key of ['levels', 'met', 'evolved']) {
    const odd = structuredClone(old)
    odd.s[key].length = 31
    assert.equal(decode(JSON.stringify(odd)), null, key)
  }
})

test('impossible legacy stones, stages and goals cannot enter the game', () => {
  const s = progress(41, { gems: 30, goal: 4, tally: 1 })
  assert.deepEqual(restored(s), s)
  for (const patch of [
    { stones: -1 }, { stones: 0.5 }, { stones: Infinity }, { evolved: [] }, { evolved: UNITS.map(() => -1) },
    { met: UNITS.map(() => 2) }, { met: undefined }, { goal: -1 }, { goal: 1.5 }, { tally: 2 }, { tally: undefined },
  ]) assert.equal(restored({ ...s, ...patch }), undefined, JSON.stringify(patch))
  assert.equal(formation(41).length > s.target, true)
})
