import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../src/game.ts'
import {
  BOSS_NAMES, CONTRACT_CAP, FAMILIARS, MAGIC, OFFLINE_CAP, PAL_ORDER, RELICS, SUMMIT, TICK, UNITS, blessingAmount, bondPower,
  bossIndex, bounty, cleared, contractQuote, enemyLife, formation, freshGame,
  RAID_LAPS, garrisonRate, goldMultiplier, offlineReward, quote, rebirthGems, recordName, shopOrder,
  spellPower, unitPower,
} from '../src/rules.ts'
import { decode, encode, newOptions } from '../src/save.ts'

function progress(floor, patch = {}) {
  return {
    ...freshGame(701), started: true, floor, reached: floor, best: floor - 1, hp: enemyLife(floor), ...patch,
  }
}

const save = s => decode(encode(s, newOptions(), 1800))?.s
const company = (...mine) => FAMILIARS.map((_, i) => Number(mine.includes(i)))
const repeated = (floor, patch) => progress(floor, { rebirths: 1, pals: company(0), familiar: 0, ...patch })

test('the 100th boss must fall before an optional rebirth, and rebirth itself grants gems without raising attack', () => {
  for (const floor of [1, 30, 31, 99, 100]) {
    const g = new Game(progress(floor))
    const before = structuredClone(g.s)
    assert.equal(g.rebirth(), false)
    assert.equal(rebirthGems(g.s), 0)
    assert.deepEqual(g.s, before)
  }
  const g = new Game(progress(101))
  assert.equal(100, cleared(g.s))
  assert.equal(g.rebirth(), true)
  assert.equal(g.s.gems, 50)
  assert.equal('stars' in g.s, false)
  assert.equal(unitPower(g.s, 0), unitPower(freshGame(), 0), 'rebirth alone does not raise attack power')
  assert.equal(g.rebirth(), false)
  assert.deepEqual(save(g.s), g.s)
  assert.equal(g.train(20), true)
  Object.assign(g.s, { floor: 151, reached: 151, hp: enemyLife(151), best: 150 })
  assert.ok(g.rebirth())
  assert.equal(g.s.gems, 163)
  assert.equal(unitPower(g.s, 0), unitPower(freshGame(), 0), 'multiple rebirths never add passive attack power')
  assert.equal(g.s.levels[20], 0)
  assert.deepEqual([g.s.familiar, g.s.pals], [-1, company()], 'companions only join for gems')
  assert.deepEqual(save(g.s), g.s)
})

test('44 distinct automatic allies are all hireable with gold and sorted by cost, not by save slot', () => {
  assert.equal(UNITS.length - 1, 44)
  assert.equal(FAMILIARS.length, 8)
  assert.equal(new Set([...UNITS,...FAMILIARS].map(u => u.sprite)).size, 53)
  const ordered = shopOrder()
  assert.deepEqual(ordered.slice(0,4), [0,1,2,20])
  assert.equal(new Set(ordered).size, UNITS.length)
  const prices = ordered.map(i => UNITS[i].hire)
  assert.deepEqual(prices, [...prices].sort((a,b) => a-b))
  const g = new Game(repeated(1901, { autoTrain: true, gold: 1e165 }))
  for (const i of [21, 31, 44]) {
    assert.ok(g.train(i))
    assert.ok(quote(g.s, i, Infinity).amount > 0)
  }
  assert.deepEqual(save(g.s), g.s)
})

test('summit rebirth changes towers, keeps the record and multiplies rebirth gems for that tower', () => {
  const g = new Game(repeated(SUMMIT,{hp:1, pals:company(0,1), familiar:1, rebirths:2}))
  g.summon()
  g.advance(1)
  assert.equal(g.s.summit,true)
  assert.equal(g.s.best,SUMMIT)
  assert.equal(rebirthGems(g.s),20000)
  assert.ok(g.rebirth())
  assert.equal(g.s.tower,2)
  assert.equal(g.s.familiar,1)
  assert.equal(g.s.gems,20002)
  assert.equal(g.s.hp,enemyLife(1))
  assert.deepEqual(save(g.s), g.s)
  g.advance(25)
  assert.ok(g.s.best > SUMMIT)
  assert.match(recordName(g.s.best), /^第2塔 /)
  Object.assign(g.s,{floor:101,reached:101,best:SUMMIT+100,hp:enemyLife(101,0,2)})
  assert.equal(rebirthGems(g.s),100, 'tower 2 doubles rebirth gems')
  assert.ok(g.rebirth())
  assert.equal(g.s.tower,2)
  assert.equal(g.s.gems,20102)
  assert.deepEqual(save(g.s), g.s)
})

