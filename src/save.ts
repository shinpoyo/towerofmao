import {
  CONTRACT_CAP, COOLDOWN, DURATION, FAMILIARS, FOES, MAGIC, MORALE_CAP, PRESTIGE_FLOOR, RAID_LAPS, RELICS,
  SLIME_VARIANTS, STAGE_CAP, STONE_TO_GEMS, SUMMIT, UNITS, canGlow, cleared, enemyLife, formation, freshGame, frontierLife,
  levelAfterCut, levelAfterSplit, levelCap, opponentLife, opponents, provenVictims, skyTime, spellDuration, spellRest,
} from './rules.ts'
import type { Daily, Progress } from './rules.ts'
import { CHAPTERS } from './book.ts'
import { DAILY, GUIDE, QUESTS, RETURNING, guided } from './goals.ts'
import { TROPHIES } from './trophies.ts'

export const SAVE_ID = 'mao.tower.progress.v1'
const PREVIOUS = SAVE_ID + '.previous'
// Which rules the levels in a save were bought under: 2 brought cheaper late allies, 3 a breakthrough every 50 levels.
const PRICES = 3

export interface Options {
  sound: boolean
  music: boolean
  motion: boolean
  damage: boolean
  // Whether the menu sheet of the phone layout is open. The tabs change it, so it has no switch in the settings.
  panel: boolean
}

export interface Snapshot {
  s: Progress
  options: Options
  saved: number
}

export function newOptions(reduce = false): Options {
  return { sound: true, music: false, motion: !reduce, damage: true, panel: true }
}

export function encode(s: Progress, options: Options, saved = Date.now()) {
  return JSON.stringify({ s, options, saved, prices: PRICES })
}

function valid(value: unknown, max: number, integer = true, min = 0): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    && (!integer || Number.isInteger(value))
}

function vector(value: unknown, limits: readonly number[], integer = true): value is number[] {
  return Array.isArray(value) && value.length === limits.length
    && limits.every((limit, i) => valid(value[i], limit, integer))
}

// Saves from before evolution receive gems in place of the stones their past rebirths would have brought,
// and remember the allies that such a fortune must have hired.
function addEvolution(s: Progress, legacyStars: number) {
  const minimum = PRESTIGE_FLOOR / 5 * s.rebirths
  const legacyStones = 4 * s.rebirths + Math.floor((legacyStars - minimum) / 10)
  s.gems = Math.min(Number.MAX_SAFE_INTEGER, s.gems + legacyStones * STONE_TO_GEMS)
  s.evolved = UNITS.map(() => 0)
  // Indices 20..31 used to be gated by rebirth stars before all allies became hireable with gold.
  s.met = UNITS.map((u, i) => Number(s.levels[i] > 0 || s.rebirths > 0 && i < 20 && u.hire * 20 <= s.earned))
  s.goal = s.rebirths || s.reached > 10 ? RETURNING : 0
  s.tally = s.laps = s.raids = s.morale = s.woundHp = s.woundTime = 0
  s.golden = -1
}

// Saves from before the book know whom they must have beaten. Everything else begins to count now.
function addRecords(s: Progress) {
  s.slain = provenVictims(s)
  s.called = SLIME_VARIANTS.map(() => 0)
  s.sent = UNITS.map(() => 0)
  s.gilded = s.skies = 0
}

// How many allies there were before those of the high floors joined at the end of every list.
const OLD_ROSTER = 32

// Three of them used to cost this many times as much. An ally fights with the gold that went into it, so whoever
// had already hired one gets enough levels to keep its strength.
const PRICE_CUTS = [[29, 350], [30, 7.64e4], [31, 2.84e6]] as const

// Familiars used to join on their own, one after the other, as soon as the stars reached these numbers.
const PAL_STARS = [20, 50, 100, 200, 450, 1000, 2300, 4800]

function validDaily(list: unknown): list is Daily[] {
  return Array.isArray(list) && list.length === DAILY && list.every(q => q && valid(q.id, QUESTS.length - 1)
    && valid(q.need, 1e6, true, 1) && valid(q.done, q.need) && typeof q.paid === 'boolean' && (!q.paid || q.done === q.need))
}

