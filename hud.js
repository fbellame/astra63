import { ui, square, fmt } from './ui.js'
import { target, PLUME } from './terrain.js'
import { padAssessment, clamp } from './physics.js'
import { mode, padProjection } from './view.js'
const id = (k) => document.getElementById(k)
const metric = (title, k, unit) => `<div><small>${title}</small><b id="${k}"></b> ${unit}</div>`
const colors = ['#50ffb0', '#ff9a32', '#ff505c']
const readout = (k, label) => `<div class="readout" id="${k}">
  <div class="axis-label"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V3M4 11l8-8 8 8"/></svg><span>${label}</span></div>
  <div><b id="${k}Value"></b> <em>m/s</em></div>
  <div class="rail"><i></i></div>
</div>`
export function instruments(w, run) {
  ui.innerHTML = `<div id="hud">
  <div class="left top"><small>${run.practice ? 'Practice' : 'Mission ' + String(run.index + 1).padStart(2, '0')} · ${w.level.body}</small><h3>${w.level.name}</h3><span id="time"></span></div>
  <div class="right top"><div><small>${run.practice ? 'Practice' : 'Lives ' + run.lives} · ×${[1, 1.25, 1.5, 2][Math.min(3, run.streak)]} combo</small><h3>${fmt(run.total).padStart(6, '0')}</h3></div>${square('pause', 'Pause (P)', 'pause')}</div>
  <div id="views" role="group" aria-label="Camera controls">
    <button data-do="far" title="Zoom out (−)" aria-label="Zoom out">−</button>
    ${['Chase', 'Cockpit', 'Orbit'].map((label, i) => `<button data-do="view${i}" title="${label} (${i + 1})">${label}</button>`).join('')}
    <button data-do="near" title="Zoom in (+)" aria-label="Zoom in">+</button>
  </div>
  <div class="deck left">${metric('Altitude', 'alt', 'm')}<div id="horizon"><div id="bank"></div></div><b id="tilt"></b>${metric('Fuel', 'fuel', '%')}<div class="meter"><div id="bar"></div></div></div>
  <div class="deck right"><canvas id="radar" width="280" height="280"></canvas><div><span id="heading">↑</span> <span id="pad"></span></div><div id="offset"></div><small id="camera"></small></div>
  <div id="approach">
    ${readout('vs', 'Descent')}
    ${readout('hs', 'Drift')}
    <div id="guide"><strong id="outcome"></strong><strong id="advice"></strong></div>
  </div>
  <div id="touch"><div><button data-key="ArrowLeft">◀</button><button data-key="ArrowUp">▲</button><button data-key="ArrowDown">▼</button><button data-key="ArrowRight">▶</button></div><button data-key="Space">Thrust</button></div></div>`
}
export const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
function drawRadar(w) {
  const c = id('radar').getContext('2d'),
    s = w.s,
    y = s.yaw
  c.setTransform(2, 0, 0, 2, 140, 140)
  c.clearRect(-70, -70, 140, 140)
  function circle(x, z, r, color, fill = false) {
    c.beginPath()
    c.arc(x, z, r, 0, 2 * Math.PI)
    c.strokeStyle = color
    c.stroke()
    if (fill) {
      c.fillStyle = color + '35'
      c.fill()
    }
  }
  circle(0, 0, 67, '#425c72')
  circle(0, 0, 34, '#263953')
  c.save()
  c.rotate(y)
  const scale = clamp(54 / (w.approach.v.offset + 6), 1.5, 5)
  for (const p of w.pads) {
    const x = (p.x - s.x) * scale,
      z = (p.z - s.z) * scale
    circle(x, z, p.r * scale, p === w.approach.p ? w.approach.color : p.active ? '#67ebff' : '#647384', true)
    c.fillStyle = 'white'
    c.font = 'bold 11px Arial'
    c.textAlign = 'center'
    c.fillText('×' + p.m, x, z - 5)
  }
  for (const g of w.gems) if (!g.taken) circle((g.x - s.x) * scale, (g.z - s.z) * scale, 4, '#53ffbd', true)
  if (w.level.lava) {
    // Plumes, volcanoes, bombs in flight and where they will land, clipped to the scope.
    const at = (x, z) => [(x - s.x) * scale, (z - s.z) * scale]
    c.save()
    c.beginPath()
    c.arc(0, 0, 67, 0, 2 * Math.PI)
    c.clip()
    c.setLineDash([3, 3])
    for (const v of w.vents) circle(...at(v.x, v.z), PLUME.R * scale, '#9fd2ff', true)
    c.setLineDash([])
    c.fillStyle = '#ff6a2b'
    for (const [x, z] of w.level.volcanoes.map(([a, b]) => at(a, b))) {
      c.beginPath()
      c.moveTo(x, z - 6)
      c.lineTo(x + 6, z + 5)
      c.lineTo(x - 6, z + 5)
      c.fill()
    }
    for (const o of w.obstacles) {
      if (!o.live) continue
      circle(...at(o.tx, o.tz), Math.max(3, 2.4 * scale), '#ff4f3a')
      circle(...at(o.x, o.z), 3, '#ffb347', true)
    }
    c.restore()
  }
  const p = w.approach.p
  c.strokeStyle = colors[w.approach.horizontal]
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo((s.vx - p.vx) * 16, (s.vz - p.vz) * 16)
  c.stroke()
  c.restore()
  c.fillStyle = 'white'
  c.beginPath()
  c.moveTo(0, -5)
  c.lineTo(4, 4)
  c.lineTo(0, 2)
  c.lineTo(-4, 4)
  c.fill()
}
export function braking(w) {
  const { s, alt, level: l } = w
  const stop =
    Math.max(0, -s.vy) ** 2 /
    (2 * Math.max(0.1, l.power * Math.cos((s.tilt * Math.PI) / 180) - l.g + w.air.lift))
  // Hold the cue through a braking burn so small throttle changes cannot flicker it.
  if (s.vy >= (w.practice ? -2.4 : -1.05)) w.brake = false
  else if (s.vy < (w.practice ? -3.25 : -1.56) && alt < stop + Math.abs(s.vy) * 0.68 + 0.54) w.brake = true
  return w.brake
}
// A fixed-width green / amber / red tape makes the remaining margin legible
// even when the speed limits change between missions.
function readSpeed(k, value, band, [clean, max]) {
  const gauge = id(k)
  const position =
    band === 0
      ? (value / clean) * 0.5
      : band === 1
        ? 0.5 + (0.3 * (value - clean)) / (max - clean)
        : 0.8 + 0.2 * clamp(value / max - 1)
  gauge.style.setProperty('--signal', colors[band])
  gauge.classList.toggle('wide', value >= 9.995)
  gauge.style.setProperty('--position', position * 100 + '%')
  id(k + 'Value').textContent = value.toFixed(2)
}
export function positionApproach(w) {
  const { p, v } = w.approach
  const { x, y, bearing } = padProjection(p, w.s)
  const hud = id('approach')
  // Leave the pad center unobstructed. Keep both speeds visible if the target
  // is at the edge of the frame or behind the vehicle.
  const room = Math.max(
    0,
    Math.min(innerWidth * 0.46 - 190 - Math.min(328, innerHeight * 0.34), innerHeight * 0.075),
  )
  const dx = clamp((x - 0.5) * innerWidth, -room, room)
  const dy =
    clamp(y, mode === 2 ? 0.55 : 0.44, innerHeight < 500 ? 0.55 : innerWidth < 730 ? 0.575 : 0.64) *
    innerHeight
  hud.style.transform = `translate3d(${innerWidth / 2 + dx}px,${dy}px,0)`
  const arrow = id('hs').querySelector('svg')
  arrow.style.transform = `rotate(${bearing}rad)`
  arrow.style.visibility = v.horizontal < 0.02 ? 'hidden' : 'visible'
}

