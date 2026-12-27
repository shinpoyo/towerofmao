import { LEFT, ROOF, SPAN, STORY, WALK, WIDTH, flag, flame, parapet, room } from './castle.ts'
import { Game, enemyX } from './game.ts'
import type { GameEvent } from './game.ts'
import { BOSS_BONUS_TIME, SUMMIT, UNITS, enemyLife, fmt, formation } from './rules.ts'
import type { Options } from './save.ts'
import type { Art } from './sprites.ts'

const SCALE = 3
const tau = Math.PI * 2
const xAt = (position: number) => LEFT + SPAN * position
const bound = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
const round = (n: number) => Math.round(n * SCALE) / SCALE
const heights = [
  27, 15, 16, 21, 20, 23, 23, 24, 22, 21, 22, 24, 31, 31, 30, 30,
  20, 24, 20, 25, 24, 23, 24, 27, 22, 22, 22, 24, 30, 31, 31, 31,
]

interface Effect {
  kind: 'damage' | 'reward' | 'cut' | 'spark' | 'coin'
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
  value?: number
  critical?: boolean
}
const blood = ['#f8b885', '#ff694d', '#feedb4']
const purple = ['#fff1fb', '#e38bff', '#ae5bfc']

export class Scene {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private getGame: () => Game
  private options: Options
  private art: Art
  private tiles = new Map<string, HTMLCanvasElement>()
  private top = parapet()
  private count = 4
  private time = 0
  private effects: Effect[] = []
  private flash = new Map<string, number>()
  private shake = 0
  private lastBottom = 1
  private scroll = 0
  private flare = 0
  private lastHit = -1
  private pulse = 0
  private label = ''

