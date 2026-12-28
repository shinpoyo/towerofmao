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
  // Preserve the indices of the original roster. Only the shop sorts by hiring cost.
  { name: 'マタンゴ',     sprite: 32, hire: 140,    baseCost: 45,      attack: 28,     interval: 0.72, cycle: 3.9, swings: 5, stars: 0 },
  { name: 'キラービー',   sprite: 33, hire: 720,    baseCost: 156,     attack: 118,    interval: 0.49, cycle: 4.2, swings: 7, stars: 0 },
  { name: 'パンプキン',   sprite: 34, hire: 3900,   baseCost: 740,     attack: 660,    interval: 1.02, cycle: 4.4, swings: 5, stars: 0 },
  { name: '鉄カブト',     sprite: 35, hire: 22000,  baseCost: 4000,    attack: 4300,   interval: 1.15, cycle: 4.9, swings: 5, stars: 0 },
  { name: '火トカゲ',     sprite: 36, hire: 120,    baseCost: 36,      attack: 35,     interval: 0.72, cycle: 3.6, swings: 6, stars: 20 },
  { name: '忍びガエル',   sprite: 37, hire: 2800,   baseCost: 510,     attack: 545,    interval: 0.45, cycle: 4.3, swings: 8, stars: 40 },
  { name: 'マミー',       sprite: 38, hire: 1.6e5,  baseCost: 2.8e4,   attack: 36400,  interval: 1.01, cycle: 4.5, swings: 6, stars: 75 },
  { name: 'トレント',     sprite: 39, hire: 9.6e5,  baseCost: 1.7e5,   attack: 2.7e5,  interval: 1.26, cycle: 4.8, swings: 5, stars: 140 },
  { name: '大サソリ',     sprite: 40, hire: 9.4e7,  baseCost: 1.6e7,   attack: 3.1e7,  interval: 0.66, cycle: 4.3, swings: 6, stars: 180 },
  { name: '魔眼',         sprite: 41, hire: 5.4e10, baseCost: 8.6e9,   attack: 2.3e10, interval: 0.75, cycle: 5.1, swings: 7, stars: 270 },
  { name: '氷マンモス',   sprite: 42, hire: 4.5e14, baseCost: 7e13,     attack: 3.6e14, interval: 1.35, cycle: 5.6, swings: 5, stars: 350 },
  { name: '赤鬼',         sprite: 43, hire: 5.6e16, baseCost: 8.2e15,   attack: 4.7e16, interval: 0.93, cycle: 5.3, swings: 7, stars: 520 },
  { name: '海竜',         sprite: 44, hire: 6.2e21, baseCost: 8.3e20,   attack: 5.7e21, interval: 0.94, cycle: 5.1, swings: 7, stars: 720 },
  { name: '吸血伯爵',     sprite: 45, hire: 3.5e27, baseCost: 4.2e26,   attack: 3.9e27, interval: 0.61, cycle: 4.8, swings: 8, stars: 1200 },
  { name: '骨竜',         sprite: 46, hire: 7.5e33, baseCost: 8.4e32,   attack: 1.4e34, interval: 1.24, cycle: 5.6, swings: 7, stars: 2200 },
  { name: '魔神騎士',     sprite: 47, hire: 2.8e40, baseCost: 3.4e39,   attack: 8.5e40, interval: 0.94, cycle: 5.5, swings: 8, stars: 3600 },
] as const

export function starsNeeded(i: number) {
  const unit = UNITS[i]
  return 'stars' in unit ? unit.stars : 0
}

export function canHire(s: Progress, i: number) {
  return s.stars >= starsNeeded(i)
}

export function shopOrder(s: Progress) {
  return [...UNITS.keys()].sort((a, b) => {
    const unlockA = canHire(s, a) ? 0 : starsNeeded(a)
    const unlockB = canHire(s, b) ? 0 : starsNeeded(b)
    return unlockA - unlockB || UNITS[a].hire - UNITS[b].hire || a - b
  })
}

// The single next ally the player can hire (lowest cost among unlocked, unhired allies), or -1.
export function nextHireable(s: Progress) {
  for (const i of shopOrder(s)) {
    if (i > 0 && s.levels[i] === 0 && canHire(s, i)) return i
  }
  return -1
}

// Only hired units and the single next hireable ally reveal their identity and stats.
export function isKnownUnit(s: Progress, i: number) {
  return s.levels[i] > 0 || i === nextHireable(s)
}

export function isRanged(sprite: number) {
  return [5, 6, 20, 23, 34, 36, 41, 44, 45, 46].includes(sprite)
}

