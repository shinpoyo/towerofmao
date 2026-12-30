import { Absence } from './away.ts'
import type { Report } from './away.ts'
import { Game } from './game.ts'
import type { GameEvent } from './game.ts'
import {
  BOSS_NAMES, DEEP, FAMILIARS, GIANT, MAGIC, MORALE_PCT, PRESTIGE_FLOOR, RAID_LAPS, SLIME_VARIANTS, bossIndex,
  crossedMilestones, floorAbove, floorBelow, fmt, maxDemons, raiding, relicAmount, relicBonus, skyWait, spanText, spellDuration, spellEncore, spellFacts, spellRest, timeText,
  unitName, world,
} from './rules.ts'
import type { Progress } from './rules.ts'
import { guided, tasks } from './goals.ts'
import type { Place } from './goals.ts'
import { encode, newOptions, readSave, writeSave } from './save.ts'
import type { Snapshot } from './save.ts'
import { Sound } from './audio.ts'
import { Scene } from './scene.ts'
import type { Cover } from './scene.ts'
import { hydrateImages, loadArt, icon, portrait } from './sprites.ts'
import { Menu, el, setAmount, setText } from './menu.ts'
import { Dialogs, lateText } from './dialog.ts'
import { rebirthShow } from './rewards.ts'
import type { Rebirth } from './rewards.ts'
import { Hint } from './hint.ts'
import { Quest } from './quest.ts'
import { Embers } from './embers.ts'
import { updateSkyChest } from './sky.ts'

// After this many slimes everybody knows how to call them. The button then tells them apart from the allies instead.
const SCHOOLING = 50

// Whoever was away for ten minutes gets a full report. Anything shorter is told in passing.
const LONG_ABSENCE = 600
const SHORT_ABSENCE = 10
// No slow device explains so many seconds between two pictures: the page was held back, or the device was asleep.
const LAPSE = 2

// Quests change at midnight, by the clock of the device.
function localDay() {
  const now = new Date()
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5
}

