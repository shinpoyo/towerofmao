import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright'
import { resolve } from 'node:path'
import { readFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import {
  DEEP, EVOLVE_COSTS, FAMILIARS, MAGIC, MORALE_PCT, OFFLINE_CAP, PAL_ORDER, RAID_LAPS, RANKS, RELICS, SKY_PERIOD, SUMMIT, UNITS,
  enemyLife, fmt, formation, freshGame, maxDemons, milestoneAt, nextHireable, offlineReward, opponentLife, rebirthGems,
  relicFloor, relicRank, spellFacts, spellQuote, startingGold, unitCost, unitPower,
} from '../src/rules.ts'
import { SAVE_COPY, SAVE_ID, encode, decode, newOptions } from '../src/save.ts'
import { Game } from '../src/game.ts'
import { GUIDE, QUESTS, questGems, questsOf } from '../src/goals.ts'
import { CHAPTERS, found, readable } from '../src/book.ts'
import { TROPHIES, standing } from '../src/trophies.ts'
import { play } from './balance.mjs'

const entry = process.env.QA_URL || pathToFileURL(resolve('index.html')).href
const destination = resolve('output/qa')
await mkdir(destination, { recursive: true })
const all = process.argv.includes('--all')
const engines = process.argv.includes('--webkit') ? [webkit] : process.argv.includes('--firefox') ? [firefox] :
  all ? [chromium, webkit, firefox] : [chromium]
// Names pick single flows, as in `node scripts/qa.mjs growth sizes`.
const named = process.argv.slice(2).filter(a => !a.startsWith('--'))
const wanted = flow => !named.length || named.includes(flow.name)
const errors = []
const audit = []
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms))

async function layout(page, label) {
  const metrics = await page.evaluate(() => {
    const q = sel => document.querySelector(sel)
    const rect = sel => q(sel).getBoundingClientRect()
    const shown = node => node.checkVisibility({visibilityProperty:true,opacityProperty:true}) && node.getBoundingClientRect().width > 0
    const viewport = window.innerWidth
    const arrangement = getComputedStyle(document.documentElement).getPropertyValue('--layout').trim()
    const folded = arrangement === 'sheet' && document.body.classList.contains('folded')
    const visibleRow = q('.row:not([hidden])')
    const results = {
      arrangement, folded,
      width: viewport, height: window.innerHeight, scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      errors: [], visibleRows: visibleRow ? Math.round(rect('#rows').height / visibleRow.getBoundingClientRect().height * 100) / 100 : 0,
    }
    if (results.scrollWidth > viewport) results.errors.push('horizontal overflow')
    const parts = ['.wallet','.utilities','#summon','#spell-0','#spell-1','.tabs']
    if (!folded) parts.push('.menu','#tools','#rows')
    if (shown(q('h1'))) parts.push('h1')
    if (shown(q('#quest'))) parts.push('#quest')
    for (const selector of parts) {
      const box = rect(selector)
      if (box.width < 1 || box.height < 1 || box.right > viewport + 1 || box.left < -1 || box.bottom > innerHeight + 1) {
        results.errors.push(selector + ' off screen')
      }
    }
    const intersect = (a,b) => Math.min(a.right,b.right) > Math.max(a.left,b.left)+1 &&
      Math.min(a.bottom,b.bottom) > Math.max(a.top,b.top)+1
    const menu = folded ? '.tabs' : '.menu'
    const pairs = [['h1','.wallet'],['.wallet','.utilities'],['.utilities','.tabs'],['#summon',menu],['.actions',menu],
      ['#quest','#summon'],['#quest',menu],['#quest','#floor-nav'],['#quest','#chest-fab'],
      ['#floor-nav','#chest-fab'],['#floor-nav','.wallet'],['#floor-nav','.utilities']]
    if (arrangement === 'wide') pairs.push(['#quest','#tower'])
    for (const [a,b] of pairs) {
      if (a === 'h1' && !parts.includes(a)) continue
      if (intersect(rect(a),rect(b))) results.errors.push(a + ' overlaps ' + b)
    }
    if (arrangement !== 'wide') {
      // Phones: legible text, targets that a thumb can hit, and a tower that gets most of the screen.
      for (const node of document.querySelectorAll('.topbar,.actions,.tabs,.toolbar,.row')) {
        for (const text of node.querySelectorAll('*')) {
          const own = [...text.childNodes].some(n => n.nodeType === 3 && n.data.trim())
          const size = parseFloat(getComputedStyle(text).fontSize)
          if (own && shown(text) && size < 11) results.errors.push(`text ${size}px: ${text.textContent.slice(0,12)}`)
        }
      }
      for (const node of document.querySelectorAll('.topbar button,.actions button,.tabs button,.toolbar button,.floor-nav button')) {
        // An open dialog or full-screen rebirth celebration covers the screen, and a tap puts it away.
        if (!shown(node) || q('#sheet').open || !q('#rebirth-fx').hidden || node.id === 'quest' && !q('#hint').hidden) continue
        const box = node.getBoundingClientRect(), x = box.x + box.width/2, y = box.y + box.height/2
        const reach = [[0,-20],[0,20],[-16,0],[16,0]].every(([dx,dy]) => node.contains(document.elementFromPoint(x+dx,y+dy)))
        if (!reach) results.errors.push((node.id || node.textContent.trim()) + ' is hard to tap')
      }
      const tower = rect('#tower'), covered = folded || arrangement === 'split' ? 0 : rect('#pane').height
      results.tower = Math.round(tower.width * (tower.height - covered) / viewport / innerHeight * 100)
      const least = arrangement === 'split' ? 50 : folded ? 88 : 56
      if (results.tower < least) results.errors.push(`the tower only gets ${results.tower}% of the screen`)
    }
    for (const node of document.querySelectorAll('button,#tools,.title,.summary,.row,.batches,.command,.limit,.price')) {
      if (!shown(node)) continue
      if (node.clientWidth && node.scrollWidth > node.clientWidth+2 && !node.matches('.face')) {
        results.errors.push((node.id || node.className || node.outerHTML.slice(0,40)) + ' content overflow ' +
          node.scrollWidth + '>' + node.clientWidth)
      }
    }
    for (const img of document.querySelectorAll('img')) {
      if (!img.complete || !img.naturalWidth) results.errors.push('missing image')
    }
    // Centered text that is too long sticks out on both sides, which no scroll width tells.
    const call = rect('#summon')
    for (const node of document.querySelectorAll('#stock,.command')) {
      const box = node.getBoundingClientRect()
      if (shown(node) && (box.left < call.left + 6 || box.right > call.right - 6 || box.top < call.top + 4 || box.bottom > call.bottom - 4)) {
        results.errors.push('.' + node.classList[0] + ' sticks out of the summon button')
      }
    }
    return results
  })
  // Compared with the real viewport: mobile browsers widen `innerWidth` to match content that sticks out.
  const size = page.viewportSize()
  if (metrics.scrollWidth > size.width || metrics.scrollHeight > size.height) {
    metrics.errors.push(`the page itself can scroll ${metrics.scrollWidth}x${metrics.scrollHeight}`)
  }
  audit.push({label,...metrics})
  if (metrics.errors.length) errors.push(`${label} ${metrics.width}x${metrics.height}: ${[...new Set(metrics.errors)].join(' | ')}`)
}

async function capture(page, label) {
  await page.evaluate(async () => { await document.fonts.ready })
  await sleep(250)
  await layout(page, label)
  await page.screenshot({ path: resolve(destination, label + '.png'), fullPage: true })
}

const device = (browser, width, height, touch) => ({
  viewport: {width, height}, isMobile: touch && browser.browserType().name() !== 'firefox', hasTouch: touch, locale:'ja-JP',
  deviceScaleFactor:1, acceptDownloads:true,
})

async function fresh(browser, width, height, touch = false) {
  return enter(await browser.newPage(device(browser,width,height,touch)))
}