function approach(w, p) {
  const s = w.s,
    cue = padAssessment(w, p)
  w.approach = cue
  const { v, band, aligned, explosive } = cue
  const off = !aligned && band === 0
  cue.color = off ? '#6adfff' : colors[band]
  readSpeed('vs', v.vertical, cue.vertical, w.limits.vertical)
  readSpeed('hs', v.horizontal, cue.horizontal, w.limits.horizontal)
  id('vs').querySelector('span').textContent = s.vy > 0 ? 'Climb' : 'Descent'
  id('vs').querySelector('svg').style.transform = s.vy > 0 ? '' : 'rotate(180deg)'
  id('tilt').textContent = s.tilt.toFixed(1) + '° TILT'
  id('tilt').style.color = colors[cue.tilt]
  id('outcome').textContent = explosive
    ? '⚠ Explosion'
    : band === 2
      ? '✕ Crash'
      : band === 1
        ? '! Damage'
        : off
          ? '◎ Off pad'
          : '✓ Safe'
  id('approach').style.setProperty('--risk', cue.color)
  id('approach').classList.toggle('critical', explosive)
  return cue
}
export function update(w, msg, assisted) {
  const { level: l, s, alt } = w,
    p = target(w),
    cue = approach(w, p)
  const fuel = s.fuel / l.fuel
  const set = (k, val, x = 0) => {
    id(k).textContent = val
    id(k).style.color = x > 1.33 ? '#ff6154' : x >= 1 ? '#ffb545' : x === 0 ? 'white' : '#65ffc5'
  }
  set('time', clock(w.time) + ' / ' + clock(l.par) + (assisted ? ' · ASSIST' : ''))
  set('alt', Math.max(0, alt).toFixed(1))
  set('fuel', Math.ceil(fuel * 100), fuel < 0.2 ? 2 : fuel < 0.35 ? 1 : 0)
  id('bar').style.width = fuel * 100 + '%'
  id('bar').style.background = fuel < 0.2 ? '#ff5644' : '#ff802a'
  id('bank').style.transform = `rotate(${s.roll}rad) translateY(${clamp(s.pitch * 55, -30, 30)}px)`
  set('pad', l.rescue ? (w.leg === 3 ? 'BASE ×2' : 'RESCUE ' + (w.leg + 1) + ' ×1') : 'PAD ×' + p.m)
  id('heading').style.transform = 'rotate(' + (Math.atan2(p.x - s.x, s.z - p.z) + s.yaw) + 'rad)'
  id('heading').style.visibility = cue.v.offset < 0.3 ? 'hidden' : 'visible'
  set('offset', cue.v.offset.toFixed(1) + ' m away')
  id('hud').classList.toggle('cockpit', mode === 1)
  const tab = id('views').children[mode + 1]
  if (tab.getAttribute('aria-pressed') !== 'true') {
    for (const b of id('views').querySelectorAll('[data-do^=view]'))
      b.setAttribute('aria-pressed', String(tab === b))
    id('camera').textContent = ['Third person', 'Landing cam', 'Drag to orbit'][mode]
  }
  const warn = braking(w) && fuel > 0
  const bomb = l.lava && w.obstacles.some((o) => o.live && Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z) < 9)
  let advice = ''
  if (fuel === 0) advice = 'Fuel empty'
  else if (warn) advice = 'Hold thrust'
  else if (bomb) advice = 'Lava bomb · Move away'
  else if (cue.tilt) advice = 'Level out'
  else if (cue.horizontal) advice = 'Brake drift'
  else if (msg) advice = msg
  else if (l.g === 0 && s.vy >= 0) advice = 'Invert to descend'
  else if (cue.vertical && s.vy > 0) advice = 'Release thrust'
  else if (cue.vertical) advice = 'Prepare to burn'
  else if (!cue.aligned) advice = l.lava && w.air.lift > 0.3 ? 'Gas plume · Lift' : 'Align with pad'
  else if (fuel < 0.2) advice = 'Low fuel'
  else if (l.tutorial && s.vy > -0.25) advice = 'Release thrust'
  else if (l.tutorial && alt > 7) advice = 'Coast'
  id('advice').textContent = advice
  // toggle() flips the class when its force is undefined, so always pass a boolean.
  id('advice').classList.toggle('burn', !!(warn || bomb))
  drawRadar(w)
}
