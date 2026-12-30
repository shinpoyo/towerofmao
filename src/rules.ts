// Balancing tables and display values live together so the shop quotes the combat values.
export const UNITS = [
  { name: 'スライム',     sprite: 1,  hire: 0,      baseCost: 12,     interval: 0.82, cycle: 0,   swings: 4 },
  { name: 'コウモリ',     sprite: 2,  hire: 0,      baseCost: 12,     interval: 0.91, cycle: 3.2, swings: 5 },
  { name: 'ゴブリン',     sprite: 4,  hire: 60,     baseCost: 26,     interval: 0.59, cycle: 3.5, swings: 6 },
  { name: 'スケルトン',   sprite: 3,  hire: 300,    baseCost: 78,     interval: 0.96, cycle: 4.0, swings: 5 },
  { name: '黒魔道士',     sprite: 6,  hire: 1650,   baseCost: 360,    interval: 0.79, cycle: 4.1, swings: 6 },
  { name: 'ゴーレム',     sprite: 7,  hire: 9400,   baseCost: 1850,   interval: 1.12, cycle: 4.8, swings: 5 },
  { name: 'ドラゴン',     sprite: 5,  hire: 58000,  baseCost: 10500,  interval: 1.34, cycle: 5.4, swings: 5 },
  { name: 'ゴースト',     sprite: 16, hire: 360000, baseCost: 62000,  interval: 0.95, cycle: 5.2, swings: 6 },
  { name: '狼男',         sprite: 17, hire: 2.7e6,  baseCost: 4.6e5,  interval: 0.64, cycle: 4.3, swings: 6 },
  { name: 'ミミック',     sprite: 18, hire: 2.4e7,  baseCost: 4.1e6,  interval: 0.83, cycle: 4.5, swings: 6 },
  { name: 'ミノタウロス', sprite: 19, hire: 3.6e8,  baseCost: 6e7,    interval: 1.04, cycle: 5.5, swings: 5 },
  { name: 'リッチ',       sprite: 20, hire: 8.6e9,  baseCost: 1.4e9,  interval: 1.28, cycle: 5.2, swings: 5 },
  { name: '九尾',         sprite: 21, hire: 4.8e11, baseCost: 7.8e10, interval: 0.89, cycle: 4.9, swings: 6 },
  { name: 'ケルベロス',   sprite: 22, hire: 3e13,   baseCost: 4.7e12, interval: 0.65, cycle: 4.8, swings: 7 },
  { name: '古竜',         sprite: 23, hire: 3.2e15, baseCost: 5.0e14, interval: 0.78, cycle: 5.4, swings: 7 },
  { name: '魔王',         sprite: 0,  hire: 7e17,   baseCost: 1.02e17, interval: 1.14, cycle: 5.9, swings: 6 },
  // Preserve the indices of the original roster. Only the shop sorts by hiring cost.
  { name: 'マタンゴ',     sprite: 32, hire: 140,    baseCost: 45,      interval: 0.72, cycle: 3.9, swings: 5 },
  { name: 'キラービー',   sprite: 33, hire: 720,    baseCost: 156,     interval: 0.49, cycle: 4.2, swings: 7 },
  { name: 'パンプキン',   sprite: 34, hire: 3900,   baseCost: 740,     interval: 1.02, cycle: 4.4, swings: 5 },
  { name: '鉄カブト',     sprite: 35, hire: 22000,  baseCost: 4000,    interval: 1.15, cycle: 4.9, swings: 5 },
  { name: '火トカゲ',     sprite: 36, hire: 120,    baseCost: 36,      interval: 0.72, cycle: 3.6, swings: 6 },
  { name: '忍びガエル',   sprite: 37, hire: 2800,   baseCost: 510,     interval: 0.45, cycle: 4.3, swings: 8 },
  { name: 'マミー',       sprite: 38, hire: 1.6e5,  baseCost: 2.8e4,   interval: 1.01, cycle: 4.5, swings: 6 },
  { name: 'トレント',     sprite: 39, hire: 9.6e5,  baseCost: 1.7e5,   interval: 1.26, cycle: 4.8, swings: 5 },
  { name: '大サソリ',     sprite: 40, hire: 9.4e7,  baseCost: 1.6e7,   interval: 0.66, cycle: 4.3, swings: 6 },
  { name: '魔眼',         sprite: 41, hire: 5.4e10, baseCost: 8.6e9,   interval: 0.75, cycle: 5.1, swings: 7 },
  { name: '氷マンモス',   sprite: 42, hire: 4.5e14, baseCost: 7e13,    interval: 1.35, cycle: 5.6, swings: 5 },
  { name: '赤鬼',         sprite: 43, hire: 5.6e16, baseCost: 8.2e15,  interval: 0.93, cycle: 5.3, swings: 7 },
  { name: '海竜',         sprite: 44, hire: 6.2e21, baseCost: 8.3e20,  interval: 0.94, cycle: 5.1, swings: 7 },
  { name: '吸血伯爵',     sprite: 45, hire: 1e25,   baseCost: 1.2e24,  interval: 0.61, cycle: 4.8, swings: 8 },
  { name: '骨竜',         sprite: 46, hire: 1e29,   baseCost: 1.1e28,  interval: 1.24, cycle: 5.6, swings: 7 },
  { name: '魔神騎士',     sprite: 47, hire: 1e34,   baseCost: 1.2e33,  interval: 0.94, cycle: 5.5, swings: 8 },
  { name: '一つ目巨人',   sprite: 64, hire: 1e39,   baseCost: 1.2e38,  interval: 1.32, cycle: 5.7, swings: 6 },
  { name: '雪女',         sprite: 65, hire: 1e44,   baseCost: 1.2e43,  interval: 0.74, cycle: 5.0, swings: 7 },
  { name: 'グリフォン',   sprite: 66, hire: 1e49,   baseCost: 1.2e48,  interval: 0.56, cycle: 4.6, swings: 8 },
  { name: 'ヒドラ',       sprite: 67, hire: 1e54,   baseCost: 1.2e53,  interval: 0.88, cycle: 5.4, swings: 8 },
  { name: '雷神',         sprite: 68, hire: 1e59,   baseCost: 1.2e58,  interval: 0.78, cycle: 5.0, swings: 7 },
  { name: '鉄巨人',       sprite: 69, hire: 1e65,   baseCost: 1.2e64,  interval: 1.36, cycle: 5.9, swings: 6 },
  { name: '空クジラ',     sprite: 70, hire: 7e71,   baseCost: 8.4e70,  interval: 1.18, cycle: 5.7, swings: 7 },
  { name: '堕天使',       sprite: 71, hire: 2e79,   baseCost: 2.4e78,  interval: 0.62, cycle: 4.7, swings: 8 },
  { name: '時計魔人',     sprite: 72, hire: 8e86,   baseCost: 9.6e85,  interval: 1.0,  cycle: 6.0, swings: 6 },
  { name: '機械竜',       sprite: 73, hire: 7e96,   baseCost: 8.4e95,  interval: 0.92, cycle: 5.4, swings: 8 },
  { name: '影の王',       sprite: 74, hire: 1e111,  baseCost: 1.2e110, interval: 0.66, cycle: 4.8, swings: 8 },
  { name: '銀河竜',       sprite: 75, hire: 2e131,  baseCost: 2.4e130, interval: 1.12, cycle: 5.7, swings: 8 },
  { name: '破壊神',       sprite: 76, hire: 2e157,  baseCost: 2.4e156, interval: 0.84, cycle: 5.2, swings: 9 },
] as const