// The first familiar joins on the first rebirth. Only the chosen one's ability is active.
export const FAMILIAR_PERIOD = 2.4
export const FAMILIARS = [
  { name: '角ウサギ', sprite: 48, stars: 20,   effect: 'スライムの攻撃力 +50%',             color: '#ffd0ec' },
  { name: '星ネコ',   sprite: 49, stars: 50,   effect: '撃破ゴールド +20%',                 color: '#ffdb66' },
  { name: '不死鳥',   sprite: 50, stars: 100,  effect: 'ボスへのダメージ +35%',             color: '#ff904a' },
  { name: '氷の子竜', sprite: 51, stars: 200,  effect: '通常の敵へのダメージ +25%',         color: '#69faff' },
  { name: '花の妖精', sprite: 52, stars: 450,  effect: '会心率 10% → 16%',                  color: '#9bff86' },
  { name: '雷狼',     sprite: 53, stars: 1000, effect: '仲間の攻撃力 +25%',                 color: '#fff97d' },
  { name: '星ダコ',   sprite: 54, stars: 2300, effect: '怒りと黄金の雨の効果 +25%',         color: '#eaa1ff' },
  { name: '太陽獅子', sprite: 55, stars: 4800, effect: '全員の攻撃力・撃破ゴールド +20%',   color: '#ffe5a1' },
] as const

export function familiarCount(stars: number) {
  return FAMILIARS.filter(f => stars >= f.stars).length
}

export const UNLOCKS = [
  ...FAMILIARS.map(f => ({ stars: f.stars, name: f.name, sprite: f.sprite, type: '相棒' })),
  ...UNITS.map((u, i) => ({ stars: starsNeeded(i), name: u.name, sprite: u.sprite, type: '仲間' })).filter(u => u.stars),
].sort((a, b) => a.stars - b.stars)

export const MAGIC = [
  { name: '魔王の怒り', art: 4, cost: 180, scale: 4.2, cap: 20 },
  { name: '黄金の雨',   art: 5, cost: 260, scale: 4.2, cap: 20 },
  { name: '召喚レベル', art: 8, cost: 600, scale: 6.8, cap: 10 },
  { name: '魔物の行進', art: 12, cost: 900, scale: 5.2, cap: 12 },
  { name: '魔軍の紋章', art: 9,  cost: 42000,  scale: 6.5, cap: 10 },
  { name: '群れの絆',   art: 11, cost: 640000, scale: 9,   cap: 10 },
] as const

export const RELICS = [
  { name: '覇王の冠',     art: 8,  effect: '全員の攻撃力',     pct: 5 },
  { name: '紅蓮の短剣',   art: 9,  effect: 'スライムの攻撃力', pct: 10 },
  { name: '翠玉の首飾り', art: 10, effect: '獲得ゴールド',     pct: 6 },
  { name: '戦鬼の小手',   art: 11, effect: '仲間の攻撃力',     pct: 10 },
  { name: '天翔ける靴',   art: 12, effect: '攻撃速度',         pct: 3 },
  { name: '征服の角笛',   art: 13, effect: 'ボスへのダメージ', pct: 12 },
  { name: '星読みの珠',   art: 14, effect: '会心ダメージ',     pct: 15 },
  { name: '宵の砂時計',   art: 15, effect: '魔法の再使用速度', pct: 5 },
] as const

export const SPEED_RELIC_CAP = 50
export const SPEED_MULT_CAP = 2.5

export const BLESSINGS = [
  { name: '闇の契約',   art: 8,  effect: '全員の攻撃力', pct: 8 },
  { name: '欲望の契約', art: 6,  effect: '獲得ゴールド', pct: 6 },
  { name: '眷属の契約', art: 13, effect: '魔物の攻撃力', pct: 12 },
] as const

// Round-number breakthrough levels cost more gold at once and reward a large power jump.
export const MILESTONES = [
  { level: 10,   costMult: 3,   powerMult: 2 },
  { level: 25,   costMult: 3.5, powerMult: 2 },
  { level: 50,   costMult: 4,   powerMult: 2.5 },
  { level: 100,  costMult: 6,   powerMult: 3.5 },
  { level: 250,  costMult: 7,   powerMult: 4 },
  { level: 500,  costMult: 9,   powerMult: 5 },
  { level: 1000, costMult: 12,  powerMult: 8 },
  { level: 1500, costMult: 14,  powerMult: 8 },
  { level: 2000, costMult: 16,  powerMult: 10 },
  { level: 2500, costMult: 18,  powerMult: 10 },
  { level: 3000, costMult: 20,  powerMult: 12 },
] as const

export function milestoneAt(level: number) {
  return MILESTONES.find(m => m.level === level) ?? null
}

