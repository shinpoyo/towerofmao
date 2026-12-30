import {
  BATCHES, BLESSINGS, FAMILIARS, MAGIC, MAGIC_ORDER, PAL_ORDER, PRESTIGE_FLOOR, RANKS, RELICS, STAGES, STAGE_COLORS, UNITS,
  batchName, blessingAmount, canBefriend, canEvolve, contractQuote, crossedMilestones, fmt,
  isKnownUnit, levelCap, magicStep, milestoneAt, newLife, nextHireable, nextMilestone, quote, rankProgress,
  rebirthGems, rebirthChests, relicFloor, relicRank, relicStatText, shopOrder, spawnPeriod,
  spellCost, spellFacts, spellQuote, unitCost, unitName, unitPower,
} from './rules.ts'
import type { Progress } from './rules.ts'
import type { Game } from './game.ts'
import { guided, tasks } from './goals.ts'
import type { Place, Prize } from './goals.ts'
import { TROPHIES, standing } from './trophies.ts'
import { BOOK, GEM, hydrateImages, icon, portrait, tinted } from './sprites.ts'
import type { Art } from './sprites.ts'

export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const svg = (id: string) => `<svg aria-hidden="true"><use href="#${id}"/></svg>`
export function setText(node: Element, value: string | number) {
  if (node.textContent !== String(value)) node.textContent = String(value)
}
export function setAmount(node: Element, formatted: string) {
  if (node.textContent === formatted) return
  const unit = formatted.slice(-1)
  if (/\p{Script=Han}/u.test(unit)) {
    const label = document.createElement('small')
    label.className = 'magnitude'
    label.textContent = unit
    node.replaceChildren(formatted.slice(0, -1), label)
  } else node.textContent = formatted
}
// The same as markup, wherever the unit stands.
export const amountTag = (formatted: string) => formatted.replace(/[\p{Script=Han}\p{Script=Hiragana}]+/gu, '<small class="magnitude">$&</small>')
function set(node: Element, name: string, value: string | number | boolean) {
  if (node.getAttribute(name) !== String(value)) node.setAttribute(name, String(value))
}

export const PRIZES: Record<Prize, { art: number, name: string }> = {
  gold: { art: 6, name: 'ゴールド' },
  gem: { art: GEM, name: '魔晶石' },
  chest: { art: 2, name: '宝箱' },
}
export const prizeTag = (prize: Prize, amount: number, sign = '') => `${icon(PRIZES[prize].art)}<b>${sign}${fmt(amount)}</b>`

function buy(action: string, i: number, gem = false) {
  return `<button class="buy" data-${action}="${i}">
    <span class="verb"></span><span class="price">${icon(gem ? GEM : 6)}<b></b></span>
  </button>`
}
// The name of a unit with its stage of evolution, in the colour that it also wears in the tower.
export function stagedName(name: string, stage: number) {
  return name + (stage ? `<em class="stage" style="color:${STAGE_COLORS[Math.min(STAGES, stage)]}">+${stage}</em>` : '')
}
// The attributes that give a part of the page the colour of a relic's rank, and the name of the rank as a label.
export const ranked = (i: number, style = '') => `data-rank="${relicRank(i)}" style="--tint:${RANKS[relicRank(i)].color}${style}"`
export const rankTag = (i: number) => `<small class="rarity">${RANKS[relicRank(i)].name}</small>`
// Buttons that choose how much one press buys. They refer to a size by its place in BATCHES.
function batchButtons(kind: 'batch' | 'contract', label: string, sizes: readonly number[] = BATCHES) {
  return `<div class="batches" aria-label="${label}">${sizes.map(n =>
    `<button data-${kind}="${BATCHES.indexOf(n)}">${batchName(n)}</button>`).join('')}</div>`
}
// Spells grow too dear for a hundred levels at once.
const SPELL_BATCHES = BATCHES.filter(n => n !== 100)

function title(name: string) {
  return `<span class="title">${name}<span class="level">Lv.<b></b></span></span>`
}
function cost(button: Element, verb: string, price: number, currency: number, name: string, gem = false) {
  const amount = fmt(price)
  const priceLabel = button.querySelector<HTMLElement>('.price')!
  set(button, 'aria-disabled', !price || price > currency)
  set(button, 'aria-label', `${name} ${verb} ${price ? amount + (gem ? '魔晶石' : 'ゴールド') : ''}`)
  setText(button.querySelector('.verb')!, verb)
  setAmount(priceLabel.querySelector('b')!, amount)
  priceLabel.hidden = !price
  priceLabel.classList.toggle('large', amount.length > 6)
}