const ALLY_ORDER = [...UNITS.keys()].filter(i => i > 0).sort((a, b) => UNITS[a].hire - UNITS[b].hire || a - b)
const ALLY_TIER = new Map(ALLY_ORDER.map((i, pos) => [i, pos]))
// The high floors begin after the demonic knight. Prices explode there, so from him on every ally has its own step ahead of the one before.
// The further two prices lie apart, the more levels the older one has by then, and the faster it returns to battle. The steps even that out:
// for the same gold everybody leads by about a seventh on average, as on the floors below.
const KNIGHT = 31
const HIGH_STEPS = [1.14, 1.14, 1.14, 1.14, 1.14, 1.32, 1.45, 1.49, 1.5, 1.58, 1.74, 1.88, 1.88]
const HIGH_LEAD = HIGH_STEPS.map((_, k) => HIGH_STEPS.slice(0, k + 1).reduce((a, b) => a * b))

export function shopOrder() {
  return [...UNITS.keys()].sort((a, b) => UNITS[a].hire - UNITS[b].hire || a - b)
}

// The single next ally the player can hire (lowest cost among unhired allies), or -1.
export function nextHireable(s: Progress) {
  for (const i of shopOrder()) {
    if (i > 0 && s.levels[i] === 0) return i
  }
  return -1
}

// Only hired units and the single next hireable ally reveal their identity and stats.
export function isKnownUnit(s: Progress, i: number) {
  return s.levels[i] > 0 || i === nextHireable(s)
}

// Evolution lasts through every rebirth and shares gems with permanent contracts. Each of the first five stages
// multiplies one chosen unit's attack by 1.6×. Its gem price rises tenfold up to the third stage and about threefold
// from there, so that the last ones take a dozen rebirths rather than hundreds; the slime, at the player's side from
// the first second on, costs twice as much. Past the fifth stage the gain is small while the gem price keeps climbing
// quadratically, so contracts stay central and a strong new ally remains worth hiring next to an evolved old one.
export const STAGES = 5
export const STAGE_MULT = 1.6
export const LATE_STAGE_PCT = 10
export const STAGE_CAP = 1e5
export const STAGE_COLORS = ['', '#7dff9b', '#62d4ff', '#cf92ff', '#ff9a5c', '#ffe066'] as const
export const EVOLVE_COSTS = [10, 100, 1000, 3000, 10000] as const
export const LATE_EVOLVE_STEP = 10000
// Conversion rate when migrating legacy saves that still hold evolution stones.
export const STONE_TO_GEMS = 25

export function evolveCost(s: Progress, i: number) {
  if (!s.met[i] || s.evolved[i] >= STAGE_CAP) return 0
  const stage = s.evolved[i]
  const base = stage < STAGES
    ? EVOLVE_COSTS[stage]
    : EVOLVE_COSTS[STAGES - 1] + LATE_EVOLVE_STEP * (stage - STAGES + 1) ** 2
  return base * (i ? 1 : 2)
}

export function canEvolve(s: Progress, i: number) {
  const price = evolveCost(s, i)
  return price > 0 && s.gems >= price
}

export function stagePower(stage: number) {
  return STAGE_MULT ** Math.min(STAGES, stage) * (100 + LATE_STAGE_PCT * Math.max(0, stage - STAGES)) / 100
}

export function unitName(s: Progress, i: number) {
  return UNITS[i].name + (s.evolved[i] ? '+' + s.evolved[i] : '')
}

export function isRanged(sprite: number) {
  return [5, 6, 20, 23, 34, 36, 41, 44, 45, 46, 65, 67, 68, 73, 75].includes(sprite)
}

// A familiar joins once, for gems, and stays through every rebirth. Only the one that the player takes along is active.
// The more one of them shortens a run, the higher is its price: a third to a half of the gems that a run brings by then.
export const FAMILIAR_PERIOD = 2.4
export const FAMILIARS = [
  { name: '角ウサギ', sprite: 48, gems: 30,    effect: 'スライムの攻撃力 +50%',             color: '#ffd0ec' },
  { name: '星ネコ',   sprite: 49, gems: 80,    effect: '撃破ゴールド +20%',                 color: '#ffdb66' },
  { name: '不死鳥',   sprite: 50, gems: 300,   effect: 'ボスへのダメージ +35%',             color: '#ff904a' },
  { name: '氷の子竜', sprite: 51, gems: 800,   effect: '通常の敵へのダメージ +25%',         color: '#69faff' },
  { name: '花の妖精', sprite: 52, gems: 150,   effect: '会心率 +6%',                        color: '#9bff86' },
  { name: '雷狼',     sprite: 53, gems: 8000,  effect: '仲間の攻撃力 +25%',                 color: '#fff97d' },
  { name: '星ダコ',   sprite: 54, gems: 2500,  effect: '怒りと黄金の雨の効果 +25%',         color: '#eaa1ff' },
  { name: '太陽獅子', sprite: 55, gems: 25000, effect: '全員の攻撃力・撃破ゴールド +20%',   color: '#ffe5a1' },
] as const

// Saves refer to a familiar by its place in the list. The player sees them by price.
export const PAL_ORDER = [...FAMILIARS.keys()].sort((a, b) => FAMILIARS[a].gems - FAMILIARS[b].gems)

export function canBefriend(s: Progress, i: number) {
  const ally = FAMILIARS[i]
  return !!ally && !s.pals[i] && s.gems >= ally.gems
}

