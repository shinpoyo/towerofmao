import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.ts'
import {
  DEEP, GIANT, GOLDEN_CHANCE, GOLDEN_GOLD, OFFLINE_CAP, RELICS, SKY_PERIOD, SKY_WINDOW, SUMMIT,
  bounty, enemyLife, formation, freshGame, frontierLife, garrisonRate, goldMultiplier, maxDemons,
  offlineReward, opponentLife, rebirthChests, relicFloor, relicPercent, relicPower, relicStatText, travelFactor, unitPower,
} from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'

function at(floor, best = floor - 1) {
  return new Game({...freshGame(271), started:true, floor, reached:floor, best, hp:enemyLife(floor)})
}
const restored = s => decode(encode(s,newOptions()))?.s

test('old 16-relic saves load without losing levels, pending chests, the fight or permanent progress', () => {
  const s = at(201).s
  s.relics = Array.from({length:16},(_,i)=>i+1)
  s.gems=378
  s.chests=12
  s.hp/=2
  delete s.glow
  delete s.skyClaim
  const migrated = restored(s)
  assert.deepEqual(migrated,{...s,relics:[...s.relics,...Array(7).fill(0)],glow:-1,skyClaim:0})
  assert.deepEqual(restored(migrated),migrated)
  for (const invalid of [{glow:0},{glow:-2},{skyClaim:1},{relics:Array(17).fill(1)}]) {
    assert.equal(restored({...migrated,...invalid}),undefined)
  }
})

test('deep discoveries require a clear, survive rebirth and do not take over the low-level draw pool', () => {
  for (const i of Object.values(DEEP)) {
    const floor = relicFloor(i)
    const g = at(floor)
    g.s.chests=100
    assert.equal(g.openChest().relic,0)
    assert.ok(g.openAllChests().every(r=>r.relic<i))
    g.s.best=floor
    g.s.chests=1
    assert.equal(g.openChest().relic,i)
    assert.match(relicStatText(i,1),new RegExp(relicPercent(i,1)+'%'))
    assert.equal(relicPercent(i,999),relicPercent(i,RELICS[i].cap))
  }
  const g = at(101)
  for (let i=0; i<16; i++) g.s.relics[i]=RELICS[i].cap || 80
  g.rebirth()
  assert.equal(g.openChest().relic,DEEP.flag)
  g.s.chests=50
  const draws=g.openAllChests()
  assert.ok(draws.some(r=>r.relic<16))
  assert.ok(draws.every(r=>r.relic<=DEEP.flag))
  assert.equal(g.s.chests,0)
})

test('rebirth adds 1–9 chests from this run and doubles one bonus without altering levels or stacking', () => {
  for (const [floor,count] of [[100,0],[101,1],[200,1],[201,2],[901,9],[1800,9]]) {
    assert.equal(rebirthChests(at(floor,1900).s),count)
  }
  const g = at(301)
  g.s.relics[0]=3
  g.s.relics[4]=10
  g.s.chests=2
  assert.ok(g.rebirth())
  assert.equal(g.s.chests,5)
  assert.equal(g.s.glow,0)
  assert.equal(relicPower(g.s,0),1.3)
  assert.equal(relicStatText(0,3,g.s.glow),'全員の攻撃力 +30%')
  assert.deepEqual(restored(g.s),g.s)
  for (const glow of [4,6,DEEP.bank,RELICS.length]) assert.equal(restored({...g.s,glow}),undefined)
  Object.assign(g.s,{floor:101,reached:101,hp:enemyLife(101)})
  g.s.relics[1]=1
  assert.ok(g.rebirth())
  assert.equal(g.s.glow,1)
  assert.equal(relicPower(g.s,0),1.15)
  assert.equal(relicPower(g.s,1),1.2)
  const first=at(101)
  first.rebirth()
  first.openChest()
  assert.equal(first.s.glow,0)
})

test('replay speed affects regroup and walking only on previously beaten floors of this tower', () => {
  const fast=at(101,100), slow=at(101,100)
  fast.s.relics[DEEP.flag]=10
  assert.equal(travelFactor(fast.s),1)
  for (const g of [fast,slow]) {
    g.moveFloor(99)
    g.summon()
  }
  assert.equal(fast.freeze,slow.freeze*.35)
  fast.advance(.2)
  slow.advance(.2)
  assert.ok(fast.army[0].x>slow.army[0].x)
  fast.moveFloor(101)
  assert.equal(fast.freeze,.2)
  assert.equal(travelFactor({...fast.s,tower:2,best:SUMMIT+100}),1)
  assert.equal(travelFactor({...fast.s,tower:2,best:SUMMIT+101}),.35)
})

