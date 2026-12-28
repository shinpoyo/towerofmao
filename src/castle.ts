import { surface } from './sprites.ts'
import { world } from './rules.ts'

export const WIDTH = 264
export const ROOF = 33
export const STORY = 56
export const WALK = 45
export const LEFT = 32
export const SPAN = WIDTH - 2 * LEFT
const ink = '#100e24'
const black = '#090817'
const stone = ['#2b2845', '#383654', '#484761', '#54516d', '#6c6988', '#8986a5', '#a7a2bf']
const gold = ['#603345', '#a16035', '#dc9243', '#ffd775', '#fff3b1']
const silk = [
  ['#401635', '#7e1d3e', '#b52a48', '#e14655', '#ff7966'],
  ['#321451', '#571d7a', '#812ca1', '#b049c3', '#db79eb'],
  ['#192a54', '#1c407a', '#2d61a5', '#398fd1', '#7dcde6'],
]
const sky = [
  ['#392372', '#613696', '#884abb', '#b95aab', '#ee88ad', '#ffb58d'],
  ['#241e68', '#353794', '#5356bf', '#6c77d9', '#86a3e0', '#f494c3'],
  ['#541536', '#822142', '#b33451', '#d64855', '#fd7956', '#ffc675'],
  ['#122b4b', '#22406b', '#265595', '#268cbc', '#50d4d5', '#f7d59c'],
  ['#1c245b', '#24468a', '#1e739b', '#2ca5b6', '#62d7c7', '#b7e3ee'],
  ['#962554', '#bb3960', '#e1545c', '#fc8752', '#ffae68', '#ffe595'],
]

function seeded(seed: number) {
  let n = seed + 1
  return (limit: number) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return Math.floor(n / 4294967296 * limit)
  }
}

// Buildings are rasterized at a fixed logical pixel scale and cached by floor theme.
class Brush {
  c: CanvasRenderingContext2D
  rand: (limit: number) => number

  constructor(width: number, height: number, seed: number) {
    this.c = surface(width, height).getContext('2d')!
    this.rand = seeded(seed)
  }

  box(x: number, y: number, w: number, h: number, color: string) {
    this.c.fillStyle = color
    this.c.fillRect(x, y, w, h)
  }

  pixel(x: number, y: number, color: string) {
    this.box(x, y, 1, 1, color)
  }

  flip(draw: () => void) {
    this.c.save()
    this.c.translate(WIDTH, 0)
    this.c.scale(-1, 1)
    draw()
    this.c.restore()
  }