// An effect with its strength now and after the next purchase.
const step = '<span class="effect"></span><span class="step"><b class="now"></b><i>→</i><b class="next"></b></span>'
function showStep(row: Element, effect: string, now: string, next: string) {
  setText(row.querySelector('.effect')!, effect)
  setAmount(row.querySelector('.now')!, now)
  setAmount(row.querySelector('.next')!, next)
  row.querySelector('.step')!.classList.toggle('full', !next)
}

// The faces of the quests, in the order of QUESTS, and of the achievements.
const flying = `<svg class="wings" viewBox="0 0 34 18" shape-rendering="crispEdges" aria-hidden="true"><use href="#sky-wing"/><use href="#sky-wing" transform="translate(34 0) scale(-1 1)"/></svg>${icon(2)}`
const QUEST_FACES = [
  portrait(8), portrait(1), icon(0), portrait(12), portrait(12), tinted('golden', 8), icon(4), icon(1), flying,
]
const TROPHY_FACES: Record<string, string> = {
  floor: icon(8), kills: portrait(8), raids: portrait(12), golden: tinted('golden', 8), summons: portrait(1), colors: tinted('slime', 1),
  stages: portrait(2, 1), pacts: icon(29), lives: icon(3), gold: icon(5), skies: flying, goals: icon(27), book: icon(BOOK),
}

function taskRow(action: 'quest' | 'trophy', key: string | number, face: string, text: string) {
  return `<div class="row talent task">
    <figure class="face">${face}</figure>
    <div class="detail">${action === 'trophy' ? title(text) : `<span class="title">${text}</span>`}<span class="meter"><i></i><span class="num"></span></span></div>
    <button class="buy" data-${action}="${key}"><span class="verb"></span><span class="price"></span></button>
  </div>`
}

// The stylesheet decides which arrangement fits the screen. Only `sheet` lets the menu slide out of view.
export type Layout = 'wide' | 'sheet' | 'split'

interface Hooks {
  notify: (text: string) => void
  inspect: (i: number) => void
  rebirth: () => void
  companions: () => void
  evolve: () => void
  chest: () => void
  book: () => void
  lead: (place: Place) => void
  // Shows a reward that has just been collected with this button.
  reward: (from: Element, prize: Prize, amount: number) => void
  click: () => void
  autoChanged: () => void
  folded: (closed: boolean) => void
  // The sheet hangs this many pixels below its place while a finger pulls it.
  pulled: (offset: number) => void
}

const TABS = 5
const RECORDS = 4

export class Menu {
  tab = 0
  // How much one press buys: in the army, among the spells and among the contracts.
  private batch = [1, 1]
  private contractBatch = 1
  layout: Layout = 'wide'
  folded: boolean
  private game: () => Game
  private art: Art
  private hooks: Hooks
  private rows = el('rows')
  private tools = el('tools')
  private roster: HTMLElement[] = []
  private offsets = Array<number>(TABS).fill(0)
  // Which list the last tab shows, and the day that it was made for.
  private list: 'quests' | 'trophies' = 'quests'
  private made = ''
  private seen = new Set<string>()
  private holding = 0
  private ordered = false

  constructor(game: () => Game, art: Art, folded: boolean, hooks: Hooks) {
    this.game = game
    this.art = art
    this.folded = folded
    this.hooks = hooks
    for (const tab of document.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      tab.addEventListener('click', () => {
        const index = Number(tab.dataset.tab)
        this.hooks.click()
        if (this.layout === 'sheet' && index === this.tab && !this.folded) this.fold()
        else this.show(index)
      })
      tab.addEventListener('keydown', e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
        e.preventDefault()
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS - 1 : (this.tab + (e.key === 'ArrowLeft' ? TABS - 1 : 1)) % TABS
        this.open(next)
        el('tab-' + next).focus()
      })
    }
    this.tools.addEventListener('click', e => {
      if ((e.target as Element).closest('#companions')) {
        this.meet()
        return
      }
      if ((e.target as Element).closest('#evolution')) {
        this.hooks.click()
        this.hooks.evolve()
        return
      }
      if ((e.target as Element).closest('#book')) {
        this.hooks.click()
        this.hooks.book()
        return
      }
      const list = (e.target as Element).closest<HTMLElement>('[data-list]')?.dataset.list
      if (list) {
        this.hooks.click()
        this.list = list as typeof this.list
        this.rows.scrollTop = 0
        this.open(RECORDS)
        return
      }
      if ((e.target as Element).closest('#next-ally')) {
        this.hooks.click()
        this.findAlly()
        return
      }
      if ((e.target as Element).closest('#auto-train')) {
        if (this.game().toggleAutomation()) {
          this.hooks.click()
          this.update()
          this.hooks.autoChanged()
        }
        return
      }
      const target = (e.target as Element).closest<HTMLButtonElement>('[data-batch]')
      if (!target) return
      this.batch[this.tab] = BATCHES[Number(target.dataset.batch)]
      this.hooks.click()
      this.update()
    })
    this.rows.addEventListener('click', e => this.select(e))
    this.rows.addEventListener('pointerdown', e => this.hold(e))
    this.rows.addEventListener('pointermove', e => {
      const under = this.holding && document.elementFromPoint(e.clientX, e.clientY)
      if (this.holding && !(under && under.closest('.buy'))) this.letGo()
    })
    this.rows.addEventListener('contextmenu', e => { if ((e.target as Element).closest('.buy')) e.preventDefault() })
    for (const end of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(end, () => this.letGo())
    this.rows.addEventListener('scroll', () => this.showMore(), { passive: true })
    new ResizeObserver(() => this.showMore()).observe(this.rows)
    el('fold').addEventListener('click', () => {
      this.hooks.click()
      this.fold()
      el('tab-' + this.tab).focus({ preventScroll: true })
    })
    this.pull(document.querySelector<HTMLElement>('.toolbar')!)
    this.open(0)
  }

