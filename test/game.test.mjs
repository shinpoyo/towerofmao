import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.ts'
import {
  BOSS_BONUS_TIME, COOLDOWN, DEEP, DURATION, LEVEL_CAP, MAGIC, MILESTONES, OFFLINE_CAP, PRESTIGE_FLOOR, RELICS,
  SLIME_VARIANTS, SUMMIT, TICK, UNITS, bounty, cleared, costDiscount, critChance, enemyLife, fmt,
  formation, freshGame, garrisonRate, goldMultiplier, isKnownUnit, levelCap, magicStep, maxDemons, nextHireable, nextRank,
  pace, quote, rankProgress, rebirthGems, relicStatText, shopOrder, spawnPeriod, spellCost, spellDuration, spellFacts, spellPower, spellQuote, stamina, swings,
  teamwork, unitCost, unitPower, variantChance,
} from '../src/rules.ts'
import { SAVE_ID, decode, encode, newOptions, readSave, writeSave } from '../src/save.ts'
import { play } from '../scripts/balance.mjs'

function at(floor, more = {}) {
  return new Game({
    ...freshGame(41), started: true, floor, reached: floor, best: floor - 1, hp: enemyLife(floor), ...more,
  })
}

function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)), `${a} not close to ${b}`)
}

function almostCleared(floor, more = {}) {
  return at(floor, { target: formation(floor).length - 1, hp: 1, ...more })
}

test('new game waits for input, one press sends one demon and defenders lose health', () => {
  const game = new Game(freshGame(2))
  const initial = structuredClone(game.s)
  game.advance(30)
  assert.deepEqual(initial, game.s)
  assert.equal(game.offline(600), 0)
  game.summon()
  assert.equal(game.demons, 1)
  assert.equal(game.s.summons, 1)
  game.advance(0.5)
  assert.ok(game.s.hp < initial.hp)
  game.advance(5)
  assert.equal(game.demons, 0)
  assert.ok(game.army.some(u => u.kind === 1))
})

test('summoning locks at capacity until a summoned slime retires', () => {
  const game = at(4)
  const cap = maxDemons(game.s)
  let blocked = 0
  game.emit = e => { if (e.type === 'blocked') blocked++ }
  for (let i = 0; i < cap; i++) assert.equal(game.summon(), true)
  assert.equal(game.canSummon, false)
  const beforeHp = game.s.hp
  assert.equal(game.summon(), false)
  assert.equal(game.demons, cap)
  assert.equal(game.s.hp, beforeHp)
  assert.equal(game.s.summons, cap)
  assert.equal(blocked, 1)
  game.advance(5)
  assert.equal(game.canSummon, true)
  assert.equal(game.summon(), true)
  assert.equal(game.s.summons, cap + 1)
})

test('the count on the summon button is about slimes alone; allies need no place in it', () => {
  const game = at(52, { levels: UNITS.map((_, i) => i < 6 ? 5 : 0) })
  game.advance(20)
  assert.equal(game.demons, 0)
  assert.ok(game.army.length > maxDemons(game.s), 'the allies outnumber the places')
  assert.equal(game.canSummon, true, 'and leave every one of them free')
  let joined = 0
  game.emit = e => { if (e.type === 'spawn' && e.kind > 0 && !game.canSummon) joined++ }
  for (let t = 0; t < 10; t += TICK) {
    while (game.canSummon) game.summon()
    assert.equal(game.demons, maxDemons(game.s))
    game.advance(TICK)
  }
  assert.ok(joined > 5, 'they keep coming while the slimes are at their limit')
})

test('idle ally kills, earns gold and climbs with no more input', () => {
  const game = new Game(freshGame(32))
  assert.equal(game.train(2), true)
  assert.equal(game.s.levels[2], 1)
  assert.equal(game.s.gold, 20)
  game.advance(30)
  assert.ok(game.s.floor > 1)
  assert.ok(game.s.gold > 20)
  assert.equal(game.s.summons, 0)
})

test('bulk orders use the same rounded total as single orders and MAX never overdrafts', () => {
  for (let i = 0; i < UNITS.length; i++) {
    const g = at(30, { gold: Math.max(1e60, UNITS[i].hire * 1e9), rebirths: 14, stars: 5000, familiar: 0 })
    if (i >= 2) {
      assert.equal(g.train(i, Infinity), true)
      assert.equal(g.s.levels[i], 1)
    }
    const ten = quote(g.s, i, 10)
    assert.equal(ten.price, Array.from({length:10}, (_, j) => unitCost(i, j + 1)).reduce((a, b) => a + b, 0))
    g.s.gold = ten.price * 0.95
    const old = structuredClone(g.s)
    assert.equal(g.train(i, 10), false)
    assert.deepEqual(g.s, old)
    assert.equal(g.train(i, Infinity), true)
    assert.ok(g.s.gold >= 0 && g.s.gold < unitCost(i, g.s.levels[i]))
  }
  const g = at(1)
  g.s.levels[0] = LEVEL_CAP
  assert.equal(g.train(0), false)
  assert.equal(g.train(0, 2), false)
  assert.equal(g.train(-1), false)
})

