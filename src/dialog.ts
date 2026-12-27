import { el } from './menu.ts'
import { hydrateImages, icon, portrait } from './sprites.ts'
import type { Art } from './sprites.ts'
import type { Game } from './game.ts'
import type { Options, Snapshot } from './save.ts'
import { decode, encode } from './save.ts'
import {
  LEVEL_CAP, OFFLINE_CAP, PRESTIGE_FLOOR, UNITS, WORLD_NAMES, cleared, fmt, garrisonRate, maxDemons, nextRank, pace,
  world, rebirthGems, spawnPeriod, swings, timeText, unitPower, unitCost,
} from './rules.ts'

const line = (label: string, detail: string | number) =>
  `<div class="data"><span>${label}</span><b>${detail}</b></div>`
const wide = (id: string, name: string) => `<button class="raised wide" id="${id}">${name}</button>`
const confirmButtons = (action: string) =>
  `<div class="button-pair"><button class="raised secondary" id="cancel">キャンセル</button>
    <button class="raised gold" id="accept">${action}</button></div>`

interface Hooks {
  game: () => Game
  beforeOpen: () => void
  toast: (text: string) => void
  syncOptions: () => void
  load: (file: Snapshot) => void
  reincarnate: () => void
  canSave: () => boolean
}

export class Dialogs {
  readonly sheet = el<HTMLDialogElement>('sheet')
  private options: Options
  private art: Art
  private hooks: Hooks

  constructor(options: Options, art: Art, hooks: Hooks) {
    this.options = options
    this.art = art
    this.hooks = hooks
    el('close').onclick = () => this.sheet.close()
    this.sheet.addEventListener('click', e => {
      if (e.target !== this.sheet) return
      const r = this.sheet.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.sheet.close()
    })
    el('reader').addEventListener('change', () => void this.importFile())
    el('settings').onclick = () => this.settings()
    el('guide').onclick = () => this.help(false)
    el('gold-info').onclick = () => this.statistics()
  }

  private show(title: string, body: string) {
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
    this.show(`${icon(1)}遊び方`, `
      <h3>スライムを呼んで、塔を登ろう</h3>
      <p>塔か「スライムを召喚」をタップ。長押しで連続召喚できます。同時召喚数の上限に達するとロックされ、戦場のスライムが退場するまで新たに召喚できません。魔法タブの「召喚レベル」を上げると上限が増えます。</p>
      <h3>仲間が自動で戦う</h3>
      <p>敵を倒して得たゴールドでスライムを強化し、魔物たちを雇いましょう。最強の切り札「魔王」も最後に加わります。倒れた仲間も何度でも出現します。「強化」は長押しで続けて買えます。名前を押すと能力を確認できます。</p>
      <p>Lv.10で攻撃力が1.6倍に。以降Lv.20、40、60…と20の倍数に達するたびに2倍になります。顔の下のゲージが、次の倍率までの進み具合です。タブの赤い印は、新しく雇える仲間や強化できる魔法、手に入れた秘宝などの知らせです。</p>
      <h3 class="sheet-only">塔を広く見る</h3>
      <p class="sheet-only">開いているタブをもう一度押すか、メニューの上端を下へ引っ張ると、塔が画面いっぱいに広がります。どのタブを押してもメニューは戻ります。</p>
      <h3>ボスには魔法を</h3>
      <p>召喚ボタンの左で攻撃力、右で獲得ゴールドが一時的に上がります。5階ごとに秘宝、10階ごとにボスが出現。ボスを30秒以内に倒すと魔晶石とゴールドが増えます。時間を過ぎても戦いは続きます。</p>
      <h3>放置と転生</h3>
      <p>戦闘を始めると、閉じている間も魔物が最大8時間分のゴールドを稼ぎます。${PRESTIGE_FLOOR}階を突破すれば転生できます。</p>
      <p>初回の転生で「自動強化」が解放されます。オンにすると、戦闘中は10秒ごとに所持金の半分までを使って、未雇用の魔物と安い強化を優先します。</p>
      <p class="fine">キーボード　スペースで召喚、1・2で魔法、Escで閉じる</p>
      ${back ? wide('back', '設定に戻る') : wide('ok', '塔へ戻る')}`)
    if (back) el('back').onclick = () => this.settings()
    else el('ok').onclick = () => this.sheet.close()
  }