  // The bar on top of the sheet follows the finger down. A flick or a third of the way closes the sheet.
  private pull(bar: HTMLElement) {
    const pane = el('pane'), controls = document.querySelector<HTMLElement>('.actions')!
    let finger = -1, from = 0, offset = 0, height = 0, dragged = false
    let trail: { time: number, y: number }[] = []
    const place = (transition: string, transforms: string[]) => [pane, controls].forEach((node, i) => {
      node.style.transition = transition
      node.style.transform = transforms[i]
    })
    bar.addEventListener('pointerdown', e => {
      if (!e.isPrimary) return
      dragged = false
      if (this.layout !== 'sheet' || this.folded || e.button !== 0) return
      finger = e.pointerId
      from = e.clientY
      offset = 0
      trail = [{ time: e.timeStamp, y: e.clientY }]
    })
    bar.addEventListener('pointermove', e => {
      if (e.pointerId !== finger) return
      trail.push({ time: e.timeStamp, y: e.clientY })
      while (trail.length > 2 && e.timeStamp - trail[0].time > 80) trail.shift()
      if (!dragged) {
        if (Math.abs(e.clientY - from) < 8) return
        dragged = true
        from = e.clientY
        height = pane.offsetHeight
        bar.setPointerCapture(finger)
      }
      offset = Math.max(0, e.clientY - from)
      place('none', [`translateY(${offset}px)`, `translateY(${offset - height}px)`])
      this.hooks.pulled(offset)
    })
    const release = (e: PointerEvent) => {
      if (e.pointerId !== finger) return
      finger = -1
      if (!dragged) return
      // What counts is how the finger leaves: a flick closes at any distance, one on its way back up never does.
      const speed = (e.clientY - trail[0].y) / Math.max(16, e.timeStamp - trail[0].time)
      place('', ['', ''])
      if (e.type === 'pointerup' && offset > 0 && (speed > 0.3 || offset > height / 3 && speed > -0.3)) this.fold()
      else this.hooks.pulled(0)
    }
    bar.addEventListener('pointerup', release)
    bar.addEventListener('pointercancel', release)
    // Letting go over a button is not a press.
    bar.addEventListener('click', e => {
      if (dragged && e.detail > 0) e.stopPropagation()
      dragged = false
    }, true)
  }

  // On phones the roster lives in a sheet. Everywhere else it stays in view, whatever was last chosen on a phone.
  arrange() {
    this.layout = getComputedStyle(document.documentElement).getPropertyValue('--layout').trim() as Layout
    this.reveal()
  }

  get shown() {
    return this.layout !== 'sheet' || !this.folded
  }

  // Opens a tab, and the sheet with it.
  show(index: number) {
    const closed = this.folded
    this.folded = false
    if (index === RECORDS) this.findReady()
    this.open(index)
    if (closed) this.hooks.folded(false)
  }

  // Shows the companions. Whoever could be unlocked has been seen then, and no longer marks the button.
  meet() {
    const s = this.game().s
    for (const i of PAL_ORDER) if (canBefriend(s, i)) this.seen.add('pal' + i)
    this.hooks.click()
    this.hooks.companions()
  }

  // Scrolls the open list to the next ally for hire, and to the contracts.
  findAlly() {
    const s = this.game().s
    const next = nextHireable(s)
    const row = this.roster.find(r => Number(r.dataset.unitIndex) === next)
      ?? this.roster.find(r => !s.levels[Number(r.dataset.unitIndex)])
    this.rows.scrollTo({ top: row ? row.offsetTop : 0 })
  }

  findPact() {
    this.rows.scrollTo({ top: this.rows.querySelector<HTMLElement>('.contracts')!.offsetTop })
  }

  // The last tab opens with the list in which something waits to be collected.
  private findReady() {
    const s = this.game().s
    const quests = tasks(s).some(t => t.state === 'ready'), trophies = TROPHIES.some(t => standing(s, t).state === 'ready')
    if (quests !== trophies) this.list = quests ? 'quests' : 'trophies'
  }