  glow(x: number, y: number, r: number, color: string) {
    const gradient = this.c.createRadialGradient(x, y, 0, x, y, r)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, color.slice(0, 7) + '00')
    this.c.fillStyle = gradient
    this.c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }

  brick(x: number, y: number, w: number, h: number, light: number) {
    this.box(x, y, w, h, ink)
    this.box(x + 1, y, w - 1, h - 1, stone[light])
    this.box(x + 1, y, w - 1, 1, stone[light + 1])
    this.box(x + 1, y + 1, 1, h - 2, stone[light + 1])
    if (h >= 5) {
      this.box(x + w - 2, y + h - 2, 2, 1, stone[light - 1])
      this.box(x + 2 + this.rand(w - 4), y + 1 + this.rand(h - 3), 2, 1, stone[light - 1])
      this.pixel(x + 2 + this.rand(w - 3), y + 1, stone[light + 1])
    }
  }

  wall() {
    const colors = ['#18152d', '#1d1935', '#211b38', '#221e3a', '#27203c', '#211a32']
    this.box(27, 0, 210, 49, ink)
    for (let y = -3; y < 45; y += 6) {
      for (let x = 25 + (y % 12 === 3 ? -5 : 0); x < 235; x += 12) {
        this.box(x, y, 11, 5, colors[this.rand(colors.length)])
        this.box(x + 1, y, 9, 1, '#ffffff08')
        this.box(x + this.rand(8), y + 2, this.rand(3), 1, '#0000001f')
      }
    }
    this.box(31, 0, 202, 4, '#07081782')
    this.box(32, 4, 200, 2, '#07081742')
    this.box(32, 35, 200, 6, '#08071552')
    this.box(32, 39, 200, 2, ink)
    // Flagstone tread, lit along the exposed upper edge.
    this.box(32, 41, 200, 7, '#393047')
    for (let i = 0; i < 2; i++) {
      for (let x = 29 - i * 4; x < 232; x += 13) {
        this.box(x, 41 + i * 3, 12, 2, ['#55445a', '#493e56', '#53445e', '#65516b'][this.rand(4)])
        this.box(x + 2, 41 + i * 3, 4 + this.rand(5), 1, '#85607859')
      }
    }
  }

  window(x: number, theme: number, wide: boolean) {
    const r = wide ? 12 : 9
    const y = wide ? 3 : 6
    const sill = 35
    const arch = (size: number, top: number, color: string) => {
      for (let k = -size; k < size; k++) {
        const pos = Math.max(0, Math.abs(k + 0.5) - 0.5)
        const step = Math.round(pos * 0.63 + Math.pow(pos / size, 4) * 5)
        this.box(x + k, top + step, 1, sill - top - step + 1, color)
      }
    }
    arch(r + 4, y - 3, '#100d22')
    arch(r + 3, y - 2, '#3a314f')
    arch(r + 1, y, '#16142b')
    arch(r, y + 1, '#07081d')
    const colors = sky[theme]
    for (let k = -r + 1; k < r - 1; k++) {
      const pos = Math.max(0, Math.abs(k + 0.5) - 0.5)
      const step = Math.round(pos * 0.63 + Math.pow(pos / (r - 1), 4) * 5)
      for (let py = y + 2 + step; py <= sill; py++) {
        const grade = Math.floor((py - y - 2) / (sill - y - 1) * colors.length)
        this.pixel(x + k, py, colors[grade])
      }
    }
    for (let i = 0; i < 10; i++) {
      const ax = x - r + 2 + this.rand(2 * r - 5)
      this.pixel(ax, y + 11 + this.rand(12), '#fff4dc9c')
    }
    for (let i = 0; i < 5; i++) {
      this.box(x - r + 1 + this.rand(r), 24 + this.rand(8), 2 + this.rand(r - 2), 1, '#ffe5df42')
    }
    for (let i = -r + 1; i < r - 1; i += 2) {
      const h = 1 + this.rand(4)
      this.box(x + i, sill - h, 2, h + 1, '#422453')
    }
    // Slender Gothic stone tracery.
    this.box(x - 1, y + 3, 2, sill - y - 2, '#221832')
    for (const k of [-1, 1]) {
      for (let i = 0; i < r - 1; i++) {
        const px = x + (k < 0 ? -1 - i : i)
        this.box(px, y + 10 + Math.floor(i * 0.9), 1, 2, '#221832')
      }
      this.box(x + k * (r + 2) - (k > 0 ? 1 : 0), y + 12, 1, sill - y - 12, '#524160')
    }
    this.box(x - 2, y + 9, 4, 2, '#281c3d')
    this.box(x - 1, y + 8, 2, 4, '#fdbd88')
    this.box(x - r - 4, sill + 1, 2 * r + 8, 3, ink)
    this.box(x - r - 3, sill + 1, 2 * r + 6, 1, '#675377')
    this.box(x - r - 3, sill + 2, 2 * r + 6, 1, '#382a4e')
    this.glow(x, 25, r * 2, '#d076ff21')
  }

  standard(x: number, y: number, color: number) {
    const p = silk[color]
    this.box(x - 8, y + 1, 17, 2, '#080718')
    for (let i = -7; i <= 7; i++) {
      const h = 26 - Math.floor(Math.abs(i) * 0.9)
      this.box(x + i, y, 1, h + 1, ink)
      this.box(x + i, y, 1, h, p[[2, 2, 1, 1, 2, 3, 2, 0][Math.abs(i)]])
      this.pixel(x + i, y + h - 2, gold[2])
    }
    this.box(x - 6, y, 1, 20, gold[1])
    this.box(x + 6, y, 1, 20, gold[1])
    for (let i = -3; i <= 3; i++) {
      this.pixel(x + i, y + 7 + Math.abs(i), '#f8be73')
      this.pixel(x + i, y + 13 - Math.abs(i), '#e58a58')
    }
    this.box(x, y + 5, 1, 12, '#ffcd74')
    this.box(x - 1, y + 9, 3, 3, '#ffdc8e')
    this.box(x - 9, y + 1, 19, 1, gold[1])
    this.box(x - 9, y, 19, 1, gold[3])
    this.box(x - 7, y + 2, 15, 2, '#10081748')
  }

  sconce(x: number) {
    this.glow(x, 20, 22, '#fe582390')
    this.glow(x, 22, 13, '#ff993866')
    this.box(x - 2, 24, 5, 8, ink)
    this.box(x - 1, 25, 2, 6, '#9e5a3c')
    this.box(x, 26, 1, 4, '#552441')
    this.box(x - 3, 23, 7, 3, ink)
    this.box(x - 4, 22, 9, 2, '#432339')
    this.box(x - 3, 22, 7, 1, gold[2])
    this.box(x - 2, 24, 5, 1, gold[1])
    this.pixel(x, 24, gold[3])
  }

  stairs() {
    // The ascending edge is also the path of patrols on occupied floors.
    this.box(216, 18, 12, 27, '#0d0b1d')
    this.box(218, 14, 10, 4, '#0d0b1d')
    this.box(221, 11, 7, 3, '#0d0b1d')
    for (let i = 7; i >= 0; i--) {
      const x = 184 + i * 5, y = WALK - 3 * (i + 1)
      for (let k = 0; k <= i; k++) {
        this.box(x, y + k * 3, 5, 3, ['#25213b', '#302941', '#211e39'][this.rand(3)])
        this.box(x, y + k * 3 + 2, 5, 1, '#1a1631')
      }
      this.box(x - 1, y - 1, 7, 4, '#100e20')
      this.box(x - 1, y - 1, 7, 1, '#91829f')
      this.box(x, y, 6, 2, '#524865')
      this.pixel(x - 1, y - 1, '#dcb6ae')
    }
    this.box(211, 11, 3, 10, '#382f4b')
    this.box(212, 8, 4, 4, '#51425c')
    this.box(215, 6, 5, 3, '#665372')
    this.box(219, 4, 9, 3, '#655371')
    this.glow(224, 15, 12, '#913ef551')
  }

  crate(x: number, y: number) {
    this.box(x, y, 14, 13, '#150e1b')
    this.box(x + 1, y + 1, 12, 11, '#562f2a')
    for (let k = 0; k < 3; k++) {
      this.box(x + 2 + k * 3, y + 2, 2, 9, '#764334')
    }
    this.box(x + 1, y + 1, 12, 2, '#995339')
    this.box(x + 1, y + 1, 12, 1, '#d3854f')
    this.box(x + 1, y + 3, 1, 8, '#b4653c')
    this.box(x + 2, y + 11, 10, 1, '#995339')
    for (let k = 0; k < 8; k++) {
      this.box(x + 3 + k, y + 3 + k, 2, 1, '#a6603b')
      this.pixel(x + 2 + k, y + 3 + k, '#cf7745')
    }
  }

  barrel(x: number, y: number) {
    this.box(x + 1, y, 10, 15, '#160f1c')
    this.box(x, y + 2, 12, 11, '#160f1c')
    this.box(x + 1, y + 2, 10, 11, '#764132')
    this.box(x + 2, y + 1, 8, 13, '#8f4d2f')
    this.box(x + 3, y + 2, 2, 11, '#b36837')
    this.box(x + 5, y + 2, 1, 11, '#572e26')
    this.box(x + 8, y + 2, 2, 11, '#512425')
    this.box(x + 2, y + 1, 8, 1, '#d9994e')
    for (const dy of [3, 10]) {
      this.box(x + 1, y + dy, 10, 2, '#4c4047')
      this.box(x + 1, y + dy, 7, 1, '#958086')
      this.box(x + 2, y + dy, 2, 1, '#e6c092')
    }
  }

  rack(x: number) {
    for (let i = 0; i < 3; i++) {
      const y = 21 + i % 2 * 3
      this.box(x + 2 + 5 * i, y, 1, 22, '#c4874d')
      this.box(x + 1 + 5 * i, y + 2, 3, 4, '#a9a6b5')
      this.box(x + 2 + 5 * i, y, 1, 5, '#e3d6bf')
    }
    this.box(x - 2, 33, 19, 3, '#482231')
    this.box(x - 2, 33, 19, 1, '#bf784a')
    for (const dx of [0, 14]) this.box(x + dx, 35, 2, 10, '#693b2b')
    for (let i = 0; i < 11; i++) {
      const h = 13 - Math.floor(Math.abs(5 - i) * .7)
      this.box(x + 9 + i, 32, 1, h, '#ccb384')
      if (i !== 0 && i < 10) this.box(x + 9 + i, 33, 1, h - 2, i < 5 ? '#335391' : '#263673')
    }
    this.box(x + 14, 34, 1, 8, '#e6daa1')
    this.box(x + 11, 36, 7, 1, '#e6daa1')
  }

  pillar() {
    this.box(20, -1, 16, 53, ink)
    this.box(19, 6, 18, 4, black)
    for (let k = 0; k < 6; k++) this.brick(20, 5 + k * 7, 14, 7, 2 + this.rand(2))
    this.box(21, 6, 2, 39, '#a69add61')
    this.box(33, 9, 3, 36, '#0c102074')
    this.box(24, 10, 7, 32, '#0e0d2373')
    this.box(24, 10, 1, 31, '#26223e')
    this.box(25, 10, 1, 31, '#090a253d')
    for (const h of [3, 40]) {
      this.box(18, h - 1, 20, 7, ink)
      this.brick(18, h, 19, 3, 3)
      this.brick(19, h + 3, 17, 3, 2)
      this.pixel(20, h, '#c8bdde')
    }
    this.box(20, 9, 15, 2, '#100e2499')
  }

  ledge(y: number, active: boolean) {
    this.box(17, y, 230, 10, ink)
    this.box(21, y + 9, 222, 3, black)
    for (let k = 0; k < 16; k++) {
      this.brick(20 + k * 14, y + 4, 14, 6, 1 + this.rand(2))
    }
    for (let k = 0; k < 19; k++) {
      this.brick(18 + k * 12, y + 1, 12, 4, 3 + this.rand(2))
    }
    this.box(19, y + 1, 226, 1, active ? gold[3] : '#9890ad')
    this.box(20, y + 5, 224, 2, '#08061c8c')
    for (const x of [17, 227]) {
      this.box(x - 1, y - 1, 21, 11, ink)
      this.brick(x, y, 19, 4, 4)
      this.brick(x + 1, y + 4, 17, 4, 2)
      this.box(x + 2, y + 1, 3, 1, stone[6])
    }
  }

  vine(x: number, y: number, n: number) {
    const palette = ['#153044', '#1c4350', '#28585c', '#41816a', '#6da36d', '#97ba72']
    for (let k = 0; k < n; k++) {
      if (k >= 3) x += this.rand(3) - 1
      this.box(x, y + k, 1, 2, '#192e3d')
      if (this.rand(4) !== 0) {
        const dx = this.rand(2) ? -2 : 1
        const tint = 1 + this.rand(3)
        this.box(x + dx, y + k, 2, 3, '#122235')
        this.box(x + dx, y + k, 2, 2, palette[tint])
        this.pixel(x + dx, y + k, palette[tint + 1])
        this.pixel(x + dx + 1, y + k + 1, palette[tint - 1])
      }
    }
  }

  turret() {
    this.box(20, 11, 17, 21, ink)
    this.brick(21, 12, 15, 6, 4)
    this.brick(21, 18, 15, 6, 3)
    this.box(18, 22, 21, 5, ink)
    this.brick(19, 22, 19, 4, 4)
    this.brick(21, 26, 15, 6, 3)
    this.box(18, 10, 21, 4, ink)
    this.brick(19, 10, 19, 3, 5)
    this.box(24, 16, 9, 5, '#29263f')
    this.box(26, 15, 5, 6, '#29263f')
    this.box(27, 16, 3, 5, '#ff8059')
    this.box(28, 17, 1, 4, '#ffdd88')
    this.glow(28, 19, 7, '#ff763944')
    // A small iron pinnacle.
    this.box(27, 1, 3, 9, ink)
    this.box(28, 2, 1, 7, '#ca8759')
    this.box(26, 2, 5, 2, '#9e4639')
    this.box(27, 1, 3, 4, gold[3])
    this.pixel(28, 1, gold[4])
  }

  // The winged sign that carries the number of the floor.
  marker() {
    const rim = '#ffd37b'
    const wing = () => {
      for (let k = 0; k < 3; k++) {
        for (let i = 0; i < 26 - k * 5; i++) {
          const y = Math.round(13 + 5 * k - i * 0.32)
          this.box(104 - i, y, 1, 6, '#210f36')
          this.pixel(104 - i, y, rim)
          this.box(104 - i, y + 1, 1, 2, k ? '#8a3d67' : '#bc623b')
        }
      }
    }
    wing()
    this.flip(wing)
    for (let i = 0; i < 4; i++) {
      const color = ['#110b21', '#995339', rim, '#201528'][i]
      this.box(99 + i, 6 + i, 66 - i * 2, 24 - i * 2, color)
      this.box(103 + i, 2 + i, 58 - i * 2, 32 - i * 2, color)
    }
    this.box(106, 5, 52, 1, '#7d4363')
    this.box(106, 29, 52, 1, '#623452')
    for (const x of [108, 156]) {
      this.box(x - 1, 15, 2, 6, '#c46b43')
      this.box(x - 2, 17, 4, 2, rim)
    }
  }
}

