import { Game } from './game.ts'
import type { GameEvent } from './game.ts'
import { BOSS_NAMES, MAGIC, PRESTIGE_FLOOR, RELICS, UNITS, WORLD_NAMES, fmt, maxDemons, world } from './rules.ts'
import { encode, newOptions, readSave, writeSave } from './save.ts'
import type { Snapshot } from './save.ts'
import { Sound } from './audio.ts'
import { Scene } from './scene.ts'
import { hydrateImages, loadArt, icon } from './sprites.ts'
import { Menu, el, setAmount, setText } from './menu.ts'
import { Dialogs } from './dialog.ts'

async function boot() {
  const art = await loadArt()
  hydrateImages(document, art)
  const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')!
  favicon.href = art.items[8].toDataURL()

  let storageReady = true
  let lastSaved = 0
  let uiClock = 0
  let hiddenSince = document.hidden ? Date.now() : 0
  let noticeTimer = 0
  let noticeKind: 'info' | 'warn' = 'info'
  let toastTimer = 0
  let denyTimer = 0
  let now = performance.now()
  let held = false, repeatAt = 0
  let captured: number | null = null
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
    game: () => game, beforeOpen: release, toast, syncOptions, load: restore,
    reincarnate: () => game.rebirth(), canSave: () => storageReady,
  })
  const menu = new Menu(() => game, art, toast, i => sheet.inspect(i),
    () => sheet.confirmRebirth(), () => sound.click(), () => {
      toast(game.s.autoTrain ? '10秒ごとに所持金の半分まで自動で雇用・強化します' : '自動強化をオフにしました')
      save()
    })
  game.emit = react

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
    noticeKind = 'info'
    node.classList.remove('warn')
    node.innerHTML = icon(image) + '<span></span>'
    node.querySelector('span')!.textContent = message
    hydrateImages(node, art)
    node.hidden = false
    noticeTimer = window.setTimeout(() => { node.hidden = true }, duration)
  }

  function warnSummonLimit() {
    const node = el('notice')
    const message = game.s.magic[2] < MAGIC[2].cap ? '召喚レベルがたりません！' : '同時召喚数の上限です！'
    clearTimeout(noticeTimer)
    if (noticeKind !== 'warn' || node.hidden || node.querySelector('span')?.textContent !== message) {
      noticeKind = 'warn'
      node.classList.add('warn')
      node.innerHTML = '<svg class="warn-lock" aria-hidden="true"><use href="#lock"/></svg><span></span>'
      node.querySelector('span')!.textContent = message
      node.hidden = false
    }
    noticeTimer = window.setTimeout(() => {
      node.hidden = true
      node.classList.remove('warn')
      noticeKind = 'info'
    }, 1500)
    summon.classList.add('denied')
    clearTimeout(denyTimer)
    denyTimer = window.setTimeout(() => summon.classList.remove('denied'), 160)
  }

  function save() {
    const stamp = Date.now()
    try {
      writeSave(localStorage, encode(game.s, options, stamp))
      storageReady = true
    } catch {
      if (storageReady) toast('自動保存できません。設定からデータを書き出せます')
      storageReady = false
    }
    lastSaved = stamp
  }

  function returnFromAbsence(seconds: number) {
    const earned = game.offline(seconds)
    if (seconds >= 60 && earned > 0 && !sheet.sheet.open) sheet.offline(seconds, earned)
    else if (seconds >= 10 && earned > 0) toast(`放置収入 +${fmt(earned)} G`)
  }

  function restore(data: Snapshot) {
    release()
    game = new Game(data.s)
    game.emit = react
    Object.assign(options, data.options)
    scene.clear()
    el('notice').hidden = true
    menu.open(0)
    returnFromAbsence((Date.now() - data.saved) / 1000)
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
        if (event.relic >= 0) {
          const reward = RELICS[event.relic]
          const more = event.gems ? `　魔晶石 +${event.gems}` : ''
          notice(reward.art, `${reward.name} Lv.${s.relics[event.relic]}${more}`)
          menu.badge(2)
        }
        if (s.summit) {
          notice(8, '登頂達成！　転生で新たな冒険へ', 10000)
          release()
        } else if (s.floor % 10 === 0) {
          const name = BOSS_NAMES[(s.floor / 10 - 1) % BOSS_NAMES.length]
          notice(0, `${name} が現れた！`, 1600)
        }
        if (event.floor === PRESTIGE_FLOOR) {
          menu.badge(3)
          toast('転生が解放されました')
        }
        if (!s.summit && world(s.floor) !== world(event.floor)) toast(WORLD_NAMES[world(s.floor)] + ' に到達！')
        if (event.gems > 0) menu.badge(3)
        if (event.relic >= 0) save()
        break
      }
      case 'rebirth':
        menu.open(0)
        notice(3, `転生しました　魔晶石 +${event.gems}`)
        if (s.rebirths === 1) toast('魔王軍の「自動強化」が使えるようになりました')
        save()
        break
      case 'spell':
        notice(MAGIC[event.index].art, MAGIC[event.index].name + ' 発動！', 1150)
        save()
        break
      case 'recruit':
        toast(UNITS[event.index].name + ' が仲間になった！')
        save()
        break
      case 'upgrade': {
        const level = s.levels[event.index]
        if (level && (event.from < 10 && level >= 10 || Math.floor(event.from / 20) < Math.floor(level / 20))) {
          const name = UNITS[event.index].name
          notice(0, `${name} Lv.${level}　攻撃力ボーナス！`, 1550)
        }
        save()
        break
      }
      case 'blessing': save(); break
      case 'blocked': warnSummonLimit(); break
    }
    if (event.type !== 'hit' && event.type !== 'retire' && event.type !== 'blocked') uiClock = 0.2
    if (event.type === 'retire') uiClock = 0.2
  }

  function renderHud() {
    const s = game.s
    const gold = fmt(s.gold)
    const area = String(world(s.floor))
    const locked = !s.summit && !game.canSummon
    if (document.body.dataset.world !== area) document.body.dataset.world = area
    document.body.classList.toggle('summit', s.summit)
    document.body.classList.toggle('summon-locked', locked)
    summon.classList.toggle('locked', locked)
    summon.setAttribute('aria-disabled', String(locked))
    if (!locked && noticeKind === 'warn' && !el('notice').hidden) {
      clearTimeout(noticeTimer)
      el('notice').hidden = true
      el('notice').classList.remove('warn')
      noticeKind = 'info'
    }
    setText(summon.querySelector('strong')!, s.summit ? '転生する' : locked ? '召喚上限' : 'スライムを召喚')
    setText(summon.querySelector('small')!, s.summit ? '登頂達成！' : locked ? '枠が空くまでロック' : '長押しで連続召喚')
    document.body.classList.toggle('large-wallet', gold.length > 6 || s.gems > 9999)
    setAmount(el('gold'), gold)
    setAmount(el('gems'), fmt(s.gems))
    setText(el('summoned'), game.demons)
    setText(el('capacity'), maxDemons(s))
    for (let i = 0; i < 2; i++) {
      const b = el('spell-' + i)
      const active = s.active[i] > 0
      const cd = s.cooldown[i] > 0
      b.classList.toggle('casting', active)
      b.classList.toggle('cooling', !active && cd)
      b.setAttribute('aria-disabled', String(cd || s.summit))
      const timer = Math.ceil(active ? s.active[i] : s.cooldown[i])
      setText(b.querySelector('.quick-time')!, timer ? timer + 's' : '')
      const info = active ? `発動中 あと${timer}秒` : cd ? `再使用まで${timer}秒` : '発動'
      b.setAttribute('aria-label', MAGIC[i].name + ' ' + info)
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
    if (!game.cast(index)) {
      const t = game.s.active[index]
      toast(t > 0 ? `${MAGIC[index].name} 発動中　あと${Math.ceil(t)}秒` :
        `再使用まで あと${Math.ceil(game.s.cooldown[index])}秒`)
    }
    renderHud()
  }
  el('spell-0').onclick = () => cast(0)
  el('spell-1').onclick = () => cast(1)
  el('gem-info').onclick = () => { menu.open(3); sound.click() }
  let previous = { sound: true, music: false }
  el('sound').onclick = () => {
    if (options.sound || options.music) {
      previous = { sound: options.sound, music: options.music }
      options.sound = options.music = false
    } else Object.assign(options, previous)
    syncOptions()
    sound.click()
  }
  document.addEventListener('pointerdown', () => sound.unlock(), { capture: true })
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    sound.unlock()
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
  window.addEventListener('resize', () => scene.resize())
  function hide() {
    release()
    if (!hiddenSince) {
      hiddenSince = Date.now()
      save()
    }
    sound.sync()
  }
  function resume() {
    if (!hiddenSince) return
    const other = read()
    if (other && other.saved > lastSaved) restore(other)
    else returnFromAbsence((Date.now() - hiddenSince) / 1000)
    hiddenSince = 0
    now = performance.now()
    save()
    sound.sync()
    renderHud()
  }
  document.addEventListener('visibilitychange', () => document.hidden ? hide() : resume())
  window.addEventListener('pagehide', hide)
  window.addEventListener('pageshow', resume)

  function frame(stamp: number) {
    const dt = Math.max(0, (stamp - now) / 1000)
    if (!hiddenSince && dt >= 1 / 65) {
      now = stamp
      if (held && stamp >= repeatAt) {
        if (game.canSummon) {
          game.summon()
          repeatAt = stamp + 245
        } else {
          repeatAt = stamp + 120
        }
      }
      if (dt > 5) returnFromAbsence(dt)
      else game.advance(dt)
      scene.draw(Math.min(dt, 0.08))
      uiClock += dt
      if (uiClock >= 0.16) { renderHud(); uiClock = 0 }
      if (Date.now() - lastSaved > 4500 && game.s.started) save()
    }
    requestAnimationFrame(frame)
  }

  const dust = document.querySelector('.sky-dust')!
  for (let i = 0; i < 32; i++) {
    const particle = document.createElement('i')
    particle.style.cssText = `left:${Math.random() * 100}%;bottom:${Math.random() * 35}%;animation-duration:${6 + Math.random() * 7}s;animation-delay:-${Math.random() * 10}s`
    dust.append(particle)
  }
  if (snap) returnFromAbsence((Date.now() - snap.saved) / 1000)
  applyOptions()
  save()
  renderHud()
  scene.draw(0)
  now = performance.now()
  requestAnimationFrame(frame)
}

void boot().catch(error => {
  console.error(error)
  el('toast').hidden = false
  el('toast').textContent = 'ゲームを開始できませんでした。ブラウザを更新して再度お試しください。'
})
