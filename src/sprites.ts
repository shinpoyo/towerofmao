declare const SPRITE_RECTS: [number, number, number, number][]

export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

export interface Art {
  units: HTMLCanvasElement[]
  bright: HTMLCanvasElement[]
  items: HTMLCanvasElement[]
  slimes: HTMLCanvasElement[]
}

const SLIME_PALETTES: readonly (readonly [number, number, number])[][] = [
  [[168, 22, 36], [242, 62, 54], [255, 174, 128]],   // Red
  [[104, 120, 148], [186, 202, 224], [244, 250, 255]], // Silver
  [[184, 108, 16], [248, 198, 38], [255, 246, 162]], // Gold
  [[92, 24, 148], [174, 68, 240], [238, 172, 255]],  // Purple
]

function recolorSlime(base: HTMLCanvasElement, stops: readonly (readonly [number, number, number])[]) {
  const canvas = surface(base.width, base.height)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(base, 0, 0)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 20) continue
    const r = d[i], g = d[i + 1], b = d[i + 2]
    // Preserve black outlines, eyes, and white specular highlights.
    if (r > 215 && g > 215 && b > 215) continue
    if (r < 34 && g < 48 && b < 74) continue
    if (b <= r + 18 && g <= r + 18) continue
    const t = Math.max(0, Math.min(1, (g - 70) / 168))
    const [a, c, u] = t < 0.55
      ? [stops[0], stops[1], t / 0.55]
      : [stops[1], stops[2], (t - 0.55) / 0.45]
    d[i] = Math.round(a[0] + (c[0] - a[0]) * u)
    d[i + 1] = Math.round(a[1] + (c[1] - a[1]) * u)
    d[i + 2] = Math.round(a[2] + (c[2] - a[2]) * u)
  }
  ctx.putImageData(img, 0, 0)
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
  const sprites = frames.slice(0, -32)
  const gear = frames.slice(-32)
  const bright = sprites.map(sprite => {
    const canvas = surface(sprite.width, sprite.height)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(sprite, 0, 0)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = '#fff4dc'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    return canvas
  })
  const slimes = [sprites[1], ...SLIME_PALETTES.map(p => recolorSlime(sprites[1], p))]
  return { units: sprites, items: gear, bright, slimes }
}

const urls = new WeakMap<HTMLCanvasElement, string>()
export function hydrateImages(root: ParentNode, art: Art) {
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-art],img[data-unit]')) {
    const sprite = img.dataset.art ? art.items[Number(img.dataset.art)] : art.units[Number(img.dataset.unit)]
    if (!urls.has(sprite)) urls.set(sprite, sprite.toDataURL())
    img.src = urls.get(sprite)!
  }
}
export function icon(i: number, cls = 'icon') {
  return `<img alt="" draggable="false" class="${cls}" data-art="${i}">`
}
export function portrait(i: number) {
  return `<img alt="" draggable="false" class="portrait" data-unit="${i}">`
}