export const GIANT = 5
export const GIANT_CHANCE = 0.002
export const SLIME_VARIANTS = [
  { id: 0, name: 'スライム',         tag: '',         color: '#64e5ff', paceMult: 1,    swingsMult: 1,   swingsAdd: 0, powerMult: 1,    moveMult: 1,    ageCap: 12, critAlways: false, hitGoldPct: 0,    weight: 0 },
  { id: 1, name: 'レッドスライム',   tag: 'レッド!',   color: '#ff6959', paceMult: 0.55, swingsMult: 1,   swingsAdd: 2, powerMult: 1.05, moveMult: 1.25, ageCap: 12, critAlways: false, hitGoldPct: 0,    weight: 35 },
  { id: 2, name: 'シルバースライム', tag: 'シルバー!', color: '#dce8ff', paceMult: 1,    swingsMult: 2.5, swingsAdd: 0, powerMult: 1.15, moveMult: 0.95, ageCap: 26, critAlways: false, hitGoldPct: 0,    weight: 35 },
  { id: 3, name: 'ゴールドスライム', tag: 'ゴールド!', color: '#ffe266', paceMult: 0.9,  swingsMult: 1.2, swingsAdd: 0, powerMult: 1.1,  moveMult: 1.1,  ageCap: 14, critAlways: false, hitGoldPct: 0.05, weight: 18 },
  { id: 4, name: 'パープルスライム', tag: 'パープル!', color: '#d58cff', paceMult: 0.95, swingsMult: 1,   swingsAdd: 0, powerMult: 1.35, moveMult: 1.05, ageCap: 12, critAlways: true,  hitGoldPct: 0,    weight: 12 },
  { id: 5, name: '大物スライム',     tag: '大物！',    color: '#68ffd1', paceMult: 1,    swingsMult: 1,   swingsAdd: 0, powerMult: 20,   moveMult: 1,    ageCap: 12, critAlways: false, hitGoldPct: 0,    weight: 0 },
] as const

export function pickSlimeVariant(roll: number) {
  let cursor = roll * 100
  for (let i = 1; i < SLIME_VARIANTS.length; i++) {
    cursor -= SLIME_VARIANTS[i].weight
    if (cursor < 0) return i
  }
  return 1
}

// Keep indices 0..5 stable for existing saves. MAGIC_ORDER controls shop presentation order.
// Costs accelerate smoothly (`scale^lv * ramp^(lv*(lv-1)/2)`) so spells grow all the way to the summit.
export const MAGIC = [
  { name: '魔王の怒り',   art: 4,  cost: 180,    scale: 1.72, ramp: 1.0285, cap: 150 },
  { name: '黄金の雨',     art: 5,  cost: 260,    scale: 1.72, ramp: 1.0285, cap: 150 },
  { name: '召喚レベル',   art: 30, cost: 600,    scale: 3.6,  ramp: 4.1,    cap: 20  },
  { name: '魔物の行進',   art: 31, cost: 900,    scale: 2.1,  ramp: 1.064,  cap: 100 },
  { name: '魔軍の紋章',   art: 28, cost: 42000,  scale: 1.82, ramp: 1.027,  cap: 150 },
  { name: '群れの絆',     art: 29, cost: 640000, scale: 2.3,  ramp: 1.059,  cap: 100 },
  { name: 'スライム変異', art: 24, cost: 1400,   scale: 2.1,  ramp: 1.063,  cap: 100 },
  { name: '会心の秘術',   art: 25, cost: 4800,   scale: 2.15, ramp: 1.062,  cap: 100 },
  { name: '討伐の印',     art: 26, cost: 18000,  scale: 1.80, ramp: 1.0275, cap: 150 },
  { name: '練成の術',     art: 27, cost: 160000, scale: 2.25, ramp: 1.060,  cap: 100 },
] as const

export const MAGIC_ORDER = [0, 1, 2, 3, 6, 7, 8, 4, 9, 5] as const

// Three-tier diminishing curve so early upgrades feel responsive and every level up to cap visibly grows.
function tiered(level: number, t1: number, s1: number, t2: number, s2: number, s3: number) {
  const lv = Math.max(0, level || 0)
  const a = Math.min(lv, t1)
  const b = Math.min(Math.max(0, lv - t1), t2 - t1)
  const c = Math.max(0, lv - t2)
  return Math.round((a * s1 + b * s2 + c * s3) * 100) / 100
}

export function magicMarchPct(level: number) { return tiered(level, 20, 1, 50, 0.5, 0.3) }
export function magicEmblemPct(level: number) { return tiered(level, 20, 2, 60, 1.5, 1) }
export function magicBondPct(level: number) { return tiered(level, 20, 0.2, 50, 0.15, 0.1) }
export function magicVariantPct(level: number) { return Math.round((VARIANT_BASE_PCT + tiered(level, 20, 0.8, 50, 0.5, 0.2)) * 100) / 100 }
export function magicCritPct(level: number) { return tiered(level, 20, 0.6, 50, 0.4, 0.2) }
export function magicBossPct(level: number) { return tiered(level, 20, 2.5, 60, 1.5, 1) }
export function magicDiscountPct(level: number) { return tiered(level, 20, 0.8, 50, 0.4, 0.2) }