test('round-number level milestones cost more and grant large power jumps; spawn upgrades affect auto deployment', () => {
  const s = freshGame(42)
  for (const i of [0, 1, 2, UNITS.length - 1]) {
    for (const m of MILESTONES.slice(0, 7)) {
      assert.ok(unitCost(i, m.level - 1) > unitCost(i, m.level - 2) * m.costMult * 0.9, `Lv.${m.level} should cost more`)
      assert.ok(unitCost(i, m.level - 1) > unitCost(i, m.level), `Lv.${m.level} breakthrough exceeds next normal level`)
      assert.ok(unitPower(s, i, m.level) >= unitPower(s, i, m.level - 1) * m.powerMult, `Lv.${m.level} should jump power`)
    }
  }
  const old = spawnPeriod(s, 1)
  s.levels[1] = 10
  assert.ok(spawnPeriod(s, 1) < old)
  s.relics[4] = 20
  close(pace(s, 1), UNITS[1].interval / 1.6)
  assert.equal(swings(s, 1), Math.round(UNITS[1].swings * 1.6))
})

test('from level 100 on there is a breakthrough every fifty levels, so in a grown army somebody is always close to one', () => {
  assert.deepEqual(MILESTONES.map(m => m.level).slice(0, 7), [10, 25, 50, 100, 150, 200, 250])
  MILESTONES.slice(4).forEach((m, k) => assert.equal(m.level - MILESTONES[k + 3].level, 50))
  assert.equal(MILESTONES.at(-1).level, LEVEL_CAP)
  // The first twenty allies while each next level costs about the same. There used to be nothing between 250 and 500.
  for (const price of [1e22, 1e24, 1e26, 1e28, 1e30]) {
    const left = shopOrder().slice(1, 21).map(i => {
      let level = 1
      while (unitCost(i, level) < price) level++
      return nextRank(level) - level
    })
    assert.ok(left.filter(n => n <= 10).length >= 2, `at ${price}: ${left}`)
  }
})

test('newer allies push forward at equal evolution while breakthroughs still let veterans surge', () => {
  const dps = (s, i) => unitPower(s, i, s.levels[i], false) * swings(s, i) / spawnPeriod(s, i)
  const invest = (s, i, budget) => {
    const hire = unitCost(i, 0, s)
    assert.ok(budget >= hire)
    s.levels[i] = 1
    s.gold = budget - hire
    const { amount, price } = quote(s, i, Infinity)
    if (price <= s.gold) s.levels[i] += amount
  }

  // Near-tier breakthroughs stay competitive right before the milestone, while hiring a newer ally
  // decisively outpaces pouring that gold into much older allies.
  const choices = [
    [3, 2, 9, 0.8], [5, 3, 24, 0.8], [5, 18, 8, 0.8], [6, 19, 9, 0.8],
    [10, 2, 99, 1.5], [10, 2, 100, 1.5], [15, 17, 229, 2.0], [28, 21, 297, 2.0], [29, 26, 165, 2.0], [31, 24, 408, 2.0],
  ]
  for (const [hire, veteran, level, minRatio] of choices) {
    const s = freshGame(42)
    const budget = unitCost(hire, 0, s)
    s.gold = budget
    s.levels[veteran] = level
    const { amount, price } = quote(s, veteran, Infinity)
    assert.ok(price <= budget && amount > 0)
    const before = dps(s, veteran)
    s.levels[veteran] += amount
    const training = (dps(s, veteran) - before) / price
    s.levels[hire] = 1
    const ratio = (dps(s, hire) / budget) / training
    assert.ok(ratio >= minRatio, `${UNITS[hire].name} vs ${UNITS[veteran].name} Lv.${level}: ${ratio} < ${minRatio}`)
  }

  // At a fresh hire, the newest ally takes #1 over older allies funded to the same total budget.
  for (const [newer, older, budget] of [[15, 14, 1e18], [15, 27, 1e18], [28, 15, 1e22], [29, 28, 1.2e25], [30, 29, 1.2e29], [31, 30, 1.2e34]]) {
    const s = freshGame(42)
    invest(s, newer, budget)
    invest(s, older, budget)
    assert.ok(dps(s, newer) > dps(s, older), `${UNITS[newer].name} should beat ${UNITS[older].name} at ${budget}G`)
  }

  // Tug-of-war: a veteran hitting a breakthrough temporarily jumps ahead, until the newer ally hits its own milestone.
  const tug = freshGame(42)
  invest(tug, 14, 2e19) // 古竜 hits Lv.50 breakthrough
  invest(tug, 15, 2e19) // 魔王 is still climbing toward Lv.25
  assert.ok(dps(tug, 14) > dps(tug, 15), '古竜 Lv.50 breakthrough temporarily overtakes 魔王')
  const retake = freshGame(42)
  invest(retake, 14, 1e20)
  invest(retake, 15, 1e20) // 魔王 hits Lv.25 breakthrough
  assert.ok(dps(retake, 15) > dps(retake, 14), '魔王 Lv.25 retakes the lead')

  // Evolution still lets an evolved older ally outshine an unevolved newer one.
  const evolved = freshGame(42)
  evolved.evolved[14] = 2
  invest(evolved, 14, 1e18)
  invest(evolved, 15, 1e18)
  assert.ok(dps(evolved, 14) > dps(evolved, 15), 'evolved 古竜+2 outpaces unevolved 魔王 at the same budget')
})

test('the last allies are walls that rise one after the other, but never too far ahead of the one before', () => {
  const paid = shopOrder().filter(i => UNITS[i].hire), count = paid.indexOf(29)
  // Rewards grow by about a fifth per floor, so this is how many floors of income lie between two prices.
  const floors = paid.slice(1).map((i, k) => Math.log(UNITS[i].hire / UNITS[paid[k]].hire) / Math.log(bounty(2) / bounty(1)))
  floors.forEach((n, k) => {
    const least = k < count ? 0 : floors[k - 1] * 0.97, most = k < count ? 50 : floors[k - 1] * 1.6
    assert.ok(n > least && n < most, `${UNITS[paid[k + 1]].name} is ${n} floors away`)
  })
  assert.ok(floors[count - 1] > 35)
  assert.ok(UNITS[paid.at(-1)].hire < 100 * bounty(1900), 'the last one can be hired well below the top')
})

