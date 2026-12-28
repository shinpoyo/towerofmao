import type { Game } from './game.ts'
import { goalAmount, goalAt, goalDone } from './goals.ts'
import type { Place, Prize } from './goals.ts'
import { el, setText } from './menu.ts'
import { fmt } from './rules.ts'
import type { Options } from './save.ts'
import { STONE, hydrateImages, icon } from './sprites.ts'
import type { Art } from './sprites.ts'

const PRIZES: Record<Prize, { art: number, name: string }> = {
  gold: { art: 6, name: 'ゴールド' },
  gem: { art: 7, name: '魔晶石' },
  chest: { art: 2, name: '宝箱' },
  stone: { art: STONE, name: '進化の石' },
}
const EASE = 'cubic-bezier(.23,1,.32,1)'

// The current goal, right above the summon button. A tap collects its reward, or leads to where it can be met.
export class Quest {
  readonly chip = el('quest')
  private game: () => Game
  private art: Art
  private options: Options
  private shown = ''

  constructor(game: () => Game, art: Art, options: Options, lead: (place: Place) => void) {
    this.game = game
    this.art = art
    this.options = options
    this.chip.onclick = () => {
      if (this.game().claim()) this.update()
      else lead(goalAt(this.game().s.goal).place)
    }
  }

  update() {
    const s = this.game().s
    this.chip.hidden = s.summit
    if (s.summit) return
    const goal = goalAt(s.goal), done = goalDone(s), ready = done >= goal.need
    const prize = PRIZES[goal.prize], amount = goalAmount(s)
    const key = [s.goal, ready, amount].join()
    if (this.shown !== key) {
      const next = this.shown && !this.shown.startsWith(s.goal + ',')
      this.shown = key
      this.chip.classList.toggle('ready', ready)
      setText(el('quest-text'), goal.text)
      el('quest-prize').innerHTML = `${icon(prize.art)}<b>${fmt(amount)}</b>`
      hydrateImages(this.chip, this.art)
      if (next && this.options.motion) {
        this.chip.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 230, easing: EASE })
      }
    }
    const count = ready ? '受け取る' : `${fmt(done)}/${fmt(goal.need)}`
    setText(el('quest-count'), count)
    el('quest-fill').style.transform = `scaleX(${(done / goal.need).toFixed(3)})`
    const label = `目標　${goal.text}　${count}　報酬 ${prize.name} ${fmt(amount)}`
    if (this.chip.getAttribute('aria-label') !== label) this.chip.setAttribute('aria-label', label)
  }

  // The reward rises from the chip while the next goal takes its place.
  celebrate(prize: Prize, amount: number) {
    const gain = el('quest-gain')
    gain.innerHTML = `${icon(PRIZES[prize].art)}<b>+${fmt(amount)}</b>`
    hydrateImages(gain, this.art)
    const rise = this.options.motion ? 'translateY(-46px)' : 'none'
    gain.animate([
      { opacity: 1, transform: 'none' }, { opacity: 1, transform: rise, offset: 0.55 }, { opacity: 0, transform: rise },
    ], { duration: 1100, easing: EASE })
  }
}
