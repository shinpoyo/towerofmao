import type { ChestReward, GameEvent } from './game.ts'
import { DEEP, RELICS, STAGES, STAGE_COLORS, fmt, relicBonus, relicFloor } from './rules.ts'
import type { Progress } from './rules.ts'
import { amountTag } from './menu.ts'
import { GEM, icon } from './sprites.ts'

// Decorative pixels belong to the picture. Replacing it cancels the entire burst, even on rapid taps.
const stars = Array.from({ length: 14 }, (_, i) => {
  const angle = 2 * Math.PI * (i + .3) / 14
  const radius = [1, .72, .9][i % 3]
  const x = (radius * Math.cos(angle)).toFixed(2), y = (radius * Math.sin(angle)).toFixed(2)
  return `<i style="--x:${x};--y:${y};--lag:${i % 5 * 22}ms"></i>`
}).join('')
const burst = `<span class="stardust" aria-hidden="true">${stars}</span>`

// Full-screen pixel stardust radiates in three staggered rings with non-uniform timing.
const grandSparks = Array.from({ length: 28 }, (_, i) => {
  const angle = i * 2.39996 + 0.25
  const ring = i % 3
  const reach = [0.46, 0.76, 1.0][ring] + (i % 4) * 0.04
  const x = (Math.cos(angle) * reach).toFixed(3), y = (Math.sin(angle) * reach).toFixed(3)
  const lag = [0, 26, 62][ring] + (i % 4) * 14
  return `<i class="spark-r${ring}" style="--x:${x};--y:${y};--lag:${lag}ms"></i>`
}).join('')

export type Rebirth = Extract<GameEvent, { type: 'rebirth' }>

export function rebirthShow(s: Progress, reward: Rebirth) {
  const { gems, chests, climbed } = reward
  const glow = s.glow >= 0 ? RELICS[s.glow] : null
  // What the relics had ready for the new life.
  const gifts = [DEEP.purse, DEEP.letter, DEEP.diary].filter(i => s.relics[i]).map(i => {
    const bonus = relicBonus(i, s.relics[i])
    return `<b aria-label="${RELICS[i].effect} ${bonus}">${icon(RELICS[i].art)}<span>${amountTag(bonus)}</span></b>`
  })
  return `<div class="rebirth-backdrop" aria-hidden="true"></div>
    <div class="rebirth-rays" aria-hidden="true"></div>
    <div class="rebirth-pillar" aria-hidden="true"></div>
    <div class="rebirth-flash" aria-hidden="true"></div>
    <div class="rebirth-ring" aria-hidden="true"></div>
    <div class="rebirth-ring second" aria-hidden="true"></div>
    <span class="rebirth-sparks" aria-hidden="true">${grandSparks}</span>
    <div class="rebirth-card">
      <span class="rebirth-emblem" aria-hidden="true">${icon(3)}</span>
      <strong class="rebirth-title">${climbed ? '第' + s.tower + '塔へ！' : '転生成功！'}</strong>
      <div class="run-prizes">
        <b aria-label="魔晶石 +${fmt(gems)}">${icon(GEM)}+${fmt(gems)}</b>
        ${chests ? `<b aria-label="宝箱 +${chests}">${icon(2)}+${chests}</b>` : ''}
      </div>
      ${gifts.length ? `<div class="run-gifts">${gifts.join('')}</div>` : ''}
      <div class="run-glow">${glow ? icon(glow.art) + '<span>' + glow.name + ' がこの周だけ2倍</span>' : '<span>最初に開けた秘宝の効果が2倍</span>'}</div>
      <span class="rebirth-hint">タップで閉じる</span>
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
