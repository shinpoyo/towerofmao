import assert from 'node:assert/strict'
import test from 'node:test'
import { CHAPTERS, found, readable } from '../src/book.ts'
import { Game } from '../src/game.ts'
import { DAILY, GUIDE, QUESTS, guided, questGems, questsOf, tasks } from '../src/goals.ts'
import {
  FAMILIARS, FOES, RELICS, SKY_PERIOD, SLIME_VARIANTS, SUMMIT, UNITS, enemyLife, formation, freshGame, provenVictims,
  rebirthGems, shopOrder,
} from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'
import { TROPHIES, standing } from '../src/trophies.ts'

const restored = s => decode(encode(s, newOptions(), 1234))?.s
function progress(floor, more = {}) {
  return { ...freshGame(19), started: true, floor, reached: floor, best: floor - 1, hp: enemyLife(floor), goal: GUIDE.length, ...more }
}
const ids = s => s.daily.map(q => q.id)
const trophy = key => TROPHIES.find(t => t.key === key)

test('every day brings three quests, one of each kind, and never one of the day before', () => {
  const s = progress(120, { gilded: 1, skies: 1 })
  const mixes = new Set()
  for (let day = 20000; day < 20400; day++) {
    const before = ids(s)
    s.daily = questsOf(s, day)
    assert.equal(s.daily.length, DAILY)
    assert.deepEqual(ids(s).map(id => Math.floor(id / 3)), [0, 1, 2])
    assert.ok(ids(s).every(id => !before.includes(id)), `day ${day}`)
    assert.ok(s.daily.every(q => q.done === 0 && !q.paid))
    mixes.add(ids(s).join())
  }
  assert.equal(mixes.size, 27)
  for (const quest of QUESTS) assert.ok(quest.text.length <= 11 && quest.needs.length === 4)
  // Nobody is asked for what they have never seen.
  const fresh = progress(20)
  for (let day = 1; day < 60; day++) {
    fresh.daily = questsOf(fresh, day)
    assert.ok(ids(fresh).every(id => id !== 5 && id !== 8))
  }
  for (const [rebirths, rank] of [[0, 0], [1, 1], [2, 1], [3, 2], [6, 2], [7, 3], [500, 3]]) {
    for (const q of questsOf({ ...s, rebirths }, 20000)) assert.equal(q.need, QUESTS[q.id].needs[rank])
  }
})

test('the first goals come alone; the quests begin right after them and change at midnight', () => {
  const g = new Game(progress(31, { goal: GUIDE.length - 1, evolved: UNITS.map((_, i) => Number(i === 1)) }))
  assert.deepEqual(g.today(500), { gems: 0, chests: 0 })
  assert.deepEqual([g.s.day, g.s.daily], [0, []])
  assert.equal(tasks(g.s).length, 1)
  assert.ok(g.claim())
  assert.equal(guided(g.s), false)
  assert.deepEqual(tasks(g.s), [])
  g.today(500)
  const quests = structuredClone(g.s.daily)
  assert.equal(quests.length, DAILY)
  g.s.daily[0].done = 1
  g.today(500)
  assert.equal(g.s.daily[0].done, 1, 'the same day changes nothing')
  assert.deepEqual(restored(g.s), g.s)
  g.today(501)
  assert.notDeepEqual(ids(g.s), quests.map(q => q.id))
  assert.equal(g.s.daily[0].done, 0)
})

test('finished quests pay once, also when the day ends before anybody collects them', () => {
  const quest = (id, need, done, paid = false) => ({ id, need, done, paid })
  const g = new Game(progress(201, { day: 7, daily: [quest(0, 50, 50), quest(3, 2, 2), quest(6, 3, 2)] }))
  const prize = questGems(g.s), events = []
  g.emit = e => { if (e.type === 'goal') events.push([e.prize, e.amount]) }
  assert.equal(g.claim(2), false, 'not finished yet')
  assert.equal(g.claim(1).prize, 'chest')
  assert.deepEqual([g.s.gems, g.s.chests, g.s.goal], [0, 1, GUIDE.length + 1])
  assert.equal(g.claim(1), false)
  assert.ok(g.claim())
  assert.equal(g.claim(), false)
  assert.deepEqual([g.s.gems, g.s.chests, g.s.goal], [prize, 1, GUIDE.length + 2])
  assert.deepEqual(events, [['chest', 1], ['gem', prize]])
  assert.deepEqual(tasks(g.s).map(t => t.state), ['paid', 'paid', 'open'])
  g.s.daily[2].done = 3
  assert.deepEqual(g.today(8), { gems: prize, chests: 0 })
  assert.equal(events.length, 2, 'the page tells about it in its own way')
  assert.deepEqual([g.s.gems, g.s.goal], [prize * 2, GUIDE.length + 3])
  assert.deepEqual(g.today(8), { gems: 0, chests: 0 })
  assert.deepEqual(g.today(9), { gems: 0, chests: 0 }, 'unfinished quests simply go')
})

test('the gems of a day match one more rebirth at the best floor', () => {
  for (const best of [100, 200, 500, 1000, 1900]) {
    assert.ok(Math.abs(questGems(progress(5, { best })) * 2 - rebirthGems(progress(best + 1))) <= 1, `${best}`)
  }
  assert.equal(questGems(progress(5)), 5)
})

