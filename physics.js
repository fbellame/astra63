// World units are metres and seconds. +X is right, -Z is forward, Y is up.
export const DT = 1 / 120,
  LEG = 1.32,
  HEIGHT = 1.95,
  DEG = Math.PI / 180
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const { sin, cos, hypot, abs } = Math

export function craft(level, from, fuel = level.fuel) {
  const [x, y, z, vy] = level.spawn
  return {
    x: from?.x ?? x,
    y: from ? from.y + HEIGHT + 0.04 : y + HEIGHT,
    z: from?.z ?? z,
    vx: 0,
    vz: 0,
    vy: from ? 2.4 : vy,
    pitch: 0,
    roll: 0,
    yaw: 0,
    dp: 0,
    dr: 0,
    dy: 0,
    tilt: 0,
    fuel,
    burn: 0,
    rcs: 0,
    damage: false,
    airborne: !from,
  }
}

// Same YXZ transform as the rendered vehicle.
export function local(s, x, y, z) {
  const a = x * cos(s.roll) + y * sin(s.roll),
    b = y * cos(s.roll) - x * sin(s.roll)
  const c = b * sin(s.pitch) + z * cos(s.pitch)
  return {
    x: s.x + a * cos(s.yaw) + c * sin(s.yaw),
    y: s.y + b * cos(s.pitch) - z * sin(s.pitch),
    z: s.z + c * cos(s.yaw) - a * sin(s.yaw),
  }
}
export const feet = (s) => [-1, 1].flatMap((x) => [-1, 1].map((z) => local(s, x * LEG, -HEIGHT, z * LEG)))
export function integrate(s, l, u, air, dt = DT) {
  const active = s.fuel > 0
  const assist = active && u.assist
  const rate = (v, p, input, goal) =>
    v +
    dt *
      ((active ? input : 0) * 1.95 * (u.sensitivity || 1) -
        v * (assist ? 5 : 3.2) +
        (assist && !input ? 9 * (goal - p) : 0))
  const right = s.vx * cos(s.yaw) - s.vz * sin(s.yaw),
    back = s.vz * cos(s.yaw) + s.vx * sin(s.yaw)
  s.dp = rate(s.dp, s.pitch, u.pitch, -clamp(back * 0.35, -0.45, 0.45))
  s.dr = rate(s.dr, s.roll, u.roll, -clamp(right * 0.35, -0.45, 0.45))
  s.dy = rate(s.dy, 0, u.yaw, 0)
  s.pitch += s.dp * dt
  s.roll += s.dr * dt
  s.yaw += s.dy * dt
  s.tilt = Math.acos(clamp(cos(s.pitch) * cos(s.roll), -1, 1)) / DEG
  s.burn = active ? clamp(u.thrust) : 0
  s.rcs = active ? Math.min(1, hypot(u.roll, u.pitch, u.yaw) + (assist ? s.tilt / 20 : 0)) : 0
  s.fuel = Math.max(0, s.fuel - dt * (s.burn * 4 + s.rcs * 0.42))
  const f = local(s, 0, s.burn * l.power, 0)
  s.vy += (f.y - s.y - l.g + air.lift - s.vy * l.drag) * dt
  s.vx += (f.x - s.x + air.x - s.vx * l.drag) * dt
  s.vz += (f.z - s.z + air.z - s.vz * l.drag) * dt
  s.x += s.vx * dt
  s.y += s.vy * dt
  s.z += s.vz * dt
  if (s.y > HEIGHT + 1.35) s.airborne = true
}

export function speeds(s, p) {
  return { vertical: abs(s.vy), horizontal: hypot(s.vx - p.vx, s.vz - p.vz), offset: distance(s, p) }
}
// Each pair gives the clean touchdown limit and the maximum the gear can absorb.
export function landingLimits(level, practice = false) {
  return practice
    ? { vertical: [4, 7.5], horizontal: level.ice ? [1.25, 2.5] : [2.5, 5], tilt: [18, 32] }
    : { vertical: [2, 3.25], horizontal: [level.limit, level.limit * 1.75], tilt: [10, 16] }
}

// The HUD and touchdown use the same bands. A value exactly on the clean limit
// damages the gear, while the maximum is still survivable.
export function axisBand(value, [clean, max]) {
  return value > max ? 2 : value >= clean ? 1 : 0
}

function impactLoad(vx, vy, vz, tilt, normal, practice) {
  const normalSpeed = Math.max(0, -(vx * normal.x + vy * normal.y + vz * normal.z))
  const shear = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - normalSpeed ** 2))
  // A grazing scrape loads the legs less than a head-on strike.
  const load = hypot(normalSpeed, 0.77 * shear) * (1 + 0.48 * sin(Math.min(tilt, 90) * DEG))
  const critical = practice ? 8.4 : 5.8
  return { destructive: load >= critical, severity: clamp((load / critical) ** 2 * 0.48) }
}
const up = { x: 0, y: 1, z: 0 }