test('the hammer updates a live fight and a wounded boss, leaving an unbeaten boss at full strength', () => {
  const g=at(200,200)
  g.s.hp/=2
  g.s.bossSeconds=54
  g.moveFloor(199)
  g.s.relics[0]=g.s.relics[DEEP.flag]=g.s.relics[DEEP.bank]=1
  g.s.chests=1
  assert.equal(g.openChest().relic,DEEP.hammer)
  assert.equal(g.s.hp,Math.ceil(enemyLife(199)*.85))
  assert.equal(g.s.hp,opponentLife(g.s))
  assert.equal(frontierLife(g.s),Math.ceil(enemyLife(200)*.85))
  assert.equal(g.s.woundHp,frontierLife(g.s)/2)
  assert.deepEqual(restored(g.s),g.s)
  g.moveFloor(200)
  assert.equal(g.s.hp,opponentLife(g.s)/2)
  assert.equal(g.s.bossSeconds,54)
  assert.equal(opponentLife({...g.s,best:199}),enemyLife(200))
  g.rebirth()
  assert.equal(g.s.hp,opponentLife(g.s))
  assert.ok(g.s.hp<enemyLife(1))
})

test('twin slimes count individually, never exceed capacity, and a giant hits for 20 times normal power', () => {
  const g=at(50)
  g.s.relics[DEEP.twins]=10
  g.s.goal=18
  for (const total of [2,4,5]) {
    assert.ok(g.summon())
    assert.deepEqual([g.s.summons,g.demons,g.s.tally],[total,total,total])
  }
  assert.equal(g.summon(),false)
  assert.equal(g.demons,maxDemons(g.s))
  const big=at(50)
  big.s.seed=1967
  big.s.relics[10]=50
  big.summon()
  assert.equal(big.army[0].variant,GIANT)
  const strikes=[]
  big.emit=e=>{ if (e.type==='hit' && !e.kind) strikes.push(e) }
  big.advance(.8)
  assert.equal(strikes[0].value,unitPower(big.s,0)*20*(strikes[0].critical ? 2 : 1))
})

test('golden chance, reward and extra floor chests apply only to their respective drops', () => {
  const g=at(5)
  const events=[]
  g.emit=e=>events.push(e)
  g.s.target=g.s.golden=formation(5).length-1
  g.s.hp=1
  g.s.relics[DEEP.bell]=9
  g.s.relics[DEEP.coin]=g.s.relics[DEEP.key]=10
  g.summon()
  // First roll is a noncritical hit, then a double chest and a 12% roll for the next floor.
  const rolls=[.9,.24,.12,.8]
  g.random=()=>rolls.shift()
  assert.ok(GOLDEN_CHANCE<.12)
  g.advance(1)
  assert.equal(events.find(e=>e.type==='defeat').value,Math.ceil(bounty(5)*2/3*GOLDEN_GOLD*2))
  assert.equal(events.find(e=>e.type==='floor').double,true)
  assert.equal(g.s.chests,2)
  assert.ok(g.s.golden>=0)
  assert.ok(g.moveFloor(5))
  assert.equal(g.s.golden,-1)
  assert.equal(g.s.chests,2)
})

test('a sky chest expires, cannot pay twice across reloads or rebirths, and ignores time away', () => {
  const g=at(101)
  g.s.seconds=SKY_PERIOD-1
  g.offline(OFFLINE_CAP)
  assert.equal(g.catchSkyChest(),0)
  g.advance(1)
  assert.equal(g.skyPhase,0)
  const expired=new Game(restored(g.s))
  expired.advance(SKY_WINDOW)
  assert.equal(expired.skyPhase,-1)
  const {gold,earned}=g.s
  const payout=Math.ceil(bounty(101)*3*goldMultiplier(g.s,false))
  assert.equal(g.catchSkyChest(),payout)
  assert.equal(g.s.gold,gold+payout)
  assert.equal(g.s.earned,earned+payout)
  assert.equal(new Game(restored(g.s)).catchSkyChest(),0)
  g.rebirth()
  assert.equal(g.catchSkyChest(),0)
  g.s.seconds=SKY_PERIOD*2+SKY_WINDOW
  assert.equal(g.catchSkyChest(),0)
  g.s.seconds=SKY_PERIOD*3
  assert.ok(g.catchSkyChest()>0)
})

test('eight hours pay one passive hour, or two with the bank at max; temporary spells never increase either', () => {
  const s=at(52).s
  s.active=[5,5]
  const rate=garrisonRate(s)
  assert.equal(offlineReward(s,OFFLINE_CAP),Math.floor(rate*3600))
  s.relics[DEEP.bank]=1
  assert.equal(offlineReward(s,3600),Math.floor(rate*576))
  s.relics[DEEP.bank]=10
  assert.equal(offlineReward(s,OFFLINE_CAP*2),Math.floor(rate*7200))
  assert.equal(offlineReward({...s,active:[0,0]},OFFLINE_CAP),Math.floor(rate*7200))
  assert.equal(garrisonRate(s),rate)
})
