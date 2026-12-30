import {
  BATCHES, BLESSINGS, BOSS_BONUS_TIME, CHEST_EVERY, DEEP, FAMILIARS, FAMILIAR_PERIOD, GIANT, GIANT_CHANCE, GOLDEN_CHANCE,
  GOLDEN_GOLD, MAGIC, MORALE_CAP, MORALE_PCT, RAID_GOLD, RANKS, RELICS, SIDE_BY_SIDE, SKY_WINDOW, SLIME_VARIANTS, SUMMIT, TICK, UNITS,
  blessingPower, bonusPower, bossMagicMult, bounty, canBefriend, canEvolve, canGlow, clearedBefore, contractQuote, critChance, evolveCost, floorAbove, foeIndex, freshGame,
  frontierLife, garrisonRate, goldMultiplier, guaranteedChest, isRanged, levelCap, maxDemons, movement, newLife, offlineReward, opponentLife, opponents, pace,
  pickSlimeVariant, plainPower, quote, raiding, rebirthChests, rebirthGems, relicAmount, relicFloor,
  relicPower, relicRank, repeatChestChance, skyTime, spawnPeriod, spellDuration, spellQuote, spellRest, stamina, swings, teamwork,
  travelFactor, unitCost, unitPower, variantChance,
} from './rules.ts'
import type { Progress } from './rules.ts'
import { GUIDE, QUESTS, guided, questsOf, tasks } from './goals.ts'
import type { Deed, Prize, Task } from './goals.ts'
import { TROPHIES, standing } from './trophies.ts'

export interface Fighter {
  id: number
  kind: number
  variant: number
  x: number
  age: number
  attacks: number
  wait: number
  swing: number
}

export interface ChestReward {
  relic: number
  level: number
  first: boolean
  remaining: number
}

export type GameEvent =
  | { type: 'hit', fighter: number, kind: number, variant: number, x: number, target: number, floor: number, value: number, critical: boolean, bonusGold?: number }
  | { type: 'defeat', x: number, target: number, floor: number, value: number, golden: boolean }
  | { type: 'spawn', kind: number, variant: number, x: number, auto: boolean }
  | { type: 'blocked' }
  | { type: 'retire', fighter: Fighter }
  | { type: 'floor', floor: number, chest: boolean, double?: boolean, gems: number, revisit?: boolean }
  | { type: 'travel', floor: number }
  | { type: 'chest', relic: number, level: number, first: boolean, remaining: number }
  | { type: 'recruit' | 'blessing' | 'familiar' | 'befriend', index: number }
  | { type: 'spell', index: number, again: boolean }
  | { type: 'upgrade', index: number, from: number }
  | { type: 'evolve', index: number, stage: number }
  | { type: 'goal', prize: Prize, amount: number }
  | { type: 'trophy', gems: number }
  | { type: 'raid', floor: number, won: boolean, gained: boolean }
  | { type: 'golden', x: number }
  | { type: 'record', floor: number }
  | { type: 'rebirth', gems: number, chests: number, climbed: boolean }

export function enemyX(n: number, target: number) {
  return n === 1 ? 0.68 : n === 2 ? 0.585 + target * 0.215 : 0.506 + target * 0.166
}

export class Game {
  s: Progress
  army: Fighter[] = []
  arrival = UNITS.map((_, i) => i * 0.14)
  freeze = 0
  emit: (event: GameEvent) => void = () => {}
  // The best floor of earlier runs, until this one passes it.
  record = 0
  private serial = 0
  private remainder = 0
  private incomeCounter = 0
  private income = 0
  private autoCountdown = 10
  private familiarWait = FAMILIAR_PERIOD / 2
  private springWait = Infinity
  // The fraction of a strike each kind has left over. It goes to the next of that kind to spawn.
  private spare = UNITS.map(() => 0)

  constructor(progress = freshGame()) {
    this.s = progress
    this.markRecord()
    this.refresh()
  }

  private random() {
    this.s.seed = (Math.imul(this.s.seed, 1664525) + 1013904223) >>> 0
    return this.s.seed / 0x100000000
  }

