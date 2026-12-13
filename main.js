import { levels } from './levels.js'
import { DT, craft, HEIGHT, clamp } from './physics.js'
import { flight, tick } from './terrain.js'
import { score, livesEarned, medal } from './score.js'
import { board, clean, read, save } from './leaderboard.js'
import { enable, sound, audio, impactSound } from './audio.js'
import { setup, render, resize, changeCamera, adjustZoom, mode } from './view.js'
import { instruments, update, braking, clock, positionApproach } from './hud.js'
import { ui, icon, home, practice, panel, settings, leaderboard, help, button, fmt } from './ui.js'

const prefs = {
  volume: 0.52,
  muted: false,
  quality: 'Medium',
  sensitivity: 1,
  assist: false,
  invertX: false,
  invertY: false,
  wasd: false,
  ...read('settings', {}),
}
const records = read('records', {}),
  keys = new Set()
let unlocked = read('unlocked', 0),
  state = '',
  run,
  w,
  menu = false,
  hit = null,
  acc = 0,
  elapsed = 0,
  previous = 0
let assisted,
  toast = '',
  until = 0,
  levelPoints,
  rows,
  paused = false,
  highlight
const flash = document.querySelector('#flash')
function switchTo(name, style = 'dialog') {
  state = name
  document.body.className = style
  keys.clear()
  acc = 0
  flash.style.opacity = 0
}
function message(text, seconds = 1.4) {
  toast = text
  until = w.time + seconds
}
function mainMenu() {
  if (!menu) {
    menu = true
    hit = null
    w = flight(levels[0])
    setup(w, true)
  }
  paused = false
  switchTo('home', 'home')
  home(prefs)
}
function begin(index, practice) {
  run = { index, practice, total: 0, streak: 0, perfect: 0, lives: 3 }
  load()
}
function load() {
  menu = false
  paused = false
  hit = null
  until = 0
  w = flight(levels[run.index], run.practice)
  w.alt = w.s.y - HEIGHT - 0.26
  setup(w)
  assisted = prefs.assist
  rows = []
  levelPoints = 0
  const l = w.level
  switchTo('brief')
  panel(
    l.name,
    `<p>${l.brief.replace('0.35 m/s', w.limits.horizontal[0] + ' m/s')}</p><label>Gravity <strong>${l.g} m/s²</strong></label><label>Fuel <strong>${l.fuel} units</strong></label><label>Par time <strong>${clock(l.par)}</strong></label>
 <p>Clean landing &nbsp;·&nbsp; Below <strong>${w.limits.vertical[0]} m/s</strong> down, <strong>${w.limits.horizontal[0]} m/s</strong> sideways and <strong>${w.limits.tilt[0]}°</strong> tilt. Amber readings mean gear damage.</p>
 <p>${l.tutorial ? 'You start over the pad. When HOLD THRUST appears, hold Space. Release when it disappears, then tap to keep your speed green.' : 'The drift arrow shows your movement relative to the pad. Tilt against it and thrust to brake.'}</p>
 ${button('launch', 'Launch', 'play', true)}`,
    `${run.practice ? 'Practice' : 'Mission'} ${run.index + 1} / ${levels.length} · ${l.body}`,
  )
}
function launch() {
  switchTo('flight', 'flight')
  paused = false
  assisted ||= prefs.assist
  instruments(w, run)
  update(w, '', assisted)
  previous = performance.now()
}
function pause() {
  paused = true
  switchTo('pause')
  panel(
    'Flight paused',
    button('launch', 'Resume', 'play', true) +
      button('restart', run.practice ? 'Restart' : 'Restart (−1 life)', 'restart') +
      button('settings', 'Settings', 'gear') +
      button('home', 'Quit to menu', 'quit'),
    w.level.name,
    false,
  )
}
function fail(why) {
  if (!run.practice) run.lives--
  run.streak = 0
  if (!run.lives) return finish()
  switchTo('crash')
  panel(
    hit.explodes ? 'Module destroyed' : hit.miss ? 'Flight ended' : 'Landing unsuccessful',
    `<p>${why}. ${run.practice ? 'Practice has unlimited retries.' : run.lives + ' ' + (run.lives === 1 ? 'life' : 'lives') + ' remaining.'}</p>` +
      button('retry', 'Try again', 'restart', true) +
      button('home', 'Main menu', 'quit'),
    w.level.name,
    false,
  )
}
function landing() {
  const r = score(w, hit, run.streak, assisted)
  levelPoints += r.total
  rows.push(r)
  if (r.perfect) run.streak++
  const l = w.level
  if (l.rescue && w.leg < 3) {
    switchTo('pickup')
    panel(
      'Crew aboard',
      `<p>Astronaut ${w.leg + 1} rescued. Grade ${r.grade}, ${fmt(r.total)} points. ${Math.floor(w.s.fuel)} fuel remaining. The next launch gives you a small upward boost. Tilt toward the next lit pad and burn to gain altitude.</p>` +
        button('lift', w.leg === 2 ? 'Return to base' : 'Next rescue', 'play', true),
      'Rescue mission',
      false,
    )
    return
  }
  run.perfect += rows.filter((r) => r.perfect).length
  const extra = livesEarned(run.total, run.total + levelPoints)
  run.total += levelPoints
  if (!run.practice) run.lives += extra
  records[run.index] = Math.max(records[run.index] || 0, levelPoints)
  save('records', records)
  if (!run.practice) {
    unlocked = Math.max(unlocked, Math.min(run.index + 1, levels.length - 1))
    save('unlocked', unlocked)
  }
  const m = medal(l, levelPoints)
  let lines = Object.entries(r.parts)
  lines.push(['Pad ×' + r.m + '  ·  Combo ×' + r.combo, ''])
  if (r.damage) lines.push(['Gear damage', -300])
  if (r.assisted) lines.push(['Stability assist', '×0.8'])
  if (rows.length > 1) lines.push(['Previous rescues', levelPoints - r.total])
  switchTo('result')
  panel(
    r.damage ? 'Gear damaged' : r.perfect ? 'Perfect landing' : 'Touchdown',
    `<div class="result">${lines.map(([name, value], i) => `<label style="animation-delay:${i * 0.056}s">${name}<strong>${fmt(value)}</strong></label>`).join('')}
 <label>Mission score<strong id="counter">0</strong></label><label>${run.practice ? 'Personal best' : 'Campaign total'}${extra && !run.practice ? ' · +1 life' : ''}<strong>${fmt(run.practice ? records[run.index] : run.total)}</strong></label></div>` +
      button(
        run.practice ? 'practice' : 'next',
        run.practice
          ? 'Choose mission'
          : run.index === levels.length - 1
            ? 'Finish campaign'
            : 'Next mission',
        'play',
        true,
      ) +
      (run.practice ? button('retry', 'Fly again', 'restart') : ''),
    `${l.name}${m ? ' · ' + m + ' medal' : ''}`,
    false,
  )
  ui.querySelector('.panel').insertAdjacentHTML('afterbegin', '<span class="grade">' + r.grade + '</span>')
  const start = performance.now()
  requestAnimationFrame(function count(t) {
    if (state !== 'result') return
    const f = clamp((t - start) / 950)
    document.querySelector('#counter').textContent = fmt(Math.round(levelPoints * f))
    if (f < 1) requestAnimationFrame(count)
  })
}
async function finish() {
  switchTo('finish')
  const top = await board.getTop()
  const high = top.length < 10 || run.total > top[9].score
  panel(
    run.lives ? 'Campaign complete' : 'Game over',
    `<h3>${fmt(run.total)} points · ${run.perfect} perfect</h3>` +
      (high
        ? `<p>Top 10 score! Enter a pilot name (3–12 characters). On a controller use ↑ ↓ to select and ← → to edit, then press A.</p>
 <input type="text" maxlength="12" autocomplete="off" aria-label="Pilot name" placeholder="PILOT"><small id="error"></small>` +
          button('submit', 'Save score', 'trophy', true)
        : button('board', 'Leaderboard', 'trophy', true)) +
      button('home', 'Main menu', 'quit'),
    'Mission ' + (run.index + 1),
    false,
  )
  ui.querySelector('input')?.focus()
}
async function action(k) {
  if (!k || state === 'impact') return
  if (state === 'flight') {
    if (k.startsWith('view')) return changeCamera(Number(k.slice(4)))
    if (k === 'far' || k === 'near') return adjustZoom(k === 'far' ? 0.2 : -0.2)
  }
  enable(prefs)
  sound('click')
  if (k.startsWith('fly')) return begin(+k.slice(3), true)
  switch (k) {
    case 'campaign':
      return begin(0, false)
    case 'practice':
      mainMenu()
      switchTo('practice')
      return practice(records, unlocked)
    case 'help':
      switchTo(k)
      return help()
    case 'settings':
      switchTo(k)
      return settings(prefs)
    case 'home':
      return mainMenu()
    case 'back':
      return state === 'brief' && run.practice ? action('practice') : paused ? pause() : mainMenu()
    case 'launch':
      return launch()
    case 'retry':
      return load()
    case 'restart':
      if (!run.practice && !--run.lives) return finish()
      run.streak = 0
      return load()
    case 'pause':
      return pause()
    case 'next':
      if (run.index === levels.length - 1) return finish()
      run.index++
      return load()
    case 'lift':
      hit.p.active = false
      w.pads[++w.leg].active = true
      w.s = craft(w.level, hit.p, w.s.fuel)
      hit = null
      w.bonus = 0
      w.alt = 0.04
      message('Lift off · Hold thrust')
      return launch()
    case 'submit': {
      const input = ui.querySelector('input'),
        name = clean(input.value)
      if (name.length < 3) {
        document.querySelector('#error').textContent = 'Use at least 3 letters or numbers'
        return input.focus()
      }
      const submit = ui.querySelector('[data-do=submit]')
      if (submit.disabled) return
      submit.disabled = true
      try {
        const e = await board.submit({
          name,
          score: run.total,
          level: run.index + 1,
          perfect: run.perfect,
          date: Date.now(),
        })
        highlight = e.date
      } catch {
        submit.disabled = false
        document.querySelector('#error').textContent = 'Unable to save the score'
        return
      }
      return action('board')
    }
    case 'board':
      mainMenu()
      switchTo(k)
      return leaderboard(await board.getTop(), highlight)
    case 'mute':
      prefs.muted = !prefs.muted
      save('settings', prefs)
      enable(prefs)
      if (state === 'home')
        ui.querySelector('[data-do=mute]').innerHTML = icon(prefs.muted ? 'mute' : 'sound')
      if (state === 'flight') message(prefs.muted ? 'Sound off' : 'Sound on')
      return
    case 'full':
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen?.()
  }
}
ui.addEventListener('click', (e) => action(e.target.closest('[data-do]')?.dataset.do))
ui.addEventListener('input', ({ target: o }) => {
  if (!o.name) return
  prefs[o.name] = o.type === 'checkbox' ? o.checked : o.type === 'range' ? Number(o.value) : o.value
  if (o.type === 'range') o.previousElementSibling.textContent = Math.round(o.value * 100) + '%'
  if (o.name === 'volume') prefs.muted = false
  if (o.name === 'quality') {
    resize(prefs.quality)
    lastScreen = null
  }
  enable(prefs)
  save('settings', prefs)
})
ui.addEventListener('pointerdown', (e) => {
  const key = e.target.dataset.key
  if (key) {
    e.target.setPointerCapture(e.pointerId)
    keys.add(key)
  }
})
ui.addEventListener('lostpointercapture', (e) => keys.delete(e.target.dataset.key))
function navigate(d) {
  const items = [...ui.querySelectorAll('button:not(:disabled),input:not([type=text]),select')].filter(
    (o) => !o.dataset.key && !(state === 'home' && o.classList.contains('square')),
  )
  const i = items.indexOf(document.activeElement)
  items[i < 0 ? 0 : (i + d + items.length) % items.length]?.focus()
}
function accept() {
  if (state === 'finish' && document.activeElement.type === 'text') return action('submit')
  const o = ui.contains(document.activeElement)
    ? document.activeElement
    : ui.querySelector('.primary, .level:not(:disabled)')
  o?.click()
}
function escape() {
  if (state === 'flight') pause()
  else if (state === 'pause') launch()
  else if (state === 'settings') action('back')
  else if (['brief', 'practice', 'help', 'board', 'crash'].includes(state)) mainMenu()
}
addEventListener('keydown', (e) => {
  if (e.target.type === 'text') {
    if (e.key === 'Enter') action('submit')
    return
  }
  const k = e.code
  if (k === 'Escape') return escape()
  if (e.target.matches?.('input,select') && k.startsWith('Arrow')) return
  if (k === 'Space' || k.startsWith('Arrow')) e.preventDefault()
  if (e.repeat) return
  if (k === 'KeyM') return action('mute')
  if (state === 'flight') {
    keys.add(k)
    if (k === 'KeyC') changeCamera()
    if (/^Digit[123]$/.test(k)) changeCamera(Number(k.slice(-1)) - 1)
    if (!e.metaKey && !e.ctrlKey) {
      if (k === 'Equal' || k === 'NumpadAdd') adjustZoom(-0.2)
      if (k === 'Minus' || k === 'NumpadSubtract') adjustZoom(0.2)
    }
    if (k === 'KeyP') pause()
    if (k === 'KeyR') {
      e.preventDefault()
      action('restart')
    }
  } else if (k === 'KeyP' && state === 'pause') launch()
  else if (k === 'KeyR' && state === 'crash') load()
  else if (k === 'Enter' || k === 'Space') {
    e.preventDefault()
    accept()
  } else if (k.startsWith('Arrow')) navigate(k === 'ArrowDown' || k === 'ArrowRight' ? 1 : -1)
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  keys.clear()
  if (state === 'flight') pause()
})
let previousButtons = [],
  pad
