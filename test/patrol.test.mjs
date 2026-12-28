import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../src/game.ts'
import {
  GOLDEN_CHANCE, GOLDEN_GOLD, GOLDEN_LIFE, MORALE_CAP, MORALE_PCT, RAID_GOLD, RAID_LAPS, SUMMIT, TICK, UNITS, bounty,
  enemyLife, floorAbove, floorBelow, formation, freshGame, opponentLife, opponents, raidFloor, raiding,
} from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'

const restored = s => decode(encode(s, newOptions(), 1234))?.s
function atBoss(hp = enemyLife(50)) {
  return { ...freshGame(53), floor: 50, reached: 50, best: 49, hp, bossSeconds: 32, started: true }
}

test('going several floors down and reloading keeps the wounds of the boss and the clock of its bonus', () => {
  const hp = Math.ceil(enemyLife(50) / 4)
  const game = new Game(atBoss(hp))
  assert.ok(game.moveFloor(49))
  game.advance(3)
  assert.ok(game.moveFloor(45))
  const resumed = new Game(restored(game.s))
  assert.equal(resumed.s.woundHp, hp)
  assert.equal(resumed.s.woundTime, 32)
  assert.ok(resumed.moveFloor(50))
  assert.equal(resumed.s.hp, hp)
  assert.equal(resumed.s.bossSeconds, 32)
  assert.equal(resumed.s.woundHp, 0)
  assert.equal(resumed.s.woundTime, 0)
  assert.deepEqual(restored(resumed.s), resumed.s)
})

test('every floor can be walked to one step at a time, down to the first and up to the frontier', () => {
  const g = new Game({ ...freshGame(7), floor: 53, reached: 53, best: 52, hp: enemyLife(53), started: true })
  const steps = next => {
    const floors = []
    while (g.moveFloor(next())) floors.push(g.s.floor)
    return floors
  }
  // Only the floors of beaten bosses are left out. There is nobody left to fight.
  const free = Array.from({ length: 52 }, (_, i) => i + 1).filter(floor => floor % 10)
  assert.deepEqual(steps(() => floorBelow(g.s.floor)), free.toReversed())
  assert.deepEqual(steps(() => floorAbove(g.s)), [...free.slice(1), 53])
  // The boss that still blocks the way is the last step up.
  const blocked = new Game({ ...atBoss(), laps: RAID_LAPS })
  assert.ok(blocked.moveFloor(49))
  assert.equal(floorAbove(blocked.s), 50)
  assert.ok(raiding(blocked.s), 'a strong enemy that is due waits on whichever lower floor comes next')
})

test('below the frontier the army climbs one floor after each victory, back to the wounded boss', () => {
  const s = atBoss(700)
  s.levels[1] = 200
  const g = new Game(s)
  assert.ok(g.moveFloor(37))
  const cleared = [], met = []
  let gold = 0
  g.emit = e => {
    if (e.type === 'defeat') gold += e.value
    if (e.type !== 'floor') return
    cleared.push(e.floor)
    met.push(s.floor)
    assert.equal(e.revisit, true)
    assert.equal(e.chest, false)
    assert.equal(e.gems, 0)
    assert.equal(s.target, 0)
    assert.equal(s.hp, s.floor === 50 ? 700 : opponentLife(s))
    assert.deepEqual(restored(s), s)
  }
  for (let i = 0; i < 3000 && s.floor < 50; i++) g.advance(TICK)
  assert.deepEqual(cleared, [37, 38, 39, 41, 42, 43, 44, 45, 46, 47, 48, 49])
  assert.deepEqual(met, [38, 39, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50])
  assert.deepEqual([s.hp, s.bossSeconds, s.woundHp, s.woundTime], [700, 32, 0, 0], 'the boss is as it was left')
  assert.ok(gold > 0 && s.gold >= gold)
  assert.deepEqual([s.gems, s.chests, s.best, s.reached], [0, 0, 49, 50])
})