  private refresh() {
    this.income = garrisonRate(this.s)
  }

  start() {
    if (this.s.started) return
    this.s.started = true
    this.refresh()
  }

  private earn(amount: number) {
    this.s.gold += amount
    this.s.earned += amount
  }

  private markRecord() {
    const { s } = this
    const best = s.best - (s.tower - 1) * SUMMIT
    this.record = best >= s.reached ? best : 0
  }

  private did(deed: Deed, times = 1) {
    const s = this.s
    if (guided(s)) {
      const { need, deed: wanted } = GUIDE[s.goal]
      if (wanted === deed) s.tally = Math.min(need, s.tally + times)
    } else for (const quest of s.daily) {
      if (QUESTS[quest.id].deed === deed) quest.done = Math.min(quest.need, quest.done + times)
    }
  }

  // Hands out the reward of a finished goal or quest: the one in the given place, or the first one that is ready.
  claim(slot?: number): Task | false {
    const s = this.s
    const task = tasks(s).find(t => t.state === 'ready' && (slot === undefined || t.slot === slot))
    if (!task) return false
    this.settle(task)
    this.emit({ type: 'goal', prize: task.prize, amount: task.amount })
    return task
  }

  private settle({ slot, prize, amount }: Task) {
    const s = this.s
    if (prize === 'gold') this.earn(amount)
    else if (prize === 'gem') s.gems += amount
    else s.chests += amount
    if (guided(s)) s.tally = 0
    else s.daily[slot].paid = true
    s.goal++
  }

  // A new day brings new quests. Whatever was finished before is paid out, even if nobody came to collect it.
  today(day: number) {
    const s = this.s, late = { gems: 0, chests: 0 }
    if (guided(s) || s.day === day) return late
    for (const task of tasks(s)) {
      if (task.state !== 'ready') continue
      this.settle(task)
      if (task.prize === 'gem') late.gems += task.amount
      else late.chests += task.amount
    }
    s.daily = questsOf(s, day)
    s.day = day
    return late
  }

  // Collects every step of an achievement that has been reached.
  collect(key: string) {
    const s = this.s, trophy = TROPHIES.find(t => t.key === key)
    if (!trophy) return 0
    const { state, reached, gems } = standing(s, trophy)
    if (state !== 'ready') return 0
    s.trophies[key] = reached
    s.gems += gems
    this.emit({ type: 'trophy', gems })
    return gems
  }

  evolve(index: number) {
    const s = this.s
    if (!canEvolve(s, index)) return false
    s.gems -= evolveCost(s, index)
    const stage = ++s.evolved[index]
    this.refresh()
    this.emit({ type: 'evolve', index, stage })
    return true
  }

  private spawn(kind: number, variant = 0, auto = false) {
    const strikes = swings(this.s, kind, variant) + this.spare[kind]
    const attacks = Math.floor(strikes + 1e-9)
    this.spare[kind] = strikes - attacks
    const u: Fighter = {
      id: ++this.serial, kind, variant, x: 0.15, age: 0, attacks, wait: 0, swing: 0,
    }
    this.army.push(u)
    if (kind) this.s.sent[kind]++
    else if (variant && !this.s.called[variant]++) this.s.news.push('slime' + variant)
    this.emit({ type: 'spawn', kind, variant, x: u.x, auto })
    return u
  }

  get demons() {
    let count = 0
    for (const u of this.army) if (u.kind === 0) count++
    return count
  }

  get canSummon() {
    return !this.s.summit && this.demons < maxDemons(this.s)
  }

  get skyPhase() {
    const s = this.s
    const { flight, elapsed } = skyTime(s.seconds)
    return s.started && !s.summit && flight > s.skyClaim && elapsed < SKY_WINDOW ? elapsed / SKY_WINDOW : -1
  }

  catchSkyChest() {
    if (this.skyPhase < 0) return 0
    this.s.skyClaim = skyTime(this.s.seconds).flight
    const gold = Math.ceil(3 * bounty(this.s.floor) * goldMultiplier(this.s, false))
    this.earn(gold)
    this.s.skies++
    this.did('sky')
    return gold
  }