test('for the same gold an ally of the high floors beats the one before it: at once, and on average for long after', () => {
  const s = freshGame(42)
  // The gold that went into an ally by each level, and what it does per second.
  const career = i => {
    let gold = unitCost(i, 0, s)
    return Array.from({ length: 600 }, (_, k) => {
      s.levels[i] = k + 1
      const step = [gold, unitPower(s, i, k + 1, false) * swings(s, i) / spawnPeriod(s, i)]
      gold += unitCost(i, k + 1, s)
      return step
    })
  }
  const allies = shopOrder().slice(shopOrder().indexOf(15)), careers = allies.map(career)
  const worth = (steps, gold) => steps.findLast(step => step[0] <= gold)[1]
  allies.slice(1).forEach((i, k) => {
    const lead = times => worth(careers[k + 1], UNITS[i].hire * times) / worth(careers[k], UNITS[i].hire * times)
    assert.ok(lead(1) > 1.5, `${UNITS[i].name} starts at ${lead(1)}`)
    const mean = Math.exp(Array.from({ length: 200 }, (_, n) => Math.log(lead(1000 ** (n / 200)))).reduce((a, b) => a + b) / 200)
    assert.ok(mean > 1.1 && mean < 1.5, `${UNITS[i].name} leads by ${mean}`)
  })
})

test('only hired units and the single next hireable ally are revealed; others stay hidden silhouettes', () => {
  const g = new Game(freshGame(17))
  assert.equal(nextHireable(g.s), 2)
  assert.equal(isKnownUnit(g.s, 0), true)
  assert.equal(isKnownUnit(g.s, 1), true)
  assert.equal(isKnownUnit(g.s, 2), true)
  assert.equal(isKnownUnit(g.s, 20), false)
  assert.equal(isKnownUnit(g.s, 16), false)
  assert.equal(g.train(2), true)
  assert.equal(nextHireable(g.s), 20)
  assert.equal(isKnownUnit(g.s, 20), true)
  assert.equal(isKnownUnit(g.s, 16), false)
})

test('the march scales with diminishing steps and ten-level milestones add deployment speed', () => {
  const s = freshGame(42)
  const speed = i => UNITS[i].cycle / spawnPeriod(s, i)
  for (const [level, expected] of [[0, 1], [1, 1.01], [20, 1.2], [50, 1.35], [100, 1.5]]) {
    s.magic[3] = level
    for (let i = 1; i < UNITS.length; i++) close(speed(i), expected)
  }
  assert.equal(MAGIC[3].cap, 100)
  s.levels[1] = 100
  close(speed(1), 1 + 0.2 + 0.5)
  s.levels[1] = LEVEL_CAP
  close(speed(1), 1 + 0.6 + 0.5)
  assert.deepEqual(magicStep(s, 3), {effect:'仲間の出現速度',now:'+50%',next:''})
})