// Save indices never change. Every find of a relic adds as much as the one before, without an end. Only what cannot go on
// has a last level: a chance at a hundred percent, a price or a time that would come down to nothing, a spell that would
// never wear off, and the extra chests, which would flood the game. Three relics prepare the next life instead: with a
// hundred times the gold for every find as far as numbers reach, with levels up to the last one of the slime, and with
// allies until all of them come. The steps of the spring are the seconds that it takes to send out a slime.
export const DEEP = {
  flag: 16, bank: 17, hammer: 18, twins: 19, bell: 20, coin: 21, key: 22, map: 23, watch: 24, lantern: 25,
  purse: 26, diary: 27, letter: 28, spring: 29,
} as const
// How rare relics are. Every chest first draws one of these ranks, and then one of the relics that have it. The legends
// reach their last level after some five hundred chests. From then on their share belongs to the rank below.
export const RANKS = [
  { name: 'コモン',     pct: 65, color: '#a9b4d6' },
  { name: 'レア',       pct: 20, color: '#62d4ff' },
  { name: '激レア',     pct: 9,  color: '#cf92ff' },
  { name: 'レジェンド', pct: 6,  color: '#ffe066' },
] as const
export const CHEST_EVERY = 10
export const GUARANTEED_CHEST_EVERY = 100
export const REPEAT_CHEST_PCT = 10
export const REPEAT_CHEST_FLOOR_STEP = 100
export const REPEAT_CHEST_FLOOR_PCT = 1
export const RELICS = [
  { name: '覇王の冠',         art: 8,  effect: '全員の攻撃力',         pct: 5,   cap: 0,  sign: '+' },
  { name: '紅蓮の短剣',       art: 9,  effect: 'スライムの攻撃力',     pct: 10,  cap: 0,  sign: '+' },
  { name: '翠玉の首飾り',     art: 10, effect: '獲得ゴールド',         pct: 6,   cap: 0,  sign: '+' },
  { name: '戦鬼の小手',       art: 11, effect: '仲間の攻撃力',         pct: 10,  cap: 0,  sign: '+' },
  { name: '天翔ける靴',       art: 12, effect: '攻撃速度',             pct: 3,   cap: 0,  sign: '+' },
  { name: '征服の角笛',       art: 13, effect: 'ボスへのダメージ',     pct: 12,  cap: 0,  sign: '+' },
  { name: '星読みの珠',       art: 14, effect: '会心ダメージ',         pct: 15,  cap: 0,  sign: '+' },
  { name: '宵の砂時計',       art: 15, effect: '魔法の再使用速度',     pct: 5,   cap: 0,  sign: '+' },
  { name: '魔導の指輪',       art: 16, effect: '魔法の持続時間',       pct: 4,   cap: 0,  sign: '+' },
  { name: '疾風の羽根',       art: 17, effect: '仲間の出現速度',       pct: 2,   cap: 0,  sign: '+' },
  { name: '紅玉のブローチ',   art: 18, effect: '色違いスライム効果',   pct: 15,  cap: 0,  sign: '+' },
  { name: '白銀の盾',         art: 19, effect: '仲間の体力',           pct: 10,  cap: 0,  sign: '+' },
  { name: '黄金の杯',         art: 20, effect: 'ボス撃破ゴールド',     pct: 15,  cap: 0,  sign: '+' },
  { name: '賢者の天秤',       art: 21, effect: '強化コスト軽減',       pct: 1,   cap: 50, sign: '-' },
  { name: '幸運のクローバー', art: 22, effect: '会心率',               pct: 0.5, cap: 100, sign: '+' },
  { name: '星屑の羅針盤',     art: 23, effect: '転生時の魔晶石',       pct: 5,   cap: 0,  sign: '+' },
  { name: '疾走の旗',         art: 32, effect: '突破済み階の移動時間', pct: 3,   cap: 10, sign: '-', floor: 100, rank: 1 },
  { name: '月夜の貯金箱',     art: 33, effect: '留守中のゴールド',     pct: 10,  cap: 0,  sign: '+', floor: 150, rank: 1 },
  { name: '破城の槌',         art: 34, effect: '突破済み階の敵HP',     pct: 6,   cap: 10, sign: '-', floor: 200, rank: 3 },
  { name: '双子の雫',         art: 35, effect: '2体同時召喚の確率',     pct: 10,  cap: 10, sign: '+', floor: 300, rank: 2 },
  { name: '金運の鈴',         art: 36, effect: '金色の敵の出現率',     pct: 1,   cap: 95, sign: '+', floor: 450, rank: 1 },
  { name: '宝石の金貨',       art: 37, effect: '金色の敵のゴールド',   pct: 10,  cap: 0,  sign: '+', floor: 600, rank: 2 },
  { name: '双葉の鍵',         art: 38, effect: '宝箱が2個になる確率',   pct: 2.5, cap: 10, sign: '+', floor: 900, rank: 3 },
  { name: '財宝の地図',       art: 39, effect: '突破済み宝箱の出現率', pct: 2,   cap: 10, sign: '+', floor: 100, rank: 2 },
  { name: '時戻しの時計',     art: 40, effect: '魔法が再び発動する確率', pct: 6, cap: 10, sign: '+', floor: 250, rank: 3 },
  { name: '永劫の灯火',       art: 41, effect: '魔法の効果',           pct: 4,   cap: 0,  sign: '+', floor: 350, rank: 2 },
  { name: '旅立ちの財布',     art: 43, effect: '転生時のゴールド',     steps: Array.from({ length: 134 }, (_, k) => Number(`1e${4 + 2 * k}`)), cap: 134, sign: '+', unit: ' G', floor: 120, rank: 1 },
  { name: '前世の日記',       art: 44, effect: '転生時のスライム',     pct: 20,  cap: 165, sign: 'Lv.', unit: '', floor: 170, rank: 1 },
  { name: '約束の手紙',       art: 45, effect: '転生時の仲間',         pct: 1,   cap: ALLY_ORDER.length - 1, sign: '+', unit: '体', floor: 220, rank: 1 },
  { name: 'スライムの泉',     art: 46, effect: 'スライム自動召喚',     steps: Array.from({ length: 60 }, (_, k) => 60 - k), cap: 60, sign: '', unit: '秒に1体', floor: 100, rank: 1 },
] as const

export function relicFloor(i: number) {
  const r = RELICS[i]
  return 'floor' in r ? r.floor : 0
}

export function relicRank(i: number) {
  const r = RELICS[i]
  return 'rank' in r ? r.rank : 0
}

// After a rebirth one of the common relics without a last level glows, and counts twice.
export function canGlow(i: number) {
  return !relicRank(i) && !RELICS[i].cap
}

// The bonus of a relic at a level, in percent or in its own unit.
export function relicAmount(i: number, level: number, glow = -1) {
  const r = RELICS[i], n = r.cap ? Math.min(r.cap, level) : level
  if (!n) return 0
  return 'steps' in r ? r.steps[n - 1] : r.pct * n * (i === glow ? 2 : 1)
}

// The same as the game writes it: +20%, -5%, +1万 G, Lv.30, +7体 or 60秒に1体.
export function relicBonus(i: number, level: number, glow = -1) {
  const r = RELICS[i], amount = relicAmount(i, level, glow)
  return r.sign + ('unit' in r ? fmt(amount) + r.unit : amount + '%')
}

export function relicStatText(i: number, level: number, glow = -1) {
  const r = RELICS[i]
  return `${r.effect} ${relicBonus(i, level, glow)}${r.cap && level >= r.cap ? '（最大）' : ''}`
}

export function guaranteedChest(s: Progress, floor = s.floor) {
  return floor % CHEST_EVERY === 0 && (!clearedBefore(s, floor) || floor % GUARANTEED_CHEST_EVERY === 0)
}

