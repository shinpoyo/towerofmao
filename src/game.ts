import {
  BATCHES, BLESSINGS, BOSS_BONUS_TIME, COOLDOWN, DURATION, LEVEL_CAP, MAGIC, OFFLINE_CAP, RELICS, SUMMIT,
  TICK, UNITS, blessingCost, bounty, enemyLife, formation, freshGame, garrisonRate, goldMultiplier,
  maxDemons, pace, quote, rebirthGems, relicPower, spawnPeriod, spellCost, swings, unitCost, unitPower,
} from './rules.ts'
import type { Progress } from './rules.ts'

export interface Fighter {
  id: number
  kind: number
  x: number
  age: number
  attacks: number
  wait: number
  swing: number
}

export type GameEvent =
  | { type: 'hit', fighter: number, kind: number, target: number, floor: number, value: number, critical: boolean }
  | { type: 'defeat', target: number, floor: number, value: number }
  | { type: 'spawn', kind: number, x: number }
  | { type: 'retire', fighter: Fighter }
  | { type: 'floor', floor: number, relic: number, gems: number }
  | { type: 'recruit' | 'spell' | 'blessing', index: number }
  | { type: 'upgrade', index: number, from: number }
  | { type: 'rebirth', gems: number }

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

  private spawn(kind: number) {
    const u: Fighter = {
      id: ++this.serial, kind, x: 0.15, age: 0, attacks: swings(this.s, kind), wait: 0, swing: 0,
    }
    this.army.push(u)
    this.emit({ type: 'spawn', kind, x: u.x })
    return u
  }

  get demons() {
    let count = 0
    for (const u of this.army) if (u.kind === 0) count++
    return count
  }

  summon() {
    if (this.s.summit) return
    this.start()
    this.s.summons++
    // A full squad converts its oldest avatar to a final strike before the new one arrives.
    // The newest summons always run in from the portal, even during a rapid tap streak.
    if (this.demons >= maxDemons(this.s)) {
      const index = this.army.findIndex(u => u.kind === 0)
      const [oldest] = this.army.splice(index, 1)
      if (this.freeze <= 0) this.hit(oldest)
      this.emit({ type: 'retire', fighter: oldest })
    }
    if (!this.s.summit) this.spawn(0)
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
    const costs = s.levels.map((level, i) => level < LEVEL_CAP ? unitCost(i, level) : Infinity)
    // Manual buying remains useful: only half of the wallet is available to the quartermaster.
    for (;;) {
      let chosen = -1
      for (let i = 0; i < costs.length; i++) {
        if (costs[i] > budget) continue
        if (s.levels[i] === 0) { chosen = i; break }
        if (chosen < 0 || costs[i] < costs[chosen]) chosen = i
      }
      if (chosen === -1) break
      if (s.levels[chosen] === 0) this.arrival[chosen] = 0
      s.gold -= costs[chosen]
      budget -= costs[chosen]
      const level = ++s.levels[chosen]
      costs[chosen] = level < LEVEL_CAP ? unitCost(chosen, level) : Infinity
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
    this.s.active[index] = DURATION[index]
    this.s.cooldown[index] = DURATION[index] + (COOLDOWN[index] - DURATION[index]) / relicPower(this.s, 7)
    this.emit({ type: 'spell', index })
    return true
  }

  bless(index: number) {
    if (!BLESSINGS[index]) return false
    const cost = blessingCost(this.s, index)
    if (this.s.gems < cost) return false
    this.s.gems -= cost
    this.s.blessings[index]++
    this.refresh()
    this.emit({ type: 'blessing', index })
    return true
  }

  rebirth() {
    const old = this.s
    const gems = rebirthGems(old)
    if (!gems) return false
    this.s = {
      ...freshGame(old.seed), gems: old.gems + gems, rebirths: old.rebirths + 1, started: true,
      autoTrain: old.autoTrain,
      relics: old.relics.slice(), blessings: old.blessings.slice(), best: old.best, earned: old.earned,
      seconds: old.seconds, summons: old.summons, kills: old.kills,
      gold: 80 + 100 * (old.rebirths + 1),
    }
    this.army = []
    this.arrival.fill(0)
    this.freeze = this.incomeCounter = this.remainder = 0
    this.autoCountdown = 10
    this.refresh()
    this.emit({ type: 'rebirth', gems })
    return true
  }

  private hit(u: Fighter) {
    const s = this.s
    const { floor, target } = s
    const critical = this.random() < 0.1
    const boss = floor % 10 === 0
    const value = Math.round(unitPower(s, u.kind) * (critical ? 2 + 0.6 * s.relics[6] : 1)
      * (boss ? relicPower(s, 5) : 1))
    s.hp = Math.max(0, s.hp - value)
    this.emit({ type: 'hit', floor, target, kind: u.kind, fighter: u.id, value, critical })
    if (s.hp > 0) return
    const squad = formation(floor)
    const fast = boss && s.bossSeconds <= BOSS_BONUS_TIME
    const reward = Math.ceil(bounty(floor) * goldMultiplier(s) / squad.length
      * (boss ? fast ? 5 : 3 : floor % 5 === 0 ? 2 : 1))
    this.earn(reward)
    s.kills++
    this.emit({ type: 'defeat', floor, target, value: reward })
    if (target + 1 < squad.length) {
      s.target++
      s.hp = enemyLife(floor, s.target)
      return
    }

    s.best = Math.max(s.best, floor)
    const gems = boss ? (fast ? 2 : 1) : 0
    s.gems += gems
    let relic = -1
    if (floor % 5 === 0) {
      // Start with an immediately useful crown, then favor items the player has seen less.
      const choices = RELICS.map((_, i) => i).filter(i => i !== 4 || s.relics[4] < 25)
      const least = Math.min(...choices.map(i => s.relics[i]))
      const pool = choices.filter(i => s.relics[i] <= least + 1)
      relic = s.relics[0] === 0 ? 0 : pool[Math.floor(this.random() * pool.length)]
      s.relics[relic]++
    }
    if (floor === SUMMIT) {
      s.summit = true
      this.army = []
    } else {
      s.floor++
      s.target = 0
      s.hp = enemyLife(s.floor)
      s.bossSeconds = 0
      this.freeze = 0.42
      for (const ally of this.army) {
        ally.x = 0.15 + (ally.id % 5) * 0.026
        ally.wait = Math.min(0.25, ally.wait)
        ally.swing = 0
      }
    }
    this.refresh()
    this.emit({ type: 'floor', floor, relic, gems })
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
      if (u.attacks <= 0 || u.age > 12) {
        if (u.swing === 0) {
          this.army.splice(j--, 1)
          this.emit({ type: 'retire', fighter: u })
        }
        continue
      }
      const ranged = u.kind === 5 || u.kind === 7 || u.kind === 12 || u.kind === 15
      const goal = enemyX(s.floor, s.target) - (ranged ? 0.31 : 0.12) - (u.id % 5) * 0.026
      const speed = u.kind === 0 ? 0.89 : 0.52
      u.x = Math.min(goal, u.x + TICK * speed)
      if (u.x >= goal && u.wait <= 0 && u.age >= 0.23) {
        u.wait = pace(s, u.kind)
        u.attacks--
        u.swing = 0.19
        this.hit(u)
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
    const payout = Math.floor(this.income * Math.min(OFFLINE_CAP, seconds))
    this.earn(payout)
    return payout
  }
}
