// A whole playthrough, accelerated by advancing the production simulation instead of wall time.
import assert from 'node:assert/strict'
import { Game } from '../src/game.ts'
import {
  FAMILIARS, PRESTIGE_FLOOR, SUMMIT, UNITS, blessingCost, canHire, familiarCount,
  freshGame, maxDemons, rebirthBonus, rebirthGems, rebirthStars,
} from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'
import { spend, tend } from './balance.mjs'

let game = new Game(freshGame(271))
game.start()
let peak = 0
const report = []
const extended = process.argv.includes('--extended')
const goals = [
  PRESTIGE_FLOOR, 120, 140, 160, 185, 215, 250, 290, 340, 400, 470, 550, 640, 740,
  860, 990, 1140, 1300, 1480, 1680, 1860, SUMMIT,
]
if (extended) goals.push(...Array(5).fill(SUMMIT))
const traveled = new Set()
const deployed = new Set()
for (const [run,target] of goals.entries()) {
  if (game.s.rebirths && !game.s.autoTrain) game.toggleAutomation()
  const newest = familiarCount(game.s.stars)-1
  if (newest !== game.s.familiar) assert.ok(game.chooseFamiliar(newest))
  if (newest >= 0) traveled.add(newest)
  const start = game.s.seconds, metGoals = game.s.goal, raids = game.s.raids
  const events = []
  game.emit = e => {
    if (e.type === 'floor' && !e.revisit) events.push(e.floor)
    if (e.type === 'spawn' && e.kind > 0) deployed.add(e.kind)
  }
  for (let tick = 0; tick < 4 * 18000 && !game.s.summit && game.s.reached <= target; tick++) {
    if (tick % 4 === 0) game.summon()
    if (tick % 8 === 0) tend(game)
    if (tick % 40 === 0) {
      if (game.s.chests > 0) game.openAllChests()
      if (tick % 120 === 0) {
        while (game.s.gems >= Math.min(...game.s.blessings.map((_, i) => blessingCost(game.s, i)))) {
          for (const i of [1,0,2]) game.bless(i)
        }
        spend(game, 'active')
      }
      game.cast(0)
      game.cast(1)
    }
    game.advance(0.25)
    assert.ok(game.army.length <= maxDemons(game.s) + (UNITS.length - 1) * 6)
    peak = Math.max(peak, game.army.length)
  }
  assert.equal(events.length,target)
  events.forEach((floor,i) => assert.equal(floor,i+1))
  const snap = decode(encode(game.s, newOptions()))
  assert.deepEqual(snap.s, game.s)
  game = new Game(snap.s)
  assert.ok(game.s.levels.every((lv,i) => !lv || canHire(game.s,i)))
  report.push({
    転生数: game.s.rebirths, 塔: game.s.tower, 突破階: target, 経過秒: Math.round(game.s.seconds - start),
    雇用種: game.s.levels.filter(Boolean).length - 1, 星: game.s.stars, 相棒: FAMILIARS[game.s.familiar]?.name ?? 'なし',
    目標: game.s.goal - metGoals, 強敵: game.s.raids - raids, 進化: game.s.evolved.reduce((a, b) => a + b, 0),
  })
  if (run + 1 < goals.length) {
    const old = game.s
    assert.ok(game.rebirth())
    assert.equal(game.s.tower, old.tower + Number(old.summit))
    assert.equal(game.s.stars, old.stars + rebirthStars(old))
    assert.equal(rebirthBonus(game.s), rebirthBonus(old, true))
    assert.equal(game.s.familiar, Math.max(0, old.familiar))
    assert.equal(game.s.gems, old.gems + rebirthGems(old))
    for (const kept of ['evolved', 'met', 'goal', 'raids', 'slain', 'called', 'sent', 'gilded', 'skies', 'day', 'daily', 'trophies']) {
      assert.deepEqual(game.s[kept], old[kept], kept)
    }
    assert.deepEqual(decode(encode(game.s,newOptions())).s, game.s)
  }
}
console.table(report)
assert.ok(game.s.summit)
assert.equal(game.s.best,game.s.tower * SUMMIT)
assert.equal(game.s.rebirths, goals.length - 1)
if (extended) {
  assert.equal(game.s.tower,6)
  assert.equal(traveled.size, FAMILIARS.length)
  assert.equal(deployed.size, UNITS.length - 1)
}
console.log('登頂と再読込を確認。累計', Math.round(game.s.seconds), '秒、同時出撃の最大数',peak)
