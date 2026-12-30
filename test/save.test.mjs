import assert from 'node:assert/strict'
import test from 'node:test'
import { RAID_LAPS, UNITS, enemyLife, freshGame, frontierLife, opponentLife } from '../src/rules.ts'
import { SAVE_COPY, SAVE_ID, Saves, decode, encode, newOptions } from '../src/save.ts'

const PREVIOUS = SAVE_ID + '.previous', KEPT = SAVE_ID + '.kept'

// The storage of a browser. All its windows share it.
function shelf(records = {}) {
  const map = new Map(Object.entries(records))
  const storage = {
    getItem: key => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value) }, removeItem: key => { map.delete(key) },
  }
  return { map, open: () => new Saves(() => storage) }
}

// A record that has been played for so many seconds.
const played = (seconds, changes = {}) => encode({ ...freshGame(9), started: true, seconds, ...changes }, newOptions(), 1000)
// The same from a version that is still to come.
const later = (seconds, changes = {}) => played(seconds, { version: 3, ...changes })
const seconds = found => found.snap?.s.seconds

test('every record is there three times: twice as it is, once as it was before', () => {
  const { map, open } = shelf(), saves = open()
  assert.deepEqual(saves.load(), { snap: null, lost: null, moved: false })
  for (const n of [10, 20, 30]) assert.equal(saves.write(played(n)), true)
  assert.deepEqual([...map], [[SAVE_ID, played(30)], [SAVE_COPY, played(30)], [PREVIOUS, played(20)]])
  assert.equal(seconds(open().load()), 30)
  // Damaged records cost no more than the last few seconds, and no question.
  map.set(SAVE_ID, '{')
  assert.deepEqual([seconds(open().load()), open().load().lost], [30, null])
  map.set(SAVE_COPY, 'x')
  assert.deepEqual([seconds(open().load()), open().load().lost], [20, null])
})

test('a record that cannot be read is told of, kept, and comes back with a version that reads it', () => {
  const records = { [SAVE_ID]: later(900), [SAVE_COPY]: later(900), [PREVIOUS]: played(400) }
  const { map, open } = shelf(records), saves = open()
  const { snap, lost } = saves.load()
  assert.deepEqual([snap.s.seconds, lost], [400, later(900)])
  assert.deepEqual(Object.fromEntries(map), records, 'looking changes nothing')
  // The player goes on with the older one.
  for (const n of [401, 402, 403]) assert.equal(saves.write(played(n)), true)
  assert.deepEqual([map.get(SAVE_ID), map.get(SAVE_COPY), map.get(PREVIOUS)], [played(403), played(403), played(402)])
  assert.equal(map.get(KEPT), later(900))
  assert.deepEqual([seconds(open().load()), open().load().lost], [403, null], 'the question comes only once')
  // From here on the kept record can be read.
  map.set(KEPT, played(900))
  const next = open()
  assert.equal(seconds(next.load()), 900)
  next.write(played(901))
  assert.equal(map.has(KEPT), false)
  assert.equal(seconds(open().load()), 901)
})

test('without anything to read the player is told, and the longest of the records that nobody can read stays', () => {
  for (const raw of ['{', '{}', 'null', later(0), later(70)]) {
    const { map, open } = shelf({ [SAVE_ID]: raw }), saves = open()
    assert.deepEqual(saves.load(), { snap: null, lost: raw, moved: false })
    saves.write(played(5))
    assert.equal(map.get(KEPT), raw)
    // The game may leave some of its own as well. They never take the place of a longer one.
    for (const other of [later(60), later(80), later(75)]) {
      map.set(SAVE_ID, other)
      saves.write(played(5))
    }
    assert.equal(map.get(KEPT), later(80))
  }
  const { map, open } = shelf({ [SAVE_ID]: later(50), [SAVE_COPY]: later(90), [KEPT]: later(20) }), saves = open()
  assert.equal(saves.load().snap, null)
  saves.write(played(5))
  assert.equal(map.get(KEPT), later(90))
})

test('a kept record that can be read gives way to a longer game', () => {
  const { map, open } = shelf({ [SAVE_ID]: played(500), [SAVE_COPY]: played(500), [KEPT]: played(300) }), saves = open()
  assert.equal(seconds(saves.load()), 500)
  saves.write(played(501))
  assert.equal(map.has(KEPT), false)
})