// Nothing in here is worth losing a game over: whatever does not fit is dropped, and the quests of a day are drawn anew.
function tidyRecords(s: Progress) {
  if (guided(s) || !valid(s.day, 1e9) || !validDaily(s.daily)) {
    s.day = 0
    s.daily = []
  }
  s.daily = s.daily.map(({ id, need, done, paid }) => ({ id, need, done, paid }))
  s.trophies = Object.fromEntries(TROPHIES.flatMap(({ key, steps }) => {
    const taken = s.trophies?.[key]
    return valid(taken, steps.length, true, 1) ? [[key, taken]] : []
  }))
  const known = new Set(CHAPTERS.flatMap(chapter => chapter.pages(s)).filter(page => page.known).map(page => page.key))
  s.news = Array.isArray(s.news) ? [...new Set(s.news)].filter(key => known.has(key)) : []
}

function validClimb(s: Progress) {
  if (!valid(s.laps, RAID_LAPS) || !valid(s.raids, Number.MAX_SAFE_INTEGER) || !valid(s.morale, MORALE_CAP)) return false
  const n = opponents(s).length
  if (s.target >= n || !valid(s.golden, n > 1 ? n - 1 : -1, true, -1)) return false
  if (!valid(s.woundHp, 1e300, false) || !valid(s.woundTime, 1e12, false)) return false
  if (!s.woundHp) return !s.woundTime
  return s.floor < s.reached && s.reached % 10 === 0 && s.woundHp <= frontierLife(s)
}

