import { amountTag, el, rankTag, ranked, setAmount, setText, stagedName, svg } from './menu.ts'
import { BOOK, GEM, hydrateImages, icon, portrait, tinted } from './sprites.ts'
import type { Art } from './sprites.ts'
import { CHAPTERS, found, readable } from './book.ts'
import type { Page } from './book.ts'
import type { Report } from './away.ts'
import type { ChestReward, Game } from './game.ts'
import { chargeChest, evolution, relicCrest } from './rewards.ts'
import { DAILY } from './goals.ts'
import type { Options, Snapshot } from './save.ts'
import { decode, encode } from './save.ts'
import {
  CHEST_EVERY, DEEP, FAMILIARS, GIANT, GIANT_CHANCE, GUARANTEED_CHEST_EVERY, MORALE_CAP, MORALE_PCT, OFFLINE_CAP, PAL_ORDER,
  REBIRTH_CHEST_CAP, REBIRTH_CHEST_FLOORS, REPEAT_CHEST_FLOOR_PCT, REPEAT_CHEST_FLOOR_STEP, REPEAT_CHEST_PCT, SKY_PERIOD, SKY_WINDOW, SLIME_VARIANTS, offlinePercent, offlineReward, rebirthChests,
  relicAmount, relicBonus, relicFloor, relicRank, travelFactor, PRESTIGE_FLOOR, RAID_LAPS, RANKS, RELICS, SUMMIT, UNITS, WORLD_NAMES,
  bondPower, canBefriend, canEvolve, cleared, deploymentBonus, evolveCost, fmt, garrisonRate, isKnownUnit, levelCap, maxDemons,
  milestoneAt, movement, newLife, nextMilestone, pace, rebirthGems, recordName,
  relicStatText, shopOrder, spawnPeriod, spellFacts, stagePower, swings, timeText, unitName,
  unitPower, unitCost, world,
} from './rules.ts'
import type { Progress } from './rules.ts'

const line = (label: string, detail: string | number) =>
  `<div class="data"><span>${label}</span><b>${detail}</b></div>`
const wide = (id: string, name: string) => `<button class="raised wide" id="${id}">${name}</button>`
const absence = (s: Progress) => `ゲームを開いていない間、階は進みません。通常の放置収入の${Math.round(offlinePercent(s) * 10) / 10}%が貯まります（${OFFLINE_CAP / 3600}時間まで）。`
// What a finished day still had to pay, in a few words.
export const lateText = ({ gems, chests }: { gems: number, chests: number }) =>
  [gems ? `魔晶石 +${fmt(gems)}` : '', chests ? `宝箱 +${chests}` : ''].filter(Boolean).join('　')
// A line may end after a comma, and where a new word begins: kanji or katakana after hiragana. Not every browser knows.
const phrased = (text: string) => text.replace(/[、。・](?=.)|[ぁ-ん](?=[ァ-ヶ一-龠])/g, '$&<wbr>')
const picture = ({ unit, stage, slime, art }: Page) =>
  slime !== undefined ? tinted('slime', slime) : unit !== undefined ? portrait(unit, stage) : icon(art!, 'portrait')
const confirmButtons = (action: string) =>
  `<div class="button-pair"><button class="raised secondary" id="cancel">キャンセル</button>
    <button class="raised gold" id="accept">${action}</button></div>`

interface Hooks {
  game: () => Game
  beforeOpen: () => void
  closed: () => void
  toast: (text: string) => void
  syncOptions: () => void
  load: (file: Snapshot) => void
  reincarnate: () => void
  canSave: () => boolean
  chestOpened: () => void
  chestShake: (duration: number) => () => void
  chestFanfare: (first: boolean, rank: number) => void
}

const sparksMarkup = Array.from({ length: 16 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 16
  const dist = 62 + (i % 3) * 22
  const tx = Math.round(Math.cos(angle) * dist)
  const ty = Math.round(Math.sin(angle) * dist)
  return `<i style="--tx:${tx}px;--ty:${ty}px;--d:${(i % 4) * 25}ms"></i>`
}).join('')

// A picture that has just been earned, with a flash behind it.
const celebrate = (image: string) => `<span class="chest-flash" aria-hidden="true"></span>
  <span class="chest-sparks" aria-hidden="true">${sparksMarkup}</span><span class="relic-drop">${image}</span>`
// A price in gems. A button shows it with or without enough of them, only grey.
const gemPrice = (gems: number) => `<span class="price">${icon(GEM)}<b>${amountTag(fmt(gems))}</b></span>`
const purse = `<span class="purse">${icon(GEM)}<b id="purse"></b></span>`

