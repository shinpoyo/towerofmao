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
  [0, 947, 315, 292], [315, 952, 303, 289], [620, 938, 302, 305], [922, 935, 332, 303],
]
const monsters = [
  [34, 47, 272, 260], [332, 44, 294, 256], [629, 43, 282, 267], [946, 42, 289, 262],
  [6, 326, 305, 259], [316, 347, 308, 233], [630, 332, 292, 253], [940, 316, 304, 272],
  [14, 624, 295, 266], [310, 646, 307, 228], [621, 624, 310, 266], [935, 623, 315, 265],
  [10, 930, 290, 298], [302, 925, 300, 300], [604, 925, 319, 300], [924, 926, 320, 297],
]
const familiars = [
  [18, 27, 252, 269], [315, 33, 304, 261], [628, 11, 298, 288], [943, 16, 301, 279],
  [10, 319, 292, 291], [305, 318, 321, 286], [628, 325, 309, 279], [937, 314, 315, 292],
  [0, 630, 313, 292], [316, 625, 304, 295], [626, 626, 308, 298], [936, 639, 318, 281],
  [0, 947, 304, 295], [303, 940, 306, 298], [620, 933, 312, 311], [940, 935, 314, 309],
]
const titans = [
  [21, 47, 437, 386], [525, 51, 390, 377], [983, 39, 434, 401], [1459, 47, 442, 386],
  [39, 517, 402, 405], [506, 520, 427, 399], [973, 541, 454, 357], [1448, 520, 464, 399],
  [57, 1044, 365, 311], [532, 1046, 375, 307], [983, 998, 434, 403], [1471, 999, 417, 402],
  [37, 1489, 406, 382],
]
const items = [
  [22, 29, 277, 273], [320, 30, 283, 280], [642, 43, 280, 255], [945, 13, 298, 299],
  [23, 313, 275, 315], [331, 331, 274, 287], [636, 327, 289, 291], [1003, 319, 181, 311],
  [10, 657, 301, 249], [333, 637, 280, 291], [660, 632, 249, 302], [941, 637, 299, 295],
  [12, 945, 299, 287], [317, 958, 301, 250], [653, 944, 254, 282], [978, 934, 234, 303],
]
const relics = [
  [43, 36, 174, 185], [295, 27, 178, 206], [539, 27, 202, 206], [812, 25, 168, 208],
  [55, 283, 146, 206], [279, 280, 209, 209], [556, 283, 186, 206], [816, 279, 161, 210],
  [55, 536, 146, 209], [275, 531, 218, 218], [532, 532, 216, 217], [795, 543, 202, 198],
  [27, 792, 201, 208], [291, 807, 186, 178], [539, 795, 202, 202], [795, 792, 202, 208],
]

// Prepare the 100px sprites once. The browser decodes a single sheet and only copies pixels.
export async function prepareAtlas() {
  const size = 100
  const cols = 8
  const parts = []
  const rects = []
  for (const [file, regions] of [
    ['army', units], ['legion', legion], ['monsters', monsters], ['familiars', familiars], ['titans', titans],
    ['items', items], ['relics', relics],
  ]) {
    const { data, info } = await sharp(await readFile(`art/${file}.png`)).ensureAlpha().raw()
      .toBuffer({ resolveWithObject: true })
    const raw = { width: info.width, height: info.height, channels: info.channels }
    // The tip of the knight's cape reaches into the box of the bone dragon.
    if (file === 'monsters') for (let y = 1130; y < 1195; y++) data.fill(0, (y * info.width + 908) * 4, (y * info.width + 924) * 4)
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