export function repeatChestChance(s: Progress, floor = s.floor) {
  const depthBonus = Math.floor(Math.max(0, floor) / REPEAT_CHEST_FLOOR_STEP) * REPEAT_CHEST_FLOOR_PCT
  return Math.min(100, REPEAT_CHEST_PCT + depthBonus + relicAmount(DEEP.map, s.relics[DEEP.map]))
}

export function nextChestFloor(s: Progress) {
  return Math.min(SUMMIT, Math.ceil(s.reached / CHEST_EVERY) * CHEST_EVERY)
}

// What each level of a contract adds, in percent, and how much larger that step gets after every ten levels. The attack of
// the whole army rests on the first contract, so it has to keep up with the upper floors.
export const BLESSINGS = [
  { name: '闇の契約',   art: 8,  effect: '全員の攻撃力',     pct: 16, more: 4 },
  { name: '欲望の契約', art: 6,  effect: '獲得ゴールド',     pct: 6,  more: 0 },
  { name: '征服の契約', art: 13, effect: 'ボスへのダメージ', pct: 20, more: 0 },
] as const

export const LEVEL_CAP = 3300

// Round-number breakthrough levels cost more gold at once and reward a large power jump. From level 100 on they come every
// 50 levels. Allies of different ages get there one after the other, so there is always somebody close to the next one.
export const MILESTONES = [
  { level: 10,  costMult: 3,   powerMult: 2 },
  { level: 25,  costMult: 3.5, powerMult: 2 },
  { level: 50,  costMult: 4,   powerMult: 2.5 },
  { level: 100, costMult: 6,   powerMult: 3 },
  ...Array.from({ length: (LEVEL_CAP - 100) / 50 }, (_, k) => ({ level: 150 + 50 * k, costMult: 4, powerMult: 2 })),
]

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
export const CYCLE_COST = 1.16
// The dearest allies stop earlier, before their prices leave the range of numbers.
export function levelCap(i: number) {
  return Math.min(LEVEL_CAP, Math.floor(Math.log(1e270 / UNITS[i].baseCost) / Math.log(CYCLE_COST)))
}
export const LEVEL_SPEED_PCT = 2
export const LEVEL_SPEED_CAP = 60
export const VARIANT_BASE_PCT = 1
// With nobody looking the army rests. It climbs no floor, and those that it holds pay this share of the usual idle income.
export const OFFLINE_PCT = 12.5
export const OFFLINE_CAP = 8 * 3600
export const SKY_PERIOD = 180
export const SKY_WINDOW = 18
export const TICK = 1 / 30
// Accumulating 1/30 s ticks can leave 180s a few trillionths short of the first flight.
export function skyTime(seconds: number) {
  const time = Math.round(seconds * 1000) / 1000
  return { flight: Math.floor(time / SKY_PERIOD), elapsed: time % SKY_PERIOD }
}
// How long until the next chest flies by, in seconds of play.
export const skyWait = (seconds: number) => SKY_PERIOD - skyTime(seconds).elapsed
export const COOLDOWN = [320, 630]
export const DURATION = [20, 30]
export const BATCHES = [1, 10, 100, Infinity]
export const batchName = (n: number) => n === Infinity ? 'MAX' : `×${n}`

// A quest of the day: its place in the list of all quests, and how far it has come.
export interface Daily {
  id: number
  need: number
  done: number
  paid: boolean
}

