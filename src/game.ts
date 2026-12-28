import {
  BATCHES, BLESSINGS, BOSS_BONUS_TIME, COOLDOWN, DURATION, FAMILIARS, FAMILIAR_PERIOD, GOLDEN_CHANCE, GOLDEN_GOLD,
  LEVEL_CAP, MAGIC, MORALE_CAP, MORALE_PCT, RAID_GOLD, RELICS, SLIME_VARIANTS, SUMMIT, TICK, UNITS,
  bossMagicMult, bounty, canEvolve, canHire, contractQuote, critChance, enemyLife, evolveCost, floorAbove, freshGame,
  garrisonRate, goldMultiplier, isRanged, maxDemons, movement, offlineReward, opponentLife, opponents, pace,
  pickSlimeVariant, quote, raiding, rebirthGems, rebirthStars, rebirthStones, relicPower, spawnPeriod, spellCost,
  spellDuration, stamina, startingGold, swings, unitCost, unitPower, variantChance,
} from './rules.ts'
import type { Progress } from './rules.ts'
import { goalAmount, goalAt, goalDone } from './goals.ts'
import type { Deed, Prize } from './goals.ts'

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
  | { type: 'spawn', kind: number, variant: number, x: number }
  | { type: 'blocked' }
  | { type: 'retire', fighter: Fighter }
  | { type: 'floor', floor: number, chest: boolean, gems: number, revisit?: boolean }
  | { type: 'travel', floor: number }
  | { type: 'chest', relic: number, level: number, first: boolean, remaining: number }
  | { type: 'recruit' | 'spell' | 'blessing' | 'familiar', index: number }
  | { type: 'upgrade', index: number, from: number }
  | { type: 'evolve', index: number, stage: number }
  | { type: 'goal', prize: Prize, amount: number }
  | { type: 'raid', floor: number, won: boolean, gained: boolean }
  | { type: 'golden', x: number }
  | { type: 'record', floor: number }
  | { type: 'rebirth', gems: number, stars: number, stones: number, climbed: boolean }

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
    const goal = goalAt(this.s.goal)
    if (goal.deed === deed) this.s.tally = Math.min(goal.need, this.s.tally + times)
  }

  // Hands out the reward of a finished goal and moves on to the next one.
  claim() {
    const s = this.s
    const { need, prize } = goalAt(s.goal)
    if (goalDone(s) < need) return false
    const amount = goalAmount(s)
    if (prize === 'gold') this.earn(amount)
    else if (prize === 'gem') s.gems += amount
    else if (prize === 'chest') s.chests += amount
    else s.stones += amount
    s.goal++
    s.tally = 0
    this.emit({ type: 'goal', prize, amount })
    return true
  }

  evolve(index: number) {
    const s = this.s
    if (!canEvolve(s, index)) return false
    s.stones -= evolveCost(s, index)
    const stage = ++s.evolved[index]
    this.refresh()
    this.emit({ type: 'evolve', index, stage })
    return true
  }

  private spawn(kind: number, variant = 0) {
    const strikes = swings(this.s, kind, variant) + this.spare[kind]
    const attacks = Math.floor(strikes + 1e-9)
    this.spare[kind] = strikes - attacks
    const u: Fighter = {
      id: ++this.serial, kind, variant, x: 0.15, age: 0, attacks, wait: 0, swing: 0,
    }
    this.army.push(u)
    this.emit({ type: 'spawn', kind, variant, x: u.x })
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

  summon() {
    if (this.s.summit) return false
    if (this.demons >= maxDemons(this.s)) {
      this.emit({ type: 'blocked' })
      return false
    }
    this.start()
    this.s.summons++
    this.did('summon')
    const variant = this.random() < variantChance(this.s) ? pickSlimeVariant(this.random()) : 0
    this.spawn(0, variant)
    return true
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
    let budget = s.gold * 0.5
    const costs = s.levels.map((level, i) => level < LEVEL_CAP && canHire(s, i) ? unitCost(i, level, s) : Infinity)
    // Manual buying remains useful: only half of the wallet is available to the quartermaster.
    for (;;) {
      let chosen = -1
      for (let i = 0; i < costs.length; i++) {
        if (costs[i] > budget) continue
        if (s.levels[i] === 0) {
          if (chosen < 0 || s.levels[chosen] || costs[i] < costs[chosen]) chosen = i
          continue
        }
        if (chosen >= 0 && !s.levels[chosen]) continue
        if (chosen < 0 || costs[i] < costs[chosen]) chosen = i
      }
      if (chosen === -1) break
      if (s.levels[chosen] === 0) this.join(chosen)
      this.did('train')
      s.gold -= costs[chosen]
      budget -= costs[chosen]
      const level = ++s.levels[chosen]
      costs[chosen] = level < LEVEL_CAP ? unitCost(chosen, level, s) : Infinity
    }
    this.refresh()
  }

  learn(index: number) {
    if (!MAGIC[index] || this.s.magic[index] >= MAGIC[index].cap) return false
    const cost = spellCost(this.s, index)
    if (this.s.gold < cost) return false
    this.start()
    this.s.gold -= cost
    this.s.magic[index]++
    this.refresh()
    this.emit({ type: 'upgrade', index: index + UNITS.length, from: this.s.magic[index] - 1 })
    return true
  }

  cast(index: number) {
    if ((index !== 0 && index !== 1) || this.s.cooldown[index] > 0 || this.s.summit) return false
    this.start()
    const duration = spellDuration(this.s, index)
    this.s.active[index] = duration
    this.s.cooldown[index] = duration + (COOLDOWN[index] - DURATION[index]) / relicPower(this.s, 7)
    this.did('cast')
    this.emit({ type: 'spell', index })
    return true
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

  chooseFamiliar(index: number) {
    const ally = FAMILIARS[index]
    if (!ally || !Number.isInteger(index) || ally.stars > this.s.stars || this.s.familiar === index) return false
    this.s.familiar = index
    this.refresh()
    // Trading places never refreshes the attack timer.
    this.emit({ type: 'familiar', index })
    return true
  }

  private drawRelic() {
    const s = this.s
    // Start with an immediately useful crown, then favor items the player has seen less.
    const choices = RELICS.map((_, i) => i).filter(i => !RELICS[i].cap || s.relics[i] < RELICS[i].cap)
    const least = Math.min(...choices.map(i => s.relics[i]))
    const pool = choices.filter(i => s.relics[i] <= least + 1)
    return s.relics[0] === 0 ? 0 : pool[Math.floor(this.random() * pool.length)]
  }

  openChest(): ChestReward | null {
    const s = this.s
    if (s.chests <= 0) return null
    s.chests--
    const relic = this.drawRelic()
    const first = s.relics[relic] === 0
    const level = ++s.relics[relic]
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
    const stars = rebirthStars(old)
    const stones = rebirthStones(old)
    const tower = old.tower + Number(old.summit)
    this.s = {
      ...freshGame(old.seed), gems: old.gems + gems, rebirths: old.rebirths + 1, started: true,
      autoTrain: old.autoTrain, stars: old.stars + stars, familiar: Math.max(0, old.familiar),
      tower, hp: enemyLife(1, 0, tower),
      relics: old.relics.slice(), chests: old.chests, blessings: old.blessings.slice(), best: old.best, earned: old.earned,
      seconds: old.seconds, summons: old.summons, kills: old.kills, raids: old.raids,
      stones: old.stones + stones, evolved: old.evolved.slice(), met: old.met.slice(), goal: old.goal, tally: old.tally,
      gold: startingGold(old.rebirths + 1),
    }
    this.markRecord()
    this.army = []
    this.arrival.fill(0)
    this.freeze = this.incomeCounter = this.remainder = 0
    this.autoCountdown = 10
    this.familiarWait = FAMILIAR_PERIOD / 2
    this.refresh()
    this.emit({ type: 'rebirth', gems, stars, stones, climbed: old.summit })
    return true
  }

  // Brings the army to a floor and lines up its opponents. Now and then one of them is made of gold.
  private enter(floor: number, lucky: boolean) {
    const s = this.s
    s.floor = floor
    s.target = 0
    s.bossSeconds = 0
    const n = opponents(s).length
    s.golden = lucky && n > 1 && this.random() < GOLDEN_CHANCE ? Math.floor(this.random() * n) : -1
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
    this.freeze = pause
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
    const variantMult = v && variant > 0 ? v.powerMult * relicPower(s, 10) : 1
    const power = basePower * variantMult
    const matchup = boss
      ? (s.familiar === 2 ? 1.35 : 1) * relicPower(s, 5) * bossMagicMult(s) * (floor === s.reached ? 1 + s.morale * MORALE_PCT / 100 : 1)
      : s.familiar === 3 ? 1.25 : 1
    const value = Math.round(power * (critical ? 2 + (RELICS[6].pct / 100) * s.relics[6] : 1) * matchup)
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
      * (raid ? RAID_GOLD : boss ? fast ? 5 : 3 : floor % 5 === 0 ? 2 : 1) * (golden ? GOLDEN_GOLD : 1))
    this.earn(reward)
    s.kills++
    this.did('kill')
    if (boss) this.did('boss')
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
    s.best = Math.max(s.best, (s.tower - 1) * SUMMIT + floor)
    const gems = boss ? (fast ? 2 : 1) : 0
    s.gems += gems
    const chest = floor % 5 === 0
    if (chest) s.chests++
    if (floor === SUMMIT) {
      s.summit = true
      this.army = []
    } else {
      s.reached++
      this.enter(s.reached, true)
      this.regroup(0.42)
    }
    this.refresh()
    this.emit({ type: 'floor', floor, chest, gems })
    if (this.record && floor > this.record) {
      this.record = 0
      this.emit({ type: 'record', floor })
    }
  }

  private timers(dt: number) {
    for (let i = 0; i < 2; i++) {
      this.s.active[i] = Math.max(0, this.s.active[i] - dt)
      this.s.cooldown[i] = Math.max(0, this.s.cooldown[i] - dt)
    }
  }

  private step() {
    const s = this.s
    s.seconds += TICK
    this.timers(TICK)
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
        if (present < 6) this.spawn(i)
        this.arrival[i] += spawnPeriod(s, i)
      }
    }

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
      const speed = movement(u.kind, u.variant)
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

  // Closed/hidden sessions collect income only. Short-lived buffs cannot be multiplied by a long absence.
  offline(seconds: number) {
    if (!this.s.started || this.s.summit || seconds <= 0 || !Number.isFinite(seconds)) return 0
    this.timers(seconds)
    const payout = offlineReward(this.s, seconds)
    this.earn(payout)
    return payout
  }
}