test('whoever is stuck in front of a boss can still finish every quest', () => {
  const levels = UNITS.map(u => !u.stars && u.hire < 4e5 ? 42 : 0)
  const seen = new Set()
  for (const day of [1, 2, 3]) {
    const g = new Game(progress(50, { gold: 0, levels, gilded: 1, skies: 1, seconds: SKY_PERIOD - 120 }))
    g.today(day)
    const army = shopOrder(g.s).filter(i => g.s.levels[i])
    let seconds = 0
    for (; tasks(g.s).some(t => t.state !== 'paid') && seconds < 3600; seconds++) {
      g.summon()
      g.cast(0)
      g.cast(1)
      g.catchSkyChest()
      g.learn(3)
      for (const i of army) g.train(i)
      if (g.claim()) seen.add(g.s.goal)
      for (let i = 0; i < 4; i++) {
        if (g.s.floor === 50) g.moveFloor(46)
        g.advance(0.25)
      }
    }
    assert.ok(seconds < 900, `day ${day} takes ${seconds} seconds: ${JSON.stringify(g.s.daily)}`)
    assert.equal(g.s.reached, 50)
    assert.equal(g.s.goal, GUIDE.length + DAILY)
  }
})

test('achievements pay every step once, several at a time, and stay hidden until they are met', () => {
  for (const { key, text, steps } of TROPHIES) {
    assert.ok(text.length <= 8 && steps.length <= 20, key)
    assert.ok(steps.every((n, i) => n > (steps[i - 1] ?? 0)), key)
  }
  assert.equal(new Set(TROPHIES.map(t => t.key)).size, TROPHIES.length)
  const g = new Game(progress(8))
  const kills = trophy('kills')
  assert.deepEqual(standing(g.s, trophy('raids')).state, 'hidden')
  assert.deepEqual(standing(g.s, kills), { have: 0, need: 50, share: 0, reached: 0, taken: 0, gems: 1, state: 'open' })
  assert.equal(g.collect('kills'), 0)
  assert.equal(g.collect('nobody'), 0)
  g.s.kills = 499
  assert.deepEqual(standing(g.s, kills), { have: 200, need: 200, share: 1, reached: 2, taken: 0, gems: 1 + 2, state: 'ready' })
  let paid = 0
  g.emit = e => { if (e.type === 'trophy') paid += e.gems }
  assert.equal(g.collect('kills'), 3)
  assert.equal(g.collect('kills'), 0)
  assert.deepEqual([g.s.gems, paid, g.s.trophies.kills], [3, 3, 2])
  assert.deepEqual([standing(g.s, kills).need, standing(g.s, kills).state], [500, 'open'])
  g.s.kills = 1e9
  assert.ok(g.collect('kills') > 10000)
  assert.equal(standing(g.s, kills).state, 'done')
  assert.deepEqual(restored(g.s), g.s)
  // The bar of an amount that grows by factors moves with its number of digits.
  const gold = trophy('gold')
  const share = earned => standing(progress(8, { earned, trophies: { gold: 1 } }), gold).share
  assert.equal(share(1e4), 0)
  assert.ok(Math.abs(share(1e6) - 0.5) < 1e-9)
  assert.equal(share(1e8), 1)
  assert.equal(standing(progress(8), gold).share, 0)
})

test('the book has a page with a line for everybody; only the companions show more than one that is still blank', () => {
  const s = freshGame(4)
  const all = CHAPTERS.flatMap(chapter => chapter.pages(s))
  assert.equal(all.length, UNITS.length + SLIME_VARIANTS.length - 1 + FOES.length + RELICS.length + FAMILIARS.length)
  assert.equal(new Set(all.map(p => p.key)).size, all.length)
  assert.equal(new Set(all.map(p => p.name)).size, all.length)
  assert.ok(all.every(p => p.name && p.line && p.line.length <= 24), all.find(p => !p.line || p.line.length > 24)?.name)
  assert.equal(trophy('book').steps.at(-1), all.length)
  for (const chapter of CHAPTERS.keys()) {
    const pages = readable(s, chapter)
    assert.equal(pages.filter(p => !p.known).length, CHAPTERS[chapter].name === '相棒' ? FAMILIARS.length : 1)
    assert.equal(pages.at(-1).known, false)
  }
  assert.deepEqual(readable(s, 0).map(p => p.name), ['スライム', 'コウモリ', 'ゴブリン'])
  assert.equal(found(s), 2)
  // With everything found nothing is missing any more.
  Object.assign(s, {
    met: UNITS.map(() => 1), called: SLIME_VARIANTS.map((_, i) => Number(i > 0)), slain: FOES.map(() => 1), relics: RELICS.map(() => 1),
    pals: FAMILIARS.map(() => 1),
  })
  assert.equal(found(s), all.length)
  assert.ok(CHAPTERS.every((_, i) => readable(s, i).every(p => p.known)))
})