  inspect(index: number) {
    const s = this.hooks.game().s, u = UNITS[index], level = s.levels[index]
    const next = nextRank(level)
    const attack = unitPower(s, index, level || 1)
    this.show(`${portrait(u.sprite)}${u.name}　${level ? 'Lv.' + level : '未雇用'}`, `
      <p>${index === 0 ? 'タップで召喚。最前線へ駆け寄り、敵を攻撃します。上限に達すると枠が空くまでロックされます。' :
        '一度雇うと、転生するまで自動で何度でも現れます。'}</p>
      ${line(level ? '攻撃力' : '雇用時の攻撃力', fmt(attack))}
      ${line('攻撃間隔', pace(s, index).toFixed(2) + '秒')}
      ${line('1体の攻撃回数', swings(s, index) + '回')}
      ${index === 0 ? line('同時召喚数', maxDemons(s) + '体') :
        line('出現間隔', spawnPeriod(s, index).toFixed(2) + '秒')}
      ${level && level < LEVEL_CAP ? line('次のレベルの攻撃力', fmt(unitPower(s, index, level + 1))) : ''}
      ${next <= LEVEL_CAP ? line('次の倍率ボーナス', 'Lv.' + next + ' で' + (next === 10 ? '1.6' : '2') + '倍') : ''}
      ${level < LEVEL_CAP ? wide('single-buy', (level ? '1レベル強化' : '雇用') + '　' + fmt(unitCost(index, level)) + ' G') : ''}
      <p id="buy-help" class="fine"></p>`)
    if (level < LEVEL_CAP) {
      el('single-buy').onclick = () => {
        if (this.hooks.game().train(index)) this.inspect(index)
        else el('buy-help').textContent = 'ゴールドが足りません。'
      }
    }
  }

  private statBlock() {
    const s = this.hooks.game().s
    return [
      line('現在の階', WORLD_NAMES[world(s.floor)] + '　' + s.floor + '階'), line('最高記録', s.best + '階突破'),
      line('累計撃破数', fmt(s.kills) + '体'), line('スライム召喚数', fmt(s.summons) + '体'),
      line('獲得ゴールド累計', fmt(s.earned) + ' G'), line('転生回数', s.rebirths + '回'),
      line('プレイ時間', timeText(s.seconds)),
    ].join('')
  }

  statistics() {
    const s = this.hooks.game().s
    this.show(`${icon(6)}ゴールドと戦績`, `
      ${line('所持ゴールド', fmt(s.gold) + ' G')}
      ${line('放置収入', fmt(garrisonRate(s) * 60) + ' G / 分')}
      <p class="fine">魔物の強さと到達階に応じて、敵を倒した報酬に加えて毎秒ゴールドが入ります。閉じている間も最大8時間分貯まります。</p>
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
    el('export').onclick = () => this.exportFile()
    el('import').onclick = () => el('reader').click()
  }

  confirmRebirth() {
    const s = this.hooks.game().s
    this.show(`${icon(3)}魔王の転生`, `<h3>${cleared(s)}階突破　魔晶石 +${rebirthGems(s)}</h3>
      <p>1階から再び塔を登ります。全員の攻撃力にさらに<em>25%</em>が加算されます。</p>
      ${line('引き継ぐもの', '秘宝・契約・魔晶石・戦績')}
      ${line('最初に戻るもの', '階・ゴールド・魔王軍・魔法')}
      <p class="fine">転生を確定すると元の階には戻れません。</p>
      ${confirmButtons('転生する')}`)
    el('cancel').onclick = () => this.sheet.close()
    el('accept').onclick = () => {
      this.sheet.close()
      this.hooks.reincarnate()
    }
  }

  offline(seconds: number, amount: number) {
    this.show(`${icon(5)}おかえりなさい`, `
      <p>留守の間、魔物たちがゴールドを集めてくれました。</p>
      ${line('放置時間', timeText(Math.min(OFFLINE_CAP, seconds)) + (seconds > OFFLINE_CAP ? '（上限）' : ''))}
      ${line('ゴールド獲得', '＋' + fmt(amount) + ' G')}
      ${wide('continue', '塔へ戻る')}`)
    el('continue').onclick = () => this.sheet.close()
  }

  private exportFile() {
    const blob = new Blob([encode(this.hooks.game().s, this.options)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'maou-' + new Date().toISOString().slice(0, 10) + '.json'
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
      this.show('読み込めませんでした', `<p>魔王の塔のセーブファイル（JSON）を選んでください。現在のデータは変更されていません。</p>${wide('back', '設定に戻る')}`)
      el('back').onclick = () => this.settings()
      return
    }
    this.show('セーブデータを読み込む', `${line('到達階', snap.s.floor + '階')}${line('所持ゴールド', fmt(snap.s.gold) + ' G')}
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
