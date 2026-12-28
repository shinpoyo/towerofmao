import { STAGES, STAGE_COLORS } from './rules.ts'
import { deepRelicIcons } from './relic-art.ts'

declare const SPRITE_RECTS: [number, number, number, number][]

export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

// Pixels by which an evolved or golden figure is larger on every side, for its outline.
export const RIM = 7
// The stone of evolution follows the 32 icons of the atlas.
export const STONE = 32

export interface Art {
  // The sheet that all sprites were cut from, and their places on it. The graphics card draws many figures from one picture
  // several times faster than each from its own.
  atlas: HTMLImageElement
  places: Map<HTMLCanvasElement, [number, number, number, number]>
  units: HTMLCanvasElement[]
  bright: HTMLCanvasElement[]
  items: HTMLCanvasElement[]
  slimes: HTMLCanvasElement[]
  // A figure in the colour of its stage of evolution, and an enemy made of gold. Drawn on first use.
  evolved: (id: number, stage: number, variant?: number) => HTMLCanvasElement
  golden: (id: number) => HTMLCanvasElement
}

type Color = readonly [number, number, number]
type Ramp = readonly Color[]

const SLIME_PALETTES: readonly Ramp[] = [
  [[168, 22, 36], [242, 62, 54], [255, 174, 128]],   // Red
  [[104, 120, 148], [186, 202, 224], [244, 250, 255]], // Silver
  [[184, 108, 16], [248, 198, 38], [255, 246, 162]], // Gold
  [[92, 24, 148], [174, 68, 240], [238, 172, 255]],  // Purple
]
const GOLD: Ramp = [[112, 54, 12], [242, 168, 26], [255, 250, 196]]

// Maps the pixels of a sprite onto a ramp of three colours. `shade` places a pixel on it, or skips it with -1.
function recolor(base: HTMLCanvasElement, ramp: Ramp, shade: (r: number, g: number, b: number) => number) {
  const canvas = surface(base.width, base.height)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(base, 0, 0)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 20) continue
    const t = shade(d[i], d[i + 1], d[i + 2])
    if (t < 0) continue
    const [a, c, u] = t < 0.55 ? [ramp[0], ramp[1], t / 0.55] : [ramp[1], ramp[2], (t - 0.55) / 0.45]
    for (let k = 0; k < 3; k++) d[i + k] = Math.round(a[k] + (c[k] - a[k]) * u)
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

function slimeShade(r: number, g: number, b: number) {
  // Preserve black outlines, eyes, and white specular highlights.
  if (r > 215 && g > 215 && b > 215 || r < 34 && g < 48 && b < 74 || b <= r + 18 && g <= r + 18) return -1
  return Math.max(0, Math.min(1, (g - 70) / 168))
}

// A broad crown takes the place of the two floating droplets, keeping the original silhouette's bounds.
function kingSlime(base: HTMLCanvasElement) {
  const canvas = recolor(base, [[0, 96, 96], [8, 211, 151], [104, 255, 209]], slimeShade)
  const c = canvas.getContext('2d')!
  c.clearRect(0, 0, canvas.width, 28)
  c.clearRect(0, 28, 39, 7)
  const colors: Record<string, string> = {
    '#': '#180b26', o: '#ad4c0e', y: '#ffba23', l: '#ffed70', w: '#fffdda', r: '#ff2349',
  }
  const crown = [
    '       ###       ',
    '##    #wll#    ##',
    '#l#   #lyo#   #l#',
    '#wl# #llyyo# #ly#',
    '#lly#llyyyyo#lyo#',
    ' #ylylyyryyyyyo# ',
    ' #yylyyrwryyyyo# ',
    ' #oyyyyroryyyoo# ',
    '  #wlllyyyllly#  ',
    '  #oyyyyyyyyyo#  ',
    '   ###########   ',
  ]
  const scale = 3
  const left = Math.floor((canvas.width - crown[0].length * scale) / 2)
  crown.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ' ') continue
      c.fillStyle = colors[row[x]]
      c.fillRect(left + x * scale, 2 + y * scale, scale, scale)
    }
  })
  return canvas
}

function goldShade(r: number, g: number, b: number) {
  const light = (0.3 * r + 0.59 * g + 0.11 * b) / 255
  return light < 0.13 ? -1 : Math.min(1, (light - 0.13) / 0.72)
}

// One flat colour in the shape of a sprite.
function silhouette(base: HTMLCanvasElement, color: string) {
  const canvas = surface(base.width, base.height)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(base, 0, 0)
  ctx.globalCompositeOperation = 'source-atop'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}