export function padAssessment(world, p, s = world.s, tips = feet(s)) {
  const v = speeds(s, p),
    limits = world.limits
  const vertical = axisBand(v.vertical, limits.vertical)
  const horizontal = axisBand(v.horizontal, limits.horizontal)
  const tilt = axisBand(s.tilt, limits.tilt)
  const band = Math.max(vertical, horizontal, tilt)
  const aligned = tips.every((f) => distance(f, p) <= p.r)
  const { destructive } = impactLoad(s.vx - p.vx, s.vy, s.vz - p.vz, s.tilt, up, world.practice)
  // Instantaneous pad contact at the current attitude, not a trajectory prediction.
  const explosive = destructive && (band === 2 || !aligned)
  return { p, v, vertical, horizontal, tilt, aligned, band, explosive }
}

export function contact(s, world) {
  const tips = feet(s),
    { practice } = world
  const bottom = tips.reduce((a, b) => (a.y < b.y ? a : b))
  // Keep the contact point and relative momentum for the cinematic, even after the craft stops.
  function impact(point, surface = {}, normal = { x: 0, y: 1, z: 0 }, why, miss = false) {
    const vx = s.vx - (surface.vx || 0),
      vz = s.vz - (surface.vz || 0),
      vy = s.vy - (surface.vy || 0)
    const { destructive, severity } = impactLoad(vx, vy, vz, s.tilt, normal, practice)
    const explodes = !!why && !miss && destructive
    return {
      type: why ? 'crash' : 'land',
      why,
      point,
      normal,
      vx,
      vy,
      vz,
      tilt: s.tilt,
      severity,
      explodes,
      miss,
      vertical: abs(vy),
      horizontal: hypot(vx, vz),
      leg: tips.indexOf(bottom),
    }
  }
  for (const p of world.pads) {
    const touching = tips.filter((f) => f.y <= p.y && distance(f, p) <= p.r)
    if (!touching.length) continue
    const point = { x: 0, y: p.y, z: 0 }
    for (const f of touching) {
      point.x += f.x / touching.length
      point.z += f.z / touching.length
    }
    const fail = (why) => impact(point, p, undefined, why)
    const status = padAssessment(world, p, s, tips)
    if (!status.aligned) return fail('A foot missed the pad')
    if (!p.active) return fail('Wrong rescue site')
    if (!s.airborne) return fail('Launch failed')
    if (status.tilt === 2) return fail('Excessive tilt')
    if (status.horizontal === 2) return fail('Too much lateral speed')
    if (status.vertical === 2) return fail('Impact too fast')
    if (status.band === 1) s.damage = true
    const hit = impact(point, p)
    return { ...hit, p, offset: distance(s, p), damaged: s.damage }
  }
  const floor = tips.find((f) => f.y <= world.height(f.x, f.z))
  if (floor) {
    const h = world.height,
      x = floor.x,
      z = floor.z
    const dx = h(x - 0.5, z) - h(x + 0.5, z),
      dz = h(x, z - 0.5) - h(x, z + 0.5),
      length = hypot(dx, 1, dz)
    const molten = world.lavaY !== undefined && h(x, z) <= world.lavaY + 0.001
    return impact(
      floor,
      {},
      { x: dx / length, y: 1 / length, z: dz / length },
      molten ? 'Touched the lava' : 'Missed the landing pad',
    )
  }
  for (const o of world.obstacles) {
    const d = Math.max(0.0001, hypot(s.x - o.x, s.y - o.y, s.z - o.z))
    if (d >= o.r + 1.35) continue
    const n = { x: (s.x - o.x) / d, y: (s.y - o.y) / d, z: (s.z - o.z) / d }
    return impact(
      { x: o.x + n.x * o.r, y: o.y + n.y * o.r, z: o.z + n.z * o.r },
      o,
      n,
      world.level.lava ? 'Hit by a lava bomb' : 'Collision with debris',
    )
  }
  for (const wall of world.walls) {
    const x = s.x - wall.x,
      z = s.z - wall.z,
      dx = abs(x) - wall.w / 2,
      dz = abs(z) - wall.d / 2,
      dy = s.y - wall.y - wall.h / 2
    if (dx >= 1.5 || dz >= 1.5 || dy >= HEIGHT) continue
    const n =
      dy - 0.45 > Math.max(dx, dz)
        ? { x: 0, y: 1, z: 0 }
        : dx > dz
          ? { x: Math.sign(x), y: 0, z: 0 }
          : { x: 0, y: 0, z: Math.sign(z) }
    return impact(
      { x: s.x - n.x * 1.5, y: s.y - n.y * HEIGHT, z: s.z - n.z * 1.5 },
      world.pads[0],
      n,
      'Hangar collision',
    )
  }
  if (abs(s.x) > 90 || abs(s.z) > 90 || s.y > 125 || s.y < -8)
    return impact(bottom, {}, undefined, 'Left the flight zone', true)
}
