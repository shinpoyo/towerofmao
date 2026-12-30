import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { FAMILIARS, freshGame, enemyLife, levelCap, world, UNITS } from '../src/rules.ts'
import { encode, newOptions, SAVE_ID } from '../src/save.ts'
import { play } from './balance.mjs'
const browser = await chromium.launch()
const folder = 'output/qa'
await mkdir(folder,{recursive:true})
const errors = []
try {
  // One after another, so that no page slows down the frames of the next. The last phone shows nothing but tower.
  for (const [width,height,floor,deviceScaleFactor=1,panel=true] of
    [[1440,900,41],[1440,900,81],[390,844,81,3],[1440,900,1851],[390,844,1851,3,false]]) {
    const phone = width < 820
    const page = await browser.newPage({viewport:{width,height}, deviceScaleFactor, hasTouch:phone, isMobile:phone})
    page.on('pageerror',e => errors.push(e.message))
    page.on('console',m=> { if (m.type()==='error') errors.push(m.text().slice(0,200)) })
    const state = floor < 100 ? play({mode:'auto',goal:floor-1,seconds:3600,interval:15}).game.s :
      {...freshGame(81),started:true,floor,reached:floor,hp:enemyLife(floor),best:floor-1,levels:UNITS.map((_,i)=>Math.min(levelCap(i),2250-i*10)),
      met:UNITS.map(()=>1),evolved:UNITS.map((_,i)=>1+i%7),
      gold:1e154,gems:142,rebirths:16,pals:FAMILIARS.map(()=>1),familiar:7,magic:[20,20,10,12,10,10],blessings:[12,10,10],relics:[66,67,66,65,25,65,66,67]}
    const seed = {key:SAVE_ID,raw:encode(state,{...newOptions(),panel})}
    await page.addInitScript(({key,raw})=>{
      localStorage.setItem(key,raw)
      const NativeAudio=window.Audio
      window.Audio = class extends NativeAudio {
        constructor(...args) { super(...args);window.trackForCheck=this }
      }
    },seed)
    await page.goto(pathToFileURL(resolve('index.html')).href)
    await page.waitForSelector('.row')
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await page.locator('body').getAttribute('data-world'),String(world(floor)))
    if (floor===41) {
      await page.click('#settings')
      await page.click('[data-opt=music]')
      await page.waitForFunction(()=>window.trackForCheck?.currentTime>0.2,null,{timeout:5000})
      const info=await page.evaluate(()=>({duration:window.trackForCheck.duration,loop:window.trackForCheck.loop}))
      assert.ok(info.loop && info.duration>63 && info.duration<65)
      await page.click('#close')
      await page.click('#sound')
      assert.ok(await page.evaluate(()=>window.trackForCheck.paused))
      console.log('BGM checked',info)
    }
    if (floor===1851) {
      await page.click('#spell-0')
      await page.click('#spell-1')
      if (panel) await page.locator('[data-batch="3"]').click()
      await page.evaluate(()=>document.getElementById('rows').scrollTo({top:1e5,behavior:'instant'}))
    }
    await page.locator('#summon').hover()
    await page.mouse.down()
    const stats = await page.evaluate((duration)=>new Promise(resolve=>{
      const start=performance.now(), frames=[]
      let last=start
      function tick(t) {
        if (t>last) frames.push(t-last)
        last=t
        if (t-start<duration) requestAnimationFrame(tick)
        else {
          const ordered=frames.slice(1).sort((a,b)=>a-b)
          const percentile=k=>Math.round(ordered[Math.floor(ordered.length*k)]*10)/10
          resolve({fps:Math.round(1000*frames.length/(t-start)),p50:percentile(0.5),p95:percentile(0.95),
            worst:Math.round(Math.max(...ordered)),current:document.getElementById('tower').getAttribute('aria-label')})
        }
      }
      requestAnimationFrame(tick)
    }),floor===1851?6000:1450)
    console.log(width+'x'+height+(phone ? ' @'+deviceScaleFactor : ''),stats)
    await page.screenshot({path:folder+'/battle-'+floor+'-'+width+'.png',fullPage:true})
    await page.mouse.up()
    await page.close()
  }
} finally { await browser.close() }
assert.deepEqual(errors,[])