function gamepad() {
  pad = Array.from(navigator.getGamepads?.() || []).find(Boolean)
  if (!pad) {
    previousButtons = []
    return
  }
  const buttons = pad.buttons.map((b) => b.pressed)
  const press = (i) => buttons[i] && !previousButtons[i]
  if (state === 'flight') {
    if (press(3)) changeCamera()
    if (press(4) || press(5)) adjustZoom(press(4) ? 0.2 : -0.2)
    if (press(2)) action('restart')
    else if (press(9)) pause()
  } else if (press(1) || (press(9) && state === 'pause')) escape()
  else if (press(0) || press(9)) accept()
  else if (state === 'finish' && ui.querySelector('input')) {
    const o = ui.querySelector('input'),
      chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    if (press(14)) o.value = o.value.slice(0, -1)
    if (press(15) && o.value.length < 12) o.value += 'A'
    if (press(12) || press(13))
      o.value =
        o.value.slice(0, -1) +
        chars[(chars.indexOf(o.value.slice(-1)) + chars.length + (press(12) ? 1 : -1)) % chars.length]
  } else if (press(12) || press(13)) navigate(press(12) ? -1 : 1)
  else if (press(14) || press(15)) {
    const o = document.activeElement,
      d = press(14) ? -1 : 1
    if (o.type === 'range') o.value = +o.value + d * 0.05
    else if (o.tagName === 'SELECT') o.selectedIndex = clamp(o.selectedIndex + d, 0, o.length - 1)
    else navigate(d)
    if (o.matches('input,select')) o.dispatchEvent(new Event('input', { bubbles: true }))
  }
  previousButtons = buttons
}
function controls() {
  const key = (...codes) => Number(codes.some((k) => keys.has(k)))
  const axis = (i) => (Math.abs(pad?.axes[i]) > 0.14 ? pad.axes[i] : 0)
  return {
    thrust: Math.max(
      key('Space', prefs.wasd ? '' : 'KeyW'),
      pad?.buttons[7]?.value || 0,
      pad?.buttons[0]?.value || 0,
    ),
    roll:
      clamp(key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA', 'KeyQ') + axis(0), -1, 1) *
      (prefs.invertX ? -1 : 1),
    pitch:
      clamp(key('ArrowDown', 'KeyS') - key('ArrowUp', 'KeyZ', prefs.wasd ? 'KeyW' : '') + axis(1), -1, 1) *
      (prefs.invertY ? -1 : 1),
    yaw: key('KeyJ') - key('KeyL') - axis(2),
    assist: prefs.assist,
    sensitivity: prefs.sensitivity,
  }
}
function step(dt) {
  acc += dt
  const u = controls()
  while (acc >= DT) {
    acc -= DT
    const bonus = w.bonus,
      e = tick(w, u)
    if (w.bonus !== bonus) {
      sound('gem')
      message('Crystal · +200 points')
    }
    if (!e) continue
    hit = { ...e, age: 0, startY: w.s.y, roll: w.s.roll, pitch: w.s.pitch }
    w.s.burn = w.s.rcs = 0
    if (e.p) e.p.landed = true
    if (mode === 1) changeCamera(0)
    switchTo('impact', 'flight')
    ui.querySelector('#hud').classList.add('impact')
    impactSound(hit)
    if (e.type === 'land' && !e.damaged) sound(score(w, e, run.streak, assisted).perfect ? 'perfect' : 'land')
    break
  }
  update(w, w.time < until ? toast : '', assisted)
  if (hit) {
    const label = document.querySelector('#advice')
    label.classList.remove('burn')
    label.textContent = hit.why || (hit.damaged ? 'Touchdown · Gear damaged  −300' : 'Touchdown')
    label.style.color = hit.why ? '#ff9d6b' : hit.damaged ? '#ffc257' : '#65ffc5'
  }
}
let lastScreen
addEventListener('resize', () => (lastScreen = null))
function frame(now) {
  const dt = clamp((now - previous) / 1000, 0, 0.1)
  previous = now
  gamepad()
  if (state === 'flight') step(dt)
  else if (state === 'impact') {
    hit.age += dt
    if (hit.explodes) flash.style.opacity = hit.severity * 0.42 * Math.exp(-hit.age * 11)
    else if (!hit.miss) {
      // The gear compresses, rebounds and settles. Relative sideways momentum bleeds off as it skids.
      const s = w.s,
        t = hit.age,
        wreck = hit.type === 'crash'
      const load = wreck ? 1 : hit.damaged ? 0.62 : 0.16
      const compression = load * (0.29 + 0.71 * Math.exp(-4 * t) * Math.sin(t * 18))
      const settle = 1 - Math.exp(-8 * t)
      const skid = Math.exp(-9 * t) * dt
      s.x += hit.vx * skid
      s.z += hit.vz * skid
      const rest = wreck ? hit.startY : hit.p.y + HEIGHT
      s.y = hit.startY + (rest - hit.startY) * settle - compression * 0.4
      s.gear = load * settle
      const lean = wreck ? 0.43 : hit.damaged ? 0.065 : 0
      s.pitch = hit.pitch * (1 - settle) + lean * settle * (hit.leg % 2 ? 1 : -1)
      s.roll = hit.roll * (1 - settle) + lean * settle * (hit.leg >= 2 ? 1 : -1)
    }
    const duration = hit.explodes ? 2.55 : hit.why || hit.damaged ? 1.85 : 1.18
    if (hit.age > duration) hit.type === 'crash' ? fail(hit.why) : landing()
  }
  const live = state === 'flight'
  audio(w, live, live && (w.s.fuel < w.level.fuel * 0.2 || braking(w)))
  const delta = state === 'impact' && hit.age < 0.5 ? dt * 0.44 : dt
  if (menu || live || state === 'impact') elapsed += delta
  if (menu || live || state === 'impact' || lastScreen !== state) render(w, elapsed, delta, menu, hit)
  if (live) positionApproach(w)
  lastScreen = state
  requestAnimationFrame(frame)
}
resize(prefs.quality)
mainMenu()
requestAnimationFrame(frame)
