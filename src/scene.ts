import {
  GUST, LEFT, PLINTH, ROOF, RUNES, SOIL, SPAN, STORY, WALK, WIDTH, flags, flame, ground, parapet, plinth, room, runes,
} from './castle.ts'
import { Game, enemyX } from './game.ts'
import type { GameEvent } from './game.ts'
import {
  BOSS_BONUS_TIME, FAMILIARS, GIANT, MORALE_PCT, RAID_LAPS, SLIME_VARIANTS, STAGES, STAGE_COLORS, SUMMIT,
  UNITS, fmt, frontierLife, guaranteedChest, isRanged, opponentLife, opponents, raidFloor,
} from './rules.ts'
import type { Options } from './save.ts'
import { RIM, surface } from './sprites.ts'
import type { Art } from './sprites.ts'

// Backing pixels per logical pixel of the framed tower on wide screens.
const FRAMED = 3
// Logical width that a compact board aims for: both pillars, edge to edge.
const PILLARS = 228
// Ground left in view between the first storey and the controls.
const LAWN = 12
// The plate with the health of a boss: its place on the ledge, and where in it the bar begins and how long it is.
const GAUGE = { x: 83, w: 145, from: 21, bar: 100 }
// Where the chest of a boss floor stands.
const CHEST_X = 201
// Length of the health bar below each enemy of a squad, by the size of the squad.
const SLOT = [0, 0, 40, 30]
// Seconds between two totals of damage, and between two flashes, on an enemy under constant attack.
const BEAT = 0.3
// How many finished texts and signs are kept.
const PRINTS = 96
const tau = Math.PI * 2
const xAt = (position: number) => LEFT + SPAN * position
const bound = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
const heights = [
  27, 15, 16, 21, 20, 23, 23, 24, 22, 21, 22, 24, 31, 31, 30, 30,
  20, 24, 20, 25, 24, 23, 24, 27, 22, 22, 22, 24, 30, 31, 31, 31,
  17, 15, 18, 17, 19, 18, 19, 24, 18, 16, 24, 25, 26, 25, 26, 27,
  17, 16, 16, 16, 17, 16, 16, 17, 30, 31, 31, 30, 30, 31, 31, 32,
  28, 24, 26, 28, 28, 30, 26, 28, 28, 29, 30, 31, 33,
]
// Those who fly, and the colours of the shots that are not blue.
const FLYING = [2, 15, 16, 31, 33, 41, 70, 75]
const SHOTS: Record<number, string> = { 0: '#cd6dff', 5: '#ff8048', 67: '#9dff5c', 68: '#ffe14d', 75: '#ff9cf0' }
// Every stage of evolution brings a figure closer to the size of the largest ones, so small allies grow the most.
const grown = (id: number, stage: number) => heights[id] + (38 - heights[id]) * 0.1 * Math.min(STAGES, stage)

interface Effect {
  kind: 'damage' | 'reward' | 'cut' | 'spark' | 'coin' | 'star' | 'chest'
  x: number
  y: number
  vx: number
  vy: number
  floor: number
  life: number
  duration: number
  color: string
  text?: string
  size: number
  // Damage that waits for the next total, and whether a critical hit is part of it.
  saved?: number
  critical?: boolean
}
const blood = ['#f8b885', '#ff694d', '#feedb4']
const purple = ['#fff1fb', '#e38bff', '#ae5bfc']
const treasure = ['#fffbe0', '#ffe174', '#ffae3d', '#ffffff']

// What the interface covers on a board that is filled by the tower, in CSS pixels.
export interface Cover {
  top: number
  bottom: number
  // The most that `bottom` can grow to. It decides the scale, so the tower keeps its size when a panel slides.
  most: number
  // How much of `bottom` lies behind an opaque panel and needs no painting.
  hidden: number
  // Lower edge of the title that greets a new player, or 0 without one.
  title: number
}

export class Scene {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private getGame: () => Game
  private options: Options
  private art: Art
  private tiles = new Map<string, HTMLCanvasElement>()
  private prints = new Map<string, HTMLCanvasElement>()
  private ruler = surface(1, 1).getContext('2d')!
  private flags!: HTMLCanvasElement[]
  private rings!: HTMLCanvasElement[][]
  private top!: HTMLCanvasElement
  private plinth!: HTMLCanvasElement
  private ground!: HTMLCanvasElement
  private cover: Cover | null = null
  private unit = FRAMED
  private zoom = 1
  private left = 0
  private width = WIDTH
  private height = 0
  // The camera looks at one storey: the one of the fight on a filled board, the lowest one in view on a framed one.
  // The anchor is the height at which a filled board shows it.
  private focus = 1
  private anchor = 0
  private cut = true
  private painted = 0
  private lintel = 0
  private dusk = 0
  private count = 4
  private time = 0
  private effects: Effect[] = []
  private flash = new Map<string, number>()
  private shake = 0
  private flare = 0
  private lastHit = -1
  private pulse = 0
  private label = ''
  private told = 0

