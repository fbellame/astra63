import assert from 'node:assert/strict'
import { levels } from '../levels.js'
import { flight, tick, plumeLift, LAVA, BOMB_FREE } from '../terrain.js'
import { contact, HEIGHT, padAssessment, feet } from '../physics.js'
import { score, medal, livesEarned } from '../score.js'
import { LeaderboardProvider, clean } from '../leaderboard.js'

const w = flight(levels[0]),
  p = w.pads[0]
function impact(overrides) {
  Object.assign(w.s, { y: p.y + HEIGHT - 0.001, vy: -1.99, vx: 0, x: 0, damage: false, tilt: 0 }, overrides)
  return contact(w.s, w)?.type
}
assert.equal(impact({}), 'land')
for (const values of [{ vy: -2 }, { vy: -3.25 }, { vx: 1.5 }, { tilt: 15 }]) {
  assert.equal(impact(values), 'land')
  assert.equal(w.s.damage, true)
}
assert.equal(impact({ vy: -3.26 }), 'crash')
assert.equal(impact({ x: 7 }), 'crash')
assert.equal(contact(w.s, w).explodes, false)
p.vx = 2
assert.equal(impact({ vx: 2 }), 'land')
assert.equal(impact({ vx: 0 }), 'crash')
const training = flight(levels[0], true)
const check = (vy, vx, tilt = 0) => {
  const s = { ...training.s, y: p.y + HEIGHT - 0.001, vy, vx, tilt }
  return contact(s, training)
}
assert.equal(check(-3.9, 2.49, 17).damaged, false)
assert.equal(check(-4, 0).damaged, true)
assert.equal(check(-1, 2.5).damaged, true)
assert.equal(check(-7.5, 5, 32).damaged, true)
assert.equal(check(-7.51, 0).type, 'crash')
assert.equal(check(-7.51, 0).explodes, false)
assert.equal(check(-2, 5.1).explodes, false)
assert.equal(check(-10, 0).explodes, true)
assert.equal(check(-7, 0, 40).explodes, true)
assert.ok(check(-9, 0, 30).severity > check(-9, 0).severity)
assert.ok(check(-12, 0).severity > check(-9, 0).severity)
assert.ok(check(-9, 0).severity > check(-1, 9).severity)
const still = { thrust: 0, yaw: 0, roll: 0, pitch: 0 }
training.gems = [{ x: 4, z: 0, y: training.s.y, taken: false }]
training.s.fuel = 20
tick(training, still)
tick(training, still)
assert.equal(training.bonus, 200)
assert.equal(training.s.fuel, 28)
const ice = flight(levels[3], true)
assert.equal(ice.limits.horizontal[0], 1.25)
// Compare the cue shown just above a moving pad with the real impact.
for (const world of [w, training, ice]) {
  const pad = world.pads[0]
  for (const vy of [-1, -2, -4, -6, -7.51, -9]) {
    for (const drift of [0, 0.35, 1, 2.5, 5, 6]) {
      for (const tilt of [0, 10, 19, 33]) {
        const s = {
          ...world.s,
          x: pad.x,
          z: pad.z,
          y: pad.y + HEIGHT - 0.001,
          vx: pad.vx + drift,
          vy,
          tilt,
          damage: false,
        }
        const cue = padAssessment(world, pad, s)
        const e = contact(s, world)
        assert.equal(cue.aligned, true)
        assert.equal(cue.band === 2, e.type === 'crash')
        assert.equal(cue.band === 1, !!e.damaged)
        assert.equal(cue.explosive, e.explodes)
      }
    }
  }
}
assert.equal(padAssessment(training, training.pads[0], { ...training.s, x: 8 }).aligned, false)
assert.equal(padAssessment(w, p, { ...w.s, vx: p.vx }).horizontal, 0)
assert.equal(padAssessment(w, p, { ...w.s, vx: p.vx + 1 }).horizontal, 1)
assert.equal(padAssessment(w, p, { ...w.s, vx: p.vx + 2 }).horizontal, 2)
const hit = { p, vertical: 0, offset: 0 }
p.m = 5
w.s.fuel = 100
w.time = w.level.par
w.bonus = 200
for (const [streak, combo] of [1, 1.25, 1.5, 2, 2].entries()) {
  const r = score(w, hit, streak, false)
  assert.equal(r.total, Math.round(2650 * 5 * combo))
  assert.equal(r.perfect, true)
  assert.equal(r.grade, 'S')
}
assert.equal(score(w, { ...hit, vertical: 0.5 }, 1, false).perfect, false)
assert.equal(score(w, { ...hit, offset: 0.8 }, 1, false).perfect, false)
w.s.damage = true
assert.equal(score(w, hit, 0, true).total, (2650 * 5 - 300) * 0.8)
for (const [i, m] of ['Bronze', 'Silver', 'Gold'].entries())
  assert.equal(medal(w.level, w.level.medals[i]), m)