  private triggers(i: number) {
    const chance = relicAmount(i, this.s.relics[i])
    return chance > 0 && this.random() * 100 < chance
  }

  summon() {
    if (this.s.summit) return false
    const free = maxDemons(this.s) - this.demons
    if (free <= 0) {
      this.emit({ type: 'blocked' })
      return false
    }
    this.start()
    this.call(free >= 2 && this.triggers(DEEP.twins) ? 2 : 1)
    return true
  }

  private call(count: number, auto = false) {
    this.s.summons += count
    this.did('summon', count)
    for (let i = 0; i < count; i++) {
      // Disjoint rolls keep the four mutation probabilities intact.
      const roll = this.random()
      const variant = roll >= 1 - GIANT_CHANCE ? GIANT : roll < variantChance(this.s) ? pickSlimeVariant(this.random()) : 0
      this.spawn(0, variant, auto)
    }
  }

  // The spring sends out one slime after the other. While all places are taken, the next one waits for the first that is free.
  private flow() {
    const period = relicAmount(DEEP.spring, this.s.relics[DEEP.spring])
    if (!period) return
    this.springWait = Math.min(this.springWait, period) - TICK
    if (this.springWait > 1e-9 || !this.canSummon) return
    this.springWait = period
    this.call(1, true)
  }

  train(index: number, batch = 1) {
    if (!UNITS[index] || !BATCHES.includes(batch)) return false
    const s = this.s
    const { price, amount } = quote(s, index, batch)
    if (amount === 0 || s.gold < price) return false
    this.start()
    const first = !s.levels[index]
    s.gold -= price
    s.levels[index] += amount
    this.did('train', amount)
    if (first) this.join(index)
    this.refresh()
    this.emit(first ? { type: 'recruit', index } : { type: 'upgrade', index, from: s.levels[index] - amount })
    return true
  }

  private join(index: number) {
    this.arrival[index] = 0
    if (!this.s.met[index]) this.s.news.push('ally' + index)
    this.s.met[index] = 1
  }

  toggleAutomation() {
    if (this.s.rebirths === 0) return false
    this.s.autoTrain = !this.s.autoTrain
    this.autoCountdown = 10
    return true
  }

  private reinforce() {
    const s = this.s
    const price = (i: number) => s.levels[i] < levelCap(i) ? unitCost(i, s.levels[i], s) : Infinity
    // What one point of attack is worth in a second of battle. Nobody knows how often the player summons: half of the slimes are there.
    const worth = s.levels.map((_, i) => bonusPower(s, i, false) * (i ? swings(s, i) / spawnPeriod(s, i) : maxDemons(s) / 2 / pace(s, 0)))
    // Whoever is not here yet comes first. The price counts twice, or the strongest ally would take everything. Like this each one
    // gets gold in proportion to its strength, and waits a while in front of a breakthrough. (The square of a price would be too large
    // a number near the summit.)
    const rate = (i: number) => !s.levels[i] ? Infinity
      : worth[i] * (plainPower(i, s.levels[i] + 1) - plainPower(i, s.levels[i])) / costs[i] / costs[i]
    const costs = s.levels.map((_, i) => price(i)), rates = s.levels.map((_, i) => rate(i))
    // Manual buying remains useful: only half of the wallet is available to the quartermaster.
    let budget = s.gold * 0.5
    for (;;) {
      let chosen = -1
      for (let i = 0; i < costs.length; i++) {
        if (costs[i] > budget) continue
        if (chosen < 0 || rates[i] > rates[chosen] || rates[i] === rates[chosen] && costs[i] < costs[chosen]) chosen = i
      }
      if (chosen === -1) break
      if (s.levels[chosen] === 0) this.join(chosen)
      this.did('train')
      s.gold -= costs[chosen]
      budget -= costs[chosen]
      s.levels[chosen]++
      costs[chosen] = price(chosen)
      rates[chosen] = rate(chosen)
    }
    this.refresh()
  }

