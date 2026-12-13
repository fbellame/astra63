import { levels } from './levels.js'
import { medal } from './score.js'
const icons = {
  play: 'M6 4L19 12 6 20Z',
  practice:
    'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  trophy: 'M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 2v5m-4 2h8',
  gear: 'M10 2h4l.5 2.5 2.2 1.3 2.5-.8 2 3.5-1.8 1.9v3.2l1.8 1.9-2 3.5-2.5-.8-2.2 1.3L14 22h-4l-.5-2.5-2.2-1.3-2.5.8-2-3.5 1.8-1.9v-3.2L2.8 8.5l2-3.5 2.5.8 2.2-1.3ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.2q-2 1.1-2 2.8m0 3v.15',
  next: 'M9 6l6 6-6 6',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M20 12H4m7-7-7 7 7 7',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  sound: 'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8m3-11q6 7 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3Zm13 0 6 6m0-6-6 6',
  pause: 'M8 5v14m8-14v14',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3',
  restart: 'M4 4v6h6m-6 0a8.5 8.5 0 1 1 1 7',
  quit: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
}
export const icon = (k) =>
  `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.85" fill="${k === 'play' ? 'currentColor' : 'none'}"><path d="${icons[k]}"/></svg>`
export const ui = document.querySelector('#ui')
export const button = (key, text, k, primary = false) =>
  `<button data-do="${key}" class="row ${primary ? 'primary' : ''}">${icon(k)}${text}${icon(primary ? 'arrow' : 'next')}</button>`
export const square = (key, title, k) =>
  `<button class="square" title="${title}" aria-label="${title}" data-do="${key}">${icon(k)}</button>`