  private fold() {
    if (this.folded) return
    this.letGo()
    this.folded = true
    this.reveal()
    this.hooks.folded(true)
  }

  private reveal() {
    document.body.classList.toggle('folded', this.folded)
    el('pane').inert = !this.shown
    for (let i = 0; i < TABS; i++) {
      if (this.layout === 'sheet') set(el('tab-' + i), 'aria-expanded', this.shown && i === this.tab)
      else el('tab-' + i).removeAttribute('aria-expanded')
    }
  }

  private showMore() {
    el('more').hidden = this.rows.scrollTop + this.rows.clientHeight + 6 >= this.rows.scrollHeight
  }

  // Only the first successful purchase of a hold gives the number a little kick.
  private markLevel(button: HTMLElement) {
    if (document.body.classList.contains('reduced')) return
    const label = button.closest('.row')?.querySelector('.level')
    if (!label || label.getAnimations().length) return
    label.animate([{ transform: 'translateY(-2px) scale(1.12)' }, { transform: 'none' }],
      { duration: 180, easing: 'cubic-bezier(.23,1,.32,1)' })
  }

  // Buys levels of a unit or a spell. Returns whether holding the button should go on to the next ones.
  private order(button: HTMLElement, quiet = false) {
    const { train, learn } = button.dataset
    const game = this.game(), s = game.s
    const i = Number(train ?? learn)
    if (train !== undefined && !isKnownUnit(s, i)) return false
    const joining = train !== undefined && !s.levels[i]
    if (train !== undefined ? game.train(i, this.batch[0]) : game.learn(i, this.batch[1])) {
      if (!quiet) this.markLevel(button)
      return !joining
    }
    const { price } = train !== undefined ? quote(s, i, this.batch[0]) : spellQuote(s, i, this.batch[1])
    if (!quiet) this.hooks.notify(price ? 'ゴールドが足りません' : '最高レベルです')
    return price > 0
  }

  // A held button keeps buying as long as the gold lasts, and stops once a new ally has joined.
  private hold(e: PointerEvent) {
    this.letGo()
    this.ordered = false
    const button = (e.target as Element).closest<HTMLElement>('[data-train],[data-learn]')
    if (!button || !e.isPrimary || e.button !== 0) return
    const repeat = () => {
      const more = this.order(button, this.ordered)
      this.ordered = true
      this.update()
      this.holding = more ? window.setTimeout(repeat, 90) : 0
    }
    this.holding = window.setTimeout(repeat, 420)
  }

  private letGo() {
    clearTimeout(this.holding)
    this.holding = 0
  }

  private select(e: MouseEvent) {
    const node = (e.target as Element).closest('button')
    if (!node) return
    // The click at the end of a hold is not another order. A keyboard click has no pointer and no detail.
    if (this.ordered && e.detail > 0) {
      this.ordered = false
      return
    }
    const d = node.dataset
    const game = this.game()
    const s = game.s
    if (d.inspect !== undefined) {
      const i = Number(d.inspect)
      if (isKnownUnit(s, i)) {
        this.hooks.click()
        this.hooks.inspect(i)
      }
    } else if (d.train !== undefined || d.learn !== undefined) {
      this.order(node)
    } else if (d.contract !== undefined) {
      this.hooks.click()
      this.contractBatch = BATCHES[Number(d.contract)]
    } else if (d.bless !== undefined) {
      const i = Number(d.bless)
      const { price } = contractQuote(s, i, this.contractBatch)
      if (game.bless(i, this.contractBatch)) this.markLevel(node)
      else this.hooks.notify(price ? '魔晶石が足りません' : '最高レベルです')
    } else if (d.quest !== undefined) {
      const task = game.claim(Number(d.quest))
      if (task) this.hooks.reward(node, task.prize, task.amount)
      else {
        const { state, place } = tasks(s)[Number(d.quest)]
        if (state === 'open') this.hooks.lead(place)
      }
    } else if (d.trophy !== undefined) {
      const gems = game.collect(d.trophy)
      if (gems) this.hooks.reward(node, 'gem', gems)
    } else if (d.openChest !== undefined) {
      this.hooks.click()
      this.hooks.chest()
    } else if (d.reset !== undefined) {
      if (rebirthGems(s)) this.hooks.rebirth()
      else this.hooks.notify(`${PRESTIGE_FLOOR}階を突破すると転生できます`)
    }
    this.update()
  }

  // A new adventure starts every list from the top again.
  restart() {
    this.seen.clear()
    this.batch = [1, 1]
    this.contractBatch = 1
    this.open(0)
    this.offsets.fill(0)
    this.rows.scrollTop = 0
  }

