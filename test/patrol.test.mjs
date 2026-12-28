import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../src/game.ts'
import {
  GOLDEN_CHANCE, GOLDEN_GOLD, GOLDEN_LIFE, MORALE_CAP, MORALE_PCT, RAID_GOLD, RAID_LAPS, SUMMIT, TICK, UNITS, bounty,
  enemyLife, farmFloor, formation, freshGame, opponentLife, opponents, raiding,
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

test('the way down always leads to a floor where strong enemies appear', () => {
  assert.deepEqual([1, 2, 10, 11, 12, 49, 50, 51].map(farmFloor), [0, 1, 9, 9, 11, 48, 49, 49])
  for (let floor = 2; floor <= 130; floor++) {
    const g = new Game({ ...freshGame(7), floor, reached: floor, best: floor - 1, hp: enemyLife(floor), started: true })
    assert.ok(g.moveFloor(farmFloor(floor)))
    g.s.laps = RAID_LAPS
    assert.ok(raiding(g.s), `no strong enemy below ${floor}F`)
  }
})

test('three laps bring one strong enemy, leave the frontier alone and never mint extra boss rewards', () => {
  const s = atBoss(1)
  s.levels[1] = 200
  const g = new Game(s)
  assert.ok(g.moveFloor(49))
  const encounters = [], victories = [], rewards = []
  g.emit = e => {
    if (e.type === 'defeat' && raiding(s)) rewards.push(e.value)
    if (e.type !== 'raid') return
    assert.deepEqual(restored(s), s)
    if (e.won) {
      victories.push(e.gained)
      assert.equal(s.laps, 0)
      assert.equal(s.raids, victories.length)
      assert.equal(s.morale, Math.min(victories.length, MORALE_CAP))
    } else {
      assert.equal(s.laps, RAID_LAPS)
      assert.equal(raiding(s), true)
      assert.equal(opponents(s).length, 1)
      encounters.push(opponents(s)[0])
      assert.equal(s.hp, opponentLife(s))
      assert.ok(s.hp > enemyLife(49, 0))
    }
  }
  for (let i = 0; i < 3000 && victories.length < 4; i++) g.advance(TICK)
  assert.deepEqual(victories, [true, true, true, false])
  assert.equal(new Set(encounters).size, 4)
  assert.deepEqual(rewards, Array(4).fill(Math.ceil(bounty(49) * RAID_GOLD)))
  assert.equal(s.gems, 0)
  assert.equal(s.chests, 0)
  assert.equal(s.best, 49)
  assert.equal(s.floor, 49)
  assert.ok(g.moveFloor(50))
  assert.equal(s.hp, 1)
  g.advance(5)
  assert.ok(s.reached > 50)
  assert.equal(s.gems, 1, 'returning cannot reset the bonus timer')
  assert.equal(s.chests, 1)
  assert.equal(s.morale, 0)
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
  const s = { ...freshGame(8), floor: 23, reached: 24, best: 23, hp: enemyLife(23), started: true }
  s.levels[1] = 150
  const g = new Game(s)
  let laps = 0, golden = 0
  g.emit = e => {
    if (e.type === 'floor') laps++
    if (e.type === 'defeat' && !raiding(s)) {
      const each = bounty(23) / formation(23).length
      assert.equal(e.value, Math.ceil(e.golden ? each * GOLDEN_GOLD : each))
      if (e.golden) golden++
    }
    if (e.type === 'golden') {
      assert.deepEqual(restored(s), s)
      assert.equal(opponentLife({ ...s, target: s.golden }), enemyLife(23, s.golden) * GOLDEN_LIFE)
    }
  }
  g.advance(3600)
  assert.ok(laps > 800)
  const expected = laps * GOLDEN_CHANCE * RAID_LAPS / (RAID_LAPS + 1)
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
  assert.equal(restored({ ...g.s, laps: 1 }), undefined)
  assert.equal(restored({ ...g.s, golden: 0 }), undefined)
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
