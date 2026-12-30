import type { ChestReward, GameEvent } from './game.ts'
import { DEEP, RANKS, RELICS, STAGES, STAGE_COLORS, fmt, newLife, relicBonus, relicRank } from './rules.ts'
import type { Progress } from './rules.ts'
import { amountTag } from './menu.ts'
import { GEM, icon, portrait } from './sprites.ts'

// Decorative pixels belong to the picture. Replacing it cancels the entire burst, even on rapid taps.
const stars = Array.from({ length: 14 }, (_, i) => {
  const angle = 2 * Math.PI * (i + .3) / 14
  const radius = [1, .72, .9][i % 3]
  const x = (radius * Math.cos(angle)).toFixed(2), y = (radius * Math.sin(angle)).toFixed(2)
  return `<i style="--x:${x};--y:${y};--lag:${i % 5 * 22}ms"></i>`
}).join('')
const burst = `<span class="stardust" aria-hidden="true">${stars}</span>`

// Each better find passes through the same early beats. Don't give away gold on the first tap.
const opening = [420, 850, 1350, 1900]
const waves = [320, 750, 1200].map((at, i) =>
  `<span class="charge-wave" aria-hidden="true" style="--beat:${at}ms;color:${RANKS[i + 1].color}">${stars}</span>`)

export function chargeChest(box: HTMLElement, rank: number) {
  const duration = opening[rank]
  box.style.setProperty('--open', duration + 'ms')
  box.style.setProperty('--rattles', String(rank + 1))
  box.style.setProperty('--tint', RANKS[rank].color)
  box.querySelector('.chest-box')!.insertAdjacentHTML('afterbegin', waves.slice(0, rank).join(''))
  box.classList.add('shaking')
  return duration
}

// The flame, shock waves and wings share the slime's centre, even when the prizes wrap.
const grandSparks = Array.from({ length: 28 }, (_, i) => {
  const angle = i * 2.39996 + 0.25
  const ring = i % 3
  const reach = [0.46, 0.76, 1.0][ring] + (i % 4) * 0.04
  const x = (Math.cos(angle) * reach).toFixed(3), y = (Math.sin(angle) * reach).toFixed(3)
  const lag = [0, 26, 62][ring] + (i % 4) * 14
  return `<i class="spark-r${ring}" style="--x:${x};--y:${y};--lag:${lag}ms"></i>`
}).join('')

// Glints stay clear of the picture. The second wave starts after the first shower has flown past.
const glints = `<span class="glints">${[
  [12, 32], [80, 73], [67, 9], [21, 82], [92, 42], [37, 14], [7, 64], [84, 23],
].map(([x,y], i) => `<i style="left:${x}%;top:${y}%;--lag:${i * 95}ms"></i>`).join('')}</span>`

// One rotating plate. The gems, compass points and fine ticks move together.
const seal = `<svg class="seal" viewBox="-80 -80 160 160" fill="none">
  <g stroke="currentColor" fill="none">
    <circle r="66"/><circle r="62" stroke-width="3" stroke-dasharray="1 5.087"/>
    <circle r="58"/><path d="M0-58 58 0 0 58-58 0Z M-41-41H41V41H-41Z"/>
  </g>
  ${Array.from({length:8}, (_, i) => `<g transform="rotate(${i * 45})">
    <path d="M0-79 6-66 0-53-6-66Z" fill="var(--jewel)" stroke="currentColor" stroke-width="2"/>
    <path d="M0-72 2-66 0-60-2-66Z" fill="#fffef4"/>
    <path d="M-4-64H4V-68H-4Z" transform="rotate(22.5)"/>
  </g>`).join('')}
</svg>`

export type Rebirth = Extract<GameEvent, { type: 'rebirth' }>

export function rebirthShow(s: Progress, reward: Rebirth) {
  const { gems, chests, climbed } = reward
  const glow = s.glow >= 0 ? RELICS[s.glow] : null
  // What the relics had ready for the new life.
  const gifts = [DEEP.purse, DEEP.letter, DEEP.diary].filter(i => s.relics[i]).map(i => {
    const bonus = i === DEEP.letter ? `+${newLife(s).allies.length}体` : relicBonus(i, s.relics[i])
    return `<b aria-label="${RELICS[i].effect} ${bonus}">${icon(RELICS[i].art)}<span>${amountTag(bonus)}</span></b>`
  })
  return `<div class="rebirth-backdrop" aria-hidden="true"></div>
    <div class="rebirth-card">
      <span class="rebirth-emblem" aria-hidden="true">
        <span class="rebirth-focus"></span>
        <span class="rebirth-rays"></span>
        <span class="rebirth-pillar"></span>
        ${seal}
        <span class="rebirth-ring"></span><span class="rebirth-ring second"></span>
        <span class="rebirth-sparks">${grandSparks}</span>
        ${icon(3, 'rebirth-flame')}
        <span class="rebirth-flash"></span>
        ${wings}${portrait(1)}${glints}
      </span>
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

// Four pixel feathers, mirrored at their root. The rank supplies the palette.
const wing = `<svg viewBox="0 0 34 28" shape-rendering="crispEdges">
  <path fill="var(--outline)" d="M0 0h3v2h3v2h4v2h5v1h7v1h5v1h3v2h4v16h-8v-1h-5v-1h-4v-2h-3v-2h-4v-2H8v-2H6v-2h2v-1H5v-2H3v-2H2V8h1V7H2V5H1V3H0Z"/>
  <path fill="var(--shade)" d="M1 1h2v2h3v2h4v2h5v1h7v1h5v1h3v2h3v14h-7v-1h-5v-1h-4v-2h6v-1h-6v-1h-5v-1h-2v-2H8v-1h7v-1h-4v-1H7v-1H5v-2H3V9h6V8H6V7H4V6H3V5H2V3H1Z"/>
  <path fill="var(--plume)" d="M1 1h2v2h3v2h4v2h5v1h7v1h5v1h2v2h2v7h-3v-2h-2v-2h-4v-2h-4v-1h-4v-1h-4V9H7V8H5V7H4V6H3V5H2V3H1Z
    M3 9h4v1h3v1h3v1h4v1h5v2h3v2h-4v-1h-4v-1h-4v-1H9v-1H6v-1H5v-1H3Z
    M8 16h6v1h6v1h4v1h3v2h-5v-1h-5v-1h-4v-1h-3v-1H8Z M17 22h7v1h4v1h-6v-1h-5Z"/>
  <path fill="#fffce4" d="M1 1h2v2h3v2h4v2h5v1h7v1h4v1H14V9h-4V8H7V7H5V6H3V5H2V3H1Z
    M3 9h4v1h3v1h3v1H8v-1H5v-1H3Z M8 16h6v1H8Z M17 22h5v1h-5Z"/>
</svg>`
const wings = `<span class="crest-wings">${wing}<span>${wing}</span></span>`

export function relicCrest({ relic, first }: Pick<ChestReward, 'first' | 'relic'>) {
  const rank = relicRank(relic)
  return `<span class="relic-crest" aria-hidden="true">
    ${rank >= 2 ? seal : ''}${burst}
    ${rank === 3 ? '<span class="sunburst"></span><span class="pinions">' + wings + '</span>' : ''}
    ${rank >= 2 || (rank === 1 && first) ? wings : ''}
    ${icon(RELICS[relic].art, 'relic-img')}${rank ? glints : ''}
  </span>`
}