export function nextMilestone(level: number) {
  return MILESTONES.find(m => m.level > level) ?? null
}

export function crossedMilestones(from: number, to: number) {
  return MILESTONES.filter(m => m.level > from && m.level <= to)
}

export const BOSS_NAMES = [
  '聖王レオル', '氷妃セレナ', '闘将ガルド', '天使長ルミナ', '炎姫ベルナ', '翠弓のエルダ', '賢者オルド', '光の騎士アステル',
  '紅蓮の剣聖', '樹海の祭司', '氷晶の守護者', '砂漠の双剣士', '星詠みの魔女', '三日月の将軍', '天空の聖槍', '太陽皇帝',
]
export const WORLD_NAMES = ['黄昏の王国', '極光の雪山', '暁の浮島']
export function world(floor: number, tower = 1) { return (Math.floor((floor - 1) / 40) + tower - 1) % WORLD_NAMES.length }
export const PRESTIGE_FLOOR = 100
export const BOSS_BONUS_TIME = 30
// A summit keeps even the largest level and reward multipliers within finite JS numbers.
export const SUMMIT = 2000
export const LEVEL_CAP = 3300
export const CYCLE_COST = 1.16
// Percentage points of deployment speed that one level of the march adds to every ally.
export const MARCH_PCT = 2
export const LEVEL_SPEED_PCT = 2
export const LEVEL_SPEED_CAP = 60
export const EMBLEM_PCT = 4
export const BOND_PCT = 0.5
export const OFFLINE_CAP = 2 * 3600
export const OFFLINE_PCT = 2
export const OFFLINE_FLOORS = 3
export const TICK = 1 / 30
export const COOLDOWN = [55, 70]
export const DURATION = [12, 18]
export const BATCHES = [1, 10, 100, Infinity]
export const batchName = (n: number) => n === Infinity ? 'MAX' : `×${n}`

export interface Progress {
  version: 2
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
  chests: number
  blessings: number[]
  active: number[]
  cooldown: number[]
  gold: number
  gems: number
  best: number
  rebirths: number
  stars: number
  familiar: number
  tower: number
  kills: number
  summons: number
  earned: number
  seconds: number
  seed: number
}

const squads = [[8,8], [8,9], [8,8,10], [11,9], [8,10,9], [11,8], [8,9,9], [11,10,8], [11,10,11]]
const highSquads = squads.map(group => group.map(i => i + 16))
const bossSquads = [[12],[13],[14],[15],[28],[29],[30],[31],[56],[57],[58],[59],[60],[61],[62],[63]]

export function bossIndex(floor: number) {
  return floor === SUMMIT ? BOSS_NAMES.length - 1 : (floor / 10 - 1) % BOSS_NAMES.length
}

export function formation(floor: number): readonly number[] {
  if (floor % 10 === 0) return bossSquads[bossIndex(floor)]
  const groups = Math.floor((floor - 1) / 40) % 2 ? highSquads : squads
  return groups[floor % 5 === 0 ? 8 : (floor - 1) % 8]
}

function standardLife(floor: number, tower = 1) {
  const n = floor - 1
  // Late floors grow more slowly to keep the exponential gold economy viable.
  const growth = 1.26 ** Math.min(n, 150)
    * 1.237 ** Math.min(350, Math.max(0, n - 150))
    * 1.229 ** Math.min(500, Math.max(0, n - 500))
    * 1.225 ** Math.max(0, n - 1000)
  // Keep the first 100 floors intact. Past that point, encourage another run as income
  // falls behind HP. Ease off near the summit where the base curve already dominates.
  const depth = Math.max(0, floor - PRESTIGE_FLOOR)
  const ascent = (1 + depth / 100) ** 3.6 / (1 + (depth / 1050) ** 5)
  const challenge = ascent * tower ** (4.5 * (n / (SUMMIT - 1)) ** 1.5)
  return 180 * growth * (1 + 0.105 * Math.min(n, 115)) * challenge
}

export function enemyLife(floor: number, index = 0, tower = 1) {
  const squad = formation(floor)
  const guardian = floor % 100 === 0 ? 1 + (floor - 100) / 360 : 1
  const bossHp = 5.4 * (1 + 0.009 * Math.max(0, floor - 30)) * guardian
  const factor = floor % 10 === 0 ? bossHp : floor % 5 === 0 ? 1.48 : 1
  // Boss portraits 56–59 share their low bits with regular enemies. Boss HP never uses armor.
  const armor = floor % 10 === 0 ? 1 : [1, 0.88, 0.94, 1.19][squad[index] % 16 - 8]
  return Math.ceil(standardLife(floor, tower) * factor / squad.length * armor)
}