  open(index: number) {
    this.letGo()
    this.offsets[this.tab] = this.rows.scrollTop
    this.tab = index
    for (let i = 0; i < TABS; i++) {
      const tab = el('tab-' + i)
      set(tab, 'aria-selected', index === i)
      tab.tabIndex = index === i ? 0 : -1
      if (i === index) tab.querySelector('i')?.setAttribute('hidden', '')
    }
    set(el('pane'), 'aria-labelledby', 'tab-' + index)
    if (index === 0) {
      const s = this.game().s
      const choice = s.rebirths ? '<button id="auto-train" aria-label="自動強化" title="10秒ごとに所持金の半分まで自動で強化">自動強化 <b></b></button>'
        : `<button id="next-ally" aria-label="次に雇える仲間へ" title="未雇用の仲間へ移動">仲間 <span><em></em>体</span>${svg('chevron')}</button>`
      this.tools.innerHTML = choice + batchButtons('batch', 'まとめて強化')
      this.rows.innerHTML = shopOrder().map(i => this.armyRow(s, i)).join('')
      set(this.rows, 'aria-label', 'スライムと仲間の強化')
    }
    if (index === 1) {
      this.tools.innerHTML = '<span>魔法の強化</span>' + batchButtons('batch', 'まとめて強化', SPELL_BATCHES)
      this.rows.innerHTML = MAGIC_ORDER.map(i => {
        const m = MAGIC[i]
        return `<div class="row talent" data-magic-index="${i}">
          <figure class="face">${icon(m.art)}</figure>
          <div class="detail">${title(m.name)}<span class="summary">${step}${i < 2 ? '<span class="timing"></span>' : ''}</span></div>
          ${buy('learn', i)}
        </div>`
      }).join('')
      set(this.rows, 'aria-label', '魔法の強化')
    }
    if (index === 2) {
      const s = this.game().s
      // Show this run's bonus first, then the rarest. Keep the order stable while scrolling.
      const order = [...RELICS.keys()].sort((a, b) => Number(b === s.glow) - Number(a === s.glow) ||
        relicRank(b) - relicRank(a) || relicFloor(b) - relicFloor(a))
      this.tools.innerHTML = '<span>秘宝 <em id="found"></em></span>'
      this.rows.innerHTML = `<div id="chest-banner" class="chest-banner" hidden>
          <figure class="face">${icon(2)}</figure>
          <div class="detail">
            <span class="title">未開封の宝箱 <span class="chest-qty">×<b id="chest-banner-count">0</b></span></span>
            <span class="summary">タップして開ける</span>
          </div>
          <button class="buy chest-cta" data-open-chest="1"><span class="verb">開ける</span></button>
        </div>` + order.map(i => `
        <div class="row extra" data-index="${i}" ${ranked(i)}>
          <figure class="face">${icon(RELICS[i].art)}</figure>
          <div class="detail"><span class="title"><span class="relic-name"></span><span class="level">Lv.<b></b></span><span class="glow-tag">この周 ×2</span>${rankTag(i)}</span>
          <span class="summary" data-relic="${i}"></span></div>
        </div>`).join('') +
        '<p id="relic-empty" class="tip" hidden>まだ秘宝を持っていません。</p>'
      set(this.rows, 'aria-label', '収集した秘宝')
    }
    if (index === 3) {
      this.tools.innerHTML = `<button id="evolution" aria-label="仲間を進化させる">${icon(GEM)}進化 <em id="gem-count"></em>${svg('chevron')}</button>
        <button id="companions" aria-label="相棒を選ぶ"><span id="travel-face"></span>相棒 <em id="pal-count"></em>${svg('chevron')}<i hidden></i></button>`
      this.rows.innerHTML = `<div class="rebirth">
        <div class="forecast">
          <span>転生 <b id="rebirth-count"></b>回</span>
          <span class="gain" id="chest-gain-wrap" title="宝箱">${icon(2)}<b id="chest-gain"></b></span>
          <span>開始 <b id="start-gold"></b>G</span>
        </div>
        <button class="raised wide" data-reset="1"></button>
        </div>
        <div class="contracts"><span>永久契約</span>${batchButtons('contract', 'まとめて契約')}</div>`
        + BLESSINGS.map((b, i) => `<div class="row talent">
          <figure class="face">${icon(b.art)}</figure>
          <div class="detail">${title(b.name)}<span class="summary">${step}</span></div>
          ${buy('bless', i, true)}
        </div>`).join('')
      set(this.rows, 'aria-label', '転生と相棒と永久契約')
    }
    if (index === RECORDS) this.openRecords()
    this.roster = [...this.rows.querySelectorAll<HTMLElement>('.row')]
    hydrateImages(this.tools, this.art)
    hydrateImages(this.rows, this.art)
    // Rows reach their final height with their text, so the old position only fits after that.
    this.update()
    this.rows.scrollTo({ top: this.offsets[index], behavior: 'instant' })
    this.showMore()
    this.reveal()
  }