// The same checks apply to user-selected files and local copies. Never merge unknown fields.
export function decode(raw: string | null): Snapshot | null {
  if (!raw || raw.length > 32000) return null
  try {
    const data = JSON.parse(raw)
    const s = data.s
    if (!s || (s.version !== 1 && s.version !== 2) || !valid(data.saved, Number.MAX_SAFE_INTEGER)) return null
    if (typeof s.summit !== 'boolean' || typeof s.started !== 'boolean') return null
    if (!valid(s.floor, SUMMIT, true, 1) || !valid(s.target, formation(s.floor).length - 1)) return null
    if (s.reached === undefined) s.reached = s.floor
    if (!valid(s.reached, SUMMIT, true, s.floor)) return null
    if (s.summit && (s.floor !== SUMMIT || s.reached !== SUMMIT || s.hp !== 0)) return null
    if (!valid(s.bossSeconds, 1e12, false) || !valid(s.seconds, 1e12, false)) return null
    if (!valid(s.gold, 1e280, false) || !valid(s.earned, 1e280, false)) return null
    if (![s.gems, s.kills, s.summons, s.rebirths].every(v => valid(v, Number.MAX_SAFE_INTEGER))) return null
    s.autoTrain = s.autoTrain === true && s.rebirths > 0
    if (!valid(s.seed, 0xffffffff)) return null
    if (!Array.isArray(s.relics) || ![8, 16, 23, 24, 26, 29, RELICS.length].includes(s.relics.length)) return null
    if (s.relics.length < RELICS.length) s.relics = [...s.relics, ...Array(RELICS.length - s.relics.length).fill(0)]
    if (!vector(s.relics, Array(RELICS.length).fill(1e9))) return null
    if (s.glow === undefined) s.glow = -1
    if (!valid(s.glow, RELICS.length - 1, true, -1)) return null
    if (s.glow >= 0 && (!s.rebirths || !s.relics[s.glow] || !canGlow(s.glow))) return null
    if (s.skyClaim === undefined) s.skyClaim = 0
    if (!valid(s.skyClaim, skyTime(s.seconds).flight)) return null
    if (s.chests === undefined) s.chests = 0
    if (!valid(s.chests, 1e9)) return null
    if (!vector(s.blessings, Array(3).fill(CONTRACT_CAP))) return null
    // Earlier versions cast spells for up to four times their plain duration.
    const lasts = DURATION.map((d, i) => Math.max(d * 4, spellDuration(s, i)))
    const rests = COOLDOWN.map((c, i) => Math.max(c * 2, spellDuration(s, i) + spellRest(s, i)))
    if (!vector(s.active, lasts, false) || !vector(s.cooldown, rests, false)) return null
    const minimumStars = s.rebirths * (PRESTIGE_FLOOR / 5)
    let legacyStars = valid(s.stars, s.rebirths ? Number.MAX_SAFE_INTEGER : 0, true, minimumStars) ? s.stars : minimumStars
    if (s.version === 1) {
      if (!Array.isArray(s.levels) || ![8, 16].includes(s.levels.length)) return null
      if (!Array.isArray(s.magic) || s.magic.length !== 4) return null
      s.levels.push(...Array(UNITS.length - s.levels.length).fill(0))
      s.magic.push(...Array(MAGIC.length - s.magic.length).fill(0))
      // One permanent relic drops every five floors. Only past runs pay out legacy stars for migration.
      const prior = s.relics.reduce((a: number, b: number) => a + b, 0) + s.chests - Math.floor(cleared(s) / 5)
      legacyStars = s.rebirths ? Math.max(minimumStars, prior) : 0
      s.tower = 1
      s.familiar = s.rebirths ? 0 : -1
      s.version = 2
    } else if (Array.isArray(s.magic) && s.magic.length === 6) {
      s.magic = [...s.magic, ...Array(MAGIC.length - s.magic.length).fill(0)]
    }
    for (const key of ['levels', 'met', 'evolved', 'sent']) {
      if (Array.isArray(s[key]) && s[key].length === OLD_ROSTER) s[key] = [...s[key], ...Array(UNITS.length - OLD_ROSTER).fill(0)]
    }
    if (!vector(s.magic, MAGIC.map(m => m.cap))) return null
    if (!valid(s.tower, Math.min(s.rebirths + 1, Math.floor(Number.MAX_SAFE_INTEGER / SUMMIT)), true, 1)) return null
    if (s.pals === undefined) s.pals = PAL_STARS.map(stars => Number(legacyStars >= stars))
    if (!vector(s.pals, FAMILIARS.map(() => 1)) || !valid(s.familiar, FAMILIARS.length - 1, true, -1)) return null
    if (s.familiar < 0 ? s.pals.includes(1) : !s.pals[s.familiar]) return null
    if (!valid(s.best, SUMMIT * s.tower, true, SUMMIT * (s.tower - 1) + cleared(s))) return null
    if (!vector(s.levels, UNITS.map((_, i) => levelCap(i))) || !s.levels[0] || !s.levels[1]) return null
    if (data.prices !== PRICES) {
      s.levels = s.levels.map((level: number, i: number) => levelAfterSplit(i, level))
      if (data.prices !== 2) for (const [i, times] of PRICE_CUTS) if (s.levels[i]) s.levels[i] = levelAfterCut(i, s.levels[i], times)
    }
    if (s.evolved === undefined) {
      addEvolution(s, legacyStars)
      // An unpublished version could stop in front of an enemy that does not exist here.
      if (s.tactics) s.hp = Math.min(s.hp, enemyLife(s.floor, s.target, s.tower))
    } else if (s.stones !== undefined) {
      if (!valid(s.stones, Number.MAX_SAFE_INTEGER)) return null
      s.gems = Math.min(Number.MAX_SAFE_INTEGER, s.gems + s.stones * STONE_TO_GEMS)
    }
    if (!vector(s.met, UNITS.map(() => 1))) return null
    if (!vector(s.evolved, UNITS.map(() => STAGE_CAP))) return null
    if (!valid(s.goal, 1e9) || !valid(s.tally, guided(s) ? GUIDE[s.goal].need : Number.MAX_SAFE_INTEGER) || !validClimb(s)) return null
    // Goals used to repeat without an end, and the last one still counted here.
    if (!guided(s)) s.tally = 0
    if (s.slain === undefined) addRecords(s)
    const endless = (list: readonly unknown[]) => list.map(() => Number.MAX_SAFE_INTEGER)
    if (!vector(s.slain, endless(FOES)) || !vector(s.called, endless(SLIME_VARIANTS)) || !vector(s.sent, endless(UNITS))) return null
    if (!valid(s.gilded, Number.MAX_SAFE_INTEGER) || !valid(s.skies, Number.MAX_SAFE_INTEGER)) return null
    tidyRecords(s)
    if (!valid(s.hp, opponentLife(s), false, s.summit ? 0 : Number.MIN_VALUE)) return null
    const state = freshGame()
    for (const key of Object.keys(state)) Object.assign(state, { [key]: s[key] })
    const options = newOptions()
    for (const key of Object.keys(options) as (keyof Options)[]) {
      if (typeof data.options?.[key] === 'boolean') options[key] = data.options[key]
    }
    return { s: state, saved: data.saved, options }
  } catch {
    return null
  }
}

export function readSave(storage: Storage) {
  return decode(storage.getItem(SAVE_ID)) ?? decode(storage.getItem(PREVIOUS))
}

export function writeSave(storage: Storage, raw: string) {
  const previous = storage.getItem(SAVE_ID)
  if (previous && decode(previous)) storage.setItem(PREVIOUS, previous)
  storage.setItem(SAVE_ID, raw)
}
