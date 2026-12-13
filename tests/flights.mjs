import { flight, tick, target } from '../terrain.js'
import { levels } from '../levels.js'
import { craft, clamp, HEIGHT } from '../physics.js'
import assert from 'node:assert/strict'
// Fly with bounded stick and throttle commands at 10 Hz. No position or velocity overrides.
const stick = (x) => (Math.abs(x) > 0.14 ? clamp(x, -1, 1) : 0)
let passed = 0
const inputs = []
for (const l of levels) {
  const w = flight(l)
  let depart = false,
    u,
    leg = []
  for (let i = 0; i < 120 * 125; i++) {
    const s = w.s,
      p = target(w),
      h = s.y - HEIGHT - p.y
    if (leg.length % 12 === 0 || !u) {
      const navigate = (pos, v, axis, rate, wind) => {
        const goal = clamp((l.rock ? 0.19 : 0.43) * pos, -2.2, 2.2)
        const accel = (goal - v) * (l.rock ? 0.55 : 1.22) - wind
        const tilt = clamp(accel / Math.max(0.4, l.g), -0.43, 0.43) * clamp(h / 2.8)
        return stick(8 * (tilt - axis) - 2 * rate)
      }
      const vd = depart
        ? clamp((7 - h) * 1.4, -1, 3.3)
        : -clamp(0.46 * h + 0.45, 0.65, l.rock ? 1.25 : l.dark ? 2 : 3.6)
      const thrust = clamp(
        (l.g + (vd - s.vy) * 2 + l.drag * s.vy - w.air.lift) /
          (Math.cos(s.pitch) * Math.cos(s.roll) * l.power),
      )
      u = l.station
        ? { roll: 0, pitch: i < 132 ? -1 : i < 264 ? 1 : 0, yaw: 0, thrust: i >= 96 && i < 144 ? 0.69 : 0 }
        : {
            thrust,
            roll: navigate(p.x - s.x, s.vx - p.vx, s.roll, s.dr, w.air.x + (l.rock ? p.x * l.rate ** 2 : 0)),
            pitch: navigate(
              p.z - s.z,
              s.vz - p.vz,
              s.pitch,
              s.dp,
              w.air.z + (l.rock ? p.z * l.rate ** 2 : 0),
            ),
            yaw: 0,
          }
      if (depart && Math.hypot(p.x - s.x, p.z - s.z) < 3) depart = false
    }
    leg.push(u)
    const e = tick(w, u)
    if (e && e.type !== 'bounce') {
      inputs.push(leg.filter((_, i) => i % 12 === 0))
      leg = []
      console.log(
        l.name,
        w.leg + 1,
        e.type,
        e.why || '',
        ...[
          w.time,
          s.fuel,
          s.x,
          s.z,
          s.vy,
          s.tilt,
          Math.hypot(s.vx - p.vx, s.vz - p.vz),
          Math.hypot(p.x - s.x, p.z - s.z),
        ].map((x) => x.toFixed(2)),
      )
      if (e.type === 'crash') break
      if (l.rescue && w.leg < 3) {
        p.active = false
        w.pads[++w.leg].active = true
        w.s = craft(l, p, s.fuel)
        u = null
        depart = true
      } else {
        passed++
        break
      }
    }
  }
}
assert.equal(passed, levels.length)

if (process.argv[2]) {
  const fs = await import('node:fs')
  fs.writeFileSync(process.argv[2], JSON.stringify(inputs))
}
