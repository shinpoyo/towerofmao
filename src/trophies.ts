import { found } from './book.ts'
import type { Progress } from './rules.ts'

// Achievements. Each has many small steps, and every step pays gems once. The k-th step of all of them is met at about the
// same time, so their rewards follow the gems of the rebirths on the way: about a fifteenth of one.
const GEMS = [1, 2, 3, 5, 8, 10, 12, 20, 30, 40, 50, 80, 150, 250, 400, 700, 1000, 1500, 3000, 5000]

interface Trophy {
  key: string
  text: string
  have: (s: Progress) => number
  steps: number[]
  // Stays out of sight until the player has come across it.
  secret?: boolean
  // Grows by factors rather than by numbers, and its bar with it.
  steep?: boolean
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

// Saves refer to them by their key.
export const TROPHIES: Trophy[] = [
  { key: 'floor', text: '塔を登る', have: s => s.best,
    steps: [10, 50, 100, 120, 150, 180, 200, 250, 300, 350, 400, 500, 650, 800, 1000, 1300, 1600, 2000, 3000, 5000] },
  { key: 'kills', text: '敵を倒す', have: s => s.kills,
    steps: [50, 200, 500, 1000, 1500, 2000, 3000, 4000, 5000, 7000, 8000, 1e4, 1.5e4, 2e4, 2.5e4, 3e4, 4e4, 5e4, 1e5, 2e5] },
  { key: 'raids', text: '強敵を倒す', have: s => s.raids, secret: true,
    steps: [1, 10, 20, 50, 70, 100, 120, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 3000] },
  { key: 'golden', text: '金色の敵を倒す', have: s => s.gilded, secret: true,
    steps: [1, 5, 10, 20, 30, 50, 60, 80, 100, 120, 150, 200, 300, 500, 700, 1000, 1500, 2000, 3000, 5000] },
  { key: 'summons', text: 'スライムを召喚', have: s => s.summons,
    steps: [100, 300, 1000, 2000, 3000, 5000, 7000, 1e4, 1.2e4, 1.5e4, 2e4, 3e4, 4e4, 5e4, 7e4, 1e5, 1.5e5, 2e5, 3e5, 5e5] },
  { key: 'colors', text: '色違いを召喚', have: s => sum(s.called), secret: true,
    steps: [5, 20, 50, 100, 300, 500, 700, 1000, 1500, 2000, 3000, 5000, 7000, 1e4, 1.5e4, 2e4, 3e4, 5e4, 7e4, 1e5] },
  { key: 'stages', text: '仲間を進化', have: s => sum(s.evolved), secret: true,
    steps: [1, 3, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 150, 200] },
  { key: 'pacts', text: '永久契約を結ぶ', have: s => sum(s.blessings), secret: true,
    steps: [1, 5, 10, 15, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 700, 1000, 1500, 2000] },
  { key: 'lives', text: '転生する', have: s => s.rebirths, secret: true,
    steps: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 70, 100, 150, 200, 300] },
  { key: 'gold', text: 'ゴールドを獲得', have: s => s.earned, steep: true,
    steps: [1e4, 1e8, 1e10, 1e12, 1e14, 1e16, 1e20, 1e24, 1e28, 1e32, 1e36, 1e44, 1e56, 1e70, 1e85, 1e110, 1e135, 1e170, 1e200, 1e230] },
  { key: 'skies', text: '空の宝箱を取る', have: s => s.skies, secret: true,
    steps: [1, 3, 5, 10, 15, 20, 30, 40, 50, 60, 80, 100, 130, 150, 200, 250, 300, 400, 500, 1000] },
  { key: 'goals', text: '目標を達成', have: s => s.goal,
    steps: [10, 20, 30, 40, 50, 60, 70, 80, 100, 120, 150, 200, 250, 300, 400, 500, 600, 700, 800, 1000] },
  { key: 'book', text: '図鑑を集める', have: found,
    steps: [20, 40, 50, 60, 65, 70, 72, 75, 78, 80, 82, 85, 88, 91, 95, 99, 102, 105, 108, 112] },
]

export interface Standing {
  // The step in question: the last one that is waiting to be collected, or the one that comes next.
  have: number
  need: number
  share: number
  // How many steps have been reached, and how many of them have paid out.
  reached: number
  taken: number
  gems: number
  state: 'hidden' | 'open' | 'ready' | 'done'
}

export function standing(s: Progress, { key, have, steps, secret, steep }: Trophy): Standing {
  const now = have(s), taken = s.trophies[key] ?? 0
  let reached = taken
  while (reached < steps.length && now >= steps[reached]) reached++
  const waiting = reached > taken, last = steps.length - 1
  const step = waiting ? reached - 1 : Math.min(taken, last), need = steps[step]
  const from = step ? Math.log(steps[step - 1]) : 0
  const share = now >= need ? 1 : steep ? Math.max(0, (Math.log(Math.max(1, now)) - from) / (Math.log(need) - from)) : now / need
  return {
    have: Math.min(now, need), need, share, reached, taken,
    gems: waiting ? sum(GEMS.slice(taken, reached)) : taken > last ? 0 : GEMS[taken],
    state: waiting ? 'ready' : taken > last ? 'done' : secret && !now ? 'hidden' : 'open',
  }
}
