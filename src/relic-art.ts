// Draw the deep-floor relics and the picture book once on a fine grid, then snap their contours to 48 pixels.
// Each drawing uses a 32-unit square. The order follows the 32 icons of the atlas. New ones go to the end.
export function deepRelicIcons(slimes: HTMLCanvasElement[]) {
  const ink = '#160d2b', bronze = '#9e471a', gold = '#ffb329', lemon = '#ffe668', light = '#fffbd7'
  const blue = '#494790', sky = '#a3dcff', teal = '#079776', mint = '#8bffd1'
  const wine = '#9b184c', ruby = '#f43658', rose = '#ff97a2'
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 192
  const c = sheet.getContext('2d')!
  c.scale(6, 6)
  c.lineJoin = 'round'

  function paint(color: string, shape: string, edge = '', width = 1) {
    const p = new Path2D(shape)
    c.fillStyle = color
    c.fill(p)
    if (edge) {
      c.strokeStyle = edge
      c.lineWidth = width
      c.stroke(p)
    }
  }
  function oval(x: number, y: number, w: number, h: number, color: string, edge = '') {
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, 2 * Math.PI)
    c.fillStyle = color
    c.fill()
    if (edge) {
      c.strokeStyle = edge
      c.lineWidth = 1
      c.stroke()
    }
  }
  function glint(x: number, y: number, r: number) {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    paint(light, 'M0-1 .23-.22 1 0 .23.22 0 1 -.23.22 -1 0 -.23-.22Z')
    c.restore()
  }

  function flag() {
    paint(wine, 'M10 5 Q17 1 22 6 L31 6 25 13 29 20 Q24 22 19 19 L16 17 Q12 16 7 19Z', ink, 1.5)
    paint(gold, 'M21 7 L30 6 24 13 28 20 19 18Z')
    paint(ruby, 'M22 8 L28 7 23 13 26 19 19 17Z')
    paint(gold, 'M10 5 Q16 1 23 6 L20 19 Q15 15 7 19Z', ink)
    paint(ruby, 'M10 6 Q16 3 22 7 L20 17 Q15 14 8 18Z')
    paint(rose, 'M10 6 Q16 3 22 7 L19 7 Q15 5 10 9Z')
    paint(wine, 'M16 15 L22 8 19 16Z')
    paint(light, 'M12 8 L16 8 19 11 12 15 15 11Z')
    paint(bronze, 'M8 4 L11 4 6 29 3 31 2 28Z', ink, 1.5)
    paint(lemon, 'M8 5 L10 5 4 28 3 29Z')
    paint(gold, 'M7 4 L11 1 13 5 10 7 7 6Z M3 26 L6 27 6 29 2 28Z', ink)
    glint(10, 3, 2.6)
    paint(sky, 'M11 21 H22 L11 23Z M8 25 H16 L8 27Z')
  }

  function moon() {
    paint(blue, 'M19 2 A14 14 0 1 0 29 19 A12 12 0 0 1 19 2Z', ink, 1.6)
    paint(sky, 'M19 2 A14 14 0 0 0 6 25 Q12 31 24 24 Q4 21 19 2Z')
    paint('#faf7ef', 'M18 2 A14 14 0 0 0 2 18 Q5 9 12 8Z')
    paint('#9280ed', 'M14 6 Q7 18 19 25 L11 25 Q5 18 14 6Z')
    paint(lemon, 'M23 4 L24 8 28 9 24 10 23 14 21 10 18 9 21 8Z', ink)
    for (const y of [25, 21, 17]) {
      paint(bronze, `M12 ${y} h17 v3 c0 4 -17 4 -17 0Z`, ink)
      paint(gold, `M13 ${y} h9 v5 l-6 -1 -3 -1Z`)
      paint(light, `M15 ${y + 2} h2 v2 h-2Z`)
      oval(20.5, y, 8.5, 3, lemon, bronze)
      oval(20.5, y, 5.3, 1.6, gold)
    }
    glint(15, 16, 3.6)
    glint(27, 26, 2.6)
  }

  function hammer() {
    c.translate(15, 17)
    c.scale(0.91, 0.91)
    c.rotate(Math.PI / 4)
    c.translate(-16, -16)
    paint('#913646', 'M14 11 H18 V31 L16 34 14 31Z', ink, 1.6)
    paint(gold, 'M14 14 H18 V21 L14 23Z M14 25 L18 23 V25 L14 27Z M14 29 L18 27 V29 L14 31Z')
    paint(lemon, 'M13 31 H19 V33 L16 35 13 33Z', ink)
    paint(blue, 'M4 4 H28 L30 6 V14 L28 16 H4 L2 14 V6Z', ink, 1.6)
    paint('#8586c7', 'M4 5 H28 V12 H4Z')
    paint(sky, 'M4 4 H28 L25 7 H6Z M2 7 H5 V13 H2Z')
    paint(light, 'M4 4 H27 V5 H4Z')
    paint(gold, 'M6 4 H9 V16 H6Z M23 4 H26 V16 H23Z M10 10 L16 2 22 10 16 18Z', ink)
    paint(lemon, 'M6 4 H9 V9 H6Z M23 4 H26 V9 H23Z M11 10 L16 3 19 7Z')
    paint(blue, 'M13 10 L16 5 19 10 16 15Z', ink)
    paint('#46e5ff', 'M13 10 L16 5 19 10Z')
    glint(15, 8, 2)
    glint(5, 5, 3.5)
  }

  function twins() {
    c.drawImage(slimes[4], 12, 0, 20, 19)
    c.drawImage(slimes[0], 0, 9, 23, 22)
    glint(7, 6, 3)
    glint(26, 23, 3.8)
  }

  function bell() {
    oval(16, 27, 3.4, 3.6, gold, ink)
    paint(bronze, 'M3 25 Q8 22 8 16 Q9 7 16 7 Q24 7 24 16 Q24 22 29 25 V27 H3Z', ink, 1.6)
    paint(gold, 'M5 24 Q9 21 9 16 Q10 8 16 8 Q21 10 21 16 L23 24Z')
    paint(lemon, 'M9 23 Q11 20 11 15 Q12 10 17 10 Q14 13 15 23Z')
    paint(lemon, 'M3 25 H29 V27 H3Z', bronze)
    paint(light, 'M5 25 H17 V26 H5Z')
    paint(wine, 'M15 6 Q4-2 4 6 Q4 12 12 9 L9 14 13 13 16 9 20 14 23 14 20 9 Q28 12 28 6 Q28-2 16 6Z', ink, 1.4)
    paint(ruby, 'M5 6 Q6 0 15 7 Q9 4 5 8Z M17 7 Q27 0 27 6 L27 8 Q23 5 17 7Z')
    oval(16, 7, 3, 3, gold, ink)
    glint(15, 6, 2.6)
    glint(11, 16, 3.8)
    glint(26, 20, 2.3)
  }

  function coin() {
    oval(16, 17, 14, 14, bronze, ink)
    oval(16, 15, 14, 14, gold, ink)
    oval(16, 15, 12.5, 12.5, lemon)
    oval(16, 15, 10.5, 10.5, gold, bronze)
    paint(bronze, 'M5 16 L15 5 27 15 16 25Z')
    paint(wine, 'M8 14 L12 8 20 8 24 14 16 24Z', ink)
    paint(ruby, 'M8 14 L12 8 20 8 24 14Z M12 14 H20 L16 23Z')
    paint(rose, 'M12 14 L16 8 20 14Z M8 14 L12 8 14 8 11 14Z')
    glint(10, 11, 3.6)
    glint(25, 6, 3.4)
    glint(7, 24, 2.8)
  }

  function key() {
    paint(bronze, 'M4 31 L1 28 16 13 20 17 14 23 17 26 14 29 11 26 9 28 11 30 8 31 6 29Z', ink, 1.5)
    paint(gold, 'M2 28 L16 14 18 16 4 30Z M11 24 L13 22 16 25 14 27Z M6 28 L8 26 10 29 8 30Z')
    paint(light, 'M2 28 L16 14 17 15 3 29Z')
    oval(19, 13, 7.7, 7.7, gold, ink)
    oval(19, 13, 5.7, 5.7, lemon, bronze)
    paint(teal, 'M20 12 Q10 11 10 2 Q20 0 20 12Z M20 12 Q19 3 30 2 Q30 13 20 12Z', ink, 1.5)
    paint(mint, 'M11 3 Q18 3 19 10Z M21 11 Q21 5 29 3Z')
    paint(ink, 'M16 17 L18 14 A2.5 2.5 0 1 1 21 16 L20 19Z')
    glint(25, 16, 3.4)
    glint(8, 22, 2.2)
  }

  function map() {
    // Unrolled parchment map with a dashed trail and red X marking hidden chests.
    paint(bronze, 'M3 7 H29 V26 H3 Z', ink, 1.5)
    paint('#f2d79a', 'M4 8 H28 V25 H4 Z')
    paint('#fff2cc', 'M5 9 H27 V14 H5 Z')
    paint('#d4aa6a', 'M4 22 H28 V25 H4 Z')
    paint(bronze, 'M2 5 H7 V28 H2 Z M25 5 H30 V28 H25 Z', ink, 1.3)
    paint(gold, 'M3 6 H6 V27 H3 Z M26 6 H29 V27 H26 Z')
    paint(lemon, 'M3 6 H5 V13 H3 Z M26 6 H28 V13 H26 Z')
    // Dashed route leading to the X mark
    paint(bronze, 'M8 21 h3 v2 h-3 z M12 19 h3 v2 h-3 z M15 16 h3 v2 h-3 z M18 14 h3 v2 h-3 z')
    // Bold red X mark
    paint(ruby, 'M19 10 L21 10 23 12 25 10 26 11 24 13 26 15 25 16 23 14 21 16 19 15 21 13 19 11Z', ink, 0.9)
    // Compass star in the lower-left corner
    paint(blue, 'M10 11 L11 13 13 14 11 15 10 17 9 15 7 14 9 13Z')
    glint(23, 10, 2.4)
  }

  function watch() {
    // Ornate golden pocket watch with a midnight-blue face and glowing cyan rewind arc.
    paint(gold, 'M12 5 A4 4 0 1 1 20 5 L18 5 A2 2 0 1 0 14 5Z', ink, 1.3)
    paint(bronze, 'M13.5 5.5 H18.5 V9.5 H13.5 Z', ink, 1.2)
    paint(gold, 'M14.5 6 H17.5 V9 H14.5 Z')
    paint(gold, 'M22.5 8 L25.5 6.5 L27 9 L24 10.5 Z', ink, 1.1)
    oval(16, 19.5, 11.5, 11.5, bronze, ink)
    oval(16, 18.5, 11.5, 11.5, gold, ink)
    oval(16, 18.5, 10, 10, lemon)
    oval(16, 18.5, 8.6, 8.6, '#1f2358', bronze)
    paint(blue, 'M8 18.5 A8 8 0 0 1 23 14.5 Q16 14 10 22Z')
    // Cardinal hour marks
    paint(lemon, 'M15.3 11 H16.7 V13 H15.3 Z M15.3 24 H16.7 V26 H15.3 Z M8.5 17.8 H10.5 V19.2 H8.5 Z M21.5 17.8 H23.5 V19.2 H21.5 Z')
    // Counter-clockwise rewind arc in mint/sky
    paint(mint, 'M10.8 14.2 A6.8 6.8 0 0 1 21.8 15.2 L20.4 16.2 A5.2 5.2 0 0 0 12.1 15.4 Z')
    paint(mint, 'M9.5 12.4 L10.2 16.5 L13.8 15.2 Z')
    // Hands & center pin
    paint(light, 'M15.4 13.5 H16.6 V19 H15.4 Z M16 17.8 L20.8 20.6 L20 21.8 L15.4 19 Z')
    oval(16, 18.5, 1.7, 1.7, gold, ink)
    glint(9.5, 11, 2.8)
    glint(25, 25, 2.5)
  }

  function lantern() {
    // Stepped golden magic lantern holding a glowing violet-to-white eternal flame.
    paint(gold, 'M13 4 A3 3 0 1 1 19 4 L17.6 4 A1.6 1.6 0 1 0 14.4 4Z', ink, 1.2)
    paint(bronze, 'M9 9 Q16 4.5 23 9 V11 H9 Z', ink, 1.5)
    paint(gold, 'M10 9 Q16 5.5 22 9 V10.5 H10 Z')
    paint(lemon, 'M11.5 8.5 Q16 6 20 8.2 L18 9.2 H12 Z')
    paint(bronze, 'M7 10 H25 V12.5 H7 Z', ink, 1.4)
    paint(lemon, 'M8 10.6 H24 V11.7 H8 Z')
    // Glass chamber & violet glow
    paint('#221343', 'M8.5 12.5 H23.5 V24.5 H8.5 Z', ink, 1.5)
    paint('#4b2078', 'M10 13.5 H22 V23.5 H10 Z')
    paint(sky, 'M10.5 14 H12 V22.5 H10.5 Z')
    // Eternal flame layers
    paint('#b83cf0', 'M16 13.5 Q21.5 17 20.5 21.5 Q18.8 23.8 16 23.8 Q13.2 23.8 11.5 21.5 Q10.5 17 16 13.5 Z')
    paint(rose, 'M16 15 Q19.6 17.8 19 21.2 Q17.8 23 16 23 Q14.2 23 13 21.2 Q12.4 17.8 16 15 Z')
    paint(lemon, 'M16 16.5 Q18.2 18.6 17.8 21.2 Q17 22.4 16 22.4 Q15 22.4 14.2 21.2 Q13.8 18.6 16 16.5 Z')
    paint(light, 'M16 18.2 Q17.2 19.6 16.8 21.4 Q16 22 15.2 21.4 Q14.8 19.6 16 18.2 Z')
    // Vertical lantern bars
    paint(gold, 'M8 12.5 H10 V24.5 H8 Z M22 12.5 H24 V24.5 H22 Z', ink, 1.1)
    // Stepped base
    paint(bronze, 'M7 24.5 H25 V27.5 H7 Z', ink, 1.4)
    paint(gold, 'M8 25 H24 V27 H8 Z')
    paint(lemon, 'M8.5 25 H18 V26 H8.5 Z')
    paint(bronze, 'M9 27.5 H23 V30 H9 Z', ink, 1.4)
    paint(gold, 'M10 28 H22 V29.3 H10 Z')
    glint(16, 18.2, 2.2)
    glint(6, 13, 2.6)
    glint(26.5, 20, 2.4)
  }

  function book() {
    // An open picture book: a slime on the left page, the words about it on the right one.
    paint(wine, 'M1 8 L15 10 H17 L31 8 V27 L18 29 H14 L1 27Z', ink, 1.6)
    paint(ruby, 'M2 23 L14 26 H18 L30 23 V25 L18 28 H14 L2 25Z')
    paint('#d4aa6a', 'M3 8 Q10 6 16 11 Q22 6 29 8 V25 Q22 22 16 27 Q10 22 3 25Z', ink)
    paint('#fff2cc', 'M3 6 Q10 3 16 8 V25 Q10 20 3 23Z', ink)
    paint('#f2d79a', 'M29 6 Q22 3 16 8 V25 Q22 20 29 23Z', ink)
    paint(light, 'M4 7 Q10 4.4 15 8.4 V11 Q10 7 4 9.4Z M28 7 Q24 5.4 20 6.6 V8.4 Q24 7.2 28 8.6Z')
    c.drawImage(slimes[0], 3.6, 7.8, 11.6, 11.2)
    paint(bronze, 'M19 11 Q23 9 27 10.4 V12 Q23 10.6 19 12.6Z M19 14.6 Q23 12.6 27 14 V15.6 Q23 14.2 19 16.2Z M19 18.2 Q21 17 24 17 V18.6 Q21 18.6 19 19.8Z')
    paint(ruby, 'M22 4.6 H26 V9 L24 7.4 22 9Z', ink, 0.9)
  }

  function purse() {
    // A clasp purse for the road, full enough for a coin to look out.
    oval(20, 9.5, 5.6, 5.6, bronze, ink)
    oval(20, 9, 5.2, 5.2, gold)
    oval(20, 9, 3.4, 3.4, lemon, bronze)
    paint(wine, 'M7 14 Q1 20 3 26 Q5 31 16 31 Q27 31 29 26 Q31 20 25 14Z', ink, 1.6)
    paint(ruby, 'M8 15 Q3 20 4.6 25 Q6 29 16 29 Q21 29 24 27.6 Q12 27 11 15Z')
    paint(rose, 'M8 17 Q5 20 5.6 24 Q7 25 7.6 23 Q7 20 10 16.6Z')
    paint(bronze, 'M5 12 H27 V16.4 H5Z', ink, 1.5)
    paint(gold, 'M6 12.6 H26 V15.8 H6Z')
    paint(lemon, 'M6 12.6 H26 V13.9 H6Z')
    oval(13.4, 10.6, 2.7, 2.7, gold, ink)
    oval(18.6, 10.6, 2.7, 2.7, gold, ink)
    oval(12.9, 10, 1.1, 1.1, light)
    oval(18.1, 10, 1.1, 1.1, light)
    paint(gold, 'M16 18.4 L17.6 21.6 21 22 18.6 24.4 19.2 27.8 16 26.2 12.8 27.8 13.4 24.4 11 22 14.4 21.6Z', ink, 1)
    paint(lemon, 'M16 19.6 L16.8 22.2 16 25 13.6 26.4 14.2 24 12.4 22.6 15 22.2Z')
    glint(25, 8, 2.8)
    glint(6, 28.4, 2.2)
  }

  function diary() {
    // A closed diary with a slime on the cover, held shut by a strap.
    paint(ink, 'M6 3 H26 Q28 3 28 5 V29 H6 Q4 29 4 27 V5 Q4 3 6 3Z', ink, 2)
    paint('#f2d79a', 'M7 24 H27 V28 H7Z')
    paint('#fff2cc', 'M7 24.4 H27 V25.6 H7Z M7 26.6 H27 V27.4 H7Z')
    paint(teal, 'M6 3 H26 Q28 3 28 5 V24 H8 Q6 24 5 26 V5 Q5 3 6 3Z')
    paint('#0ac29a', 'M9 4 H26 Q27 4 27 5 V22.6 H9Z')
    paint(mint, 'M9 4 H26 V5.2 H10.2 V20 H9Z')
    paint('#056352', 'M5 5 Q5 3.4 6.4 3.4 H8 V24 Q6 24 5 25.6Z')
    paint(gold, 'M22.6 4 H27 V8.4Z M22.6 22.6 H27 V18.2Z', ink, 0.9)
    paint('#fff2cc', 'M11 7 H23 V19 H11Z', bronze)
    c.drawImage(slimes[0], 11.6, 7.2, 10.8, 10.6)
    paint(wine, 'M13.4 22 H17.4 V31 L15.4 29 13.4 31Z', ink, 1)
    paint(ruby, 'M14 22 H16 V29 L15.4 28.4 14 29.6Z')
    glint(26, 11.6, 2.2)
    glint(6.4, 7, 2.2)
  }

  function letter() {
    // A letter that has been kept for a long time, still sealed.
    c.translate(16, 17)
    c.rotate(-0.12)
    c.translate(-16, -17)
    paint('#d4aa6a', 'M2 8 H30 V28 H2Z', ink, 1.7)
    paint('#fff2cc', 'M3 9 H29 V27 H3Z')
    paint('#f2d79a', 'M3 27 L13 17 H19 L29 27Z')
    paint('#e2bd80', 'M3 27 L13 17 14 18 5 27Z M29 27 L19 17 18 18 27 27Z')
    paint(light, 'M2.6 8.6 H29.4 L16 20Z', ink, 1.3)
    paint('#fff2cc', 'M6 9.4 H26 L16 18Z')
    paint(gold, 'M3 9 H4.4 V27 H3Z M27.6 9 H29 V27 H27.6Z')
    oval(16, 18.4, 5.4, 5.4, wine, ink)
    oval(16, 18, 4.6, 4.6, ruby)
    paint(rose, 'M12.4 17 Q13.6 14 17 14 Q14.4 15.2 13.6 18Z')
    paint(lemon, 'M16 14.8 L17 17 19.2 17.2 17.6 18.8 18 21.2 16 20 14 21.2 14.4 18.8 12.8 17.2 15 17Z', wine, 0.7)
    glint(27, 7, 3.2)
    glint(5, 26, 2.4)
  }

  function spring() {
    // A slime pops out of a golden fountain.
    paint(bronze, 'M12 23 H20 L21 28 H11Z', ink, 1.5)
    paint(gold, 'M13 24 H16 V28 H12.4Z')
    paint(bronze, 'M7 27.5 H25 V31 H7Z', ink, 1.5)
    paint(gold, 'M8 28 H24 V30 H8Z')
    paint(lemon, 'M8 28 H18 V29 H8Z')
    paint('#3a6fe0', 'M2 15 A14 4.6 0 0 1 30 15 Q23 19 16 19 Q9 19 2 15Z', ink, 1.5)
    paint(sky, 'M4.4 14.6 A11.6 3.4 0 0 1 27.6 14.6 Q22 12.8 16 12.8 Q10 12.8 4.4 14.6Z')
    c.drawImage(slimes[0], 7, 1, 18, 17)
    paint('#3a6fe0', 'M4 15.6 Q7 17.4 9.4 16.4 Q12.4 18.6 16 17.2 Q19.6 18.6 22.6 16.4 Q25 17.4 28 15.6 L25 20 H7Z')
    paint(sky, 'M4.6 15.8 Q7 17.2 9.4 16.2 Q12.4 18.4 16 17 Q19.6 18.4 22.6 16.2 Q25 17.2 27.4 15.8 Q25 18.4 22.6 17.6 Q19.6 19.8 16 18.4 Q12.4 19.8 9.4 17.6 Q7 18.4 4.6 15.8Z')
    paint(bronze, 'M1.6 15.4 Q16 23 30.4 15.4 Q30 24.6 20 25.4 H12 Q2 24.6 1.6 15.4Z', ink, 1.6)
    paint(gold, 'M2.6 17 Q15 23 26 19.4 Q23 24 18 24.4 H12.4 Q4 23.6 2.6 17Z')
    paint(lemon, 'M2.4 16.6 Q9 20.4 17 20.6 V21.8 Q8 21.6 3 18.4Z')
    paint(wine, 'M16 20.4 L18.6 22.6 16 25 13.4 22.6Z', ink, 0.9)
    paint(ruby, 'M16 21 L17.6 22.4 14.4 22.4Z')
    for (const [x, y, r] of [[4, 8, 1.7], [28, 7, 1.9], [6.6, 3.4, 1.2], [25.4, 2.6, 1.1]]) paint(sky, `M${x} ${y - 1.8 * r} Q${x + 1.5 * r} ${y} ${x} ${y + r} Q${x - 1.5 * r} ${y} ${x} ${y - 1.8 * r}Z`, ink, 0.8)
    glint(5.6, 19, 2.4)
    glint(26.6, 12.4, 2.6)
  }

  return [flag, moon, hammer, twins, bell, coin, key, map, watch, lantern, book, purse, diary, letter, spring].map(draw => {
    c.clearRect(0, 0, 32, 32)
    c.save()
    c.translate(0.5, 0.5)
    c.scale(31 / 32, 31 / 32)
    draw()
    c.restore()
    const icon = document.createElement('canvas')
    icon.width = icon.height = 48
    const ctx = icon.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(sheet, 0, 0, 48, 48)
    return icon
  })
}