// Things that move on their own come back to the same shape after a while. Each shape is painted once and then shown again.
const shapes = (n: number, width: number, height: number, paint: (c: CanvasRenderingContext2D, turn: number) => void) =>
  Array.from({ length: n }, (_, i) => {
    const canvas = surface(width, height)
    paint(canvas.getContext('2d')!, i / n)
    return canvas
  })

export function room(floor: number, lit: boolean, cleared: boolean, tower = 1) {
  const area = world(floor, tower)
  const theme = area === 0 ? Math.floor((floor - 1) / 10) % 4 : 3 + area
  const b = new Brush(WIDTH, STORY, floor % 13)
  const boss = floor % 10 === 0
  b.wall()
  for (let i = 0; i < 3; i++) b.window(76 + i * 56, boss ? 2 : theme, i === 1)
  const color = area === 1 ? 2 : Math.floor((floor - 1) / 10) % 3
  for (const x of [104, 160]) b.standard(x, -1, boss ? 0 : color)
  b.sconce(46)
  if (cleared) b.stairs()
  else b.sconce(218)
  if (!cleared && !lit && !boss) {
    if (floor % 4 === 2) {
      b.crate(60, 31)
      b.barrel(72, 30)
    } else if (floor % 4 === 0) {
      b.rack(59)
    } else if (floor % 4 === 1) {
      b.barrel(54, 30)
      b.crate(64, 32)
      b.crate(77, 32)
      b.crate(70, 20)
    }
  }
  b.pillar()
  b.flip(() => b.pillar())
  b.ledge(47, lit)
  for (let i = 0; i < 4; i++) {
    const edge = (i % 2 === 0 ? 20 : 241) + b.rand(4) - 2
    b.vine(edge, 0, 4 + b.rand(19))
    if (b.rand(2)) b.vine(edge, 33 + b.rand(8), 7 + b.rand(8))
  }
  if (lit) {
    b.glow(67, 37, 37, '#982aff4c')
    b.box(36, 46, 192, 1, '#f2bb6b')
    b.box(36, 47, 192, 1, '#8f5a30')
  }
  return b.c.canvas
}