export function bounty(floor: number) {
  return 34 * 1.21 ** (floor - 1)
}

export function freshGame(seed = Math.floor(Math.random() * 0x7ffffffe) + 1): Progress {
  return {
    version: 2, started: false, autoTrain: false, floor: 1, target: 0, hp: enemyLife(1), bossSeconds: 0, summit: false,
    levels: UNITS.map((_, i) => Number(i < 2)), magic: MAGIC.map(() => 0), relics: Array(RELICS.length).fill(0), chests: 0,
    blessings: [0, 0, 0], active: [0, 0], cooldown: [0, 0],
    gold: startingGold(0), gems: 0, best: 0, rebirths: 0, stars: 0, familiar: -1, tower: 1,
    kills: 0, summons: 0, earned: 0, seconds: 0, seed,
  }
}

export function relicPower(s: Progress, i: number) {
  return 1 + s.relics[i] * RELICS[i].pct / 100
}

export function blessingPower(s: Progress, i: number) {
  return 1 + s.blessings[i] * BLESSINGS[i].pct / 100
}

export function spellPower(s: Progress, i: number) {
  const base = (i === 0 ? 1.6 : 1.5) + s.magic[i] * 0.1
  return Math.round(base * (s.familiar === 6 ? 125 : 100)) / 100
}

export function goldMultiplier(s: Progress, withMagic = true) {
  return relicPower(s, 2) * blessingPower(s, 1)
    * (withMagic && s.active[1] > 0 ? spellPower(s, 1) : 1)
}

export function maxDemons(s: Progress) {
  return 5 + s.magic[2]
}

export function pace(s: Progress, i: number) {
  return UNITS[i].interval / Math.min(SPEED_MULT_CAP, relicPower(s, 4))
}

// Faster attacks grant more strikes per visit, keeping each ally on screen for a useful time.
export function swings(s: Progress, i: number) {
  return Math.round(UNITS[i].swings * Math.min(SPEED_MULT_CAP, relicPower(s, 4)))
}

export function deploymentBonus(s: Progress, i: number) {
  return Math.min(LEVEL_SPEED_CAP, Math.floor(s.levels[i] / 10) * LEVEL_SPEED_PCT) + s.magic[3] * MARCH_PCT
}

export function spawnPeriod(s: Progress, i: number) {
  return UNITS[i].cycle / (1 + deploymentBonus(s, i) / 100)
}

export function movement(i: number) {
  if (!i) return 0.89
  const sprite = UNITS[i].sprite
  if ([2, 17, 22, 33, 37, 45].includes(sprite)) return 0.65
  if ([7, 19, 35, 39, 42, 43].includes(sprite)) return 0.43
  return 0.52
}

export function unitPower(s: Progress, i: number, level = s.levels[i], boosted = true) {
  if (level === 0) return 0
  const n = level - 1
  const curve = (1 + 0.14 * n) * 1.105 ** Math.min(n, 59) * 1.1585 ** Math.max(0, n - 59)
  let rank = 1
  for (const m of MILESTONES) {
    if (level >= m.level) rank *= m.powerMult
    else break
  }
  const familiar = s.familiar === 7 ? 1.2 : (i === 0 && s.familiar === 0) ? 1.5 : (i > 0 && s.familiar === 5) ? 1.25 : 1
  const multiplier = relicPower(s, 0) * blessingPower(s, 0) * (1 + rebirthBonus(s) / 100) * familiar
    * (i === 0 ? relicPower(s, 1) : relicPower(s, 3) * blessingPower(s, 2))
    * (1 + s.magic[4] * EMBLEM_PCT / 100) * (boosted && s.active[0] > 0 ? spellPower(s, 0) : 1)
  // One contribution per hired species, independent of how many copies happen to be on screen.
  const bond = i === 0 ? bondPower(s, boosted) : 0
  return Math.round(UNITS[i].attack * curve * rank * multiplier + bond)
}

export function bondPower(s: Progress, boosted = true) {
  if (!s.magic[5]) return 0
  let power = 0
  for (let i = 1; i < UNITS.length; i++) power += unitPower(s, i, s.levels[i], boosted)
  return Math.round(power * s.magic[5] * BOND_PCT / 100 * (s.familiar === 0 ? 1.5 : 1))
}

// Attack power jumps sharply at round-number milestones (10, 25, 50, 100, 250, 500, 1000...).
export function nextRank(level: number) {
  return nextMilestone(level)?.level ?? LEVEL_CAP + 1
}