function outlined(base: HTMLCanvasElement, color: string) {
  const canvas = surface(base.width + 2 * RIM, base.height + 2 * RIM)
  const ctx = canvas.getContext('2d')!
  const shape = silhouette(base, color)
  const ring = (radius: number) => {
    const layer = surface(canvas.width, canvas.height)
    const c = layer.getContext('2d')!
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * i / 8
      c.drawImage(shape, RIM + Math.round(Math.cos(a) * radius), RIM + Math.round(Math.sin(a) * radius))
    }
    return layer
  }
  ctx.globalAlpha = 0.38
  ctx.drawImage(ring(RIM), 0, 0)
  ctx.globalAlpha = 1
  ctx.drawImage(ring(RIM - 3), 0, 0)
  ctx.drawImage(base, RIM, RIM)
  return canvas
}

// A round-cut gem whose facets carry the colours of the stages.
function evolutionStone() {
  const n = 32, scale = 3
  const small = surface(n, n)
  const c = small.getContext('2d')!
  const dot = (x: number, y: number, color: string) => {
    c.fillStyle = color
    c.fillRect(x, y, 1, 1)
  }
  const facets = ['#2fae7c', '#2a8ed6', '#8a4fd8', '#e0567c', '#ff9a5c', '#ffe066', '#c8ff8e', '#62e6b4']
  const table = ['#f4fff2', '#c9ffe0', '#8ff5c6']
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = x - 15.5, dy = y - 15.5
      const angle = Math.atan2(dy, dx) + Math.PI * 2 + Math.PI / 8
      const facet = Math.floor(angle / (Math.PI / 4)) % 8
      const r = Math.hypot(dx, dy) * Math.cos(angle % (Math.PI / 4) - Math.PI / 8)
      if (r > 14.6) continue
      if (r > 13.1) dot(x, y, '#141027')
      else if (r > 7.6) dot(x, y, facets[facet])
      else if (r > 6.8) dot(x, y, '#ffffff')
      else dot(x, y, table[dx + dy < -4 ? 0 : dx + dy < 4 ? 1 : 2])
    }
  }
  const canvas = surface(n * scale, n * scale)
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(small, 0, 0, canvas.width, canvas.height)
  return canvas
}

export async function loadArt(): Promise<Art> {
  const atlas = document.getElementById('atlas') as HTMLImageElement
  await atlas.decode()
  const frames = SPRITE_RECTS.map(([x,y,w,h]) => {
    const canvas = surface(w, h)
    canvas.getContext('2d')!.drawImage(atlas, x, y, w, h, 0, 0, w, h)
    return canvas
  })
  // The two equipment/relic sheets (32 icons) are always last, after the characters and their opponents.
  const units = frames.slice(0, -STONE)
  const slimes = [units[1], ...SLIME_PALETTES.map(ramp => recolor(units[1], ramp, slimeShade)), kingSlime(units[1])]
  const looks = new Map<string, HTMLCanvasElement>()
  const once = (key: string, draw: () => HTMLCanvasElement) => {
    if (!looks.has(key)) looks.set(key, draw())
    return looks.get(key)!
  }
  return {
    atlas, places: new Map(frames.map((canvas, i) => [canvas, SPRITE_RECTS[i]])),
    units, slimes,
    items: [...frames.slice(-STONE), evolutionStone(), ...deepRelicIcons(slimes)],
    bright: units.map(sprite => silhouette(sprite, '#fff4dc')),
    evolved: (id, stage, variant = 0) => {
      const step = Math.min(STAGES, stage)
      return once(`${id}+${step}/${variant}`, () => outlined(id === 1 ? slimes[variant] : units[id], STAGE_COLORS[step]))
    },
    golden: id => once('gold' + id, () => outlined(recolor(units[id], GOLD, goldShade), '#ffe066')),
  }
}

const urls = new WeakMap<HTMLCanvasElement, string>()
export function hydrateImages(root: ParentNode, art: Art) {
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-art],img[data-unit]')) {
    const { art: item, unit, stage } = img.dataset
    const sprite = item ? art.items[Number(item)] : stage ? art.evolved(Number(unit), Number(stage)) : art.units[Number(unit)]
    if (!urls.has(sprite)) urls.set(sprite, sprite.toDataURL())
    img.src = urls.get(sprite)!
  }
}
export function icon(i: number, cls = 'icon') {
  return `<img alt="" draggable="false" class="${cls}" data-art="${i}">`
}
export function portrait(i: number, stage = 0) {
  return `<img alt="" draggable="false" class="portrait" data-unit="${i}"${stage ? ` data-stage="${stage}"` : ''}>`
}