export function parapet() {
  const b = new Brush(WIDTH, ROOF + 2, 5)
  b.box(20, 21, 224, 11, ink)
  for (let k = 0; k < 14; k++) {
    const x = 26 + k * 16
    b.box(x, 14, 12, 9, ink)
    b.brick(x + 1, 15, 10, 7, b.rand(2) + 2)
    b.brick(x, 14, 11, 3, 4)
  }
  b.ledge(22, false)
  b.turret()
  b.flip(() => b.turret())
  for (const x of [41, 43, 53, 90, 196, 198, 224, 229]) b.vine(x, 20, 4 + b.rand(11))
  // Only the sign hangs over the first storey below.
  b.c.clearRect(0, ROOF, WIDTH, 2)
  b.marker()
  return b.c.canvas
}

// What the first storey stands on. Only the tall phone view looks down this far.
export const PLINTH = 15
export function plinth() {
  const b = new Brush(WIDTH, PLINTH, 9)
  b.box(13, 0, 238, PLINTH, ink)
  for (let row = 0; row < 2; row++) {
    for (let x = 14 - row * 11; x < 250; x += 21) {
      const from = Math.max(14, x), to = Math.min(250, x + 21)
      if (to - from > 5) b.brick(from, 1 + row * 7, to - from, 7, 3 - row + b.rand(2))
    }
  }
  b.box(14, 0, 236, 2, '#07081799')
  for (const x of [15, 31, 226, 244]) b.vine(x, 0, 6 + b.rand(5))
  return b.c.canvas
}

