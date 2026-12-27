// Balancing tables and display values live together so the shop quotes the combat values.
export const UNITS = [
  { name: 'スライム',     sprite: 1,  hire: 0,      baseCost: 12,     attack: 7,       interval: 0.82, cycle: 0,   swings: 4 },
  { name: 'コウモリ',     sprite: 2,  hire: 0,      baseCost: 12,     attack: 5,       interval: 0.91, cycle: 3.2, swings: 5 },
  { name: 'ゴブリン',     sprite: 4,  hire: 60,     baseCost: 26,     attack: 16,      interval: 0.59, cycle: 3.5, swings: 6 },
  { name: 'スケルトン',   sprite: 3,  hire: 300,    baseCost: 78,     attack: 68,      interval: 0.96, cycle: 4.0, swings: 5 },
  { name: '黒魔道士',     sprite: 6,  hire: 1650,   baseCost: 360,    attack: 280,     interval: 0.79, cycle: 4.1, swings: 6 },
  { name: 'ゴーレム',     sprite: 7,  hire: 9400,   baseCost: 1850,   attack: 1680,    interval: 1.12, cycle: 4.8, swings: 5 },
  { name: 'ドラゴン',     sprite: 5,  hire: 58000,  baseCost: 10500,  attack: 10900,   interval: 1.34, cycle: 5.4, swings: 5 },
  { name: 'ゴースト',     sprite: 16, hire: 360000, baseCost: 62000,  attack: 68000,   interval: 0.95, cycle: 5.2, swings: 6 },
  { name: '狼男',         sprite: 17, hire: 2.7e6,  baseCost: 4.6e5,  attack: 4.6e5,   interval: 0.64, cycle: 4.3, swings: 6 },
  { name: 'ミミック',     sprite: 18, hire: 2.4e7,  baseCost: 4.1e6,  attack: 5.2e6,   interval: 0.83, cycle: 4.5, swings: 6 },
  { name: 'ミノタウロス', sprite: 19, hire: 3.6e8,  baseCost: 6e7,    attack: 9.7e7,   interval: 1.04, cycle: 5.5, swings: 5 },
  { name: 'リッチ',       sprite: 20, hire: 8.6e9,  baseCost: 1.4e9,  attack: 2.7e9,   interval: 1.28, cycle: 5.2, swings: 5 },
  { name: '九尾',         sprite: 21, hire: 4.8e11, baseCost: 7.8e10, attack: 1.6e11,  interval: 0.89, cycle: 4.9, swings: 6 },
  { name: 'ケルベロス',   sprite: 22, hire: 3e13,   baseCost: 4.7e12, attack: 1.05e13, interval: 0.65, cycle: 4.8, swings: 7 },
  { name: '古竜',         sprite: 23, hire: 3.2e15, baseCost: 5.0e14, attack: 1.5e15,  interval: 0.78, cycle: 5.4, swings: 7 },
  { name: '魔王',         sprite: 0,  hire: 7e17,   baseCost: 1.02e17, attack: 5.2e17, interval: 1.14, cycle: 5.9, swings: 6 },
] as const

export const MAGIC = [
  { name: '魔王の怒り', art: 4, cost: 180, scale: 4.2, cap: 20 },
  { name: '黄金の雨',   art: 5, cost: 260, scale: 4.2, cap: 20 },
  { name: '召喚レベル', art: 8, cost: 600, scale: 6.8, cap: 10 },
  { name: '魔物の行進', art: 12, cost: 900, scale: 5.2, cap: 12 },
] as const

export const RELICS = [
  { name: '覇王の冠',   art: 8,  effect: '全員の攻撃力',     pct: 20 },
  { name: '紅蓮の短剣', art: 9,  effect: 'スライムの攻撃力', pct: 45 },
  { name: '翠玉の首飾り', art: 10, effect: '獲得ゴールド',   pct: 25 },
  { name: '戦鬼の小手', art: 11, effect: '仲間の攻撃力',     pct: 45 },
  { name: '天翔ける靴', art: 12, effect: '攻撃速度',         pct: 10 },
  { name: '征服の角笛', art: 13, effect: 'ボスへのダメージ', pct: 50 },
  { name: '星読みの珠', art: 14, effect: '会心ダメージ',     pct: 60 },
  { name: '宵の砂時計', art: 15, effect: '魔法の再使用速度', pct: 15 },
] as const

export const BLESSINGS = [
  { name: '闇の契約', art: 8, effect: '全員の攻撃力', pct: 40 },
  { name: '欲望の契約', art: 6, effect: '獲得ゴールド', pct: 35 },
  { name: '眷属の契約', art: 13, effect: '魔物の攻撃力', pct: 80 },
] as const

