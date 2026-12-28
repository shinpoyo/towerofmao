import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright'
import { resolve } from 'node:path'
import { readFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import {
  FAMILIARS, MAGIC, MORALE_PCT, OFFLINE_CAP, RAID_LAPS, RELICS, SUMMIT, UNITS, canHire, enemyLife, formation, freshGame,
  offlineReward, rebirthGems, rebirthStones,
} from '../src/rules.ts'
import { SAVE_ID, encode, decode, newOptions } from '../src/save.ts'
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
    const results = {
      arrangement, folded,
      width: viewport, height: window.innerHeight, scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      errors: [], visibleRows: Math.round(rect('#rows').height / rect('.row').height * 100) / 100,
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
        if (!shown(node) || q('#sheet').open) continue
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

async function fresh(browser, width, height, touch = false) {
  const isMobile = touch && browser.browserType().name() !== 'firefox'
  const page = await browser.newPage({
    viewport: {width, height}, isMobile, hasTouch: touch, locale:'ja-JP', deviceScaleFactor:1,
    acceptDownloads:true,
  })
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

async function seed(page,s,age=0,options = {...newOptions(),sound:false}) {
  // Apply the fixture once, after the outgoing document saves its own state.
  await page.evaluate(raw => sessionStorage.setItem('qa-next', raw), encode(s, options, Date.now()-age*1000))
  await page.addInitScript(key => {
    const raw = sessionStorage.getItem('qa-next')
    if (raw) localStorage.setItem(key, raw)
    sessionStorage.removeItem('qa-next')
  },SAVE_ID)
  await page.reload()
  await ready(page)
}
const stored = page => page.evaluate(id=>JSON.parse(localStorage.getItem(id)),SAVE_ID)

function level(n, changes={}) {
  return {
    ...freshGame(531), started:true, floor:n, reached:n, hp:enemyLife(n), best:n-1,
    ...changes,
  }
}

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
    assert.equal(await page.locator('[data-unit-index="16"]').getAttribute('data-known'), '0', 'allies past the next one stay hidden silhouettes')
    assert.equal(await text('[data-unit-index="16"] .title'), '？？？')
    await hit('[data-train="2"]')
    assert.equal((await stored(page)).s.levels[2], 1)
    assert.equal(await page.locator('[data-unit-index="16"]').getAttribute('data-known'), '1', 'hiring reveals the next ally immediately')
    assert.ok((await text('[data-unit-index="16"] .title')).includes('マタンゴ'))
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
    // On a busy machine a slime may retire right before the press, which then fills its place.
    for (let n = 0; n < 4 && !(await text('#notice')).includes('召喚レベルがたりません'); n++) {
      if (touch) await page.touchscreen.tap(...center)
      else await page.mouse.click(...center)
    }
    assert.ok(Number(await text('#summoned')) <= 5, 'locked tap cannot exceed cap')
    assert.ok((await text('#notice')).includes('召喚レベルがたりません'), 'shows cap warning on locked press')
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
    assert.equal(await page.locator('.row:nth-child(4) .next').textContent(),'+2%')
    await capture(page,name+'-magic')
    await hit('#tab-2')
    assert.equal(await page.locator('[data-relic]').count(), RELICS.length)
    await hit('#tab-3')
    assert.equal(await page.locator('[data-reset]').getAttribute('aria-disabled'),'true')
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
    assert.ok(await page.locator('#more').isVisible(), 'the list shows that it goes on')
    await page.evaluate(()=>document.querySelector('#rows').scrollTo({top:300,behavior:'instant'}))
    await hit('#tab-1')
    await hit('#tab-0')
    assert.equal(await page.evaluate(()=>document.querySelector('#rows').scrollTop),300,'a tab remembers where it was')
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
  await page.tap('#fold')
  await settled(page)
  await page.tap('#tab-0')
  await settled(page)
  assert.equal(await page.evaluate(()=>document.querySelector('#rows').scrollTop),140,'the list opens where it was left')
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
    await seed(page,{...freshGame(5),started:true,gold:10,levels:UNITS.map((_,i)=>i===0?9:i===1?1:0)})
    assert.ok((await page.textContent('[data-train="0"] .verb')).includes('突破'),'shows breakthrough button before round milestone')
    await capture(page,tag+'breakthrough')
    await press('[data-train="0"]',700)
    assert.equal(await level(0),9)
    assert.ok((await page.textContent('#toast')).includes('ゴールド必要です'),'a hold says what is missing')
    await page.evaluate(() => {
      window.locks = []
      new MutationObserver(() => {
        const locked = document.querySelector('#summon').classList.contains('locked')
        if (locked !== window.locks.at(-1)) window.locks.push(locked)
      }).observe(document.querySelector('#summon'),{attributes:true,attributeFilter:['class']})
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
    const data = play({mode:'auto',goal:100,seconds:10800,interval:15}).game.s
    assert.equal(data.floor,101)
    data.gems=10
    // Enough for every spell, so that no victory during the check brings another one within reach.
    data.gold=1e15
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
    await page.tap('#cancel')
    assert.equal((await stored(page)).s.rebirths,0)
    await page.tap('[data-reset]')
    await page.tap('#accept')
    assert.equal((await stored(page)).s.stones,rebirthStones(data))
    await capture(page,tag+'evolve')
    await page.tap('#evolve')
    assert.equal((await stored(page)).s.evolved[1],1,'a rebirth offers its stones to the bat')
    await capture(page,tag+'evolved')
    await page.tap('[data-evolve="0"]')
    await page.tap('#evolve')
    assert.deepEqual((await stored(page)).s.evolved.slice(0,3),[1,1,0],'the slime costs twice as much')
    assert.equal((await stored(page)).s.stones,rebirthStones(data)-3)
    assert.equal(await page.getAttribute('#evolve','aria-disabled'),'true')
    assert.ok((await page.textContent('#evolve')).includes('あと3個'))
    await page.tap('#evolve',{force:true})
    assert.equal((await stored(page)).s.evolved[0],1,'nothing evolves without enough stones')
    await page.tap('#close')
    assert.equal(await page.textContent('[data-unit-index="1"] .stage'),'+1')
    const returned = await stored(page)
    assert.equal(returned.s.floor,1)
    assert.equal(returned.s.rebirths,1)
    assert.equal(returned.s.gems, 8 + rebirthGems(data))
    assert.equal(returned.s.stars,20)
    assert.equal(returned.s.familiar,0)
    assert.equal(returned.s.best,100)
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
    assert.ok(await page.isVisible('#continue'))
    assert.equal((await stored(page)).s.gold,away.gold + offlineReward(away,OFFLINE_CAP))
    await capture(page,tag+'offline')
    await page.tap('#continue')
    await page.reload()
    await ready(page)
    assert.equal(await page.isVisible('#continue'),false,'offline award cannot be claimed again')
    await seed(page,level(5,{hp:1,target:formation(5).length-1}))
    await page.tap('#tower')
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).s.floor===6,SAVE_ID)
    assert.equal((await stored(page)).s.chests,1,'clearing a 5th floor stores a chest without auto-opening')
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
    await seed(page,level(10,{hp:1,target:formation(10).length-1}))
    await page.tap('#tower')
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).s.floor===11,SAVE_ID)
    assert.equal((await stored(page)).s.gems,2)
    assert.equal((await stored(page)).s.chests,1)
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
    assert.equal((await stored(page)).s.stars,400)
    console.log('✓',tag,'relics, contract, cancel, rebirth, automation, export/import, offline, boss, summit')
  } catch (err) {
    await page.screenshot({path:resolve(destination,tag+'progress-error.png')})
    throw err
  } finally { await page.close() }
}