export class Dialogs {
  readonly sheet = el<HTMLDialogElement>('sheet')
  private options: Options
  private art: Art
  private hooks: Hooks
  private revealTimer = 0
  private stopShake?: () => void
  private pending: (() => void) | null = null
  // Keeps the numbers of an open dialog in step with the battle behind it.
  private live: (() => void) | null = null

  constructor(options: Options, art: Art, hooks: Hooks) {
    this.options = options
    this.art = art
    this.hooks = hooks
    el('close').onclick = () => this.sheet.close()
    this.sheet.addEventListener('close', () => {
      if (this.sheet.open) return
      this.clearReveal()
      this.hooks.closed()
    })
    this.sheet.addEventListener('cancel', e => { if (this.asking) e.preventDefault() })
    this.sheet.addEventListener('click', e => {
      if (e.target !== this.sheet || this.asking) return
      const r = this.sheet.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.sheet.close()
    })
    el('reader').addEventListener('change', () => void this.importFile())
    el('settings').onclick = () => this.settings()
    el('guide').onclick = () => this.help(false)
    el('gold-info').onclick = () => this.statistics()
  }

  private clearReveal() {
    clearTimeout(this.revealTimer)
    this.revealTimer = 0
    this.stopShake?.()
    this.stopShake = undefined
    this.pending = this.live = null
    this.sheet.classList.remove('asking')
  }

  // Whether the game waits for an answer.
  get asking() {
    return this.sheet.classList.contains('asking')
  }

  update() {
    this.live?.()
  }

  private show(title: string, body: string) {
    this.clearReveal()
    this.hooks.beforeOpen()
    el('dialog-title').innerHTML = title
    el('dialog-body').innerHTML = body
    hydrateImages(this.sheet, this.art)
    if (!this.sheet.open) this.sheet.showModal()
    el('dialog-body').scrollTop = 0
    // The title takes the focus: it is read out first, and no button looks selected before it is used.
    el('dialog-title').focus({ preventScroll: true })
  }

  help(back: boolean) {
    const s = this.hooks.game().s
    const spell = (i: number) => {
      const { effect, power, lasts, rests } = spellFacts(s, i)
      return `${effect}が${lasts}間 <em>${power}</em>（その後${rests}で再使用）`
    }
    this.show(`${icon(1)}遊び方`, `
      <h3>スライムを呼んで、塔を登ろう</h3>
      <p>塔か「スライムを召喚」をタップ。長押しで連続召喚できます。ボタンの「${this.hooks.game().demons}/${maxDemons(s)}」は、戦っているスライムの数と上限です。上限に達するとロックされ、スライムが退場すると枠が空きます。魔法タブの「召喚レベル」で上限が増えます。</p>
      <h3>仲間が自動で戦う</h3>
      <p>ゴールドでスライムを強化し、魔物たちを雇いましょう。仲間はスライムの枠を使わず、退場しても自動で何度でも出撃します。「強化」は長押しで連続購入、名前を押すと能力を確認できます。</p>
      <p>Lv.10・25・50・100、その先は50レベルごとに「突破」があります。コストが高い代わりに、攻撃力が大きく上がります。</p>
      <h3 class="sheet-only">塔を広く見る</h3>
      <p class="sheet-only">開いているタブをもう一度押すか、メニューの上端を下へ引っ張ると、塔が画面いっぱいに広がります。どのタブを押してもメニューは戻ります。</p>
      <h3>ボスを倒せないときは</h3>
      <p>召喚ボタンの左の「魔王の怒り」は${spell(0)}、右の「黄金の雨」は${spell(1)}。ボタンを長押しするか、マウスを乗せても確かめられます。</p>
      <p>${CHEST_EVERY}階ごとにボスが出現。初めて突破するボス階では宝箱と魔晶石が確実に手に入ります。倒せないときは塔の上にある▼で下の階へ。ゴールドを稼ぎながら、また1階ずつ登ります。ボスの傷は残ります。</p>
      <p>下の階を${RAID_LAPS}つ突破すると強敵が現れます。倒すたびに、次のボスへの攻撃が${MORALE_PCT}%上がります（最大${MORALE_PCT * MORALE_CAP}%）。</p>
      <p>魔法「スライム変異」でレッド（速攻）・シルバー（長持ち）・ゴールド（金貨）・パープル（確定会心）の色違いスライムが出やすくなります。</p>
      <p>召喚した1体ごとに${GIANT_CHANCE * 100}%で、王冠をかぶった大物スライムが出ます。攻撃力は通常の${SLIME_VARIANTS[GIANT].powerMult}倍。色違いとは別で、変異の影響は受けません。</p>
      <h3>宝箱と秘宝</h3>
      <p>羽のついた宝箱はプレイ中に${SKY_PERIOD / 60}分ごとに現れます。${SKY_WINDOW}秒以内に押すと、その階の基本報酬3回分のゴールドを獲得。見送っても次はまた飛んできます。</p>
      <p>突破済みの${CHEST_EVERY}階ごとでは宝箱の出現率が基本${REPEAT_CHEST_PCT}%（${REPEAT_CHEST_FLOOR_STEP}階ごとに+${REPEAT_CHEST_FLOOR_PCT}%）になり、${GUARANTEED_CHEST_EVERY}階ごとでは確実に手に入ります。</p>
      <p>秘宝は${RANKS.map(rank => rank.name).join('・')}の順に出にくくなります。深い階へ進むほど、新しい秘宝が宝箱に加わります。</p>
      <h3>目標とデイリー</h3>
      <p>召喚ボタンの上にある目標を達成したら、押してほうびを受け取りましょう。最初の目標を終えると、毎日${DAILY}つのデイリーが届きます。「記録」タブでは、デイリーのほかに実績と図鑑も見られます。</p>
      <h3>魔晶石の使い道</h3>
      <p>ボス・目標・実績・転生で手に入る「魔晶石」は、「転生」タブの進化・相棒・永久契約に使えます。どれも転生しても続きます。</p>
      <p>進化した仲間は、攻撃力が大きく上がります。相棒は、連れている1体だけが力を貸してくれます。</p>
      <h3>${PRESTIGE_FLOOR}階のボスを倒したら</h3>
      <p>そのまま上を目指すか、転生して1階から再出発するか選べます。転生すると、この周で突破した階に応じた魔晶石と、${REBIRTH_CHEST_FLOORS}階ごとに宝箱を1個（最大${REBIRTH_CHEST_CAP}個）獲得します。</p>
      <p>上限のないコモンの秘宝が1つ光り、次の転生まで効果が2倍になります。攻撃力は魔晶石の進化・相棒・永久契約や秘宝で強化できます。</p>
      <p>${fmt(SUMMIT)}階を突破して転生すると次の塔へ。第2塔は転生時の魔晶石が2倍、第3塔は3倍と、塔が上がるほど報酬が増え、上層の敵も強くなります。</p>
      <p>初回の転生で「自動強化」が解放されます。オンにすると、戦闘中は10秒ごとに所持金の半分までを使って、未雇用の魔物を雇い、軍がいちばん強くなる強化を選びます。</p>
      <h3>留守の間</h3><p>${absence(s)}</p>
      <p class="fine">キーボード　スペースで召喚、1・2で魔法、Escで閉じる</p>
      ${back ? wide('back', '設定に戻る') : wide('ok', '塔へ戻る')}`)
    if (back) el('back').onclick = () => this.settings()
    else el('ok').onclick = () => this.sheet.close()
  }