async function enter(page) {
  page.setDefaultTimeout(6000)
  page.on('pageerror', e => errors.push('unhandled ' + e.message.slice(0, 180)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console ' + m.text().slice(0, 180)) })
  page.on('response', r => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url().slice(0,120)}`) })
  page.on('requestfailed', r => errors.push(`request failed ${r.url().slice(0,120)}`))
  page.on('request', r => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(entry).origin) errors.push('external dependency')
  })
  await page.goto(entry)
  await ready(page)
  return page
}

// Puts the visibility of a page into the hands of the test. One that is being left is hidden as well.
const curtain = page => page.addInitScript(() => {
  window.hiding = false
  Object.defineProperty(document,'hidden',{get:() => window.hiding})
  window.addEventListener('pagehide',() => { window.hiding = true })
  window.hide = hiding => {
    window.hiding = hiding
    document.dispatchEvent(new Event('visibilitychange'))
  }
})

// Keep the celebration open for the checks even on a busy computer. Here a tap ends it.
const patient = page => page.addInitScript(() => {
  const {setTimeout} = window
  window.setTimeout = (run,ms,...rest) =>
    setTimeout(run,ms > 1000 && document.querySelector('#rebirth-fx')?.hidden === false ? 6e4 : ms,...rest)
})

const folded = page => page.evaluate(() => document.body.classList.contains('folded'))
// The sheet and the controls are where they belong once their transitions have ended.
const settled = page => page.evaluate(() => Promise.all(document.getAnimations()
  .filter(a => a instanceof CSSTransition).map(a => a.finished.catch(() => {}))))

async function ready(page) {
  await page.waitForSelector('[data-train="0"]',{state:'attached'})
  await page.evaluate(async () => {
    await Promise.all([document.fonts.ready,...Array.from(document.images, img=>img.decode())])
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
}

// Puts these records in the place of all others.
async function plant(page,records) {
  // The game saves on pagehide. Write the fixture last, once, before the next document reads it.
  await page.evaluate(records => {
    window.addEventListener('pagehide', () => {
      localStorage.clear()
      for (const [key,raw] of Object.entries(records)) localStorage.setItem(key,raw)
    }, {once:true})
  },records)
  await page.reload()
  await ready(page)
}
// The game goes on from the moment of its save. Without an age, not even the time that the page needs to load counts.
const seed = (page,s,age=-5,options = {...newOptions(),sound:false}) =>
  plant(page,{[SAVE_ID]:encode(s, options, Date.now()-age*1000)})
const stored = page => page.evaluate(id=>JSON.parse(localStorage.getItem(id)),SAVE_ID)
// Until the time away is paid for, a save belongs to an earlier moment.
const caughtUp = page => page.waitForFunction(id=>Date.now()-JSON.parse(localStorage.getItem(id)).saved < 3000,SAVE_ID)
// The report of an absence. It brings gold and nothing else. The page plays on behind it, which may be enough for a floor.
async function rested(page,s,seconds) {
  await caughtUp(page)
  const report = await page.innerText('#away-report'), now = (await stored(page)).s
  assert.match(report,/^放置時間\s+\S+\s+ゴールド獲得\s+＋\S+ G$/)
  assert.ok(now.reached <= s.reached+1 && now.seconds < s.seconds+20,'the army has climbed nothing')
  assert.ok(Math.abs((now.earned-s.earned)/offlineReward(s,seconds)-1) < .05,'the gold is what the held floors pay')
  return report
}

// All companions up to the one that is along have joined, unless the changes say otherwise.
function level(n, changes={}) {
  return {
    ...freshGame(531), started:true, floor:n, reached:n, hp:enemyLife(n), best:n-1,
    pals:FAMILIARS.map((_,i)=>Number(i <= (changes.familiar ?? -1))),
    ...changes,
  }
}

// A save whose chests hold what a test needs. At the summit nobody fights, so no strike uses up the luck of the next chest.
function lucky(changes, fits) {
  for (let seed=1; seed<1e5; seed++) {
    const s = level(SUMMIT,{best:SUMMIT,hp:0,summit:true,seed,...changes})
    if (fits(new Game(structuredClone(s)).openAllChests().map(r => r.relic))) return s
  }
  throw Error('no such luck')
}

// Quests as [id, need, done, paid]. The page would replace those of any other day.
const now = new Date(), today = Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()) / 864e5
const daily = (...quests) => ({goal:GUIDE.length, day:today, daily:quests.map(([id,need,done,paid = false]) => ({id,need,done,paid}))})

async function exercise(browser, tag, touch) {
  const page = await fresh(browser, touch ? 390 : 1440, touch ? 844 : 900, touch)
  const name = tag + (touch ? 'mobile' : 'desktop')
  const hit = sel => touch ? page.tap(sel) : page.click(sel)
  const text = sel => page.locator(sel).textContent()
  try {
    await capture(page, name)
    assert.equal(await text('#gold'), '80')
    assert.equal(await text('#summoned'), '0')
    assert.equal(await text('#quest-count'), '0/5', 'the first goal is there from the start')
    assert.equal(await page.locator('[data-train]').count(), UNITS.length)
    const box = await page.locator('#tower').boundingBox()
    const p = [box.x + box.width/2, box.y + box.height*(touch ? 0.35 : 0.75)]
    if (touch) await page.touchscreen.tap(...p)
    else await page.mouse.click(...p)
    assert.equal(await text('#summoned'), '1','one click/tap summons exactly once')
    await sleep(320)
    assert.equal(await page.locator('h1').evaluate(n=>n.checkVisibility({visibilityProperty:true})), !touch, 'the title makes way for the tower on phones')
    await hit('#summon')
    assert.equal(await text('#summoned'), '2')
    assert.equal(await page.locator('[data-train]:visible').count(), 4, 'only known allies plus one mystery silhouette are shown')
    assert.equal(await page.locator('[data-unit-index="20"]').getAttribute('data-known'), '0', 'allies past the next one stay hidden silhouettes')
    assert.equal(await text('[data-unit-index="20"] .title'), '？？？')
    await hit('[data-train="2"]')
    assert.equal((await stored(page)).s.levels[2], 1)
    assert.equal(await page.locator('[data-unit-index="20"]').getAttribute('data-known'), '1', 'hiring reveals the next ally immediately')
    assert.equal(await page.locator('[data-train]:visible').count(), 5)
    assert.ok((await text('[data-unit-index="20"] .title')).includes('火トカゲ'))
    await hit('[data-train="0"]')
    const after = (await stored(page)).s
    assert.equal(after.levels[0], 2)
    assert.ok(after.summons === 2)
    assert.ok(after.gold >= 8)
    if (!touch) {
      await page.keyboard.press('Space')
      assert.equal(await text('#summoned'), '3', 'space summons even after a purchase')
      assert.equal((await stored(page)).s.levels[0], 2)
    }
    while (Number(await text('#summoned')) < 5) await hit('#summon')
    assert.equal(await text('#summoned'), '5', 'taps reach cap')
    assert.equal(await page.locator('#summon').getAttribute('aria-disabled'), 'true', 'summon locks at cap')
    const call = await page.locator('#summon').boundingBox()
    const center = [call.x + call.width / 2, call.y + call.height / 2]
    if (touch) await page.touchscreen.tap(...center)
    else await page.mouse.click(...center)
    assert.ok(Number(await text('#summoned')) <= 5, 'locked tap cannot exceed cap')
    assert.equal(await page.locator('#notice').isVisible(), false, 'locked tap shows no summon-level warning banner')
    await capture(page, name + '-locked')
    const poor = (await stored(page)).s.gold
    assert.equal(await text('#quest-count'), '受け取る', 'five slimes meet the first goal')
    await hit('#quest')
    const paid = (await stored(page)).s
    assert.equal(paid.goal, 1, 'a tap collects the reward and brings the next goal')
    assert.ok(paid.gold >= poor + 100)
    assert.equal(await text('#quest-text'), '仲間を雇う')
    await hit('[data-batch="1"]')
    assert.ok((await text('[data-train="0"] .verb')).includes('+10'))
    await hit('[data-batch="3"]')
    await hit('[data-batch="0"]')
    await page.mouse.move(...center)
    await page.mouse.down()
    await sleep(1100)
    await page.mouse.move(3,4)
    await page.mouse.up()
    await hit('#spell-0')
    await hit('#spell-1')
    const combat = (await stored(page)).s
    assert.ok(combat.active.every(t => t > 0))
    assert.ok(combat.summons >= 5)
    await capture(page,name+'-battle')
    await hit('#tab-1')
    assert.equal(await page.locator('[data-learn]').count(), MAGIC.length)
    assert.equal(await page.locator('.row:nth-child(4) .now').textContent(),'+0%')
    assert.equal(await page.locator('.row:nth-child(4) .next').textContent(),'+1%')
    await capture(page,name+'-magic')
    await hit('#tab-2')
    assert.equal(await page.locator('[data-relic]').count(), RELICS.length)
    await hit('#tab-3')
    assert.equal(await page.locator('[data-reset]').getAttribute('aria-disabled'),'true')
    await hit('#tab-4')
    assert.equal(await page.locator('[data-trophy]').count(), TROPHIES.length)
    assert.equal(await page.locator('[data-quest],[data-list]').count(), 0, 'quests of the day wait until the first goals are done')
    await capture(page,name+'-records')
    await hit('#tab-0')
    await hit('[data-inspect="1"].detail')
    assert.ok(await page.locator('#sheet').isVisible())
    await hit('#close')
    await hit('#settings')
    await hit('[data-opt=motion]')
    await hit('[data-opt=damage]')
    await hit('[data-opt=music]')
    await capture(page,name+'-settings')
    await hit('#howto')
    assert.ok((await text('#dialog-body')).includes('自動'))
    await hit('#back')
    await hit('[data-opt=music]')
    await hit('#close')
    await page.reload()
    await ready(page)
    const reloaded = await stored(page)
    assert.equal(reloaded.options.motion,false)
    assert.equal(reloaded.options.damage,false)
    assert.equal(reloaded.s.levels[2],1)
    assert.equal(reloaded.s.summons,combat.summons,'moving off the button releases the hold')
    assert.ok(reloaded.s.kills > 0,'combat progresses')
    assert.ok(reloaded.s.active[0] <= combat.active[0])
    await hit('#gold-info')
    assert.ok((await text('#dialog-body')).includes('放置収入'))
    await hit('#close')
    await hit('#gem-info')
    assert.ok(await page.locator('#tab-3[aria-selected=true]').isVisible())
    await hit('#tab-0')
    await page.evaluate(()=>document.querySelector('#rows').scrollTo({top:300,behavior:'instant'}))
    const scrolled = await page.evaluate(()=>document.querySelector('#rows').scrollTop)
    await hit('#tab-1')
    await hit('#tab-0')
    assert.equal(await page.evaluate(()=>document.querySelector('#rows').scrollTop),scrolled,'a tab remembers where it was')
    await page.evaluate(()=>document.querySelector('#rows').scrollTo({top:1e5,behavior:'instant'}))
    await page.locator('#more').waitFor({state:'hidden'})
    if (touch) await sheet(page, name)
    console.log('✓',name, 'tap/hold, recruitment, spells, tabs, audio, options, reload' + (touch ? ', sheet' : ''))
  } catch (err) {
    await page.screenshot({path:resolve(destination,name+'-error.png')})
    throw err
  } finally { await page.close() }
}

// A finger on the bar of the sheet, sent as real touch input. Only Chromium lets a script do that.
async function pull(page, distance, { moves = 10, pause = 50, rest = 0 } = {}) {
  const cdp = await page.context().newCDPSession(page)
  const box = await page.locator('.toolbar').boundingBox()
  const x = box.x + 40, y = box.y + 20
  // Supply input timestamps so the gesture speed isn't set by the test runner's rendering load.
  const start = Date.now()/1000
  let elapsed = 0
  const touch = (type, dy) => cdp.send('Input.dispatchTouchEvent',{
    type,timestamp:start+elapsed/1000,touchPoints:type==='touchEnd' ? [] : [{x,y:y+dy}],
  })
  await touch('touchStart',0)
  for (let i = 1; i <= moves; i++) {
    elapsed += pause || 24
    await touch('touchMove',distance*i/moves)
    if (pause) await sleep(pause)
  }
  let followed = 0
  if (rest) {
    await sleep(rest)
    followed = (await page.locator('.toolbar').boundingBox()).y - box.y
  }
  elapsed += rest + (pause || 24)
  await touch('touchEnd')
  await settled(page)
  await cdp.detach()
  return followed
}

// The phone menu slides away to show more of the tower, and stays away until it is asked for.
async function sheet(page, name) {
  const top = async sel => (await page.locator(sel).boundingBox()).y
  const height = page.viewportSize().height
  await settled(page)
  const before = await top('#summon')
  const expanded = () => page.evaluate(()=>[...document.querySelectorAll('[aria-expanded=true]')].map(tab=>tab.id).join())
  await page.tap('#tab-2')
  assert.equal(await expanded(),'tab-2')
  await page.tap('#tab-0')
  assert.equal(await expanded(),'tab-0','only the tab in view counts as expanded')
  await page.evaluate(()=>document.querySelector('#rows').scrollTo({top:140,behavior:'instant'}))
  const savedScroll = await page.evaluate(()=>document.querySelector('#rows').scrollTop)
  await page.tap('#fold')
  await settled(page)
  await page.tap('#tab-0')
  await settled(page)
  assert.equal(await page.evaluate(()=>document.querySelector('#rows').scrollTop),savedScroll,'the list opens where it was left')
  await page.tap('#tab-0')
  await settled(page)
  assert.equal(await folded(page),true,'the open tab closes the sheet')
  assert.equal(await page.locator('#pane').isVisible(),false)
  assert.equal(await expanded(),'')
  assert.ok(await top('#summon') > before + 180,'the controls move down with the sheet')
  await capture(page,name+'-folded')
  const summons = (await stored(page)).s.summons
  await page.waitForFunction(()=>Number(document.querySelector('#summoned').textContent) < 5)
  await page.touchscreen.tap(195,height*0.7)
  await page.tap('#settings')
  await page.tap('#close')
  await page.reload()
  await ready(page)
  const kept = await stored(page)
  assert.equal(kept.s.summons,summons+1,'the uncovered tower takes taps')
  assert.equal(kept.options.panel,false)
  assert.equal(await folded(page),true,'the sheet stays closed after a reload')
  await page.tap('#tab-2')
  await settled(page)
  assert.equal(await page.locator('#pane').isVisible(),true,'any tab opens the sheet again')
  assert.ok(Math.abs(await top('#summon') - before) < 1)
  await page.tap('#fold')
  await settled(page)
  assert.equal(await folded(page),true,'the arrow closes it as well')
  await page.tap('#gem-info')
  await settled(page)
  assert.equal(await page.locator('#tab-3[aria-expanded=true]').count(),1,'the crystals open their own tab')
  if (page.context().browser().browserType() !== chromium) return
  const flick = { moves:3, pause:0 }
  const followed = await pull(page,90,{...flick,rest:250})
  assert.ok(followed > 55 && followed <= 90,'the sheet follows the finger, moved ' + followed)
  assert.equal(await folded(page),false,'a finger that stops first lets the sheet return')
  assert.ok(Math.abs(await top('#summon') - before) < 1)
  await pull(page,-90,flick)
  assert.equal(await folded(page),false,'pushing up does nothing')
  await pull(page,160)
  assert.equal(await folded(page),true,'a long pull closes the sheet')
  await page.tap('#tab-1')
  await settled(page)
  await pull(page,90,flick)
  assert.equal(await folded(page),true,'so does a short flick')
  assert.ok(await top('#summon') > before + 180)
  await page.tap('#tab-1')
  await settled(page)
  await capture(page,name+'-reopened')
  const full = page.locator('#full')
  assert.equal(await full.getAttribute('aria-label'),'全画面で遊ぶ')
  await full.tap()
  await page.waitForFunction(()=>document.fullscreenElement && document.querySelector('#full-icon').getAttribute('href')==='#shrink')
  assert.equal(await full.getAttribute('aria-label'),'全画面を終える')
  await full.tap()
  await page.waitForFunction(()=>!document.fullscreenElement && document.querySelector('#full-icon').getAttribute('href')==='#expand')
}

// Holding a purchase repeats it, and a hold never adds an extra order when it ends. Holding the summon button does not blink.
async function holds(browser,tag) {
  const page = await fresh(browser,390,844,true)
  const level = async i => (await stored(page)).s.levels[i]
  const press = async (sel,ms) => {
    await page.locator(sel).scrollIntoViewIfNeeded()
    const b = await page.locator(sel).boundingBox()
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2)
    await page.mouse.down()
    await sleep(ms)
    await page.mouse.up()
  }
  try {
    await seed(page,{...freshGame(5),started:true,gold:1e7})
    await page.tap('[data-train="0"]')
    assert.equal(await level(0),2,'a tap buys one level')
    await press('[data-train="0"]',1100)
    const held = await level(0)
    assert.ok(held >= 6 && held <= 14,'a hold keeps buying, level ' + held)
    await sleep(250)
    assert.equal(await level(0),held,'nothing is bought after the release')
    await press('[data-train="2"]',1000)
    assert.equal(await level(2),1,'a hold stops once an ally has joined')
    await page.tap('[data-train="2"]')
    assert.equal(await level(2),2,'the next tap counts again')
    // Spells come in batches as well. The army and the spells each remember their own size.
    await seed(page,{...freshGame(5),started:true,gold:1e12})
    await page.tap('#tab-1')
    assert.deepEqual(await page.locator('#tools [data-batch]').allTextContents(),['×1','×10','MAX'])
    await page.tap('#tools [data-batch="1"]')
    assert.ok((await page.textContent('[data-learn="0"] .verb')).includes('+10'))
    await page.tap('[data-learn="0"]')
    assert.equal((await stored(page)).s.magic[0],10)
    await page.tap('#tools [data-batch="3"]')
    const most = spellQuote((await stored(page)).s,1,Infinity).amount
    assert.ok(most > 10)
    await page.tap('[data-learn="1"]')
    assert.equal((await stored(page)).s.magic[1],most)
    await capture(page,tag+'spell-batches')
    await page.tap('#tab-0')
    assert.equal(await page.getAttribute('#tools [data-batch="0"]','aria-pressed'),'true')
    await page.tap('#tab-1')
    assert.equal(await page.getAttribute('#tools [data-batch="3"]','aria-pressed'),'true')
    await seed(page,{...freshGame(5),started:true,gold:10,levels:UNITS.map((_,i)=>i===0?9:i===1?1:0)})
    assert.ok((await page.textContent('[data-train="0"] .verb')).includes('突破'),'shows breakthrough button before round milestone')
    await capture(page,tag+'breakthrough')
    await press('[data-train="0"]',700)
    assert.equal(await level(0),9)
    assert.ok((await page.textContent('#toast')).includes('ゴールドが足りません'),'a hold says what is missing')
    // Only what happens before the release counts. The lock goes off a second later, once a place is free.
    await page.evaluate(() => {
      window.locks = []
      const observer = new MutationObserver(() => {
        const locked = document.querySelector('#summon').classList.contains('locked')
        if (locked !== window.locks.at(-1)) window.locks.push(locked)
      })
      observer.observe(document.querySelector('#summon'),{attributes:true,attributeFilter:['class']})
      window.addEventListener('pointerup',()=>observer.disconnect(),{capture:true,once:true})
    })
    await press('#summon',5000)
    assert.ok((await stored(page)).s.summons >= 5)
    assert.deepEqual((await page.evaluate(()=>window.locks)).filter((_,i,all)=>i>=all.indexOf(true)),[true],'the lock stays on while places refill')
  } finally { await page.close() }
  console.log('✓',tag,'hold to upgrade, one ally per hold, no stray order, steady lock')
}

async function progression(browser,tag) {
  const page = await fresh(browser,390,844,true)
  try {
    await patient(page)
    const data = play({mode:'auto',goal:100,seconds:10800,interval:15}).game.s
    assert.equal(data.floor,101)
    const spent = EVOLVE_COSTS[0] + EVOLVE_COSTS[1] + EVOLVE_COSTS[0] * 2
    data.gems = Math.max(10, spent - rebirthGems(data) + 12)
    // Enough for every spell, so that no victory during the check brings another one within reach.
    data.gold=1e200
    await seed(page,data)
    assert.ok(await page.locator('#tab-1 i').isVisible(),'a dot marks the spells that the gold can buy')
    await page.tap('#tab-1')
    await page.tap('#tab-2')
    assert.equal(await page.locator('#tab-1 i').isVisible(),false,'the dot goes once they have been seen')
    await capture(page,tag+'treasure')
    await page.tap('#tab-3')
    await capture(page,tag+'rebirth-tab')
    await page.tap('[data-bless="0"]')
    assert.equal((await stored(page)).s.blessings[0], 1)
    await page.tap('[data-reset]')
    await capture(page,tag+'prestige')
    assert.match(await page.innerText('#dialog-body'),/魔晶石\s*\+\d+ 個/)
    await page.tap('#cancel')
    assert.equal((await stored(page)).s.rebirths,0)
    await page.tap('[data-reset]')
    await page.tap('#accept')
    const afterRebirthGems = data.gems - 2 + rebirthGems(data)
    assert.equal((await stored(page)).s.gems,afterRebirthGems)
    await page.locator('#rebirth-fx').waitFor({state:'visible'})
    await capture(page,tag+'rebirth-fx')
    await page.tap('#rebirth-fx')
    await page.locator('#rebirth-fx').waitFor({state:'hidden'})
    assert.equal(await page.locator('#sheet').isVisible(),false,'rebirth returns straight to the main screen')
    assert.equal(await page.getAttribute('#tab-0','aria-selected'),'true')
    await page.tap('#tab-3')
    await page.tap('#evolution')
    await capture(page,tag+'evolve')
    await page.tap('#evolve')
    assert.equal((await stored(page)).s.evolved[1],1,'rebirth gems evolve the bat')
    await capture(page,tag+'evolved')
    await page.tap('#evolve')
    await page.tap('[data-evolve="0"]')
    await page.tap('#evolve')
    assert.deepEqual((await stored(page)).s.evolved.slice(0,3),[1,2,0],'the slime costs twice as much')
    assert.equal((await stored(page)).s.gems,afterRebirthGems-spent)
    assert.equal(await page.getAttribute('#evolve','aria-disabled'),'true')
    assert.equal(await page.textContent('#evolve'),'進化させる'+fmt(EVOLVE_COSTS[1] * 2),'without enough gems the button is grey and shows the cost')
    await page.tap('#evolve',{force:true})
    assert.equal((await stored(page)).s.evolved[0],1,'nothing evolves without enough gems')
    await page.tap('#close')
    await page.tap('#tab-0')
    assert.equal(await page.textContent('[data-unit-index="1"] .stage'),'+2')
    const returned = await stored(page)
    assert.equal(returned.s.floor,1)
    assert.equal(returned.s.rebirths,1)
    assert.equal(returned.s.gems, afterRebirthGems - spent)
    assert.equal(returned.s.familiar,-1)
    assert.equal(returned.s.best,100)
    assert.equal(returned.s.chests,data.chests)
    assert.ok(returned.s.glow>=0 && returned.s.relics[returned.s.glow]>0)
    assert.deepEqual(returned.s.relics,data.relics)
    assert.equal(returned.s.levels[2],0)
    await page.tap('#auto-train')
    assert.equal((await stored(page)).s.autoTrain,true)
    await capture(page,tag+'reborn')
    await page.tap('#settings')
    const [download] = await Promise.all([page.waitForEvent('download'),page.tap('#export')])
    const raw = await readFile(await download.path(),'utf8')
    const file = decode(raw)
    assert.ok(file && file.s.rebirths === 1)
    await page.setInputFiles('#reader',{name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"s":null}')})
    await page.waitForSelector('#back')
    assert.ok((await page.textContent('#dialog-title')).includes('読み込めません'))
    await page.tap('#back')
    await page.setInputFiles('#reader',{name:'save.json',mimeType:'application/json',buffer:Buffer.from(raw)})
    await page.tap('#accept')
    assert.equal((await stored(page)).s.rebirths,1)
    const away = level(12)
    await seed(page,away,OFFLINE_CAP+120)
    assert.match(await rested(page,away,OFFLINE_CAP+120),/放置時間\s+8時間0分（上限）/)
    await capture(page,tag+'offline')
    await page.tap('#continue')
    await page.reload()
    await ready(page)
    assert.equal(await page.isVisible('#continue'),false,'offline award cannot be claimed again')
    await seed(page,level(10,{hp:1,target:formation(10).length-1}))
    await page.tap('#tower')
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).s.floor===11,SAVE_ID)
    assert.equal((await stored(page)).s.gems,2,'first-clear boss grants gems')
    assert.equal((await stored(page)).s.chests,1,'clearing a 10th floor stores a chest without auto-opening')
    assert.equal((await stored(page)).s.relics[0],0)
    await page.locator('#chest-fab').waitFor({state:'visible'})
    assert.equal(await page.textContent('#chest-count'),'1')
    await capture(page,tag+'chest-fab')
    await page.tap('#chest-fab')
    await page.locator('#chest-open').waitFor({state:'visible'})
    await capture(page,tag+'chest-closed')
    await page.tap('#chest-open')
    await page.locator('#chest-done').waitFor({state:'visible'})
    await capture(page,tag+'chest-opened')
    assert.equal((await stored(page)).s.chests,0)
    assert.equal((await stored(page)).s.relics[0],1,'player tap opens the chest and grants the relic')
    await page.tap('#chest-done')
    await page.locator('#chest-fab').waitFor({state:'hidden'})
    await seed(page,level(16,{chests:4}))
    await page.tap('#tab-2')
    await page.locator('#chest-banner').waitFor({state:'visible'})
    await page.tap('[data-open-chest]')
    await page.locator('#chest-open-all').waitFor({state:'visible'})
    await page.tap('#chest-open-all')
    await page.locator('.chest-loot-grid').waitFor({state:'visible'})
    await capture(page,tag+'chest-summary')
    assert.equal((await stored(page)).s.chests,0)
    assert.equal((await stored(page)).s.relics.reduce((a,b)=>a+b,0),4,'bulk open grants all stored chests')
    await page.tap('#chest-done')
    await seed(page,level(50,{bossSeconds:20}))
    await page.locator('#floor-down').waitFor({state:'visible'})
    await capture(page,tag+'boss-retreat')
    await seed(page,level(SUMMIT,{hp:1}))
    await page.tap('#tower')
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).s.summit,SAVE_ID)
    await capture(page,tag+'summit')
    assert.equal(await page.textContent('#summon strong'),'転生する')
    await page.tap('#summon')
    await page.tap('#accept')
    assert.equal((await stored(page)).s.floor,1)
    assert.equal((await stored(page)).s.best,SUMMIT)
    assert.equal((await stored(page)).s.tower,2)
    assert.equal((await stored(page)).s.gems,20002)
    console.log('✓',tag,'relics, contract, cancel, rebirth, automation, export/import, offline, boss, summit')
  } catch (err) {
    await page.screenshot({path:resolve(destination,tag+'progress-error.png')})
    throw err
  } finally { await page.close() }
}

async function companions(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = (sel,options) => touch ? page.tap(sel,options) : page.click(sel,options)
  const label = sel => page.locator(sel).textContent()
  const save = async () => (await stored(page)).s
  const price = i => fmt(FAMILIARS[i].gems)
  const [first] = PAL_ORDER
  try {
    await press('#tab-3')
    await capture(page,name+'before-rebirth')
    await press('#companions')
    assert.equal(await page.locator('[data-pick].waiting').count(),FAMILIARS.length,'everybody stands there as a silhouette')
    const body = await page.innerHTML('#dialog-body')
    for (const ally of FAMILIARS) assert.ok(!body.includes(ally.name) && !body.includes(ally.effect),'a silhouette tells nothing')
    assert.deepEqual(await page.locator('[data-pick]').allTextContents(),PAL_ORDER.map(price))
    assert.equal(await label('#take'),'解放する'+price(first),'without enough gems the button is grey and shows the cost')
    assert.equal(await page.getAttribute('#take','aria-disabled'),'true')
    await press('#take',{force:true})
    assert.deepEqual((await save()).pals,FAMILIARS.map(()=>0))
    await capture(page,name+'companions-locked')
    await press('#close')

    // The first one comes along at once.
    await seed(page,level(12,{gems:FAMILIARS[first].gems+3}))
    assert.equal(await page.isVisible('#expedition'),false)
    await press('#tab-3')
    assert.ok(await page.isVisible('#companions i'),'a dot tells that the gems are enough for somebody')
    await press('#companions')
    await press('#take')
    assert.equal(await label('#take'),'一緒に冒険中')
    assert.ok((await label('#familiar-card')).includes(FAMILIARS[first].name))
    await press('#close')
    const joined = await save()
    assert.deepEqual([joined.gems,joined.familiar,joined.pals],[3,first,FAMILIARS.map((_,i)=>Number(i === first))])
    assert.ok(await page.isVisible('#expedition'))
    assert.equal(await page.isVisible('#companions i'),false)

    const s=level(320,{tower:2,best:2319,rebirths:10,hp:enemyLife(320,0,2),
      familiar:3, gold:1.25e10,gems:FAMILIARS[4].gems+110})
    s.levels=UNITS.map((_,i)=>i < 30 ? 3 : 0)
    await seed(page,s)
    assert.ok((await page.getAttribute('#tower','aria-label')).includes('第2塔'))
    assert.equal(await page.locator('.mystery:visible').count(),1,'at most one hidden silhouette is shown')
    assert.ok(await page.isVisible('#expedition'))
    await capture(page,name+'companion-battle')
    await press('#expedition')
    assert.equal(await page.locator('[data-pick].waiting').count(),4)
    await press('[data-pick="2"]')
    assert.ok((await label('#familiar-card')).includes('ボスへのダメージ +35%'))
    await capture(page,name+'companions')
    await press('#take')
    assert.equal((await stored(page)).s.familiar,2)
    await page.reload()
    await ready(page)
    assert.equal((await stored(page)).s.familiar,2)
    assert.equal(await page.getAttribute('#expedition img','data-unit'),'50')
    await press('#tab-3')
    await capture(page,name+'rebirth')
    assert.equal(await label('#rebirth-count'),'10')
    assert.equal(await label('#start-gold'),fmt(startingGold(11)))
    assert.ok(await page.isVisible('#companions i'))
    await press('#companions')
    assert.equal(await label('#dialog-title'),'相棒'+s.gems)
    assert.ok((await label('#familiar-card')).includes('不死鳥'))
    await press('[data-pick="4"]')
    assert.equal((await label('#familiar-card')).trim(),'？？？')
    await press('#take')
    let mine = await save()
    assert.deepEqual([mine.gems,mine.pals[4],mine.familiar],[110,1,2],'the next one waits until the player takes it along')
    assert.ok((await label('#familiar-card')).includes('会心率 +6%'))
    assert.equal(await label('#take'),'花の妖精を連れていく')
    await capture(page,name+'companion-joined')
    await press('[data-pick="5"]')
    assert.equal(await label('#take'),'解放する'+price(5))
    await press('#take',{force:true})
    mine = await save()
    assert.deepEqual([mine.gems,mine.pals[5]],[110,0])
    await press('#close')
    assert.equal(await page.isVisible('#companions i'),false,'the dot goes once they have been seen')
    await press('[data-contract="3"]')
    assert.equal(await label('[data-bless="0"] .verb'),'契約 +10')
    await press('[data-bless="0"]')
    assert.equal((await stored(page)).s.blessings[0],10)
    assert.equal((await stored(page)).s.gems,0)
    await press('[data-bless="0"]',{force:true})
    assert.equal(await label('#toast'),'魔晶石が足りません')
    await press('[data-reset]')
    await press('#accept')
    await page.locator('#rebirth-fx').waitFor({state:'visible'})
    await press('#rebirth-fx')
    await page.locator('#rebirth-fx').waitFor({state:'hidden'})
    assert.equal(await page.getAttribute('#tab-0','aria-selected'),'true')
    const after=(await stored(page)).s
    assert.equal(after.rebirths,11)
    assert.deepEqual([after.familiar,after.pals],[2,mine.pals])
    assert.equal(after.tower,2)
    assert.equal(after.blessings[0],10)
    await press('[data-train="2"]')
    assert.equal((await stored(page)).s.levels[2],1)
    assert.equal(await page.locator('[data-unit-index="20"]').getAttribute('data-known'),'1')
    await press('[data-train="20"]')
    assert.equal((await stored(page)).s.levels[20],1)
    await press('#gold-info')
    assert.ok((await label('#dialog-body')).includes('8時間'))
    await press('#close')
    console.log('✓', name, 'companions for gems, silhouettes, selection and save, contracts, higher tower')
  } catch (error) {
    await page.screenshot({path:resolve(destination,name+'companion-error.png')})
    throw error
  } finally { await page.close() }
}

// The health bar of a boss as it can be seen on the tower: how much of it is lit, and its length that nothing covers.
const health = page => page.evaluate(() => {
  const tower = document.querySelector('#tower'), copy = document.createElement('canvas')
  copy.width = tower.width
  copy.height = tower.height
  const c = copy.getContext('2d',{willReadFrequently:true})
  c.drawImage(tower,0,0)
  const {data} = c.getImageData(0,0,copy.width,copy.height)
  const is = (i,color) => data[i]*65536 + data[i+1]*256 + data[i+2] === color
  let best = {part:0,length:0}
  for (let y = 0; y < copy.height; y++) {
    let lit = 0, dark = 0
    for (let i = y*copy.width*4, end = i+copy.width*4; i < end; i += 4) {
      if (is(i,0xe2305a)) lit++
      else if (is(i,0x43182b)) dark++
    }
    if (lit+dark > best.length) best = {part:lit/(lit+dark),length:lit+dark}
  }
  return best
})

// Up and down the tower: single steps, holds, both ends, the shortcut to the frontier, and the climb that goes by itself.
async function floors(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  const label = sel => page.locator(sel).textContent()
  const shown = sel => page.locator(sel).isVisible()
  const floor = async () => (await stored(page)).s.floor
  const hold = async (sel,until) => {
    const box = await page.locator(sel).boundingBox()
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await page.mouse.down()
    await page.waitForFunction(until)
    await page.mouse.up()
    const reached = await floor()
    await sleep(500)
    assert.equal(await floor(),reached,'the army stops with the release')
    return reached
  }
  try {
    await seed(page,level(60,{bossSeconds:20,hp:enemyLife(60)*0.4}))
    assert.deepEqual([await shown('#floor-down'),await shown('#floor-up'),await shown('#floor-front')],[true,false,false])
    await capture(page,name+'boss')
    const seen = []
    for (let i = 0; i < 6; i++) {
      seen.push(await health(page))
      await sleep(130)
    }
    const whole = Math.max(...seen.map(h => h.length))
    assert.ok(whole > 200,'the boss has a long health bar')
    for (const h of seen) {
      assert.ok(Math.abs(h.part-0.4) < 0.03,'the bar shows what is left of the boss, not ' + h.part)
      assert.ok(h.length > whole*0.96,'no figure and no number covers the bar')
    }
    await press('#floor-down')
    assert.equal(await floor(),59)
    await sleep(700)
    assert.ok(Math.abs((await health(page)).part-0.4) < 0.03,'the wounds of the boss can be seen from below')
    assert.deepEqual([await label('#floor-down-label'),await label('#floor-up-label')],['58F','60F'])
    assert.equal(await shown('#floor-front'),false,'one step up is all it takes')
    await press('#floor-down')
    assert.equal(await label('#floor-front'),'60Fボスへ')
    await press('#floor-up')
    assert.equal(await floor(),59)
    await press('#floor-up')
    assert.equal(await floor(),60)
    assert.ok(Math.abs((await stored(page)).s.hp / enemyLife(60) - 0.4) < 0.01,'the boss keeps its wounds')
    const low = await hold('#floor-down',()=>parseInt(document.querySelector('#floor-down-label').textContent) < 47)
    assert.ok(low <= 47 && low > 30,'a hold goes down floor by floor, to ' + low)
    await capture(page,name+'below')
    assert.ok(await hold('#floor-up',()=>parseInt(document.querySelector('#floor-up-label').textContent) > 53) >= 53)
    await press('#floor-front')
    assert.equal(await floor(),60,'the shortcut leads straight to the boss')
    assert.equal(await hold('#floor-down',()=>document.querySelector('#floor-down').getAttribute('aria-disabled') === 'true'),1)
    await capture(page,name+'first-floor')
    await page.locator('#floor-up').press('Enter')
    assert.equal(await floor(),2,'the keyboard moves one floor')
    assert.equal(await hold('#floor-up',()=>document.querySelector('#floor-up').hidden),60,'a hold ends at the frontier')
    if (touch && page.context().browser().browserType() === chromium) {
      // A real finger rests for a long time and drifts. The army keeps moving until it lifts.
      const cdp = await page.context().newCDPSession(page)
      const box = await page.locator('#floor-down').boundingBox()
      const finger = (type,dx,dy) => cdp.send('Input.dispatchTouchEvent',{type,
        touchPoints:type === 'touchEnd' ? [] : [{x:box.x+box.width/2+dx,y:box.y+box.height/2+dy}]})
      await finger('touchStart',0,0)
      await sleep(900)
      await finger('touchMove',9,40)
      const passed = await floor()
      assert.ok(passed < 58)
      await sleep(500)
      const last = await floor()
      assert.ok(last < passed,'a finger that slips off the button does not stop the army')
      await finger('touchEnd')
      await sleep(400)
      assert.ok(last - await floor() <= 2,'it stops when the finger lifts')
      await cdp.detach()
      await press('#floor-front')
    }

    await seed(page,level(48,{reached:50,best:49,hp:1,target:formation(48).length-1,laps:RAID_LAPS-1}))
    await capture(page,name+'strong-ahead')
    await press('#summon')
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).s.floor === 49,SAVE_ID)
    assert.equal(await label('#floor-up-label'),'50F')
    const climbed = (await stored(page)).s
    assert.deepEqual([climbed.floor,climbed.laps,climbed.chests,climbed.gems],[49,RAID_LAPS,0,0],'a victory leads one floor up')
    await capture(page,name+'strong')
    assert.ok((await health(page)).part > 0.95,'a strong enemy has the same bar')
    console.log('✓',name,'one floor per press, holds, both ends, shortcut, keyboard, climbing on')
  } catch (error) {
    await page.screenshot({path:resolve(destination,name+'floors-error.png')})
    throw error
  } finally { await page.close() }
}

// Goals and the places they lead to, strong and golden enemies, and the reward chain of a first evolution.
async function growth(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  const label = sel => page.locator(sel).textContent()
  const ready = () => page.locator('#quest.ready').waitFor()
  try {
    // The other two quests of the day are done, so that the one about a strong enemy hangs above the summon button.
    const hunt = daily([1,30,30,true],[4,1,0],[7,2,2,true])
    await seed(page,level(51,hunt))
    await press('#quest')
    assert.ok((await label('#toast')).includes(RAID_LAPS + 'つ突破'),'an unfinished goal says where to go')
    assert.equal(await label('#floor-down-label'),'49F','the way down passes the floor of a beaten boss')
    await press('#floor-down')
    await press('#quest')
    assert.ok((await label('#toast')).includes(`強敵まで あと${RAID_LAPS}階`))
    await capture(page,name+'lamps')
    await seed(page,level(49,{reached:50,laps:RAID_LAPS,best:49,hp:1,...hunt}))
    await press('#summon')
    await ready()
    assert.ok((await label('#toast')).includes(`+${MORALE_PCT}%`),'a strong enemy strengthens the attack on the next boss')
    await press('#quest')
    let s = (await stored(page)).s
    assert.deepEqual([s.raids,s.morale,s.goal,s.chests],[1,1,GUIDE.length+1,1])
    assert.equal(s.floor,50,'the army is back at the boss, with its bonus')
    assert.ok((await label('#toast')).includes('デイリー完了'))
    assert.equal(await page.locator('#quest').isVisible(),false,'nothing hangs there once the day is done')
    await capture(page,name+'morale')

    await seed(page,level(30,{goal:10,gems:EVOLVE_COSTS[0]}))
    await press('#quest')
    await press('#evolve')
    await capture(page,name+'evolution')
    await press('#close')
    await ready()
    await press('#quest')
    s = (await stored(page)).s
    assert.deepEqual([s.evolved[1],s.gems,s.chests,s.goal],[1,0,1,GUIDE.length])
    await page.waitForFunction(() => document.querySelectorAll('#quest-pips i').length === 3)
    assert.equal((await label('#quest-count')).split('/')[0],'0','the quests of the day follow the last of the first goals')
    await page.locator('#chest-fab').waitFor()
    await press('#tab-3')
    await press('#evolution')
    assert.equal(await label('#evolve'),'進化させる'+EVOLVE_COSTS[1])
    await press('#close')
    await press('#tab-0')
    await press('[data-inspect="1"].detail')
    assert.ok((await label('#dialog-title')).includes('コウモリ+1'))
    await press('#to-evolve')
    assert.equal(await page.getAttribute('[data-evolve="1"]','aria-pressed'),'true')
    await press('#close')

    const purse = level(33,{golden:0,hp:1,best:140,rebirths:1,familiar:0,gold:0})
    await seed(page,purse)
    await press('#summon')
    await page.waitForFunction(()=>document.querySelector('#gold').textContent !== '0')
    await capture(page,name+'golden')
    const places = [[2,'#tab-0[aria-selected=true]'],[7,'#tab-1[aria-selected=true]'],[8,'#tab-3[aria-selected=true]'],[6,'#chest-open']]
    for (const [goal,target] of places) {
      await seed(page,level(12,{goal,chests:1}))
      if (goal === 2) await press('#tab-2')
      await press('#quest')
      await page.locator(target).waitFor()
    }
    console.log('✓',name,'goals and where they lead, strong enemies, evolution, golden enemy')
  } catch (error) {
    await page.screenshot({path:resolve(destination,name+'growth-error.png')})
    throw error
  } finally { await page.close() }
}

// Quests of the day, achievements and the book: what can be collected, where the rest leads, and what midnight brings.
async function records(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  const label = sel => page.locator(sel).textContent()
  const dot = sel => page.locator(sel+' i').last().isVisible()
  const save = async () => (await stored(page)).s
  try {
    const grown = level(121,{best:120,rebirths:1,familiar:0,summons:900,kills:400,earned:2e30,raids:7,skies:1,gilded:1,called:[0,9,4,0,0,0],
      relics:RELICS.map((_,i)=>Number(i < 5)),levels:UNITS.map((_,i)=>i < 9 ? 90 : 0),met:UNITS.map((_,i)=>Number(i < 9)),
      slain:Array.from({length:24},(_,i)=>i < 12 ? 40 - i : 0),news:['ally3','foe11'],trophies:{floor:3,kills:2}})
    const busy = {...grown,...daily([0,100,38],[4,2,1],[6,5,5])}
    await seed(page,busy,30)
    assert.ok(await dot('#tab-4'),'a finished quest marks the tab')
    assert.equal(await label('#quest-text'),'魔法を使う','the finished quest comes first')
    await press('#tab-4')
    assert.equal(await page.locator('.row').count(),3)
    assert.equal(await dot('#tab-4'),false)
    await capture(page,name+'quests')

    // A finished one pays, an unfinished one leads to its place, and one that has paid does neither.
    const gems = questGems(busy)
    assert.equal(await label('[data-quest="2"] .price'),String(gems))
    await press('[data-quest="2"]')
    assert.deepEqual([(await save()).gems,(await save()).daily.map(q => q.paid)],[gems,[false,false,true]])
    assert.ok((await label('#gain')).includes('+'+gems))
    await page.locator('[data-quest="2"][aria-disabled=true]').waitFor()
    assert.equal(await label('#quest-text'),'敵を倒す','the next one takes its place')
    await page.locator('[data-quest="2"]').click({force:true})
    assert.equal((await save()).gems,gems,'nothing pays twice')
    await press('[data-quest="1"]')
    assert.ok((await label('#toast')).includes('下の階'))

    // Achievements: one press collects every step that has been reached.
    assert.ok(await dot('[data-list=trophies]'))
    await press('[data-list=trophies]')
    const known = TROPHIES.filter(t => standing(busy,t).state !== 'hidden'), ripe = known.filter(t => standing(busy,t).state === 'ready')
    assert.equal(await page.locator('.row:visible').count(),known.length,'only those the player has come across')
    assert.equal(await page.locator('.row.ready').count(),ripe.length)
    assert.deepEqual(await page.locator('.row').evaluateAll(rows => rows.map(row => row.classList.contains('ready')).lastIndexOf(true)),ripe.length-1,'on top')
    await capture(page,name+'trophies')
    const floor = standing(busy,TROPHIES.find(t => t.key === 'floor'))
    assert.equal(await label('[data-trophy=floor] .price'),String(floor.gems))
    await press('[data-trophy=floor]')
    assert.deepEqual([(await save()).gems,(await save()).trophies.floor],[gems+floor.gems,floor.reached])
    assert.equal(await page.locator('[data-trophy=floor]').getAttribute('aria-disabled'),'true')
    for (const { key } of ripe) if (key !== 'floor') await press(`[data-trophy=${key}]`)
    assert.equal(await dot('[data-list=trophies]'),false)
    assert.equal((await save()).gems,gems+ripe.reduce((n,t) => n + standing(busy,t).gems,0))

    // The book: what has been found, one silhouette in each chapter but the last, and marks on what is new until it has been seen.
    assert.ok(await dot('#book'))
    await press('#book')
    assert.equal(await label('#dialog-title'),`図鑑　${found(busy)}種`)
    for (let i = 0; i < CHAPTERS.length; i++) {
      await press(`[data-chapter="${i}"]`)
      const pages = readable(busy,i), hidden = pages.filter(p => !p.known)
      assert.equal(await page.locator('#pages button').count(),pages.length)
      assert.equal(hidden.length,CHAPTERS[i].name === '相棒' ? FAMILIARS.length - 1 : 1)
      assert.equal(await page.locator('#pages .waiting').count(),hidden.length)
      assert.equal(await page.locator('#pages .new-mark').count(),pages.filter(p => busy.news.includes(p.key)).length)
      if (hidden.length) {
        await press('#pages .waiting')
        assert.equal((await label('#page')).trim(),'？？？','a silhouette tells nothing')
      }
      await press('#pages button')
      assert.ok((await label('#page')).includes(pages[0].name) && (await label('#page')).includes(pages[0].line))
      await capture(page,name+'book-'+i)
    }
    await press('#close')
    assert.equal(await dot('#book'),false)
    await page.reload()
    await ready(page)
    assert.deepEqual((await save()).news,[])

    // Every unfinished quest leads somewhere.
    const places = [[2,'#tab-0[aria-selected=true]'],[7,'#tab-1[aria-selected=true]'],[6,'#hint'],[8,'#toast']]
    for (const [id,target] of places) {
      await seed(page,{...grown,...daily([0,100,100,true],[3,2,2,true],[id,5,0])})
      await press('#tab-4')
      await press('[data-list=quests]')
      await press('[data-quest="2"]')
      await page.locator(target).waitFor()
    }

    // Midnight while the game is open: what was finished pays, and three other quests are there.
    await seed(page,busy)
    await press('#tab-4')
    await page.evaluate(() => {
      const date = Date.prototype.getDate
      Date.prototype.getDate = function () { return date.call(this) + 1 }
    })
    await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('前回のデイリー'))
    let next = await save()
    assert.deepEqual([next.day,next.gems,next.goal],[today+1,gems,GUIDE.length+1])
    assert.deepEqual(next.daily.map(q => q.id),questsOf(busy,today+1).map(q => q.id))
    assert.ok(next.daily.every(q => !busy.daily.some(old => old.id === q.id)),'none of them is the same as before')
    assert.deepEqual(await page.locator('.row .title').allTextContents(),next.daily.map(q => QUESTS[q.id].text))
    // After a longer absence the dialog says the same.
    const slept = {...busy,day:today-2}, same = new Game(structuredClone(slept))
    same.offline(7200)
    const late = same.today(today).gems
    assert.equal(late,gems)
    await seed(page,slept,7200)
    await caughtUp(page)
    assert.ok((await label('#dialog-body')).includes('前回のデイリー魔晶石 +'+late))
    await capture(page,name+'late')
    next = await save()
    assert.deepEqual([next.day,next.gems],[today,same.s.gems])
    console.log('✓',name,'quests of the day, achievements, book, midnight')
  } catch (error) {
    await page.screenshot({path:resolve(destination,name+'records-error.png')})
    throw error
  } finally { await page.close() }
}

// The book at its fullest: everything stays inside the dialog, every text fits, and only the pages scroll.
async function library(browser,tag) {
  const page = await fresh(browser,1280,720)
  try {
    await seed(page,high)
    await page.locator('#tab-4').evaluate(b=>b.click())
    for (const [width,height] of SCREENS) {
      await page.setViewportSize({width,height})
      await sleep(60)
      await leaf(page,tag+'library')
    }
    console.log('✓',tag,'every page of the book across',SCREENS.length,'viewport sizes')
  } finally { await page.close() }
}

async function leaf(page,label) {
  await page.locator('#book').evaluate(b=>b.click())
  await page.evaluate(()=>Promise.all(document.querySelector('#sheet').getAnimations().map(a=>a.finished)))
  const {width,height} = page.viewportSize()
  let place
  for (let i = 0; i < CHAPTERS.length; i++) {
    await page.locator(`[data-chapter="${i}"]`).evaluate(b=>b.click())
    const {found,at} = await page.evaluate(()=>{
      const rect = selector => document.querySelector(selector).getBoundingClientRect()
      const body = document.querySelector('#dialog-body'), box = body.getBoundingClientRect(), found = []
      for (const part of ['.chapters','#page','#pages']) {
        const b = rect(part)
        if (b.left < box.left || b.right > box.right + 1 || b.bottom > box.bottom + 1) found.push(part+' is cut off')
      }
      if (body.scrollHeight > body.clientHeight + 1) found.push('the whole dialog scrolls')
      if (rect('#pages').height < 110) found.push('hardly any pages in sight')
      const card = document.querySelector('#page'), pages = [...document.querySelectorAll('#pages button')], heights = new Set()
      for (const page of pages) {
        page.click()
        heights.add(card.offsetHeight)
        if (card.scrollWidth > card.clientWidth || card.scrollHeight > card.clientHeight) found.push('no room for the text about '+page.getAttribute('aria-label'))
      }
      if (heights.size > 1) found.push('the card changes its height: '+[...heights])
      if (pages.some(node => Math.min(node.offsetWidth,node.offsetHeight) < 40)) found.push('pages are hard to tap')
      if ([...document.querySelectorAll('.chapters button')].some(node => node.scrollWidth > node.clientWidth + 2)) found.push('a name does not fit')
      return {found,at:Math.round(rect('#pages').top)}
    })
    place ??= at
    if (at !== place) found.push('the pages jump between chapters')
    if (found.length) errors.push(`${label} ${i} ${width}x${height}: ${found.join(' | ')}`)
  }
  if ([320,390,844].includes(width)) await page.screenshot({path:resolve(destination,`${label}-${width}.png`)})
  await page.locator('#close').evaluate(b=>b.click())
}

// The dialogs that take gems, with everybody in them: the button is in sight, and nothing is cut off or covered.
async function bargain(page,label,opener,card,button) {
  await page.locator(opener).evaluate(b=>b.click())
  await page.evaluate(()=>Promise.all(document.querySelector('#sheet').getAnimations().map(a=>a.finished)))
  const found = await page.evaluate(([card,button])=>{
    const node = selector => document.querySelector(selector), rect = selector => node(selector).getBoundingClientRect()
    const outside = (a,b) => a.left < b.left - 1 || a.right > b.right + 1
    const found = new Set(), everybody = [...document.querySelectorAll('.companion')]
    const look = () => {
      const body = rect('#dialog-body'), list = rect('.companions'), chosen = rect('.companion[aria-pressed=true]'), change = rect(card), deal = rect(button)
      if (deal.bottom > body.bottom + 1) found.add('the button is out of sight')
      if (deal.top < change.bottom) found.add('the button covers the card')
      if (chosen.top < list.top - 1 || chosen.bottom > list.bottom + 1) found.add('the chosen one is out of sight')
      if ([...node(card).querySelectorAll(':not(wbr)')].some(part => outside(part.getBoundingClientRect(),change))) found.add('the card is cut off')
      if ([list,change,deal].some(box => outside(box,body))) found.add('the dialog is too wide')
      if ([node(card),node(button)].some(part => part.scrollWidth > part.clientWidth + 2)) found.add('a text does not fit')
    }
    look()
    if (everybody.length < 9) for (const one of [...everybody,document.querySelector('.companion.waiting')]) {
      one.click()
      look()
    }
    if (everybody.some(one => Math.min(one.offsetWidth,one.offsetHeight) < 44)) found.add('somebody is hard to tap')
    if (everybody.some(one => one.scrollWidth > one.clientWidth + 2)) found.add('a name or a price does not fit')
    return [...found]
  },[card,button])
  const {width,height} = page.viewportSize()
  if (found.length) errors.push(`${label} ${width}x${height}: ${found.join(' | ')}`)
  if ([320,390,844].includes(width)) await page.screenshot({path:resolve(destination,`${label}-${width}.png`)})
  await page.locator('#close').evaluate(b=>b.click())
}

// The bars of a squad in the thick of the fight. Time stands still for every look, so the save tells what the bars have to show.
async function melee(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  try {
    // Fifteen slimes and the nine cheapest allies wear one enemy after the other down.
    const allies = [1,2,3,4,5,16,17,18,19]
    for (const [floor,target] of [[52,0],[53,1]]) {
      await seed(page,level(floor,{target,hp:enemyLife(floor,target),summons:900,gold:5e5,familiar:0,rebirths:1,magic:[4,3,10,12,0,0,0,0,0,0],
        levels:UNITS.map((_,i)=>i ? allies.includes(i) ? 9 : 0 : 64),met:UNITS.map((_,i)=>Number(!i || allies.includes(i)))}))
      await page.locator('#spell-0').evaluate(button => button.click())
      await sleep(1500)
      const looks = await page.evaluate(async key => {
        const tower = document.querySelector('#tower'), copy = document.createElement('canvas'), looks = []
        const colors = new Map([[0xe2305a,'left'],[0x43182b,'lost'],[0x8c2748,'next']])
        for (let n = 0; n < 16; n++) {
          for (let i = 0; i < 4; i++) document.querySelector('#summon').click()
          await new Promise(resolve => setTimeout(resolve,130))
          window.dispatchEvent(new Event('pagehide'))
          const {s} = JSON.parse(localStorage.getItem(key))
          copy.width = tower.width
          copy.height = tower.height
          const c = copy.getContext('2d',{willReadFrequently:true})
          c.drawImage(tower,0,0)
          const {data} = c.getImageData(0,0,copy.width,copy.height), rows = []
          for (let y = 0, i = 0; y < copy.height; y++) {
            const bars = []
            for (let x = 0, before = ''; x < copy.width; x++, i += 4) {
              const kind = colors.get(data[i]*65536 + data[i+1]*256 + data[i+2]) ?? ''
              if (kind && !before) bars.push({left:0,lost:0,next:0})
              if (kind) bars.at(-1)[kind]++
              before = kind
            }
            if (bars.some(bar => bar.left)) rows.push({y,bars})
          }
          looks.push({s,rows,crowd:Number(document.querySelector('#summoned').textContent)})
          window.dispatchEvent(new Event('pageshow'))
        }
        return looks
      },SAVE_ID)
      const high = Math.max(...looks.map(look => look.rows.length)), shares = looks.map(({s}) => Math.round(s.hp/opponentLife(s)*10))
      assert.ok(high >= 3 && Math.max(...looks.map(look => look.crowd)) > 8,'a crowd fights over the bars')
      assert.ok(new Set(shares).size >= 4,'health goes down before their eyes: '+shares)
      for (const {s,rows} of looks) {
        assert.ok(rows.length === high && rows.at(-1).y - rows[0].y === high-1,'one set of bars, at full height')
        for (const {bars} of rows) {
          const lengths = bars.map(bar => bar.left+bar.lost+bar.next)
          assert.equal(bars.length,formation(s.floor).length,'one bar for each enemy')
          assert.ok(Math.max(...lengths) - Math.min(...lengths) <= 1 && lengths[0] > 25,'no figure and no number covers a bar: '+lengths)
          bars.forEach((bar,i) => {
            const share = bar.left/lengths[i], left = i === s.target ? s.hp/opponentLife(s) : 0
            assert.ok(Math.abs(share-left) < 0.05,`enemy ${i} shows ${share}, and ${left} is left`)
            assert.equal(bar.next,i > s.target ? lengths[i] : 0,'those who wait are whole and darker')
          })
        }
      }
      await capture(page,name+'melee-'+floor)
    }
    console.log('✓',name,'every bar of a squad stays clear and true in a crowd')
  } catch (error) {
    await page.screenshot({path:resolve(destination,name+'melee-error.png')})
    throw error
  } finally { await page.close() }
}

// What the controls say about themselves: to a mouse, to the keyboard and to a finger that stays. Asking never casts.
async function hints(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  const label = sel => page.locator(sel).textContent()
  const card = page.locator('#hint')
  const gone = () => card.waitFor({state:'hidden'})
  const active = async () => (await stored(page)).s.active.map(t => t > 0)
  // Only Chromium takes real touches from a script. The others get the same events by hand, and the click that some
  // browsers send after a long press.
  const cdp = touch && browser.browserType() === chromium && await page.context().newCDPSession(page)
  const finger = async (sel,time) => {
    if (cdp) {
      // The spell moves with the drawer. Read its final position before sending coordinates.
      await settled(page)
      const box = await page.locator(sel).boundingBox()
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]})
      await sleep(time)
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    } else await page.locator(sel).evaluate(async (node,time) => {
      const at = {bubbles:true,cancelable:true,pointerType:'touch',pointerId:9}
      node.dispatchEvent(new PointerEvent('pointerdown',at))
      await new Promise(resolve => setTimeout(resolve,time))
      node.dispatchEvent(new PointerEvent('pointerup',at))
      node.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}))
    },time)
  }
  const ask = sel => touch ? finger(sel,600) : page.hover(sel)
  const leave = () => touch ? page.tap('#tab-1') : page.mouse.move(3,3)
  try {
    const s = level(52,{summons:49,rebirths:1,familiar:0,magic:[8,6,3,0,0,0,0,0,0,0],relics:RELICS.map((_,i)=>i === 7 ? 2 : i === 8 ? 6 : 0),
      levels:UNITS.map((_,i)=>i < 8 ? 9 : 0),met:UNITS.map((_,i)=>Number(i < 8))})
    const facts = [0,1].map(i => spellFacts(s,i))
    const tells = async i => {
      const text = (await card.innerText()).replace(/\s+/g,' ')
      for (const word of [MAGIC[i].name,'Lv.'+s.magic[i],...Object.values(facts[i])]) assert.ok(text.includes(word),`${word} is missing in: ${text}`)
      return text
    }
    assert.deepEqual(facts.map(f => Object.values(f).join(' ')),['全員の攻撃力 ×2 24.8秒 4分33秒','獲得ゴールド ×1.8 37.2秒 9分5秒'])
    await seed(page,s,30)
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.startsWith('留守中'))
    for (const i of [0,1]) {
      const spell = '#spell-'+i
      await ask(spell)
      await card.waitFor()
      await tells(i)
      assert.deepEqual(await active(),[false,false],'asking does not cast')
      const spoken = await page.getAttribute(spell,'aria-label')
      for (const word of Object.values(facts[i])) assert.ok(spoken.includes(word),'a screen reader hears it as well')
      const apart = await page.evaluate(()=>{
        const card = document.querySelector('#hint').getBoundingClientRect(), toast = document.querySelector('#toast').getBoundingClientRect()
        return !toast.width || toast.bottom <= card.top || toast.top >= card.bottom
      })
      assert.ok(apart,'a message leaves the card readable')
      await capture(page,name+'card-'+i)
      await leave()
      await gone()
    }
    await press('#tab-1')
    for (const i of [0,1]) {
      const row = (await label(`[data-magic-index="${i}"]`)).replace(/\s+/g,' ')
      for (const word of Object.values(facts[i])) assert.ok(row.includes(word),'the shop says the same: '+row)
    }
    await press('#tab-0')

    if (touch) {
      await finger('#spell-0',600)
      await card.waitFor()
      const {summons,goal} = (await stored(page)).s, chip = await page.locator('#quest').boundingBox()
      await page.touchscreen.tap(chip.x+chip.width/2,chip.y+chip.height/2)
      await gone()
      assert.equal(await label('#summoned'),'0','a tap on the card only puts it away')
      await finger('#spell-0',600)
      await card.waitFor()
      await card.waitFor({state:'hidden',timeout:5500})
      const after = (await stored(page)).s
      assert.deepEqual([after.summons,after.goal],[summons,goal],'and the goal behind it stays as it was')
    } else {
      await page.locator('#quest').focus()
      await page.keyboard.press('Tab')
      await tells(0)
      await page.keyboard.press('Escape')
      assert.equal(await card.isVisible(),false,'Escape closes the card')
      await page.keyboard.press('Tab')
      assert.equal(await card.isVisible(),false,'the summon button says everything itself')
      await page.keyboard.press('Tab')
      await tells(1)
      await page.keyboard.press('Enter')
      assert.deepEqual(await active(),[false,true],'the keyboard casts')
      await page.locator('#tab-0').focus()
      await gone()
    }

    // The number of slimes, and the allies that come on top of it.
    assert.equal(await label('#summon small'),'長押しで連続召喚')
    await press('#summon')
    assert.equal(await label('#summon small'),'仲間は別枠で自動出撃','whoever can summon learns whom the number leaves out')
    await press('#gold-info')
    const allies = Number((await label('#dialog-body')).match(/出撃中の仲間\s*(\d+)体/)[1])
    assert.ok(allies >= 5 && Number(await label('#summoned')) <= 1,`${allies} allies are out, and the count leaves them out`)
    await press('#close')
    if (!touch) {
      await page.hover('#stock')
      await card.waitFor()
      const text = await card.innerText()
      for (const word of ['スライム',maxDemons(s)+'体','召喚できる上限','仲間は別枠']) assert.ok(text.includes(word),word)
      await capture(page,name+'card-count')
      await page.mouse.down()
      await page.mouse.up()
      await sleep(700)
      assert.equal(await card.isVisible(),false,'whoever goes on clicking there is left alone')
      await leave()
      await page.hover('#stock')
      await card.waitFor()
      await leave()
      await gone()
    }
    await page.evaluate(()=>{ for (let i = 0; i < 9; i++) document.querySelector('#summon').click() })
    assert.equal(await label('#summoned'),String(maxDemons(s)))
    await page.waitForFunction(()=>document.querySelector('.command').textContent === 'スライム上限枠が空くまでロック')
    await capture(page,name+'slime-limit')

    // Cast, the spell does what its card says. Pressed too early, it explains itself again.
    const usual = unitPower(s,0), raging = unitPower({...s,active:[9,0]},0)
    assert.ok(Math.abs(raging - usual*2) <= 1)
    assert.ok((await label('[data-unit-index="0"] .summary')).includes(fmt(usual)))
    await press('#spell-0')
    assert.ok((await active())[0],'a short press casts')
    assert.ok((await label('#notice')).includes('全員の攻撃力 ×2'))
    await page.waitForFunction(text => document.querySelector('[data-unit-index="0"] .summary').textContent.includes(text),fmt(raging))
    await leave()
    await gone()
    // A spell that does not answer is marked as disabled, and Playwright would wait for it.
    const insist = () => touch ? page.tap('#spell-0',{force:true}) : page.click('#spell-0',{force:true})
    await insist()
    await card.waitFor()
    assert.ok(/発動中 あと\d+秒/.test(await tells(0)),'and how long it goes on')
    await seed(page,{...s,cooldown:[275,0]})
    assert.match(await label('#spell-0 .quick-time'),/^4:3[45]$/)
    await insist()
    await card.waitFor()
    assert.ok(/再使用まで あと4分3[45]秒/.test(await tells(0)),'or when it is ready')
    assert.equal((await active())[0],false)
    await seed(page,{...s,relics:s.relics.map((level,i)=>i === DEEP.watch ? 10 : level)})
    await ask('#spell-0')
    await card.waitFor()
    assert.ok((await tells(0)).includes('切れたとき 60% でもう一度発動'),'and that it may start again on its own')
    assert.ok((await page.getAttribute('#spell-0','aria-label')).includes('切れたとき60%でもう一度発動'))
    await seed(page,level(12,{goal:4}))
    await press('#quest')
    await card.waitFor()
    assert.ok((await card.innerText()).includes('×1.6'),'the goal to use magic says what magic there is')
    console.log('✓',name,'both spells and the count explain themselves, casting does what they say')
  } catch (error) {
    await page.screenshot({path:resolve(destination,name+'hints-error.png')})
    throw error
  } finally { await page.close() }
}

// What the open game asks of a device while nobody touches it. The page once kept every tab of a computer busy with
// animations that never ended, a request for every refresh of the screen, and hundreds of small rectangles per picture.
async function calm(browser,tag,touch) {
  const page = await fresh(browser,touch?390:1440,touch?844:900,touch)
  try {
    await page.addInitScript(() => {
      const work = window.work = {asked:0,commands:0,texts:0,pictures:new Set(),refreshes:new Set()}
      window.focused = true
      document.hasFocus = () => window.focused
      const request = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = f => request(t => { work.asked++; f(t) })
      const context = CanvasRenderingContext2D.prototype
      for (const name of ['drawImage','fillRect','fill','stroke','fillText','strokeText','measureText']) {
        const native = context[name]
        context[name] = function (...args) {
          if (this.canvas.id === 'tower') work.pictures.add(document.timeline.currentTime)
          if (/Text$/.test(name)) work.texts++
          work.commands++
          return native.apply(this,args)
        }
      }
      addEventListener('DOMContentLoaded',() => new MutationObserver(() => work.refreshes.add(document.timeline.currentTime))
        .observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true}))
    })
    // A boss, a busy army and a finished goal: as much as the screen ever shows without the player.
    await seed(page,level(60,{gold:5.3e6,...daily([0,100,30],[4,2,1],[6,5,5]),chests:1,rebirths:1,familiar:0,levels:UNITS.map((_,i)=>i<8?8:0),met:UNITS.map((_,i)=>Number(i<8))}))
    await page.locator('#quest.ready').waitFor()
    await sleep(700)
    const measure = async () => {
      const read = () => page.evaluate(() => ({asked:work.asked,commands:work.commands,texts:work.texts,
        pictures:work.pictures.size,refreshes:work.refreshes.size,time:performance.now()}))
      const a = await read()
      await sleep(1500)
      const b = await read(), seconds = (b.time-a.time)/1000, pictures = b.pictures-a.pictures
      return {pictures:pictures/seconds,asked:(b.asked-a.asked)/seconds,refreshes:(b.refreshes-a.refreshes)/seconds,
        commands:(b.commands-a.commands)/pictures,texts:(b.texts-a.texts)/seconds}
    }
    const expect = (found,most,what) => {
      if (!(found <= most)) errors.push(`${tag}calm ${touch?'touch':'mouse'}: ${what} ${found.toFixed(1)}, at most ${most} expected`)
    }
    const rest = async where => expect(await page.evaluate(() => document.getAnimations()
      .filter(a => a.effect.getComputedTiming().endTime === Infinity).length),0,'style animations without an end '+where)
    const playing = await measure()
    assert.ok(playing.pictures>8,'the tower keeps moving')
    expect(playing.pictures,40,'pictures a second')
    expect(playing.asked,80,'requests for a picture a second')
    expect(playing.commands,320,'drawing commands per picture')
    expect(playing.texts,60,'texts written a second')
    expect(playing.refreshes,10,'refreshes of the menu a second')
    await rest('on the page')
    await page.evaluate(() => { window.focused = false })
    await sleep(100)
    expect((await measure()).pictures,touch?40:20,'pictures a second beside another window')
    await page.evaluate(() => { window.focused = true })
    await page.locator('#chest-fab').click()
    await page.locator('#chest-open').waitFor()
    await rest('around the chest')
    expect((await measure()).pictures,20,'pictures a second behind a dialog')
    console.log('✓',tag,touch?'touch':'mouse','pictures, drawing commands and refreshes stay few',
      Object.fromEntries(Object.entries(playing).map(([k,v]) => [k,Math.round(v*10)/10])))
  } finally { await page.close() }
}

// The card of a spell with its longest text: on the screen, pointing at its button, and clear of wallet, menu and messages.
async function spellCard(page,i,label) {
  await page.hover('#spell-'+i)
  await page.locator('#hint').waitFor()
  const found = await page.evaluate(async i=>{
    const node = document.querySelector('#hint'), toast = document.querySelector('#toast'), box = selector => document.querySelector(selector).getBoundingClientRect()
    // The game may put away a message of its own at this very moment. The next try then has the place for itself.
    do {
      toast.textContent = 'ゴールドが足りません'
      toast.hidden = false
      await Promise.all([node,toast].flatMap(n => n.getAnimations()).map(a => a.finished.catch(() => {})))
    } while (toast.hidden)
    const card = box('#hint'), button = box('#spell-'+i), found = []
    const tip = card.left + node.clientLeft + parseFloat(node.style.getPropertyValue('--tip'))
    const meets = b => Math.min(card.right,b.right) > Math.max(card.left,b.left)+1 && Math.min(card.bottom,b.bottom) > Math.max(card.top,b.top)+1
    if (card.left < 0 || card.right > innerWidth || card.top < 0 || card.bottom > button.top) found.push('the card is out of place')
    if (Math.abs(tip - button.left - button.width/2) > 4) found.push('the card points past its button')
    if (node.scrollWidth > node.clientWidth || [...node.children].some(line => line.getBoundingClientRect().height > 40)) found.push('the card is too narrow')
    for (const other of ['.wallet','.utilities','.menu .tabs','#toast']) if (meets(box(other))) found.push('the card meets '+other)
    if (node.children.length !== 5) found.push('the card is not at its tallest')
    toast.hidden = true
    return found
  },i)
  const {width,height} = page.viewportSize()
  if (found.length) errors.push(`${label} ${i} ${width}x${height}: ${found.join(' | ')}`)
  await page.mouse.move(2,2)
}

async function treasures(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  try {
    const s = level(200,{best:199,rebirths:2,familiar:1,seconds:SKY_PERIOD+6,chests:1,glow:0,
      relics:RELICS.map((_,i)=> i < DEEP.flag ? 2 : i === DEEP.flag || i === DEEP.map ? 1 : 0)})
    await seed(page,s)
    await press('#tab-2')
    assert.equal(await page.innerText('#found'),'18種','shows owned relic count without spoiling total')
    assert.match(await page.innerText('.glowing'), /全員の攻撃力 \+20%/)
    // The bonus of this run leads the list, then come the ranks, every one of them in its own colour.
    const ranks = async () => page.locator('.row.extra:visible').evaluateAll(rows => rows.map(row => {
      const label = row.querySelector('.rarity')
      return [Number(row.dataset.index),label.textContent,getComputedStyle(label).color]
    }))
    const shown = await ranks()
    assert.deepEqual(shown.map(([i]) => i).slice(0,4),[0,DEEP.map,DEEP.flag,1])
    assert.ok(shown.every(([i,label]) => label === RANKS[relicRank(i)].name))
    assert.equal(new Set(shown.map(([,,color]) => color)).size,3)
    assert.match(await page.innerText('[data-relic="16"]'),/移動時間 -3%/)
    assert.match(await page.innerText('[data-relic="23"]'),/宝箱の出現率 \+2%/)
    assert.equal(await page.locator('[data-index="18"]').isVisible(),false,'undiscovered relics stay hidden without spoilers')
    const sky = page.locator('#sky-chest')
    await sky.waitFor()
    await capture(page,name+'flight')
    const box = await sky.boundingBox()
    const x=box.x+box.width/2, y=box.y+box.height/2
    if (touch) await page.touchscreen.tap(x,y)
    else await page.mouse.click(x,y)
    await sky.waitFor({state:'hidden'})
    const caught = (await stored(page)).s
    assert.equal(caught.skyClaim,1)
    assert.equal(caught.summons,0)
    assert.ok(caught.gold>s.gold)
    await page.reload()
    await ready(page)
    assert.equal(await sky.isVisible(),false)
    await seed(page,lucky({rebirths:2,chests:1,relics:s.relics},([relic]) => relic === DEEP.bank))
    await press('#chest-fab')
    await press('#chest-open')
    await page.waitForSelector('#chest-done')
    assert.equal(await page.textContent('.chest-tag'),'レアNEW!')
    assert.match(await page.innerText('.chest-effect'),/留守中のゴールド.*\+10%/)
    await capture(page,name+'bank')
    await press('#chest-done')
    // Where nothing stands in the way, a relic simply grows on.
    for (const [relic,from,told] of [[11,10,/^仲間の体力\s+\+100%\s*→\s*\+110%$/],[DEEP.diary,5,/^転生時のスライム\s+Lv\.100\s*→\s*Lv\.120$/]]) {
      await seed(page,lucky({rebirths:2,chests:1,relics:RELICS.map((r,i)=>i === relic ? from : i < 16 ? 12 : 1)},([found]) => found === relic))
      await press('#chest-fab')
      await press('#chest-open')
      await page.waitForSelector('#chest-done')
      assert.match((await page.innerText('.chest-effect')).trim(),told)
      await press('#chest-done')
      await press('#tab-2')
      assert.ok(!(await page.innerText(`[data-relic="${relic}"]`)).includes('最大'))
    }
    // One relic of every rank and more, down to the spring that calls a slime a second without a hand on the button.
    await seed(page,level(201,{rebirths:2,glow:0,relics:RELICS.map((r,i)=>relicFloor(i)>200 ? 0 : Math.min(i === DEEP.spring ? 60 : 3,r.cap || 3))}))
    await press('#tab-2')
    assert.match(await page.innerText(`[data-relic="${DEEP.spring}"]`),/スライム自動召喚 1秒に1体/)
    assert.deepEqual([...new Set((await ranks()).slice(1).map(([,label]) => label))],RANKS.map(r => r.name).reverse())
    await page.waitForFunction(() => Number(document.querySelector('#summoned').textContent) >= 2)
    assert.equal(await page.isVisible('#toast'),false,'they come without a word')
    await capture(page,name+'relics')
    await press('#tab-0')
    await press('.starter .face')
    assert.match(await page.innerText('#dialog-body'),/自動召喚\s+1秒に1体/)
    await press('#close')
    // With this luck the clock starts the rage all over the moment it wears off, two seconds from now.
    const raging = seed => level(351,{seed,rebirths:2,magic:[8,6,0,0,0,0,0,0,0,0],active:[2,0],cooldown:[250,0],
      relics:RELICS.map((_,i)=>i === DEEP.watch ? 10 : i === DEEP.lantern ? 20 : 0)})
    const returns = seed => {
      const game = new Game(raging(seed))
      let again = false
      game.emit = event => { if (event.type === 'spell') again = event.again }
      game.advance(2.2)
      return again
    }
    let luck = 1
    while (!returns(luck)) luck++
    await seed(page,raging(luck))
    await press('#tab-2')
    assert.match(await page.innerText(`[data-relic="${DEEP.watch}"]`),/魔法が再び発動する確率 \+60%/)
    assert.match(await page.innerText(`[data-relic="${DEEP.lantern}"]`),/魔法の効果 \+80%/)
    await page.waitForFunction(() => document.querySelector('#notice').textContent === '魔王の怒り　もう一度！')
    await capture(page,name+'again')
    assert.ok((await stored(page)).s.active[0] > 15,'for its whole time')
    const updated = {...caught,relics:caught.relics.map((n,i)=>i === DEEP.bank ? 1 : n)}
    await seed(page,updated)
    await press('#gold-info')
    assert.ok((await page.innerText('#dialog-body')).includes(fmt(offlineReward(updated,3600))+' G / 時間'))
    await capture(page,name+'income')
    await seed(page,updated,OFFLINE_CAP-60)
    assert.match(await rested(page,updated,OFFLINE_CAP-60),/放置時間\s+7時間59分\s/)
    await capture(page,name+'away')
    await press('#continue')
    // On a busy computer the bat may strike before the tap, which changes the luck of the slime. The same save then starts over.
    let told = ''
    for (let i=0; i<5 && !told; i++) {
      await seed(page,level(50,{seed:1967,summons:55}))
      await press('#summon')
      told = await page.innerText('#toast')
    }
    assert.match(told,/大物スライム/)
    await page.waitForTimeout(420)
    await capture(page,name+'giant')
    console.log('✓',name,'flying chest, glow, ranks, the spring, the clock, offline projection and giant')
  } finally { await page.close() }
}

async function celebrations(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  const common = RELICS.map((_,i)=>Number(i<DEEP.flag))
  const fixture = level(201,{gems:100,met:UNITS.map((_,i)=>Number(i<15)),relics:common})
  // First something new and rare, then a legend among the rest.
  const loot = lucky({chests:5,relics:common},([first,...rest]) => relicRank(first) === 1 && !rest.includes(first) &&
    [0,2,3].every(rank => rest.some(i => relicRank(i) === rank)))
  const opened = new Game(structuredClone(loot))
  const finds = opened.openAllChests().map(r => r.relic)
  // One sign per rank, with the small blue wings reserved for the first copy.
  const reveal = async (rank, first) => {
    const crest = page.locator('.relic-crest')
    assert.equal(await crest.count(),1,'one celebration, including in a batch')
    assert.equal(await page.getAttribute('.revealed, .chest-banner-burst','data-rank'),String(rank))
    assert.equal(await crest.locator('.glints').count(),Number(rank > 0))
    assert.equal(await crest.locator('.crest-wings').count(),rank === 3 ? 2 : Number(rank === 2 || (rank === 1 && first)))
    assert.equal(await crest.locator('.seal').count(),Number(rank >= 2))
    assert.equal(await crest.locator('.sunburst').count(),Number(rank === 3))
  }
  const rebirth = async () => {
    await press('#tab-3')
    await press('[data-reset]')
    await press('#accept')
    await page.locator('#rebirth-fx').waitFor({state:'visible'})
    const stage = await page.locator('#rebirth-fx').boundingBox()
    const vp = page.viewportSize()
    assert.ok(stage && Math.abs(stage.width - vp.width) <= 1 && Math.abs(stage.height - vp.height) <= 1,'rebirth celebration uses the full viewport')
    assert.match(await page.innerText('#rebirth-fx'),/転生成功/)
    assert.equal(await page.locator('.rebirth-emblem .portrait[data-unit="1"]').count(),1)
    assert.equal(await page.locator('.rebirth-emblem .crest-wings svg').count(),2)
    assert.deepEqual(await page.locator('#rebirth-fx .run-prizes b').allTextContents(),['+'+rebirthGems(fixture),'+1'])
    assert.equal(await page.locator('#sheet').isVisible(),false,'rebirth stays on the main screen without forcing evolution open')
    assert.equal(await page.getAttribute('#tab-0','aria-selected'),'true')
  }
  try {
    await patient(page)
    await seed(page,fixture)
    await rebirth()
    assert.equal(await page.locator('.rebirth-pillar').evaluate(pillar =>
      pillar.getAnimations()[0].effect.getTiming().delay),1150,'the flame gathers before the pillar appears')
    await page.waitForTimeout(1580)
    await capture(page,name+'run-loot')
    await press('#rebirth-fx')
    await page.locator('#rebirth-fx').waitFor({state:'hidden'})
    assert.equal(await page.locator('#rebirth-fx > *').count(),0,'skipping clears the entire celebration')
    await press('#tab-3')
    await press('#evolution')
    await page.evaluate(()=>Promise.all(document.querySelector('#sheet').getAnimations().map(a=>a.finished)))
    const position = await page.locator('#evolve').boundingBox()
    const taps = await page.locator('#evolve').evaluate(button => {
      button.click()
      const first = !!document.querySelector('.risen .stardust')
      button.click()
      return [first,!!document.querySelector('.quick-rise'),!!document.querySelector('.risen .stardust')]
    })
    assert.deepEqual(taps,[true,true,false],'fast repeats upgrade immediately without stacking bursts')
    assert.equal((await stored(page)).s.evolved[1],2)
    assert.deepEqual(await page.locator('#evolve').boundingBox(),position,'the next upgrade stays under the finger')
    await seed(page,loot)
    await press('#chest-fab')
    const skip = await page.locator('#chest-open').evaluate(box => {
      box.click()
      const glint = box.classList.contains('shaking') && box.style.getPropertyValue('--tint')
      box.click()
      return glint
    })
    assert.equal(skip,RANKS[1].color,'the lock shines in the colour of what is inside')
    assert.equal((await stored(page)).s.chests,4,'skipping the shake spends only one chest')
    assert.equal(await page.textContent('.discovery .chest-name'),RELICS[finds[0]].name)
    assert.equal(await page.textContent('.discovery .chest-tag'),'レアNEW!')
    await reveal(1,true)
    await capture(page,name+'rare')
    await press('#chest-open-all')
    await page.locator('.chest-loot-grid').waitFor()
    await capture(page,name+'discoveries')
    const legend = finds.find(i => relicRank(i) === 3), ranks = [...new Set(finds.slice(1).map(relicRank))].sort().reverse()
    await reveal(3,true)
    assert.equal(await page.textContent('.discovery .chest-name'),'レジェンド'+RELICS[legend].name)
    assert.deepEqual(await page.locator('.rank-head').allTextContents(),ranks.map(rank => RANKS[rank].name),'the rarest first')
    assert.equal(await page.locator('.chest-loot-item b').first().textContent(),RELICS[legend].name)
    assert.equal(await page.locator('.chest-loot-item').count(),new Set(finds.slice(1)).size)
    assert.equal((await stored(page)).s.chests,0)

    for (const relic of [0,DEEP.flag,DEEP.lantern,DEEP.hammer]) {
      await seed(page,lucky({chests:1,relics:RELICS.map(()=>1)},([i]) => i === relic))
      await press('#chest-fab')
      const rank = relicRank(relic)
      const charge = await page.locator('#chest-open-btn').evaluate(button => {
        button.click()
        const box = document.querySelector('#chest-open.shaking')
        return [
          box.style.getPropertyValue('--open'),
          Array.from(box.querySelectorAll('.charge-wave'), wave => wave.style.getPropertyValue('--beat')),
          button.textContent, !!document.querySelector('.chest-name'),
        ]
      })
      assert.deepEqual(charge,[
        ['420ms','850ms','1350ms','1900ms'][rank], ['320ms','750ms','1200ms'].slice(0,rank),
        'すぐに結果を見る',false,
      ],'better chests have extra pulses before the item appears')
      await page.waitForSelector('#chest-done')
      assert.equal(await page.textContent('.chest-name'),RELICS[relic].name)
      assert.equal(await page.textContent('.chest-tag'),RANKS[relicRank(relic)].name+'Lv.1 → Lv.2')
      await reveal(relicRank(relic),false)
    }
    await capture(page,name+'legend')
    await seed(page,loot)
    await press('#chest-fab')
    await press('#chest-open-all')
    await press('#close')
    await press('#gold-info')
    await page.waitForTimeout(2000)
    assert.equal(await page.locator('.chest-loot-grid').count(),0,'a late reveal must not replace another screen')
    assert.equal((await stored(page)).s.chests,0,'closing mid-charge keeps the awarded loot')
    assert.deepEqual((await stored(page)).s.relics,opened.s.relics)

    // Each relic for the next life says once more what it brought.
    const gifted = level(201,{gems:100,met:UNITS.map(() => 1),relics:RELICS.map((_,i)=>Number(i<DEEP.flag)+3*Number(i>=DEEP.purse))})
    await seed(page,gifted)
    await press('#tab-3')
    await press('[data-reset]')
    assert.match(await page.innerText('#dialog-body'),/1階から1億 G、仲間\+3体、スライムLv\.60で再出発/)
    await capture(page,name+'gifts-ahead')
    await press('#accept')
    assert.deepEqual(await page.locator('.run-gifts b').allTextContents(),['+1億 G','+3体','Lv.60'])
    await capture(page,name+'gifts')
    const born = (await stored(page)).s
    assert.deepEqual([born.levels[0],born.levels.filter(Boolean).length],[60,5])
    assert.ok(born.gold >= 1e8)

    await seed(page,fixture,-5,{...newOptions(),motion:false,sound:false})
    await rebirth()
    const stillFx = await page.locator('#rebirth-fx').evaluate(d => d.getAnimations({subtree:true}).length === 0)
    assert.ok(stillFx,'motion off keeps the full-screen banner still')
    await press('#rebirth-fx')
    await page.locator('#rebirth-fx').waitFor({state:'hidden'})
    await press('#tab-3')
    await press('#evolution')
    await press('#evolve')
    const still = () => page.locator('#sheet').evaluate(d => d.getAnimations({subtree:true}).length === 0)
    assert.ok(await still())
    await seed(page,loot,-5,{...newOptions(),motion:false,sound:false})
    await press('#chest-fab')
    await press('#chest-open-all')
    assert.equal(await page.locator('.discovery').count(),1,'results are immediate even with motion off')
    assert.ok(await still())
    await reveal(3,true)
    console.log('✓',name,'rebirth, quick evolution, discovery, skip, repeats, bulk and motion off')
  } finally { await page.close() }
}

// The army climbs while the game is on the screen, even behind a question, and never while it is out of sight.
async function absences(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  const played = async () => (await stored(page)).s.seconds
  try {
    await curtain(page)
    // The clock of the device is in the hands of the test as well.
    await page.addInitScript(() => {
      const clock = Date.now.bind(Date)
      window.skipped = 0
      Date.now = () => clock() + window.skipped*1000
    })
    const crew = UNITS.map((_,i)=>i<8 ? 30 : 0)
    const s = level(40,{rebirths:1,autoTrain:true,gold:5e4,levels:crew,met:crew.map(n=>Number(n>0))})
    await seed(page,s)
    await sleep(300)
    await page.evaluate(() => hide(true))
    const gone = await stored(page)
    await page.evaluate(() => { skipped += 300 })
    await sleep(1500)
    assert.deepEqual(await stored(page),gone,'out of sight nothing moves')
    // The save that is made in the very moment of coming back.
    const back = await page.evaluate(id => {
      hide(false)
      return JSON.parse(localStorage.getItem(id))
    },SAVE_ID)
    const paid = back.s.earned-gone.s.earned
    assert.deepEqual(back.s,{...gone.s,gold:gone.s.gold+paid,earned:gone.s.earned+paid},'the army stands where it was')
    assert.ok(Math.abs(paid/offlineReward(gone.s,(back.saved-gone.saved)/1000)-1) < .01)
    await page.waitForFunction(() => /^留守中　\+\S+ G$/.test(document.querySelector('#toast').textContent))
    assert.equal(await page.isVisible('#continue'),false,'a few minutes are told in passing')
    await capture(page,name+'back')
    await page.waitForFunction(([id,from]) => JSON.parse(localStorage.getItem(id)).s.seconds > from+3,[SAVE_ID,gone.s.seconds])

    // Another window has played on in the meantime. This one must not overwrite it, and goes on from there.
    await page.evaluate(() => hide(true))
    const mine = await stored(page)
    const theirs = {...mine,s:{...mine.s,gems:777},saved:mine.saved+70e3}
    await page.evaluate(([keys,raw]) => { for (const key of keys) localStorage.setItem(key,raw) },[[SAVE_ID,SAVE_COPY],JSON.stringify(theirs)])
    await page.evaluate(() => { skipped += 120 })
    await sleep(300)
    assert.deepEqual(await stored(page),theirs,'the progress of another window is safe')
    await page.evaluate(() => hide(false))
    await caughtUp(page)
    assert.equal(await page.textContent('#gems'),'777')
    assert.ok(await played() < theirs.s.seconds+4,'and nobody has fought since then')

    // The device sleeps for half an hour with the page in sight.
    const before = await stored(page)
    await page.evaluate(() => { skipped += 1800 })
    await page.locator('#away-report').waitFor()
    await caughtUp(page)
    assert.match(await page.innerText('#away-report'),/^放置時間\s+30分\d+秒\s+ゴールド獲得\s+＋\S+ G$/)
    assert.ok(await played() < before.s.seconds+8,'the army has slept as well')
    await capture(page,name+'asleep')
    const report = await page.innerText('#away-report'), seconds = await played()
    await sleep(5000)
    assert.ok(await played() > seconds+3,'the battle goes on behind the report')
    assert.equal(await page.innerText('#away-report'),report,'which stays as it is')
    await press('#continue')

    // Behind the question of a rebirth the battle goes on as well, and the text keeps up with it.
    const strong = UNITS.map(u=>u.hire < 1e12 ? 260 : 0)
    await seed(page,level(118,{levels:strong,met:strong.map(n=>Number(n>0)),gems:5}))
    await press('#tab-3')
    await press('[data-reset]')
    const heading = () => page.innerText('#rebirth-preview h3')
    const first = await heading()
    await page.waitForFunction(text => {
      const floors = text => Number(text.match(/(\d+)階/)[1])
      return floors(document.querySelector('#rebirth-preview h3').textContent) > floors(text)+3
    },first,{timeout:20000})
    await capture(page,name+'question')
    await press('#accept')
    const reborn = (await stored(page)).s
    assert.equal(reborn.gems,5+rebirthGems({...reborn,floor:reborn.best+1,reached:reborn.best+1})+Math.floor((reborn.best-110)/10)*2,'the reward is that of the last floor')
    console.log('✓',name,'out of sight, another window and a sleeping device: nobody climbs; behind a dialog the battle goes on')
  } finally { await page.close() }
}

// The same game in several windows, some of them with an earlier or a later version of it.
async function windows(browser,tag,touch) {
  // Somewhere it is always another day than in London.
  const timezoneId = new Date().getUTCHours() < 10 ? 'Pacific/Pago_Pago' : 'Pacific/Kiritimati'
  const context = await browser.newContext({...device(browser,touch ? 390 : 1440,touch ? 844 : 900,touch),timezoneId})
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = (page,sel) => touch ? page.tap(sel) : page.click(sel)
  const records = page => page.evaluate(() => ({...localStorage}))
  const put = (page,records) => page.evaluate(records => { for (const [key,raw] of Object.entries(records)) localStorage.setItem(key,raw) },records)
  const asked = page => page.waitForSelector('#sheet.asking')
  const title = page => page.textContent('#dialog-title')
  const [previous,kept] = [SAVE_ID+'.previous',SAVE_ID+'.kept']
  try {
    const page = await context.newPage()
    await curtain(page)
    await enter(page)
    const crew = UNITS.map((_,i)=>i<6 ? 30 : 0)
    await seed(page,level(40,{levels:crew,met:crew.map(n=>Number(n>0)),gold:5e7}))

    // Side by side, the window that was opened last plays on. The other one asks, and nothing but its button ends that.
    const beside = await enter(await context.newPage())
    await asked(page)
    assert.equal(await title(page),'別の画面で遊んでいます')
    await capture(page,name+'elsewhere')
    const gold = await page.textContent('#gold')
    if (!touch) {
      await page.keyboard.press('Escape')
      await page.mouse.click(8,8)
    }
    await sleep(1200)
    await asked(page)
    assert.equal(await page.textContent('#gold'),gold,'it rests')
    assert.equal(await page.isVisible('#close'),false)
    await press(beside,'[data-train="1"]')
    assert.equal((await stored(page)).s.levels[1],31,'the other one plays and saves')
    await press(page,'#ok')
    await asked(beside)
    assert.equal(await page.isVisible('#sheet'),false)
    assert.match(await page.textContent('[data-unit-index="1"]'),/Lv\.31/,'the game goes on from there')
    const {seconds} = (await stored(page)).s
    await page.waitForFunction(([id,from]) => JSON.parse(localStorage.getItem(id)).s.seconds > from,[SAVE_ID,seconds])
    // A file that is read here counts for both.
    await page.setInputFiles('#reader',{name:'save.json',mimeType:'application/json',buffer:Buffer.from(encode(level(12,{seconds:1,levels:crew,met:crew.map(n=>Number(n>0))}),newOptions()))})
    await press(page,'#accept')
    await press(beside,'#ok')
    await asked(page)
    assert.ok((await stored(beside)).s.reached < 40,'even with less time played')
    await beside.close()
    await press(page,'#ok')
    assert.equal(await page.isVisible('#sheet'),false)

    // Out of sight there is nothing to ask. An earlier version has played on in another tab. It writes no copy.
    const away = async changes => {
      await page.evaluate(() => hide(true))
      const mine = await stored(page)
      return JSON.stringify({...mine,s:{...mine.s,...changes(mine.s)}})
    }
    await put(page,{[SAVE_ID]:await away(s => ({gems:777,seconds:s.seconds+60}))})
    await page.evaluate(() => hide(false))
    assert.equal(await page.textContent('#gems'),'777')
    // One that could not read the record has put its own old one into the places that it knows.
    const old = await away(() => ({gems:3,seconds:5}))
    await put(page,{[SAVE_ID]:old,[previous]:old})
    await page.evaluate(() => hide(false))
    assert.equal(await page.textContent('#gems'),'777')
    assert.equal((await stored(page)).s.gems,777,'the record is whole again')

    // A later version has gone on with a record that cannot be read here. This page gets itself a new version, and asks if
    // there is none. The player looks away and back while it loads.
    const strange = await away(s => ({version:3,gems:999,seconds:s.seconds+900}))
    await put(page,{[SAVE_ID]:strange,[SAVE_COPY]:strange})
    const before = await records(page)
    assert.equal(JSON.parse(before[previous]).s.gems,777)
    await Promise.all([page.waitForEvent('load'),page.evaluate(() => { hide(false); hide(true); hide(false) }).catch(() => {})])
    await ready(page)
    // The second look has broken off the first attempt to load it.
    for (let i=errors.length; i--;) if (errors[i] === 'request failed '+entry.slice(0,120)) errors.splice(i,1)
    for (const press of [() => page.click('#reload'),null]) {
      await asked(page)
      assert.equal(await title(page),'記録を読めませんでした')
      await sleep(600)
      assert.deepEqual(await records(page),before,'nothing is written before the answer')
      if (press) await Promise.all([page.waitForEvent('load'),press()])
    }
    await ready(page)
    await capture(page,name+'unreadable')
    const [download] = await Promise.all([page.waitForEvent('download'),press(page,'#export')])
    assert.equal(await readFile(await download.path(),'utf8'),strange)
    const day = new Date().toLocaleDateString('sv-SE',{timeZone:timezoneId})
    assert.notEqual(day,new Date().toISOString().slice(0,10))
    assert.equal(download.suggestedFilename(),`maou-${day}.json`,'the day of the player')
    assert.equal(await page.textContent('#ok'),'前の記録で遊ぶ')
    await press(page,'#ok')
    await page.waitForFunction(id => localStorage.getItem(id),kept)
    assert.equal((await records(page))[kept],strange,'the record is not thrown away')
    assert.equal((await stored(page)).s.gems,777)
    await page.reload()
    await ready(page)
    assert.equal(await page.isVisible('#sheet'),false,'the question comes only once')
    // As soon as a version can read it, the game goes on from it.
    await plant(page,{...await records(page),[kept]:strange.replace('"version":3','"version":2')})
    await caughtUp(page)
    assert.equal(await page.textContent('#gems'),'999')
    assert.equal((await records(page))[kept],undefined)

    // Nothing can be read at all.
    await plant(page,{[SAVE_ID]:'{"s":'})
    await asked(page)
    assert.equal(await page.textContent('#ok'),'最初から遊ぶ')
    await press(page,'#ok')
    assert.equal(await page.textContent('#gold'),'80')
    await press(page,'#summon')
    assert.equal((await records(page))[kept],'{"s":')
    console.log('✓',name,'two windows, tabs with an earlier and a later version, records that cannot be read')
  } finally { await context.close() }
}

// The army goes on growing behind the page of an ally. What the page shows is what a press on its button does.
async function ally(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  const label = sel => page.textContent(sel)
  // What the page has to say about the bat in this state of the game.
  const offer = s => {
    const now = s.levels[1], jump = milestoneAt(now+1)
    return ['　Lv.'+now,`${jump ? `Lv.${now+1} 突破（×${jump.powerMult}倍）` : '1レベル強化'}　${fmt(unitCost(1,now,s))} G`]
  }
  const shown = async () => [await label('#unit-level'),await label('#single-buy')]
  // The purse to start with if the price is to be reached after six seconds of play, slow start of the page or not.
  const purse = (s,price) => {
    const trial = new Game(structuredClone({...s,gold:0}))
    trial.advance(6)
    return price-trial.s.gold
  }
  try {
    const crew = UNITS.map((_,i)=>i<4 ? 12 : 0), met = crew.map(n=>Number(n>0))
    await seed(page,level(21,{rebirths:1,autoTrain:true,gold:3e5,gems:4,levels:crew,met}))
    await press('[data-inspect="1"].detail')
    assert.equal((await shown())[0],'　Lv.12')
    await page.evaluate(() => { document.querySelector('#single-buy').dataset.same = 'yes' })
    // Ten seconds of play later the army has trained by itself.
    await page.waitForFunction(() => document.querySelector('#unit-level').textContent !== '　Lv.12',null,{timeout:15000})
    await page.waitForFunction(id => JSON.parse(localStorage.getItem(id)).s.levels[1] > 12,SAVE_ID)
    let {s} = await stored(page)
    assert.deepEqual(await shown(),offer(s))
    await capture(page,name+'ally')
    await press('#single-buy')
    const level1 = s.levels[1]+1
    ;({s} = await stored(page))
    assert.equal(s.levels[1],level1,'one press buys one level')
    assert.deepEqual(await shown(),offer(s))
    assert.equal(await page.locator('#single-buy[data-same]').count(),1,'the button under the finger stays')
    assert.equal(await label('#to-evolve'),'進化　4個')

    // Without the gold the button is grey, and it wakes up as soon as there is enough.
    const poor = level(21,{levels:crew,met})
    await seed(page,{...poor,gold:purse(poor,unitCost(3,12,poor))})
    const buy = page.locator('#single-buy')
    await page.evaluate(() => {
      document.querySelector('[data-inspect="3"].detail').click()
      const button = document.querySelector('#single-buy')
      window.grey = button.getAttribute('aria-disabled')
      button.click()
    })
    assert.equal(await page.evaluate(() => window.grey),'true')
    assert.equal((await stored(page)).s.levels[3],12)
    assert.equal(await page.locator('#to-evolve').isVisible(),false,'nothing to evolve with yet')
    await page.waitForSelector('#single-buy[aria-disabled=false]',{timeout:15000})
    await buy.evaluate(button => button.click())
    assert.equal((await stored(page)).s.levels[3],13)
    await press('#close')

    // A relic makes the next ally cheaper, and the mark on the tab comes with the price that counts.
    const troop = UNITS.map(u => Number(u.hire <= 5000))
    const thrifty = level(21,{levels:troop,met:troop,relics:RELICS.map((_,i) => i === 13 ? 40 : 0)})
    const next = nextHireable(thrifty), price = unitCost(next,0,thrifty)
    await seed(page,{...thrifty,gold:purse(thrifty,price)})
    await press('#tab-1')
    assert.equal(await page.isVisible('#tab-0 i'),false)
    await page.waitForSelector('#tab-0 i',{state:'visible',timeout:15000})
    const {gold} = (await stored(page)).s
    assert.ok(price < UNITS[next].hire*.61 && gold < UNITS[next].hire*.9,'long before the full price')
    console.log('✓',name,'the page of an ally keeps up with the army, and cheaper allies are marked')
  } finally { await page.close() }
}

// Pictures that fail, as after a mistake in the program, must not stop the game.
async function hiccup(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const played = async () => (await stored(page)).s.seconds
  try {
    const crew = UNITS.map((_,i) => Number(i<8))
    await seed(page,level(143,{levels:crew,met:crew,rebirths:1}))
    // Broken off in the middle of the tower: inside a clipped and shifted part, or while a text is being prepared.
    await page.evaluate(() => {
      const {fillText,drawImage} = CanvasRenderingContext2D.prototype
      Object.assign(window,{failing:'',failed:0})
      const fail = kind => {
        if (window.failing !== kind || ++window.failed % 7) return
        throw Error('bad picture')
      }
      CanvasRenderingContext2D.prototype.drawImage = function (...args) { fail('image'); return drawImage.apply(this,args) }
      CanvasRenderingContext2D.prototype.fillText = function (...args) { fail('text'); return fillText.apply(this,args) }
    })
    // Its colours on a small scale. Nobody climbs, so they hardly change.
    const look = () => page.evaluate(() => {
      const tower = document.querySelector('#tower'), small = document.createElement('canvas').getContext('2d')
      small.drawImage(tower,0,0,24,24)
      return [...small.getImageData(0,0,24,24).data]
    })
    const apart = (a,b) => a.reduce((sum,v,i) => sum+Math.abs(v-b[i]),0)/a.length
    await sleep(400)
    const before = await look()
    for (const kind of ['image','text']) {
      const from = await played()
      await page.evaluate(kind => { failing = kind },kind)
      await page.waitForFunction(([id,from]) => JSON.parse(localStorage.getItem(id)).s.seconds > from+3,[SAVE_ID,from],{timeout:12000})
      const failed = await page.evaluate(() => { failing = ''; return failed })
      assert.ok(failed > 20,'many pictures have failed: '+failed)
      await sleep(400)
      const change = apart(before,await look())
      assert.ok(change < 14,`the tower looks as before, ${change}`)
    }
    await sleep(100)
    for (let i=errors.length; i--;) if (errors[i].includes('bad picture')) errors.splice(i,1)
    console.log('✓',tag,touch ? 'touch' : 'mouse','failed pictures stop neither the game nor its saves')
  } finally { await page.close() }
}

// The music is part of the page like every effect. For a media element a phone shows a player among its notifications and
// silences the music of other apps.
async function music(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  try {
    if (!await page.evaluate(() => 'AudioContext' in window)) return console.log('–',tag,'no sound in this browser')
    await curtain(page)
    await page.addInitScript(() => {
      const heard = window.heard = {starts:[],playing:0,media:0}
      const {start,stop} = AudioBufferSourceNode.prototype, {connect} = AudioNode.prototype, {play} = HTMLMediaElement.prototype
      HTMLMediaElement.prototype.play = function () { heard.media++; return play.call(this) }
      AudioBufferSourceNode.prototype.start = function (...args) {
        heard.starts.push({loop:this.loop,length:this.buffer.duration,place:args[1]})
        heard.playing++
        return start.apply(this,args)
      }
      AudioBufferSourceNode.prototype.stop = function (...args) { heard.playing--; return stop.apply(this,args) }
      AudioNode.prototype.connect = function (to,...args) {
        if (to === this.context.destination) connect.call(this,heard.ear ??= this.context.createAnalyser())
        return connect.call(this,to,...args)
      }
      window.loud = () => {
        const wave = new Float32Array(heard.ear?.fftSize ?? 1)
        heard.ear?.getFloatTimeDomainData(wave)
        return heard.ear?.context.state === 'running' && wave.some(v => Math.abs(v) > .01)
      }
    })
    await seed(page,level(20),-5,{...newOptions(),sound:false,music:true})
    const state = () => page.evaluate(() => heard.ear?.context.state)
    assert.equal(await state(),undefined,'silence before the first touch')
    await press('#summon')
    await page.waitForFunction(() => loud())
    await page.evaluate(() => hide(true))
    await page.waitForFunction(() => heard.ear.context.state === 'suspended')
    await page.evaluate(() => hide(false))
    await page.waitForFunction(() => loud())
    await press('#sound')
    await page.waitForFunction(() => !heard.playing && heard.ear.context.state === 'suspended')
    await press('#sound')
    await page.waitForFunction(() => loud())
    const {starts,playing,media} = await page.evaluate(() => heard)
    assert.equal(playing,1)
    assert.equal(starts.length,2,'out of sight the music only rests')
    assert.ok(starts.every(s => s.loop && s.length > 63 && s.length < 65))
    assert.ok(starts[1].place > starts[0].place,'switched on again it goes on from its place')
    assert.equal(media,0,'no media player')
    console.log('✓',tag,touch ? 'touch' : 'mouse','music: after a touch, at rest out of sight, off and on again')
  } finally { await page.close() }
}

// While the game is out of sight, a phone may take back the memory of its graphics chip. Every canvas is empty afterwards.
async function blackout(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-') + 'blackout'
  try {
    await page.addInitScript(() => {
      const create = Document.prototype.createElement, kept = []
      Document.prototype.createElement = function (...args) {
        const node = create.apply(this,args)
        if (node instanceof HTMLCanvasElement) kept.push(node)
        return node
      }
      window.blackout = () => {
        const tower = document.querySelector('#tower')
        for (const canvas of [tower,...kept.splice(0)]) canvas.width = canvas.width
        tower.dispatchEvent(new Event('contextrestored'))
      }
    })
    // Too weak to climb, so that the camera keeps still.
    const crew = UNITS.map((_,i) => Number(i<8))
    await seed(page,level(143,{levels:crew,met:crew,evolved:crew.map(n => n*3),rebirths:1}))
    // How much of the tower is painted. The night sky behind it is not part of the canvas.
    const painted = () => page.evaluate(() => {
      const tower = document.querySelector('#tower'), look = document.createElement('canvas').getContext('2d')
      look.drawImage(tower,0,0,300,150)
      const {data} = look.getImageData(0,0,300,150)
      return data.filter((v,i) => i%4 === 3 && v > 250).length/(300*150)
    })
    await sleep(500)
    const before = await painted()
    await page.evaluate(() => blackout())
    await sleep(700)
    const after = await painted()
    await capture(page,name)
    assert.ok(before > .5 && Math.abs(after-before) < .02,`${after} of the tower instead of ${before}`)
    assert.equal(await page.evaluate(() => document.querySelector('#tower').getContext('2d').imageSmoothingEnabled),false,'the pixels stay sharp')
    console.log('✓',tag,touch ? 'touch' : 'mouse','the tower is painted anew when the graphics were lost')
  } finally { await page.close() }
}

async function skyRoute(browser,tag) {
  const page=await fresh(browser,320,568,true)
  try {
    const s=level(1753,{reached:1990,best:1989,chests:8,seconds:SKY_PERIOD+4})
    for (const [width,height] of [[320,568],[568,320],[375,667],[390,844],[844,390],[821,700],[1440,900]]) {
      await page.setViewportSize({width,height})
      await seed(page,s,-5,{...newOptions(),sound:false,motion:false})
      const label=tag+'route-'+width
      await capture(page,label)
      const obstruction = await page.evaluate(() => {
        const chest=document.querySelector('#sky-chest')
        const rect=chest.getBoundingClientRect()
        const path=chest.parentElement.getBoundingClientRect()
        const vertical=path.height>path.width
        const start=vertical ? path.top : path.left
        const end=vertical ? path.bottom : path.right
        const controls=['#floor-front','#floor-up','#floor-down','#chest-fab','#quest','.actions','.menu']
        const center=document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)
        if(!chest.contains(center)) return 'center blocked'
        for (const selector of controls) {
          const box=document.querySelector(selector).getBoundingClientRect()
          const cross=vertical ? box.right>rect.left && box.left<rect.right : box.bottom>rect.top && box.top<rect.bottom
          const along=vertical ? box.bottom>start && box.top<end : box.right>start && box.left<end
          if (cross && along && box.width) return selector
        }
        return ''
      })
      if(obstruction) errors.push(label+' flying chest overlaps '+obstruction)
    }
  } finally { await page.close() }
}

const SCREENS = [[1920,1080],[1536,864],[1440,900],[1366,768],[1280,720],[1200,800],[1080,720],[1024,768],[821,700],
  [915,412],[844,390],[820,1180],[768,1024],[667,375],[568,320],[430,932],[390,844],[375,667],[360,740],[320,568]]
// A late save with long numbers everywhere. None of its quests is met while the sizes are checked, and both spells rest.
const high = level(1459,{pals:[1,1,0,1,1,0,1,1], hp:enemyLife(1459)/3, summons:9e5, magic:MAGIC.map(m=>m.cap), reached:1999, best:1998, gold:2.18e122, gems:14896, rebirths:14, familiar:7, chests:3, levels:UNITS.map(()=>1450),relics:RELICS.map(r=>r.cap ? Math.min(r.cap,18) : 18),autoTrain:false, cooldown:[599,1199],
  ...daily([1,200,145],[4,5,0],[8,3,1]), evolved:UNITS.map(u=>u.name.length > 5 ? 1280 : 128), met:UNITS.map(()=>1),
  kills:87654, raids:1999, gilded:1999, skies:999, earned:9.87e229, called:[0,9999,9999,9999,9999,9999], slain:Array(24).fill(123456),
  sent:UNITS.map(()=>123456), news:['ally2','foe7','relic3']})

// Two pages share the work.
async function sizes(browser,tag) {
  await Promise.all([0,1].map(part => fits(browser,tag,SCREENS.filter((_,i) => i%2 === part))))
  console.log('✓',tag,'all 5 tabs, the evolution and the companions across',SCREENS.length,'viewport sizes')
}

async function fits(browser,tag,screens) {
  const page = await fresh(browser,1280,720)
  try {
    await seed(page,high)
    for (const [width,height] of screens) {
      await page.setViewportSize({width,height})
      await page.waitForTimeout(60)
      for (const tab of [1,2,3,4,0]) {
        await page.locator('#tab-'+tab).evaluate(b=>b.click())
        for (const list of tab === 4 ? ['trophies','quests'] : ['']) {
          if (list) await page.locator(`[data-list=${list}]`).evaluate(b=>b.click())
          await page.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())))
          await settled(page)
          await layout(page,tag+'menu-'+tab+list)
        }
      }
      await page.locator('#tab-0').evaluate(b=>b.click())
      await settled(page)
      await layout(page,tag+'folded')
      for (const i of [0,1]) await spellCard(page,i,tag+'card')
      await page.locator('#tab-3').evaluate(b=>b.click())
      await settled(page)
      await bargain(page,tag+'evolution','#evolution','#evolve-stage','#evolve')
      await bargain(page,tag+'companions','#companions','#familiar-card','#take')
      if ([320,390,844,1440].includes(width)) {
        await page.click('#tab-0')
        await page.evaluate(()=>document.querySelector('#rows').scrollTo({top:1e5,behavior:'instant'}))
        await capture(page,tag+'advanced-'+width)
      }
    }
  } finally { await page.close() }
}

for (const engine of engines) {
  const label = engine.name()==='chromium' ? '' : engine.name()+'-'
  const browser = await engine.launch()
  try {
    for (const flow of [exercise,companions,growth,records,floors,melee,hints,treasures,celebrations,absences,windows,ally,hiccup,music,blackout,calm].filter(wanted)) {
      await Promise.all([flow(browser,label,false),flow(browser,label,true)])
    }
    if (engine===chromium) await Promise.all([holds,progression,sizes,library,skyRoute].filter(wanted).map(flow => flow(browser,label)))
  } finally { await browser.close() }
}
console.log('Layouts checked:',audit.length)
if (errors.length) console.error(errors.slice(0,40).join('\n'))
assert.equal(errors.length,0, 'No runtime, resource or layout errors expected')
console.log('0 console errors, 0 failed resources, 0 horizontal overflows')