  constructor(canvas: HTMLCanvasElement, game: () => Game, art: Art, options: Options) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: true })!
    this.getGame = game
    this.options = options
    this.art = art
    this.lastBottom = this.bottom()
    this.resize()
  }

  resize() {
    const small = matchMedia('(max-width: 820px) and (max-height: 710px)').matches
    const short = matchMedia('(min-width: 821px) and (max-height: 690px)').matches
    this.count = small || short ? 3 : 4
    this.canvas.width = WIDTH * SCALE
    this.canvas.height = (ROOF + this.count * STORY) * SCALE
    this.ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    this.ctx.imageSmoothingEnabled = false
    this.scroll = 0
    this.lastBottom = this.bottom()
  }

  clear() {
    this.effects = []
    this.scroll = this.flare = this.shake = 0
    this.lastBottom = this.bottom()
    this.flash.clear()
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
      const x = xAt(enemyX(floor, target))
      if (this.time - this.lastHit > 0.105) {
        this.flash.set(`${floor}-${target}`, 0.06)
        if (this.options.motion) {
          this.scatter(floor, x - 5, WALK - 11, critical ? blood : purple, critical ? 9 : 4)
          this.emit('cut', floor, x - 4, WALK - 12, 0, 0, 0.15, critical ? '#fff193' : '#ffeefc', critical ? 14 : 9)
        }
        this.lastHit = this.time
        if (critical) this.shake = 0.11
      }
      if (this.options.damage) {
        // A single moving total per enemy keeps rapid late-game hits legible.
        let hit = this.effects.find(e => e.kind === 'damage' && e.floor === floor && e.x === x)
        if (!hit) {
          const boss = floor % 10 === 0
          this.emit('damage', floor, x, boss ? 15 : 11, 0, -12, 0.64, '', 10)
          hit = this.effects[this.effects.length - 1]
        }
        if (hit.duration - hit.life >= 0.24) {
          hit.value = 0
          hit.critical = false
          hit.life = hit.duration
        }
        hit.value = (hit.value ?? 0) + event.value
        hit.critical ||= critical
        hit.text = fmt(hit.value) + (hit.critical ? '!' : '')
        hit.color = hit.critical ? '#ffdc5c' : '#fffceb'
        hit.size = hit.critical ? 12 : 10
      }
    }
    if (event.type === 'spawn') {
      this.flare = event.kind === 0 ? 0.28 : 0.14
      this.scatter(s.floor, xAt(event.x), WALK - 8, purple, 6)
    }
    if (event.type === 'retire') {
      const u = event.fighter
      this.scatter(s.floor, xAt(u.x), WALK - 6, purple, 4)
    }
    if (event.type === 'defeat') {
      const { floor, target, value } = event
      const x = xAt(enemyX(floor, target))
      this.scatter(floor, x, WALK - 9, blood, 11)
      this.emit('reward', floor, x, WALK - 12, 0, -17, 0.95, '#ffe579', 9, '+' + fmt(value))
      if (this.options.motion) {
        for (let i = 0; i < 5; i++) {
          this.emit('coin', floor, x, WALK - 10, (i - 2) * 13, -36 - Math.random() * 40, 0.68, '', 6)
        }
      }
    }
    if (event.type === 'floor') {
      if (event.gems) this.shake = 0.25
      this.pulse = 0.45
    }
    if (event.type === 'rebirth') this.clear()
  }

  private rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(x, y, w, h)
  }

  private text(text: string, x: number, y: number, fontSize: number, color: string, stroke = 1.35) {
    const c = this.ctx
    c.font = `${fontSize}px Jersey, DotGothic16, sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.lineWidth = stroke
    c.strokeStyle = '#100b1e'
    c.strokeText(text, round(x), round(y + 0.4))
    c.fillStyle = color
    c.fillText(text, round(x), round(y))
  }

  private sprite(sprite: HTMLCanvasElement, x: number, bottom: number, height: number, flip = false) {
    const c = this.ctx
    const w = round(height * sprite.width / sprite.height)
    if (flip) {
      c.save()
      c.translate(round(x), 0)
      c.scale(-1, 1)
      c.drawImage(sprite, round(-w / 2), round(bottom - height), w, round(height))
      c.restore()
    } else {
      c.drawImage(sprite, round(x - w / 2), round(bottom - height), w, round(height))
    }
  }

  private figure(id: number, x: number, y: number, height: number, bob: number, flash = 0, flip = false) {
    const c = this.ctx
    const floating = id === 2 || id === 15 || id === 16 || id === 31
    this.rect(Math.round(x - height * 0.44), Math.round(y - 1), Math.round(height * 0.88), 2, '#08071382')
    const lift = floating ? 5 + bob * 1.6 : bob
    const by = y - lift
    const cy = id === 1 ? height - Math.max(0, 2 - lift) * 0.5 : height
    this.sprite(this.art.units[id], x, by, cy, flip)
    if (flash > 0) {
      c.save()
      c.globalAlpha *= Math.min(0.84, flash * 14)
      this.sprite(this.art.bright[id], x, by, cy, flip)
      c.restore()
    }
  }

  private roomArt(floor: number, active: boolean, cleared: boolean) {
    const key = floor + (active ? '*' : cleared ? '+' : '')
    const cached = this.tiles.get(key)
    if (cached) return cached
    if (this.tiles.size > 12) this.tiles.delete(this.tiles.keys().next().value!)
    const bitmap = room(floor, active, cleared)
    this.tiles.set(key, bitmap)
    return bitmap
  }

  private gate(x: number, t: number) {
    const c = this.ctx
    const radius = 17 + Math.round(this.flare * 9)
    const y = WALK - 1
    c.save()
    c.translate(x, y)
    const glow = c.createRadialGradient(0, -7, 0, 0, -7, 23)
    glow.addColorStop(0, this.flare ? '#f89cffec' : '#c456ffd4')
    glow.addColorStop(0.5, '#8922fb85')
    glow.addColorStop(1, '#7e13f900')
    c.fillStyle = glow
    c.fillRect(-24, -31, 48, 42)
    for (let i = 0; i < 28; i++) {
      const a = tau * i / 28 + t
      const dx = Math.round(Math.cos(a) * radius)
      const dy = Math.round(Math.sin(a) * 4)
      this.rect(dx, dy, 3, 1, i % 3 ? '#da7dff' : '#fff3ff')
      this.rect(Math.round(dx * 0.65), Math.round(dy * 0.58), 2, 1, '#ffe2ff')
    }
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

  private bar(x: number, y: number, w: number, pct: number, boss = false) {
    const px = Math.round(x - w / 2)
    const py = Math.round(y)
    this.rect(px - 1, py - 1, w + 2, 4, '#0b0917')
    this.rect(px, py, w, 2, '#3f192a')
    const width = Math.ceil(pct * w)
    this.rect(px, py, width, 2, boss ? '#d82b5c' : '#cf2841')
    this.rect(px, py, width, 1, boss ? '#fcad57' : '#ff6a61')
  }

  private defenders(floor: number, active: boolean, t: number) {
    const s = this.getGame().s
    const ids = formation(floor)
    const boss = ids.length === 1
    const first = active ? s.target : 0
    for (let i = first; i < ids.length; i++) {
      const id = ids[i]
      const h = heights[id]
      const flash = this.flash.get(`${floor}-${i}`) ?? 0
      const phase = t * 3.4 + i * 2.4 + floor * 0.82
      const stride = active ? 0 : Math.sin(phase * 0.26) * 4
      const x = xAt(enemyX(floor, i)) + stride + flash * 21
      const bob = this.options.motion ? Math.max(0, Math.sin(phase)) * 1.2 : 0
      this.figure(id, x, WALK, h, bob, flash)
      const pct = active && i === first ? s.hp / enemyLife(floor, i) : 1
      this.bar(x, boss ? 4 : WALK - h - 6, boss ? 45 : 22, pct, boss)
    }
    if (floor % 5 === 0) this.sprite(this.art.items[2], boss ? 201 : 212, WALK, 12)
    if (active && boss) {
      const left = Math.max(0, Math.ceil(BOSS_BONUS_TIME - s.bossSeconds))
      this.text(left ? `${left}s` : 'BOSS', 132, 10, 10, '#ffdc85')
    }
  }

  private fighters(t: number) {
    const g = this.getGame()
    this.gate(xAt(0.15), t)
    if (!g.s.started) {
      const idle = this.options.motion ? Math.max(0, Math.sin(t * 3.1)) : 0
      this.figure(1, xAt(0.184), WALK, 18, this.options.motion ? Math.abs(Math.sin(t * 3.6)) * 3 : 0)
      this.figure(2, xAt(0.342), WALK, 17, idle)
      return
    }
    const goal = enemyX(g.s.floor, g.s.target)
    const packed = g.army.length > 9
    const columns = Math.max(4, Math.floor((goal - 0.22) * SPAN / 13))
    const start = Math.max(0, g.army.length - 3 * columns)
    const crowd = packed ? 0.61 : Math.max(0.72, 1.04 - g.army.length * 0.033)
    const spacing = Math.min(0.1, (goal - 0.235) / Math.max(1, g.army.length - 1))
    // A shallow three-lane formation keeps a summoned army readable at high levels.
    for (let lane = 0; lane < 3; lane++) {
      for (let rank = start; rank < g.army.length; rank++) {
        const u = g.army[rank]
        const slot = rank - start
        if ((packed ? slot % 3 : u.id % 3) !== lane) continue
        const id = UNITS[u.kind].sprite
        const swing = this.options.motion ? u.swing / 0.19 : 0
        const h = heights[id] * crowd
        const position = packed
          ? goal - 0.095 - Math.floor(slot / 3) * (goal - 0.24) / (columns - 1) - (lane % 2) * 0.022
          : goal - 0.108 - rank * spacing
        const pos = bound(Math.min(position, u.x + 0.045) + (lane - 1) * 0.009, 0.12, goal - 0.095)
        const x = xAt(pos) + Math.sin(Math.PI * Math.min(1, swing * 0.8)) * 5
        const stride = this.options.motion ? Math.abs(Math.sin(9.5 * t + u.id * 2)) : 0
        const y = packed ? WALK - 12 + lane * 6 : WALK - 5 + lane * 2.7
        const rise = this.options.motion ? Math.max(0, 1 - u.age / 0.2) : 0
        this.ctx.save()
        this.ctx.globalAlpha = 1 - rise * 0.6
        this.figure(id, x, y - rise * 4, h, stride * (id === 1 ? 4 : 1.6))
        if (swing && (id === 5 || id === 6 || id === 20 || id === 23 || (pos < goal - 0.26 && (id === 0 || id === 1)))) {
          const fx = round(x + (xAt(goal) - x) * (1 - swing))
          const fy = round(y - 13 - 7 * Math.sin(swing * Math.PI))
          this.rect(fx, fy, 6, 2, id === 5 ? '#ff8048' : id === 0 ? '#cd6dff' : id === 1 ? '#64e5ff' : '#58f4ff')
          this.rect(fx + 3, fy, 3, 1, '#fff6ed')
        }
        this.ctx.restore()
      }
    }
  }

  private garrison(floor: number, t: number) {
    const s = this.getGame().s
    const allies = UNITS.filter((_, i) => i > 0 && s.levels[i] > 0)
    const n = Math.min(7, 2 + allies.length)
    for (let i = 0; i < n; i++) {
      const u = ((t + floor) * 0.18 + i / n) % 1
      const x = 45 + u * 174
      const y = WALK - bound(Math.floor((x - 178) / 5) * 3, 0, 24)
      const id = allies[(i + floor + Math.floor((t + floor) * 0.18 + i / n)) % allies.length].sprite
      this.ctx.save()
      this.ctx.globalAlpha = bound(Math.min(u, 1 - u) * 11, 0, 1)
      this.figure(id, x, y, heights[id] * 0.83, Math.abs(Math.sin(8 * t + i)) * 1.8)
      this.ctx.restore()
    }
    const shine = (t * 0.53 + floor * 0.47) % 1
    this.ctx.save()
    this.ctx.globalAlpha = Math.sin(shine * Math.PI)
    this.sprite(this.art.items[6], 132, 32 - shine * 21, 8)
    this.ctx.restore()
  }

  private plaque(floor: number, active: boolean, t: number) {
    const w = floor < 100 ? 27 : floor < 1000 ? 30 : 33
    const x = 34 - w
    const y = 21
    const border = active ? '#ffcf66' : '#9285a4'
    const fill = active ? '#742877' : '#241c38'
    this.rect(x - 1, y + 1, w + 2, 14, '#0e0c20')
    this.rect(x + 1, y - 1, w - 2, 18, '#0e0c20')
    this.rect(x, y + 2, w, 12, border)
    this.rect(x + 2, y, w - 4, 16, border)
    this.rect(x + 1, y + 2, w - 2, 12, fill)
    this.rect(x + 2, y + 1, w - 4, 14, fill)
    this.rect(x + 3, y + 1, w - 6, 1, active ? '#bb4ba9' : '#49425e')
    this.text(`${floor}F`, x + w / 2, y + 8.7, floor < 100 ? 12.4 : 10.4, active ? '#ffe178' : '#eee8fd', 1.1)
    if (active) {
      const dx = 36 + Math.round(Math.sin(t * 5))
      for (let k = 0; k < 5; k++) {
        this.rect(dx + k, y + 3 + k, 1, 11 - k * 2, ink)
        this.rect(dx + k, y + 4 + k, 1, 9 - k * 2, '#ffdc72')
      }
    }
  }

  private effectsLayer(dt: number, topFloor: number) {
    const c = this.ctx
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i]
      e.life -= dt
      if (e.life <= 0) {
        this.effects.splice(i, 1)
        continue
      }
      const u = e.life / e.duration
      const age = this.options.motion ? e.duration - e.life : 0
      const x = e.x + e.vx * age
      const y = ROOF + (topFloor - e.floor) * STORY - this.scroll * STORY + e.y + e.vy * age
      c.save()
      c.globalAlpha = Math.min(1, u * 3.5)
      if (e.text) {
        this.text(e.text, x, y, e.size, e.color, 1.65)
      } else if (e.kind === 'coin') {
        this.sprite(this.art.items[6], x, y + age * age * 125, e.size)
      } else if (e.kind === 'cut') {
        for (let k = -e.size; k <= e.size; k++) {
          this.rect(Math.round(x + k), Math.round(y - k - k * k * 0.04), 2, Math.abs(k) < 5 ? 3 : 1, e.color)
        }
      } else {
        this.rect(Math.round(x), Math.round(y + age * age * 48), e.size, e.size, e.color)
      }
      c.restore()
    }
  }

  private roof(t: number) {
    const c = this.ctx
    flag(c, t)
    c.save()
    c.translate(WIDTH, 0)
    c.scale(-1, 1)
    flag(c, t + 0.42)
    c.restore()
    c.drawImage(this.top, 0, 0)
    // The raised floor marker is part of the battlement.
    const top = '#ffd37b'
    for (let side = 0; side < 2; side++) {
      c.save()
      if (side) { c.translate(WIDTH, 0); c.scale(-1, 1) }
      for (let k = 0; k < 3; k++) {
        const length = 26 - k * 5
        const base = 104
        for (let i = 0; i < length; i++) {
          const y = Math.round(13 + 5 * k - i * 0.32)
          this.rect(base - i, y, 1, 6, '#210f36')
          this.rect(base - i, y, 1, 1, top)
          this.rect(base - i, y + 1, 1, 2, k === 0 ? '#bc623b' : '#8a3d67')
        }
      }
      c.restore()
    }
    for (let i = 0; i < 4; i++) {
      const color = [ink, '#995339', top, '#201528'][i]
      this.rect(99 + i, 6 + i, 66 - i * 2, 24 - i * 2, color)
      this.rect(103 + i, 2 + i, 58 - i * 2, 32 - i * 2, color)
    }
    this.rect(106, 5, 52, 1, '#7d4363')
    this.rect(106, 29, 52, 1, '#623452')
    for (const x of [108, 156]) {
      this.rect(x - 1, 15, 2, 6, '#c46b43')
      this.rect(x - 2, 17, 4, 2, top)
    }
    const floor = this.getGame().s.floor
    this.text(`${floor}F`, 132, 19, floor >= 1000 ? 18 : 21, '#ffdf88', 1.2)
  }

  draw(dt: number) {
    this.time += dt
    const { ctx: c, count } = this
    const s = this.getGame().s
    const active = s.floor
    const t = this.options.motion ? this.time : 0
    const bottom = this.bottom()
    const highest = bottom + count - 1
    if (bottom !== this.lastBottom) {
      this.scroll = this.options.motion && bottom > this.lastBottom ? 1 : 0
      this.lastBottom = bottom
    }
    this.scroll = Math.max(0, this.scroll - dt * 2.6)
    this.flare = Math.max(0, this.flare - dt)
    this.shake = Math.max(0, this.shake - dt)
    this.pulse = Math.max(0, this.pulse - dt)
    for (const [key, life] of this.flash) {
      if (life <= dt) this.flash.delete(key)
      else this.flash.set(key, life - dt)
    }
    c.clearRect(0, 0, WIDTH, ROOF + count * STORY)
    c.save()
    if (this.shake && this.options.motion) c.translate(round(Math.sin(t * 142) * this.shake * 4), 0)
    c.save()
    c.beginPath()
    c.rect(0, ROOF - 1, WIDTH, STORY * count + 1)
    c.clip()
    for (let i = 0; i < count + (this.scroll ? 1 : 0); i++) {
      const floor = highest - i
      const lit = floor === active && !s.summit
      c.save()
      c.translate(0, ROOF + Math.round((i - this.scroll) * STORY))
      const cleared = floor < active || s.summit
      c.drawImage(this.roomArt(floor, lit, cleared), 0, 0)
      flame(c, 46, 22, t + floor * 0.34)
      if (!cleared) flame(c, 218, 22, t + floor * 0.34)
      if (cleared) this.garrison(floor, t)
      else this.defenders(floor, lit, t)
      if (lit) this.fighters(t)
      else this.rect(35, 0, 194, 47, floor < active ? '#120e302f' : '#10092224')
      if (lit && this.pulse) this.rect(36, 0, 192, 47, `rgba(255,206,128,${this.pulse * 0.28})`)
      this.plaque(floor, lit, t)
      c.restore()
    }
    c.restore()
    this.roof(t)
    this.effectsLayer(dt, highest)
    c.restore()
    const label = s.summit ? `${SUMMIT}階を突破。登頂達成！` :
      `${active}階を攻略中。敵の残りHP ${fmt(s.hp)}。${this.getGame().canSummon ? '押すとスライムを召喚' : '召喚上限のためロック中'}`
    if (label !== this.label) {
      this.canvas.setAttribute('aria-label', label)
      this.label = label
    }
  }
}

const ink = '#110b21'