  // The army grows by itself as well while this page is open. The buttons stay, and all that they tell keeps up.
  inspect(index: number) {
    const game = this.hooks.game(), s = game.s, u = UNITS[index], stage = s.evolved[index]
    if (!isKnownUnit(s, index)) return
    this.show(`${portrait(u.sprite, stage)}<span>${stagedName(u.name, stage)}</span><span id="unit-level"></span>`, `
      <div id="unit-facts"></div>
      ${wide('single-buy', '')}
      <button class="raised secondary wide" id="to-evolve">${icon(GEM)}<span></span></button>`)
    const buy = el('single-buy'), evolve = el('to-evolve')
    buy.onclick = () => { if (game.train(index)) this.update() }
    evolve.onclick = () => this.evolve(index)
    this.follow('unit-facts', () => {
      const level = s.levels[index], price = unitCost(index, level, s)
      const next = nextMilestone(level), breakNext = level > 0 ? milestoneAt(level + 1) : null
      setText(el('unit-level'), '　' + (level ? 'Lv.' + level : '未雇用'))
      buy.hidden = level >= levelCap(index)
      buy.setAttribute('aria-disabled', String(s.gold < price))
      setText(buy, `${level ? breakNext ? `Lv.${level + 1} 突破（×${breakNext.powerMult}倍）` : '1レベル強化' : '雇用'}　${fmt(price)} G`)
      evolve.hidden = !s.met[index] || !(s.gems || s.rebirths || stage)
      setText(evolve.querySelector('span')!, `進化　${fmt(s.gems)}個`)
      return `${line(level ? '攻撃力' : '雇用時の攻撃力', fmt(unitPower(s, index, level || 1)))}
        ${line('攻撃間隔', pace(s, index).toFixed(2) + '秒')}
        ${line('体力（退場までの攻撃回数）', Math.round(swings(s, index) * 10) / 10 + '回')}
        ${index === 0 ? line('スライムの上限', maxDemons(s) + '体（仲間は別枠）') + (s.magic[5] ? line('群れの絆の加算分', '+' + fmt(bondPower(s))) : '') :
          line('出現間隔', spawnPeriod(s, index).toFixed(2) + '秒') +
          line('出現速度ボーナス', '+' + deploymentBonus(s, index) + '%')}
        ${index === 0 && s.relics[DEEP.twins] ? line('2体召喚（空き2枠以上）', relicAmount(DEEP.twins, s.relics[DEEP.twins]) + '%') : ''}
        ${index === 0 && s.relics[DEEP.spring] ? line('自動召喚', relicBonus(DEEP.spring, s.relics[DEEP.spring])) : ''}
        ${line('移動速度', (movement(index) / travelFactor(s) / movement(3)).toFixed(2) + '倍')}
        ${level && level < levelCap(index) ? line('次のレベルの攻撃力', fmt(unitPower(s, index, level + 1))) : ''}
        ${next ? line('次の節目突破', `Lv.${next.level} で ×${next.powerMult}倍（コスト ×${next.costMult}倍）`) : ''}`
    })
  }

