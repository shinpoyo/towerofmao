import { COOLDOWN, DURATION, LEVEL_CAP, MAGIC, SUMMIT, UNITS, enemyLife, formation, freshGame } from './rules.ts'
import type { Progress } from './rules.ts'

export const SAVE_ID = 'mao.tower.progress.v1'
const PREVIOUS = SAVE_ID + '.previous'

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
  return JSON.stringify({ s, options, saved })
}

function valid(value: unknown, max: number, integer = true, min = 0): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    && (!integer || Number.isInteger(value))
}

function vector(value: unknown, limits: readonly number[], integer = true): value is number[] {
  return Array.isArray(value) && value.length === limits.length
    && limits.every((limit, i) => valid(value[i], limit, integer))
}

// The same checks apply to user-selected files and local copies. Never merge unknown fields.
export function decode(raw: string | null): Snapshot | null {
  if (!raw || raw.length > 32000) return null
  try {
    const data = JSON.parse(raw)
    const s = data.s
    if (!s || s.version !== 1 || !valid(data.saved, Number.MAX_SAFE_INTEGER)) return null
    if (typeof s.summit !== 'boolean' || typeof s.started !== 'boolean') return null
    if (!valid(s.floor, SUMMIT, true, 1) || !valid(s.target, formation(s.floor).length - 1)) return null
    if (s.summit && (s.floor !== SUMMIT || s.hp !== 0)) return null
    if (!valid(s.hp, enemyLife(s.floor, s.target), false, s.summit ? 0 : Number.MIN_VALUE)) return null
    if (!valid(s.best, SUMMIT, true, s.summit ? SUMMIT : s.floor - 1)) return null
    if (!valid(s.bossSeconds, 1e12, false) || !valid(s.seconds, 1e12, false)) return null
    if (!valid(s.gold, 1e280, false) || !valid(s.earned, 1e280, false)) return null
    if (![s.gems, s.kills, s.summons, s.rebirths].every(v => valid(v, Number.MAX_SAFE_INTEGER))) return null
    s.autoTrain = s.autoTrain === true && s.rebirths > 0
    if (!valid(s.seed, 0xffffffff)) return null
    if (Array.isArray(s.levels) && s.levels.length === 8) {
      s.levels.push(...Array(UNITS.length - 8).fill(0))
    }
    if (!vector(s.levels, UNITS.map(() => LEVEL_CAP)) || !s.levels[0] || !s.levels[1]) return null
    if (!vector(s.magic, MAGIC.map(m => m.cap)) || !vector(s.relics, Array(8).fill(1e9))) return null
    if (!vector(s.blessings, [1e8, 1e8, 1e8])) return null
    if (!vector(s.active, DURATION, false) || !vector(s.cooldown, COOLDOWN, false)) return null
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