async function boot() {
  const art = await loadArt()
  hydrateImages(document, art)
  const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')!
  favicon.href = art.items[8].toDataURL()

  let storageReady = true
  let savedAt = 0
  // How far the game had come at the last save of this window.
  let lastSaved = 0
  let uiClock = 0
  // The player looks on, is gone, or is back while the army still catches up on the time in between.
  let presence: 'here' | 'gone' | 'back' = 'here'
  let background = 0
  const absence = new Absence()
  let news!: Report & { late: string }
  let greeted = false
  let noticeTimer = 0
  let toastTimer = 0
  let denyTimer = 0
  let chestPopTimer = 0
  let rebirthTimer = 0
  let rebirthLeave = 0
  const rebirthFx = el('rebirth-fx')
  function dismissRebirth(immediate = false) {
    clearTimeout(rebirthTimer)
    clearTimeout(rebirthLeave)
    rebirthTimer = rebirthLeave = 0
    if (rebirthFx.hidden) return
    sound.cancelRebirth()
    if (immediate || !options.motion) {
      rebirthFx.hidden = true
      rebirthFx.classList.remove('leaving')
      rebirthFx.innerHTML = ''
      return
    }
    rebirthFx.classList.add('leaving')
    rebirthLeave = window.setTimeout(() => {
      rebirthLeave = 0
      rebirthFx.hidden = true
      rebirthFx.classList.remove('leaving')
      rebirthFx.innerHTML = ''
    }, 210)
  }
  function showRebirth(s: Progress, reward: Rebirth) {
    dismissRebirth(true)
    rebirthFx.innerHTML = rebirthShow(s, reward)
    hydrateImages(rebirthFx, art)
    rebirthFx.hidden = false
    rebirthTimer = window.setTimeout(() => dismissRebirth(), options.motion ? 3300 : 1600)
  }
  rebirthFx.onclick = () => dismissRebirth()
  let now = performance.now()
  let held = false, repeatAt = 0
  let captured: number | null = null
  let lockedUntil = 0
  let smoothUntil = 0
  const summon = el('summon')
  const tower = el<HTMLCanvasElement>('tower')

  function read() {
    try { return readSave(localStorage) }
    catch { storageReady = false; return null }
  }
  const snap = read()
  const options = snap?.options ?? newOptions(matchMedia('(prefers-reduced-motion: reduce)').matches)
  let game = new Game(snap?.s)
  const sound = new Sound(options)
  const scene = new Scene(tower, () => game, art, options)
  const sheet = new Dialogs(options, art, {
    game: () => game, beforeOpen: () => { release(); hint.close() }, toast, syncOptions, load: restore,
    reincarnate: () => game.rebirth(), canSave: () => storageReady,
    chestOpened: () => { save(); renderHud() },
    chestShake: duration => sound.chestShake(duration),
    chestFanfare: (first, rank) => sound.chestOpen(first, rank),
  })
  const menu = new Menu(() => game, art, !options.panel, {
    notify: toast, inspect: i => sheet.inspect(i), rebirth: () => sheet.confirmRebirth(), click: () => sound.click(),
    companions: () => sheet.companions(),
    evolve: () => sheet.evolve(),
    chest: () => sheet.chest(),
    book: () => sheet.book(),
    lead: place => lead(place),
    reward: (from, prize, amount) => quest.rise(from, prize, amount),
    autoChanged: () => {
      toast(game.s.autoTrain ? '10秒ごとに所持金の半分まで自動で雇用・強化します' : '自動強化をオフにしました')
      save()
    },
    folded: closed => {
      options.panel = !closed
      follow()
      save()
    },
    pulled: follow,
  })
  const quest = new Quest(() => game, art, options, lead)
  // Whether the goal hangs over the tower, as far as the camera knows.
  let hung = false
  const hint = new Hint()
  const dust = document.querySelector<HTMLCanvasElement>('.sky-dust')!
  let embers = new Embers(dust)
  game.emit = react

  // While the game is out of sight, a phone may take back the memory of its graphics chip. The tower is then drawn anew
  // with the next picture, but every picture that was painted once and kept has come back empty.
  tower.addEventListener('contextrestored', async () => {
    Object.assign(art, await loadArt())
    scene.renew()
    embers = new Embers(dust)
  })

  // What lies over the tower on phones, taken from the layout so that a sheet in motion does not matter.
  function cover(): Cover | null {
    if (menu.layout === 'wide') return null
    const bar = document.querySelector<HTMLElement>('.actions')!
    const pane = menu.layout === 'sheet' ? el('pane').offsetHeight : 0
    const controls = bar.offsetParent!.clientHeight - bar.offsetTop
    const lift = menu.folded ? 0 : pane
    // The goal hangs over the tower. It moves the camera, but it never makes the tower smaller.
    const chip = -Math.min(0, quest.chip.offsetTop)
    const title = document.querySelector<HTMLElement>('h1')!
    return {
      top: document.querySelector<HTMLElement>('.topbar')!.offsetHeight,
      bottom: controls + lift + chip, most: controls + pane, hidden: lift,
      title: game.s.started ? 0 : title.offsetTop + title.offsetHeight,
    }
  }
  function follow(offset = 0) {
    const now = cover()
    if (now) scene.uncover({ ...now, bottom: now.bottom - offset, hidden: now.hidden - offset })
    smoothUntil = performance.now() + 500
  }
  function fit() {
    hint.close()
    menu.arrange()
    scene.resize(cover())
  }

  function toast(message: string) {
    const node = el('toast')
    clearTimeout(toastTimer)
    node.textContent = message
    node.hidden = false
    toastTimer = window.setTimeout(() => { node.hidden = true }, 2200)
  }

  function notice(image: number, message: string, duration = 2500) {
    const node = el('notice')
    clearTimeout(noticeTimer)
    node.innerHTML = icon(image) + '<span></span>'
    node.querySelector('span')!.textContent = message
    hydrateImages(node, art)
    node.hidden = false
    noticeTimer = window.setTimeout(() => { node.hidden = true }, duration)
  }

  // Draws the eye to a control that is already in view.
  function beckon(node: HTMLElement) {
    const size = options.motion ? 'scale(1.06)' : 'none'
    node.animate([{ transform: 'none', filter: 'none' }, { transform: size, filter: 'brightness(1.5)' }, { transform: 'none', filter: 'none' }],
      { duration: 340, iterations: 2, easing: 'ease-in-out' })
  }

  // An unfinished goal leads to the place where it is met.
  function lead(place: Place) {
    const s = game.s
    sound.unlock()
    sound.click()
    switch (place) {
      case 'summon': beckon(summon); break
      case 'army': menu.show(0); el('rows').scrollTo({ top: 0 }); break
      case 'hire': menu.show(0); menu.findAlly(); break
      case 'magic': menu.show(1); break
      case 'pact': menu.show(3); menu.findPact(); break
      case 'evolve': sheet.evolve(); break
      case 'chest':
        if (s.chests) sheet.chest()
        else toast('宝箱は10階ごとに手に入ります')
        break
      case 'spells': {
        const ready = [0, 1].filter(i => !s.cooldown[i])
        for (const i of ready) beckon(el('spell-' + i))
        hint.tell(el('spell-' + (ready[0] ?? s.cooldown.indexOf(Math.min(...s.cooldown)))))
        break
      }
      case 'below': {
        const left = RAID_LAPS - s.laps
        if (raiding(s)) beckon(summon)
        else if (s.floor < s.reached) toast(`強敵まで あと${left}階`)
        else {
          beckon(el('floor-down'))
          toast(left ? `下の階を${left}つ突破すると強敵が現れます` : '下の階に強敵がいます')
        }
        break
      }
      case 'sky':
        if (game.skyPhase >= 0) beckon(el('sky-chest'))
        else toast(`あと${timeText(skyWait(s.seconds))}で飛んできます`)
    }
  }

  function popChest() {
    const fab = el('chest-fab')
    fab.classList.add('pop')
    clearTimeout(chestPopTimer)
    chestPopTimer = window.setTimeout(() => fab.classList.remove('pop'), 240)
  }

  function warnSummonLimit() {
    summon.classList.add('denied')
    clearTimeout(denyTimer)
    denyTimer = window.setTimeout(() => summon.classList.remove('denied'), 160)
  }

  function save() {
    const stamp = absence.moment
    try {
      writeSave(localStorage, encode(game.s, options, stamp))
      storageReady = true
    } catch {
      if (storageReady) toast('自動保存できません。設定からデータを書き出せます')
      storageReady = false
    }
    savedAt = Date.now()
    lastSaved = stamp
  }

  // Fetches the quests of a new day. Returns what the day before still had to pay.
  function newDay() {
    const late = lateText(game.today(localDay()))
    if (late) save()
    return late
  }

  // The player returns, or the page wakes up. From the next picture on the army catches up.
  function comeBack() {
    absence.elapse()
    presence = 'back'
    news = { ...absence.report(game), late: '' }
    scene.clear()
    if (news.seconds < LONG_ABSENCE || !game.s.started || game.s.summit || sheet.sheet.open) return
    greeted = true
    sheet.welcome(() => news)
  }

  function catchUp() {
    absence.elapse()
    const done = absence.catchUp(game, sheet.sheet.open ? 45 : 24)
    news = { ...absence.report(game), late: done ? newDay() : '' }
    sheet.update()
    if (!done) return
    presence = 'here'
    const { seconds, from, to, gold, chests, late } = news
    if (to > PRESTIGE_FLOOR && from <= PRESTIGE_FLOOR) menu.badge(3)
    if (!greeted) {
      if (late) toast('前回のデイリー　' + late)
      else if (seconds >= SHORT_ABSENCE && gold > 0) toast(`留守中　${to > from ? `+${to - from}階　` : ''}+${fmt(gold)} G`)
    }
    greeted = false
    save()
    renderHud()
    if (chests > 0) popChest()
  }

  function restore(data: Snapshot) {
    release()
    dismissRebirth(true)
    if (sheet.sheet.open) sheet.sheet.close()
    game = new Game(data.s)
    game.emit = react
    // The sheet belongs to this screen, not to the save that was brought over from another one.
    Object.assign(options, data.options, { panel: options.panel })
    scene.clear()
    lockedUntil = 0
    el('notice').hidden = true
    menu.restart()
    absence.begin(game, data.saved)
    comeBack()
    syncOptions()
    now = performance.now()
    renderHud()
  }

  function applyOptions() {
    document.body.classList.toggle('reduced', !options.motion)
    const audible = options.sound || options.music
    const label = audible ? '消音する' : '音を出す'
    el('sound').setAttribute('aria-pressed', String(audible))
    el('sound').setAttribute('aria-label', label)
    el('sound').title = label
    el('volume-icon').setAttribute('href', audible ? '#audio-on' : '#audio-off')
    sound.sync()
  }
  function syncOptions() {
    sound.unlock()
    applyOptions()
    save()
  }

  function react(event: GameEvent) {
    scene.react(event)
    sound.play(event)
    const s = game.s
    switch (event.type) {
      case 'floor': {
        if (event.revisit) break
        if (event.chest) {
          const more = event.gems ? `　魔晶石 +${event.gems}` : ''
          notice(2, `${event.double ? '宝箱を2個ゲット！' : '宝箱をゲット！'}${more}`, 2200)
          menu.badge(2)
          popChest()
        }
        if (s.summit) {
          notice(8, `登頂達成！　転生で第${s.tower + 1}塔へ`, 10000)
          release()
        } else if (s.floor % 10 === 0) {
          const name = BOSS_NAMES[bossIndex(s.floor)]
          notice(0, `${name} が現れた！`, 1600)
        }
        if (event.floor === PRESTIGE_FLOOR) {
          menu.badge(3)
          toast('転生が解放されました')
        }
        if (event.gems > 0) menu.badge(3)
        if (event.chest) save()
        break
      }
      case 'travel': save(); break
      case 'spawn':
        if (event.variant === GIANT && !event.auto) toast(`大物スライム登場！　攻撃力 ×${SLIME_VARIANTS[GIANT].powerMult}`)
        break
      case 'chest':
        break
      case 'rebirth': {
        lockedUntil = 0
        // Whatever the army still had to catch up on ends with its old life.
        absence.begin(game)
        menu.restart()
        el('notice').hidden = true
        save()
        showRebirth(s, event)
        break
      }
      case 'evolve': save(); break
      case 'befriend':
        renderHud()
        save()
        break
      case 'goal':
        if (event.prize === 'chest') popChest()
        if (!guided(s) && s.daily.length && tasks(s).every(t => t.state === 'paid')) toast('今日のデイリー完了！')
        save()
        break
      case 'trophy': save(); break
      case 'raid':
        if (event.gained) toast(`強敵撃破！ 次のボスへの攻撃 +${s.morale * MORALE_PCT}%`)
        break
      case 'record': notice(8, '最高記録更新！', 2400); break
      case 'familiar':
        toast(FAMILIARS[event.index].name + ' が仲間に加わった！')
        renderHud()
        save()
        break
      case 'spell': {
        const { effect, power } = spellFacts(s, event.index), { art, name } = MAGIC[event.index]
        notice(art, event.again ? `${name}　もう一度！` : `${name}！　${effect} ${power}`, 1600)
        save()
        break
      }
      case 'recruit':
        toast(unitName(s, event.index) + ' が仲間になった！')
        save()
        break
      case 'upgrade': {
        const level = s.levels[event.index]
        if (level) {
          const hit = crossedMilestones(event.from, level)
          if (hit.length) {
            const top = hit[hit.length - 1]
            sound.breakthrough()
            notice(0, `${unitName(s, event.index)} Lv.${top.level} 突破！ 攻撃力 ×${top.powerMult}倍`, 1900)
          }
        }
        save()
        break
      }
      case 'blessing': save(); break
      case 'blocked': warnSummonLimit(); break
    }
    // Whatever goes on all the time in a battle waits for the next regular update. The rest shows at once.
    const routine = event.type === 'spawn' ? event.kind > 0 || event.auto : ['hit', 'retire', 'defeat', 'blocked'].includes(event.type)
    if (!routine) uiClock = 0.2
  }

  // Where a spell stands right now.
  function standing(i: number) {
    const { active, cooldown } = game.s
    return active[i] > 0 ? `発動中　あと${spanText(Math.ceil(active[i]))}`
      : cooldown[i] > 0 ? `再使用まで　あと${spanText(Math.ceil(cooldown[i]))}` : ''
  }

  function clockText(seconds: number) {
    if (seconds <= 0) return ''
    if (seconds < 60) return seconds + 's'
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  }

  // The number on the summon button counts slimes only, although allies crowd the floor as well.
  function slimeCard() {
    const chance = relicAmount(DEEP.twins, game.s.relics[DEEP.twins]), spring = game.s.relics[DEEP.spring]
    return `<strong>スライム <i>${game.demons}/${maxDemons(game.s)}体</i></strong>
      <span>戦っている数と、召喚できる上限</span><span>仲間は別枠で、自動で出撃します</span>
      ${chance ? `<span>空きが2枠以上なら${chance}%で2体召喚</span>` : ''}
      ${spring ? `<span>${relicBonus(DEEP.spring, spring)}、自動で召喚</span>` : ''}`
  }

  function spellCard(i: number) {
    const { effect, power, lasts, rests } = spellFacts(game.s, i), state = standing(i), again = spellEncore(game.s)
    const time = (text: string) => `<b>${text.replace(/[分秒]/g, '<small>$&</small>')}</b>`
    return `<strong>${MAGIC[i].name} <i>Lv.${game.s.magic[i]}</i></strong><span>${effect} <b>${power}</b></span>
      <span>持続 ${time(lasts)} → 再使用待ち ${time(rests)}</span>${again ? `<span>切れたとき <b>${again}%</b> でもう一度発動</span>` : ''}${state && `<em>${state}</em>`}`
  }

  function renderHud() {
    const s = game.s
    const gold = fmt(s.gold)
    const area = String(world(s.floor, s.tower))
    // A free place fills up again within moments while the player keeps pressing. The lock lingers instead of blinking.
    if (!s.summit && !game.canSummon) lockedUntil = performance.now() + 380
    const locked = !s.summit && performance.now() < lockedUntil
    if (document.body.dataset.world !== area) document.body.dataset.world = area
    document.body.classList.toggle('summit', s.summit)
    if (document.body.classList.contains('fresh') === s.started) {
      document.body.classList.toggle('fresh', !s.started)
      follow()
    }
    document.body.classList.toggle('summon-locked', locked)
    summon.classList.toggle('locked', locked)
    summon.setAttribute('aria-disabled', String(locked))
    setText(summon.querySelector('strong')!, s.summit ? '転生する' : locked ? 'スライム上限' : 'スライムを召喚')
    setText(summon.querySelector('small')!, s.summit ? '登頂達成！' : locked ? held ? '空いたら自動で召喚' : '枠が空くまでロック'
      : s.summons < SCHOOLING ? '長押しで連続召喚' : '仲間は別枠で自動出撃')
    document.body.classList.toggle('large-wallet', gold.length > 6 || s.gems > 9999)
    setAmount(el('gold'), gold)
    setAmount(el('gems'), fmt(s.gems))
    const team = el('expedition')
    const identity = s.tower + '-' + s.familiar
    if (team.dataset.identity !== identity) {
      team.dataset.identity = identity
      const companion = FAMILIARS[s.familiar], higher = s.tower > 1
      team.hidden = !companion && !higher
      team.classList.toggle('higher', higher)
      team.classList.toggle('waiting', !companion)
      team.innerHTML = `${portrait((companion ?? FAMILIARS[0]).sprite)}<span><i>第</i>${s.tower}塔</span>`
      team.title = `第${s.tower}塔　${companion ? companion.name + '　相棒を交代' : '相棒を選ぶ'}`
      team.setAttribute('aria-label', team.title)
      hydrateImages(team, art)
    }
    setText(el('summoned'), game.demons)
    setText(el('capacity'), maxDemons(s))
    el('stock').setAttribute('aria-label', `スライム ${game.demons}/${maxDemons(s)}体`)
    el('stock').classList.toggle('tens', maxDemons(s) > 9)
    const chestFab = el('chest-fab')
    chestFab.hidden = s.chests <= 0
    if (!chestFab.hidden) {
      setText(el('chest-count'), s.chests > 99 ? '99+' : s.chests)
      chestFab.setAttribute('aria-label', `未開封の宝箱が${s.chests}個あります。開ける`)
    }
    const nav = el('floor-nav')
    const showNav = !s.summit && s.reached > 1
    nav.hidden = !showNav
    if (showNav) {
      const away = s.floor < s.reached
      const down = el('floor-down'), up = el('floor-up'), front = el('floor-front')
      const below = floorBelow(s.floor), above = floorAbove(s)
      setText(el('floor-down-label'), Math.max(1, below) + 'F')
      down.setAttribute('aria-disabled', String(!below))
      down.setAttribute('aria-label', below ? `${below}階へ下りる` : 'ここが一番下の階です')
      down.classList.toggle('nudge', !away && s.floor % 10 === 0 && s.bossSeconds >= 15)
      up.hidden = !away
      front.hidden = !away || above === s.reached
      if (away) {
        setText(el('floor-up-label'), above + 'F')
        up.setAttribute('aria-label', `${above}階へ上がる`)
        setText(front, `${s.reached}F${s.reached % 10 ? '' : 'ボス'}へ`)
        front.setAttribute('aria-label', `最前線の${s.reached}階へ戻る`)
      }
    }
    for (let i = 0; i < 2; i++) {
      const b = el('spell-' + i)
      const active = s.active[i] > 0
      const cd = s.cooldown[i] > 0
      b.classList.toggle('casting', active)
      b.classList.toggle('cooling', !active && cd)
      b.setAttribute('aria-disabled', String(cd || s.summit))
      const timer = Math.ceil(active ? s.active[i] : s.cooldown[i])
      b.classList.toggle('long-timer', timer >= 60)
      setText(b.querySelector('.quick-time')!, clockText(timer))
      // The shade drains with the magic itself first, then with the time it needs to recharge.
      const rest = active ? s.active[i] / spellDuration(s, i) : s.cooldown[i] / spellRest(s, i)
      b.querySelector<HTMLElement>('.quick-gauge')!.style.transform = `scaleY(${Math.min(1, rest).toFixed(3)})`
      const { effect, power, lasts, rests } = spellFacts(s, i), again = spellEncore(s)
      b.setAttribute('aria-label', `${MAGIC[i].name}　${effect} ${power}　持続 ${lasts}　再使用待ち ${rests}　${again ? `切れたとき${again}%でもう一度発動　` : ''}${standing(i)}`)
    }
    hint.update()
    sheet.update()
    const late = presence === 'here' && newDay()
    if (late) toast('前回のデイリー　' + late)
    quest.update()
    if (hung === quest.chip.hidden) {
      hung = !hung
      follow()
    }
    menu.update()
  }

  function begin() {
    if (held || sheet.sheet.open || game.s.summit) return
    sound.unlock()
    held = true
    repeatAt = performance.now() + 340
    if (game.summon()) summon.classList.add('pressed')
    renderHud()
  }
  function release() {
    held = false
    captured = null
    summon.classList.remove('pressed')
  }
  for (const node of [summon, tower]) {
    node.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || held) return
      if (game.s.summit) return
      e.preventDefault()
      captured = e.pointerId
      node.setPointerCapture(e.pointerId)
      begin()
    })
    const end = (e: PointerEvent) => { if (captured === e.pointerId) release() }
    node.addEventListener('pointerup', end)
    node.addEventListener('pointercancel', end)
    node.addEventListener('lostpointercapture', end)
    node.addEventListener('contextmenu', e => e.preventDefault())
    node.addEventListener('click', e => {
      if (game.s.summit && node === summon) { sheet.confirmRebirth(); return }
      if (e.detail === 0 && !held) { begin(); release() }
    })
  }

  function cast(index: number) {
    if (game.s.summit) return
    if (!game.cast(index)) hint.tell(el('spell-' + index))
    renderHud()
  }
  for (const i of [0, 1]) {
    const button = el('spell-' + i)
    hint.attach(button, () => spellCard(i))
    // Only the keyboard and assistive technology click without a pointer.
    button.onclick = e => { if (!hint.asked || e.detail === 0) cast(i) }
  }
  hint.attach(el('stock'), slimeCard, 500)
  el('gem-info').onclick = () => { menu.show(3); sound.click() }
  el('expedition').onclick = () => menu.meet()
  el('chest-fab').onclick = () => { sound.unlock(); sound.click(); sheet.chest() }
  el('sky-chest').onclick = () => {
    const gold = game.catchSkyChest()
    if (!gold) return
    updateSkyChest(-1, options.motion)
    sound.chestOpen(false)
    toast(`空の宝箱　+${fmt(gold)} G`)
    save()
    renderHud()
  }
  function go(floor: number) {
    if (!game.moveFloor(floor)) return false
    smoothUntil = performance.now() + 500
    sound.click()
    renderHud()
    return true
  }
  // One press moves the army one floor. Holding on keeps it moving, faster and faster, as far as the tower goes.
  function elevator(id: string, next: (s: Progress) => number) {
    const node = el(id)
    let timer = 0
    const stop = () => clearTimeout(timer)
    node.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return
      node.setPointerCapture(e.pointerId)
      let pause = 130
      const repeat = () => {
        pause = Math.max(45, pause - 6)
        if (go(next(game.s))) timer = window.setTimeout(repeat, pause)
      }
      stop()
      if (go(next(game.s))) timer = window.setTimeout(repeat, 380)
    })
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(end, stop)
    window.addEventListener('blur', stop)
    node.addEventListener('contextmenu', e => e.preventDefault())
    // Only the keyboard and assistive technology click without a pointer.
    node.addEventListener('click', e => { sound.unlock(); if (e.detail === 0) go(next(game.s)) })
  }
  elevator('floor-down', s => floorBelow(s.floor))
  elevator('floor-up', floorAbove)
  el('floor-front').onclick = () => { sound.unlock(); go(game.s.reached) }
  const full = el('full')
  full.hidden = !document.fullscreenEnabled || !matchMedia('(pointer: coarse)').matches
  full.onclick = () => {
    const change = document.fullscreenElement ? document.exitFullscreen()
      : document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    change.catch(() => toast('このブラウザでは全画面にできません'))
  }
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement
    el('full-icon').setAttribute('href', on ? '#shrink' : '#expand')
    full.setAttribute('aria-label', full.title = on ? '全画面を終える' : '全画面で遊ぶ')
  })
  let previous = { sound: true, music: false }
  el('sound').onclick = () => {
    if (options.sound || options.music) {
      previous = { sound: options.sound, music: options.music }
      options.sound = options.music = false
    } else Object.assign(options, previous)
    syncOptions()
    sound.click()
  }
  // A touch allows sound only once the finger is lifted.
  for (const type of ['pointerdown', 'pointerup']) document.addEventListener(type, () => sound.unlock(), { capture: true })
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    sound.unlock()
    if (!rebirthFx.hidden) {
      if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        dismissRebirth(true)
      }
      return
    }
    if (sheet.sheet.open) return
    if (e.code === 'Space') {
      // Keep the summon shortcut after a mouse purchase. Enter still activates the focused control.
      if (game.s.summit) return
      e.preventDefault()
      if (!e.repeat) begin()
    } else if (!e.repeat && (e.code === 'Digit1' || e.code === 'Digit2')) {
      cast(e.code === 'Digit1' ? 0 : 1)
    }
  })
  document.addEventListener('keyup', e => { if (e.code === 'Space' && captured === null) release() })
  window.addEventListener('blur', release)
  new ResizeObserver(fit).observe(tower.parentElement!)
  // The progress of another window that has played on since this one last saved.
  function rival() {
    const other = read()
    return other && other.saved > lastSaved ? other : null
  }
  // In the background there are no pictures, but as long as the browser lets a clock tick the battle goes on.
  function tick() {
    if (rival()) return
    absence.elapse()
    absence.catchUp(game, 250)
    save()
  }
  function hide() {
    release()
    if (presence !== 'gone') {
      if (presence === 'here') absence.begin(game)
      presence = 'gone'
      save()
      background = window.setInterval(tick, 60000)
    }
    sound.sync()
  }
  function resume() {
    if (presence !== 'gone' || document.hidden) return
    clearInterval(background)
    const other = rival()
    if (other) restore(other)
    else comeBack()
    now = performance.now()
    sound.sync()
    renderHud()
  }
  document.addEventListener('visibilitychange', () => document.hidden ? hide() : resume())
  window.addEventListener('pagehide', hide)
  window.addEventListener('pageshow', resume)

  // Every picture costs the device some work on the whole page, even if hardly anything has changed. About 30 a second are
  // plenty for the tower, and half of them while a dialog covers it or another window is in use. What the player moves by
  // hand stays smooth. The browser is only asked for a picture when one is due: asking at every refresh of the screen, up to
  // 240 times a second, already keeps it busy.
  const mouse = matchMedia('(hover: hover) and (pointer: fine)')
  const pace = () => performance.now() < smoothUntil ? 15 : sheet.sheet.open || mouse.matches && !document.hasFocus() ? 66 : 33
  function next() {
    const wait = now + pace() - 3 - performance.now()
    if (wait > 0) setTimeout(() => requestAnimationFrame(frame), wait)
    else requestAnimationFrame(frame)
  }
  function frame(stamp: number) {
    // Chrome answers at once with the refresh that has just gone by. Drawn then, the tower would run at full speed after all.
    if (stamp - now < pace() - 4) {
      requestAnimationFrame(frame)
      return
    }
    const dt = Math.max(0, (stamp - now) / 1000)
    if (presence !== 'gone') {
      now = stamp
      if (presence === 'here' && absence.gap > LAPSE) {
        absence.begin(game)
        comeBack()
      }
      if (presence === 'back') catchUp()
      else {
        game.advance(dt)
        absence.keepUp()
      }
      if (held && stamp >= repeatAt && game.canSummon) {
        game.summon()
        // Four times a second, whatever the pace of the pictures.
        repeatAt = Math.max(repeatAt, stamp - 40) + 250
      }
      scene.draw(Math.min(dt, 0.08))
      updateSkyChest(game.skyPhase, options.motion)
      uiClock += dt
      if (uiClock >= 0.16) {
        renderHud()
        if (menu.layout === 'wide' && options.motion) embers.draw(world(game.s.floor, game.s.tower))
        uiClock = 0
      }
      if (Date.now() - savedAt > 4500 && game.s.started) save()
    }
    next()
  }

  if (snap) absence.begin(game, snap.saved)
  applyOptions()
  save()
  if (document.hidden) hide()
  else if (snap) comeBack()
  renderHud()
  fit()
  scene.draw(0)
  now = performance.now()
  requestAnimationFrame(frame)
}

void boot().catch(error => {
  console.error(error)
  el('toast').hidden = false
  el('toast').textContent = 'ゲームを開始できませんでした。ブラウザを更新して再度お試しください。'
})
