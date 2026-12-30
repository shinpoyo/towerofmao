import type { Game } from './game.ts'
import { OFFLINE_CAP } from './rules.ts'

// What an absence has brought.
export interface Report {
  seconds: number
  // Whether the player was away for longer than what counts.
  full: boolean
  gold: number
}

// The army climbs only while the game is on the screen. In the background, with the page closed or while the device is
// asleep it rests where it stands, and the floors that it holds pay a little for that time.
export class Absence {
  // Up to this moment, by the clock of the device, the game was played or paid for. A save made now goes on from here.
  moment = Date.now()

  // The game goes on in step with the clock.
  keepUp() {
    this.moment = Date.now()
  }

  // Seconds since the game was last in step.
  get gap() {
    return (Date.now() - this.moment) / 1000
  }

  // Pays for the time since then.
  settle(game: Game): Report {
    const { gap } = this, seconds = Math.max(0, Math.min(OFFLINE_CAP, gap))
    this.keepUp()
    return { seconds, full: gap > OFFLINE_CAP, gold: game.offline(seconds) }
  }
}
