import { clamp } from './physics.js'
export function score(w, hit, streak, assisted) {
  const { s, level: l, time, bonus } = w
  const accuracy = clamp(1 - hit.offset / hit.p.r)
  const perfect = accuracy > 0.9 && hit.vertical < 0.5 && !s.damage
  const combo = [1, 1.25, 1.5, 2][Math.min(3, streak)]
  const parts = {
    Landing: 1000,
    Precision: Math.round(500 * accuracy),
    Softness: Math.round(500 * clamp(1 - hit.vertical / 2)),
    Fuel: Math.round(2 * s.fuel),
    Time: Math.round(500 * clamp(1 - time / (2 * l.par))),
    Crystals: bonus,
  }
  const raw = Object.values(parts).reduce((a, b) => a + b) * hit.p.m * combo
  const total = Math.round((raw - (s.damage ? 300 : 0)) * (assisted ? 0.8 : 1))
  const quality = parts.Precision + parts.Softness - (s.damage ? 300 : 0)
  return {
    total,
    parts,
    combo,
    m: hit.p.m,
    damage: s.damage,
    assisted,
    perfect,
    grade: perfect ? 'S' : quality >= 700 ? 'A' : quality >= 450 ? 'B' : 'C',
  }
}
export const medal = (l, n) => ['', 'Bronze', 'Silver', 'Gold'][l.medals.filter((m) => n >= m).length]
export const livesEarned = (before, after) => Math.floor(after / 25000) - Math.floor(before / 25000)