const glyphs = {
  A: 'M0 70 32 0H60L92 70H68L63 58H29L24 70ZM36 41H56L46 17Z',
  S: 'M5 70V52H56V44H16L5 33V11L16 0H75V18H26V26H66L77 37V59L66 70Z',
  T: 'M0 0H78V19H50V70H28V19H0Z',
  R: 'M4 0H69L80 11V36L68 47L84 70H58L44 49H26V70H4ZM26 18V32H58V18Z',
  O: 'M17 0H72L85 13V57L72 70H17L4 57V13ZM26 19V51H63V19Z',
  L: 'M4 0H26V51H72V70H4Z',
  N: 'M4 0H28L62 39V0H83V70H59L25 31V70H4Z',
  D: 'M4 0H66L84 18V52L66 70H4ZM26 19V51H55L62 44V26L55 19Z',
  E: 'M4 0H75V17H26V27H68V43H26V53H75V70H4Z',
}
function word(str, widths, y, s, fill) {
  let x = 0
  return (
    `<g transform="translate(28 ${y}) skewX(-11) scale(${s} 1)" fill="${fill}" fill-rule="evenodd">` +
    [...str]
      .map((k, i) => {
        const path = `<path transform="translate(${x} 0)" d="${glyphs[k]}"/>`
        x += widths[i]
        return path
      })
      .join('') +
    '</g>'
  )
}
export function home(prefs) {
  ui.innerHTML = `<header><div class="brand"><svg viewBox="0 0 48 40" width="46" fill="currentColor"><path d="M6 36 23 3h5l15 33-17-10 3-5-4-9-9 19Z"/><path fill="#ff6625" d="M0 34Q29 23 46 5 37 21 0 38Z"/></svg>ASTRA<b>63</b></div>
  <div class="actions">${square('mute', 'Toggle sound (M)', prefs.muted ? 'mute' : 'sound')}${square('full', 'Toggle fullscreen', 'full')}</div></header>
  <section id="menu"><h1 aria-label="Astro Lander"><svg viewBox="0 0 540 157" width="100%" style="overflow:visible">
  ${word('ASTRO', [96, 85, 83, 88], 0, 1.17, '#f6f8ff')}
  ${word('LANDER', [78, 96, 90, 92, 80], 80, 1, '#ff6728')}</svg></h1>
  <nav>${button('campaign', 'Start Campaign', 'play', true)}${button('practice', 'Practice', 'practice')}${button('board', 'Leaderboard', 'trophy')}${button('settings', 'Settings', 'gear')}${button('help', 'How to Play', 'help')}</nav></section>
  <footer><span><i></i>System online</span><span>V1.0.0 <b>///</b></span></footer>`
}
export const fmt = (n) => n.toLocaleString('en-US')
export function panel(title, html, tag = 'Astra 63', back = true) {
  ui.innerHTML = `<section class="panel">${back ? square('back', 'Back', 'back') : ''}<div class="tag">${tag}</div><h2>${title}</h2>${html}</section>`
}
export function practice(records, unlocked) {
  panel(
    'Practice',
    `<div class="grid">${levels
      .map((l, i) => {
        const val = records[i] || 0,
          m = medal(l, val)
        return `<button class="level" data-do="fly${i}" ${unlocked < i ? 'disabled' : ''}><b>${String(i + 1).padStart(2, '0')}</b><span>${l.name}<small class="${m}">${unlocked < i ? 'Locked' : m + ' ' + (val ? fmt(val) + ' pts' : 'No record')}</small></span>${icon(unlocked < i ? 'lock' : 'next')}</button>`
      })
      .join('')}</div>`,
    'Select a mission',
  )
}
export function settings(p) {
  const range = (name, label, min, max) =>
    `<label>${label}<output>${Math.round(p[name] * 100)}%</output><input type="range" min="${min}" max="${max}" step=".05" value="${p[name]}" name="${name}"></label>`
  const check = (name, label) =>
    `<label>${label}<input type="checkbox" name="${name}" ${p[name] ? 'checked' : ''}></label>`
  panel(
    'Settings',
    range('volume', 'Volume', 0, 1) +
      range('sensitivity', 'Sensitivity', 0.4, 2) +
      check('invertX', 'Invert roll') +
      check('invertY', 'Invert pitch') +
      check('wasd', 'Use W for forward tilt') +
      check('assist', 'Stability assist (−20% score)') +
      `<label>Graphics quality<select name="quality">${['Low', 'Medium', 'High'].map((q) => `<option ${q === p.quality ? 'selected' : ''}>${q}</option>`).join('')}</select></label>` +
      button('back', 'Done', 'gear', true),
  )
}
export function help() {
  panel(
    'How to play',
    `<p>Land all four feet inside the lit pad. In <strong>Practice</strong>, stay below 4 m/s down, 2.5 m/s sideways and 18° tilt. In <strong>Campaign</strong>, stay below 2 m/s, 1 m/s and 10°. Europa has tighter drift limits.</p><p>Read <strong>Descent</strong> on the left and <strong>Drift</strong> on the right of the pad. The drift arrow shows where you’re moving relative to the pad. Green means safe, orange means damage (−300 points), red means crash. A flashing EXPLOSION warning signals a destructive hit. Blue means off pad.</p>
 <p>Tap thrust to slow your fall. Tilt, then burn to move. Tilt the other way and burn to brake. Straighten before contact. Try stability assist in Settings for automatic leveling and braking while thrusting.</p>
 <div class="rules">${[
   ['Thrust', 'Space / W · RT / A'],
   ['Pitch & roll', 'Arrows / ZQSD · Left stick'],
   ['Yaw', 'J / L · Right stick'],
   ['Camera', 'Tap a view · 1 / 2 / 3 · C / Y'],
   ['Zoom', 'Wheel · − / + · LB / RB'],
   ['Orbit camera', 'Drag to rotate'],
   ['Pause / retry', 'P / R · Start / X'],
   ['Mute', 'M'],
 ]
   .map(([k, v]) => `<label>${k}<strong>${v}</strong></label>`)
   .join('')}</div>
 <p>WASD tilt is available in Settings. The radar shows nearby pads and your drift. Green crystals grant 200 points and 8 fuel. Score perfect landings within 10% of the center at under 0.5 m/s to build a combo. Earn an extra life every 25,000 points.</p>`,
  )
}
export function leaderboard(entries, date) {
  panel(
    'Leaderboard',
    entries.length
      ? `<table><thead><tr><th>#</th><th>Pilot</th><th>Score</th><th>Level</th><th>Perfect</th><th>Date</th></tr></thead><tbody>${entries.map((e, i) => `<tr class="${e.date === date ? 'highlight' : ''}"><td>${i + 1}</td><td>${e.name}</td><td>${fmt(e.score)}</td><td>${e.level}</td><td>${e.perfect}</td><td>${new Date(e.date).toISOString().slice(0, 10)}</td></tr>`).join('')}</tbody></table>`
      : '<p>No flights recorded yet. Complete a campaign run to claim the first spot.</p>',
    'Campaign · Local top 10',
  )
}