  // During the first goals, which come one by one above the summon button, only the achievements are listed.
  private openRecords() {
    const s = this.game().s, first = guided(s)
    if (first) this.list = 'trophies'
    this.made = this.recordsKey(s)
    const choice = (list: string, name: string) => `<button data-list="${list}" aria-pressed="${this.list === list}">${name}<i hidden></i></button>`
    this.tools.innerHTML = `${first ? '<span>実績</span>' : `<div class="lists">${choice('quests', 'デイリー')}${choice('trophies', '実績')}</div>`}
      <button id="book">${icon(BOOK)}図鑑${svg('chevron')}<i hidden></i></button>`
    if (this.list === 'quests') {
      this.rows.innerHTML = tasks(s).map(t => taskRow('quest', t.slot, QUEST_FACES[s.daily[t.slot].id], t.text)).join('')
      set(this.rows, 'aria-label', '今日のデイリー')
    } else {
      // What can be collected comes first, and what is complete last. The order holds as long as the list is open.
      const rank = { ready: 0, open: 1, hidden: 1, done: 2 }
      const sorted = TROPHIES.map(t => ({ ...t, rank: rank[standing(s, t).state] })).sort((a, b) => a.rank - b.rank)
      this.rows.innerHTML = sorted.map(t => taskRow('trophy', t.key, TROPHY_FACES[t.key], t.text)).join('')
      set(this.rows, 'aria-label', '実績')
    }
  }

  private recordsKey(s: Progress) {
    return guided(s) ? 'first' : s.day + this.list
  }

  badge(index: number, on = true) {
    el('tab-' + index).querySelector('i')!.hidden = !on || index === this.tab && this.shown
  }

  private armyRow(s: Progress, i: number) {
    const u = UNITS[i]
    const known = isKnownUnit(s, i)
    const stage = s.evolved[i], name = unitName(s, i)
    const kind = i === 0 ? 'starter' : u.sprite === 0 ? 'lord' : ''
    if (!known) {
      return `<div data-unit-index="${i}" data-known="0" data-stage="0" class="row ${kind} unknown mystery">
        <button class="face" data-inspect="${i}" tabindex="-1" aria-label="正体不明の仲間">${portrait(u.sprite)}<span class="rank"><i></i></span></button>
        <button class="detail" data-inspect="${i}" aria-label="未発見の仲間">
          <span class="title">？？？</span>
        </button>
        <button class="buy" data-train="${i}" aria-disabled="true" aria-label="未発見の仲間">${svg('lock')}</button>
      </div>`
    }
    return `<div data-unit-index="${i}" data-known="1" data-stage="${stage}" class="row ${kind}">
      <button class="face" data-inspect="${i}" tabindex="-1" aria-label="${name}の能力">${portrait(u.sprite, stage)}<span class="rank"><i></i></span></button>
      <button class="detail" data-inspect="${i}" aria-label="${name}の詳細">
        ${title(stagedName(u.name, stage))}
        <span class="summary">${svg('sword')}<b class="num"></b>
          <span class="interval">${i ? svg('clock') + '<span class="num"></span>' : '<span class="mode">タップ召喚</span>'}</span>
        </span>
      </button>
      ${buy('train', i)}
    </div>`
  }

  // Marks a tab when the gold reaches something new there: an ally to hire or a spell to raise.
  private offers(s: Progress) {
    const next = nextHireable(s)
    const found = [
      next >= 0 && s.gold >= unitCost(next, 0, s) ? ['ally' + next] : [],
      MAGIC.flatMap((m, i) => s.magic[i] < m.cap && s.gold >= spellCost(s, i) ? [`spell${i}-${s.magic[i]}`] : []),
    ]
    found.forEach((names, tab) => {
      if (tab === this.tab && this.shown) for (const name of names) this.seen.add(name)
      this.badge(tab, names.some(name => !this.seen.has(name)))
    })
    this.badge(2, s.chests > 0)
    const quests = !guided(s) && tasks(s).some(t => t.state === 'ready'), trophies = TROPHIES.some(t => standing(s, t).state === 'ready')
    this.badge(RECORDS, quests || trophies)
    if (this.tab === RECORDS) {
      const marks = { quests, trophies }
      for (const button of this.tools.querySelectorAll<HTMLElement>('[data-list]')) {
        const list = button.dataset.list as typeof this.list
        button.querySelector('i')!.hidden = !marks[list] || list === this.list
      }
      el('book').querySelector('i')!.hidden = !s.news.length
    }
    // Gems ask for attention when more of them have arrived, not for as long as some are left.
    const wealth = 'gems' + s.gems, pals = PAL_ORDER.filter(i => canBefriend(s, i))
    if (this.tab === 3 && this.shown) this.seen.add(wealth)
    else if (!this.seen.has(wealth) && (pals.length || UNITS.some((_, i) => canEvolve(s, i)))) this.badge(3)
    if (this.tab === 3) el('companions').querySelector('i')!.hidden = pals.every(i => this.seen.has('pal' + i))
  }

