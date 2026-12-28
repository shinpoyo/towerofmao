const chest = document.getElementById('sky-chest')!

// Move on the game's clock, so the chest and its tap target stop together when play pauses.
export function updateSkyChest(phase: number, motion: boolean) {
  if (phase < 0) {
    if (!chest.hidden) chest.hidden = true
    return
  }
  if (chest.hidden) chest.hidden = false
  else if (!motion && chest.style.getPropertyValue('--flight') === '0.5') return
  const drift = motion ? Math.sin(phase * 12 * Math.PI) * 3 : 0
  chest.style.setProperty('--flight', motion ? phase.toFixed(4) : '0.5')
  chest.style.setProperty('--drift', drift.toFixed(1) + 'px')
}
