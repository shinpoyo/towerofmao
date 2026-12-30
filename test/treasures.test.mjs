import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.ts'
import {
  DEEP, GIANT, GOLDEN_CHANCE, GOLDEN_GOLD, GUARANTEED_CHEST_EVERY, OFFLINE_CAP, RANKS, RELICS, REPEAT_CHEST_PCT, SKY_PERIOD, SKY_WINDOW, SUMMIT, TICK,
  bounty, canGlow, enemyLife, fmt, formation, freshGame, frontierLife, garrisonRate, goldMultiplier, guaranteedChest, levelCap, maxDemons,
  newLife, offlineReward, opponentLife, rebirthChests, relicAmount, relicBonus, relicFloor, relicPower, relicRank, relicStatText, repeatChestChance,
  shopOrder, spellDuration, spellEncore, spellPower, spellRest, startingGold, travelFactor, unitPower,
} from '../src/rules.ts'
import { GUIDE } from '../src/goals.ts'
import { decode, encode, newOptions } from '../src/save.ts'

function at(floor, best = floor - 1) {
  return new Game({...freshGame(271), started:true, floor, reached:floor, best, hp:enemyLife(floor)})
}
const restored = s => decode(encode(s,newOptions()))?.s
// What the next chest holds when its two rolls come out like this, from 0 up to 1. The best rank has the lowest numbers.
function draw(g, rank, place = 0) {
  const rolls=[rank,place]
  g.random=()=>rolls.shift()
  g.s.chests++
  const {relic}=g.openChest()
  delete g.random
  return relic
}
// The same for a thousand evenly spread rolls, with every relic back at its level each time.
function thousand(g, roll) {
  const {relics}=g.s
  return Array.from({length:1000},(_,k)=>{
    g.s.relics=relics.slice()
    const relic=roll((k+.5)/1000)
    g.s.relics=relics
    return relic
  })
}
const count = (list, value) => list.filter(v=>v===value).length

test('saves with 16, 23, 24, 26 or 29 relics load without losing levels, pending chests, the fight or permanent progress', () => {
  const s = at(201).s
  s.relics = Array.from({length:16},(_,i)=>i+1)
  s.gems=378
  s.chests=12
  s.hp/=2
  delete s.glow
  delete s.skyClaim
  const migrated = restored(s)
  assert.deepEqual(migrated,{...s,relics:[...s.relics,...Array(RELICS.length - 16).fill(0)],glow:-1,skyClaim:0})
  assert.deepEqual(restored(migrated),migrated)
  for (const len of [23, 24, 26, 29]) {
    const legacy = {...migrated, relics: Array.from({length: len},(_,i)=>i+1)}
    const upgraded = restored(legacy)
    assert.deepEqual(upgraded.relics, [...legacy.relics, ...Array(RELICS.length - len).fill(0)])
  }
  for (const invalid of [{glow:0},{glow:-2},{skyClaim:1},{relics:Array(17).fill(1)}]) {
    assert.equal(restored({...migrated,...invalid}),undefined)
  }
})

test('a chest draws one of four ranks, then any relic of that rank: 65, 20, 9 and 6 of a hundred', () => {
  assert.deepEqual(RANKS.map(r=>[r.name,r.pct]),[['コモン',65],['レア',20],['激レア',9],['レジェンド',6]])
  const ranks=RELICS.map((_,i)=>relicRank(i))
  assert.ok(ranks.every((rank,i)=>rank>0 === relicFloor(i)>0),'the common ones are there from the first floor')
  const g=at(SUMMIT)
  g.s.relics.fill(1)
  assert.deepEqual(RANKS.map((_,rank)=>count(thousand(g,roll=>draw(g,roll)).map(i=>ranks[i]),rank)),[650,200,90,60])
  // Inside a rank none is ahead of the others.
  let floor=0
  for (let rank=RANKS.length-1; rank>=0; rank--) {
    const own=ranks.flatMap((r,i)=>r===rank ? [i] : []), found=thousand(g,place=>draw(g,(floor+.5)/100,place))
    for (const i of own) assert.ok(Math.abs(count(found,i)-1000/own.length)<=1,RELICS[i].name)
    floor+=RANKS[rank].pct
  }
})