  learn(index: number, batch = 1) {
    if (!MAGIC[index] || !BATCHES.includes(batch)) return false
    const s = this.s
    const { price, amount } = spellQuote(s, index, batch)
    if (amount === 0 || s.gold < price) return false
    this.start()
    s.gold -= price
    s.magic[index] += amount
    this.did('learn', amount)
    this.refresh()
    this.emit({ type: 'upgrade', index: index + UNITS.length, from: s.magic[index] - amount })
    return true
  }

  cast(index: number) {
    if ((index !== 0 && index !== 1) || this.s.cooldown[index] > 0 || this.s.summit) return false
    this.start()
    this.invoke(index)
    return true
  }

  private invoke(index: number, again = false) {
    const duration = spellDuration(this.s, index)
    this.s.active[index] = duration
    this.s.cooldown[index] = duration + spellRest(this.s, index)
    this.did('cast')
    this.emit({ type: 'spell', index, again })
  }

  bless(index: number, batch = 1) {
    if (!BLESSINGS[index] || !BATCHES.includes(batch)) return false
    const { amount, price } = contractQuote(this.s, index, batch)
    if (!amount || this.s.gems < price) return false
    this.s.gems -= price
    this.s.blessings[index] += amount
    this.refresh()
    this.emit({ type: 'blessing', index })
    return true
  }

  // Nobody travels alone: the first familiar to join comes along at once.
  befriend(index: number) {
    const s = this.s
    if (!canBefriend(s, index)) return false
    s.gems -= FAMILIARS[index].gems
    s.pals[index] = 1
    s.news.push('pal' + index)
    if (s.familiar < 0) s.familiar = index
    this.refresh()
    this.emit({ type: 'befriend', index })
    return true
  }

  chooseFamiliar(index: number) {
    if (!this.s.pals[index] || this.s.familiar === index) return false
    this.s.familiar = index
    this.refresh()
    // Trading places never refreshes the attack timer.
    this.emit({ type: 'familiar', index })
    return true
  }

  private drawRelic() {
    const s = this.s
    if (!s.relics[0]) return 0
    const open = (rank: number) => RELICS.map((_, i) => i).filter(i => relicRank(i) === rank && s.best >= relicFloor(i) &&
      (!RELICS[i].cap || s.relics[i] < RELICS[i].cap))
    // A rank that has nothing to give, or nothing yet, leaves its share to the one below.
    let rank = RANKS.length - 1, roll = this.random() * 100
    while (rank && (roll -= RANKS[rank].pct) >= 0) rank--
    while (rank && !open(rank).length) rank--
    let pool = open(rank)
    // The common ones grow side by side.
    if (!rank) {
      const least = Math.min(...pool.map(i => s.relics[i]))
      pool = pool.filter(i => s.relics[i] <= least + 1)
    }
    return pool[Math.floor(this.random() * pool.length)]
  }

  openChest(): ChestReward | null {
    const s = this.s
    if (s.chests <= 0) return null
    s.chests--
    const relic = this.drawRelic()
    const first = s.relics[relic] === 0
    const prior = relic === DEEP.hammer ? opponentLife(s) : 0
    const boss = prior && s.woundHp ? frontierLife(s) : 0
    const level = ++s.relics[relic]
    if (first) s.news.push('relic' + relic)
    if (s.rebirths && s.glow < 0 && first && relic === 0) s.glow = relic
    if (prior) {
      // Keep the fraction of health left, even on a damaged boss parked above the army.
      const scale = (hp: number, from: number, to: number) => Math.min(to, Math.ceil(hp * (to / from)))
      s.hp = scale(s.hp, prior, opponentLife(s))
      if (boss) s.woundHp = scale(s.woundHp, boss, frontierLife(s))
    }
    this.refresh()
    const result: ChestReward = { relic, level, first, remaining: s.chests }
    this.emit({ type: 'chest', ...result })
    return result
  }

  openAllChests(): ChestReward[] {
    const results: ChestReward[] = []
    while (this.s.chests > 0) {
      const reward = this.openChest()
      if (reward) results.push(reward)
    }
    return results
  }