  private statBlock() {
    const s = this.hooks.game().s
    return [
      line('現在の階', `第${s.tower}塔　${s.floor}階　${WORLD_NAMES[world(s.floor, s.tower)]}`), line('最高記録', recordName(s.best) + '突破'),
      line('雇った仲間', `${s.levels.filter(Boolean).length - 1}体`),
      line('出撃中の仲間', (this.hooks.game().army.length - this.hooks.game().demons) + '体'),
      line('相棒', FAMILIARS[s.familiar]?.name ?? 'なし'),
      line('達成した目標', fmt(s.goal)),
      line('累計撃破数', fmt(s.kills) + '体'), line('倒した強敵', fmt(s.raids) + '体'), line('スライム召喚数', fmt(s.summons) + '体'),
      line('獲得ゴールド累計', fmt(s.earned) + ' G'), line('転生回数', s.rebirths + '回'),
      line('プレイ時間', timeText(s.seconds)),
    ].join('')
  }

  statistics() {
    const s = this.hooks.game().s
    this.show(`${icon(6)}ゴールドと戦績`, `
      ${line('所持ゴールド', fmt(s.gold) + ' G')}
      ${line('通常の放置収入', fmt(garrisonRate(s) * 60) + ' G / 分')}
      ${line('留守中の収入', fmt(offlineReward(s, 3600)) + ' G / 時間')}
      <p class="fine">${absence(s)}</p>
      <h3>戦績</h3>${this.statBlock()}`)
  }

  settings() {
    const labels: Record<Exclude<keyof Options, 'panel'>, string> = {
      sound: '効果音', music: 'BGM', motion: '画面の揺れ・演出', damage: 'ダメージ表示',
    }
    this.show('設定と戦績', `
      ${Object.entries(labels).map(([key, label]) => {
        const value = this.options[key as keyof Options]
        return `<button class="setting" data-opt="${key}" aria-pressed="${value}"><span>${label}</span><b>${value ? 'ON' : 'OFF'}</b></button>`
      }).join('')}
      ${wide('howto', '遊び方を見る')}
      <h3>セーブデータ</h3>
      <p class="fine">${this.hooks.canSave() ? 'このブラウザに自動保存されます。移動や機種変更の前にファイルに保存できます。' :
        'この環境では自動保存できません。「書き出す」で進行を保存してください。'}</p>
      <div class="button-pair"><button id="export" class="raised secondary">書き出す</button><button id="import" class="raised secondary">読み込む</button></div>
      <h3>戦績</h3>${this.statBlock()}`)
    for (const button of this.sheet.querySelectorAll<HTMLButtonElement>('[data-opt]')) {
      const key = button.dataset.opt as keyof Options
      button.onclick = () => {
        const on = !this.options[key]
        this.options[key] = on
        this.hooks.syncOptions()
        button.setAttribute('aria-pressed', String(on))
        button.querySelector('b')!.textContent = on ? 'ON' : 'OFF'
      }
    }
    el('howto').onclick = () => this.help(true)
    el('export').onclick = () => this.download(encode(this.hooks.game().s, this.options))
    el('import').onclick = () => el('reader').click()
  }