test('a relic comes from its floor on and never before, however lucky the draw, and stays in the chests after a rebirth', () => {
  for (const i of Object.values(DEEP)) {
    const floor=relicFloor(i), g=at(floor)
    g.s.relics[0]=1
    const all=()=>new Set(RANKS.flatMap((_,rank)=>thousand(g,place=>draw(g,(RANKS.slice(rank+1).reduce((n,r)=>n+r.pct,0)+.5)/100,place))))
    assert.ok(!all().has(i),RELICS[i].name+' waits for its floor')
    g.s.best=floor
    const open=all()
    assert.ok(open.has(i),RELICS[i].name+' is in the chests from here on')
    assert.ok([...open].every(k=>relicFloor(k)<=floor))
    const { sign, effect, unit, steps, cap } = RELICS[i]
    assert.equal(relicStatText(i,1),effect+' '+(unit === undefined ? sign+relicAmount(i,1)+'%' : relicBonus(i,1)))
    assert.ok(!steps || steps.length===cap)
  }
  const g=at(101,101)
  g.s.relics[0]=1
  g.rebirth()
  assert.equal(g.s.floor,1)
  assert.deepEqual([draw(g,.06),draw(g,.2),draw(g,.2,.9)],[DEEP.map,DEEP.flag,DEEP.spring])
})

test('relics grow without an end, except where a last level is needed', () => {
  const last=RELICS.flatMap((r,i)=>r.cap ? [[r.name,relicBonus(i,r.cap)]] : [])
  assert.deepEqual(last,[
    ['賢者の天秤','-50%'],['幸運のクローバー','+50%'],['疾走の旗','-30%'],['破城の槌','-60%'],['双子の雫','+100%'],['金運の鈴','+95%'],
    ['双葉の鍵','+25%'],['財宝の地図','+20%'],['時戻しの時計','+60%'],['旅立ちの財布','+1.00e270 G'],['前世の日記','Lv.3,300'],
    ['約束の手紙',`+${shopOrder().length-2}体`],['スライムの泉','1秒に1体'],
  ])
  RELICS.forEach((r,i)=>{
    assert.equal(relicStatText(i,r.cap || 1e4).endsWith('（最大）'),r.cap>0)
    if (r.cap) {
      assert.equal(relicAmount(i,r.cap+99),relicAmount(i,r.cap))
      assert.ok(relicAmount(i,r.cap)!==relicAmount(i,r.cap-1),r.name+' grows up to its last level')
    } else for (const n of [1,10,60,999]) assert.ok(Math.abs(relicAmount(i,n)-r.pct*n)<1e-6,r.name)
  })
  // These four end where the game itself does.
  assert.equal(relicAmount(DEEP.diary,RELICS[DEEP.diary].cap),levelCap(0))
  assert.ok(Math.abs(GOLDEN_CHANCE+relicAmount(DEEP.bell,RELICS[DEEP.bell].cap)/100-1)<1e-9)
  for (let n=1; n<=RELICS[DEEP.purse].cap; n++) assert.match(fmt(relicAmount(DEEP.purse,n)),n<=24 ? /^(1|100)[^\d.]$/ : /^1\.00e\d+$/)
  // Nobody gets the scales for nothing: only the plain bonuses of common relics may be doubled.
  assert.deepEqual(RELICS.flatMap((r,i)=>i<16 && !canGlow(i) ? [r.name] : []),['賢者の天秤','幸運のクローバー'])
  assert.ok(!Object.values(DEEP).some(canGlow))
})

