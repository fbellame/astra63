import { landingLimits, clamp, craft, integrate, contact, DT, distance, HEIGHT } from './physics.js'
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
    grid = new Float32Array((N + 1) ** 2)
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
    return l.lava || l.dark ? Math.max(-0.035, h) : h
  }
  return { N, grid, height }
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
  w.gems = l.rescue
    ? [
        [0, -9, 6],
        [9, 0, 6],
      ]
    : [
        [l.tutorial ? 11 : -6, -4, 12],
        [6, 5, 16],
      ]
  w.gems = w.gems.map(([x, z, y]) => ({ x, z, y, taken: false }))
  if (l.ice || l.lava)
    w.vents = [
      [-6, -4],
      [5, 5],
      [-5, 7],
      [10, -6],
    ].map(([x, z]) => ({ x, z }))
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
    v.force = l.ice ? clamp(3 * sin(t * 1.45 + i * 2) - 1.2) : 0.7 + 0.3 * cos(2 * t + i)
    if (distance(s, v) < 3.4 && s.y < 20) air.lift += v.force * (l.ice ? 5 : 2.4)
  })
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