test('a strong enemy follows three lower floors, in sight from the floor before, and never mints extra boss rewards', () => {
  const s = atBoss(1)
  s.levels[1] = 200
  const g = new Game(s)
  assert.ok(g.moveFloor(31))
  const encounters = [], victories = [], rewards = [], places = []
  let ahead = 0
  g.emit = e => {
    if (e.type === 'defeat' && raiding(s)) rewards.push([s.floor, e.value])
    if (e.type === 'floor' && s.laps === RAID_LAPS - 1) {
      ahead = raidFloor(s)
      assert.equal(ahead, floorAbove(s))
      assert.equal(opponents(s, ahead).length, 1)
      assert.ok(!raiding(s))
    }
    if (e.type !== 'raid') return
    assert.deepEqual(restored(s), s)
    if (e.won) {
      victories.push(e.gained)
      assert.equal(e.floor, places.at(-1))
      assert.equal(s.laps, 0)
      assert.equal(s.raids, victories.length)
      assert.equal(s.morale, Math.min(victories.length, MORALE_CAP))
    } else {
      assert.equal(e.floor, s.floor)
      assert.equal(s.floor, ahead, 'it stands where it was seen')
      assert.equal(s.laps, RAID_LAPS)
      assert.equal(raiding(s), true)
      assert.equal(opponents(s).length, 1)
      places.push(s.floor)
      encounters.push(opponents(s)[0])
      assert.equal(s.hp, opponentLife(s))
      assert.ok(s.hp > enemyLife(s.floor, 0))
    }
  }
  for (let i = 0; i < 6000 && victories.length < 4; i++) g.advance(TICK)
  assert.deepEqual(places, [34, 38, 43, 47])
  assert.deepEqual(victories, [true, true, true, false])
  assert.equal(new Set(encounters).size, 4)
  assert.deepEqual(rewards, places.map(floor => [floor, Math.ceil(bounty(floor) * RAID_GOLD)]))
  assert.equal(s.gems, 0)
  assert.equal(s.chests, 0)
  assert.equal(s.best, 49)
  assert.equal(s.floor, 48)
  assert.ok(g.moveFloor(50))
  assert.equal(s.hp, 1)
  g.advance(5)
  assert.ok(s.reached > 50)
  assert.equal(s.gems, 1, 'returning cannot reset the bonus timer')
  assert.equal(s.chests, 1)
  assert.equal(s.morale, 0)
})

test('floors cleared on short trips add up, and the frontier itself never meets a strong enemy', () => {
  const s = atBoss()
  s.levels[1] = 200
  const g = new Game(s)
  const climb = () => {
    for (let i = 0; i < 30 * 600 && s.floor < s.reached; i++) g.advance(TICK)
    assert.equal(s.floor, 50)
    assert.ok(!raiding(s) && raidFloor(s) === 0)
    assert.equal(opponents(s).length, 1)
    assert.deepEqual(restored(s), s, 'the count survives a reload at the boss')
  }
  for (const [down, laps, raids] of [[49, 1, 0], [48, 3, 0], [49, 0, 1], [47, 3, 1]]) {
    assert.ok(g.moveFloor(down))
    assert.deepEqual(restored(s), s)
    climb()
    assert.deepEqual([s.laps, s.raids], [laps, raids])
  }
})

test('morale helps against the undefeated boss only, not on the floors below or ordinary ones', () => {
  function firstStrike(floor, reached, morale) {
    const s = { ...atBoss(), floor, reached, hp: enemyLife(floor), best: reached - 1, morale }
    s.levels[1] = 32
    const g = new Game(s)
    let damage
    g.emit = e => { if (e.type === 'hit') damage ??= e.value }
    g.advance(4)
    assert.ok(damage > 0)
    return damage
  }
  for (const [floor, reached] of [[40, 50], [49, 50], [49, 49], [50, 50]]) {
    const ratio = floor === 50 ? 1 + MORALE_PCT * MORALE_CAP / 100 : 1
    assert.ok(Math.abs(firstStrike(floor, reached, MORALE_CAP) - firstStrike(floor, reached, 0) * ratio) <= 1)
  }
})