test('the first chest holds the crown, a rank with nothing to give passes its share down, and common relics grow side by side', () => {
  const g=at(50)
  assert.equal(draw(g,0),0)
  // Down here even the best of luck finds a common one.
  assert.ok(thousand(g,roll=>draw(g,roll)).every(i=>i<16))
  g.s.best=100
  assert.equal(relicRank(draw(g,0)),2,'no legend yet, but the map')
  g.s.best=SUMMIT
  assert.equal(relicRank(draw(g,0)),3)
  RELICS.forEach((r,i)=>{ if (relicRank(i)===3) g.s.relics[i]=r.cap })
  assert.equal(relicRank(draw(g,0)),2,'the legends are complete')
  for (const rank of [0,1,2]) assert.ok(RELICS.some((r,i)=>relicRank(i)===rank && !r.cap),'the other ranks never run out')
  const {relics}=g.s
  for (let i=0; i<16; i++) relics[i]=5
  relics[1]=4
  relics[2]=6
  const found=new Set(thousand(g,place=>draw(g,.9,place)))
  assert.ok(found.has(1) && found.has(3) && !found.has(2),'two levels ahead of the last one a relic waits')
})

test('the spring calls a slime every 60 seconds at first and every second at level 60', () => {
  for (const level of [1,2,30,59,60,75]) {
    const g=at(101), seconds=Math.max(1,61-level), seen=[]
    g.s.hp=1e300
    g.s.relics[DEEP.spring]=level
    assert.equal(relicStatText(DEEP.spring,level),`スライム自動召喚 ${seconds}秒に1体${level<60 ? '' : '（最大）'}`)
    g.emit=e=>{ if (e.type==='spawn' && !e.kind) seen.push([Math.round(g.s.seconds*20)/20,e.auto]) }
    g.advance(seconds*3+.5)
    assert.deepEqual(seen,[1,2,3].map(n=>[seconds*n,true]))
    assert.equal(g.s.summons,3)
  }
  const none=at(101)
  none.advance(120)
  assert.equal(none.s.summons,0,'without the spring nobody comes by himself')
})

test('a slime of the spring waits for a free place, comes alone, counts for the quests and leaves the button to the player', () => {
  const g=at(101), events=[]
  g.s.hp=1e300
  g.s.goal=GUIDE.length
  g.s.daily=[{id:1,need:30,done:0,paid:false}]
  Object.assign(g.s.relics,{[DEEP.spring]:60,[DEEP.twins]:10})
  g.emit=e=>events.push(e)
  g.advance(1)
  assert.deepEqual([g.demons,g.s.summons,g.s.daily[0].done],[1,1,1],'the drops of the twins only work by hand')
  while (g.canSummon) g.summon()
  const full=g.s.summons
  assert.equal(g.demons,maxDemons(g.s))
  g.advance(1.5)
  assert.equal(g.s.summons,full)
  assert.ok(!events.some(e=>e.type==='blocked'),'the full tower is no news')
  // The first place that falls free is taken at once.
  while (g.demons===maxDemons(g.s) && g.s.summons===full) g.advance(.05)
  g.advance(.05)
  assert.equal(g.s.summons,full+1)
  assert.deepEqual([...new Set(events.filter(e=>e.type==='spawn' && !e.kind).map(e=>e.auto))],[true,false])
  // A higher level counts from now on, in the new life too.
  const risen=at(101)
  risen.s.hp=1e300
  risen.s.relics[DEEP.spring]=1
  risen.advance(20)
  risen.s.relics[DEEP.spring]=56
  risen.advance(5)
  assert.equal(risen.s.summons,1)
  risen.rebirth()
  risen.advance(5)
  assert.equal(risen.s.summons,2)
})

test('rebirth adds 0–5 chests from this run and doubles one bonus without altering levels or stacking', () => {
  for (const [floor,count] of [[100,0],[101,0],[150,0],[151,1],[301,2],[751,5],[1800,5]]) {
    assert.equal(rebirthChests(at(floor,1900).s),count)
  }
  const g = at(301)
  g.s.relics[0]=3
  g.s.relics[13]=10
  g.s.chests=2
  assert.ok(g.rebirth())
  assert.equal(g.s.chests,4)
  assert.equal(g.s.glow,0)
  assert.equal(relicPower(g.s,0),1.3)
  assert.equal(relicStatText(0,3,g.s.glow),'全員の攻撃力 +30%')
  assert.deepEqual(restored(g.s),g.s)
  for (const glow of [13,6,DEEP.bank,DEEP.map,DEEP.watch,DEEP.lantern,DEEP.purse,DEEP.diary,DEEP.letter,DEEP.spring,RELICS.length]) assert.equal(restored({...g.s,glow}),undefined)
  Object.assign(g.s,{floor:101,reached:101,hp:enemyLife(101)})
  g.s.relics[1]=1
  assert.ok(g.rebirth())
  assert.equal(g.s.glow,1)
  assert.equal(relicPower(g.s,0),1.15)
  assert.equal(relicPower(g.s,1),1.2)
  const first=at(201)
  first.rebirth()
  first.openChest()
  assert.equal(first.s.glow,0)
})

