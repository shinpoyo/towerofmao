import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch()
const folder = 'output/qa'
await mkdir(folder, {recursive:true})
const cases = process.argv[2] ? process.argv.slice(2).map(x => [x,...x.split('x').map(Number)])
  : [['desktop',1440,900],['mobile',390,844],['wide',1920,1080],['laptop',1280,720],['small',320,568]]
try {
  for (const [name,width,height] of cases) {
    const page = await browser.newPage({viewport:{width,height},isMobile:width<=820,hasTouch:width<=820})
    page.on('pageerror',e=>console.error('exception:',e))
    page.on('console',m=>{if (['warning','error'].includes(m.type())) console.log(m.type(),m.text().slice(0,250))})
    await page.goto(pathToFileURL(resolve('index.html')).href)
    await page.waitForSelector('.row')
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(450)
    const layout = await page.evaluate(()=> {
      const q = k => document.querySelector(k).getBoundingClientRect()
      return {scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],
        board:[q('.board').x,q('.board').width,q('.board').height],menu:[q('.menu').width,q('.menu').height],
        rows:document.querySelector('#rows').clientHeight}
    })
    console.log(name,layout)
    await page.screenshot({path:folder+'/'+name+'.png', fullPage:true})
    await page.close()
  }
} finally { await browser.close() }
