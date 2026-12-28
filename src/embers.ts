import { surface } from './sprites.ts'

// One spark on the canvas is this many pixels wide on the screen.
const DOT = 3
const REACH = 0.35
const COLORS = [['#ffdfa8', '#ffb249'], ['#baffff', '#bcd8ff'], ['#ffdfa8', '#ffb249']]

// Sparks that drift through the night around the tower on wide screens. As a style animation they made the browser put the
// whole page together again for every refresh of the screen. A few small pictures a second look the same for next to nothing.
export class Embers {
  private canvas: HTMLCanvasElement
  private looks = COLORS.map(([core, halo]) => {
    const look = surface(3, 3), c = look.getContext('2d')!
    c.fillStyle = halo
    c.globalAlpha = 0.16
    c.fillRect(0, 0, 3, 3)
    c.globalAlpha = 0.2
    c.fillRect(1, 0, 1, 3)
    c.fillRect(0, 1, 3, 1)
    c.globalAlpha = 1
    c.fillStyle = core
    c.fillRect(1, 1, 1, 1)
    return look
  })
  private sparks = Array.from({ length: 32 }, () => ({ x: Math.random(), y: Math.random(), life: 6 + Math.random() * 7, start: Math.random() }))

  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas }

  draw(world: number) {
    const w = Math.ceil(innerWidth / DOT), h = Math.ceil((innerHeight * REACH + 110) / DOT)
    const { canvas, looks } = this
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      canvas.style.width = w * DOT + 'px'
    }
    const c = canvas.getContext('2d')!
    c.clearRect(0, 0, w, h)
    const t = performance.now() / 1000
    for (const spark of this.sparks) {
      const age = (t / spark.life + spark.start) % 1
      // In the northern lights they sink like snow.
      const u = world === 1 ? 1 - age : age
      c.globalAlpha = u < 0.32 ? u / 0.32 * 0.94 : u < 0.76 ? 0.94 - (u - 0.32) / 0.44 * 0.34 : (1 - u) / 0.24 * 0.6
      c.drawImage(looks[world], Math.round(spark.x * w + u * 28 / DOT) - 1,
        Math.round(h - (spark.y * innerHeight * REACH - 10 + u * 105) / DOT) - 2)
    }
  }
}