test('all tower bosses have matching art and names, with finite rising HP on later towers', () => {
  const ids = new Set()
  for (let floor=10;floor<=SUMMIT;floor+=10) {
    assert.ok(BOSS_NAMES[bossIndex(floor)])
    ids.add(formation(floor)[0])
    assert.ok(enemyLife(floor,0,2)>enemyLife(floor))
  }
  assert.equal(ids.size,16)
  assert.equal(BOSS_NAMES[bossIndex(SUMMIT)], '太陽皇帝')
  assert.deepEqual(formation(SUMMIT),[63])
  for (const tower of [1,2,12,1000000]) for (let floor=1;floor<=SUMMIT;floor++) {
    for (const i of formation(floor).keys()) assert.ok(Number.isFinite(enemyLife(floor,i,tower)))
  }
})

test('version 1 saves migrate once, credit only past runs and preserve indices, options and cooldowns', () => {
  for (const slots of [8,16]) {
    for (const rebirths of [0,1,4]) {
      const legacy = progress(100,{
        version:1, rebirths, levels:Array.from({length:slots},(_,i)=>100-i),
        magic:[8,11,2,5], active:[5,6], cooldown:[40,51], gold:345123.125,
        relics:[4,5,2,3,1,1,1,2+rebirths*60], blessings:[9,7,22], autoTrain:true,
      })
      for (const key of ['tower','familiar','pals','stars','chests','reached']) delete legacy[key]
      const options = {...newOptions(), panel:false, sound:false}
      const decoded = decode(encode(legacy,options,1234))
      const s = decoded.s
      assert.equal(s.version,2)
      assert.equal(s.tower,1)
      assert.equal(s.chests,0)
      assert.equal(s.reached,legacy.floor)
      assert.equal('stars' in s,false)
      assert.equal(s.familiar,rebirths ? 0 : -1)
      assert.deepEqual(s.pals,rebirths ? rebirths === 1 ? company(0,1) : company(0,1,2,3) : company())
      assert.equal(s.autoTrain,rebirths>0)
      assert.deepEqual(s.levels,[...legacy.levels,...Array(UNITS.length-slots).fill(0)])
      assert.deepEqual(s.magic,[...legacy.magic,...Array(MAGIC.length-legacy.magic.length).fill(0)])
      assert.deepEqual(s.relics,[...legacy.relics,...Array(RELICS.length-legacy.relics.length).fill(0)])
      for (const key of ['gold','floor','hp','best','active','cooldown','blessings']) assert.deepEqual(s[key],legacy[key])
      assert.deepEqual(decoded.options,options)
      assert.equal(decoded.saved,1234)
      assert.deepEqual(save(s),s)
    }
  }
  const early = progress(1,{version:1,rebirths:1,pals:undefined,levels:[1,1,0,0,0,0,0,0],magic:[0,0,0,0],relics:[2,2,1,1,0,0,0,0]})
  assert.deepEqual(save(early).pals,company(0), 'a pre-update 30-floor run still keeps its first legacy companion')
  const withStars = repeated(224, { rebirths: 4, gems: 61, pals: company(0, 1), familiar: 1 })
  const migratedStars = save({ ...withStars, stars: 85 })
  assert.equal('stars' in migratedStars, false)
  assert.deepEqual(migratedStars, withStars)
  const v2Legacy = progress(20, { magic: [1, 2, 3, 4, 5, 6], relics: [1, 2, 3, 4, 5, 6, 7, 8] })
  delete v2Legacy.chests
  delete v2Legacy.reached
  const migratedV2 = save(v2Legacy)
  assert.equal(migratedV2.chests, 0, 'version 2 saves from before chests default to zero')
  assert.equal(migratedV2.reached, 20, 'version 2 saves from before floor farming default reached to floor')
  assert.deepEqual(migratedV2.magic, [1, 2, 3, 4, 5, 6, 0, 0, 0, 0])
  assert.deepEqual(migratedV2.relics, [1, 2, 3, 4, 5, 6, 7, 8, ...Array(RELICS.length - 8).fill(0)])
})

