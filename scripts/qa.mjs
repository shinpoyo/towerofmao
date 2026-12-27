import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright'
import { resolve } from 'node:path'
import { readFile, mkdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { freshGame, enemyLife, formation, OFFLINE_CAP, SUMMIT, UNITS, garrisonRate } from '../src/rules.ts'
import { SAVE_ID, encode, decode, newOptions } from '../src/save.ts'
import { play } from './balance.mjs'

const entry = process.env.QA_URL || pathToFileURL(resolve('index.html')).href
const destination = resolve('output/qa')
await mkdir(destination, { recursive: true })
const all = process.argv.includes('--all')
const engines = process.argv.includes('--webkit') ? [webkit] : process.argv.includes('--firefox') ? [firefox] :
  all ? [chromium, webkit, firefox] : [chromium]
const errors = []
const audit = []
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms))

async function layout(page, label) {
  const metrics = await page.evaluate(() => {
    const q = sel => document.querySelector(sel)
    const rect = sel => q(sel).getBoundingClientRect()
    const viewport = window.innerWidth
    const results = {
      width: viewport, height: window.innerHeight, scrollWidth: document.documentElement.scrollWidth,
      errors: [], visibleRows: Math.round(rect('#rows').height / rect('.row').height * 100) / 100,
    }
    if (results.scrollWidth > viewport) results.errors.push('horizontal overflow')
    for (const selector of ['.topbar h1','.wallet','.utilities','#summon','#spell-0','#spell-1','.menu','#tools','.tabs','#rows']) {
      const box = rect(selector)
      if (box.width < 1 || box.height < 1 || box.right > viewport + 1 || box.left < -1 || box.bottom > innerHeight + 1) {
        results.errors.push(selector + ' off screen')
      }
    }
    const intersect = (a,b) => Math.min(a.right,b.right) > Math.max(a.left,b.left)+1 &&
      Math.min(a.bottom,b.bottom) > Math.max(a.top,b.top)+1
    for (const [a,b] of [['h1','.wallet'],['.wallet','.utilities'],['#summon','.menu'],['.actions','.menu']]) {
      if (intersect(rect(a),rect(b))) results.errors.push(a + ' overlaps ' + b)
    }
    for (const node of document.querySelectorAll('button,.title,.summary,.row,.batches,.command,.limit,.price')) {
      if (node.getBoundingClientRect().width === 0) continue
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

async function ready(page) {
  await page.waitForSelector('[data-train="0"]')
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
    ...freshGame(531), started:true, floor:n, hp:enemyLife(n), best:n-1,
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
    assert.equal(await page.locator('[data-train]').count(), UNITS.length)
    const box = await page.locator('#tower').boundingBox()
    const p = [box.x + box.width/2, box.y + box.height*0.75]
    if (touch) await page.touchscreen.tap(...p)
    else await page.mouse.click(...p)
    assert.equal(await text('#summoned'), '1','one click/tap summons exactly once')
    await hit('#summon')
    assert.equal(await text('#summoned'), '2')
    await hit('[data-train="2"]')
    assert.equal((await stored(page)).s.levels[2], 1)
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
    assert.equal(await text('#summoned'), '5', 'locked tap cannot exceed cap')
    assert.ok((await text('#notice')).includes('召喚レベルがたりません'), 'shows cap warning on locked press')
    await capture(page, name + '-locked')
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
    assert.equal(await page.locator('[data-learn]').count(),4)
    await capture(page,name+'-magic')
    await hit('#tab-2')
    assert.equal(await page.locator('[data-relic]').count(),8)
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
    await hit('#more')
    await page.waitForFunction(()=>document.querySelector('#rows').scrollTop > 1)
    console.log('✓',name, 'tap/hold, recruitment, spells, tabs, audio, options, reload')
  } catch (err) {
    await page.screenshot({path:resolve(destination,name+'-error.png')})
    throw err
  } finally { await page.close() }
}

async function progression(browser,tag) {
  const page = await fresh(browser,390,844,true)
  try {
    const data = play({mode:'auto',goal:30,seconds:720,interval:15}).game.s
    assert.equal(data.floor,31)
    data.gems=10
    data.gold=50000
    await seed(page,data)
    await page.tap('#tab-2')
    await capture(page,tag+'treasure')
    await page.tap('#tab-3')
    await page.tap('[data-bless="0"]')
    assert.equal((await stored(page)).s.blessings[0], 1)
    await page.tap('[data-reset]')
    await capture(page,tag+'prestige')
    await page.tap('#cancel')
    assert.equal((await stored(page)).s.rebirths,0)
    await page.tap('[data-reset]')
    await page.tap('#accept')
    const returned = await stored(page)
    assert.equal(returned.s.floor,1)
    assert.equal(returned.s.rebirths,1)
    assert.equal(returned.s.gems,17)
    assert.equal(returned.s.best,30)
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
    assert.equal((await stored(page)).s.gold,away.gold + Math.floor(garrisonRate(away)*OFFLINE_CAP))
    await capture(page,tag+'offline')
    await page.tap('#continue')
    await page.reload()
    await ready(page)
    assert.equal(await page.isVisible('#continue'),false,'offline award cannot be claimed again')
    await seed(page,level(10,{hp:1,target:formation(10).length-1}))
    await page.tap('#tower')
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).s.floor===11,SAVE_ID)
    assert.equal((await stored(page)).s.gems,2)
    await seed(page,level(SUMMIT,{hp:1}))
    await page.tap('#tower')
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).s.summit,SAVE_ID)
    await capture(page,tag+'summit')
    assert.equal(await page.textContent('#summon strong'),'転生する')
    await page.tap('#summon')
    await page.tap('#accept')
    assert.equal((await stored(page)).s.floor,1)
    assert.equal((await stored(page)).s.best,SUMMIT)
    console.log('✓',tag,'relics, contract, cancel, rebirth, automation, export/import, offline, boss, summit')
  } catch (err) {
    await page.screenshot({path:resolve(destination,tag+'progress-error.png')})
    throw err
  } finally { await page.close() }
}