export function rankProgress(level: number) {
  const next = nextMilestone(level)
  if (!next) return 1
  const idx = MILESTONES.indexOf(next)
  const from = idx > 0 ? MILESTONES[idx - 1].level : 0
  return Math.max(0, Math.min(1, (level - from) / (next.level - from)))
}

export function unitCost(i: number, level: number) {
  if (level === 0) return UNITS[i].hire
  const milestone = milestoneAt(level + 1)
  const factor = milestone ? milestone.costMult : 1
  return Math.ceil(UNITS[i].baseCost * CYCLE_COST ** (level - 1) * factor)
}

export function quote(s: Progress, i: number, batch: number) {
  const level = s.levels[i]
  if (level >= LEVEL_CAP || !canHire(s, i)) return { amount: 0, price: 0 }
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
  const effect = ['全員の攻撃力', '獲得ゴールド', '同時召喚数', '仲間の出現速度', '全員の攻撃力', '仲間からスライムへ'][i]
  const strength = (p: Progress) => {
    if (i < 2) return `×${spellPower(p, i)}`
    if (i === 2) return maxDemons(p) + '体'
    const pct = Math.round(p.magic[i] * (i === 3 ? MARCH_PCT : i === 4 ? EMBLEM_PCT : BOND_PCT) * 10) / 10
    return `+${pct}%`
  }
  const next = { ...s, magic: s.magic.map((level, j) => i === j ? level + 1 : level) }
  return { effect, now: strength(s), next: s.magic[i] < MAGIC[i].cap ? strength(next) : '' }
}

export function blessingCost(s: Progress, i: number) {
  return 2 + s.blessings[i] * 2
}

export const CONTRACT_CAP = 1e8

// Each next contract costs two more gems. Sum that sequence even for a very large MAX order.
export function contractQuote(s: Progress, i: number, batch: number) {
  const level = s.blessings[i]
  const bias = 2 * level + 1
  const affordable = Math.floor(2 * s.gems / (Math.sqrt(bias * bias + 4 * s.gems) + bias))
  const limit = batch === Infinity ? Math.max(1, affordable) : batch
  const amount = Math.min(CONTRACT_CAP - level, limit)
  return { amount, price: amount * (amount + bias) }
}

export function cleared(s: Progress) {
  return s.summit ? SUMMIT : s.floor - 1
}

export function rebirthGems(s: Progress) {
  const n = Math.floor(cleared(s) / 10)
  return cleared(s) >= PRESTIGE_FLOOR ? n * n : 0
}

export function rebirthStars(s: Progress, preview = false) {
  const floors = preview ? Math.max(cleared(s), PRESTIGE_FLOOR) : cleared(s)
  return floors >= PRESTIGE_FLOOR ? Math.floor(floors / 5) * s.tower : 0
}

export const REBIRTH_PCT = 10
export function rebirthBonus(s: Progress, preview = false) {
  return REBIRTH_PCT * s.rebirths + s.stars + (preview ? REBIRTH_PCT + rebirthStars(s, true) : 0)
}

export function unlocksOnRebirth(s: Progress) {
  const after = s.stars + rebirthStars(s)
  return UNLOCKS.filter(u => u.stars > s.stars && u.stars <= after)
}

export function startingGold(rebirths: number) {
  return 80 + 100 * rebirths
}

export function recordName(best: number) {
  return best <= SUMMIT ? best + '階' :
    `第${Math.ceil(best / SUMMIT)}塔 ${(best - 1) % SUMMIT + 1}階`
}

// Income from held floors is tied to permanent troop strength, not temporary buffs.
// The cap prevents late-game idling from becoming more valuable than pushing upward.
export function garrisonRate(s: Progress) {
  if (!s.started || s.summit) return 0
  let dps = 0
  for (let i = 1; i < UNITS.length; i++) {
    if (s.levels[i] > 0) dps += unitPower(s, i, s.levels[i], false) * swings(s, i) / spawnPeriod(s, i)
  }
  const standardHp = standardLife(s.floor, s.tower)
  const ratio = Math.min(0.16, 0.005 + 0.32 * dps / standardHp)
  return bounty(s.floor) * ratio * goldMultiplier(s, false)
}

// Leaving the tab never pays for hours of full-speed combat. The final ceiling is independent
// of coins, spells, relics and the number of past rebirths, even on a repeat of floor one.
export function offlineReward(s: Progress, seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0 || !s.started || s.summit) return 0
  const reduced = garrisonRate(s) * OFFLINE_PCT / 100
  const rate = Math.min(reduced, bounty(s.floor) * OFFLINE_FLOORS / OFFLINE_CAP)
  return Math.floor(rate * Math.min(OFFLINE_CAP, seconds))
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
