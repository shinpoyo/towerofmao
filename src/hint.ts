import { el } from './menu.ts'

// How long a mouse rests on a control before the card appears, and how long a finger stays on it to ask, in milliseconds.
const REST = 160
const PRESS = 420
// How long the card stays once nothing keeps it open.
const LINGER = 4000

interface Topic {
  node: HTMLElement
  tell: () => string
}

// A card above the controls says what one of them does. A mouse that rests on a control brings it up, and so do the
// keyboard focus and a finger that stays. Screen readers find the same words in the label of the control.
export class Hint {
  // Whether the last touch was a question. Some browsers send a click after it all the same, which is no order then.
  asked = false
  private card = el('hint')
  private topics = new Map<HTMLElement, Topic>()
  private topic: Topic | null = null
  private text = ''
  private timer = 0
  private closed = -Infinity

  constructor() {
    document.addEventListener('pointerdown', e => {
      const at = e.target as Node
      if (this.topic && !this.topic.node.contains(at) && !this.card.contains(at)) this.close()
    }, true)
    // A tap on the card puts it away, and does not reach the goal or the tower behind it.
    this.card.addEventListener('click', () => this.close())
    document.addEventListener('keydown', e => { if (e.key === 'Escape') this.close() })
  }

  attach(node: HTMLElement, tell: () => string, rest = REST) {
    const topic = { node, tell }
    const touch = (e: PointerEvent) => e.pointerType === 'touch'
    let busy = false
    this.topics.set(node, topic)
    node.addEventListener('pointerenter', e => {
      if (touch(e) || busy) return
      // The way from one control to the next needs no second wait.
      this.wait(() => this.open(topic), performance.now() - this.closed < 300 ? 0 : rest)
    })
    node.addEventListener('pointerleave', e => { if (!touch(e)) this.close() })
    if (!(node instanceof HTMLButtonElement)) {
      // A part of a button. Whoever presses it has no question, until the mouse has been elsewhere.
      node.addEventListener('pointerdown', () => {
        busy = true
        this.close()
      })
      node.closest('button')!.addEventListener('pointerleave', () => { busy = false })
      return
    }
    node.addEventListener('focus', () => { if (node.matches(':focus-visible')) this.open(topic) })
    node.addEventListener('blur', () => { if (this.topic === topic) this.close() })
    let x = 0, y = 0
    node.addEventListener('pointerdown', e => {
      this.asked = false
      if (!touch(e)) return
      x = e.clientX
      y = e.clientY
      this.wait(() => {
        this.asked = true
        this.open(topic)
      }, PRESS)
    })
    node.addEventListener('pointermove', e => {
      if (touch(e) && !this.asked && Math.hypot(e.clientX - x, e.clientY - y) > 10) clearTimeout(this.timer)
    })
    for (const end of ['pointerup', 'pointercancel'] as const) {
      node.addEventListener(end, e => { if (touch(e)) this.wait(() => this.close(), LINGER) })
    }
    node.addEventListener('contextmenu', e => e.preventDefault())
  }

  // Brings up the card of a control for a moment, without anybody pointing at it.
  tell(node: HTMLElement) {
    this.open(this.topics.get(node)!)
    this.wait(() => this.close(), LINGER)
  }

  private wait(then: () => void, time: number) {
    clearTimeout(this.timer)
    this.timer = window.setTimeout(then, time)
  }

  private open(topic: Topic) {
    clearTimeout(this.timer)
    this.topic = topic
    this.card.hidden = false
    this.update()
  }

  close() {
    clearTimeout(this.timer)
    if (!this.topic) return
    this.topic = null
    this.text = ''
    this.card.hidden = true
    this.closed = performance.now()
  }

  // The numbers and the seconds in an open card keep up with the game.
  update() {
    const text = this.topic?.tell()
    if (!this.topic || text === this.text) return
    const { card, topic: { node } } = this
    this.text = card.innerHTML = text!
    // The card points at its control and never sticks out of the row of controls.
    const row = card.offsetParent!.getBoundingClientRect(), box = node.getBoundingClientRect()
    const middle = box.left + box.width / 2 - row.left
    const left = Math.max(0, Math.min(row.width - card.offsetWidth, middle - card.offsetWidth / 2))
    // Messages keep clear of the card, however tall it is.
    document.body.style.setProperty('--card', card.offsetHeight + 'px')
    card.style.left = left + 'px'
    card.style.setProperty('--tip', middle - left + 'px')
  }
}