async function companions(browser,tag,touch) {
  const page = await fresh(browser,touch ? 390 : 1440,touch ? 844 : 900,touch)
  const name = tag + (touch ? 'phone-' : 'pc-')
  const press = sel => touch ? page.tap(sel) : page.click(sel)
  const label = sel => page.locator(sel).textContent()
  try {
    await press('#tab-3')
    await capture(page,name+'before-rebirth')
    await press('[data-road]')
    assert.ok((await label('#familiar-card')).includes('角ウサギ'))
    assert.equal(await page.locator('[data-pick]').count(),FAMILIARS.length)
    await press('[data-pick="7"]')
    assert.equal(await page.locator('#take').isDisabled(),true)
    assert.ok((await label('#take')).includes('4,800'))
    assert.ok((await label('#familiar-card')).includes('太陽獅子'))
    await press('#close')
    const s=level(320,{tower:2,best:2319,rebirths:10,hp:enemyLife(320,0,2),stars:1740,
      familiar:3, gold:1.25e10,gems:110})
    s.levels=UNITS.map((u,i)=>canHire(s,i) ? 3 : 0)
    await seed(page,s)
    assert.ok((await page.getAttribute('#tower','aria-label')).includes('第2塔'))
    assert.equal(await page.locator('.sealed').count(),2)
    assert.ok(await page.isVisible('#expedition'))
    await capture(page,name+'companion-battle')
    await press('#expedition')
    await press('[data-pick="2"]')
    assert.ok((await label('#familiar-card')).includes('ボスへのダメージ +35%'))
    await capture(page,name+'companions')
    await press('#take')
    assert.equal((await stored(page)).s.familiar,2)
    await page.reload()
    await ready(page)
    assert.equal((await stored(page)).s.familiar,2)
    assert.equal(await page.getAttribute('#expedition img','data-unit'),'50')
    await press('[data-inspect="30"].detail')
    assert.ok((await label('#toast')).includes('460'))
    await press('#tab-3')
    await capture(page,name+'rebirth')
    assert.equal(await label('#star-gain'),'+126')
    await press('[data-road]')
    assert.ok((await label('#dialog-title')).includes('相棒図鑑'))
    await capture(page,name+'unlock-list')
    await press('#close')
    await press('#companions')
    assert.ok((await label('#familiar-card')).includes('不死鳥'))
    await press('#close')
    await press('[data-contract="3"]')
    assert.equal(await label('[data-bless="0"] .verb'),'契約 +10')
    await press('[data-bless="0"]')
    assert.equal((await stored(page)).s.blessings[0],10)
    assert.equal((await stored(page)).s.gems,0)
    await press('[data-reset]')
    await press('#accept')
    await page.locator('#evolve').waitFor()
    await press('#close')
    const after=(await stored(page)).s
    assert.equal(after.stars,1866)
    assert.equal(after.familiar,2)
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
    console.log('✓', name, 'unlock conditions, companion selection and save, MAX contracts, higher tower')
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
    await seed(page,level(51,{goal:11}))
    await press('#quest')
    assert.ok((await label('#toast')).includes(RAID_LAPS + 'つ突破'),'an unfinished goal says where to go')
    assert.equal(await label('#floor-down-label'),'49F','the way down passes the floor of a beaten boss')
    await press('#floor-down')
    await press('#quest')
    assert.ok((await label('#toast')).includes(`強敵まで あと${RAID_LAPS}階`))
    await capture(page,name+'lamps')
    await seed(page,level(49,{reached:50,laps:RAID_LAPS,best:49,hp:1,goal:11}))
    await press('#summon')
    await ready()
    assert.ok((await label('#toast')).includes(`+${MORALE_PCT}%`),'a strong enemy strengthens the attack on the next boss')
    await press('#quest')
    let s = (await stored(page)).s
    assert.deepEqual([s.raids,s.morale,s.goal,s.gems],[1,1,12,1])
    assert.equal(s.floor,50,'the army is back at the boss, with its bonus')
    await capture(page,name+'morale')

    await seed(page,level(30,{goal:10,stones:1}))
    await press('#quest')
    await press('#evolve')
    await capture(page,name+'evolution')
    await press('#close')
    await ready()
    await press('#quest')
    s = (await stored(page)).s
    assert.deepEqual([s.evolved[1],s.stones,s.chests,s.goal],[1,0,1,11])
    await page.locator('#chest-fab').waitFor()
    await press('#tab-3')
    await press('#evolution')
    assert.ok((await label('#evolve')).includes('あと2個'))
    await press('#close')
    await press('#tab-0')
    await press('[data-inspect="1"].detail')
    assert.ok((await label('#dialog-title')).includes('コウモリ+1'))
    await press('#to-evolve')
    assert.equal(await page.getAttribute('[data-evolve="1"]','aria-pressed'),'true')
    await press('#close')

    const purse = level(33,{golden:0,hp:1,best:140,rebirths:1,stars:28,familiar:0,gold:0})
    await seed(page,purse)
    await press('#summon')
    await page.waitForFunction(()=>document.querySelector('#gold').textContent !== '0')
    await capture(page,name+'golden')
    const places = [[2,'#tab-0[aria-selected=true]'],[7,'#tab-1[aria-selected=true]'],[8,'#tab-3[aria-selected=true]'],[4,'#chest-open']]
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

// The evolution dialog with every ally: its button is in sight, and nothing is cut off or covered.
async function evolution(page,label) {
  await page.locator('#evolution').evaluate(b=>b.click())
  await page.evaluate(()=>Promise.all(document.querySelector('#sheet').getAnimations().map(a=>a.finished)))
  const found = await page.evaluate(()=>{
    const rect = node => node.getBoundingClientRect()
    const [body,list,chosen,change,button] = ['#dialog-body','.evolvers','[data-evolve][aria-pressed=true]','#evolve-stage','#evolve']
      .map(selector => rect(document.querySelector(selector)))
    const outside = (a,b) => a.left < b.left - 1 || a.right > b.right + 1
    const found = []
    if (button.bottom > body.bottom + 1) found.push('the evolve button is out of sight')
    if (button.top < change.bottom) found.push('the evolve button covers the change')
    if (chosen.top < list.top - 1 || chosen.bottom > list.bottom + 1) found.push('the chosen ally is out of sight')
    if ([...document.querySelectorAll('#evolve-stage *')].some(node => outside(rect(node),change))) found.push('the change is cut off')
    if ([list,change,button].some(box => outside(box,body))) found.push('the dialog is too wide')
    if ([...document.querySelectorAll('[data-evolve]')].some(node => Math.min(node.offsetWidth,node.offsetHeight) < 44)) found.push('allies are hard to tap')
    return found
  })
  const {width,height} = page.viewportSize()
  if (found.length) errors.push(`${label} ${width}x${height}: ${found.join(' | ')}`)
  if ([320,390,844].includes(width)) await page.screenshot({path:resolve(destination,`${label}-${width}.png`)})
  await page.locator('#close').evaluate(b=>b.click())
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
    await seed(page,level(60,{gold:5.3e6,goal:12,tally:30,chests:1,rebirths:1,stars:48,familiar:0,levels:UNITS.map((_,i)=>i<8?8:0),met:UNITS.map((_,i)=>Number(i<8))}))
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

async function sizes(browser,tag) {
  const page = await fresh(browser,1280,720)
  try {
    const high = level(1459,{reached:1999, best:1998, gold:2.18e122, gems:14896, rebirths:14, stars:5400, familiar:7, chests:3, levels:UNITS.map(()=>1450),relics:Array(8).fill(18),autoTrain:false,
      goal:22, tally:1, stones:48210, evolved:UNITS.map(u=>u.name.length > 5 ? 1280 : 128), met:UNITS.map(()=>1)})
    await seed(page,high)
    const dimensions = [[1920,1080],[1536,864],[1440,900],[1366,768],[1280,720],[1200,800],[1080,720],[1024,768],
      [915,412],[844,390],[820,1180],[768,1024],[667,375],[568,320],[430,932],[390,844],[375,667],[360,740],[320,568]]
    for (const [width,height] of dimensions) {
      await page.setViewportSize({width,height})
      await page.waitForTimeout(60)
      for (const tab of [1,2,3,0]) {
        await page.locator('#tab-'+tab).evaluate(b=>b.click())
        await page.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())))
        await settled(page)
        await layout(page,tag+'menu-'+tab)
      }
      await page.locator('#tab-0').evaluate(b=>b.click())
      await settled(page)
      await layout(page,tag+'folded')
      await page.locator('#tab-3').evaluate(b=>b.click())
      await settled(page)
      await evolution(page,tag+'evolution')
      if ([320,390,844,1440].includes(width)) {
        await page.click('#tab-0')
        await page.evaluate(()=>document.querySelector('#rows').scrollTo({top:1e5,behavior:'instant'}))
        await capture(page,tag+'advanced-'+width)
      }
    }
    console.log('✓',tag,'all 4 tabs and the evolution dialog across',dimensions.length,'viewport sizes')
  } finally { await page.close() }
}

for (const engine of engines) {
  const label = engine.name()==='chromium' ? '' : engine.name()+'-'
  const browser = await engine.launch()
  try {
    for (const flow of [exercise,companions,growth,floors,calm].filter(wanted)) {
      await Promise.all([flow(browser,label,false),flow(browser,label,true)])
    }
    if (engine===chromium) await Promise.all([holds,progression,sizes].filter(wanted).map(flow => flow(browser,label)))
  } finally { await browser.close() }
}
console.log('Layouts checked:',audit.length)
if (errors.length) console.error(errors.slice(0,40).join('\n'))
assert.equal(errors.length,0, 'No runtime, resource or layout errors expected')
console.log('0 console errors, 0 failed resources, 0 horizontal overflows')