  rebirth() {
    const old = this.s
    const gems = rebirthGems(old)
    if (!gems) return false
    const chests = rebirthChests(old)
    const tower = old.tower + Number(old.summit)
    const { gold, slime, allies } = newLife(old)
    this.s = {
      ...freshGame(old.seed), gems: old.gems + gems, rebirths: old.rebirths + 1, started: true,
      autoTrain: old.autoTrain, pals: old.pals.slice(), familiar: old.familiar,
      tower, skyClaim: old.skyClaim,
      relics: old.relics.slice(), chests: old.chests + chests, blessings: old.blessings.slice(), best: old.best, earned: old.earned,
      seconds: old.seconds, summons: old.summons, kills: old.kills, raids: old.raids,
      evolved: old.evolved.slice(), met: old.met.slice(), goal: old.goal, tally: old.tally,
      slain: old.slain.slice(), called: old.called.slice(), sent: old.sent.slice(), news: old.news.slice(),
      gilded: old.gilded, skies: old.skies, day: old.day, daily: old.daily.map(q => ({ ...q })), trophies: { ...old.trophies },
      gold,
    }
    const owned = RELICS.map((_, i) => i).filter(i => canGlow(i) && old.relics[i])
    const candidates = owned.length > 1 ? owned.filter(i => i !== old.glow) : owned
    if (candidates.length) this.s.glow = candidates[Math.floor(this.random() * candidates.length)]
    this.s.hp = opponentLife(this.s)
    this.markRecord()
    this.army = []
    this.arrival.fill(0)
    this.s.levels[0] = slime
    // Whoever kept their promise marches in one after the other, behind the bat.
    allies.forEach((ally, place) => {
      this.s.levels[ally] = 1
      this.join(ally)
      this.arrival[ally] = (place + 1) * 0.14
    })
    this.freeze = this.incomeCounter = this.remainder = 0
    this.autoCountdown = 10
    this.familiarWait = FAMILIAR_PERIOD / 2
    this.refresh()
    this.emit({ type: 'rebirth', gems, chests, climbed: old.summit })
    return true
  }

  // Brings the army to a floor and lines up its opponents. Now and then one of them is made of gold.
  private enter(floor: number, lucky: boolean) {
    const s = this.s
    s.floor = floor
    s.target = 0
    s.bossSeconds = 0
    const n = opponents(s).length
    const chance = GOLDEN_CHANCE + relicAmount(DEEP.bell, s.relics[DEEP.bell]) / 100
    s.golden = lucky && n > 1 && this.random() < chance ? Math.floor(this.random() * n) : -1
    s.hp = opponentLife(s)
    // The boss at the frontier still has the wounds from before the army went down.
    if (floor === s.reached && s.woundHp) {
      s.hp = s.woundHp
      s.bossSeconds = s.woundTime
      s.woundHp = s.woundTime = 0
    }
    if (s.golden >= 0) this.emit({ type: 'golden', x: enemyX(n, s.golden) })
  }

  private regroup(pause: number) {
    this.freeze = pause * travelFactor(this.s)
    for (const ally of this.army) {
      ally.x = 0.15 + (ally.id % 5) * 0.026
      ally.wait = Math.min(0.25, ally.wait)
      ally.swing = 0
    }
    this.refresh()
  }

  moveFloor(target: number) {
    const s = this.s
    if (s.summit || !Number.isInteger(target) || target < 1 || target > s.reached || target === s.floor) return false
    this.start()
    if (s.floor === s.reached && s.floor % 10 === 0) {
      s.woundHp = s.hp
      s.woundTime = s.bossSeconds
    }
    // Walking up and down never calls up a golden enemy.
    this.enter(target, false)
    this.regroup(0.2)
    this.emit({ type: 'travel', floor: target })
    return true
  }