  private markBatch(list: HTMLElement, kind: 'batch' | 'contract', size: number) {
    for (const node of list.querySelectorAll<HTMLElement>(`[data-${kind}]`)) {
      set(node, 'aria-pressed', BATCHES[Number(node.dataset[kind])] === size)
    }
  }

  private updateArmy(s: Progress) {
    const auto = this.tools.querySelector('#auto-train')
    if (auto) {
      set(auto, 'aria-pressed', s.autoTrain)
      setText(auto.querySelector('b')!, s.autoTrain ? 'ON' : 'OFF')
    } else setText(el('next-ally').querySelector('em')!, s.levels.filter(Boolean).length - 1)
    this.markBatch(this.tools, 'batch', this.batch[0])
    let mysteryShown = false
    this.roster.forEach((row, idx) => {
      const i = Number(row.dataset.unitIndex)
      const known = isKnownUnit(s, i)
      const revealed = (row.dataset.known === '1') !== known
      if (revealed || row.dataset.stage !== String(s.evolved[i])) {
        const temp = document.createElement('div')
        temp.innerHTML = this.armyRow(s, i)
        const nextRow = temp.firstElementChild as HTMLElement
        if (known && revealed) nextRow.classList.add('revealed-ally')
        row.replaceWith(nextRow)
        hydrateImages(nextRow, this.art)
        this.roster[idx] = row = nextRow
      }
      if (!known) {
        row.hidden = mysteryShown
        mysteryShown = true
        return
      }
      row.hidden = false
      const current = s.levels[i]
      const { price, amount } = quote(s, i, this.batch[0])
      const power = unitPower(s, i, current || 1)
      const desc = row.querySelector('.summary')!
      const hire = !current
      const breakNext = !hire ? milestoneAt(current + 1) : null
      const crossed = !hire && amount > 0 ? crossedMilestones(current, current + amount) : []
      const breakthrough = !!breakNext || crossed.length > 0
      row.classList.toggle('hire', hire)
      row.classList.toggle('breakthrough', breakthrough)
      setText(row.querySelector('.level b')!, current)
      setAmount(desc.querySelector('b')!, fmt(power))
      const interval = i ? spawnPeriod(s, i).toFixed(2).replace(/0$/, '') : ''
      if (i) setAmount(desc.querySelector('.interval .num')!, interval + '秒')
      const stats = i ? `攻撃力 ${fmt(power)}　${interval}秒ごとに出現` : `攻撃力 ${fmt(power)}　タップで召喚`
      const next = nextMilestone(current)
      const bonus = !next ? '' : `　Lv.${next.level}で攻撃力×${next.powerMult}倍（コスト×${next.costMult}倍）`
      row.querySelector<HTMLElement>('.rank i')!.style.transform = `scaleX(${!next ? 1 : rankProgress(current).toFixed(3)})`
      set(row.querySelector('.detail')!, 'title', stats + bonus)
      set(row.querySelector('.detail')!, 'aria-label', `${unitName(s, i)} Lv.${current}　${stats}${bonus}　詳細`)
      const verb = hire ? '雇用'
        : current >= levelCap(i) ? 'MAX'
        : amount === 1 && breakNext ? `突破 ×${breakNext.powerMult}`
        : amount > 1 && crossed.length ? `突破 +${amount}`
        : amount > 1 ? `強化 +${amount}` : '強化'
      cost(row.querySelector('.buy')!, verb, price, s.gold, unitName(s, i))
    })
  }

  private updateRecords(s: Progress) {
    // At midnight, and after the last of the first goals, there is another list.
    if (this.made !== this.recordsKey(s)) {
      this.open(RECORDS)
      return
    }
    const paint = (row: Element, have: number, need: number, share: number, state: string, prize: Prize, amount: number, open: string) => {
      const button = row.querySelector('.buy')!, price = button.querySelector<HTMLElement>('.price')!
      const name = row.querySelector('.title')!.firstChild!.textContent!, done = state === 'done' || state === 'paid'
      row.classList.toggle('ready', state === 'ready')
      row.classList.toggle('done', done)
      setText(row.querySelector('.meter span')!, `${fmt(have)}/${fmt(need)}`)
      row.querySelector<HTMLElement>('.meter i')!.style.transform = `scaleX(${share.toFixed(3)})`
      const verb = done ? '達成' : state === 'ready' ? '受け取る' : open
      set(button, 'aria-disabled', done || state === 'open' && !open)
      set(button, 'aria-label', `${name}　${fmt(have)}/${fmt(need)}　${done ? verb : `${verb}　報酬 ${PRIZES[prize].name} ${fmt(amount)}`}`)
      setText(button.querySelector('.verb')!, verb)
      price.hidden = done
      const tag = prize + amount
      if (price.dataset.prize !== tag) {
        price.dataset.prize = tag
        price.innerHTML = prizeTag(prize, amount)
        hydrateImages(price, this.art)
      }
    }
    if (this.list === 'quests') {
      tasks(s).forEach((t, i) => paint(this.roster[i], t.done, t.need, t.done / t.need, t.state, t.prize, t.amount, '挑戦'))
      return
    }
    for (const row of this.roster) {
      const key = row.querySelector<HTMLElement>('.buy')!.dataset.trophy
      const { have, need, share, state, gems, taken } = standing(s, TROPHIES.find(t => t.key === key)!)
      row.hidden = state === 'hidden'
      setText(row.querySelector('.level b')!, taken)
      paint(row, have, need, share, state, 'gem', gems, '')
    }
  }

