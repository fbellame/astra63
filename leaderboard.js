import { levels } from './levels.js'
export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('astra63.' + key)) ?? fallback
  } catch {
    return fallback
  }
}
export function save(key, data) {
  try {
    localStorage.setItem('astra63.' + key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
export const clean = (name) =>
  String(name)
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .trim()
    .slice(0, 12)
const count = (x) => Number.isSafeInteger(x) && x >= 0
const maxLandings = levels.reduce((sum, l) => sum + (l.rescue ? l.pads.length : 1), 0)
function valid(e) {
  return (
    e &&
    typeof e.name === 'string' &&
    e.name === clean(e.name) &&
    e.name.length >= 3 &&
    count(e.score) &&
    count(e.level) &&
    e.level >= 1 &&
    e.level <= levels.length &&
    count(e.perfect) &&
    e.perfect <= maxLandings &&
    count(e.date) &&
    e.date <= 8640000000000000
  )
}
export class LeaderboardProvider {
  async getTop(n = 10) {
    const data = read('top', [])
    return (Array.isArray(data) ? data : [])
      .filter(valid)
      .sort((a, b) => b.score - a.score || a.date - b.date)
      .slice(0, Math.min(n, 10))
  }
  async submit(entry) {
    const e = { ...entry, name: clean(entry.name) }
    if (!valid(e)) throw Error('Invalid entry')
    const top = await this.getTop()
    top.push(e)
    if (!save('top', top.sort((a, b) => b.score - a.score).slice(0, 10))) throw Error('Storage unavailable')
    return e
  }
}
export const board = new LeaderboardProvider()
