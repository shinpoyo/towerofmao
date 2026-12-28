import { EVOLVE_COSTS, cleared } from './rules.ts'
import type { Daily, Progress } from './rules.ts'

// Deeds are counted from the moment a goal or a quest appears. A goal without one looks at how far the game has come.
export type Deed = 'summon' | 'train' | 'cast' | 'learn' | 'kill' | 'boss' | 'raid' | 'golden' | 'sky'
export type Prize = 'gold' | 'gem' | 'chest'
// Where a tap on something unfinished leads.
export type Place = 'summon' | 'army' | 'hire' | 'spells' | 'magic' | 'chest' | 'pact' | 'evolve' | 'below' | 'sky'

export interface Goal {
  text: string
  need: number
  prize: Prize
  place: Place
  deed?: Deed
  have?: (s: Progress) => number
  amount?: number
}

const hired = (s: Progress) => s.levels.reduce((n, level, i) => n + Number(i > 1 && level > 0), 0)
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

// These goals follow the first minutes of a new game, one after the other. They replace a tutorial.
export const GUIDE: Goal[] = [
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
]
// Players from before the goals begin with the one that hands out the gems for their first evolution.
export const RETURNING = GUIDE.findIndex(g => g.place === 'evolve') - 1

export function guided(s: Progress) {
  return s.goal < GUIDE.length
}

// After that every day brings three quests, one from each row of the table: army, hunt and magic. All of them can be met
// with any army, even while a boss blocks the way. Whoever has been reborn more often gets longer ones: at 0, 1, 3 and 7
// rebirths. Saves refer to a quest by its place in the list.
export const QUESTS: { text: string, deed: Deed, place: Place, prize: Prize, needs: number[], seen?: (s: Progress) => boolean }[] = [
  { text: '敵を倒す',           deed: 'kill',   place: 'summon', prize: 'gem',   needs: [50, 100, 200, 300] },
  { text: 'スライムを召喚',     deed: 'summon', place: 'summon', prize: 'gem',   needs: [30, 60, 100, 200] },
  { text: '仲間を強化',         deed: 'train',  place: 'army',   prize: 'gem',   needs: [30, 60, 150, 300] },

  { text: 'ボスを倒す',         deed: 'boss',   place: 'summon', prize: 'chest', needs: [2, 3, 5, 8] },
  { text: '下の階で強敵を倒す', deed: 'raid',   place: 'below',  prize: 'chest', needs: [1, 2, 3, 5] },
  { text: '金色の敵を倒す',     deed: 'golden', place: 'summon', prize: 'chest', needs: [1, 1, 2, 3], seen: s => s.gilded > 0 },

  { text: '魔法を使う',         deed: 'cast',   place: 'spells', prize: 'gem',   needs: [3, 5, 8, 10] },
  { text: '魔法を強化',         deed: 'learn',  place: 'magic',  prize: 'gem',   needs: [2, 5, 10, 15] },
  { text: '空の宝箱を取る',     deed: 'sky',    place: 'sky',    prize: 'gem',   needs: [1, 1, 2, 3], seen: s => s.skies + s.skyClaim > 0 },
]
export const DAILY = 3

// The rows turn at different speeds. All 27 combinations come up before one returns, and no quest does so on the next day.
export function questsOf(s: Progress, day: number): Daily[] {
  const rank = Math.min(3, Math.floor(Math.log2(s.rebirths + 1)))
  const before = s.daily.map(q => q.id)
  return Array.from({ length: DAILY }, (_, row) => {
    const turn = day + Math.floor(day / DAILY ** row)
    const order = Array.from({ length: 3 }, (_, k) => row * 3 + (turn + k) % 3).filter(id => QUESTS[id].seen?.(s) ?? true)
    const id = order.find(id => !before.includes(id)) ?? order[0]
    return { id, need: QUESTS[id].needs[rank], done: 0, paid: false }
  })
}

// Gems follow the best floor ever reached. The two quests that pay them bring as much as one more rebirth there.
export function questGems(s: Progress) {
  return Math.max(5, Math.round((s.best / 10) ** 2 / 4))
}

export interface Task {
  slot: number
  text: string
  need: number
  done: number
  prize: Prize
  amount: number
  place: Place
  state: 'open' | 'ready' | 'paid'
}

// What there is to do right now: the next goal of a beginner, or the quests of the day.
export function tasks(s: Progress): Task[] {
  if (guided(s)) {
    const { text, need, prize, place, have, amount = 1 } = GUIDE[s.goal]
    const done = Math.min(need, have ? have(s) : s.tally)
    return [{ slot: 0, text, need, done, prize, amount, place, state: done < need ? 'open' : 'ready' }]
  }
  return s.daily.map(({ id, need, done, paid }, slot) => {
    const { text, prize, place } = QUESTS[id]
    return { slot, text, need, done, prize, amount: prize === 'gem' ? questGems(s) : 1, place, state: paid ? 'paid' : done < need ? 'open' : 'ready' }
  })
}