  // All of them stand there from the beginning. Whoever has not joined yet is a silhouette with a price.
  companions() {
    const game = this.hooks.game(), s = game.s
    let chosen = s.familiar < 0 ? PAL_ORDER[0] : s.familiar
    this.show(`${icon(3)}相棒${purse}`, `
      <div class="companions">
        ${PAL_ORDER.map(i => `<button data-pick="${i}" class="companion"></button>`).join('')}
      </div>
      <div class="familiar-card" id="familiar-card" aria-live="polite"></div>
      <button id="take" class="raised wide"></button>
      <p class="fine">相棒は転生後も残ります。</p>`)
    const buttons = [...this.sheet.querySelectorAll<HTMLButtonElement>('[data-pick]')]
    const paint = (burst = false) => {
      setAmount(el('purse'), fmt(s.gems))
      for (const button of buttons) {
        const i = Number(button.dataset.pick), { name, sprite, gems } = FAMILIARS[i]
        const look = i === s.familiar ? '同行中' : s.pals[i] ? name : canBefriend(s, i) ? 'open' : 'poor'
        button.setAttribute('aria-pressed', String(i === chosen))
        if (button.dataset.look === look) continue
        button.dataset.look = look
        button.classList.toggle('waiting', !s.pals[i])
        button.setAttribute('aria-label', s.pals[i] ? name + (i === s.familiar ? ' 同行中' : '') : `？？？　魔晶石${gems}個`)
        button.innerHTML = portrait(sprite) + (s.pals[i] ? `<span>${look}</span>` : gemPrice(gems))
      }
      const { name, sprite, gems, effect, color } = FAMILIARS[chosen], mine = s.pals[chosen] > 0, along = chosen === s.familiar
      const card = el('familiar-card'), take = el('take'), face = portrait(sprite)
      card.classList.toggle('waiting', !mine)
      card.style.setProperty('--shine', mine ? color : '')
      card.innerHTML = `<span class="pal-look">${burst ? celebrate(face) : face}</span>
        <div>${mine ? `<b>${name}</b><span>${phrased(effect)}</span>` : '<b>？？？</b>'}</div>`
      take.classList.toggle('gold', !mine)
      take.setAttribute('aria-disabled', String(mine ? along : !canBefriend(s, chosen)))
      take.innerHTML = !mine ? '解放する' + gemPrice(gems) : along ? '一緒に冒険中' : `${name}を連れていく`
      hydrateImages(this.sheet, this.art)
    }
    for (const button of buttons) button.onclick = () => {
      chosen = Number(button.dataset.pick)
      paint()
    }
    el('take').onclick = () => {
      if (game.befriend(chosen)) paint(this.options.motion)
      else if (game.chooseFamiliar(chosen)) this.sheet.close()
    }
    paint()
  }