export const BOSS_NAMES = ['聖王レオル', '氷妃セレナ', '闘将ガルド', '天使長ルミナ', '炎姫ベルナ', '翠弓のエルダ', '賢者オルド', '光の騎士アステル']
export const WORLD_NAMES = ['黄昏の王国', '極光の雪山', '暁の浮島']
export function world(floor: number) { return Math.floor((floor - 1) / 40) % WORLD_NAMES.length }
export const PRESTIGE_FLOOR = 30
export const BOSS_BONUS_TIME = 30
// A summit keeps even the largest level and reward multipliers within finite JS numbers.
export const SUMMIT = 2000
export const LEVEL_CAP = 3300
export const CYCLE_COST = 1.16
// Percentage points of deployment speed that one level of the march adds to every ally.
export const MARCH_PCT = 5
export const OFFLINE_CAP = 8 * 3600
export const TICK = 1 / 30
export const COOLDOWN = [55, 70]
export const DURATION = [12, 18]
export const BATCHES = [1, 10, 100, Infinity]
export const batchName = (n: number) => n === Infinity ? 'MAX' : `×${n}`

export interface Progress {
  version: 1
  started: boolean
  autoTrain: boolean
  floor: number
  target: number
  hp: number
  bossSeconds: number
  summit: boolean
  levels: number[]
  magic: number[]
  relics: number[]
  blessings: number[]
  active: number[]
  cooldown: number[]
  gold: number
  gems: number
  best: number
  rebirths: number
  kills: number
  summons: number
  earned: number
  seconds: number
  seed: number
}

const squads = [[8,8], [8,9], [8,8,10], [11,9], [8,10,9], [11,8], [8,9,9], [11,10,8], [11,10,11]]
const highSquads = squads.map(group => group.map(i => i + 16))
const bossSquads = [[12],[13],[14],[15],[28],[29],[30],[31]]

export function formation(floor: number): readonly number[] {
  if (floor % 10 === 0) return bossSquads[(floor / 10 - 1) % BOSS_NAMES.length]
  const groups = Math.floor((floor - 1) / 40) % 2 ? highSquads : squads
  return groups[floor % 5 === 0 ? 8 : (floor - 1) % 8]
}

function standardLife(floor: number) {
  const n = floor - 1
  // Late floors grow more slowly to keep the exponential gold economy viable.
  const growth = 1.26 ** Math.min(n, 150)
    * 1.237 ** Math.min(350, Math.max(0, n - 150))
    * 1.229 ** Math.min(500, Math.max(0, n - 500))
    * 1.225 ** Math.max(0, n - 1000)
  return 180 * growth * (1 + 0.105 * Math.min(n, 115))
}

export function enemyLife(floor: number, index = 0) {
  const squad = formation(floor)
  const bossHp = 5.4 * (1 + 0.009 * Math.max(0, floor - 30))
  const factor = floor % 10 === 0 ? bossHp : floor % 5 === 0 ? 1.48 : 1
  const armor = [1, 0.88, 0.94, 1.19][squad[index] % 16 - 8] ?? 1
  return Math.ceil(standardLife(floor) * factor / squad.length * armor)
}

export function bounty(floor: number) {
  return 34 * 1.21 ** (floor - 1)
}

export function freshGame(seed = Math.floor(Math.random() * 0x7ffffffe) + 1): Progress {
  return {
    version: 1, started: false, autoTrain: false, floor: 1, target: 0, hp: enemyLife(1), bossSeconds: 0, summit: false,
    levels: UNITS.map((_, i) => Number(i < 2)), magic: [0, 0, 0, 0], relics: Array(RELICS.length).fill(0),
    blessings: [0, 0, 0], active: [0, 0], cooldown: [0, 0],
    gold: 80, gems: 0, best: 0, rebirths: 0, kills: 0, summons: 0, earned: 0, seconds: 0, seed,
  }
}

export function relicPower(s: Progress, i: number) {
  return 1 + s.relics[i] * RELICS[i].pct / 100
}

export function blessingPower(s: Progress, i: number) {
  return 1 + s.blessings[i] * BLESSINGS[i].pct / 100
}

export function spellPower(s: Progress, i: number) {
  return (i === 0 ? 2.5 : 2) + s.magic[i] * 0.25
}

export function goldMultiplier(s: Progress, withMagic = true) {
  return relicPower(s, 2) * blessingPower(s, 1)
    * (withMagic && s.active[1] > 0 ? spellPower(s, 1) : 1)
}

export function maxDemons(s: Progress) {
  return 5 + s.magic[2]
}

export function pace(s: Progress, i: number) {
  return UNITS[i].interval / Math.min(3.5, relicPower(s, 4))
}

// Faster attacks grant more strikes per visit, keeping each ally on screen for a useful time.
export function swings(s: Progress, i: number) {
  return Math.round(UNITS[i].swings * Math.min(3.5, relicPower(s, 4)))
}