test('invalid progression, tower, companion or truncated data cannot enter the game', () => {
  const s = repeated(201)
  for (const invalid of [
    {tower:0}, {tower:2}, {tower:3,best:4000},
    {chests:-1}, {chests:1.5}, {chests:NaN},
    {familiar:-1}, {familiar:0.5}, {familiar:1}, {familiar:8}, {levels:s.levels.slice(0,16)},
    {pals:company()}, {pals:[1]}, {pals:[2,0,0,0,0,0,0,0]}, {pals:null}, {pals:company(1,2)},
    {magic:[0,0,0,0]}, {version:1}, {rebirths:-1}, {rebirths:0.5}, {best:2050}, {hp:enemyLife(201)*1.2},
  ]) assert.equal(save({...s,...invalid}),undefined)
})

test('offline cash keeps pace with passive income across runs, with normal online income unchanged', () => {
  const g = new Game(progress(1))
  const rate = garrisonRate(g.s)
  assert.equal(Math.floor(rate * 28800),18496)
  assert.equal(offlineReward(g.s,28800),2312)
  assert.equal(offlineReward(g.s,14400),1156)
  assert.equal(offlineReward(g.s,0),0)
  const high = repeated(1,{blessings:[40,5000,40],relics:[50,70,90,20,5,5,5,5,0,0,0,0,0,0,0,0]})
  assert.ok(garrisonRate(high) > bounty(1))
  assert.equal(offlineReward(high,14400),Math.floor(garrisonRate(high)*1800))
  assert.equal(offlineReward(high,OFFLINE_CAP),Math.floor(garrisonRate(high)*3600))
  assert.equal(offlineReward(high,1e12),offlineReward(high,OFFLINE_CAP))
  for (const floor of [11,101,374,1000,1999]) {
    const s = {...high,floor}
    s.active=[10,10]
    const amount=offlineReward(s,86400)
    assert.equal(amount,Math.floor(garrisonRate(s)*3600))
    assert.equal(amount,offlineReward({...s,active:[0,0]},OFFLINE_CAP))
  }
  assert.equal(offlineReward({...high,summit:true},15000),0)
  const before=g.s.gold
  g.advance(1)
  assert.equal(g.s.gold,before+rate)
  const state=structuredClone(g.s)
  const money=g.offline(86400)
  assert.equal(money,2312)
  assert.deepEqual(g.s,{...state,gold:state.gold+money,earned:state.earned+money})
})

test('contract bulk quotes match individual purchases, cap at MAX and never overdraft', () => {
  for (const level of [0,1,19,101,1022]) {
    for (const amount of [1,10,100]) {
      const s = progress(100,{blessings:[level,1,3],gems:amount*(amount+2*level+1)})
      const bulk=new Game(s), single=new Game(structuredClone(s))
      assert.deepEqual(contractQuote(s,0,Infinity),{amount,price:s.gems})
      assert.equal(bulk.bless(0,amount),true)
      for (let n=0;n<amount;n++) assert.equal(single.bless(0),true)
      assert.deepEqual(single.s,bulk.s)
      assert.equal(s.gems,0)
      assert.ok(!bulk.bless(0,Infinity))
      assert.ok(!bulk.bless(0,-1))
    }
  }
  const cap = new Game(progress(1,{blessings:[CONTRACT_CAP-2,0,0],gems:1e11}))
  assert.ok(cap.bless(0,Infinity))
  assert.equal(cap.s.blessings[0],CONTRACT_CAP)
  assert.equal(cap.bless(0),false)
  assert.equal(cap.bless(-1),false)
})