  // Everybody and everything the player has come across. A page counts as read once its chapter has been open.
  book() {
    const s = this.hooks.game().s, fresh = new Set(s.news)
    this.show(`${icon(BOOK)}図鑑　${found(s)}種`, `
      <div class="book">
        <div class="chapters">${CHAPTERS.map((c, i) => `<button data-chapter="${i}">${c.name}<i hidden></i></button>`).join('')}</div>
        <div class="page" id="page" aria-live="polite"></div>
        <div class="pages" id="pages"></div>
      </div>`)
    const tabs = [...this.sheet.querySelectorAll<HTMLButtonElement>('[data-chapter]')]
    const unread = (chapter: number) => CHAPTERS[chapter].pages(s).some(page => s.news.includes(page.key))
    const turn = (chapter: number) => {
      const pages = readable(s, chapter), grid = el('pages')
      grid.innerHTML = pages.map(page => `<button class="companion${page.known ? '' : ' waiting'}" aria-label="${page.known ? page.name : '？？？'}">
        ${picture(page)}${fresh.has(page.key) ? '<em class="new-mark">NEW</em>' : ''}</button>`).join('')
      const buttons = [...grid.children] as HTMLElement[]
      const read = (index: number) => {
        const page = pages[index]
        buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)))
        el('page').innerHTML = `<span class="plate${page.known ? '' : ' waiting'}">${picture(page)}</span>
          <div>${page.known ? `<b>${stagedName(page.name, page.stage ?? 0)}</b><span>${phrased(page.line)}</span><small>${page.note}</small>` : '<b>？？？</b>'}</div>`
        hydrateImages(el('page'), this.art)
      }
      buttons.forEach((b, i) => { b.onclick = () => read(i) })
      hydrateImages(grid, this.art)
      const first = Math.max(0, pages.findIndex(page => fresh.has(page.key)))
      read(first)
      grid.scrollTop = 0
      buttons[first].scrollIntoView({ block: 'nearest' })
      s.news = s.news.filter(key => !pages.some(page => page.key === key))
      tabs.forEach((tab, i) => {
        tab.setAttribute('aria-pressed', String(i === chapter))
        tab.querySelector('i')!.hidden = !unread(i)
      })
    }
    tabs.forEach((tab, i) => { tab.onclick = () => turn(i) })
    turn(Math.max(0, CHAPTERS.findIndex((_, i) => unread(i))))
  }

  // Gems make a chosen unit stronger for good. The dialog stays open while the player decides how far to go.
  evolve(index?: number) {
    const game = this.hooks.game(), s = game.s
    const met = shopOrder().filter(i => s.met[i])
    // The one that has come furthest is the player's favourite. Until there is one, the bat makes the case.
    const favorite = met.reduce((best, i) => s.evolved[i] > s.evolved[best] ? i : best, 1)
    let chosen = index ?? favorite
    this.show(`${icon(3)}進化${purse}`, `
      <div class="companions evolvers">
        ${met.map(i => `<button data-evolve="${i}" class="companion"></button>`).join('')}
      </div>
      <div class="evolve-stage" id="evolve-stage" aria-live="polite"></div>
      <button id="evolve" class="raised gold wide"></button>
      <p class="fine">進化は転生後も続きます。</p>`)
    const buttons = [...this.sheet.querySelectorAll<HTMLButtonElement>('[data-evolve]')]
    let lastRise = -Infinity
    const paint = (burst = false) => {
      setAmount(el('purse'), fmt(s.gems))
      for (const button of buttons) {
        const i = Number(button.dataset.evolve), stage = s.evolved[i]
        button.setAttribute('aria-pressed', String(i === chosen))
        if (button.dataset.stage === String(stage)) continue
        button.dataset.stage = String(stage)
        button.setAttribute('aria-label', unitName(s, i))
        button.innerHTML = portrait(UNITS[i].sprite, stage) + stagedName('', stage)
      }
      const { name, sprite } = UNITS[chosen], stage = s.evolved[chosen]
      const power = (n: number) => '×' + Math.round(stagePower(n) * 10) / 10
      const now = portrait(sprite, stage)
      el('evolve-stage').innerHTML = `
        ${burst ? evolution(now, stage, performance.now() - lastRise < 400) : `<span class="evolve-look">${now}</span>`}${svg('chevron')}
        <span class="evolve-look">${portrait(sprite, stage + 1)}</span>
        <strong>${stagedName(name, stage)}</strong><i></i><strong>${stagedName(name, stage + 1)}</strong>
        <b class="current-power">${power(stage)}</b><span>攻撃力</span><b class="next">${power(stage + 1)}</b>`
      if (burst) lastRise = performance.now()
      const price = evolveCost(s, chosen), button = el('evolve')
      button.setAttribute('aria-disabled', String(!canEvolve(s, chosen)))
      button.innerHTML = price ? '進化させる' + gemPrice(price) : '最大まで進化'
      hydrateImages(this.sheet, this.art)
    }
    for (const button of buttons) button.onclick = () => {
      chosen = Number(button.dataset.evolve)
      paint()
    }
    el('evolve').onclick = () => { if (game.evolve(chosen)) paint(this.options.motion) }
    paint()
    buttons.find(b => Number(b.dataset.evolve) === chosen)?.scrollIntoView({ block: 'nearest' })
  }

  chest(openRemaining = false) {
    const game = this.hooks.game()
    const count = game.s.chests
    if (count <= 0) {
      if (this.sheet.open) this.sheet.close()
      return
    }
    this.show(`${icon(2)}宝箱を開ける`, `
      <div class="chest-view">
        <button id="chest-open" class="chest-stage" aria-label="宝箱をタップして開ける">
          <span class="chest-rays" aria-hidden="true"></span>
          <span class="chest-aura" aria-hidden="true"></span>
          <span class="chest-box">${icon(2, 'chest-img')}</span>
          <span class="chest-hint">タップして開ける！</span>
        </button>
        <p class="chest-sub">中には永続効果を持つ秘宝が入っています。</p>
        <button id="chest-open-btn" class="raised gold wide">宝箱を開ける</button>
        ${count > 1 ? `<button id="chest-open-all" class="raised secondary wide">まとめて全部開ける（${fmt(count)}個）</button>` : ''}
      </div>`)
    const open = (all: boolean) => {
      if (this.pending) {
        const done = this.pending
        this.clearReveal()
        done()
        return
      }
      const single = all ? null : game.openChest()
      const rewards = all ? game.openAllChests() : single ? [single] : []
      if (!rewards.length) { this.sheet.close(); return }
      this.hooks.chestOpened()
      const finish = () => {
        if (single) this.showChestReward(single)
        else this.showChestSummary(rewards)
      }
      if (!this.options.motion) { finish(); return }
      const box = el('chest-open')
      const best = rewards.reduce((rank, r) => Math.max(rank, relicRank(r.relic)), 0)
      const duration = chargeChest(box, best)
      box.querySelector('.chest-hint')!.textContent = all ? '一斉開封中…' : '開封中…'
      box.setAttribute('aria-label', '演出を飛ばして結果を見る')
      const oneBtn = el<HTMLButtonElement>('chest-open-btn')
      const allBtn = document.getElementById('chest-open-all') as HTMLButtonElement | null
      const skipBtn = all && allBtn ? allBtn : oneBtn
      skipBtn.textContent = 'すぐに結果を見る'
      if (allBtn) (skipBtn === allBtn ? oneBtn : allBtn).disabled = true
      this.stopShake = this.hooks.chestShake(duration)
      this.pending = finish
      this.revealTimer = window.setTimeout(() => {
        this.clearReveal()
        if (this.sheet.open) finish()
      }, duration)
    }
    el('chest-open').onclick = el('chest-open-btn').onclick = () => open(false)
    const allBtn = document.getElementById('chest-open-all')
    if (allBtn) allBtn.onclick = () => open(true)
    if (openRemaining) open(true)
  }

  private showChestReward(reward: ChestReward) {
    const game = this.hooks.game()
    const relic = RELICS[reward.relic]
    const bonus = (level: number) => amountTag(relicBonus(reward.relic, level, game.s.glow))
    const left = game.s.chests
    const rank = relicRank(reward.relic)
    this.hooks.chestFanfare(reward.first, rank)
    const badge = reward.first ? 'NEW!' : `Lv.${reward.level - 1} → Lv.${reward.level}`
    this.show(`${icon(2)}秘宝を獲得！`, `
      <div class="chest-view">
        <div class="chest-stage revealed${rank ? ' discovery' : ''}" ${ranked(reward.relic)}>
          ${relicCrest(reward)}
          <span class="chest-tag${reward.first ? ' new' : ''}">${rankTag(reward.relic)}${badge}</span>
          <strong class="chest-name">${relic.name}${game.s.glow === reward.relic ? '　×2' : ''}</strong>
          <span class="chest-effect">${relic.effect} <b>${reward.first ? '' : bonus(reward.level - 1) + ' → '}${bonus(reward.level)}</b></span>
        </div>
        ${left > 0
          ? `<button id="chest-next" class="raised gold wide">次の宝箱を開ける（残り ${fmt(left)}個）</button>
             <div class="button-pair">
               <button id="chest-open-all" class="raised secondary">全部開ける</button>
               <button id="chest-done" class="raised secondary">あとで開ける</button>
             </div>`
          : `<button id="chest-done" class="raised gold wide">塔へ戻る</button>`}
      </div>`)
    const next = document.getElementById('chest-next')
    if (next) next.onclick = () => this.chest()
    const allBtn = document.getElementById('chest-open-all')
    if (allBtn) allBtn.onclick = () => this.chest(true)
    el('chest-done').onclick = () => this.sheet.close()
  }

  private showChestSummary(rewards: ChestReward[]) {
    const grouped = new Map<number, { relic: number, added: number, level: number, first: boolean }>()
    for (const r of rewards) {
      const prev = grouped.get(r.relic)
      if (prev) {
        prev.added++
        prev.level = r.level
      } else {
        grouped.set(r.relic, { relic: r.relic, added: 1, level: r.level, first: r.first })
      }
    }
    // One reveal per batch, for the best find. The rarest rank leads the list, and in every rank what is new.
    const rank = (item: { relic: number }) => relicRank(item.relic)
    const items = [...grouped.values()].sort((a, b) => rank(b) - rank(a) || Number(b.first) - Number(a.first) || relicFloor(b.relic) - relicFloor(a.relic))
    const best = items[0], bestRank = rank(best)
    this.hooks.chestFanfare(best.first, bestRank)
    this.show(`${icon(2)}宝箱 ${fmt(rewards.length)}個を開封！`, `
      <div class="chest-view">
        ${bestRank ? `<div class="chest-banner-burst discovery" ${ranked(best.relic)}>
          ${relicCrest(best)}
          <strong class="chest-name">${rankTag(best.relic)}${RELICS[best.relic].name}</strong>
        </div>` : `<div class="chest-banner-burst">
          <span class="chest-flash" aria-hidden="true"></span>
          <span class="chest-sparks" aria-hidden="true">${sparksMarkup}</span>
          <p class="chest-summary-lead">獲得した秘宝がすべて反映されました</p>
        </div>`}
        <div class="chest-loot-grid">
          ${items.map((item, idx) => {
            const relic = RELICS[item.relic]
            const heading = idx && rank(items[idx - 1]) === rank(item) ? '' : `<h3 class="rank-head" ${ranked(item.relic)}>${RANKS[rank(item)].name}</h3>`
            return `${heading}<div class="chest-loot-item" ${ranked(item.relic, `;--stagger:${Math.min(280, idx * 35)}ms`)}>
              ${icon(relic.art)}
              <span>
                <b>${relic.name}</b>
                <small>${item.first ? '<em class="new-mark">NEW!</em> ' : ''}+${item.added}（Lv.${item.level}）</small>
                <small class="loot-eff">${relicStatText(item.relic, item.level, this.hooks.game().s.glow)}</small>
              </span>
            </div>`
          }).join('')}
        </div>
        <button id="chest-done" class="raised gold wide">塔へ戻る</button>
      </div>`)
    el('chest-done').onclick = () => this.sheet.close()
  }

  // Fills a part of the dialog that follows the game, now and with every update from here on.
  private follow(id: string, facts: () => string) {
    const node = el(id)
    let shown = ''
    this.live = () => {
      const now = facts()
      if (now !== shown) node.innerHTML = shown = now
    }
    this.live()
  }

  // The battle goes on behind the question, and what a rebirth brings grows with it.
  confirmRebirth() {
    const { gold, slime, allies } = newLife(this.hooks.game().s)
    const start = [fmt(gold) + ' G', allies.length ? `仲間+${allies.length}体` : '', slime > 1 ? 'スライムLv.' + slime : '']
    this.show(`${icon(3)}魔王の転生`, `<div id="rebirth-preview"></div>
      <p>1階から${start.filter(Boolean).map(text => `<em>${text}</em>`).join('、')}で再出発。仲間の雇用、軍のレベル、魔法はリセットされます。</p>
      <p class="fine">相棒・進化・秘宝・宝箱・契約・魔晶石・戦績は残ります。</p>
      ${confirmButtons('転生する')}`)
    this.follow('rebirth-preview', () => {
      const s = this.hooks.game().s, chests = rebirthChests(s)
      setText(el('accept'), s.summit ? `第${s.tower + 1}塔へ` : '転生する')
      return `<h3>第${s.tower}塔　${fmt(cleared(s))}階突破</h3>
        ${s.summit ? `<p>次は第${s.tower + 1}塔へ進みます。</p>` : ''}
        ${line('魔晶石', '+' + rebirthGems(s).toLocaleString('en-US') + ' 個')}
        ${chests ? line('宝箱', '+' + chests + ' 個') : ''}`
    })
    el('cancel').onclick = () => this.sheet.close()
    el('accept').onclick = () => {
      this.sheet.close()
      this.hooks.reincarnate()
    }
  }

  welcome({ seconds, full, gold }: Report, late: string) {
    this.show(`${icon(5)}おかえりなさい`, `
      <p>留守の間、魔物たちがゴールドを集めてくれました。</p>
      <div id="away-report">${line('放置時間', timeText(seconds) + (full ? '（上限）' : ''))}
        ${line('ゴールド獲得', '＋' + fmt(gold) + ' G')}
        ${late ? line('前回のデイリー', late) : ''}</div>
      ${wide('continue', '塔へ戻る')}`)
    el('continue').onclick = () => this.sheet.close()
  }

  // A question that cannot wait. The game goes on once one of the buttons has closed it.
  private ask(title: string, body: string) {
    this.show(title, body)
    this.sheet.classList.add('asking')
    el('ok').onclick = () => this.sheet.close()
  }

  elsewhere() {
    this.ask('別の画面で遊んでいます', wide('ok', 'こちらで遊ぶ'))
  }

  // Nothing is lost: the record stays where it is, and a later version may be able to read it.
  unreadable(raw: string, older: boolean) {
    this.ask('記録を読めませんでした', `
      <p>記録は残っています。更新すると元に戻ることがあります。</p>
      <button class="raised gold wide" id="reload">更新する</button>
      <div class="button-pair"><button class="raised secondary" id="export">記録を書き出す</button>
        <button class="raised secondary" id="ok">${older ? '前の記録で遊ぶ' : '最初から遊ぶ'}</button></div>`)
    el('reload').onclick = () => location.reload()
    el('export').onclick = () => this.download(raw)
  }

  private download(raw: string) {
    const a = document.createElement('a'), now = new Date(), two = (n: number) => String(n).padStart(2, '0')
    a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
    a.download = `maou-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }

  private async importFile() {
    const reader = el<HTMLInputElement>('reader')
    const file = reader.files?.[0]
    if (!file) return
    reader.value = ''
    let snap: Snapshot | null = null
    try {
      if (file.size <= 32000) snap = decode(await file.text())
    } catch { /* A file can become unavailable after selection. */ }
    if (!snap) {
      this.show('読み込めませんでした', `<p>転生スライムの逆襲のセーブファイル（JSON）を選んでください。現在のデータは変更されていません。</p>${wide('back', '設定に戻る')}`)
      el('back').onclick = () => this.settings()
      return
    }
    this.show('セーブデータを読み込む', `${line('到達階', `第${snap.s.tower}塔　${snap.s.floor}階`)}${line('所持ゴールド', fmt(snap.s.gold) + ' G')}
      ${line('転生回数', snap.s.rebirths + '回')}<p>現在の進行と設定を、このデータで上書きします。</p>
      ${confirmButtons('読み込む')}`)
    el('cancel').onclick = () => this.settings()
    el('accept').onclick = () => {
      this.sheet.close()
      this.hooks.load(snap)
      this.hooks.toast('セーブデータを読み込みました')
    }
  }
}
