import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

// Explicit texture regions keep the natural size of wings, weapon tips and horns.
const units = [
  [11, 8, 299, 304], [357, 93, 242, 220], [614, 68, 322, 217], [968, 74, 268, 238],
  [22, 366, 292, 245], [316, 351, 300, 264], [636, 341, 295, 273], [932, 341, 322, 275],
  [0, 632, 308, 287], [315, 652, 301, 265], [624, 648, 282, 271], [914, 625, 340, 295],
  [0, 944, 319, 290], [320, 930, 277, 310], [597, 958, 338, 274], [936, 923, 318, 310],
]
const legion = [
  [0, 5, 291, 304], [314, 15, 283, 295], [636, 28, 268, 277], [928, 10, 326, 299],
  [5, 315, 302, 305], [308, 321, 305, 299], [618, 318, 318, 303], [936, 310, 318, 310],
  [1, 636, 310, 284], [318, 638, 297, 284], [616, 634, 300, 289], [976, 621, 269, 302],
  [0, 947, 315, 292], [315, 952, 303, 289], [620, 938, 312, 305], [922, 935, 332, 303],
]
const items = [
  [22, 29, 277, 273], [320, 30, 283, 280], [642, 43, 280, 255], [945, 13, 298, 299],
  [23, 313, 275, 315], [331, 331, 274, 287], [636, 327, 289, 291], [1003, 319, 181, 311],
  [10, 657, 301, 249], [333, 637, 280, 291], [660, 632, 249, 302], [941, 637, 299, 295],
  [12, 945, 299, 287], [317, 958, 301, 250], [653, 944, 254, 282], [978, 934, 234, 303],
]

// Prepare the 100px sprites once. The browser decodes a single sheet and only copies pixels.
export async function prepareAtlas() {
  const size = 100
  const cols = 8
  const parts = []
  const rects = []
  for (const [file, regions] of [['army', units], ['legion', legion], ['items', items]]) {
    const { data, info } = await sharp(await readFile(`art/${file}.png`)).ensureAlpha().raw()
      .toBuffer({ resolveWithObject: true })
    const raw = { width: info.width, height: info.height, channels: info.channels }
    const partsInSheet = await Promise.all(regions.map(async ([left,top,width,height], i) => {
      const pos = parts.length + i
      const x = pos % cols * size, y = Math.floor(pos / cols) * size
      const resized = await sharp(data, { raw }).extract({ left, top, width, height })
        .resize(size, size, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true })
      const w = resized.info.width, h = resized.info.height
      rects[pos] = [x,y,w,h]
      return { input: resized.data, raw: { width: w, height: h, channels: 4 }, left: x, top: y }
    }))
    parts.push(...partsInSheet)
  }
  const image = await sharp({
    create: { width: size * cols, height: size * Math.ceil(parts.length / cols), channels: 4, background: '#00000000' },
  }).composite(parts).webp({ quality: 98, effort: 5, alphaQuality: 100 }).toBuffer()
  return { image, rects }
}