test('whichever window wrote last plays on, and the other writes nothing before it has read that', () => {
  const { map, open } = shelf(), first = open(), second = open()
  first.load()
  first.write(played(100))
  assert.equal(second.load().snap.s.seconds, 100)
  assert.equal(first.write(played(105)), true, 'reading alone takes nothing away')
  assert.equal(second.write(played(101)), false)
  assert.equal(second.load().moved, true)
  second.write(played(106))
  assert.equal(first.write(played(110)), false)
  assert.equal(map.get(SAVE_ID), played(106))
  // Even a game that has been played for less, such as one that was read from a file there.
  second.write(played(50))
  const found = first.load()
  assert.deepEqual([found.snap.s.seconds, found.moved], [50, true])
  assert.equal(first.write(played(51)), true)
  assert.equal(first.load().moved, false, 'its own record is no news')
  map.clear()
  assert.equal(first.write(played(52)), true, 'neither is a browser that has forgotten everything')
})

test('a tab that still runs a version without the copy cannot set the game back', () => {
  const { map, open } = shelf(), saves = open()
  saves.load()
  saves.write(played(5000))
  // It could not read that record and has put its own old one into both places that it knows.
  map.set(SAVE_ID, played(700))
  map.set(PREVIOUS, played(700))
  assert.equal(seconds(open().load()), 5000)
  assert.deepEqual([seconds(saves.load()), saves.load().moved], [5000, false])
  saves.write(played(5001))
  assert.equal(map.get(SAVE_ID), played(5001))
  // It could read the record and has played on.
  map.set(SAVE_ID, played(5200))
  assert.deepEqual([seconds(saves.load()), saves.load().moved], [5200, false])
})

test('a window of a later version has gone on with a record that cannot be read here', () => {
  const { map, open } = shelf(), saves = open()
  saves.load()
  saves.write(played(100))
  for (const [key, raw] of [[PREVIOUS, played(100)], [SAVE_ID, later(130)], [SAVE_COPY, later(130)]]) map.set(key, raw)
  assert.equal(saves.write(played(101)), false)
  const { lost, moved } = saves.load()
  assert.deepEqual([lost, moved], [later(130), true])
})

test('blocked storage throws, and a full one keeps what it has', () => {
  const blocked = new Saves(() => { throw Error('denied') })
  assert.throws(() => blocked.load(), /denied/)
  assert.throws(() => blocked.write(played(1)), /denied/)
  const map = new Map([[SAVE_ID, later(900)], [SAVE_COPY, later(900)]])
  const full = new Saves(() => ({ getItem: key => map.get(key) ?? null, setItem() { throw Error('full') } }))
  full.load()
  assert.throws(() => full.write(played(1)), /full/)
  assert.equal(map.get(SAVE_ID), later(900), 'nothing is replaced before the old record is safe')
})

test('what passes by itself is brought back into range instead of costing the save', () => {
  const s = { ...freshGame(9), started: true, floor: 49, reached: 50, best: 49, woundHp: 900, woundTime: 12 }
  s.hp = opponentLife(s)
  const back = changes => decode(encode({ ...s, ...changes }, newOptions()))?.s
  assert.deepEqual(back(), s)
  // Enemies were stronger, or spells lasted longer, when this was saved.
  assert.equal(back({ hp: s.hp * 40 }).hp, s.hp)
  assert.equal(back({ woundHp: enemyLife(50) * 40 }).woundHp, frontierLife(s))
  assert.deepEqual(back({ active: [500, 0] }).active, [80, 0])
  assert.deepEqual(back({ cooldown: [5000, 5000] }).cooldown, [640, 1260])
  const raid = { ...s, laps: RAID_LAPS }
  assert.equal(back({ laps: RAID_LAPS, hp: 1e30 }).hp, opponentLife(raid))
  for (const broken of [{ hp: 0 }, { hp: -1 }, { hp: null }, { hp: '9' }, { woundHp: -1 }, { active: [1] }, { active: [-1, 0] }, { cooldown: [null, 0] }, { cooldown: undefined }]) {
    assert.equal(back(broken), undefined, JSON.stringify(broken))
  }
  // What the player has built up is never cut down.
  assert.equal(back({ levels: UNITS.map(() => 1e6) }), undefined)
})

test('levels that were bought under later rules are not converted by earlier ones', () => {
  const record = JSON.parse(played(10))
  assert.ok(decode(JSON.stringify(record)))
  assert.equal(decode(JSON.stringify({ ...record, prices: record.prices + 1 })), null)
})

// An open tab of an earlier version drops a field that it does not know when it saves. With a higher version it leaves the
// record alone and loads the page anew instead.
test('a new field in the save comes with a new version', () => {
  const s = freshGame()
  assert.deepEqual([s.version, Object.keys(s).sort().join(' ')], [2, 'active autoTrain best blessings bossSeconds called chests cooldown daily day earned evolved familiar floor '
    + 'gems gilded glow goal gold golden hp kills laps levels magic met morale news pals raids reached rebirths relics seconds seed sent skies skyClaim slain started '
    + 'summit summons tally target tower trophies version woundHp woundTime'])
})