test('three relics prepare the next life: gold, a trained slime and the cheapest allies, and nothing without them', () => {
  const born = (purse, diary, letter, met = 99) => {
    const g = at(101)
    shopOrder().forEach((i,place)=>{ g.s.met[i]=Number(place<2+met) })
    Object.assign(g.s.relics,{[DEEP.purse]:purse,[DEEP.diary]:diary,[DEEP.letter]:letter})
    assert.ok(g.rebirth())
    assert.deepEqual(restored(g.s),g.s)
    return g
  }
  const hired = g => shopOrder().filter(i=>g.s.levels[i]).slice(2)
  const plain = born(0,0,0)
  assert.deepEqual([plain.s.gold,plain.s.levels[0],hired(plain)],[startingGold(1),1,[]])
  assert.deepEqual([DEEP.purse,DEEP.diary,DEEP.letter].map(i=>relicStatText(i,1)),['転生時のゴールド +1万 G','転生時のスライム Lv.20','転生時の仲間 +1体'])
  for (const [level,gold,slime,allies] of [[1,1e4,20,1],[3,1e8,60,3],[5,1e12,100,5],[6,1e14,120,6],[25,1e52,500,25]]) {
    const g = born(level,level,level)
    assert.equal(g.s.gold,startingGold(1)+gold)
    assert.equal(g.s.levels[0],slime)
    assert.equal(g.s.levels[1],1)
    const crew = hired(g)
    assert.deepEqual(crew,shopOrder().slice(2,2+allies),'the cheapest ones come')
    assert.ok(crew.every(i=>g.s.levels[i]===1))
    g.freeze = 0
    g.s.hp = 1e300
    g.advance(allies*.14+.3)
    assert.ok(crew.every(i=>g.s.sent[i]>0),'and march in at once')
  }
  // Nobody comes who has never been hired. The next one is still to be found.
  const early = born(0,0,9,4)
  assert.deepEqual(hired(early),shopOrder().slice(2,6))
  assert.equal(newLife(early.s).allies.length,4)
  assert.deepEqual(hired(born(0,0,99)),shopOrder().slice(2),'in the end everybody comes')
  // They are there again after every rebirth, and nobody is announced twice.
  const again = born(1,1,1)
  again.s.news=[]
  Object.assign(again.s,{floor:101,reached:101,hp:enemyLife(101)})
  assert.ok(again.rebirth())
  assert.deepEqual([again.s.gold,again.s.levels[0],hired(again).length,again.s.news],[startingGold(2)+1e4,20,1,[]])
})

test('replay speed affects regroup and walking only on previously beaten floors of this tower', () => {
  const fast=at(101,100), slow=at(101,100)
  fast.s.relics[DEEP.flag]=10
  assert.equal(travelFactor(fast.s),1)
  for (const g of [fast,slow]) {
    g.moveFloor(99)
    g.summon()
  }
  assert.equal(fast.freeze,slow.freeze*.7)
  fast.advance(.2)
  slow.advance(.2)
  assert.ok(fast.army[0].x>slow.army[0].x)
  fast.moveFloor(101)
  assert.equal(fast.freeze,.2)
  assert.equal(travelFactor({...fast.s,tower:2,best:SUMMIT+100}),1)
  assert.equal(travelFactor({...fast.s,tower:2,best:SUMMIT+101}),.7)
})

