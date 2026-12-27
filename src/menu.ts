import {
  BATCHES, BLESSINGS, DURATION, LEVEL_CAP, MAGIC, PRESTIGE_FLOOR, RELICS, UNITS, batchName,
  blessingCost, cleared, fmt, magicStep, nextRank, quote, rankProgress, rebirthGems, spawnPeriod, spellCost, unitPower,
} from './rules.ts'
import type { Progress } from './rules.ts'
import type { Game } from './game.ts'
import { hydrateImages, icon, portrait } from './sprites.ts'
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
function set(node: Element, name: string, value: string | number | boolean) {
  if (node.getAttribute(name) !== String(value)) node.setAttribute(name, String(value))
}

function buy(action: string, i: number, gem = false) {
  return `<button class="buy" data-${action}="${i}">
    <span class="verb"></span><span class="price">${icon(gem ? 7 : 6)}<b></b></span>
  </button>`
}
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

// The stylesheet decides which arrangement fits the screen. Only `sheet` lets the menu slide out of view.
export type Layout = 'wide' | 'sheet' | 'split'

interface Hooks {
  notify: (text: string) => void
  inspect: (i: number) => void
  rebirth: () => void
  click: () => void
  autoChanged: () => void
  folded: (closed: boolean) => void
  // The sheet hangs this many pixels below its place while a finger pulls it.
  pulled: (offset: number) => void
}

