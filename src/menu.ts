import {
  BATCHES, BLESSINGS, FAMILIARS, LEVEL_CAP, MAGIC, MAGIC_ORDER, PRESTIGE_FLOOR, RELICS, STAGES, STAGE_COLORS, UNITS,
  UNLOCKS, batchName, canEvolve, canHire, cleared, clearedBefore, contractQuote, crossedMilestones, familiarCount, fmt,
  isKnownUnit, magicStep, milestoneAt, nextChestFloor, nextHireable, nextMilestone, quote, rankProgress, rebirthBonus,
  rebirthGems, rebirthStars, rebirthChests, relicFloor, relicStatText, repeatChestChance, shopOrder, spawnPeriod,
  spellCost, spellFacts, starsNeeded, unitName, unitPower,
} from './rules.ts'
import type { Progress } from './rules.ts'
import type { Game } from './game.ts'
import { GEM, hydrateImages, icon, portrait } from './sprites.ts'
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
    <span class="verb"></span><span class="price">${icon(gem ? GEM : 6)}<b></b></span>
  </button>`
}
// The name of a unit with its stage of evolution, in the colour that it also wears in the tower.
export function stagedName(name: string, stage: number) {
  return name + (stage ? `<em class="stage" style="color:${STAGE_COLORS[Math.min(STAGES, stage)]}">+${stage}</em>` : '')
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
  companions: (previewIndex?: number) => void
  evolve: () => void
  chest: () => void
  click: () => void
  autoChanged: () => void
  folded: (closed: boolean) => void
  // The sheet hangs this many pixels below its place while a finger pulls it.
  pulled: (offset: number) => void
}

export class Menu {
  tab = 0
  batch = 1
  private contractBatch = 1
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
      if ((e.target as Element).closest('#companions')) {
        this.hooks.click()
        this.hooks.companions()
        return
      }
      if ((e.target as Element).closest('#evolution')) {
        this.hooks.click()
        this.hooks.evolve()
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
    if (train !== undefined && !canHire(s, i)) {
      if (!quiet) this.hooks.notify(`転生の星をあと ${starsNeeded(i) - s.stars} 個集めると雇えます`)
      return false
    }
    if (train !== undefined && !isKnownUnit(s, i)) return false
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
      const i = Number(d.inspect)
      if (!isKnownUnit(s, i)) {
        if (!canHire(s, i)) {
          this.hooks.click()
          this.hooks.notify(`転生の星をあと ${fmt(starsNeeded(i) - s.stars)} 個集めると解放されます`)
        }
      } else {
        this.hooks.click()
        this.hooks.inspect(i)
      }
    } else if (d.train !== undefined || d.learn !== undefined) {
      this.order(d)
    } else if (d.contract !== undefined) {
      this.hooks.click()
      this.contractBatch = BATCHES[Number(d.contract)]
    } else if (d.road !== undefined) {
      this.hooks.click()
      const sprite = Number(d.road)
      const companion = FAMILIARS.findIndex(f => f.sprite === sprite)
      const unit = UNITS.findIndex(u => u.sprite === sprite)
      if (unit >= 0 && isKnownUnit(s, unit)) this.hooks.inspect(unit)
      else this.hooks.companions(companion >= 0 ? companion : undefined)
    } else if (d.bless !== undefined) {
      const i = Number(d.bless)
      const { price } = contractQuote(s, i, this.contractBatch)
      if (!game.bless(i, this.contractBatch)) this.hooks.notify(price ? `魔晶石があと${fmt(price - s.gems)}個必要です` : '最高レベルです')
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
    this.batch = this.contractBatch = 1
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
      const s = this.game().s
      const choice = s.rebirths ? '<button id="auto-train" aria-label="自動強化" title="10秒ごとに所持金の半分まで自動で強化">自動強化 <b></b></button>'
        : `<button id="next-ally" aria-label="次に雇える仲間へ" title="未雇用の仲間へ移動">仲間 <span><em></em>体</span>${svg('chevron')}</button>`
      this.tools.innerHTML = `${choice}<div class="batches" aria-label="まとめて強化">
        ${BATCHES.map((n, j) => `<button data-batch="${j}">${batchName(n)}</button>`).join('')}</div>`
      this.rows.innerHTML = shopOrder(s).map(i => this.armyRow(s, i)).join('')
      set(this.rows, 'aria-label', 'スライムと仲間の強化')
    }
    if (index === 1) {
      this.tools.innerHTML = '<span>魔法の強化</span><em>今回の冒険で有効</em>'
      this.rows.innerHTML = MAGIC_ORDER.map(i => {
        const m = MAGIC[i]
        return `<div class="row talent" data-magic-index="${i}">
          <figure class="face">${icon(m.art)}</figure>
          <div class="detail">${title(m.name)}<span class="summary">${step}${i < 2 ? '<span class="timing"></span>' : ''}</span></div>
          ${buy('learn', i)}
        </div>`
      }).join('') +
        `<p class="tip">「魔王の怒り」と「黄金の雨」は、召喚ボタンの両側から発動します。長押しするか、マウスを乗せると説明が出ます。ほかの魔法は常に有効です。</p>
        <p class="tip">「スライム変異」で色違いスライムが出現：レッド（速攻）、シルバー（長持ち）、ゴールド（金貨）、パープル（確定会心）。</p>`
      set(this.rows, 'aria-label', '魔法の強化')
    }
    if (index === 2) {
      const s = this.game().s
      // Show this run's bonus first, then the newest tiers. Keep the order stable while scrolling.
      const order = [...RELICS.keys()]
      const priority = (i: number) => i === s.glow ? Infinity : relicFloor(i) <= s.best ? relicFloor(i) : -relicFloor(i)
      order.sort((a,b) => priority(b) - priority(a))
      this.tools.innerHTML = '<span>秘宝 <em id="found"></em></span><span id="next-drop"></span>'
      this.rows.innerHTML = `<div id="chest-banner" class="chest-banner" hidden>
          <figure class="face">${icon(2)}</figure>
          <div class="detail">
            <span class="title">未開封の宝箱 <span class="chest-qty">×<b id="chest-banner-count">0</b></span></span>
            <span class="summary">タップして中の秘宝を手に入れよう</span>
          </div>
          <button class="buy chest-cta" data-open-chest="1"><span class="verb">開ける</span></button>
        </div>` + order.map(i => `
        <div class="row extra" data-index="${i}">
          <figure class="face">${icon(RELICS[i].art)}</figure>
          <div class="detail"><span class="title"><span class="relic-name"></span><span class="level">Lv.<b></b></span><span class="glow-tag">この周 ×2</span></span>
          <span class="summary" data-relic="${i}"></span></div>
        </div>`).join('') +
        '<p class="tip">初到達は10階ごとに確定、突破済みの階は10階ごとに確率で宝箱を獲得。秘宝は重ねると強くなり、宝箱と一緒に転生後も残ります。光る秘宝はこの周だけ効果が2倍です。表示は強化後の値です。</p>'
      set(this.rows, 'aria-label', '収集した秘宝')
    }
    if (index === 3) {
      const s = this.game().s
      this.tools.innerHTML = `<button id="evolution" aria-label="仲間を進化させる">${icon(GEM)}進化 <em id="gem-count"></em>${svg('chevron')}</button>
        <button id="companions" aria-label="相棒図鑑を開く"><span id="travel-face"></span>相棒 <em>${familiarCount(s.stars)}体</em>${svg('chevron')}</button>`
      const upcoming = UNLOCKS.filter(u => u.stars > s.stars)
      const next = upcoming[0]
      const count = upcoming.filter(u => u.stars === next.stars).length
      const nextHidden = !!next && next.type === '仲間'
      this.rows.innerHTML = `<div class="rebirth">
        <button data-road="${next?.sprite ?? -1}" class="milestone${nextHidden ? ' unknown' : ''}">
          <span class="goal-art">${next ? portrait(next.sprite) : icon(8)}</span>
          <span class="goal-main">
            <span class="goal-text">${next ? `<span>次は <b>${nextHidden ? '？？？' : next.name}</b>${count > 1 ? ' ほか' + (count - 1) + '体' : ''}</span>
              <span class="stars">★ ${fmt(s.stars)} / ${fmt(next.stars)}</span>` : '<b>仲間と相棒をすべて解放！</b>'}</span>
            <span class="goal-track"><i id="future"></i><i style="width:${next ? 100 * s.stars / next.stars : 100}%"></i></span>
          </span>${svg('chevron')}
        </button>
        <div class="forecast" data-threshold="${next?.stars ?? 0}">
          <span id="forecast-label"></span><span class="gain" title="転生の星">★<b id="star-gain"></b></span>
          <span class="gain" id="chest-gain-wrap" title="宝箱">${icon(2)}<b id="chest-gain"></b></span>
          <span>攻撃力 <b id="bonus-gain"></b></span>
        </div>
        <button class="raised wide" data-reset="1"></button>
        ${s.rebirths ? '' : '<p class="first-perk">初回は自動強化も解放</p>'}
        </div>
        <div class="contracts"><span>永久契約</span><div class="batches" aria-label="まとめて契約">
        ${BATCHES.map((n, i) => `<button data-contract="${i}">${batchName(n)}</button>`).join('')}</div></div>`
        + BLESSINGS.map((b, i) => `<div class="row talent">
          <figure class="face">${icon(b.art)}</figure>
          <div class="detail">${title(b.name)}<span class="summary">${step}</span></div>
          ${buy('bless', i, true)}
        </div>`).join('') +
        '<p class="tip">ボス撃破・目標・転生で得た魔晶石は、仲間の進化と永久契約に使えます。秘宝、契約、魔晶石、星、相棒、進化は次の冒険に引き継げます。</p>'
      set(this.rows, 'aria-label', '転生と相棒と永久契約')
    }
    this.roster = [...this.rows.querySelectorAll<HTMLElement>('.row')]
    hydrateImages(this.tools, this.art)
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

  private armyRow(s: Progress, i: number) {
    const u = UNITS[i]
    const known = isKnownUnit(s, i)
    const sealed = !canHire(s, i)
    const stage = s.evolved[i], name = unitName(s, i)
    const kind = i === 0 ? 'starter' : u.sprite === 0 ? 'lord' : ''
    if (!known) {
      const badge = sealed ? `${svg('lock')}<span>★ ${fmt(starsNeeded(i))}</span>` : svg('lock')
      const aria = sealed ? `未解放の仲間 解放に転生の星 ${starsNeeded(i)} 個が必要` : '未発見の仲間'
      return `<div data-unit-index="${i}" data-known="0" data-stage="0" class="row ${kind} unknown mystery${sealed ? ' sealed' : ''}">
        <button class="face" data-inspect="${i}" tabindex="-1" aria-label="正体不明の仲間">${portrait(u.sprite)}<span class="rank"><i></i></span></button>
        <button class="detail" data-inspect="${i}" aria-label="${aria}">
          <span class="title">？？？</span>
        </button>
        <button class="buy" data-train="${i}" aria-disabled="true" aria-label="${aria}">${badge}</button>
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
      next >= 0 && s.gold >= UNITS[next].hire ? ['ally' + next] : [],
      MAGIC.flatMap((m, i) => s.magic[i] < m.cap && s.gold >= spellCost(s, i) ? [`spell${i}-${s.magic[i]}`] : []),
    ]
    found.forEach((names, tab) => {
      if (tab === this.tab && this.shown) for (const name of names) this.seen.add(name)
      this.badge(tab, names.some(name => !this.seen.has(name)))
    })
    this.badge(2, s.chests > 0)
    // Gems ask for attention when more of them have arrived, not for as long as some are left.
    const wealth = 'gems' + s.gems
    if (this.tab === 3 && this.shown) this.seen.add(wealth)
    else if (!this.seen.has(wealth) && UNITS.some((_, i) => canEvolve(s, i))) this.badge(3)
  }

  private updateArmy(s: Progress) {
    const auto = this.tools.querySelector('#auto-train')
    if (auto) {
      set(auto, 'aria-pressed', s.autoTrain)
      setText(auto.querySelector('b')!, s.autoTrain ? 'ON' : 'OFF')
    } else setText(el('next-ally').querySelector('em')!, s.levels.filter(Boolean).length - 1)
    for (const node of this.tools.querySelectorAll<HTMLButtonElement>('[data-batch]')) {
      set(node, 'aria-pressed', this.batch === BATCHES[Number(node.dataset.batch)])
    }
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
      if (!known) return
      const current = s.levels[i]
      const { price, amount } = quote(s, i, this.batch)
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
        : current === LEVEL_CAP ? 'MAX'
        : amount === 1 && breakNext ? `突破 ×${breakNext.powerMult}`
        : amount > 1 && crossed.length ? `突破 +${amount}`
        : amount > 1 ? `強化 +${amount}` : '強化'
      cost(row.querySelector('.buy')!, verb, price, s.gold, unitName(s, i))
    })
  }

  update() {
    const s = this.game().s
    this.offers(s)
    if (!this.shown) return
    switch (this.tab) {
      case 0: this.updateArmy(s); break
      case 1:
        this.roster.forEach(row => {
          const i = Number(row.dataset.magicIndex)
          setText(row.querySelector('.level b')!, s.magic[i])
          const { effect, now, next } = magicStep(s, i)
          showStep(row, effect, now, next)
          if (i < 2) {
            const { lasts, rests } = spellFacts(s, i)
            setText(row.querySelector('.timing')!, `持続 ${lasts}　再使用待ち ${rests}`)
          }
          cost(row.querySelector('.buy')!, next ? '強化' : 'MAX', next ? spellCost(s, i) : 0, s.gold, MAGIC[i].name)
        })
        break
      case 2: {
        setText(el('found'), `${s.relics.filter(Boolean).length}/${RELICS.length}`)
        const drop = nextChestFloor(s)
        setText(el('next-drop'), s.summit ? '登頂達成' : clearedBefore(s, drop)
          ? `宝箱 ${repeatChestChance(s)}%　${drop}階` : `次の宝箱　${drop}階`)
        const banner = el('chest-banner')
        banner.hidden = s.chests <= 0
        if (!banner.hidden) setText(el('chest-banner-count'), fmt(s.chests))
        this.roster.forEach(row => {
          const i = Number(row.dataset.index)
          const r = RELICS[i], level = s.relics[i]
          const floor = relicFloor(i)
          row.classList.toggle('glowing', s.glow === i)
          row.classList.toggle('unknown', !level)
          setText(row.querySelector('.relic-name')!, level ? r.name : '？？？')
          setText(row.querySelector('.level b')!, level)
          row.querySelector<HTMLElement>('.level')!.hidden = !level
          setText(row.querySelector('.summary')!, level ? relicStatText(i, level, s.glow)
            : floor > s.best ? `${floor}階突破で宝箱に追加` : floor ? '解放済み・宝箱から発見' : '未発見')
        })
        break
      }
      case 3: {
        this.updateRebirth(s)
        for (const node of this.rows.querySelectorAll<HTMLButtonElement>('[data-contract]')) {
          set(node, 'aria-pressed', this.contractBatch === BATCHES[Number(node.dataset.contract)])
        }
        this.roster.forEach((row, i) => {
          const m = BLESSINGS[i]
          const { amount, price } = contractQuote(s, i, this.contractBatch)
          setText(row.querySelector('.level b')!, s.blessings[i])
          showStep(row, m.effect, `+${fmt(m.pct * s.blessings[i])}%`, amount ? `+${fmt(m.pct * (s.blessings[i] + amount))}%` : '')
          cost(row.querySelector('.buy')!, amount > 1 ? `契約 +${amount}` : amount ? '契約' : 'MAX', price, s.gems, m.name, true)
        })
        break
      }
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
    const stars = rebirthStars(s, true)
    const threshold = Number(this.rows.querySelector<HTMLElement>('.forecast')!.dataset.threshold)
    const future = el('future')
    const pending = Math.floor(cleared(s) / 5) * s.tower
    future.style.width = (threshold ? Math.min(100, 100 * (s.stars + pending) / threshold) : 100) + '%'
    future.classList.toggle('ready', !!gems && s.stars + stars >= threshold)
    const chests = rebirthChests(s, true)
    setText(el('forecast-label'), gems ? '転生後' : PRESTIGE_FLOOR + '階で')
    setText(el('gem-count'), fmt(s.gems))
    setText(el('star-gain'), '+' + fmt(stars))
    el('chest-gain-wrap').hidden = !chests
    setText(el('chest-gain'), '+' + chests)
    setText(el('bonus-gain'), `+${fmt(rebirthBonus(s))}% → +${fmt(rebirthBonus(s, true))}%`)
    const reset = this.rows.querySelector('[data-reset]')!
    set(reset, 'aria-disabled', !gems)
    const action = s.summit ? `第${s.tower + 1}塔へ` : '転生する'
    setText(reset, gems ? `${action}　魔晶石 +${gems.toLocaleString('en-US')}` : `${PRESTIGE_FLOOR}階突破で転生（あと${PRESTIGE_FLOOR - cleared(s)}階）`)
  }
}