export interface Progress {
  version: 2
  started: boolean
  autoTrain: boolean
  floor: number
  reached: number
  target: number
  hp: number
  bossSeconds: number
  summit: boolean
  levels: number[]
  magic: number[]
  relics: number[]
  glow: number // One uncapped relic doubles its bonus this run, without changing its stored level.
  skyClaim: number // Last collected flight, counted from total active play time.
  chests: number
  // Per unit: its stage of evolution, and whether it was ever hired. Both outlast every run.
  evolved: number[]
  met: number[]
  // The current goal, and what was done for it since it appeared.
  goal: number
  tally: number
  // Lower floors cleared since the last strong enemy, all strong enemies beaten, and what the frontier boss will feel of it.
  laps: number
  raids: number
  morale: number
  // The frontier boss keeps its wounds and its clock while the army is on the floors below.
  woundHp: number
  woundTime: number
  // Place of a golden enemy on this floor, or -1.
  golden: number
  // For the book: every defender beaten (in the order of FOES), every coloured slime called and every ally sent out,
  // and the pages that nobody has looked at yet.
  slain: number[]
  called: number[]
  sent: number[]
  news: string[]
  // Golden enemies beaten and flying chests caught.
  gilded: number
  skies: number
  // The day whose quests these are, and how many steps of each achievement have paid out.
  day: number
  daily: Daily[]
  trophies: Record<string, number>
  blessings: number[]
  active: number[]
  cooldown: number[]
  gold: number
  gems: number
  best: number
  rebirths: number
  // Which familiars have joined, and the one that is along: its place in the list, or -1.
  pals: number[]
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

// Everybody who defends the tower: the eight kinds in its squads, then the bosses. Saves count them in this order.
export const FOES = [
  { name: '見習い騎士', sprite: 8 }, { name: '森の弓使い', sprite: 9 }, { name: '白の僧侶', sprite: 10 }, { name: '赤盾の騎士', sprite: 11 },
  { name: '青盾の騎士', sprite: 24 }, { name: 'エルフの弓使い', sprite: 25 }, { name: '星の魔法使い', sprite: 26 }, { name: '聖騎士', sprite: 27 },
  ...BOSS_NAMES.map((name, i) => ({ name, sprite: bossSquads[i][0] })),
]
const GUARDS = FOES.length - BOSS_NAMES.length
const foeOf = new Map(FOES.map((foe, i) => [foe.sprite, i]))
export function foeIndex(sprite: number) {
  return foeOf.get(sprite)!
}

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
    * 1.2316 ** Math.min(500, Math.max(0, n - 500))
    * 1.2285 ** Math.max(0, n - 1000)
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

// Three floors cleared below the frontier draw out a strong enemy. Each one beaten weakens the boss that blocks the way up.
export const RAID_LAPS = 3
export const RAID_LIFE = 2.2
export const RAID_GOLD = 3
export const MORALE_PCT = 10
export const MORALE_CAP = 3
export const GOLDEN_CHANCE = 0.05
export const GOLDEN_LIFE = 2
export const GOLDEN_GOLD = 6

// The next floor down, or 0 on the first. A beaten boss does not come back, so the army walks through its floor.
export function floorBelow(floor: number) {
  return floor - ((floor - 1) % 10 || floor === 1 ? 1 : 2)
}

// The next floor up from one below the frontier.
export function floorAbove(s: Progress) {
  return s.floor + ((s.floor + 1) % 10 || s.floor + 1 === s.reached ? 1 : 2)
}

// Where a strong enemy stands, or 0. It is on the lower floor that the army is on, or already in sight on the next one
// while the army fights the last squad before it.
export function raidFloor(s: Progress) {
  if (s.floor >= s.reached || s.floor % 10 === 0) return 0
  if (s.laps >= RAID_LAPS) return s.floor
  const next = floorAbove(s)
  return s.laps === RAID_LAPS - 1 && next < s.reached ? next : 0
}

export function raiding(s: Progress) {
  return raidFloor(s) === s.floor
}

// Who stands on a floor right now, and how much the one in front of the army can take.
export function opponents(s: Progress, floor = s.floor): readonly number[] {
  return floor === raidFloor(s) ? bossSquads[s.raids % bossSquads.length] : formation(floor)
}

// Whom a game without a book must have beaten: every squad below its best floor, and the strong enemies in their order.
export function provenVictims(s: Progress) {
  const slain = FOES.map(() => 0)
  const climb = (floors: number, times: number) => {
    for (let floor = 1; times && floor <= floors; floor++) for (const sprite of formation(floor)) slain[foeIndex(sprite)] += times
  }
  climb(SUMMIT, Math.floor(s.best / SUMMIT))
  climb(s.best % SUMMIT, 1)
  bossSquads.forEach((_, i) => {
    slain[GUARDS + i] += Math.floor(s.raids / bossSquads.length) + Number(i < s.raids % bossSquads.length)
  })
  return slain
}

// best counts cleared floors across towers. Reaching a floor is not the same as beating it.
export function clearedBefore(s: Progress, floor = s.floor) {
  return (s.tower - 1) * SUMMIT + floor <= s.best
}

export function travelFactor(s: Progress) {
  return clearedBefore(s) ? 1 - relicAmount(DEEP.flag, s.relics[DEEP.flag]) / 100 : 1
}

export function reducedLife(s: Progress, hp: number, floor: number) {
  if (!clearedBefore(s, floor)) return hp
  return Math.ceil(hp * (1 - relicAmount(DEEP.hammer, s.relics[DEEP.hammer]) / 100))
}

export function frontierLife(s: Progress) {
  return reducedLife(s, enemyLife(s.reached, 0, s.tower), s.reached)
}

export function opponentLife(s: Progress) {
  const hp = raiding(s) ? Math.ceil(standardLife(s.floor, s.tower) * RAID_LIFE)
    : enemyLife(s.floor, s.target, s.tower) * (s.golden === s.target ? GOLDEN_LIFE : 1)
  return reducedLife(s, hp, s.floor)
}

export function bounty(floor: number) {
  return 34 * 1.21 ** (floor - 1)
}

export function freshGame(seed = Math.floor(Math.random() * 0x7ffffffe) + 1): Progress {
  return {
    version: 2, started: false, autoTrain: false, floor: 1, reached: 1, target: 0, hp: enemyLife(1), bossSeconds: 0, summit: false,
    levels: UNITS.map((_, i) => Number(i < 2)), magic: MAGIC.map(() => 0), relics: Array(RELICS.length).fill(0), chests: 0,
    glow: -1, skyClaim: 0, evolved: UNITS.map(() => 0), met: UNITS.map((_, i) => Number(i < 2)), goal: 0, tally: 0,
    laps: 0, raids: 0, morale: 0, woundHp: 0, woundTime: 0, golden: -1,
    slain: FOES.map(() => 0), called: SLIME_VARIANTS.map(() => 0), sent: UNITS.map(() => 0), news: [], gilded: 0, skies: 0,
    day: 0, daily: [], trophies: {},
    blessings: [0, 0, 0], active: [0, 0], cooldown: [0, 0],
    gold: startingGold(0), gems: 0, best: 0, rebirths: 0, pals: FAMILIARS.map(() => 0), familiar: -1, tower: 1,
    kills: 0, summons: 0, earned: 0, seconds: 0, seed,
  }
}

export function relicPower(s: Progress, i: number) {
  return 1 + relicAmount(i, s.relics[i], s.glow) / 100
}

// The bonus of a contract at a level, in percent.
export function blessingAmount(i: number, level: number) {
  const { pct, more } = BLESSINGS[i], tens = Math.floor(level / 10)
  return pct * level + more * (tens * (level % 10) + 5 * tens * (tens - 1))
}

export function blessingPower(s: Progress, i: number) {
  return 1 + blessingAmount(i, s.blessings[i]) / 100
}

export function spellPower(s: Progress, i: number) {
  const base = (i === 0 ? 1.6 : 1.5) + tiered(s.magic[i] ?? 0, 20, 0.05, 60, 0.03, 0.02)
  return Math.round(base * (s.familiar === 6 ? 125 : 100) * relicPower(s, DEEP.lantern)) / 100
}

export function spellDuration(s: Progress, i: number) {
  return DURATION[i] * relicPower(s, 8)
}

// How long a spell rests once it has worn off.
export function spellRest(s: Progress, i: number) {
  return (COOLDOWN[i] - DURATION[i]) / relicPower(s, 7)
}

// How likely it is, in percent, that a spell starts all over when it wears off, without any rest.
export function spellEncore(s: Progress) {
  return relicAmount(DEEP.watch, s.relics[DEEP.watch])
}

export function variantChance(s: Progress) {
  return magicVariantPct(s.magic[6] ?? 0) / 100
}

export function critChance(s: Progress) {
  const base = s.familiar === 4 ? 0.16 : 0.1
  const magic = magicCritPct(s.magic[7] ?? 0) / 100
  return Math.min(1, base + magic + relicAmount(14, s.relics[14]) / 100)
}

export function bossMagicMult(s: Progress) {
  return 1 + magicBossPct(s.magic[8] ?? 0) / 100
}

export function costDiscount(s: Progress) {
  const magicOff = magicDiscountPct(s.magic[9] ?? 0) / 100
  return (1 - relicAmount(13, s.relics[13]) / 100) * (1 - magicOff)
}

export function goldMultiplier(s: Progress, withMagic = true) {
  return relicPower(s, 2) * blessingPower(s, 1)
    * (withMagic && s.active[1] > 0 ? spellPower(s, 1) : 1)
}

export function maxDemons(s: Progress) {
  return 5 + s.magic[2]
}

export function pace(s: Progress, i: number, variant = 0) {
  const mult = i === 0 ? SLIME_VARIANTS[variant].paceMult : 1
  return UNITS[i].interval * mult / relicPower(s, 4)
}

// Nothing strikes back at the army: stamina is how many strikes an ally lands before it retires.
export function stamina(s: Progress) {
  return relicPower(s, 11)
}

// Faster attacks grant more strikes per visit, keeping each ally on screen for a useful time.
// Slimes ignore stamina, because longer visits would only keep the summoning slots locked.
export function swings(s: Progress, i: number, variant = 0) {
  const base = Math.round(UNITS[i].swings * relicPower(s, 4))
  if (i !== 0) return base * stamina(s)
  if (!variant) return base
  const v = SLIME_VARIANTS[variant]
  return Math.round(base * v.swingsMult) + v.swingsAdd
}

export function deploymentBonus(s: Progress, i: number) {
  const levels = Math.min(LEVEL_SPEED_CAP, Math.floor(s.levels[i] / 10) * LEVEL_SPEED_PCT)
  return Math.round((levels + magicMarchPct(s.magic[3] ?? 0) + relicAmount(9, s.relics[9], s.glow)) * 100) / 100
}

export function spawnPeriod(s: Progress, i: number) {
  return UNITS[i].cycle / (1 + deploymentBonus(s, i) / 100)
}

// So many allies of a kind find room on a floor. Whoever stays long and comes back quickly would need more. Those who are
// there then strike for the others as well, so that no level of a relic is lost.
export const SIDE_BY_SIDE = 6
// How long an ally takes to the enemy, and off the floor after its last strike, in seconds.
const WALK_IN = 1.2
export function teamwork(s: Progress, i: number) {
  if (i <= 0) return 1
  const visit = WALK_IN + swings(s, i) * pace(s, i)
  return Math.max(1, visit / spawnPeriod(s, i) / SIDE_BY_SIDE)
}

export function movement(i: number, variant = 0) {
  if (!i) return 0.89 * SLIME_VARIANTS[variant].moveMult
  const sprite = UNITS[i].sprite
  if ([2, 17, 22, 33, 37, 45, 66, 71].includes(sprite)) return 0.65
  if ([7, 19, 35, 39, 42, 43, 64, 69, 70, 72].includes(sprite)) return 0.43
  return 0.52
}

// Smooth undiscounted gold invested to reach `level`, paired with a global DPS envelope and a bounded breakthrough sawtooth.
// This keeps newer allies stronger at the same investment and evolution while letting older allies briefly surge ahead on breakthroughs.
function invested(i: number, level: number) {
  const u = UNITS[i]
  const entry = u.hire || u.baseCost * 1.9
  return entry + u.baseCost * (CYCLE_COST ** (level - 1) - 1) / (CYCLE_COST - 1)
}

function powerEnvelope(gold: number) {
  const x = Math.max(0, Math.log10(gold))
  const boost = -0.63
    + 0.125 * Math.min(x, 12)
    + 0.048 * Math.min(28, Math.max(0, x - 12))
    + 0.025 * Math.max(0, x - 40)
  return gold * (10 ** boost)
}

function milestoneWave(level: number) {
  if (level <= 1) return 1
  let prev = 1
  for (const m of MILESTONES) {
    if (level === m.level) return 1
    if (level < m.level) return m.powerMult ** (-((level - prev) / (m.level - prev)))
    prev = m.level
  }
  return 1
}

// The attack before any bonus. `times` tells how often today's price was paid for an ally.
export function plainPower(i: number, level: number, times = 1) {
  if (!i) return 7 * (powerEnvelope(invested(0, level)) / powerEnvelope(invested(0, 1))) * milestoneWave(level)
  const unit = UNITS[i]
  const peer = Math.min(i, KNIGHT), lead = HIGH_LEAD[i - KNIGHT - 1] ?? 1
  return powerEnvelope(invested(i, level) * times) * (1.036 ** (ALLY_TIER.get(peer) ?? 0)) * ((UNITS[peer].baseCost * times / 12) ** 0.024) * lead
    * milestoneWave(level) / (unit.swings / unit.cycle)
}

// An ally that was hired at `times` today's price belongs to the first level that is as strong today.
export function levelAfterCut(i: number, level: number, times: number) {
  const before = plainPower(i, level, times)
  while (level < levelCap(i) && plainPower(i, level) < before) level++
  return level
}

// There used to be no breakthrough between these levels, and an ally on its way had lost up to this much of its strength.
const WIDE_GAPS = [
  [100, 250, 3], [250, 500, 3.5], [500, 1000, 4], [1000, 1500, 4], [1500, 2000, 4.5], [2000, 2500, 4.5], [2500, 3000, 5],
] as const

// Most are stronger with a breakthrough every 50 levels. Whoever would be weaker gets the few levels that make up for it.
export function levelAfterSplit(i: number, level: number) {
  if (level <= 100) return level
  const worth = (n: number) => powerEnvelope(invested(i, n))
  const gap = WIDE_GAPS.find(([from, to]) => level > from && level < to)
  const before = worth(level) * (gap ? gap[2] ** (-(level - gap[0]) / (gap[1] - gap[0])) : 1)
  while (level < levelCap(i) && worth(level) * milestoneWave(level) < before) level++
  return level
}

// What all bonuses but the bond multiply it by.
export function bonusPower(s: Progress, i: number, boosted = true) {
  const familiar = s.familiar === 7 ? 1.2 : (i === 0 && s.familiar === 0) ? 1.5 : (i > 0 && s.familiar === 5) ? 1.25 : 1
  return relicPower(s, 0) * blessingPower(s, 0) * familiar
    * relicPower(s, i ? 3 : 1) * stagePower(s.evolved[i])
    * (1 + magicEmblemPct(s.magic[4] ?? 0) / 100) * (boosted && s.active[0] > 0 ? spellPower(s, 0) : 1)
}

export function unitPower(s: Progress, i: number, level = s.levels[i], boosted = true) {
  if (level === 0) return 0
  // One contribution per hired species, independent of how many copies happen to be on screen.
  const bond = i === 0 ? bondPower(s, boosted) : 0
  return Math.round(plainPower(i, level) * bonusPower(s, i, boosted) + bond)
}

export function bondPower(s: Progress, boosted = true) {
  if (!s.magic[5]) return 0
  let power = 0
  for (let i = 1; i < UNITS.length; i++) power += unitPower(s, i, s.levels[i], boosted)
  return Math.round(power * magicBondPct(s.magic[5]) / 100 * (s.familiar === 0 ? 1.5 : 1))
}

// Attack power jumps sharply at round-number milestones (10, 25, 50, 100, 150, 200...).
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

export function unitCost(i: number, level: number, s?: Progress) {
  const discount = s ? costDiscount(s) : 1
  if (level === 0) return Math.max(1, Math.ceil(UNITS[i].hire * discount))
  const milestone = milestoneAt(level + 1)
  const factor = milestone ? milestone.costMult : 1
  return Math.max(1, Math.ceil(UNITS[i].baseCost * CYCLE_COST ** (level - 1) * factor * discount))
}

// Adds up the next prices of a batch. MAX goes as far as the gold lasts, but always shows at least the next price.
function bulk(s: Progress, batch: number, limit: number, cost: (step: number) => number) {
  let amount = 0, price = 0
  while (amount < Math.min(batch, limit)) {
    const next = cost(amount)
    if (batch === Infinity && amount && price + next > s.gold) break
    price += next
    amount++
  }
  return { amount, price }
}

export function quote(s: Progress, i: number, batch: number) {
  const level = s.levels[i]
  // Recruiting and upgrading are distinct.
  return bulk(s, batch, level ? levelCap(i) - level : 1, step => unitCost(i, level + step, s))
}

export function spellCost(s: Progress, i: number, level = s.magic[i]) {
  const m = MAGIC[i]
  return Math.ceil(m.cost * m.scale ** level * m.ramp ** (level * (level - 1) / 2))
}

export function spellQuote(s: Progress, i: number, batch: number) {
  const level = s.magic[i]
  return bulk(s, batch, MAGIC[i].cap - level, step => spellCost(s, i, level + step))
}

// What the shop says about a spell: the effect, its strength now, and its strength after the next purchase.
export function magicStep(s: Progress, i: number, amount = 1) {
  const effect = [
    '全員の攻撃力', '獲得ゴールド', 'スライムの上限', '仲間の出現速度',
    '全員の攻撃力', '仲間からスライムへ', '色違い出現率', '会心率', 'ボスへのダメージ', '強化コスト軽減',
  ][i]
  const strength = (p: Progress) => {
    const lv = p.magic[i] ?? 0
    if (i < 2) return `×${spellPower(p, i)}`
    if (i === 2) return maxDemons(p) + '体'
    if (i === 3) return `+${magicMarchPct(lv)}%`
    if (i === 4) return `+${magicEmblemPct(lv)}%`
    if (i === 5) return `+${magicBondPct(lv)}%`
    if (i === 6) return `${magicVariantPct(lv)}%`
    if (i === 7) return `+${magicCritPct(lv)}%`
    if (i === 8) return `+${magicBossPct(lv)}%`
    return `-${magicDiscountPct(lv)}%`
  }
  const goal = Math.min(MAGIC[i].cap, s.magic[i] + amount)
  const next = goal > s.magic[i] ? strength({ ...s, magic: s.magic.map((level, j) => i === j ? goal : level) }) : ''
  return { effect, now: strength(s), next }
}

// Spell durations and cooldowns: tenths of a second under a minute, minutes and whole seconds from a minute up.
export function spanText(seconds: number) {
  const tenths = Math.round(seconds * 10) / 10
  if (tenths < 60) return tenths + '秒'
  const whole = Math.round(seconds)
  const mins = Math.floor(whole / 60), rem = whole % 60
  return rem ? `${mins}分${rem}秒` : `${mins}分`
}

// What casting one of the two spells of the battle does, by the rules that the game itself goes by.
export function spellFacts(s: Progress, i: number) {
  const { effect, now } = magicStep(s, i)
  return { effect, power: now, lasts: spanText(spellDuration(s, i)), rests: spanText(spellRest(s, i)) }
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
  return s.summit ? SUMMIT : Math.max(s.floor, s.reached) - 1
}

export function rebirthGems(s: Progress) {
  const n = Math.floor(cleared(s) / 10)
  return cleared(s) >= PRESTIGE_FLOOR ? Math.round(n * n * 0.5 * s.tower * relicPower(s, 15)) : 0
}

export const REBIRTH_CHEST_FLOORS = 150
export const REBIRTH_CHEST_CAP = 5

export function rebirthChests(s: Progress, preview = false) {
  const floors = preview ? Math.max(cleared(s), PRESTIGE_FLOOR) : cleared(s)
  return Math.min(REBIRTH_CHEST_CAP, Math.floor(floors / REBIRTH_CHEST_FLOORS))
}

export function startingGold(rebirths: number) {
  return 80 + 100 * rebirths
}

// What the next life starts with. The slime and the bat are always there. The relics add gold, levels of the slime and
// the cheapest of the other allies, already hired.
export function newLife(s: Progress) {
  const gift = (i: number) => relicAmount(i, s.relics[i])
  return {
    gold: startingGold(s.rebirths + 1) + gift(DEEP.purse),
    slime: Math.max(1, gift(DEEP.diary)),
    // Whoever has never fought for the player has promised nothing.
    allies: ALLY_ORDER.slice(1).filter(i => s.met[i]).slice(0, gift(DEEP.letter)),
  }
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

export function offlinePercent(s: Progress) {
  return OFFLINE_PCT * relicPower(s, DEEP.bank)
}

// A fixed share of passive income, including permanent progress but never kills or active spells.
export function offlineReward(s: Progress, seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0 || !s.started || s.summit) return 0
  return Math.floor(garrisonRate(s) * (Math.min(OFFLINE_CAP, seconds) * offlinePercent(s) / 100))
}

const suffix = ['', '万', '億', '兆', '京', '垓', '秭', '穣', '溝', '澗', '正', '載', '極']
export function fmt(value: number) {
  if (value < 1e4) return Math.floor(value).toLocaleString('en-US')
  const index = Math.floor(Math.log10(value) / 4)
  if (index >= suffix.length) return value.toExponential(2).replace('e+', 'e')
  const part = value / 1e4 ** index
  const digits = part < 10 ? 2 : part < 100 ? 1 : 0
  // A full hundred may come out of the division a hair too small.
  const factor = 10 ** digits
  const number = Math.floor(part * factor * (1 + 1e-12)) / factor
  return number + suffix[index]
}

export function timeText(value: number) {
  if (value < 60) return `${Math.floor(value)}秒`
  if (value < 3600) return `${Math.floor(value / 60)}分${Math.floor(value % 60)}秒`
  return `${Math.floor(value / 3600)}時間${Math.floor(value % 3600 / 60)}分`
}