assert.equal(livesEarned(24999, 50000), 2)
const store = new Map()
globalThis.localStorage = { getItem: (key) => store.get(key), setItem: (key, v) => store.set(key, v) }
const board = new LeaderboardProvider()
const entry = { level: 1, score: 45, date: Date.now(), name: 'Pilot', perfect: 0 }
assert.equal(clean(' a-b<script> '), 'A-BSCRIPT')
await assert.rejects(board.submit({ ...entry, name: 'ab' }))
await assert.rejects(board.submit({ ...entry, score: -5 }))
for (let i = 0; i < 15; i++) await board.submit({ ...entry, score: i * 10 })
assert.deepEqual(
  (await new LeaderboardProvider().getTop()).map((e) => e.score),
  [140, 130, 120, 110, 100, 90, 80, 70, 60, 50],
)
// Io: the approach to the pad is free of lava, bombs and lift. Hazards stay where they are drawn.
const io = flight(levels.find((l) => l.lava))
const ioPad = io.pads[0]
assert.equal(io.obstacles.length, 3 * io.level.volcanoes.length)
for (const o of io.obstacles) assert.equal(io.height(o.tx, o.tz), LAVA)
let closest = Infinity
for (let i = 0; i < 120 * 40; i++) {
  tick(io, { thrust: 0, roll: 0, pitch: 0, yaw: 0 })
  Object.assign(io.s, { x: io.level.spawn[0], y: 30, z: io.level.spawn[2], vx: 0, vy: 0, vz: 0 })
  for (const o of io.obstacles)
    if (o.live) closest = Math.min(closest, Math.hypot(o.x - ioPad.x, o.z - ioPad.z) - o.r)
}
assert.ok(closest >= BOMB_FREE, 'a lava bomb entered the pad zone')
for (let x = -15; x <= 15; x += 0.5)
  for (let z = -15; z <= 15; z += 0.5)
    if (Math.hypot(x, z) < BOMB_FREE - 1) assert.ok(io.height(x, z) > LAVA, 'lava near the pad')
for (const v of io.vents) {
  for (const y of [1, 10, 20])
    assert.ok(
      plumeLift({ ...v, force: 1 }, { x: v.x, y, z: v.z }, io.level) < io.level.g,
      'plume lift beats gravity',
    )
  for (const f of feet({ ...io.s, x: ioPad.x, z: ioPad.z, pitch: 0, roll: 0, yaw: 0 }))
    assert.equal(plumeLift({ ...v, force: 1 }, { ...f, y: 2 }, io.level), 0)
  assert.equal(
    plumeLift({ ...v, force: 1 }, { x: io.level.spawn[0], y: 10, z: io.level.spawn[2] }, io.level),
    0,
  )
}
const lava = io.splash[0]
Object.assign(io.s, {
  x: lava.x,
  z: lava.z,
  y: LAVA + HEIGHT - 0.01,
  vx: 0,
  vy: -1,
  vz: 0,
  pitch: 0,
  roll: 0,
})
io.obstacles = []
assert.equal(contact(io.s, io).why, 'Touched the lava')
console.log('Contact, scoring, medals, bonus lives, leaderboard and Io hazard tests passed.')