  constructor(canvas: HTMLCanvasElement, game: () => Game, art: Art, options: Options) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: true })!
    this.getGame = game
    this.options = options
    this.art = art
    document.fonts.addEventListener('loadingdone', () => this.prints.clear())
    this.renew()
  }

  // Paints everything that is painted once and then kept.
  renew() {
    this.tiles.clear()
    this.flags = flags()
    this.rings = []
    this.top = parapet()
    this.plinth = plinth()
    this.ground = ground()
    this.resize(this.cover)
  }

  // Wide screens frame a few storeys under a battlement. With a cover, the tower fills the whole board instead.
  resize(cover: Cover | null = null) {
    this.cover = cover
    if (cover) this.fill(cover)
    else {
      this.count = matchMedia('(max-height: 690px)').matches ? 3 : 4
      this.unit = FRAMED
      this.left = 0
      this.width = WIDTH
      this.height = ROOF + this.count * STORY
      this.canvas.width = this.width * this.unit
      this.canvas.height = this.height * this.unit
      this.canvas.style.imageRendering = ''
    }
    this.ctx.imageSmoothingEnabled = false
    this.prints.clear()
    this.cut = true
  }

  private fill(cover: Cover) {
    const box = this.canvas.getBoundingClientRect()
    const density = Math.min(3, window.devicePixelRatio || 1)
    const wanted = Math.max(0.5, Math.min(box.width / PILLARS, (box.height - cover.top - cover.most) / (2.3 * STORY)))
    // Whole screen pixels keep the art sharp. Screens that are too coarse for a close match get a smooth reduction.
    const whole = Math.max(1, Math.round(wanted * density))
    const sharp = Math.abs(whole / (wanted * density) - 1) < 0.12
    this.unit = sharp ? whole : Math.max(3, Math.ceil(wanted * density))
    this.zoom = sharp ? whole / density : wanted
    this.canvas.width = Math.max(1, Math.round(box.width / this.zoom * this.unit))
    this.canvas.height = Math.max(1, Math.round(box.height / this.zoom * this.unit))
    this.canvas.style.imageRendering = sharp ? '' : 'auto'
    this.width = this.canvas.width / this.unit
    this.height = this.canvas.height / this.unit
    this.left = this.snap((WIDTH - this.width) / 2)
    this.painted = this.height - cover.hidden / this.zoom
  }

  // A panel that slides or is dragged only moves the camera. The canvas and its scale stay as they are.
  uncover(cover: Cover) {
    this.cover = cover
  }

  clear() {
    this.effects = []
    this.tiles.clear()
    this.flare = this.shake = 0
    this.cut = true
    this.flash.clear()
  }

  private snap(n: number) {
    return Math.round(n * this.unit) / this.unit
  }

  private bottom() {
    return bound(this.getGame().s.floor - (this.count - 2), 1, SUMMIT - this.count + 1)
  }

  private emit(kind: Effect['kind'], floor: number, x: number, y: number,
               vx: number, vy: number, duration: number, color: string, size: number, text?: string) {
    if (this.effects.length > 180) this.effects.shift()
    this.effects.push({ kind, floor, x, y, vx, vy, duration, life: duration, color, size, text })
  }

  private scatter(floor: number, x: number, y: number, colors: string[], n: number) {
    if (!this.options.motion) return
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * tau
      const velocity = 11 + Math.random() * 40
      this.emit('spark', floor, x, y, Math.cos(angle) * velocity, Math.sin(angle) * velocity - 16,
        0.23 + Math.random() * 0.28, colors[i % colors.length], 1 + Math.floor(Math.random() * 2))
    }
  }

  react(event: GameEvent) {
    const s = this.getGame().s
    if (event.type === 'hit') {
      const { floor, target, critical } = event
      const x = xAt(event.x)
      if (event.kind === -1 && this.options.motion) {
        const ally = FAMILIARS[s.familiar]
        const start = xAt(0.17)
        this.emit('star', floor, start, WALK - 32, (x - start) / 0.2, 95, 0.25, ally.color, 3)
        this.scatter(floor, start, WALK - 32, [ally.color, '#ffeda7'], 5)
      }
      if (event.bonusGold && this.options.motion) {
        this.emit('coin', floor, x, WALK - 12, (Math.random() - 0.5) * 20, -32, 0.55, '', 5)
        // Beside the head rather than over the face.
        this.emit('reward', floor, x + 30, 17, 0, -6, 0.72, '#ffe579', 8, '+' + fmt(event.bonusGold))
      }
      // A crowd lands twenty hits a second. Only some of them flash, or nothing would be left to see of the enemy.
      if (this.time - this.lastHit > BEAT) {
        this.flash.set(`${floor}-${target}`, 0.06)
        if (this.options.motion) {
          const hitColors = event.kind === 0 && event.variant > 0
            ? [SLIME_VARIANTS[event.variant].color, '#fff7d4']
            : critical ? blood : purple
          this.scatter(floor, x - 5, WALK - 11, hitColors, critical ? 9 : 4)
          this.emit('cut', floor, x - 4, WALK - 12, 0, 0, 0.15, critical ? '#fff193' : '#ffeefc', critical ? 14 : 9)
        }
        this.lastHit = this.time
        if (critical) this.shake = 0.11
      }
      if (this.options.damage) {
        // One total per enemy, right below the ceiling and clear of every head. It stands long enough to be read, while
        // the next hits are saved up for the total that follows.
        let hit = this.damage(floor, x)
        if (!hit) {
          this.emit('damage', floor, x, opponents(s).length === 1 ? 7 : 10, 0, -7, 0.64, '', 10, '0')
          hit = this.effects[this.effects.length - 1]
          hit.life = 0
        }
        hit.saved = (hit.saved ?? 0) + event.value
        hit.critical ||= critical
        if (hit.duration - hit.life >= BEAT) this.total(hit)
      }
    }
    if (event.type === 'spawn') {
      this.flare = event.kind === 0 ? 0.28 : 0.14
      if (event.kind === 0 && event.variant > 0) {
        const v = SLIME_VARIANTS[event.variant]
        this.scatter(s.floor, xAt(event.x), WALK - 10, [v.color, '#fffbe0', '#ffffff'], 12)
        this.emit('reward', s.floor, xAt(event.x) + 4, WALK - 24, 0, -13, 0.95, v.color, 9, v.tag)
      } else {
        this.scatter(s.floor, xAt(event.x), WALK - 8, purple, 6)
      }
    }
    if (event.type === 'retire') {
      const u = event.fighter
      this.scatter(s.floor, xAt(u.x), WALK - 6, purple, 4)
    }
    if (event.type === 'defeat') {
      const { floor, value, golden } = event
      const x = xAt(event.x)
      const last = this.damage(floor, x)
      if (last?.saved) this.total(last)
      this.scatter(floor, x, WALK - 9, golden ? treasure : blood, golden ? 24 : 11)
      this.emit('reward', floor, x, WALK - 23, 0, golden ? -9 : -8, golden ? 1.5 : 0.95, '#ffe579', golden ? 13 : 9, '+' + fmt(value))
      if (this.options.motion) {
        const coins = golden ? 17 : 5, spread = golden ? 7 : 13
        for (let i = 0; i < coins; i++) {
          this.emit('coin', floor, x, WALK - 10, (i - (coins - 1) / 2) * spread, -36 - Math.random() * (golden ? 62 : 40),
            golden ? 0.95 : 0.68, '', golden ? 7 : 6)
        }
      }
      if (golden) this.shake = 0.16
    }
    if (event.type === 'golden') this.scatter(s.floor, xAt(event.x), WALK - 14, treasure, 20)
    if (event.type === 'raid') {
      const x = xAt(enemyX(1, 0))
      this.scatter(event.floor, x, WALK - 16, event.won ? treasure : blood, 24)
      this.shake = 0.22
    }
    if (event.type === 'floor') {
      if (event.chest) {
        this.scatter(event.floor, CHEST_X, WALK - 8, treasure, 18)
        this.emit('chest', event.floor, CHEST_X, WALK, 0, -28, 1.05, '#ffe47a', 14)
        this.emit('reward', event.floor, CHEST_X - 14, WALK - 30, 0, -14, 1.15, '#ffe97d', 10, event.double ? '宝箱 ×2！' : '宝箱 GET!')
        this.shake = Math.max(this.shake, 0.14)
      }
      if (event.gems) this.shake = 0.25
      this.pulse = event.revisit ? 0.2 : 0.45
    }
    if (event.type === 'travel') {
      this.effects = []
      this.flash.clear()
      this.pulse = 0.2
    }
    if (event.type === 'rebirth') {
      this.clear()
      this.shake = 0.26
    }
    if (event.type === 'familiar') this.scatter(s.floor, xAt(0.17), WALK - 32, [FAMILIARS[event.index].color, '#fff'], 16)
  }

  private damage(floor: number, x: number) {
    return this.effects.find(e => e.kind === 'damage' && e.floor === floor && e.x === x)
  }

  private total(hit: Effect) {
    hit.text = fmt(hit.saved!) + (hit.critical ? '!' : '')
    hit.color = hit.critical ? '#ffdc5c' : '#fffceb'
    hit.size = hit.critical ? 12 : 10
    hit.life = hit.duration
    hit.saved = 0
    hit.critical = false
  }

  private rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(x, y, w, h)
  }

  // A picture that is painted once, at the scale of the board, and then shown for as long as it is needed. Lettering takes
  // far longer to draw than pictures do. A new one takes the place of the oldest.
  private print(key: string, w: number, h: number, paint: () => void) {
    const known = this.prints.get(key)
    if (known) return known
    let image = surface(1, 1)
    if (this.prints.size >= PRINTS) {
      const [oldest, used] = this.prints.entries().next().value!
      this.prints.delete(oldest)
      image = used
    }
    image.width = w * this.unit
    image.height = h * this.unit
    const board = this.ctx
    this.ctx = image.getContext('2d')!
    this.ctx.scale(this.unit, this.unit)
    try { paint() }
    finally { this.ctx = board }
    this.prints.set(key, image)
    return image
  }

  private stamp(image: HTMLCanvasElement, x: number, y: number) {
    this.ctx.drawImage(image, x, y, image.width / this.unit, image.height / this.unit)
  }

  private text(text: string, x: number, y: number, fontSize: number, color: string, stroke = 1.35) {
    const key = [text, fontSize, color, stroke].join('|')
    let image = this.prints.get(key)
    if (!image) {
      this.ruler.font = lettering(fontSize)
      const w = 2 * Math.ceil(this.ruler.measureText(text).width / 2 + 2), h = 2 * Math.ceil(fontSize * 0.7 + 2)
      image = this.print(key, w, h, () => this.letter(text, w / 2, h / 2, fontSize, color, stroke))
    }
    this.stamp(image, this.snap(x) - image.width / 2 / this.unit, this.snap(y) - image.height / 2 / this.unit)
  }

  private letter(text: string, x: number, y: number, fontSize: number, color: string, stroke = 1.35) {
    const c = this.ctx
    c.font = lettering(fontSize)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.lineWidth = stroke
    c.strokeStyle = '#100b1e'
    c.strokeText(text, this.snap(x), this.snap(y + 0.4))
    c.fillStyle = color
    c.fillText(text, this.snap(x), this.snap(y))
  }

  private sprite(sprite: HTMLCanvasElement, x: number, bottom: number, height: number) {
    const w = this.snap(height * sprite.width / sprite.height), h = this.snap(height)
    const left = this.snap(x - w / 2), top = this.snap(bottom - height)
    const place = this.art.places.get(sprite)
    if (place) this.ctx.drawImage(this.art.atlas, ...place, left, top, w, h)
    else this.ctx.drawImage(sprite, left, top, w, h)
  }

  // Two small stars that rise and fade around a figure of rank.
  private twinkle(x: number, y: number, height: number, t: number, color: string) {
    for (let i = 0; i < 2; i++) {
      const u = (t * 0.7 + i * 0.5 + x * 0.013) % 1
      const px = Math.round(x + Math.sin(i * 2.6 + x + Math.floor(t * 0.7 + i * 0.5)) * height * 0.5)
      const py = Math.round(y - height * (0.15 + 0.9 * u))
      const size = u < 0.25 || u > 0.75 ? 0 : 1
      this.rect(px - size, py, 1 + size * 2, 1, color)
      this.rect(px, py - size, 1, 1 + size * 2, '#fffdf0')
    }
  }

  private figure(id: number, x: number, y: number, height: number, bob: number,
                 { flash = 0, variant = 0, stage = 0, golden = false } = {}) {
    const c = this.ctx
    const floating = FLYING.includes(id)
    this.rect(Math.round(x - height * 0.44), Math.round(y - 1), Math.round(height * 0.88), 2, '#08071382')
    const lift = floating ? 5 + bob * 1.6 : bob
    const by = y - lift
    const cy = id === 1 ? height - Math.max(0, 2 - lift) * 0.5 : height
    if (golden || stage) {
      const rim = cy * RIM / this.art.units[id].height
      this.sprite(golden ? this.art.golden(id) : this.art.evolved(id, stage, variant), x, by + rim, cy + 2 * rim)
    } else this.sprite(id === 1 ? this.art.slimes[variant] : this.art.units[id], x, by, cy)
    if (flash > 0) {
      const alpha = c.globalAlpha
      c.globalAlpha = alpha * Math.min(0.45, flash * 14)
      this.sprite(this.art.bright[id], x, by, cy)
      c.globalAlpha = alpha
    }
    if (this.options.motion && (golden || stage >= STAGES)) this.twinkle(x, by, cy, this.time, STAGE_COLORS[STAGES])
  }

  private roomArt(floor: number, active: boolean, cleared: boolean) {
    const key = floor + (active ? '*' : cleared ? '+' : '')
    const cached = this.tiles.get(key)
    if (cached) return cached
    if (this.tiles.size > 28) this.tiles.delete(this.tiles.keys().next().value!)
    const bitmap = room(floor, active, cleared, this.getGame().s.tower)
    this.tiles.set(key, bitmap)
    return bitmap
  }

  private gate(x: number, t: number) {
    const c = this.ctx
    const radius = 17 + Math.round(this.flare * 9)
    const y = WALK - 1
    c.save()
    c.translate(x, y)
    const core = this.flare ? '#f89cffec' : '#c456ffd4'
    this.stamp(this.print(core, 48, 42, () => {
      const glow = this.ctx.createRadialGradient(24, 24, 0, 24, 24, 23)
      glow.addColorStop(0, core)
      glow.addColorStop(0.5, '#8922fb85')
      glow.addColorStop(1, '#7e13f900')
      this.ctx.fillStyle = glow
      this.ctx.fillRect(0, 0, 48, 42)
    }), -24, -31)
    const ring = this.rings[radius] ??= runes(radius)
    // One turn takes tau seconds.
    c.drawImage(ring[Math.floor(t / tau * RUNES / 3 * ring.length) % ring.length], -radius - 1, -5)
    for (let i = 0; i < 13; i++) {
      const u = (i * 0.618 + t * 0.52) % 1
      const px = Math.round(Math.cos(t * 1.75 + i * 2.2) * (radius - 3))
      const py = Math.round(-28 * u)
      c.globalAlpha = Math.sin(u * Math.PI)
      this.rect(px, py, 1, i % 4 ? 2 : 5, i % 3 ? '#e6a7ff' : '#ffffff')
      if (i % 4 === 0) this.rect(px - 1, py + 2, 3, 1, '#ffeaff')
    }
    c.restore()
  }

  // Health hangs on the ledge below the fight, where no figure and no number can cover it. Everyone in a squad has a bar
  // right under the feet, and the one under attack shines.
  private slots(count: number, target: number, pct: number) {
    const w = SLOT[count], at = (i: number) => Math.round(xAt(enemyX(count, i)) - w / 2)
    const left = at(0) - 3, width = at(count - 1) + w + 3 - left
    this.stamp(this.print('slots' + count, width, 9, () => {
      this.rect(1, 1, width - 2, 7, ink)
      for (let i = 0; i < count; i++) this.rect(at(i) - left, 2, w, 5, '#43182b')
      for (const y of [0, 8]) this.rect(1, y, width - 2, 1, '#ffcf66')
      for (const x of [0, width - 1]) this.rect(x, 1, 1, 7, '#ffcf66')
    }), left, 47)
    this.health(at(target), Math.max(1, this.snap(pct * w)))
    for (let i = target + 1; i < count; i++) this.rect(at(i), 49, w, 5, '#8c2748')
  }

  private health(x: number, width: number) {
    this.rect(x, 49, width, 5, '#e2305a')
    this.rect(x, 49, width, 1, '#ffb066')
    this.rect(x, 53, width, 1, '#9a1d49')
  }

  // A lone opponent has the ledge to itself, with room for its rank and what is left of it in percent.
  private gauge(label: string, pct: number, active: boolean) {
    const { x, w, from, bar } = GAUGE
    this.stamp(this.print('gauge' + label + active, w, 9, () => {
      const rim = active ? '#ffcf66' : '#8a7e9d'
      this.rect(1, 1, w - 2, 7, ink)
      this.rect(from, 2, bar, 5, '#43182b')
      this.letter(label, from / 2 + 0.5, 4.8, label === 'BOSS' ? 9 : 7, active ? '#ffe178' : '#c9bfdd', 1)
      for (const y of [0, 8]) this.rect(1, y, w - 2, 1, rim)
      for (const x of [0, w - 1]) this.rect(x, 1, 1, 7, rim)
    }), x, 47)
    const left = x + from
    this.health(left, Math.max(1, this.snap(pct * bar)))
    for (let i = 1; i < 4; i++) this.rect(left + i * bar / 4, 49, 1, 5, '#110b2199')
    this.text(Math.max(1, Math.ceil(pct * 100)) + '%', (left + bar + x + w) / 2 + 0.5, 51.7, 9.5, active ? '#fff4d6' : '#c9bfdd', 0.6)
  }

  private defenders(floor: number, active: boolean, t: number) {
    const s = this.getGame().s
    const ids = opponents(s, floor)
    const strong = floor === raidFloor(s)
    const boss = ids.length === 1
    const first = active ? s.target : 0
    for (let i = first; i < ids.length; i++) {
      const id = ids[i]
      const h = heights[id]
      const flash = this.flash.get(`${floor}-${i}`) ?? 0
      const phase = t * 3.4 + i * 2.4 + floor * 0.82
      const stride = active ? 0 : Math.sin(phase * 0.26) * 4
      const x = xAt(enemyX(ids.length, i)) + stride + flash * 21
      const bob = this.options.motion ? Math.max(0, Math.sin(phase)) * 1.2 : 0
      this.figure(id, x, WALK, h, bob, { flash, golden: active && s.golden === i })
    }
    // Bars mark the fight and the boss that keeps its wounds while the army is on the floors below. Nobody else has lost any health.
    if (active && !boss) this.slots(ids.length, s.target, s.hp / opponentLife(s))
    else if (active) this.gauge(strong ? '強敵' : 'BOSS', s.hp / opponentLife(s), true)
    else if (floor === s.reached && s.woundHp) this.gauge('BOSS', s.woundHp / frontierLife(s), false)
    if (floor >= s.reached && guaranteedChest(s, floor)) this.sprite(this.art.items[2], CHEST_X, WALK, 12)
    if (strong && !active) this.text('強敵', 131, 9, 9, '#ff9682')
    if (!active || strong) return
    if (boss) {
      const left = Math.max(0, Math.ceil(BOSS_BONUS_TIME - s.bossSeconds))
      if (left) this.text(left + 's', 132, 10, 10, '#ffdc85')
      if (s.morale && floor === s.reached) this.text(`攻撃+${s.morale * MORALE_PCT}%`, 212, 7, 8, '#9cffc7')
    } else if (floor < s.reached) {
      // One lamp for every floor cleared on the way up. The last one brings the strong enemy.
      this.text('強敵', 88, 7, 8, '#ffb9a0')
      for (let i = 0; i < RAID_LAPS; i++) {
        this.rect(98 + i * 6, 4, 6, 6, ink)
        this.rect(99 + i * 6, 5, 4, 4, i < s.laps ? '#ff7d54' : '#6a5a80')
        if (i < s.laps) this.rect(99 + i * 6, 5, 2, 2, '#ffe0a8')
      }
    }
  }

  private fighters(t: number) {
    const g = this.getGame()
    this.gate(xAt(0.15), t)
    if (!g.s.started) {
      const idle = this.options.motion ? Math.max(0, Math.sin(t * 3.1)) : 0
      this.figure(1, xAt(0.184), WALK, 18, this.options.motion ? Math.abs(Math.sin(t * 3.6)) * 3 : 0)
      this.figure(2, xAt(0.342), WALK, 17, idle)
      this.bubble('タップで召喚！', xAt(0.184), 2 + (this.options.motion ? Math.round(Math.sin(t * 3.6)) : 0))
      return
    }
    const goal = enemyX(opponents(g.s).length, g.s.target)
    const packed = g.army.length > 9
    const columns = Math.max(4, Math.floor((goal - 0.22) * SPAN / 13))
    const start = Math.max(0, g.army.length - 3 * columns)
    // Keep the giant in front even when later recruits fill every slot.
    const giant = g.army.find(unit => unit.variant === GIANT)
    const crowd = packed ? 0.61 : Math.max(0.72, 1.04 - g.army.length * 0.033)
    const spacing = Math.min(0.1, (goal - 0.235) / Math.max(1, g.army.length - 1))
    // A shallow three-lane formation keeps a summoned army readable at high levels.
    for (let lane = 0; lane < 3; lane++) {
      const last = lane === 2 && giant ? g.army.length : g.army.length - 1
      for (let rank = start; rank <= last; rank++) {
        const featured = rank === g.army.length
        const u = featured ? giant! : g.army[rank]
        const slot = featured ? 2 : rank - start
        if (!featured && (u === giant || (packed ? slot % 3 : u.id % 3) !== lane)) continue
        const id = UNITS[u.kind].sprite
        const swing = this.options.motion ? u.swing / 0.19 : 0
        const stage = g.s.evolved[u.kind]
        const h = (u.variant === GIANT ? 32 + Math.min(STAGES, stage) : grown(id, stage)) * crowd
        const position = packed
          ? goal - 0.095 - Math.floor(slot / 3) * (goal - 0.24) / (columns - 1) - (lane % 2) * 0.022
          : goal - 0.108 - (featured ? 0 : rank) * spacing
        const pos = bound(Math.min(position, u.x + 0.045) + (lane - 1) * 0.009, 0.12, goal - 0.095)
        const x = xAt(pos) + Math.sin(Math.PI * Math.min(1, swing * 0.8)) * 5
        const strideRate = id === 1 && u.variant === 1 ? 14 : 9.5
        const stride = this.options.motion ? Math.abs(Math.sin(strideRate * t + u.id * 2)) : 0
        const y = packed ? WALK - 12 + lane * 6 : WALK - 5 + lane * 2.7
        const rise = this.options.motion ? Math.max(0, 1 - u.age / 0.2) : 0
        this.ctx.globalAlpha = 1 - rise * 0.6
        this.figure(id, x, y - rise * 4, h, stride * (id === 1 ? 4 : 1.6), { variant: u.variant, stage })
        if (id === 1 && u.variant > 0 && this.options.motion) {
          const glint = Math.sin(t * 7 + u.id * 1.9)
          if (glint > 0.65) {
            const gx = Math.round(x + 3), gy = Math.round(y - h + 1)
            this.rect(gx - 1, gy, 3, 1, SLIME_VARIANTS[u.variant].color)
            this.rect(gx, gy - 1, 1, 3, '#ffffff')
          }
        }
        if (swing && (isRanged(id) || (pos < goal - 0.26 && (id === 0 || id === 1)))) {
          const fx = this.snap(x + (xAt(goal) - x) * (1 - swing))
          const fy = this.snap(y - 13 - 7 * Math.sin(swing * Math.PI))
          const shot = id === 1 ? SLIME_VARIANTS[u.variant].color : SHOTS[id] ?? '#58f4ff'
          this.rect(fx, fy, 6, 2, shot)
          this.rect(fx + 3, fy, 3, 1, '#fff6ed')
        }
        this.ctx.globalAlpha = 1
      }
    }
    // A companion keeps its own place above the gate, even when the floor is crowded.
    const ally = FAMILIARS[g.s.familiar]
    if (ally) {
      const x = Math.round(xAt(0.17))
      const y = WALK - 24 + Math.round(Math.sin(t * 3) * 1.4)
      this.rect(x - 7, y + 1, 14, 1, '#5d337c')
      this.rect(x - 5, y + 1, 10, 1, ally.color)
      this.sprite(this.art.units[ally.sprite], x, y, heights[ally.sprite])
      const sparkle = 2 + Math.round(Math.sin(t * 4))
      this.rect(x + 10, y - 10 - sparkle, 1, sparkle * 2 + 1, ally.color)
      this.rect(x + 8, y - 10, 5, 1, '#fffbd4')
    }
  }

  private garrison(floor: number, t: number) {
    const s = this.getGame().s
    const allies = UNITS.map((_, i) => i).filter(i => i > 0 && s.levels[i] > 0)
    const n = Math.min(7, 2 + allies.length)
    for (let i = 0; i < n; i++) {
      const u = ((t + floor) * 0.18 + i / n) % 1
      const x = 45 + u * 174
      const y = WALK - bound(Math.floor((x - 178) / 5) * 3, 0, 24)
      const kind = allies[(i + floor + Math.floor((t + floor) * 0.18 + i / n)) % allies.length]
      const id = UNITS[kind].sprite, stage = s.evolved[kind]
      this.ctx.globalAlpha = bound(Math.min(u, 1 - u) * 11, 0, 1)
      this.figure(id, x, y, grown(id, stage) * 0.83, Math.abs(Math.sin(8 * t + i)) * 1.8, { stage })
    }
    const shine = (t * 0.53 + floor * 0.47) % 1
    this.ctx.globalAlpha = Math.sin(shine * Math.PI)
    this.sprite(this.art.items[6], 132, 32 - shine * 21, 8)
    this.ctx.globalAlpha = 1
  }

  // Points at the slime until the very first summon.
  private bubble(text: string, x: number, y: number) {
    // Every character is as wide as it is high.
    const w = text.length * 9 + 11
    this.stamp(this.print(text, w, 18, () => {
      const c = this.ctx
      this.rect(0, 1, w, 13, ink)
      this.rect(1, 0, w - 2, 15, ink)
      this.rect(1, 1, w - 2, 13, '#ffd775')
      this.rect(2, 2, w - 4, 11, '#fff6dd')
      for (let k = 0; k < 4; k++) {
        this.rect(10 + k, 13 + k, 8 - k * 2, 2, ink)
        this.rect(11 + k, 12 + k, Math.max(0, 6 - k * 2), 2, '#fff6dd')
      }
      c.font = '9px DotGothic16, sans-serif'
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillStyle = '#3a1b52'
      c.fillText(text, this.snap(5.5), this.snap(7.9))
    }), Math.round(x - 14), y)
  }

  private sign(x: number, y: number, w: number, h: number, active: boolean) {
    this.rect(x - 1, y + 1, w + 2, h - 2, ink)
    this.rect(x + 1, y - 1, w - 2, h + 2, ink)
    this.rect(x, y, w, h, active ? '#ffcf66' : '#8a7e9d')
    this.rect(x + 1, y + 1, w - 2, h - 2, active ? '#742877' : '#241c38')
    this.rect(x + 2, y + 1, w - 4, 1, active ? '#bb4ba9' : '#49425e')
  }

  private plaque(floor: number, active: boolean, t: number) {
    const key = floor + (active ? '*' : '+')
    // A filled board has no room beside the tower, so the number hangs inside, above the torch.
    if (this.left > 0) {
      const size = active ? 12.4 : 10.4
      const w = Math.round((String(floor).length + 1) * size * 0.43) + 8, h = active ? 14 : 12
      this.stamp(this.print(key, w + 2, h + 2, () => {
        this.sign(1, 1, w, h, active)
        this.letter(floor + 'F', 1 + w / 2, active ? 8.6 : 7.5, size, active ? '#ffe178' : '#e2daf3', 1.1)
      }), Math.ceil(this.left), 0)
      return
    }
    const w = floor < 100 ? 27 : floor < 1000 ? 30 : 33
    const y = 21
    this.stamp(this.print(key, w + 2, 18, () => {
      const border = active ? '#ffcf66' : '#9285a4'
      const fill = active ? '#742877' : '#241c38'
      this.rect(0, 2, w + 2, 14, '#0e0c20')
      this.rect(2, 0, w - 2, 18, '#0e0c20')
      this.rect(1, 3, w, 12, border)
      this.rect(3, 1, w - 4, 16, border)
      this.rect(2, 3, w - 2, 12, fill)
      this.rect(3, 2, w - 4, 14, fill)
      this.rect(4, 2, w - 6, 1, active ? '#bb4ba9' : '#49425e')
      this.letter(`${floor}F`, 1 + w / 2, 9.7, floor < 100 ? 12.4 : 10.4, active ? '#ffe178' : '#eee8fd', 1.1)
    }), 33 - w, y - 1)
    if (active) {
      const dx = 36 + Math.round(Math.sin(t * 5))
      for (let k = 0; k < 5; k++) {
        this.rect(dx + k, y + 3 + k, 1, 11 - k * 2, ink)
        this.rect(dx + k, y + 4 + k, 1, 9 - k * 2, '#ffdc72')
      }
    }
  }

  private effectsLayer(dt: number) {
    const c = this.ctx
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i]
      e.life -= dt
      if (e.saved && e.duration - e.life >= BEAT) this.total(e)
      if (e.life <= 0) {
        this.effects.splice(i, 1)
        continue
      }
      const u = e.life / e.duration
      const age = this.options.motion ? e.duration - e.life : 0
      const x = e.x + e.vx * age
      const y = this.storyY(e.floor) + e.y + e.vy * age
      // Sparks and coins land on the floor instead of falling past it.
      const floor = this.storyY(e.floor) + WALK
      c.globalAlpha = Math.min(1, u * 3.5)
      if (e.text) {
        this.text(e.text, x, y, e.size, e.color, 1.65)
      } else if (e.kind === 'coin') {
        this.sprite(this.art.items[6], x, Math.min(floor, y + age * age * 125), e.size)
      } else if (e.kind === 'chest') {
        const lift = Math.sin(Math.min(1, age * 2.4) * Math.PI * 0.5) * 20
        const scale = e.size * (1 + Math.sin(Math.min(1, age * 3) * Math.PI) * 0.32)
        const gy = this.storyY(e.floor) + e.y - lift
        const glow = c.createRadialGradient(x, gy - scale / 2, 1, x, gy - scale / 2, scale * 1.1)
        glow.addColorStop(0, '#fff7c4dd')
        glow.addColorStop(0.55, '#ffc84a66')
        glow.addColorStop(1, '#ffc84a00')
        c.fillStyle = glow
        c.fillRect(x - scale * 1.2, gy - scale * 1.6, scale * 2.4, scale * 2.4)
        this.sprite(this.art.items[2], x, gy, scale)
      } else if (e.kind === 'star') {
        for (let k = 0; k < 5; k++) {
          const px = Math.round(x - e.vx * k * 0.012)
          const py = Math.round(y - e.vy * k * 0.012 - 5 * Math.sin(Math.PI * u))
          this.rect(px - 2, py - 1, 5, 2, e.color)
          if (!k) {
            this.rect(px - 4, py - 1, 9, 1, '#fff6e7')
            this.rect(px, py - 5, 1, 9, '#fff6e7')
          }
        }
      } else if (e.kind === 'cut') {
        this.stamp(this.print('cut' + e.color, 32, 34, () => {
          for (let k = -e.size; k <= e.size; k++) {
            this.rect(15 + k, 23 + Math.round(-k - k * k * 0.04), 2, Math.abs(k) < 5 ? 3 : 1, e.color)
          }
        }), Math.round(x) - 15, Math.round(y) - 23)
      } else {
        this.rect(Math.round(x), Math.min(floor - e.size, Math.round(y + age * age * 48)), e.size, e.size, e.color)
      }
    }
    c.globalAlpha = 1
  }

  private roof(t: number) {
    const c = this.ctx
    const flag = (t: number) => c.drawImage(this.flags[Math.floor(t / GUST * this.flags.length) % this.flags.length], 0, 0)
    flag(t)
    c.save()
    c.translate(WIDTH, 0)
    c.scale(-1, 1)
    flag(t + 0.42)
    c.restore()
    c.drawImage(this.top, 0, 0)
    const s = this.getGame().s
    this.text(`${s.floor}F`, 132, 19, s.floor >= 1000 ? 18 : 21, s.floor < s.reached ? '#9ef0ff' : '#ffdf88', 1.2)
  }

  // Top edge of a storey on the canvas.
  private storyY(floor: number) {
    return this.cover ? this.snap(this.anchor + (this.focus - floor) * STORY)
      : ROOF + Math.round((this.focus + this.count - 1 - floor) * STORY)
  }

  private storey(floor: number, t: number) {
    const c = this.ctx
    const s = this.getGame().s
    const lit = floor === s.floor && !s.summit
    // A beaten boss does not come back, so its floor stays taken even while the army is below it.
    const cleared = floor < s.floor || s.summit || !lit && floor < s.reached && floor % 10 === 0
    c.save()
    c.translate(0, this.storyY(floor))
    c.drawImage(this.roomArt(floor, lit, cleared), 0, 0)
    flame(c, 46, 22, t + floor * 0.34)
    if (!cleared) flame(c, 218, 22, t + floor * 0.34)
    // The defenders stand in front of the crowd that attacks them.
    if (lit) this.fighters(t)
    if (cleared) this.garrison(floor, t)
    else this.defenders(floor, lit, t)
    if (!lit) this.rect(35, 0, 194, 47, floor < s.floor ? '#120e302f' : '#10092224')
    if (lit && this.pulse) this.rect(36, 0, 192, 47, `rgba(255,206,128,${this.pulse * 0.28})`)
    if (floor === this.getGame().record) {
      this.stamp(this.print('record', 42, 14, () => {
        this.sign(1, 1, 40, 12, true)
        this.letter('最高記録', 21, 7.4, 8, '#ffe178', 1.1)
      }), 79, 1)
    }
    this.plaque(floor, lit, t)
    c.restore()
  }

  private ease(from: number, to: number, rate: number, dt: number) {
    return this.cut || !this.options.motion || Math.abs(from - to) < 0.002 ? to : to + (from - to) * Math.exp(-dt * rate)
  }

  // The camera follows the army up and down. It never falls far behind, however many floors a move takes.
  private follow(floor: number, dt: number) {
    this.focus = this.ease(bound(this.focus, floor - 1.5, floor + 1.5), floor, 8, dt)
  }

  private framed(dt: number, t: number) {
    const c = this.ctx
    this.follow(this.bottom(), dt)
    c.save()
    c.beginPath()
    c.rect(0, ROOF - 1, WIDTH, STORY * this.count + 1)
    c.clip()
    const lowest = Math.floor(this.focus)
    for (let floor = Math.ceil(this.focus) + this.count - 1; floor >= lowest; floor--) this.storey(floor, t)
    c.restore()
    this.roof(t)
  }

  private camera(cover: Cover, dt: number) {
    this.follow(this.getGame().s.floor, dt)
    const top = cover.top / this.zoom, bottom = this.height - cover.bottom / this.zoom
    // The fight sits a little below the middle of the clear area. The ground and the battlement stop the camera.
    const rest = top + Math.max(0, bottom - top - STORY) * 0.56
    const lowest = bottom - LAWN - this.focus * STORY
    const highest = top + ROOF + 32 + (SUMMIT - this.focus) * STORY
    this.anchor = this.ease(this.anchor, Math.min(highest, Math.max(lowest, rest)), 13, dt)
    // Uncovered rows are needed at once, covered ones until the panel has settled.
    const painted = this.height - cover.hidden / this.zoom
    this.painted = this.cut || painted > this.painted ? painted : Math.max(painted, this.painted - dt * 260)
    if (cover.title) this.lintel = cover.title / this.zoom
    this.dusk = this.ease(this.dusk, cover.title ? 1 : 0, 12, dt)
  }

  // The lights are out on every storey that the title touches, so no half-hidden defenders stick out below it.
  private darken() {
    const c = this.ctx
    const floor = Math.ceil(this.focus + (this.anchor - this.lintel) / STORY)
    const ceiling = this.storyY(floor), start = ceiling - 12, end = ceiling + STORY
    const shade = c.createLinearGradient(0, start, 0, end)
    const tint = (y: number, alpha: number) => shade.addColorStop((y - start) / (end - start), `rgba(11,8,27,${alpha})`)
    const dim = bound((this.lintel - ceiling) / 16, 0, 1)
    tint(start, 1)
    tint(ceiling, dim)
    tint(end - 12, dim)
    tint(end, 0)
    c.globalAlpha = this.dusk
    c.fillStyle = shade
    c.fillRect(this.left, 0, this.width, end)
    c.globalAlpha = 1
  }

  private filled(cover: Cover, dt: number, t: number) {
    this.camera(cover, dt)
    const c = this.ctx
    const above = Math.min(SUMMIT, Math.ceil(this.focus + this.anchor / STORY))
    const below = Math.max(1, Math.floor(this.focus - (this.painted - this.anchor) / STORY) + 1)
    const earth = this.storyY(0)
    if (earth < this.painted) {
      c.drawImage(this.plinth, 0, earth)
      const lawn = earth + PLINTH - 5
      for (let x = Math.floor(this.left / WIDTH) * WIDTH; x < this.left + this.width; x += WIDTH) {
        c.drawImage(this.ground, x, lawn)
      }
      const deep = lawn + this.ground.height
      this.rect(this.left, deep, this.width, Math.max(0, this.painted - deep), SOIL)
    }
    for (let floor = above; floor >= below; floor--) this.storey(floor, t)
    if (above === SUMMIT) {
      c.save()
      c.translate(0, this.storyY(SUMMIT) - ROOF)
      this.roof(t)
      c.restore()
    }
    if (this.dusk > 0.01) this.darken()
  }

  draw(dt: number) {
    try { this.paint(dt) }
    catch (error) {
      // A picture that breaks off must not leave its clip, its tint or its place to the next one.
      this.resize(this.cover)
      throw error
    }
  }

  private paint(dt: number) {
    this.time += dt
    const { ctx: c, unit } = this
    const s = this.getGame().s
    const t = this.options.motion ? this.time : 0
    this.flare = Math.max(0, this.flare - dt)
    this.shake = Math.max(0, this.shake - dt)
    this.pulse = Math.max(0, this.pulse - dt)
    for (const [key, life] of this.flash) {
      if (life <= dt) this.flash.delete(key)
      else this.flash.set(key, life - dt)
    }
    c.setTransform(unit, 0, 0, unit, Math.round(-this.left * unit), 0)
    c.clearRect(this.left, 0, this.width, this.height)
    c.save()
    if (this.shake && this.options.motion) c.translate(this.snap(Math.sin(t * 142) * this.shake * 4), 0)
    if (this.cover) this.filled(this.cover, dt, t)
    else this.framed(dt, t)
    this.cut = false
    this.effectsLayer(dt)
    c.restore()
    // The words for a screen reader need not follow every hit.
    if (this.label && this.time - this.told < 0.5) return
    this.told = this.time
    const label = `第${s.tower}塔 ${s.floor}階` + (s.summit ? 'を突破。登頂達成！' :
      `を攻略中。敵の残りHP ${fmt(s.hp)}。${this.getGame().canSummon ? '押すとスライムを召喚' : 'スライムが上限のためロック中'}`)
    if (label !== this.label) {
      this.canvas.setAttribute('aria-label', label)
      this.label = label
    }
  }
}

const ink = '#110b21'
const lettering = (size: number) => `${size}px Jersey, DotGothic16, sans-serif`
