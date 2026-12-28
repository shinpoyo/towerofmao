import {
  BATCHES, BLESSINGS, BOSS_BONUS_TIME, COOLDOWN, DURATION, FAMILIARS, FAMILIAR_PERIOD, LEVEL_CAP, MAGIC, RELICS,
  SLIME_VARIANTS, SUMMIT, TICK, UNITS, bossMagicMult, bounty, canHire, contractQuote, critChance, enemyLife,
  formation, freshGame, garrisonRate, goldMultiplier, isRanged, maxDemons, movement, offlineReward, pace,
  pickSlimeVariant, quote, rebirthGems, rebirthStars, relicPower, spawnPeriod, spellCost, spellDuration,
  stamina, startingGold, swings, unitCost, unitPower, variantChance,
} from './rules.ts'
import type { Progress } from './rules.ts'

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
  | { type: 'hit', fighter: number, kind: number, variant: number, target: number, floor: number, value: number, critical: boolean, bonusGold?: number }
  | { type: 'defeat', target: number, floor: number, value: number }
  | { type: 'spawn', kind: number, variant: number, x: number }
  | { type: 'blocked' }
  | { type: 'retire', fighter: Fighter }
  | { type: 'floor', floor: number, chest: boolean, gems: number, loop?: boolean }
  | { type: 'travel', floor: number, farming: boolean }
  | { type: 'chest', relic: number, level: number, first: boolean, remaining: number }
  | { type: 'recruit' | 'spell' | 'blessing' | 'familiar', index: number }
  | { type: 'upgrade', index: number, from: number }
  | { type: 'rebirth', gems: number, stars: number, climbed: boolean }

export function enemyX(floor: number, target: number) {
  const n = formation(floor).length
  return n === 1 ? 0.68 : n === 2 ? 0.585 + target * 0.215 : 0.506 + target * 0.166
}

export class Game {
  s: Progress
  army: Fighter[] = []
  arrival = UNITS.map((_, i) => i * 0.14)
  freeze = 0
  emit: (event: GameEvent) => void = () => {}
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
    if (first) this.arrival[index] = 0
    this.refresh()
    this.emit(first ? { type: 'recruit', index } : { type: 'upgrade', index, from: s.levels[index] - amount })
    return true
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
      if (s.levels[chosen] === 0) this.arrival[chosen] = 0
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
    const tower = old.tower + Number(old.summit)
    this.s = {
      ...freshGame(old.seed), gems: old.gems + gems, rebirths: old.rebirths + 1, started: true,
      autoTrain: old.autoTrain, stars: old.stars + stars, familiar: Math.max(0, old.familiar),
      tower, hp: enemyLife(1, 0, tower),
      relics: old.relics.slice(), chests: old.chests, blessings: old.blessings.slice(), best: old.best, earned: old.earned,
      seconds: old.seconds, summons: old.summons, kills: old.kills,
      gold: startingGold(old.rebirths + 1),
    }
    this.army = []
    this.arrival.fill(0)
    this.freeze = this.incomeCounter = this.remainder = 0
    this.autoCountdown = 10
    this.familiarWait = FAMILIAR_PERIOD / 2
    this.refresh()
    this.emit({ type: 'rebirth', gems, stars, climbed: old.summit })
    return true
  }

  moveFloor(target: number) {
    const s = this.s
    if (s.summit || !Number.isInteger(target) || target < 1 || target > s.reached || target === s.floor) return false
    this.start()
    s.floor = target
    s.target = 0
    s.hp = enemyLife(target, 0, s.tower)
    s.bossSeconds = 0
    this.freeze = 0.2
    for (const ally of this.army) {
      ally.x = 0.15 + (ally.id % 5) * 0.026
      ally.wait = Math.min(0.2, ally.wait)
      ally.swing = 0
    }
    this.refresh()
    this.emit({ type: 'travel', floor: target, farming: target < s.reached })
    return true
  }

  private hit(kind: number, fighter: number, variant = 0) {
    const s = this.s
    const { floor, target } = s
    const v = kind === 0 ? SLIME_VARIANTS[variant] : null
    const critical = (v?.critAlways ?? false) || this.random() < critChance(s)
    const boss = floor % 10 === 0
    // A single familiar travels with the army and mirrors its strongest fighter's strike.
    const basePower = kind < 0 ? s.levels.reduce((best, lv, i) => lv ? Math.max(best, unitPower(s, i)) : best, 0)
      : unitPower(s, kind)
    const variantMult = v && variant > 0 ? v.powerMult * relicPower(s, 10) : 1
    const power = basePower * variantMult
    const matchup = boss
      ? (s.familiar === 2 ? 1.35 : 1) * relicPower(s, 5) * bossMagicMult(s)
      : s.familiar === 3 ? 1.25 : 1
    const value = Math.round(power * (critical ? 2 + (RELICS[6].pct / 100) * s.relics[6] : 1) * matchup)
    s.hp = Math.max(0, s.hp - value)
    let bonusGold = 0
    if (v && v.hitGoldPct > 0) {
      bonusGold = Math.max(1, Math.ceil(bounty(floor) * v.hitGoldPct * goldMultiplier(s) * relicPower(s, 10)))
      this.earn(bonusGold)
    }
    this.emit({ type: 'hit', floor, target, kind, variant, fighter, value, critical, bonusGold })
    if (s.hp > 0) return
    const squad = formation(floor)
    const fast = boss && s.bossSeconds <= BOSS_BONUS_TIME
    const loot = (s.familiar === 1 || s.familiar === 7 ? 1.2 : 1) * (boss ? relicPower(s, 12) : 1)
    const reward = Math.ceil(bounty(floor) * goldMultiplier(s) * loot / squad.length
      * (boss ? fast ? 5 : 3 : floor % 5 === 0 ? 2 : 1))
    this.earn(reward)
    s.kills++
    this.emit({ type: 'defeat', floor, target, value: reward })
    if (target + 1 < squad.length) {
      s.target++
      s.hp = enemyLife(floor, s.target, s.tower)
      return
    }

    const farming = floor < s.reached
    if (farming) {
      s.target = 0
      s.hp = enemyLife(floor, 0, s.tower)
      s.bossSeconds = 0
      this.freeze = 0.25
      for (const ally of this.army) {
        ally.x = 0.15 + (ally.id % 5) * 0.026
        ally.wait = Math.min(0.25, ally.wait)
        ally.swing = 0
      }
      this.refresh()
      this.emit({ type: 'floor', floor, chest: false, gems: 0, loop: true })
      return
    }

    s.best = Math.max(s.best, (s.tower - 1) * SUMMIT + floor)
    const gems = boss ? (fast ? 2 : 1) : 0
    s.gems += gems
    const chest = floor % 5 === 0
    if (chest) s.chests++
    if (floor === SUMMIT) {
      s.summit = true
      this.army = []
    } else {
      s.floor++
      s.reached = Math.max(s.reached, s.floor)
      s.target = 0
      s.hp = enemyLife(s.floor, 0, s.tower)
      s.bossSeconds = 0
      this.freeze = 0.42
      for (const ally of this.army) {
        ally.x = 0.15 + (ally.id % 5) * 0.026
        ally.wait = Math.min(0.25, ally.wait)
        ally.swing = 0
      }
    }
    this.refresh()
    this.emit({ type: 'floor', floor, chest, gems })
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
    if (s.floor % 10 === 0) s.bossSeconds += TICK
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
      const goal = enemyX(s.floor, s.target) - (ranged ? 0.31 : 0.12) - (u.id % 5) * 0.026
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