export function spawnPeriod(s: Progress, i: number) {
  const speed = 1 + Math.min(1.5, Math.floor(s.levels[i] / 10) * 0.15) + s.magic[3] * MARCH_PCT / 100
  return UNITS[i].cycle / speed
}

export function unitPower(s: Progress, i: number, level = s.levels[i], boosted = true) {
  if (level === 0) return 0
  const n = level - 1
  const curve = (1 + 0.14 * n) * 1.09 ** Math.min(n, 59) * 1.123 ** Math.max(0, n - 59)
  const rank = (level >= 10 ? 1.6 : 1) * 2 ** Math.floor(level / 20)
  const multiplier = relicPower(s, 0) * blessingPower(s, 0) * (1 + s.rebirths * 0.25)
    * (i === 0 ? relicPower(s, 1) : relicPower(s, 3) * blessingPower(s, 2))
    * (boosted && s.active[0] > 0 ? spellPower(s, 0) : 1)
  return Math.round(UNITS[i].attack * curve * rank * multiplier)
}

// Attack power multiplies at level 10, 20, 40, 60 and so on.
export function nextRank(level: number) {
  return level < 10 ? 10 : Math.floor(level / 20) * 20 + 20
}

export function rankProgress(level: number) {
  const next = nextRank(level)
  const from = next === 10 ? 0 : next === 20 ? 10 : next - 20
  return (level - from) / (next - from)
}

export function unitCost(i: number, level: number) {
  if (level === 0) return UNITS[i].hire
  return Math.ceil(UNITS[i].baseCost * CYCLE_COST ** (level - 1))
}

export function quote(s: Progress, i: number, batch: number) {
  const level = s.levels[i]
  if (level >= LEVEL_CAP) return { amount: 0, price: 0 }
  // Recruiting and upgrading are distinct. MAX always shows at least the next price.
  const limit = level ? Math.min(batch, LEVEL_CAP - level) : 1
  let amount = 1
  let price = unitCost(i, level)
  while (amount < limit) {
    const next = unitCost(i, level + amount)
    if (batch === Infinity && price + next > s.gold) break
    price += next
    amount++
  }
  return { amount, price }
}

export function spellCost(s: Progress, i: number) {
  return Math.ceil(MAGIC[i].cost * MAGIC[i].scale ** s.magic[i])
}

// What the shop says about a spell: the effect, its strength now, and its strength one level later.
export function magicStep(s: Progress, i: number) {
  const effect = ['全員の攻撃力', '獲得ゴールド', '同時召喚数', '魔物の出現速度'][i]
  const strength = (p: Progress) =>
    i < 2 ? `×${spellPower(p, i)}` : i === 2 ? maxDemons(p) + '体' : `+${p.magic[3] * MARCH_PCT}%`
  const next = { ...s, magic: s.magic.map((level, j) => i === j ? level + 1 : level) }
  return { effect, now: strength(s), next: s.magic[i] < MAGIC[i].cap ? strength(next) : '' }
}

export function blessingCost(s: Progress, i: number) {
  return 2 + s.blessings[i] * 2
}

export function cleared(s: Progress) {
  return s.summit ? SUMMIT : s.floor - 1
}

export function rebirthGems(s: Progress) {
  const n = Math.floor(cleared(s) / 10)
  return cleared(s) >= PRESTIGE_FLOOR ? n * n : 0
}

// Income from held floors is tied to permanent troop strength, not temporary buffs.
// The cap prevents late-game idling from becoming more valuable than pushing upward.
export function garrisonRate(s: Progress) {
  if (!s.started) return 0
  let dps = 0
  for (let i = 1; i < UNITS.length; i++) {
    if (s.levels[i] > 0) dps += unitPower(s, i, s.levels[i], false) * swings(s, i) / spawnPeriod(s, i)
  }
  const standardHp = standardLife(s.floor)
  const ratio = Math.min(0.16, 0.005 + 0.32 * dps / standardHp)
  return bounty(s.floor) * ratio * goldMultiplier(s, false)
}

const suffix = ['', '万', '億', '兆', '京', '垓', '秭', '穣', '溝', '澗', '正', '載', '極']
export function fmt(value: number) {
  if (value < 1e4) return Math.floor(value).toLocaleString('en-US')
  const index = Math.floor(Math.log10(value) / 4)
  if (index >= suffix.length) return value.toExponential(2).replace('e+', 'e')
  const part = value / 1e4 ** index
  const digits = part < 10 ? 2 : part < 100 ? 1 : 0
  const factor = 10 ** digits
  const number = Math.floor(part * factor) / factor
  return number + suffix[index]
}

export function timeText(value: number) {
  if (value < 60) return `${Math.floor(value)}秒`
  if (value < 3600) return `${Math.floor(value / 60)}分${Math.floor(value % 60)}秒`
  return `${Math.floor(value / 3600)}時間${Math.floor(value % 3600 / 60)}分`
}
