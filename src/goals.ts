import { EVOLVE_COSTS, cleared } from './rules.ts'
import type { Progress } from './rules.ts'

// Deeds are counted from the moment a goal appears. A goal without one looks at how far the game has come.
export type Deed = 'summon' | 'train' | 'cast' | 'kill' | 'boss' | 'raid'
export type Prize = 'gold' | 'gem' | 'chest'
// Where a tap on an unfinished goal leads.
export type Place = 'summon' | 'army' | 'hire' | 'spells' | 'magic' | 'chest' | 'pact' | 'evolve' | 'below'

export interface Goal {
  text: string
  need: number
  prize: Prize
  place: Place
  deed?: Deed
  have?: (s: Progress) => number
  amount?: number
  mult?: number
}

const hired = (s: Progress) => s.levels.reduce((n, level, i) => n + Number(i > 1 && level > 0), 0)
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

// The first goals follow the first minutes of a new game. They replace a tutorial.
const FIRST: Goal[] = [
  { text: 'スライムを召喚',     need: 5,  prize: 'gold',  place: 'summon', have: s => s.summons, amount: 100 },
  { text: '仲間を雇う',         need: 1,  prize: 'gold',  place: 'hire',   have: hired, amount: 200 },
  { text: 'スライムをLv.10に',  need: 10, prize: 'gem',   place: 'army',   have: s => s.levels[0] },
  { text: '5階を突破',          need: 5,  prize: 'gem',   place: 'summon', have: cleared },
  { text: '魔法を使う',         need: 1,  prize: 'gem',   place: 'spells', deed: 'cast' },
  { text: '10階を突破',         need: 10, prize: 'gem',   place: 'summon', have: cleared },
  { text: '宝箱を開ける',       need: 1,  prize: 'gem',   place: 'chest',  have: s => sum(s.relics) },
  { text: '魔法を強化',         need: 1,  prize: 'gem',   place: 'magic',  have: s => sum(s.magic) },
  { text: '永久契約を結ぶ',     need: 1,  prize: 'chest', place: 'pact',   have: s => sum(s.blessings) },
  { text: '仲間を5体雇う',      need: 5,  prize: 'gem',   place: 'hire',   have: hired, amount: EVOLVE_COSTS[0] },
  { text: '仲間を進化',         need: 1,  prize: 'chest', place: 'evolve', have: s => sum(s.evolved) },
  { text: '下の階で強敵を倒す', need: 1,  prize: 'gem',   place: 'below',  have: s => s.raids },
]
// Players from before the goals begin with the one that hands out the gems for their first evolution.
export const RETURNING = FIRST.findIndex(g => g.place === 'evolve') - 1

// After that, ten goals repeat for good. Each can be reached with any army, even while a boss blocks the way.
const LOOP: { text: string, deed: Deed, place: Place, prize: Prize, need: number, more?: number, most?: number, mult?: number }[] = [
  { text: '敵を倒す',           deed: 'kill',   place: 'summon', prize: 'gem',   need: 30, more: 10, most: 100 },
  { text: '強化する',           deed: 'train',  place: 'army',   prize: 'gem',   need: 30, more: 30, most: 300 },
  { text: '下の階で強敵を倒す', deed: 'raid',   place: 'below',  prize: 'gem',   need: 1 },
  { text: '魔法を使う',         deed: 'cast',   place: 'spells', prize: 'gem',   need: 3 },
  { text: 'ボスを倒す',         deed: 'boss',   place: 'summon', prize: 'chest', need: 2 },
  { text: '敵を倒す',           deed: 'kill',   place: 'summon', prize: 'gem',   need: 30, more: 10, most: 100 },
  { text: 'スライムを召喚',     deed: 'summon', place: 'summon', prize: 'gem',   need: 30, more: 10, most: 100 },
  { text: '強化する',           deed: 'train',  place: 'army',   prize: 'gem',   need: 30, more: 30, most: 300 },
  { text: '魔法を使う',         deed: 'cast',   place: 'spells', prize: 'gem',   need: 3 },
  { text: '下の階で強敵を倒す', deed: 'raid',   place: 'below',  prize: 'gem',   need: 3, mult: 5 },
]

export function goalAt(n: number): Goal {
  if (n < FIRST.length) return FIRST[n]
  const round = Math.floor((n - FIRST.length) / LOOP.length)
  const { more = 0, most = Infinity, ...goal } = LOOP[(n - FIRST.length) % LOOP.length]
  return { ...goal, need: Math.min(most, goal.need + more * round) }
}

export function goalDone(s: Progress) {
  const goal = goalAt(s.goal)
  return Math.min(goal.need, goal.have ? goal.have(s) : s.tally)
}

// Gems follow the best floor ever reached, so there is no better moment to collect them.
export function goalAmount(s: Progress) {
  const goal = goalAt(s.goal)
  if (goal.amount) return goal.amount
  if (goal.prize !== 'gem') return 1
  const base = Math.max(1, Math.round((s.best / 10) ** 2 / 50))
  return goal.mult ? Math.max(EVOLVE_COSTS[0], base * goal.mult) : base
}