  update() {
    const s = this.game().s
    this.offers(s)
    if (!this.shown) return
    switch (this.tab) {
      case 0: this.updateArmy(s); break
      case 1:
        this.markBatch(this.tools, 'batch', this.batch[1])
        this.roster.forEach(row => {
          const i = Number(row.dataset.magicIndex)
          const { price, amount } = spellQuote(s, i, this.batch[1])
          setText(row.querySelector('.level b')!, s.magic[i])
          const { effect, now, next } = magicStep(s, i, amount)
          showStep(row, effect, now, next)
          if (i < 2) {
            const { lasts, rests } = spellFacts(s, i)
            const timing = row.querySelector('.timing')!
            const key = lasts + '|' + rests
            if (timing.getAttribute('data-t') !== key) {
              timing.setAttribute('data-t', key)
              timing.innerHTML = `<span>持続 ${lasts}</span><span>再使用待ち ${rests}</span>`
            }
          }
          cost(row.querySelector('.buy')!, amount > 1 ? `強化 +${amount}` : amount ? '強化' : 'MAX', price, s.gold, MAGIC[i].name)
        })
        break
      case 2: {
        const found = s.relics.filter(Boolean).length
        setText(el('found'), `${found}種`)
        const banner = el('chest-banner')
        banner.hidden = s.chests <= 0
        if (!banner.hidden) setText(el('chest-banner-count'), fmt(s.chests))
        el('relic-empty').hidden = found > 0
        this.roster.forEach(row => {
          const i = Number(row.dataset.index)
          const r = RELICS[i], level = s.relics[i]
          row.hidden = !level
          if (!level) return
          row.classList.toggle('glowing', s.glow === i)
          setText(row.querySelector('.relic-name')!, r.name)
          setText(row.querySelector('.level b')!, level)
          setText(row.querySelector('.summary')!, relicStatText(i, level, s.glow))
        })
        break
      }
      case 3: {
        this.updateRebirth(s)
        this.markBatch(this.rows, 'contract', this.contractBatch)
        this.roster.forEach((row, i) => {
          const m = BLESSINGS[i], level = s.blessings[i]
          const { amount, price } = contractQuote(s, i, this.contractBatch)
          const bonus = (at: number) => `+${fmt(blessingAmount(i, at))}%`
          setText(row.querySelector('.level b')!, level)
          showStep(row, m.effect, bonus(level), amount ? bonus(level + amount) : '')
          cost(row.querySelector('.buy')!, amount > 1 ? `契約 +${amount}` : amount ? '契約' : 'MAX', price, s.gems, m.name, true)
        })
        break
      }
      case RECORDS: this.updateRecords(s); break
    }
  }

  private updateRebirth(s: Progress) {
    const face = el('travel-face')
    if (face.dataset.show !== String(s.familiar)) {
      face.dataset.show = String(s.familiar)
      face.innerHTML = portrait(FAMILIARS[s.familiar]?.sprite ?? FAMILIARS[0].sprite)
      hydrateImages(face, this.art)
    }
    const gems = rebirthGems(s)
    const chests = rebirthChests(s, true)
    setText(el('gem-count'), fmt(s.gems))
    setText(el('pal-count'), s.pals.filter(Boolean).length + '体')
    setText(el('rebirth-count'), fmt(s.rebirths))
    el('chest-gain-wrap').hidden = !chests
    setText(el('chest-gain'), '+' + chests)
    setAmount(el('start-gold'), fmt(newLife(s).gold))
    const reset = this.rows.querySelector('[data-reset]')!
    set(reset, 'aria-disabled', !gems)
    const action = s.summit ? `第${s.tower + 1}塔へ` : '転生する'
    setText(reset, gems ? `${action}　魔晶石 +${gems.toLocaleString('en-US')}` : `${PRESTIGE_FLOOR}階突破で転生`)
  }
}