test('golden enemies turn up now and then, take twice the work, pay six times and never answer to a changed floor', () => {
  const s = { ...freshGame(8), floor: 23, reached: 30, best: 29, hp: enemyLife(23), started: true }
  s.levels[1] = 150
  const g = new Game(s)
  let squads = 0, golden = 0
  g.emit = e => {
    if (e.type === 'floor' && s.floor < s.reached && !raiding(s)) squads++
    if (e.type === 'defeat' && !raiding(s) && e.floor < s.reached) {
      const each = bounty(e.floor) / formation(e.floor).length * (e.floor % 5 ? 1 : 2)
      assert.equal(e.value, Math.ceil(e.golden ? each * GOLDEN_GOLD : each))
      if (e.golden) golden++
    }
    if (e.type === 'golden') {
      assert.deepEqual(restored(s), s)
      assert.equal(opponentLife({ ...s, target: s.golden }), enemyLife(s.floor, s.golden) * GOLDEN_LIFE)
    }
  }
  for (let i = 0; i < 3600 * 4; i++) {
    g.advance(0.25)
    if (s.floor > 27) {
      g.moveFloor(21)
      assert.equal(s.golden, -1)
    }
  }
  assert.ok(squads > 600, `${squads} floors`)
  const expected = squads * GOLDEN_CHANCE
  assert.ok(golden > expected * 0.5 && golden < expected * 1.6, `${golden} of ${Math.round(expected)} expected`)
  for (let n = 0; n < 400; n++) {
    g.moveFloor(n % 2 ? 23 : 22)
    assert.equal(s.golden, -1)
  }
})

test('impossible farming states cannot replace a good save', () => {
  const g = new Game(atBoss())
  g.moveFloor(49)
  for (const patch of [
    { laps: RAID_LAPS + 1 }, { morale: MORALE_CAP + 1 }, { woundHp: enemyLife(50) + 1 }, { woundTime: -1 }, { woundHp: 0 },
    { raids: 0.5 }, { golden: 3 }, { golden: -2 }, { golden: undefined },
  ]) assert.equal(restored({ ...g.s, ...patch }), undefined, JSON.stringify(patch))
  assert.equal(restored({ ...g.s, laps: RAID_LAPS, target: 1 }), undefined)
  assert.equal(restored({ ...g.s, laps: RAID_LAPS, golden: 0, hp: 1 }), undefined, 'a strong enemy is never golden')
  g.moveFloor(50)
  assert.equal(restored({ ...g.s, golden: 0 }), undefined)
  assert.equal(restored({ ...g.s, laps: RAID_LAPS, hp: enemyLife(50) + 1 }), undefined)
})

test('a save from the version that repeated floors goes on climbing, even from the floor of a beaten boss', () => {
  for (const [floor, laps, next] of [[47, 2, 48], [49, RAID_LAPS, 50], [40, 0, 41]]) {
    const old = { ...atBoss(), floor, laps, woundHp: 900, woundTime: 12, bossSeconds: 0 }
    old.hp = opponentLife(old)
    old.levels[1] = 200
    const s = restored(old)
    assert.deepEqual(s, old)
    const g = new Game(s)
    for (let i = 0; i < 3000 && s.floor === floor; i++) g.advance(TICK)
    assert.equal(s.floor, next)
    assert.deepEqual([s.gems, s.chests, s.reached], [0, 0, 50])
  }
})

test('the best floor of earlier runs is marked until this run passes it, also after a reload', () => {
  const s = { ...freshGame(4), started: true, rebirths: 1, stars: 20, familiar: 0, floor: 99, reached: 99, best: 100, hp: 1 }
  s.levels = UNITS.map((_, i) => i < 2 ? 900 : 0)
  const g = new Game(s)
  assert.equal(g.record, 100)
  const passed = []
  g.emit = e => { if (e.type === 'record') passed.push(e.floor) }
  for (let i = 0; i < 4000 && s.floor < 104; i++) g.advance(TICK)
  assert.deepEqual(passed, [101])
  assert.equal(g.record, 0)
  assert.equal(new Game(restored(s)).record, 0)
  assert.equal(new Game(freshGame(3)).record, 0)
  // A new tower starts without a mark. Its own floors count from then on.
  assert.equal(new Game({ ...s, tower: 2, best: SUMMIT, floor: 1, reached: 1, hp: 1 }).record, 0)
  assert.equal(new Game({ ...s, tower: 2, best: SUMMIT + 60, floor: 1, reached: 1, hp: 1 }).record, 60)
})