test('the contracts strengthen everybody, the gold income, and blows against bosses and strong enemies', () => {
  const blow = (floor, blessings, more) => {
    const g = new Game(progress(floor, { hp: 1e300, blessings, ...more }))
    const hits = []
    g.random = () => .99
    g.emit = e => { if (e.type === 'hit') hits.push(e.value) }
    g.summon()
    g.advance(2)
    return hits[0]
  }
  const raid = { reached: 27, best: 26, laps: RAID_LAPS }
  for (const [floor, more] of [[20], [22, raid]]) {
    assert.equal(blow(floor, [0,0,5], more), blow(floor, [0,0,0], more) * 2, 'five levels double the damage to a boss')
  }
  assert.equal(blow(19, [0,0,5]), blow(19, [0,0,0]))
  const plain = progress(50), levels = plain.levels.map(() => 30)
  const power = (blessings, i) => unitPower({ ...plain, levels, blessings }, i)
  for (const i of [0, 1, 9]) {
    assert.ok(Math.abs(power([10,0,0], i) - power([0,0,0], i) * 2.6) <= 2)
    assert.equal(power([0,20,20], i), power([0,0,0], i))
  }
  assert.equal(goldMultiplier({ ...plain, blessings: [9,25,9] }), 2.5)
  // After every ten levels each further one of the first contract adds four more percent. The others stay as they are.
  let sum = 0
  for (let level = 0; level < 250; level++) {
    assert.equal(blessingAmount(0, level), sum)
    sum += 16 + 4 * Math.floor(level / 10)
    assert.equal(blessingAmount(1, level), 6 * level)
    assert.equal(blessingAmount(2, level), 20 * level)
  }
})

test('companions join for gems, in any order and for good; the first one comes along at once', () => {
  const price = i => FAMILIARS[i].gems
  assert.deepEqual(PAL_ORDER.map(price), PAL_ORDER.map(price).sort((a, b) => a - b))
  assert.ok(price(PAL_ORDER[0]) <= 50, 'the first rebirth pays for the first one')
  const g = new Game(progress(120, { gems: 1000 }))
  const events = []
  g.emit = e => events.push([e.type, e.index])
  for (const n of [-1, 0.5, 8, NaN, undefined]) assert.equal(g.befriend(n), false)
  assert.equal(g.chooseFamiliar(2), false, 'nobody comes along who has not joined')
  assert.ok(g.befriend(2))
  assert.deepEqual([g.s.gems, g.s.familiar, g.s.pals], [1000 - price(2), 2, company(2)])
  assert.equal(g.befriend(2), false, 'nobody joins twice')
  assert.ok(g.befriend(0))
  assert.equal(g.s.familiar, 2, 'the next one waits until the player takes it along')
  g.s.gems = price(3) - 1
  assert.equal(g.befriend(3), false)
  assert.deepEqual([g.s.gems, g.s.pals], [price(3) - 1, company(0, 2)])
  assert.ok(g.chooseFamiliar(0))
  assert.deepEqual(events, [['befriend', 2], ['befriend', 0], ['familiar', 0]])
  assert.deepEqual(save(g.s), g.s)
  assert.ok(g.rebirth())
  assert.deepEqual([g.s.pals, g.s.familiar], [company(0, 2), 0], 'a rebirth takes nobody away')
  assert.deepEqual(save(g.s), g.s)
})

test('whoever had joined with the stars of older saves stays', () => {
  for (const [stars, count] of [[0, 0], [20, 1], [49, 1], [50, 2], [100, 3], [200, 4], [450, 5], [1000, 6], [2300, 7], [4799, 7], [4800, 8]]) {
    const old = progress(41, { stars, rebirths: Number(stars > 0), familiar: count - 1 })
    delete old.pals
    const s = save(old)
    assert.deepEqual([s.pals, s.familiar, s.gems], [FAMILIARS.map((_, i) => Number(i < count)), count - 1, 0], stars + ' stars')
    assert.deepEqual(save(s), s)
  }
})