  private hit(kind: number, fighter: number, variant = 0) {
    const s = this.s
    const { floor, target } = s
    const v = kind === 0 ? SLIME_VARIANTS[variant] : null
    const critical = (v?.critAlways ?? false) || this.random() < critChance(s)
    const raid = raiding(s)
    const boss = raid || floor % 10 === 0
    const squad = opponents(s).length
    const x = enemyX(squad, target)
    // A single familiar travels with the army and mirrors its strongest fighter's strike.
    const basePower = kind < 0 ? s.levels.reduce((best, lv, i) => lv ? Math.max(best, unitPower(s, i)) : best, 0)
      : unitPower(s, kind)
    const variantMult = v && variant > 0 ? v.powerMult * (variant === GIANT ? 1 : relicPower(s, 10)) : 1
    const power = basePower * variantMult * teamwork(s, kind)
    const matchup = boss
      ? (s.familiar === 2 ? 1.35 : 1) * relicPower(s, 5) * blessingPower(s, 2) * bossMagicMult(s)
        * (floor === s.reached ? 1 + s.morale * MORALE_PCT / 100 : 1)
      : s.familiar === 3 ? 1.25 : 1
    const value = Math.round(power * (critical ? 1 + relicPower(s, 6) : 1) * matchup)
    s.hp = Math.max(0, s.hp - value)
    let bonusGold = 0
    if (v && v.hitGoldPct > 0) {
      bonusGold = Math.max(1, Math.ceil(bounty(floor) * v.hitGoldPct * goldMultiplier(s) * relicPower(s, 10)))
      this.earn(bonusGold)
    }
    this.emit({ type: 'hit', floor, target, x, kind, variant, fighter, value, critical, bonusGold })
    if (s.hp > 0) return
    const golden = s.golden === target
    const fast = boss && s.bossSeconds <= BOSS_BONUS_TIME
    const loot = (s.familiar === 1 || s.familiar === 7 ? 1.2 : 1) * (boss ? relicPower(s, 12) : 1)
    const reward = Math.ceil(bounty(floor) * goldMultiplier(s) * loot / squad
      * (raid ? RAID_GOLD : boss ? fast ? 5 : 3 : floor % 5 === 0 ? 2 : 1) * (golden ? GOLDEN_GOLD * relicPower(s, DEEP.coin) : 1))
    this.earn(reward)
    s.kills++
    this.did('kill')
    if (boss) this.did('boss')
    if (golden) {
      s.gilded++
      this.did('golden')
    }
    const foe = foeIndex(opponents(s)[target])
    if (!s.slain[foe]++) s.news.push('foe' + foe)
    this.emit({ type: 'defeat', floor, target, x, value: reward, golden })
    if (target + 1 < squad) {
      s.target++
      s.hp = opponentLife(s)
      return
    }

    // Below the frontier the army fights its way back up, one floor after the other.
    if (floor < s.reached) {
      const gained = raid && s.morale < MORALE_CAP
      if (raid) {
        s.raids++
        s.laps = 0
        if (gained) s.morale++
        this.did('raid')
      } else if (!boss) s.laps++
      this.enter(floorAbove(s), true)
      this.regroup(0.42)
      this.emit({ type: 'floor', floor, chest: false, gems: 0, revisit: true })
      if (raid) this.emit({ type: 'raid', floor, won: true, gained })
      else if (raiding(s)) this.emit({ type: 'raid', floor: s.floor, won: false, gained: false })
      return
    }

    if (boss) s.morale = 0
    const firstClear = !clearedBefore(s, floor)
    const sureChest = guaranteedChest(s, floor)
    s.best = Math.max(s.best, (s.tower - 1) * SUMMIT + floor)
    const gems = boss && firstClear ? (fast ? 2 : 1) : 0
    s.gems += gems
    const chest = sureChest || floor % CHEST_EVERY === 0 && this.random() * 100 < repeatChestChance(s, floor)
    const double = chest && this.triggers(DEEP.key)
    if (chest) s.chests += double ? 2 : 1
    if (floor === SUMMIT) {
      s.summit = true
      this.army = []
    } else {
      s.reached++
      this.enter(s.reached, true)
      this.regroup(0.42)
    }
    this.refresh()
    this.emit({ type: 'floor', floor, chest, double, gems })
    if (this.record && floor > this.record) {
      this.record = 0
      this.emit({ type: 'record', floor })
    }
  }