// Repeats sideways, and fades into the solid colour that continues below it.
export const SOIL = '#150e23'
export function ground() {
  const depth = 84
  const b = new Brush(WIDTH, depth, 23)
  const clay = ['#1f1530', '#2a1c3b', '#342346', '#412c51', '#54395c']
  b.box(0, 3, WIDTH, depth, clay[1])
  for (let i = 0; i < 330; i++) {
    const w = 3 + b.rand(6), h = 2 + b.rand(2)
    const x = b.rand(WIDTH - w), y = 7 + b.rand(depth - 10)
    const tint = b.rand(4)
    b.box(x, y, w, h, clay[tint])
    if (tint > 1) b.box(x + 1, y, w - 2, 1, clay[tint + 1])
  }
  for (let i = 0; i < 15; i++) {
    const x = 3 + b.rand(WIDTH - 12), y = 11 + b.rand(42)
    b.box(x, y, 6, 4, ink)
    b.box(x + 1, y, 4, 3, stone[2])
    b.box(x + 1, y, 3, 1, stone[4])
  }
  const fade = b.c.createLinearGradient(0, 10, 0, depth)
  fade.addColorStop(0, SOIL + '00')
  fade.addColorStop(1, SOIL)
  b.c.fillStyle = fade
  b.c.fillRect(0, 10, WIDTH, depth - 10)
  const grass = ['#16333f', '#1f4c50', '#2f6d5d', '#57966a', '#94bd74']
  for (let x = 0; x < WIDTH; x++) {
    const root = 5 + b.rand(4), blade = b.rand(3)
    b.box(x, 3, 1, root, grass[0])
    b.box(x, 3, 1, root - 2, grass[1])
    b.box(x, 3 - blade, 1, 2 + blade, grass[2 + (x % 3 === 0 ? 1 : 0)])
    b.pixel(x, 3 - blade, grass[3 + b.rand(2)])
  }
  return b.c.canvas
}

