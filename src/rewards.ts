import type { ChestReward, GameEvent } from './game.ts'
import { RELICS, STAGES, STAGE_COLORS, fmt, relicFloor } from './rules.ts'
import type { Progress } from './rules.ts'
import { GEM, icon } from './sprites.ts'

// Decorative pixels belong to the picture. Replacing it cancels the entire burst, even on rapid taps.
const stars = Array.from({ length: 14 }, (_, i) => {
  const angle = 2 * Math.PI * (i + .3) / 14
  const radius = [1, .72, .9][i % 3]
  const x = (radius * Math.cos(angle)).toFixed(2), y = (radius * Math.sin(angle)).toFixed(2)
  return `<i style="--x:${x};--y:${y};--lag:${i % 5 * 22}ms"></i>`
}).join('')
const burst = `<span class="stardust" aria-hidden="true">${stars}</span>`

export type Rebirth = Extract<GameEvent, { type: 'rebirth' }>

export function runLoot(s: Progress, reward: Rebirth, unlocked: string) {
  const { stars, gems, chests, climbed } = reward
  const glow = s.glow >= 0 ? RELICS[s.glow] : null
  return `<div class="run-loot" role="status">
    <div class="run-head">
      <span class="vortex" aria-hidden="true">${burst}${icon(3)}</span>
      <div>
        <strong>${climbed ? '第' + s.tower + '塔へ！' : '転生成功！'}</strong>
        <div class="run-prizes">
          <b aria-label="転生の星 +${fmt(stars)}"><span>★</span>+${fmt(stars)}</b>
          <b aria-label="魔晶石 +${fmt(gems)}">${icon(GEM)}+${fmt(gems)}</b>
          ${chests ? `<b aria-label="宝箱 +${chests}">${icon(2)}+${chests}</b>` : ''}
        </div>
      </div>
    </div>
    ${unlocked ? `<div class="run-unlock">${unlocked}を解放！</div>` : ''}
    <div class="run-glow">${glow ? icon(glow.art) + glow.name + ' がこの周だけ2倍' : '最初に開けた秘宝の効果が2倍'}</div>
  </div>`
}

export function evolution(image: string, stage: number, quick: boolean) {
  const tint = STAGE_COLORS[Math.min(stage, STAGES)]
  return `<span class="evolve-look risen${quick ? ' quick-rise' : ''}" style="--tint:${tint}">
    ${quick ? '' : burst}${image}</span>`
}

// Only the first find of a floor-gated relic gets the full reveal. The draw itself is unchanged.
export const discovery = (item: Pick<ChestReward, 'first' | 'relic'>) => item.first && relicFloor(item.relic) > 0

// Three stepped feathers, reflected around the relic.
const wing = `<svg viewBox="0 0 24 20" shape-rendering="crispEdges" aria-hidden="true">
  <path fill="#692947" d="M0 0h3v1h2v1h3v1h3v1h5v1h5v2h3v12h-7v-1h-4v-1H9v-2H7v-2h2v-1H5v-2H3V8H2V6h1V5H1V3H0z"/>
  <path fill="#e98232" d="M1 1h2v1h2v1h3v1h3v1h5v1h5v2h2v10h-6v-1h-4v-1H9v-2h4v-2h-3v-1H5v-1H4V8H3V7h4V6H4V5H2V3H1z"/>
  <path fill="#ffcd53" d="M1 1h2v1h2v1h3v1h3v1h5v1h5v2h2v7h-4v-2h-2v-2h-2V9h-5V8H8V7H6V6H4V5H2V3H1zM4 8h3v1h3v1h4v1h2v2h-3v-1h-3v-1H6v-1H4zM10 14h6v1h2v1h-5v-1h-3z"/>
  <path fill="#fff5b7" d="M1 1h2v1h2v1h3v1h3v1h5v1h4v1h-8V6H8V5H5V4H3V3H1zM4 8h3v1H4zM7 9h3v1H7zM10 14h4v1h-4z"/>
</svg>`

export function relicCrest(index: number) {
  return `<span class="relic-crest" aria-hidden="true">${burst}${wing}${wing}${icon(RELICS[index].art, 'relic-img')}</span>`
}