test('the hammer updates a live fight and a wounded boss, leaving an unbeaten boss at full strength', () => {
  const g=at(200,200)
  g.s.hp/=2
  g.s.bossSeconds=54
  g.moveFloor(199)
  g.s.relics[0]=1
  assert.equal(draw(g,0),DEEP.hammer)
  assert.equal(g.s.hp,Math.ceil(enemyLife(199)*.94))
  assert.equal(g.s.hp,opponentLife(g.s))
  assert.equal(frontierLife(g.s),Math.ceil(enemyLife(200)*.94))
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
  g.s.goal=GUIDE.length
  g.s.daily=[{id:1,need:30,done:0,paid:false}]
  for (const total of [2,4,5]) {
    assert.ok(g.summon())
    assert.deepEqual([g.s.summons,g.demons,g.s.daily[0].done],[total,total,total])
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
  const g=at(10)
  const events=[]
  g.emit=e=>events.push(e)
  g.s.hp=1
  g.s.relics[DEEP.bell]=g.s.relics[DEEP.coin]=g.s.relics[DEEP.key]=10
  g.summon()
  // First roll is a noncritical hit, then a double chest and a 12% golden roll for floor 11.
  const rolls=[.9,.24,.12,.8]
  g.random=()=>rolls.shift()
  assert.ok(GOLDEN_CHANCE<.12)
  g.advance(1)
  assert.equal(events.find(e=>e.type==='floor').double,true)
  assert.equal(g.s.chests,2)
  assert.ok(g.s.golden>=0)
  assert.ok(g.moveFloor(10))
  assert.equal(g.s.golden,-1)
  assert.equal(g.s.chests,2)
  // Verify golden coin multiplier on a regular multi-enemy floor (no chest on 5F).
  const goldFloor=at(5)
  const gEvents=[]
  goldFloor.emit=e=>gEvents.push(e)
  goldFloor.s.target=goldFloor.s.golden=formation(5).length-1
  goldFloor.s.hp=1
  goldFloor.s.relics[DEEP.coin]=10
  goldFloor.summon()
  goldFloor.advance(1)
  assert.equal(gEvents.find(e=>e.type==='defeat').value,Math.ceil(bounty(5)*2/3*GOLDEN_GOLD*2))
  assert.equal(goldFloor.s.chests,0)
})

test('repeated 10th floors scale chest chance gently by height (+1% per 100 floors) plus treasure map, with no repeat boss gems', () => {
  const base=at(10,100)
  assert.equal(repeatChestChance(base.s),REPEAT_CHEST_PCT)
  assert.equal(repeatChestChance(base.s, 90), 10)
  assert.equal(repeatChestChance(base.s, 110), 11)
  assert.equal(repeatChestChance(base.s, 510), 15)
  assert.equal(repeatChestChance(base.s, 1010), 20)
  assert.equal(repeatChestChance(base.s, 1990), 29)
  base.s.relics[DEEP.map]=1
  assert.equal(repeatChestChance(base.s),12)
  assert.equal(repeatChestChance(base.s, 510), 17)
  base.s.relics[DEEP.map]=10
  assert.equal(repeatChestChance(base.s),30)
  assert.equal(repeatChestChance(base.s, 1990), 49)
  // Miss when roll >= chance, hit when roll < chance; never pays boss gems on a cleared floor.
  for (const [floor, mapLv, roll, expectedChests] of [
    [10, 0, 0.09, 1], [10, 0, 0.10, 0],
    [10, 10, 0.29, 1], [10, 10, 0.30, 0],
    [510, 0, 0.14, 1], [510, 0, 0.15, 0],
    [1990, 10, 0.48, 1], [1990, 10, 0.49, 0],
  ]) {
    const g=at(floor,SUMMIT)
    g.s.relics[DEEP.map]=mapLv
    g.s.hp=1
    g.summon()
    // 1st roll: crit, 2nd roll: repeat chest chance, 3rd+: golden enemy on next floor.
    const rolls=[0.9, roll, 0.9, 0.9]
    g.random=()=>rolls.shift() ?? 0.9
    g.advance(1)
    assert.equal(g.s.floor, floor + 1)
    assert.equal(g.s.chests, expectedChests, `floor ${floor} mapLv ${mapLv} roll ${roll}`)
    assert.equal(g.s.gems, 0, 'repeated boss never pays first-clear gems')
  }
})

test('repeated multiples of 100 always drop a chest without boss gems, and can still double with the twin key', () => {
  assert.equal(guaranteedChest(at(10, 9).s), true)
  assert.equal(guaranteedChest(at(10, 100).s), false)
  assert.equal(guaranteedChest(at(90, 200).s), false)
  assert.equal(guaranteedChest(at(110, 200).s), false)
  assert.equal(guaranteedChest(at(GUARANTEED_CHEST_EVERY, 200).s), true)
  assert.equal(guaranteedChest(at(200, 300).s), true)
  assert.equal(guaranteedChest(at(SUMMIT, SUMMIT).s), true)
  assert.equal(guaranteedChest({ ...at(100, SUMMIT + 200).s, tower: 2 }), true)
  for (const [floor, keyLv, expectedChests] of [[90, 0, 0], [100, 0, 1], [200, 0, 1], [SUMMIT, 0, 1], [100, 10, 2]]) {
    const g = at(floor, SUMMIT)
    g.s.relics[DEEP.key] = keyLv
    g.s.hp = 1
    g.summon()
    // Crit misses (0.9); if a repeat roll runs it fails (0.99); twin key triggers when enabled (0.05 < 25%).
    const rolls = keyLv ? [0.9, 0.05, 0.9] : [0.9, 0.99, 0.9]
    g.random = () => rolls.shift() ?? 0.99
    g.advance(1)
    assert.equal(g.s.chests, expectedChests, `floor ${floor} keyLv ${keyLv}`)
    assert.equal(g.s.gems, 0, 'repeated 100th boss never pays first-clear gems')
  }
})

test('each of the four relics for spells moves a number of its own: time, rest, strength and the chance to start again', () => {
  const told = relics => {
    const s = {...freshGame(1), relics: RELICS.map((_,i)=>relics[i] ?? 0)}
    return [0,1].flatMap(i=>[spellDuration(s,i),Math.round(spellRest(s,i)*1e6)/1e6,spellPower(s,i)]).concat(spellEncore(s))
  }
  assert.deepEqual(told({}),[20,300,1.6, 30,600,1.5, 0])
  assert.deepEqual(told({8:25}),[40,300,1.6, 60,600,1.5, 0])
  assert.deepEqual(told({7:20}),[20,150,1.6, 30,300,1.5, 0])
  assert.deepEqual(told({[DEEP.lantern]:1}),[20,300,1.66, 30,600,1.56, 0])
  assert.deepEqual(told({[DEEP.lantern]:20}),[20,300,2.88, 30,600,2.7, 0])
  assert.deepEqual(told({[DEEP.watch]:1}),[20,300,1.6, 30,600,1.5, 6])
  assert.deepEqual(told({[DEEP.watch]:10}),[20,300,1.6, 30,600,1.5, 60])
  assert.deepEqual([1,20].map(level=>relicStatText(DEEP.lantern,level)),['魔法の効果 +4%','魔法の効果 +80%'])
  assert.deepEqual([1,10].map(level=>relicStatText(DEEP.watch,level)),['魔法が再び発動する確率 +6%','魔法が再び発動する確率 +60%（最大）'])
})

test('no two relics say that they do the same', () => {
  const effects = RELICS.map(r=>r.effect)
  assert.equal(new Set(effects).size,effects.length)
})

test('the clock starts a spell again without a rest as it wears off, and the player has it back once luck runs out', () => {
  const g = at(360), casts = []
  g.emit = e=>{ if (e.type==='spell') casts.push([e.index,e.again]) }
  g.s.relics[DEEP.watch] = 1
  let luck = .059
  g.random = ()=>luck
  assert.ok(g.cast(0))
  assert.equal(g.cast(0),false)
  g.advance(19.9)
  assert.deepEqual(casts,[[0,false]])
  g.advance(.2)
  assert.deepEqual(casts,[[0,false],[0,true]])
  assert.ok(g.s.active[0]>19.8 && g.s.cooldown[0]>319.8,'the whole time again, and the rest only after it')
  assert.equal(g.cast(0),false)
  assert.deepEqual(restored({...g.s}).active,g.s.active)
  luck = .06
  g.advance(20)
  assert.equal(casts.length,2)
  assert.equal(g.s.active[0],0)
  assert.ok(Math.abs(g.s.cooldown[0]-300)<.2)
  luck = 0
  g.advance(301)
  assert.deepEqual([casts.length,g.s.cooldown[0]],[2,0],'nothing casts a spell that has had its rest')
  assert.ok(g.cast(0))
})

test('six of ten spells start again with the clock at its last level, none without it, and none while the army rests', () => {
  const share = level => {
    const g = at(360)
    g.s.relics[DEEP.watch] = level
    let again = 0
    g.emit = e=>{ again += Number(e.type==='spell' && e.again) }
    for (let i=0;i<4000;i++) {
      g.s.active = [TICK/2,0]
      g.advance(TICK)
    }
    return again/4000
  }
  assert.equal(share(0),0)
  assert.ok(Math.abs(share(1)-.06)<.015)
  assert.ok(Math.abs(share(10)-.6)<.03)
  const g = at(360)
  g.s.relics[DEEP.watch] = 10
  g.random = ()=>0
  assert.ok(g.cast(0) && g.cast(1))
  g.offline(3600)
  assert.deepEqual([g.s.active,g.s.cooldown],[[0,0],[0,0]])
})

test('a spell that an earlier version cast for a longer time still loads and runs out', () => {
  const g = at(360)
  Object.assign(g.s.relics,{[DEEP.lantern]:20})
  g.s.active = [80,120]
  g.s.cooldown = [140,240]
  const loaded = new Game(restored(g.s))
  assert.deepEqual(loaded.s.active,[80,120])
  loaded.advance(81)
  assert.equal(loaded.s.active[0],0)
  assert.ok(loaded.s.active[1]>0)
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

test('spells of any length survive a reload, but not a second more than the relics allow', () => {
  const g = at(360)
  Object.assign(g.s.relics,{8:200,7:3})
  assert.ok(g.cast(0) && g.cast(1))
  assert.deepEqual(g.s.active,[180,270])
  assert.deepEqual(restored(g.s),g.s)
  assert.deepEqual(restored({...g.s,active:[181,270]}).active,[180,270])
  assert.ok(restored({...g.s,cooldown:[g.s.cooldown[0]*2.1,0]}).cooldown[0] < g.s.cooldown[0]*2.1)
  // A relic that shortens the rest of a spell may come while that spell rests, and nobody loses a game for that.
  Object.assign(g.s.relics,{8:600,7:0})
  Object.assign(g.s,{active:[0,0],cooldown:[0,0]})
  g.cast(0)
  const lasting = [...g.s.cooldown]
  g.s.relics[7] = 1000
  assert.ok(restored(g.s).cooldown[0] < lasting[0])
})

test('eight hours pay one passive hour, two with ten finds of the bank and five with forty; temporary spells never increase either', () => {
  const s=at(52).s
  s.active=[5,5]
  const rate=garrisonRate(s)
  assert.equal(offlineReward(s,OFFLINE_CAP),Math.floor(rate*3600))
  s.relics[DEEP.bank]=1
  assert.equal(offlineReward(s,3600),Math.floor(rate*495))
  s.relics[DEEP.bank]=10
  assert.equal(offlineReward(s,OFFLINE_CAP*2),Math.floor(rate*7200))
  assert.equal(offlineReward({...s,active:[0,0]},OFFLINE_CAP),Math.floor(rate*7200))
  s.relics[DEEP.bank]=40
  assert.equal(offlineReward(s,OFFLINE_CAP),Math.floor(rate*18000))
  assert.equal(garrisonRate(s),rate)
})