test('the shop text of a spell matches the rule it describes and strictly grows at every level', () => {
  const s = freshGame(42)
  assert.deepEqual(magicStep(s, 0), { effect: '全員の攻撃力', now: '×' + spellPower(s, 0), next: '×' + spellPower({ ...s, magic: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, 0) })
  assert.deepEqual(magicStep(s, 2), { effect: 'スライムの上限', now: '5体', next: '6体' })
  assert.deepEqual(magicStep(s, 3), { effect: '仲間の出現速度', now: '+0%', next: '+1%' })
  assert.deepEqual(magicStep(s, 4), { effect: '全員の攻撃力', now: '+0%', next: '+2%' })
  assert.deepEqual(magicStep(s, 5), { effect: '仲間からスライムへ', now: '+0%', next: '+0.2%' })
  // Every level from 0 to cap - 1 must change the displayed value and stay finite in cost.
  for (let i = 0; i < MAGIC.length; i++) {
    for (let lv = 0; lv < MAGIC[i].cap; lv++) {
      const probe = { ...s, magic: MAGIC.map((_, j) => j === i ? lv : 0) }
      const { now, next } = magicStep(probe, i)
      assert.ok(next && now !== next, `spell ${i} lv ${lv}: ${now} -> ${next}`)
    }
  }
  s.magic = MAGIC.map(spell => spell.cap)
  assert.deepEqual(magicStep(s, 2), { effect: 'スライムの上限', now: maxDemons(s) + '体', next: '' })
  assert.deepEqual(magicStep(s, 3), { effect: '仲間の出現速度', now: '+50%', next: '' })
  assert.deepEqual(magicStep(s, 5), { effect: '仲間からスライムへ', now: '+13.5%', next: '' })
})

test('the rank gauge fills up exactly where attack power jumps', () => {
  const s = freshGame(42)
  for (let level = 1; level < 1100; level++) {
    const jumps = unitPower(s, 14, level + 1) / unitPower(s, 14, level) > 1.8
    assert.equal(nextRank(level) === level + 1, jumps, 'level ' + level)
    assert.ok(rankProgress(level) >= 0 && rankProgress(level) < 1)
    if (jumps) assert.equal(rankProgress(level + 1), 0)
    else assert.ok(rankProgress(level + 1) > rankProgress(level))
  }
})

test('temporary magic boosts power and coins only during the buff and respects recharge', () => {
  const g = at(300)
  const base = unitPower(g.s, 0)
  assert.equal(g.cast(0), true)
  assert.equal(g.cast(0), false)
  assert.equal(g.cast(1), true)
  assert.equal(unitPower(g.s, 0), Math.round(base * spellPower(g.s, 0)))
  assert.equal(goldMultiplier(g.s), 1.5)
  g.advance(DURATION[0] + TICK)
  assert.equal(unitPower(g.s, 0), base)
  assert.ok(g.s.cooldown[0] > 0 && g.s.active[1] > 0)
  g.advance(COOLDOWN[0])
  assert.equal(g.cast(0), true)
  assert.equal(goldMultiplier(g.s), 1)
  assert.equal(g.cast(8), false)
})

test('what a spell says about itself is what happens when it is cast', () => {
  const grown = { magic: [8, 6, 3, 0, 0, 0, 0, 0, 0, 0], relics: RELICS.map((_, i) => i === 7 ? 2 : i === 8 ? 6 : 0) }
  const deep = { magic: [8, 6, 3, 0, 0, 0, 0, 0, 0, 0], relics: RELICS.map((_, i) => i === 7 ? 2 : i === 8 ? 6 : i === DEEP.lantern ? 1 : 0) }
  // The clock may bring a spell back, which has a test of its own.
  const late = { magic: MAGIC.map(spell => spell.cap), relics: RELICS.map((_, i) => i === DEEP.watch ? 0 : 40), familiar: 6 }
  assert.deepEqual([0, 1].map(i => spellFacts(freshGame(1), i)), [
    { effect: '全員の攻撃力', power: '×1.6', lasts: '20秒', rests: '5分' },
    { effect: '獲得ゴールド', power: '×1.5', lasts: '30秒', rests: '10分' },
  ])
  assert.deepEqual([0, 1].map(i => spellFacts({ ...freshGame(1), ...grown }, i)), [
    { effect: '全員の攻撃力', power: '×2', lasts: '24.8秒', rests: '4分33秒' },
    { effect: '獲得ゴールド', power: '×1.8', lasts: '37.2秒', rests: '9分5秒' },
  ])
  assert.deepEqual([0, 1].map(i => spellFacts({ ...freshGame(1), ...deep }, i)), [
    { effect: '全員の攻撃力', power: '×2.08', lasts: '24.8秒', rests: '4分33秒' },
    { effect: '獲得ゴールド', power: '×1.87', lasts: '37.2秒', rests: '9分5秒' },
  ])
  assert.deepEqual([0, 1].map(i => spellFacts({ ...freshGame(1), ...late }, i)), [
    { effect: '全員の攻撃力', power: '×18.2', lasts: '52秒', rests: '1分40秒' },
    { effect: '獲得ゴールド', power: '×17.88', lasts: '1分18秒', rests: '3分20秒' },
  ])
  const parseSpan = told => {
    const mins = told.match(/(\d+)分/), secs = told.match(/([\d.]+)秒/)
    return (mins ? Number(mins[1]) * 60 : 0) + (secs ? Number(secs[1]) : 0)
  }
  for (const more of [{}, grown, deep, late]) {
    for (const i of [0, 1]) {
      const game = at(300, { ...more, levels: UNITS.map(() => 60) }), strength = () => i ? goldMultiplier(game.s) : unitPower(game.s, 2)
      const wait = over => {
        let steps = 0
        for (; !over(); steps++) {
          assert.equal(game.cast(i), false)
          game.advance(TICK)
        }
        return steps * TICK
      }
      const { power, lasts, rests } = spellFacts(game.s, i), before = strength()
      const near = (seconds, told) => {
        const tol = told.includes('分') ? 0.5 + 2 * TICK : 0.05 + 2 * TICK
        assert.ok(Math.abs(seconds - parseSpan(told)) < tol, `${seconds} seconds, not ${told}`)
      }
      assert.equal(game.cast(i), true)
      assert.equal('×' + Math.round(strength() / before * 100) / 100, power)
      near(wait(() => strength() === before), lasts)
      near(wait(() => !game.s.cooldown[i]), rests)
      assert.equal(game.cast(i), true)
    }
  }
})

test('magic upgrades stop exactly at their caps', () => {
  const g = at(120, { gold: 1e220 })
  MAGIC.forEach((spell, i) => {
    for (let n = 0; n < spell.cap; n++) assert.equal(g.learn(i), true)
    assert.equal(g.learn(i), false)
  })
  assert.equal(maxDemons(g.s), 25)
  assert.ok(spawnPeriod(g.s, 2) < UNITS[2].cycle)
})

test('regular and boss floors award different loot; first-clear bosses guarantee a chest and gems, repeated bosses roll for a chest only', () => {
  for (const [floor, slow, gems] of [[4,false,0],[5,false,0],[10,false,2],[10,true,1]]) {
    const g = almostCleared(floor, { bossSeconds: slow ? BOSS_BONUS_TIME : 0 })
    g.summon()
    g.advance(1)
    assert.equal(g.s.floor, floor + 1)
    assert.equal(g.s.gems, gems)
    assert.equal(g.s.best, floor)
    assert.equal(g.s.chests, floor === 10 ? 1 : 0)
    assert.equal(g.s.relics[0], 0, 'chests never open automatically')
    if (floor === 10) {
      const reward = g.openChest()
      assert.deepEqual(reward, { relic: 0, level: 1, first: true, remaining: 0 })
      assert.equal(g.s.chests, 0)
      assert.equal(g.s.relics[0], 1)
      assert.equal(g.openChest(), null)
    }
    if (gems) assert.ok(g.s.earned >= bounty(10) * (slow ? 3 : 5))
  }
})

test('relic draw keeps working after capped relics fill and bulk opening grants all stored chests', () => {
  const relics = RELICS.map(r => r.cap ? r.cap : 60)
  const beforeSum = relics.reduce((a, b) => a + b, 0)
  const g = almostCleared(500, { relics, chests: 2 })
  g.summon()
  g.advance(1)
  assert.equal(g.s.chests, 3)
  const opened = g.openAllChests()
  assert.equal(opened.length, 3)
  assert.equal(g.s.chests, 0)
  for (let i = 0; i < RELICS.length; i++) {
    if (RELICS[i].cap) assert.equal(g.s.relics[i], RELICS[i].cap)
  }
  assert.equal(g.s.relics.reduce((a,b) => a + b), beforeSum + 3)
  assert.deepEqual(g.openAllChests(), [])
})

test('variant slimes spawn from 1% base up to 42% with magic and apply distinct traits', () => {
  const base = freshGame(77)
  assert.equal(variantChance(base), 0.01)
  base.magic[6] = 20
  close(variantChance(base), 0.17)
  base.magic[6] = 100
  close(variantChance(base), 0.42)
  assert.ok(pace(base, 0, 1) < pace(base, 0, 0) * 0.6, 'red slime attacks much faster')
  assert.ok(swings(base, 0, 2) >= swings(base, 0, 0) * 2.5, 'silver slime stays much longer')
  assert.ok(SLIME_VARIANTS[2].ageCap > SLIME_VARIANTS[0].ageCap)
  // Sample 400 summons at Lv.25 mutation to verify all 4 variants appear and behave properly.
  const g = at(10, { hp: 1e15 })
  g.s.magic[6] = 25
  const seen = new Set()
  for (let n = 0; n < 400; n++) {
    g.army.length = 0
    g.summon()
    seen.add(g.army[0].variant)
  }
  assert.deepEqual([...seen].sort((a,b)=>a-b), [0, 1, 2, 3, 4, 5])
  // Gold slime earns bonus gold per hit; Purple slime always crits.
  const goldRun = at(10, { hp: 1e15 })
  goldRun.army.push({ id: 99, kind: 0, variant: 3, x: 0.6, age: 0.5, attacks: 5, wait: 0, swing: 0 })
  const goldBefore = goldRun.s.gold
  goldRun.advance(0.1)
  assert.ok(goldRun.s.gold > goldBefore, 'gold slime drops bonus gold on hit')
  const purpleRun = at(10, { hp: 1e15 })
  const hits = []
  purpleRun.emit = e => { if (e.type === 'hit') hits.push(e) }
  purpleRun.army.push({ id: 100, kind: 0, variant: 4, x: 0.6, age: 0.5, attacks: 5, wait: 0, swing: 0 })
  purpleRun.advance(0.1)
  assert.equal(hits[0]?.critical, true, 'purple slime guarantees critical strikes')
})

test('new spells and relics expand build options cleanly with caps and discounts', () => {
  const s = freshGame(5)
  assert.equal(MAGIC.length, 10)
  assert.equal(RELICS.length, 30)
  s.relics[8] = 25
  assert.equal(spellDuration(s, 0), DURATION[0] * 2)
  assert.equal(spellDuration(s, 1), DURATION[1] * 2)
  s.magic[7] = 100
  s.relics[14] = 30
  close(critChance(s), 0.59)
  assert.equal(relicStatText(14, 3), '会心率 +1.5%')
  // Every strike is critical in the end, but not a penny more than half of a price is saved by the scales.
  assert.ok(critChance({ ...s, familiar: 4, relics: s.relics.map((n, i) => i === 14 ? 100 : n) }) > 1 - 1e-9)
  assert.equal(relicStatText(13, 25), '強化コスト軽減 -25%')
  assert.equal(relicStatText(13, 50), '強化コスト軽減 -50%（最大）')
  const fullCost = unitCost(0, 9)
  s.magic[9] = 100
  s.relics[13] = 50
  close(costDiscount(s), 0.5 * 0.62)
  assert.ok(Math.abs(unitCost(0, 9, s) - fullCost * 0.5 * 0.62) <= 1)
  s.floor = 101; s.reached = 101; s.relics[15] = 5
  assert.equal(rebirthGems(s), 63)
})

test('spells rise one by one, in tens or as far as the gold lasts, always at the same price', () => {
  for (const batch of [1, 10, Infinity]) for (const i of [0, 2, 7]) {
    const bulk = at(30, { gold: 1e12 }), single = at(30, { gold: 1e12 })
    const { amount, price } = spellQuote(bulk.s, i, batch)
    assert.ok(batch === Infinity ? amount > 1 : amount === batch)
    const affordable = price <= bulk.s.gold
    const promised = magicStep(bulk.s, i, amount).next
    assert.equal(bulk.learn(i, batch), affordable)
    if (!affordable) {
      assert.deepEqual(bulk.s, single.s, 'a batch that is too expensive buys nothing')
      continue
    }
    for (let n = 0; n < amount; n++) assert.ok(single.learn(i))
    assert.deepEqual(bulk.s, single.s)
    assert.equal(magicStep(bulk.s, i).now, promised)
    if (batch === Infinity) assert.ok(spellCost(bulk.s, i) > bulk.s.gold)
  }
  const g = at(30, { gold: 1e250 })
  g.s.magic[2] = MAGIC[2].cap - 3
  assert.equal(spellQuote(g.s, 2, 10).amount, 3)
  assert.ok(g.learn(2, 10))
  assert.equal(g.s.magic[2], MAGIC[2].cap)
  for (const batch of [1, 10, Infinity]) assert.equal(g.learn(2, batch), false)
  for (const odd of [0, -1, 2.5, NaN]) assert.equal(g.learn(0, odd), false)
  // Without the gold for a single one, MAX still quotes the next price.
  g.s.gold = 0
  assert.deepEqual(spellQuote(g.s, 0, Infinity), { amount: 1, price: spellCost(g.s, 0) })
  assert.equal(g.learn(0, Infinity), false)
})

test('the silver shield lets allies, not slimes, land exactly a tenth more strikes per level', () => {
  const shield = 11
  assert.equal(RELICS[shield].name, '白銀の盾')
  assert.equal(relicStatText(shield, 1), '仲間の体力 +10%')
  assert.equal(relicStatText(shield, 11), '仲間の体力 +110%')
  const s = freshGame(5)
  for (const level of [0, 1, 2, 7, 10, 25, 300]) {
    s.relics[shield] = level
    for (let i = 1; i < UNITS.length; i++) close(swings(s, i), UNITS[i].swings * (1 + level / 10))
    for (const variant of SLIME_VARIANTS.keys()) assert.equal(swings(s, 0, variant), swings(freshGame(5), 0, variant))
  }
  // Strikes landed on each visit of one kind, against an enemy that never falls.
  const visits = (kind, level) => {
    const g = at(4, {
      hp: 1e300, levels: UNITS.map((_, i) => Number(i < 2 || i === kind)),
      relics: RELICS.map((_, i) => i === shield ? level : 0),
    })
    const landed = new Map(), strikes = []
    g.emit = e => {
      if (e.type === 'hit') landed.set(e.fighter, (landed.get(e.fighter) ?? 0) + 1)
      if (e.type === 'retire' && e.fighter.kind === kind) strikes.push(landed.get(e.fighter.id))
    }
    g.advance(300)
    return strikes
  }
  assert.deepEqual(visits(1, 0).slice(0, 4), [5, 5, 5, 5])
  assert.deepEqual(visits(1, 1).slice(0, 4), [5, 6, 5, 6], 'half a strike is never lost to rounding')
  const slowest = UNITS.findIndex(u => u.name === '骨竜')
  const long = visits(slowest, 10)
  assert.ok(long.length > 10 && long.every(n => n === UNITS[slowest].swings * 2), 'the time limit leaves room for every strike')
})

test('however fast and tough the allies get, nothing of it is lost when a floor has no more room for them', () => {
  const [boots, feather, shield] = [4, 9, 11], kinds = [1, 7, 22, 43]
  // What one kind deals in ten minutes to an enemy that never falls, next to what its numbers promise.
  const share = (kind, relics) => {
    const g = at(1989, { hp: 1e300, levels: UNITS.map((_, i) => i === kind ? 300 : 0), relics: RELICS.map((_, i) => relics[i] ?? 0) })
    g.random = () => .999
    g.advance(120)
    let damage = 0, crowd = 0
    g.emit = e => { if (e.type === 'hit') damage += e.value }
    for (let k = 0; k < 600; k++) {
      g.advance(1)
      crowd = Math.max(crowd, g.army.length)
    }
    assert.ok(crowd <= 6)
    return damage / (600 * unitPower(g.s, kind) * swings(g.s, kind) / spawnPeriod(g.s, kind))
  }
  for (const relics of [{}, { [shield]: 10 }, { [shield]: 40 }, { [shield]: 150 }, { [boots]: 100 }, { [feather]: 100 }, { [boots]: 60, [feather]: 60, [shield]: 60 }]) {
    for (const kind of kinds) {
      const landed = share(kind, relics)
      assert.ok(landed > .88 && landed < 1.12, `ally ${kind} with ${JSON.stringify(relics)} lands ${landed}`)
    }
  }
  // As long as there is room, everybody strikes for himself alone.
  for (let i = 0; i < UNITS.length; i++) assert.equal(teamwork(freshGame(5), i), 1)
})

test('the glow of a rebirth doubles speed, spells, marching and stamina as well', () => {
  const told = (i, glow) => {
    const s = { ...freshGame(5), relics: RELICS.map((_, k) => k === i ? 10 : 0), glow }
    return { 4: UNITS[1].interval / pace(s, 1), 8: spellDuration(s, 0) / DURATION[0], 9: UNITS[1].cycle / spawnPeriod(s, 1), 11: stamina(s) }[i]
  }
  for (const [i, once] of [[4, .3], [8, .4], [9, .2], [11, 1]]) {
    close(told(i, -1), 1 + once)
    close(told(i, i), 1 + 2 * once)
  }
})

test('going back down earns gold on cleared floors without handing out chests or boss gems again', () => {
  const g = at(50, { gold: 0 })
  assert.equal(g.moveFloor(51), false)
  assert.equal(g.moveFloor(49), true)
  assert.equal(g.s.floor, 49)
  assert.equal(g.s.reached, 50)
  assert.equal(cleared(g.s), 49)
  // A victory on 45F pays gold and leads one floor up. Its chest was handed out long ago.
  assert.equal(g.moveFloor(45), true)
  g.s.target = formation(45).length - 1
  g.s.hp = 1
  g.summon()
  g.advance(1)
  assert.equal(g.s.floor, 46, 'climbs on instead of repeating the floor')
  assert.equal(g.s.reached, 50)
  assert.ok(g.s.gold > 0, 'defeated enemies still pay')
  assert.equal(g.s.chests, 0)
  // The same goes for a boss that was beaten before.
  assert.equal(g.moveFloor(40), true)
  g.s.hp = 1
  g.summon()
  g.advance(1)
  assert.equal(g.s.floor, 41)
  assert.equal(g.s.gems, 0)
  assert.equal(g.s.chests, 0)
  // One step is enough to stand in front of the 50F boss again.
  assert.equal(g.moveFloor(50), true)
  assert.equal(g.s.floor, 50)
})

test('prestige is optional, gated by cleared floors, and preserves permanent upgrades only', () => {
  const g = almostCleared(100, { gold: 50000, gems: 8, chests: 2 })
  assert.equal(g.rebirth(), false)
  assert.equal(g.toggleAutomation(), false)
  g.bless(0)
  assert.equal(g.s.gems, 6)
  g.train(2)
  g.learn(0)
  g.cast(0)
  g.summon()
  g.advance(1)
  const before = structuredClone(g.s)
  assert.equal(before.chests, 3)
  assert.equal(rebirthGems(g.s), 50)
  assert.equal(g.rebirth(), true)
  assert.equal(g.s.floor, 1)
  assert.equal(g.s.gems, before.gems + 50)
  assert.equal(g.s.best, 100)
  assert.equal(g.s.familiar, -1)
  assert.equal(g.s.gold, 180)
  assert.deepEqual(g.s.relics, before.relics)
  assert.equal(g.s.chests, before.chests, 'unopened chests survive rebirth; bonus chests start at 150F')
  assert.deepEqual(g.s.blessings, before.blessings)
  assert.deepEqual(g.s.levels, freshGame().levels)
  assert.deepEqual(g.s.magic, MAGIC.map(()=>0))
  assert.deepEqual(g.s.active, [0,0])
  assert.equal(g.s.summons, before.summons)
  assert.equal(g.army.length, 0)
  assert.equal(g.s.autoTrain, false)
  assert.ok(unitPower(g.s, 0, 20) > unitPower(freshGame(), 0, 20))
})

test('automatic training is opt-in, spends at most half, and never spends during offline time', () => {
  const g = at(120, { gold: 1e18, rebirths: 1 })
  assert.equal(g.toggleAutomation(), true)
  assert.equal(g.s.autoTrain, true)
  g.advance(9.9)
  const old = structuredClone(g.s)
  assert.deepEqual(old.levels, freshGame().levels)
  g.advance(.11)
  assert.ok(g.s.gold >= old.gold / 2)
  assert.ok(g.s.levels[2] > 0)
  const after = g.s.levels.slice()
  g.offline(3600)
  assert.deepEqual(g.s.levels, after)
  assert.equal(g.toggleAutomation(), true)
  g.advance(12)
  assert.deepEqual(g.s.levels, after)
})

test('automatic training puts the gold where the army gains most, forgets nobody, and never makes all prices the same', () => {
  const dps = (s, i) => unitPower(s, i, s.levels[i], false) * swings(s, i) / spawnPeriod(s, i)
  const army = s => UNITS.reduce((sum, _, i) => sum + (i ? dps(s, i) : 0), 0)
  // Floor 289, where all prices used to be alike, and the top of the tower, where the square of a price is no number any more.
  for (const [floor, paid] of [[289, 3e24], [1950, 3e165]]) {
    const hired = shopOrder().filter(i => UNITS[i].hire < paid), newest = hired.at(-1)
    const levels = UNITS.map((_, i) => {
      let level = 0
      if (hired.includes(i)) for (level = 1; unitCost(i, level) < paid;) level++
      return level
    })
    const g = at(floor, { hp: 1e300, rebirths: 9, autoTrain: true, levels: levels.slice(), evolved: UNITS.map((_, i) => i === 1 ? 4 : 0) })
    const plain = structuredClone(g.s), rounds = 40
    const train = gold => {
      for (let round = 0; round < rounds; round++) {
        g.s.gold = gold
        g.advance(10)
        assert.ok(g.s.gold >= gold / 2, 'half of the wallet stays')
      }
    }
    train(paid * 6)
    // The way it used to be: the same gold for whatever is cheapest.
    for (let gold = rounds * paid * 3; ;) {
      const i = hired.reduce((a, b) => unitCost(b, plain.levels[b]) < unitCost(a, plain.levels[a]) ? b : a)
      gold -= unitCost(i, plain.levels[i])
      if (gold < 0) break
      plain.levels[i]++
    }
    assert.ok(army(g.s) > army(plain) * 1.2, floor + 'F, the army is much stronger: ×' + army(g.s) / army(plain))
    const price = i => unitCost(i, g.s.levels[i])
    assert.ok(price(newest) > 2 * price(2), floor + 'F, more goes to the newest ally than to an old one')
    if (floor > 289) continue
    assert.ok(price(1) > 3 * price(2), 'and more to an old one that has evolved')
    train(paid * 60)
    const prices = hired.map(price)
    assert.ok(hired.every(i => g.s.levels[i] > levels[i]), 'in the end everybody gets on')
    assert.ok(Math.max(...prices) / Math.min(...prices) < 100)
  }

  // New allies come before every upgrade, the cheapest of them first.
  const fresh = at(3, { hp: 1e300, rebirths: 1, autoTrain: true, gold: 1000 })
  fresh.advance(10)
  assert.deepEqual(shopOrder().filter(i => fresh.s.levels[i]).slice(2), [2, 20, 16])
})

test('offline rewards cap at eight hours, exclude spells and reject impossible time', () => {
  const g = at(15)
  const rate = garrisonRate(g.s)
  g.cast(1)
  assert.equal(g.offline(-5), 0)
  assert.equal(g.offline(NaN), 0)
  assert.equal(g.offline(Infinity), 0)
  assert.equal(OFFLINE_CAP, 28800)
  assert.equal(g.offline(OFFLINE_CAP + 7777), Math.floor(rate * 3600))
  assert.deepEqual(g.s.cooldown, [0,0])
  assert.equal(g.s.floor, 15)
})

test('fixed simulation steps give the same state at different frame rates', () => {
  const a = at(3), b = at(3)
  a.summon(); b.summon()
  a.advance(120)
  for (let i = 0; i < 7200; i++) b.advance(1/60)
  assert.deepEqual(a.s, b.s)
})

test('saves round trip; bad values and executable-looking extra fields never enter game state', () => {
  const game = at(42)
  game.summon()
  game.advance(1)
  const options = newOptions(true)
  const raw = encode(game.s, options, 1000)
  assert.deepEqual(decode(raw), { s: game.s, options, saved: 1000 })
  const malformed = [null, '', 'hello', '{}', 'x'.repeat(35000), '{"s":{},"saved":0}']
  for (const bad of malformed) assert.equal(decode(bad), null)
  for (const patch of [{ floor: -10 },{ version: 3 },{ hp: 0 },{ target: 150 },{ gold: -1 },{ seed: null },
                        { gold: Infinity }, { relics: [] },{ magic: [90,90,90,90] },{ levels: [1,1] },{ gems: 1.5 }]) {
    assert.equal(decode(encode({ ...game.s, ...patch }, options, 1000)), null)
  }
  const sanitized = decode(encode({ ...game.s, unexpected: '<b>!</b>' }, { ...options, other: 1 }))
  assert.equal('unexpected' in sanitized.s, false)
  assert.equal('other' in sanitized.options, false)
})

test('saves from before the menu sheet open it, and a closed sheet stays closed', () => {
  const { panel, ...old } = newOptions()
  assert.equal(panel, true)
  assert.deepEqual(decode(encode(freshGame(42), old, 1000)).options, newOptions())
  assert.equal(decode(encode(freshGame(42), { ...old, panel: false }, 1000)).options.panel, false)
})

test('a second save is recoverable if the latest storage record is corrupt', () => {
  const map = new Map()
  const mock = {getItem: key => map.get(key) ?? null, setItem: (key, v) => map.set(key,v)}
  const g = at(4)
  writeSave(mock, encode(g.s, newOptions(), 123))
  g.train(1)
  writeSave(mock, encode(g.s, newOptions(), 456))
  assert.equal(readSave(mock).saved, 456)
  mock.setItem(SAVE_ID, '{')
  assert.equal(readSave(mock).saved, 123)
})

test('summit is reachable, bounded and permits a new run', () => {
  const g = almostCleared(SUMMIT)
  g.summon()
  g.advance(3)
  assert.equal(g.s.summit, true)
  assert.equal(cleared(g.s), SUMMIT)
  const snapshot = structuredClone(g.s)
  g.advance(100)
  g.summon()
  assert.deepEqual(g.s, snapshot)
  assert.ok(decode(encode(g.s, newOptions())))
  assert.equal(g.rebirth(), true)
  assert.equal(g.s.floor, 1)
  assert.equal(g.s.summit, false)
})

test('every floor and level has finite costs, rewards and display strings', () => {
  const s = freshGame()
  s.relics.fill(250)
  s.blessings.fill(100)
  s.rebirths = 10
  s.magic.fill(10)
  for (let floor = 1; floor <= SUMMIT; floor++) {
    const ids = formation(floor)
    assert.ok(ids.length >= 1 && ids.length <= 3)
    for (const [j,id] of ids.entries()) {
      assert.ok([8,9,10,11,12,13,14,15].includes(id % 16))
      assert.ok(Number.isFinite(enemyLife(floor,j)))
    }
    assert.ok(Number.isFinite(bounty(floor)))
  }
  for (const i of UNITS.keys()) {
    let previous = 0
    for (let level = 1; level <= levelCap(i); level++) {
      assert.ok(Number.isFinite(unitCost(i, level)))
      const power = unitPower(s, i, level)
      assert.ok(Number.isFinite(power) && power > previous, `${UNITS[i].name} Lv.${level} must increase attack`)
      previous = power
    }
  }
  assert.deepEqual([0,10,1234,10150,1e8,1e16,1e80].map(fmt),['0','10','1,234','1.01万','1億','1京','1.00e80'])
})

test('the army stays bounded even during a prolonged run of instant wins', () => {
  const g = at(1, { levels: UNITS.map(() => 1000), magic: [15, 15, 10, 12, 10, 10] })
  for (let n = 0; n < 600; n++) {
    g.summon()
    g.advance(.3)
    assert.ok(g.army.length <= maxDemons(g.s) + 6 * (UNITS.length - 1))
  }
  assert.ok(g.s.floor > 80)
})

test('balance smoke test: active play outpaces auto, both can reach the first prestige', () => {
  const active = play({mode:'active',interval:15,seconds:2400,goal:PRESTIGE_FLOOR})
  const auto = play({mode:'auto',interval:15,seconds:10800,goal:PRESTIGE_FLOOR})
  assert.equal(PRESTIGE_FLOOR, 100)
  assert.ok(active.times[100] > 400 && active.times[100] < auto.times[100])
  assert.ok(auto.times[100] < 10800)
  assert.equal(auto.game.s.summons, 0)
})
