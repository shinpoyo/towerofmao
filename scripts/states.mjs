import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { FAMILIARS, freshGame, enemyLife } from '../src/rules.ts'
import { encode, newOptions, SAVE_COPY, SAVE_ID } from '../src/save.ts'
import { play } from './balance.mjs'
const root=pathToFileURL(resolve('index.html')).href
const browser=await chromium.launch()
const folder='output/qa/'
await mkdir(folder,{recursive:true})
const [w,h]=(process.argv[2]||'1440x900').split('x').map(Number)
const name=process.argv[3]||((w<820?'phone':'pc')+'-')
const page=await browser.newPage({viewport:{width:w,height:h},hasTouch:w<820,isMobile:w<820})
page.on('pageerror',e=>console.log(e))
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
const shot=async n=>{await page.waitForTimeout(230); await page.screenshot({path:folder+name+n+'.png'})}
try {
  await page.goto(root)
  await page.waitForSelector('.row')
  await page.evaluate(()=>document.fonts.ready)
  await page.click('#sound')
  await page.click('[data-train="2"]')
  await page.click('[data-train="0"]')
  await page.locator('#summon').hover()
  await page.mouse.down()
  await page.waitForTimeout(1640)
  await shot('early')
  await page.waitForTimeout(2900)
  await shot('march')
  await page.mouse.up()
  await page.click('#tab-1')
  await shot('magic')
  await page.click('#tab-2')
  await shot('relics')
  await page.click('#tab-3')
  await shot('rebirth')
  await page.click('#settings')
  await shot('settings')
  await page.keyboard.press('Escape')
  for (const floor of [10,101,155,1287]) {
    const g=play({mode:'auto',goal:Math.min(floor-1,99),seconds:3600,interval:15}).game.s
    const s={...freshGame(),...g,started:true,floor,reached:floor,hp:enemyLife(floor),best:floor-1,target:0,bossSeconds:0,
      golden:-1,laps:0,woundHp:0,woundTime:0}
    if (floor>101) {
      Object.assign(s,{gold:5.16e72, gems:1243, rebirths:6, pals:FAMILIARS.map((_,i)=>Number(i<3)), familiar:2})
      s.levels=s.levels.map(()=>Math.floor((floor-1)*1.28))
      s.relics.fill(10)
    }
    const frame=encode(s,{...newOptions(),sound:false},Date.now())
    await page.addInitScript(({ids,frame})=>ids.forEach(id=>localStorage.setItem(id,frame)),{ids:[SAVE_ID,SAVE_COPY],frame})
    await page.reload()
    await page.waitForSelector('#tab-0')
    await page.waitForSelector('.row')
    await page.waitForTimeout(800)
    if(floor===10){
      await page.locator('#summon').hover()
      await page.mouse.down()
      await page.waitForTimeout(1280)
    }
    await shot('level'+floor)
    await page.mouse.up()
    if(floor===101) {
      await page.click('#tab-3')
      await shot('contract')
      await page.click('[data-reset]')
      await shot('confirm')
      await page.keyboard.press('Escape')
    }
  }
} finally {await browser.close()}