export class Menu {
  tab = 0
  batch = 1
  layout: Layout = 'wide'
  folded: boolean
  private game: () => Game
  private art: Art
  private hooks: Hooks
  private rows = el('rows')
  private tools = el('tools')
  private roster: HTMLElement[] = []
  private offsets = [0, 0, 0, 0]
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
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? 3 : (this.tab + (e.key === 'ArrowLeft' ? 3 : 1)) % 4
        this.open(next)
        el('tab-' + next).focus()
      })
    }
    this.tools.addEventListener('click', e => {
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
      this.batch = BATCHES[Number(target.dataset.batch)]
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
    this.open(index)
    if (closed) this.hooks.folded(false)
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
    for (let i = 0; i < 4; i++) {
      if (this.layout === 'sheet') set(el('tab-' + i), 'aria-expanded', this.shown && i === this.tab)
      else el('tab-' + i).removeAttribute('aria-expanded')
    }
  }

  private showMore() {
    el('more').hidden = this.rows.scrollTop + this.rows.clientHeight + 6 >= this.rows.scrollHeight
  }

  // Buys a level of a unit or a spell. Returns whether holding the button should go on to the next one.
  private order({ train, learn }: DOMStringMap, quiet = false) {
    const game = this.game(), s = game.s
    const i = Number(train ?? learn)
    const joining = train !== undefined && !s.levels[i]
    if (train !== undefined ? game.train(i, this.batch) : game.learn(i)) return !joining
    const price = train !== undefined ? quote(s, i, this.batch).price : s.magic[i] < MAGIC[i].cap ? spellCost(s, i) : 0
    if (!quiet) this.hooks.notify(price ? `あと ${fmt(Math.ceil(price - s.gold))} ゴールド必要です` : '最高レベルです')
    return price > 0
  }

  // A held button keeps buying as long as the gold lasts, and stops once a new ally has joined.
  private hold(e: PointerEvent) {
    this.letGo()
    this.ordered = false
    const button = (e.target as Element).closest<HTMLElement>('[data-train],[data-learn]')
    if (!button || !e.isPrimary || e.button !== 0) return
    const repeat = () => {
      const more = this.order(button.dataset, this.ordered)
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
      this.hooks.click()
      this.hooks.inspect(Number(d.inspect))
    } else if (d.train !== undefined || d.learn !== undefined) {
      this.order(d)
    } else if (d.bless !== undefined) {
      const i = Number(d.bless)
      if (!game.bless(i)) this.hooks.notify(`魔晶石があと${blessingCost(s, i) - s.gems}個必要です`)
    } else if (d.reset !== undefined) {
      if (rebirthGems(s)) this.hooks.rebirth()
      else this.hooks.notify(`${PRESTIGE_FLOOR}階を突破すると転生できます`)
    }
    this.update()
  }

  // A new adventure starts every list from the top again.
  restart() {
    this.seen.clear()
    this.open(0)
    this.offsets.fill(0)
    this.rows.scrollTop = 0
  }

  open(index: number) {
    this.letGo()
    this.offsets[this.tab] = this.rows.scrollTop
    this.tab = index
    for (let i = 0; i < 4; i++) {
      const tab = el('tab-' + i)
      set(tab, 'aria-selected', index === i)
      tab.tabIndex = index === i ? 0 : -1
      if (i === index) tab.querySelector('i')?.setAttribute('hidden', '')
    }
    set(el('pane'), 'aria-labelledby', 'tab-' + index)
    if (index === 0) {
      const choice = this.game().s.rebirths ? '<button id="auto-train" aria-label="自動強化" title="10秒ごとに所持金の半分まで自動で強化">自動強化 <b></b></button>' : '<span>強化数</span>'
      this.tools.innerHTML = `${choice}<div class="batches" aria-label="まとめて強化">
        ${BATCHES.map((n, j) => `<button data-batch="${j}">${batchName(n)}</button>`).join('')}</div>`
      this.rows.innerHTML = UNITS.map((u, i) => `
        <div class="row ${i === 0 ? 'starter' : i === UNITS.length - 1 ? 'lord' : ''}">
          <button class="face" data-inspect="${i}" tabindex="-1" aria-label="${u.name}の能力">${portrait(u.sprite)}<span class="rank"><i></i></span></button>
          <button class="detail" data-inspect="${i}" aria-label="${u.name}の詳細">
            ${title(u.name)}
            <span class="summary">${svg('sword')}<b class="num"></b>
              <span class="interval">${i ? svg('clock') + '<span class="num"></span>' : '<span class="mode">タップ召喚</span>'}</span>
            </span>
          </button>
          ${buy('train', i)}
        </div>`).join('')
      set(this.rows, 'aria-label', 'スライムと仲間の強化')
    }
    if (index === 1) {
      this.tools.innerHTML = '<span>魔法の強化</span><em>今回の冒険で有効</em>'
      this.rows.innerHTML = MAGIC.map((m, i) => `
        <div class="row talent">
          <figure class="face">${icon(m.art)}</figure>
          <div class="detail">${title(m.name)}<span class="summary">${step}</span></div>
          ${buy('learn', i)}
        </div>`).join('') +
        `<p class="tip">召喚ボタンの両側から発動し、「魔王の怒り」は${DURATION[0]}秒間、「黄金の雨」は${DURATION[1]}秒間続きます。召喚レベルと魔物の行進は、強化すると常に効果が発動します。</p>`
      set(this.rows, 'aria-label', '魔法の強化')
    }
    if (index === 2) {
      this.tools.innerHTML = '<span>秘宝 <em id="found"></em></span><span id="next-drop"></span>'
      this.rows.innerHTML = RELICS.map((r, i) => `
        <div class="row extra">
          <figure class="face">${icon(r.art)}</figure>
          <div class="detail"><span class="title"><span class="relic-name"></span><span class="level">Lv.<b></b></span></span>
          <span class="summary" data-relic="${i}"></span></div>
        </div>`).join('') +
        '<p class="tip">5階突破するたびに秘宝を1つ獲得。持っているだけで効果があり、同じ秘宝を手に入れるとさらに強くなります。転生しても失いません。</p>'
      set(this.rows, 'aria-label', '収集した秘宝')
    }
    if (index === 3) {
      this.tools.innerHTML = '<span>転生 <em id="runs"></em></span><span>最高記録 <em id="best"></em></span>'
      this.rows.innerHTML = `<div class="rebirth">
        ${icon(3, 'soul')}<h3>魔王の転生</h3>
        <p>秘宝と契約、魔晶石を持って1階へ。<br>転生するたび全員の攻撃力が25%加算されます。</p>
        ${this.game().s.rebirths === 0 ? '<p>初回転生で魔王軍の自動強化も解放！</p>' : ''}
        <button class="raised wide" data-reset="1"></button>
        </div><p class="tip">ボス撃破と転生で手に入る魔晶石で、永久に残る契約を結べます。</p>`
        + BLESSINGS.map((b, i) => `<div class="row talent">
          <figure class="face">${icon(b.art)}</figure>
          <div class="detail">${title(b.name)}<span class="summary">${step}</span></div>
          ${buy('bless', i, true)}
        </div>`).join('')
      set(this.rows, 'aria-label', '転生と契約')
    }
    this.roster = [...this.rows.querySelectorAll<HTMLElement>('.row')]
    hydrateImages(this.rows, this.art)
    // Rows reach their final height with their text, so the old position only fits after that.
    this.update()
    this.rows.scrollTo({ top: this.offsets[index], behavior: 'instant' })
    this.showMore()
    this.reveal()
  }

  badge(index: number, on = true) {
    el('tab-' + index).querySelector('i')!.hidden = !on || index === this.tab && this.shown
  }

  // Marks a tab when the gold reaches something new there: an ally to hire or a spell to raise.
  private offers(s: Progress) {
    const found = [
      UNITS.flatMap((u, i) => !s.levels[i] && s.gold >= u.hire ? ['ally' + i] : []),
      MAGIC.flatMap((m, i) => s.magic[i] < m.cap && s.gold >= spellCost(s, i) ? [`spell${i}-${s.magic[i]}`] : []),
    ]
    found.forEach((names, tab) => {
      if (tab === this.tab && this.shown) for (const name of names) this.seen.add(name)
      this.badge(tab, names.some(name => !this.seen.has(name)))
    })
  }

  private updateArmy(s: Progress) {
    const auto = this.tools.querySelector('#auto-train')
    if (auto) {
      set(auto, 'aria-pressed', s.autoTrain)
      setText(auto.querySelector('b')!, s.autoTrain ? 'ON' : 'OFF')
    }
    for (const node of this.tools.querySelectorAll<HTMLButtonElement>('[data-batch]')) {
      set(node, 'aria-pressed', this.batch === BATCHES[Number(node.dataset.batch)])
    }
    this.roster.forEach((row, i) => {
      const current = s.levels[i]
      const { price, amount } = quote(s, i, this.batch)
      const power = unitPower(s, i, current || 1)
      const desc = row.querySelector('.summary')!
      const hire = !current
      row.classList.toggle('hire', hire)
      setText(row.querySelector('.level b')!, current)
      setAmount(desc.querySelector('b')!, fmt(power))
      const interval = i ? spawnPeriod(s, i).toFixed(1) : ''
      if (i) setText(desc.querySelector('.interval .num')!, interval + 's')
      const stats = i ? `攻撃力 ${fmt(power)}　${interval}秒ごとに出現` : `攻撃力 ${fmt(power)}　タップで召喚`
      const next = nextRank(current)
      const bonus = next > LEVEL_CAP ? '' : `　Lv.${next}で攻撃力${next === 10 ? 1.6 : 2}倍`
      row.querySelector<HTMLElement>('.rank i')!.style.transform = `scaleX(${next > LEVEL_CAP ? 1 : rankProgress(current).toFixed(3)})`
      set(row.querySelector('.detail')!, 'title', stats + bonus)
      set(row.querySelector('.detail')!, 'aria-label', `${UNITS[i].name} Lv.${current}　${stats}${bonus}　詳細`)
      const verb = hire ? '雇用' : current === LEVEL_CAP ? 'MAX' : amount > 1 ? `強化 +${amount}` : '強化'
      cost(row.querySelector('.buy')!, verb, price, s.gold, UNITS[i].name)
    })
  }

  update() {
    const s = this.game().s
    this.offers(s)
    if (!this.shown) return
    switch (this.tab) {
      case 0: this.updateArmy(s); break
      case 1:
        this.roster.forEach((row, i) => {
          setText(row.querySelector('.level b')!, s.magic[i])
          const { effect, now, next } = magicStep(s, i)
          showStep(row, effect, now, next)
          cost(row.querySelector('.buy')!, next ? '強化' : 'MAX', next ? spellCost(s, i) : 0, s.gold, MAGIC[i].name)
        })
        break
      case 2:
        setText(el('found'), `${s.relics.filter(Boolean).length} / ${RELICS.length}`)
        setText(el('next-drop'), s.summit ? '登頂達成' : `次の宝箱　${Math.ceil(s.floor / 5) * 5}階`)
        this.roster.forEach((row, i) => {
          const r = RELICS[i], level = s.relics[i]
          row.classList.toggle('unknown', !level)
          setText(row.querySelector('.relic-name')!, level ? r.name : '？？？')
          setText(row.querySelector('.level b')!, level)
          row.querySelector<HTMLElement>('.level')!.hidden = !level
          setText(row.querySelector('.summary')!, level ? `${r.effect} +${r.pct * level}%` : '未発見')
        })
        break
      case 3: {
        const gems = rebirthGems(s)
        const reset = this.rows.querySelector('[data-reset]')!
        set(reset, 'aria-disabled', !gems)
        setText(reset, gems ? `転生する　魔晶石 +${gems}` : `${PRESTIGE_FLOOR}階突破で解放（あと${PRESTIGE_FLOOR - cleared(s)}階）`)
        setText(el('runs'), s.rebirths + '回')
        setText(el('best'), s.best + '階突破')
        this.roster.forEach((row, i) => {
          const m = BLESSINGS[i]
          setText(row.querySelector('.level b')!, s.blessings[i])
          showStep(row, m.effect, `+${m.pct * s.blessings[i]}%`, `+${m.pct * (s.blessings[i] + 1)}%`)
          cost(row.querySelector('.buy')!, '契約', blessingCost(s, i), s.gems, m.name, true)
        })
        break
      }
    }
  }
}