// The flag of a turret in the wind. One wave takes GUST seconds.
export const GUST = Math.PI * 2 / 3.6
export function flags() {
  const wave = silk[0]
  return shapes(20, 28, 18, (ctx, turn) => {
    for (let i = 0; i < 19; i++) {
      const sway = Math.sin(i * 0.31 + turn * Math.PI * 2)
      const h = i < 10 ? 10 : Math.max(1, 10 - Math.round((i - 10) * 1.1))
      const y = 3 + Math.round(sway * i * 0.065) + (i > 11 ? Math.floor((i - 10) * 0.3) : 0)
      ctx.fillStyle = '#4f183b'
      ctx.fillRect(26 - i, y, 1, h + 1)
      ctx.fillStyle = wave[sway >= 0 ? 2 : 3]
      ctx.fillRect(26 - i, y, 1, h - 1)
      ctx.fillStyle = i <= 11 ? '#ffaf62' : '#ff7767'
      ctx.fillRect(26 - i, y, 1, 1)
    }
  })
}

// The turning runes of the summoning gate, around the middle of the picture. Every third one is bright, so the ring looks
// the same again after a ninth of a turn.
export const RUNES = 27
export function runes(radius: number) {
  const middle = radius + 1
  return shapes(14, 2 * radius + 6, 12, (ctx, turn) => {
    for (let i = 0; i < RUNES; i++) {
      const a = Math.PI * 2 * (i + turn * 3) / RUNES
      const dx = Math.round(Math.cos(a) * radius), dy = Math.round(Math.sin(a) * 4)
      ctx.fillStyle = i % 3 ? '#da7dff' : '#fff3ff'
      ctx.fillRect(middle + dx, 5 + dy, 3, 1)
      ctx.fillStyle = '#ffe2ff'
      ctx.fillRect(middle + Math.round(dx * 0.65), 5 + Math.round(dy * 0.58), 2, 1)
    }
  })
}

export function flame(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const a = Math.floor(t * 10 + x) % 6
  const drift = [0, -1, 0, 1, 1, 0][a]
  const h = [9, 8, 10, 11, 9, 8][a]
  ctx.fillStyle = '#df4126'
  ctx.fillRect(x - 2, y - 6, 5, 6)
  ctx.fillRect(x - 1 + drift, y - h, 3, h - 3)
  ctx.fillStyle = '#ff8b2b'
  ctx.fillRect(x - 2, y - 5, 5, 4)
  ctx.fillRect(x - 1, y - 7, 3, 4)
  ctx.fillRect(x + drift, y - h, 1, h - 2)
  ctx.fillStyle = '#ffdb53'
  ctx.fillRect(x - 1, y - 5, 3, 5)
  ctx.fillRect(x - 2, y - 3, 5, 2)
  ctx.fillRect(x + drift, y - h + 2, 1, 4)
  ctx.fillStyle = '#fff9be'
  ctx.fillRect(x, y - 4, 1, 4)
  ctx.fillRect(x - 1, y - 2, 3, 2)
  ctx.fillStyle = '#ffbc50'
  ctx.fillRect(x + 2 * drift + 1, y - 10 - a, 1, 1)
}
