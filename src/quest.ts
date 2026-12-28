import type { Game } from './game.ts'
import { guided, tasks } from './goals.ts'
import type { Place, Prize, Task } from './goals.ts'
import { PRIZES, el, prizeTag, setText } from './menu.ts'
import { fmt } from './rules.ts'
import type { Options } from './save.ts'
import { hydrateImages } from './sprites.ts'
import type { Art } from './sprites.ts'

const EASE = 'cubic-bezier(.23,1,.32,1)'

// The current goal or quest of the day, right above the summon button. A tap collects its reward, or leads to where it
// can be met. Once everything is collected the tower has the place for itself.
export class Quest {
  readonly chip = el('quest')
  private game: () => Game
  private art: Art
  private options: Options
  private task?: Task
  private shown = { id: '', look: '' }

  constructor(game: () => Game, art: Art, options: Options, lead: (place: Place) => void) {
    this.game = game
    this.art = art
    this.options = options
    this.chip.onclick = () => {
      if (!this.task) return
      const task = this.game().claim(this.task.slot)
      if (task) this.rise(this.chip, task.prize, task.amount)
      else lead(this.task.place)
    }
  }

  update() {
    const s = this.game().s, list = s.summit ? [] : tasks(s), first = guided(s)
    const task = this.task = list.find(t => t.state === 'ready') ?? list.find(t => t.state === 'open')
    this.chip.hidden = !task
    if (!task) {
      this.shown = { id: '', look: '' }
      return
    }
    const ready = task.state === 'ready'
    const id = first ? 'goal' + s.goal : s.day + '/' + task.slot
    const look = [id, ready, task.amount, ...list.map(t => t.state)].join()
    if (this.shown.look !== look) {
      const next = this.shown.id && this.shown.id !== id
      this.shown = { id, look }
      this.chip.classList.toggle('ready', ready)
      setText(el('quest-text'), task.text)
      // One mark for each quest of the day: collected, in sight here, or still to come.
      el('quest-pips').innerHTML = first ? '' : list.map(t => `<i class="${t.state === 'paid' ? 'paid' : t === task ? 'now' : ''}"></i>`).join('')
      el('quest-prize').innerHTML = prizeTag(task.prize, task.amount)
      hydrateImages(this.chip, this.art)
      if (next && this.options.motion) {
        this.chip.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 230, easing: EASE })
      }
    }
    const count = ready ? '受け取る' : `${fmt(task.done)}/${fmt(task.need)}`
    setText(el('quest-count'), count)
    el('quest-fill').style.transform = `scaleX(${(task.done / task.need).toFixed(3)})`
    const label = `${first ? '目標' : 'デイリー'}　${task.text}　${count}　報酬 ${PRIZES[task.prize].name} ${fmt(task.amount)}`
    if (this.chip.getAttribute('aria-label') !== label) this.chip.setAttribute('aria-label', label)
  }

  // A reward rises from where it was collected, while the next goal takes its place.
  rise(from: Element, prize: Prize, amount: number) {
    const gain = el('gain'), box = from.getBoundingClientRect()
    gain.innerHTML = prizeTag(prize, amount, '+')
    hydrateImages(gain, this.art)
    const half = gain.offsetWidth / 2
    gain.style.left = Math.max(half + 4, Math.min(innerWidth - half - 4, box.left + box.width / 2)) + 'px'
    gain.style.top = box.top - 5 + 'px'
    const at = (y: number) => `translate(-50%,-100%) translateY(${this.options.motion ? y : 0}px)`
    gain.animate([
      { opacity: 1, transform: at(0), easing: EASE }, { opacity: 1, transform: at(-46), offset: 0.65 }, { opacity: 0, transform: at(-46) },
    ], 1100)
    this.update()
  }
}
