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
}

export async function loadArt(): Promise<Art> {
  const atlas = document.getElementById('atlas') as HTMLImageElement
  await atlas.decode()
  const frames = SPRITE_RECTS.map(([x,y,w,h]) => {
    const canvas = surface(w, h)
    canvas.getContext('2d')!.drawImage(atlas, x, y, w, h, 0, 0, w, h)
    return canvas
  })
  // The equipment sheet is always last, after the characters and their opponents.
  const sprites = frames.slice(0, -16)
  const gear = frames.slice(-16)
  const bright = sprites.map(sprite => {
    const canvas = surface(sprite.width, sprite.height)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(sprite, 0, 0)
    ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = '#fff4dc'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    return canvas
  })
  return { units: sprites, items: gear, bright }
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