test('first meetings turn up in the book, are counted there and outlast a rebirth', () => {
  const g = new Game(progress(1))
  let steps = 0
  while (g.s.reached <= 100 && steps++ < 2e5) {
    g.s.hp = Math.min(g.s.hp, 1)
    if (steps % 4 === 0) g.summon()
    g.catchSkyChest()
    g.advance(0.05)
  }
  assert.equal(g.s.reached, 101)
  // A straight climb beats every squad once, which is also what an old save without these numbers gets.
  assert.deepEqual(g.s.slain, provenVictims(g.s))
  assert.equal(g.s.slain.reduce((a, b) => a + b, 0), g.s.kills)
  assert.equal(g.s.called[0], 0)
  assert.ok(g.s.sent[1] > 0 && g.s.sent[0] === 0)
  g.s.gold = 1e7
  assert.ok(g.train(2))
  assert.equal(g.openAllChests()[0].relic, 0)
  const count = key => g.s.news.filter(k => k === key).length
  for (const key of ['foe0', 'foe8', 'ally2', 'relic0']) assert.equal(count(key), 1, key)
  assert.equal(count('ally1'), 0, 'the bat was there from the start')
  assert.deepEqual(new Set(g.s.news).size, g.s.news.length)
  const kept = ['slain', 'called', 'sent', 'gilded', 'skies', 'day', 'daily', 'trophies', 'met']
  g.today(3)
  g.collect('floor')
  const before = structuredClone(Object.fromEntries(kept.map(key => [key, g.s[key]])))
  assert.ok(g.rebirth())
  for (const key of kept) assert.deepEqual(g.s[key], before[key], key)
  assert.ok(g.befriend(0))
  assert.equal(count('pal0'), 1, 'and somebody new comes along')
  assert.deepEqual(readable(g.s, 3).map(p => p.known), FAMILIARS.map((_, i) => i === 0))
  assert.ok(g.train(2))
  assert.equal(count('ally2'), 1, 'hiring again is no news')
  assert.deepEqual(restored(g.s), g.s)
})

test('games from before the book get what they must have seen, and start fresh with the rest', () => {
  const old = { ...progress(141, { best: SUMMIT + 140, tower: 2, rebirths: 9, stars: 9 * 20, familiar: 0, raids: 18, goal: 55, tally: 20 }) }
  for (const key of ['slain', 'called', 'sent', 'news', 'gilded', 'skies', 'day', 'daily', 'trophies', 'pals']) delete old[key]
  const s = restored(old)
  const guards = [...Array(SUMMIT).keys(), ...Array(140).keys()].flatMap(i => formation(i + 1)).length
  assert.equal(s.slain.reduce((a, b) => a + b, 0), guards + 18)
  assert.deepEqual([s.tally, s.goal, s.day, s.daily, s.news, s.trophies], [0, 55, 0, [], [], {}])
  assert.deepEqual([s.gilded, s.skies, ...s.called, ...s.sent], Array(2 + SLIME_VARIANTS.length + UNITS.length).fill(0))
  assert.deepEqual(restored(s), s)
  new Game(s).today(9)
  assert.equal(s.daily.length, DAILY)
  // The goal that now comes back as a quest was the last one of the first steps.
  assert.deepEqual(restored({ ...old, goal: GUIDE.length, tally: 0 }).daily, [])
})

test('odd records are dropped without losing the game; impossible counts are refused', () => {
  const g = new Game(progress(41, { day: 5, chests: 1 }))
  g.today(6)
  g.openChest()
  g.collect('floor')
  const { s } = g
  assert.deepEqual(restored(s), s)
  const quests = s.daily
  const without = { ...s, day: 0, daily: [] }
  for (const daily of [
    undefined, 'x', {}, quests.slice(1), [...quests, quests[0]], [null, ...quests.slice(1)],
    ...[{ id: 9 }, { id: -1 }, { id: '1' }, { need: 0 }, { done: -1 }, { done: 1e7 }, { paid: 1 }, { paid: true }]
      .map(patch => [{ ...quests[0], ...patch }, ...quests.slice(1)]),
  ]) assert.deepEqual(restored({ ...s, daily }), without, JSON.stringify(daily))
  assert.deepEqual(restored({ ...s, day: -1 }), without)
  assert.deepEqual(restored({ ...s, daily: quests.map(q => ({ ...q, html: '<b>' })) }), s)
  assert.deepEqual(restored({ ...s, news: ['relic0', 'relic0', 'relic5', 'ally99', '<b>', 7, null] }).news, ['relic0'])
  assert.deepEqual(restored({ ...s, news: 'x' }).news, [])
  assert.deepEqual(restored({ ...s, trophies: { floor: 1, kills: 99, gold: -1, raids: 0, book: '1', other: 3 } }).trophies, { floor: 1 })
  assert.deepEqual(restored({ ...s, trophies: null }).trophies, {})
  for (const patch of [
    { slain: [] }, { slain: FOES.map(() => -1) }, { slain: null }, { called: undefined }, { sent: UNITS.map(() => 0.5) },
    { gilded: -1 }, { gilded: undefined }, { skies: Infinity },
  ]) assert.equal(restored({ ...s, ...patch }), undefined, JSON.stringify(patch))
})