  // The clock among the relics turns back the time of a spell that wears off in battle, never while the army rests.
  private timers(dt: number, battle = false) {
    const { active, cooldown } = this.s
    for (let i = 0; i < 2; i++) {
      const ends = active[i] > 0 && active[i] <= dt
      active[i] = Math.max(0, active[i] - dt)
      cooldown[i] = Math.max(0, cooldown[i] - dt)
      if (ends && battle && this.triggers(DEEP.watch)) this.invoke(i, true)
    }
  }

  private step() {
    const s = this.s
    s.seconds += TICK
    this.timers(TICK, true)
    this.flow()
    this.incomeCounter += TICK
    if (this.incomeCounter >= 1 - 1e-9) {
      this.incomeCounter -= 1
      this.earn(this.income * (s.active[1] ? goldMultiplier(s) / goldMultiplier(s, false) : 1))
      if (s.autoTrain && --this.autoCountdown <= 0) {
        this.reinforce()
        this.autoCountdown = 10
      }
    }
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - TICK)
      return
    }
    if (s.floor % 10 === 0 || raiding(s)) s.bossSeconds += TICK
    if (s.familiar >= 0) {
      this.familiarWait -= TICK
      if (this.familiarWait <= 0) {
        this.familiarWait += FAMILIAR_PERIOD
        this.hit(-1, -1)
        if (this.freeze > 0 || s.summit) return
      }
    }
    for (let i = 1; i < UNITS.length; i++) {
      if (!s.levels[i]) continue
      this.arrival[i] -= TICK
      if (this.arrival[i] <= 0) {
        // On fast revisits a unit may cross floors before using all of its strikes.
        // Bound the reserves so instant victories cannot accumulate unlimited troops.
        let present = 0
        for (const u of this.army) if (u.kind === i) present++
        if (present < SIDE_BY_SIDE) this.spawn(i)
        this.arrival[i] += spawnPeriod(s, i)
      }
    }

    const travel = travelFactor(s)
    for (let j = 0; j < this.army.length; j++) {
      const u = this.army[j]
      u.wait -= TICK
      u.age += TICK
      u.swing = Math.max(0, u.swing - TICK)
      const ageCap = u.kind === 0 ? SLIME_VARIANTS[u.variant].ageCap : 12 * stamina(s)
      if (u.attacks <= 0 || u.age > ageCap) {
        if (u.swing === 0) {
          this.army.splice(j--, 1)
          this.emit({ type: 'retire', fighter: u })
        }
        continue
      }
      const sprite = UNITS[u.kind].sprite
      const ranged = isRanged(sprite)
      const goal = enemyX(opponents(s).length, s.target) - (ranged ? 0.31 : 0.12) - (u.id % 5) * 0.026
      const speed = movement(u.kind, u.variant) / travel
      u.x = Math.min(goal, u.x + TICK * speed)
      if (u.x >= goal && u.wait <= 0 && u.age >= 0.23) {
        u.wait = pace(s, u.kind, u.variant)
        u.attacks--
        u.swing = 0.19
        this.hit(u.kind, u.id, u.variant)
        if (this.freeze > 0 || s.summit) return
      }
    }
  }

  advance(seconds: number) {
    if (!this.s.started || this.s.summit || !Number.isFinite(seconds) || seconds <= 0) return
    this.remainder += seconds
    while (this.remainder + 1e-9 >= TICK && !this.s.summit) {
      this.remainder -= TICK
      this.step()
    }
  }

  // Time that goes by without the player. The army rests where it stands. Short-lived buffs cannot be multiplied by it.
  offline(seconds: number) {
    if (!this.s.started || this.s.summit || seconds <= 0 || !Number.isFinite(seconds)) return 0
    this.timers(seconds)
    const payout = offlineReward(this.s, seconds)
    this.earn(payout)
    return payout
  }
}