async function sizes(browser,tag) {
  const page = await fresh(browser,1280,720)
  try {
    const high = level(1459,{gold:2.18e122, gems:14896, rebirths:3, levels:UNITS.map(()=>1450),relics:Array(8).fill(18),autoTrain:false})
    await seed(page,high)
    const dimensions = [[1920,1080],[1536,864],[1440,900],[1366,768],[1280,720],[1200,800],[1080,720],[1024,768],
      [915,412],[844,390],[820,1180],[768,1024],[667,375],[568,320],[430,932],[390,844],[375,667],[360,740],[320,568]]
    for (const [width,height] of dimensions) {
      await page.setViewportSize({width,height})
      await page.waitForTimeout(60)
      for (const tab of [0,1,2,3]) {
        await page.locator('#tab-'+tab).evaluate(b=>b.click())
        await page.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())))
        await layout(page,tag+'menu-'+tab)
      }
      if ([320,390,844,1440].includes(width)) {
        await page.click('#tab-0')
        await page.evaluate(()=>document.querySelector('#rows').scrollTo({top:1e5,behavior:'instant'}))
        await capture(page,tag+'advanced-'+width)
      }
    }
    console.log('✓',tag,'all 4 tabs across',dimensions.length,'viewport sizes')
  } finally { await page.close() }
}

for (const engine of engines) {
  const label = engine.name()==='chromium' ? '' : engine.name()+'-'
  const browser = await engine.launch()
  try {
    await exercise(browser,label,false)
    await exercise(browser,label,true)
    if (engine===chromium) {
      await progression(browser,label)
      await sizes(browser,label)
    }
  } finally { await browser.close() }
}
console.log('Layouts checked:',audit.length)
if (errors.length) console.error(errors.slice(0,40).join('\n'))
assert.equal(errors.length,0, 'No runtime, resource or layout errors expected')
console.log('0 console errors, 0 failed resources, 0 horizontal overflows')
