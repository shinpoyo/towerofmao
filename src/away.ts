import type { Game } from './game.ts'
import { timeAway } from './rules.ts'

// What the army did while the player was away.
export interface Report {
  seconds: number
  // Whether the player was away for longer than what counts.
  full: boolean
  from: number
  to: number
  gold: number
  chests: number
}

// Seconds of battle that are played at a stretch: few enough to keep the page responsive on a slow phone.
const PORTION = 5

// The game never stops. Time that goes by without it, in the background, with the page closed or while the device is
// asleep, is owed to it, and the army catches up on it many times faster than it went by.
export class Absence {
  // Up to this moment, by the clock of the device, the time of the game was played or is owed to it.
  private lived = Date.now()
  private battle = 0
  private rest = 0
  private seconds = 0
  private full = false
  private start = { floor: 0, gold: 0, chests: 0 }

  // Remembers how things stand. Whatever goes by from the given moment on belongs to this absence.
  begin({ s }: Game, since = this.lived) {
    this.lived = since
    this.battle = this.rest = this.seconds = 0
    this.full = false
    this.start = { floor: s.reached, gold: s.earned, chests: s.chests }
  }

  // The game goes on in step with the clock.
  keepUp() {
    this.lived = Date.now()
  }

  // Seconds since the game was last in step.
  get gap() {
    return (Date.now() - this.lived) / 1000
  }

  // How far the game has come, by the clock of the device. A save made now goes on from here.
  get moment() {
    return Math.round(this.lived - (this.battle + this.rest) * 1000)
  }

  elapse() {
    const { battle, rest, full } = timeAway(this.gap)
    this.battle += battle
    this.rest += rest
    this.seconds += battle + rest
    this.full ||= full
    this.keepUp()
  }

  // Plays on for about that many milliseconds. True once nothing is owed any more. Nobody sees or hears these battles.
  catchUp(game: Game, time: number) {
    const { emit } = game, end = performance.now() + time
    game.emit = () => {}
    while (this.battle > 0 && performance.now() < end) {
      const portion = Math.min(PORTION, this.battle)
      game.advance(portion)
      this.battle -= portion
    }
    // What the held floors pay while the army rests depends on how far it got.
    if (this.battle <= 0) {
      game.offline(this.rest)
      this.rest = 0
    }
    game.emit = emit
    return this.battle <= 0
  }

  report({ s }: Game): Report {
    const { seconds, full, start } = this
    return { seconds, full, from: start.floor, to: s.reached, gold: s.earned - start.gold, chests: s.chests - start.chests }
  }
}
