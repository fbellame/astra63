import { landingLimits, clamp, craft, integrate, contact, DT, distance, HEIGHT } from './physics.js'
// Io: molten surface height, volcano cone shape, the bomb-free zone around the pad and gas plumes.
export const LAVA = -0.6
export const CONE = { R: 15, H: 16, crater: 3, depth: 2.4 }
export const BOMB_FREE = 16
export const PLUME = { R: 3.2, top: 24, fade: 6, lift: 0.8 }
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export function noise(x, z, seed = 0) {
  const a = Math.floor(x),
    b = Math.floor(z)
  function hash(i, j) {
    let v = Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed
    v = Math.imul(v ^ (v >>> 13), 1274126177)
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296
  }
  const u = x - a,
    v = z - b
  return (
    (1 - v) * ((1 - u) * hash(a, b) + u * hash(a + 1, b)) +
    v * ((1 - u) * hash(a, b + 1) + u * hash(a + 1, b + 1))
  )
}
export function landscape(l) {
  const rng = random(l.seed),
    N = 200,
    grid = new Float32Array((N + 1) ** 2),
    splash = l.lava ? landingPools(l) : []
  const pits = Array.from({ length: l.craters ?? 45 }, () => [
    rng() * 160 - 80,
    rng() * 160 - 80,
    2 + rng() * 9,
  ])
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= N; j++) {
      const x = i - N / 2,
        z = j - N / 2,
        d = Math.hypot(x, z)
      let h =
        (noise(x * 0.073, z * 0.073, l.seed) * 3 + noise(x * 0.27, z * 0.27) * 0.9 + rng() * 0.26 - 0.75) *
        l.rough
      for (const [a, b, r] of pits) {
        if (Math.abs(x - a) > 1.5 * r) continue
        const f = Math.hypot(x - a, z - b) / r
        if (f < 1.4) h += r * (0.2 * Math.max(0, 1 - Math.abs(1 - f) * 3) - 0.32 * Math.max(0, 1 - f * f))
      }
      if (l.canyon)
        h += clamp((Math.abs(x + 4 * Math.sin(z / 10)) - 12) / 6) * (19 + noise(x / 5, z / 5) * 11)
      if (l.rock) h -= Math.max(0, d - 19) * 1.8
      if (l.lava) h = volcanic(l, splash, h, x, z, d)
      const clear = Math.min(...l.pads.map(([a, b, r]) => Math.hypot(x - a, z - b) - r - (l.motion || 0)))
      grid[j * (N + 1) + i] = l.station ? -90 : clamp((clear - 1) / 6) * h
    }
  function height(x, z) {
    x = clamp(x + N / 2, 0, N - 0.001)
    z = clamp(z + N / 2, 0, N - 0.001)
    const i = Math.floor(x),
      j = Math.floor(z),
      k = i + j * (N + 1),
      u = x - i,
      v = z - j
    const a = grid[k],
      b = grid[k + 1],
      c = grid[k + N + 1],
      d = grid[k + N + 2]
    const h = u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)
    return l.lava ? Math.max(LAVA, h) : l.dark ? Math.max(-0.035, h) : h
  }
  return { N, grid, height, splash, lavaY: l.lava ? LAVA : undefined }
}
// Bombs land in pools on both flanks of each volcano, facing the pad, plus one behind it.
function landingPools(l) {
  const rng = random(l.seed + 7),
    pools = []
  l.volcanoes.forEach(([a, b], vol) => {
    const toward = Math.atan2(-a, -b)
    for (const turn of [-0.85, 0.85, 2.6]) {
      const reach = CONE.R + 1.5 + rng() * 2.5
      let angle = toward + turn + (rng() - 0.5) * 0.2,
        p
      // Fan away from the pad until the warning rings no longer overlap.
      for (let k = 0; k < 20; k++, angle += 0.1 * Math.sign(turn)) {
        p = { vol, x: a + reach * Math.sin(angle), z: b + reach * Math.cos(angle) }
        if (pools.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 6.5)) break
      }
      pools.push(p)
    }
  })
  return pools
}
const smooth = (t) => t * t * (3 - 2 * t)
// Lava only flows in designed places: lobes around each volcano and a few rivers,
// never near the pad or under a gas plume. Other hollows stay solid rock.
function volcanic(l, splash, h, x, z, d) {
  h = Math.max(h, LAVA + 0.3)
  let flow = 0
  for (const [a, b] of l.volcanoes || []) {
    const r = Math.hypot(x - a, z - b)
    if (r < CONE.R) {
      const p = 1 - Math.max(0, r - CONE.crater) / (CONE.R - CONE.crater)
      const crater = r < CONE.crater ? CONE.depth * (1 - (r / CONE.crater) ** 2) : 0
      h = Math.max(h, CONE.H * p ** 1.7 * (0.9 + 0.2 * noise(x * 0.6, z * 0.6, 3)) - crater)
    }
    const apron = clamp(1 - Math.abs(r - CONE.R - 2.5) / 5)
    flow = Math.max(flow, apron * clamp((noise(x * 0.11, z * 0.11, 5) - 0.34) / 0.06))
  }
  flow = Math.max(flow, clamp((0.034 - Math.abs(noise(x * 0.04, z * 0.04, 17) - 0.5)) / 0.01))
  for (const p of splash) flow = Math.max(flow, clamp(3.8 - Math.hypot(x - p.x, z - p.z)))
  flow *= clamp((d - BOMB_FREE + 1) / 3)
  for (const [a, b] of l.vents || []) {
    // Each plume rises from a flat vent so its ring reads as a clean circle.
    const r = Math.hypot(x - a, z - b)
    flow *= clamp((r - 4.2) / 1.5)
    h += (0.7 - h) * (1 - smooth(clamp((r - 3.8) / 2.5)))
  }
  return h + (LAVA - 1.2 - h) * flow
}
// Smooth lift that never exceeds gravity, so releasing thrust always lets you sink.
export function plumeLift(v, s, l) {
  const d = distance(s, v) / PLUME.R
  if (d >= 1) return 0
  return v.force * (1 - d * d) ** 2 * clamp((PLUME.top - s.y) / PLUME.fade) * l.g * PLUME.lift
}
export function flight(level, practice = false) {
  const pads = level.pads.map(([x, z, r, m], i) => ({
    x,
    z,
    r,
    m,
    y: 0.26,
    vx: 0,
    vz: 0,
    active: !level.rescue || i === 0,
  }))
  const w = {
    ...landscape(level),
    practice,
    limits: landingLimits(level, practice),
    level,
    pads,
    s: craft(level),
    time: 0,
    leg: 0,
    bonus: 0,
    walls: [],
    obstacles: [],
    vents: [],
    gems: [],
    air: { x: 0, z: 0, lift: 0 },
  }
  if (level.rock) {
    // Transform each contact back into the spinning heightmap's coordinates.
    const fixed = w.height
    w.height = (x, z) => {
      const angle = w.time * level.rate,
        c = Math.cos(angle),
        s = Math.sin(angle)
      return fixed(c * x - s * z, s * x + c * z)
    }
  }
  setupHazards(w)
  updateWorld(w)
  return w
}
export function target(w) {
  return w.pads
    .filter((p) => p.active)
    .reduce((a, b) => (distance(a, w.s) - a.r < distance(b, w.s) - b.r ? a : b))
}
export function tick(w, u) {
  w.time += DT
  updateWorld(w)
  integrate(w.s, w.level, u, w.air)
  const s = w.s
  w.alt =
    s.y -
    HEIGHT -
    Math.max(w.height(s.x, s.z), ...w.pads.filter((p) => distance(s, p) <= p.r).map((p) => p.y))
  for (const g of w.gems) {
    if (
      !g.taken &&
      Math.hypot(distance(g, s), g.y + 0.26 * Math.sin(w.time * 3) - s.y) <= (w.practice ? 4.25 : 3.5)
    ) {
      g.taken = true
      s.fuel = Math.min(w.level.fuel, s.fuel + 8)
      w.bonus += 200
    }
  }
  return contact(s, w)
}
function setupHazards(w) {
  const l = w.level
  w.gems =
    l.gems ||
    (l.rescue
      ? [
          [0, -9, 6],
          [9, 0, 6],
        ]
      : [
          [l.tutorial ? 11 : -6, -4, 12],
          [6, 5, 16],
        ])
  w.gems = w.gems.map(([x, z, y]) => ({ x, z, y, taken: false }))
  if (l.ice || l.lava)
    w.vents = (
      l.vents || [
        [-6, -4],
        [5, 5],
        [-5, 7],
        [10, -6],
      ]
    ).map(([x, z]) => ({ x, z }))
  if (l.lava) return eruptions(w)
  if (l.station)
    w.walls = [
      [-5, 0, 1, 11],
      [5, 0, 1, 11],
      [0, -5, 9, 1],
      [0, 5, 9, 1],
    ].map(([dx, dz, width, d]) => ({ dx, dz, w: width, d, y: 2.4, h: 5 }))
  const rng = random(l.seed)
  if (l.rock || l.lava || l.storm)
    for (let i = 0; i < (l.storm ? 23 : 12); i++) {
      const a = rng() * 6.28,
        r = 5 + rng() * 16
      w.obstacles.push({ a, d: r, r: 0.42 + rng() * 0.8, phase: rng() })
    }
}
// Each volcano throws a salvo of three bombs on its own cycle. Every arc is checked
// against the bomb-free zone and the cone, and ends in a lava pool under its warning ring.
function eruptions(w) {
  const l = w.level,
    g = 2 * l.g,
    sy = CONE.H - CONE.depth + 0.4
  for (const [i, p] of w.splash.entries()) {
    const [a, b] = l.volcanoes[p.vol],
      C = 8 + 0.8 * p.vol,
      ty = w.height(p.x, p.z)
    for (let apex = 6 + (i % 3) * 1.6; apex < 14; apex += 0.5) {
      const uy = Math.sqrt(2 * g * apex),
        T = (uy + Math.sqrt(uy * uy + 2 * g * (sy - ty))) / g
      const o = { vol: p.vol, sx: a, sy, sz: b, tx: p.x, ty, tz: p.z, uy, g, T, C }
      Object.assign(o, { ux: (p.x - a) / T, uz: (p.z - b) / T, r: 0.55 + 0.12 * (i % 3) })
      // Volcanoes erupt in turn rather than together.
      o.offset = C * ((0.2 + 0.35 * p.vol) % 1)
      if (T < C - 1.6 && safeArc(w, o)) {
        w.obstacles.push(o)
        break
      }
    }
  }
}
export function bombAt(o, k) {
  return { x: o.sx + o.ux * k, y: o.sy + o.uy * k - 0.5 * o.g * k * k, z: o.sz + o.uz * k }
}
function safeArc(w, o) {
  const p = w.pads[0]
  for (let i = 0; i <= 60; i++) {
    const b = bombAt(o, (i / 60) * o.T)
    if (Math.hypot(b.x - p.x, b.z - p.z) < BOMB_FREE + o.r) return false
    if (i > 3 && i < 57 && b.y < w.height(b.x, b.z) + o.r + 0.2) return false
  }
  return true
}
function updateWorld(w) {
  const { level: l, time: t, s, air } = w,
    p = w.pads[0]
  const { sin, cos } = Math
  if (l.motion) {
    const a = l.rate * t,
      r = l.motion
    p.x = r * sin(a)
    p.vx = l.rate * r * cos(a)
    p.z = r * cos(a)
    p.vz = -l.rate * r * sin(a)
    for (const o of w.walls) {
      o.x = p.x + o.dx
      o.z = p.z + o.dz
    }
  }
  air.x = (l.wind || 0) * (0.55 + 0.66 * sin(t * 1.27) + 0.24 * sin(t * 3))
  air.z = (l.wind || 0) * 0.32 * cos(t * 1.4)
  air.lift = 0
  w.vents.forEach((v, i) => {
    if (l.lava) {
      v.force = 0.88 + 0.12 * cos(1.3 * t + 2 * i)
      air.lift += plumeLift(v, s, l)
      return
    }
    v.force = clamp(3 * sin(t * 1.45 + i * 2) - 1.2)
    if (distance(s, v) < 3.4 && s.y < 20) air.lift += v.force * 5
  })
  if (l.lava) {
    for (const o of w.obstacles) {
      o.k = (t + o.offset) % o.C
      o.live = o.k < o.T
      Object.assign(o, o.live ? bombAt(o, o.k) : { x: o.tx, y: -60, z: o.tz })
      o.vx = o.live ? o.ux : 0
      o.vz = o.live ? o.uz : 0
      o.vy = o.live ? o.uy - o.g * o.k : 0
    }
    return
  }
  for (const o of w.obstacles) {
    const f = (o.phase + t * 0.17) % 1,
      a = o.a + (l.rock ? t * 0.11 : 0)
    const r = l.lava ? o.d + 4 - 8 * f : o.d
    const radial = l.lava ? -8 * 0.17 : 0,
      spin = l.rock ? 0.11 : 0
    o.vx = radial * sin(a) + spin * r * cos(a) + (l.storm ? 1.7 : 0)
    o.vz = radial * cos(a) - spin * r * sin(a)
    o.vy = l.rock ? 2 * (1 + spin) * cos(t + a) : l.lava ? 96 * 0.17 * (1 - 2 * f) : -96 * 0.17 * f
    o.x = r * sin(a) + (l.storm ? 10 * f - 5 : 0)
    o.z = r * cos(a)
    o.y = l.rock ? 5 + o.phase * 16 + 2 * sin(t + a) : l.lava ? 96 * f * (1 - f) : 48 * (1 - f * f)
  }
}
