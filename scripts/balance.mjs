import { Game } from '../src/game.ts'
import { tasks } from '../src/goals.ts'
import {
  LEVEL_CAP, MAGIC, MORALE_CAP, PAL_ORDER, RAID_LAPS, STAGES, UNITS, blessingCost, canHire, evolveCost, floorBelow, fmt,
  unitCost, unitPower, spawnPeriod, pace, swings, maxDemons, BATCHES, quote, spellCost,
} from '../src/rules.ts'
import { TROPHIES } from '../src/trophies.ts'
import { pathToFileURL } from 'node:url'

const byPrice = [...UNITS.keys()].sort((a, b) => UNITS[b].hire - UNITS[a].hire || b - a)

function weight(s, i, n, hold) {
  const level = s.levels[i]
  s.levels[i] = n
  const factor = i === 0 ? (hold ? maxDemons(s) / pace(s, i) : 0)
    : swings(s, i) / spawnPeriod(s, i)
  const value = unitPower(s, i, n, false) * factor
  s.levels[i] = level
  return value
}

export function spend(game, mode) {
  const s = game.s
  const hold = mode === 'active'
  if (mode === 'none') return
  if (mode === 'simple') {
    for (const i of byPrice) if (!s.levels[i] && game.train(i)) return
    const i = byPrice.find(i => s.levels[i] > 0)
    game.train(i, Infinity)
    return
  }
  for (let i = 0; i < MAGIC.length; i++) {
    if (s.gold > 4 * spellCost(s, i) && (i === 3 || i === 4 || i === 7 || i === 8 || i === 9 || hold)) game.learn(i)
  }
  for (let n = 0; n < 80; n++) {
    let best = 0, unit = -1
    for (const i of byPrice) {
      const lvl = s.levels[i]
      if ((!hold && i === 0) || !canHire(s, i) || lvl >= LEVEL_CAP) continue
      const price = unitCost(i, lvl, s)
      if (price > s.gold) continue
      const score = (weight(s, i, lvl + 1, hold) - weight(s, i, lvl, hold)) / price
      if (score > best) {
        best = score
        unit = i
      }
      if (lvl === 0 && i > 1) { unit = i; break }
    }
    if (unit < 0 || !game.train(unit, quote(s, unit, Infinity).amount > 17 ? BATCHES[1] : 1)) break
  }
}

// What a player does between two visits to the shop: collect rewards, unlock the next companion once the gems are there,
// evolve current main allies when gems beat the cost of permanent contracts, and go down for a goal or from a boss until strong enemies pay their bonus.
// Two hours of play make a day with its own quests.
export function tend(game, day = 7200) {
  const s = game.s
  game.today(1 + Math.floor(s.seconds / day))
  while (game.claim()) { /* one goal may already be met when it appears */ }
  for (const { key } of TROPHIES) game.collect(key)
  game.catchSkyChest()
  const missing = PAL_ORDER.find(i => !s.pals[i])
  if (game.befriend(missing)) game.chooseFamiliar(missing)
  const wanted = place => tasks(s).some(t => t.state === 'open' && t.place === place)
  const contract = Math.min(...s.blessings.map((_, i) => blessingCost(s, i)))
  const mains = byPrice.filter(i => i > 0 && s.levels[i] > 0).slice(0, 2)
  const candidate = wanted('evolve')
    ? (mains[0] ?? 1)
    : mains.find(i => s.evolved[i] < STAGES && evolveCost(s, i) <= contract * 6)
  if (candidate !== undefined) game.evolve(candidate)
  const errand = wanted('below') && s.reached > 2
  const blocked = s.reached % 10 === 0 && s.morale < MORALE_CAP && s.bossSeconds > 25
  if (s.floor < s.reached || !errand && !blocked) return
  // Just far enough to meet a strong enemy on the way back up.
  let floor = s.floor
  for (let laps = s.laps; laps <= RAID_LAPS && floor > 1; laps++) floor = floorBelow(floor)
  game.moveFloor(floor)
}

export function play({ mode = 'active', seed = 91, seconds = 3600, goal = 100, initial, interval = 5, log = false, full = false } = {}) {
  const game = new Game(initial)
  game.s.seed = seed
  game.start()
  const times = []
  let last = 0, longest = 0, slow = 0
  game.emit = e => {
    if (e.type !== 'floor' || e.revisit) return
    const s = game.s
    times[e.floor] = s.seconds
    if (s.seconds - last > longest) {
      longest = s.seconds - last
      slow = e.floor
    }
    if (log && (e.floor % 5 === 0 || e.floor <= 3)) {
      console.log(e.floor, Math.round(s.seconds) + '秒', (s.seconds - last).toFixed(1) + 's', fmt(s.earned), s.levels.join('/'), '魔法',s.magic.join('/'))
    }
    last = s.seconds
  }
  for (let i = 0; i < seconds * 4 && game.s.floor <= goal && !game.s.summit; i++) {
    if (mode === 'active') {
      game.summon()
      game.cast(0)
      game.cast(1)
    }
    if (i % (interval * 4) === 0) {
      if (mode !== 'none' && game.s.chests > 0) game.openAllChests()
      spend(game, mode)
    }
    if (full && i % 8 === 0) tend(game)
    game.advance(0.25)
  }
  if (log) console.log(mode, '到達', game.s.floor, '最長',slow, Math.round(longest), '秒')
  return { game, times }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const mode of ['active', 'auto', 'simple', 'none']) {
    console.log(mode, '突破階 / 累計時間 / 1階の所要時間 / 累計G / 各レベル')
    play({ mode, seconds: mode === 'none' ? 300 : 3600, interval: mode === 'active' ? 5 : 15, log: true, full: mode === 'active' || mode === 'auto' })
  }
}