test('familiars cannot be switched before unlock, stack, consume summon slots or reset attack time', () => {
  const none = new Game(progress(350))
  assert.equal(none.chooseFamiliar(0),false)
  const g = new Game(repeated(350,{pals:company(0,1)}))
  for (const n of [-1, 0, 2, 0.5, 7, 8, NaN]) assert.equal(g.chooseFamiliar(n),false)
  const hits=[]
  g.emit = e => { if(e.type==='hit' && e.kind<0) hits.push(g.s.seconds) }
  for (let n=0;n<6*30;n++) {
    if(n%8===0)assert.ok(g.chooseFamiliar(1-g.s.familiar))
    g.advance(TICK)
  }
  assert.equal(g.demons,0)
  assert.ok(g.canSummon)
  assert.ok(hits.length>=2)
  assert.ok(Math.abs(hits[0]-1.2)<TICK*1.1)
  assert.ok(Math.abs(hits[1]-hits[0]-2.4)<TICK*1.1)
  assert.deepEqual(save(g.s),g.s)
})

test('all eight familiar effects influence combat and rewards as advertised', () => {
  const state = (familiar, floor=200) => repeated(floor,{familiar,pals:FAMILIARS.map(()=>1),rebirths:12})
  const hit = (selected,floor=200,seed=701) => {
    const g = new Game({...state(selected,floor),seed,hp:1})
    const events = []
    g.emit=e=>events.push(e)
    g.summon()
    g.advance(.7)
    return {strike:events.find(e=>e.type==='hit'), reward:events.find(e=>e.type==='defeat').value}
  }
  const plain=state(1), base=hit(5,200)
  assert.equal(unitPower(state(0),0),Math.round(unitPower(plain,0)*1.5))
  assert.equal(hit(1,100).reward,Math.ceil(bounty(100)*5*1.2))
  assert.equal(hit(2).strike.value,Math.round(base.strike.value*1.35))
  assert.equal(hit(3,201).strike.value,Math.round(hit(5,201).strike.value*1.25))
  // Pick a seed whose 1st roll avoids variant slime (>= 1%) and 2nd roll lies strictly between 10% and 16%.
  let seed = 1
  for (; seed < 50000; seed++) {
    const s1 = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const s2 = (Math.imul(s1, 1664525) + 1013904223) >>> 0
    const r1 = s1 / 0x100000000
    const r2 = s2 / 0x100000000
    if (r1 >= 0.05 && r2 >= 0.11 && r2 < 0.15) break
  }
  assert.equal(hit(1,200,seed).strike.critical,false)
  assert.equal(hit(4,200,seed).strike.critical,true)
  assert.equal(unitPower(state(5),1),Math.round(unitPower(plain,1)*1.25))
  assert.equal(spellPower(state(6),0),2)
  assert.equal(spellPower(state(6),1),1.88)
  assert.equal(hit(7,100).reward,Math.ceil(bounty(100)*5*1.2))
  assert.ok(Math.abs(unitPower(state(7),0) - Math.round(unitPower(plain,0)*1.2)) <= 1)
  assert.ok(Math.abs(unitPower(state(7),1) - Math.round(unitPower(plain,1)*1.2)) <= 1)
})

test('emblem and bond use one attack value per hired species and apply active buffs once', () => {
  const s = progress(301)
  s.levels[2] = 80
  s.levels[16] = 70
  const base = unitPower(s,0)
  s.magic[4] = 20
  assert.equal(unitPower(s,0),Math.round(base*1.4))
  for (const familiar of [-1,0,1,5,7]) for (const buff of [0,5]) {
    s.familiar=familiar
    s.active[0]=buff
    s.magic[5]=0
    const initial=unitPower(s,0)
    s.magic[5]=10
    const total=[1,2,16].reduce((sum,i)=>sum+unitPower(s,i),0)
    const contribution=Math.round(total*.02*(familiar===0?1.5:1))
    assert.equal(bondPower(s),contribution)
    assert.equal(unitPower(s,0),initial+contribution)
  }
})
