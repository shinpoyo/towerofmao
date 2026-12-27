// A whole playthrough, accelerated by advancing the production simulation instead of wall time.
import assert from 'node:assert/strict'
import { Game } from '../src/game.ts'
import { SUMMIT, UNITS, blessingCost, freshGame, maxDemons } from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'
import { spend } from './balance.mjs'

let game = new Game(freshGame(271))
game.start()
let peak = 0
const report = []
for (const target of [30, 100, 250, 500, 1000, SUMMIT]) {
  if (game.s.rebirths && !game.s.autoTrain) game.toggleAutomation()
  const start = game.s.seconds
  const events = []
  game.emit = e => { if (e.type === 'floor') events.push(e.floor) }
  for (let tick = 0; tick < 4 * 18000 && !game.s.summit && game.s.floor <= target; tick++) {
    if (tick % 4 === 0) game.summon()
    if (tick % 40 === 0) {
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
  report.push({
    転生数: game.s.rebirths, 突破階: target, 経過秒: Math.round(game.s.seconds - start),
    雇用種: game.s.levels.filter(Boolean).length - 1, 残り魔晶石: game.s.gems,
  })
  if (target < SUMMIT) assert.ok(game.rebirth())
}
console.table(report)
assert.ok(game.s.summit)
assert.equal(game.s.best,SUMMIT)
assert.equal(game.s.rebirths,5)
console.log('登頂と再読込を確認。累計', Math.round(game.s.seconds), '秒、同時出撃の最大数',peak)
