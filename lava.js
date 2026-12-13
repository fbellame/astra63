// Io visuals: sulfur and basalt ground, animated lava, erupting volcanoes, readable
// lava bombs and gas plumes whose drawn size matches the lift they apply.
import * as T from 'three'
import { mesh, texture, glow } from './lander.js'
import { LAVA, PLUME, CONE, noise, random } from './terrain.js'
import { clamp } from './physics.js'

const { sin, cos, PI } = Math
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

const basalt = new T.Color(0x3a302a),
  sulfur = new T.Color(0xc9a83c),
  frost = new T.Color(0xdcd3a4),
  scorch = new T.Color(0x6e2a12),
  molten = new T.Color(0xff5a12)
// Dark basalt with yellow sulfur fields keeps the glowing lava the brightest thing on the ground.
export function ioColor(l, x, z, h, tone) {
  const field = noise(x / 11, z / 11, 21) + (noise(x / 3.5, z / 3.5, 22) - 0.5) * 0.3
  const c = basalt.clone().lerp(sulfur, smooth(0.44, 0.62, field) * 0.9)
  c.lerp(frost, smooth(0.74, 0.86, field) * 0.7)
  c.lerp(basalt, clamp((h - 1.5) / 6) * 0.75)
  c.lerp(scorch, clamp(1 - (h - LAVA) / 1.1) * 0.85)
  // Hot rivulets run down each cone from the crater.
  for (const [a, b] of l.volcanoes) {
    const r = Math.hypot(x - a, z - b)
    if (r > CONE.R) continue
    const streak = noise(Math.atan2(x - a, z - b) * 4.5 + 40, r * 0.08, 31)
    c.lerp(molten, smooth(0.62, 0.72, streak) * clamp(1.2 - r / CONE.R) * 0.9)
  }
  return c.multiplyScalar(tone)
}

// Tileable cellular pattern: crust plates separated by molten seams.
function cells(n, count, seed) {
  const rng = random(seed),
    pts = Array.from({ length: count * count }, (_, i) => [
      ((i % count) + rng()) / count,
      (Math.floor(i / count) + rng()) / count,
    ])
  const out = new Float32Array(n * n),
    plate = new Float32Array(n * n),
    warm = pts.map(() => rng())
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) / n,
      y = Math.floor(i / n) / n
    let a = 9,
      b = 9,
      near = 0
    pts.forEach(([px, py], k) => {
      const dx = Math.abs(x - px),
        dy = Math.abs(y - py)
      const d = Math.hypot(Math.min(dx, 1 - dx), Math.min(dy, 1 - dy))
      if (d < a) [a, b, near] = [d, a, k]
      else if (d < b) b = d
    })
    out[i] = (b - a) * count
    plate[i] = warm[near]
  }
  return { out, plate }
}
const ramp = [
  [0, [62, 9, 4]],
  [0.35, [160, 30, 6]],
  [0.62, [255, 98, 14]],
  [0.84, [255, 186, 58]],
  [1, [255, 244, 196]],
]
function heat(v) {
  const i = ramp.findIndex(([k]) => k >= v)
  if (i < 0) return ramp.at(-1)[1]
  if (i === 0) return ramp[0][1]
  const [k0, c0] = ramp[i - 1],
    [k1, c1] = ramp[i],
    f = (v - k0) / (k1 - k0)
  return c0.map((c, j) => c + (c1[j] - c) * f)
}
function lavaTexture(n, count, seed, glowing = 1) {
  const { out: seams, plate } = cells(n, count, seed)
  return texture(n, n, (c) => {
    const img = c.createImageData(n, n)
    for (let i = 0; i < n * n; i++) {
      // Some plates are still molten, most have crusted over. Seams glow brightest.
      const crack = 1 - clamp(seams[i] / 0.12),
        rim = 1 - clamp(seams[i] / 0.5),
        x = (i % n) / n,
        y = Math.floor(i / n) / n
      const swirl = 0.5 + 0.5 * sin(2 * PI * (x * 2 + 0.6 * sin(2 * PI * y)))
      const v = clamp(0.12 + 0.3 * plate[i] ** 3 + 0.84 * crack ** 1.3 + 0.18 * rim + 0.08 * swirl) * glowing
      img.data.set([...heat(v), 255], i * 4)
    }
    c.putImageData(img, 0, 0)
  })
}
function softDot(inner = 'white') {
  return texture(32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, inner)
    g.addColorStop(1, 'transparent')
    c.fillStyle = g
    c.fillRect(0, 0, 32, 32)
  })
}
function points(count, size, map, blending = T.AdditiveBlending) {
  const g = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3),
    col = new T.BufferAttribute(new Float32Array(count * 3), 3)
  g.setAttribute('position', pos)
  g.setAttribute('color', col)
  const o = new T.Points(
    g,
    new T.PointsMaterial({ size, map, vertexColors: true, transparent: true, depthWrite: false, blending }),
  )
  o.frustumCulled = false
  return { o, pos, col }
}
// Flat warning ring: a dark outline keeps it legible on both lava and rock.
function ringTexture(ticks) {
  return texture(128, 128, (c) => {
    c.translate(64, 64)
    const ring = (r, width, style) => {
      c.beginPath()
      c.arc(0, 0, r, 0, 2 * PI)
      c.lineWidth = width
      c.strokeStyle = style
      c.stroke()
    }
    ring(57, 12, 'rgba(0,0,0,0.85)')
    ring(57, 6, 'white')
    if (!ticks) return
    c.fillStyle = 'rgba(255,255,255,0.16)'
    c.beginPath()
    c.arc(0, 0, 52, 0, 2 * PI)
    c.fill()
    for (let i = 0; i < 4; i++) {
      c.rotate(PI / 2)
      c.fillStyle = 'rgba(0,0,0,0.85)'
      c.fillRect(-5, 20, 10, 34)
      c.fillStyle = 'white'
      c.fillRect(-2.5, 22, 5, 30)
    }
  })
}

export function volcanoes(scene, w) {
  const l = w.level,
    rng = random(l.seed + 11),
    updates = []
  const dot = softDot()

  // Molten surface under every flow, slowly drifting.
  const lavaMap = lavaTexture(256, 6, l.seed)
  lavaMap.wrapS = lavaMap.wrapT = T.RepeatWrapping
  lavaMap.repeat.set(11, 11)
  const molten = new T.MeshBasicMaterial({ map: lavaMap })
  mesh(scene, new T.PlaneGeometry(200, 200), molten, 0, LAVA, 0).rotation.x = -PI / 2
  for (let i = 0, placed = 0; i < 900 && placed < 46; i++) {
    const x = rng() * 110 - 55,
      z = rng() * 110 - 55
    if (w.height(x, z) > LAVA + 0.001) continue
    glow(scene, 0xff5212, x, LAVA + 0.7, z, 7 + rng() * 4).material.opacity = 0.42
    placed++
  }
  updates.push((t) => {
    lavaMap.offset.set(t * 0.006, t * 0.0035)
    molten.color.setScalar(0.9 + 0.1 * sin(t * 1.6))
  })

  // Volcanoes: glowing crater, a small ember fountain and a flare before every salvo.
  const fountain = points(l.volcanoes.length * 40, 0.32, dot)
  scene.add(fountain.o)
  const embers = Array.from({ length: l.volcanoes.length * 40 }, () => ({
    phase: rng(),
    vy: 4.5 + rng() * 3.5,
    a: rng() * 2 * PI,
    s: rng() * 1.6,
  }))
  const ash = points(l.volcanoes.length * 60, 7, dot)
  scene.add(ash.o)
  l.volcanoes.forEach(([a, b], v) => {
    const floor = w.height(a, b),
      first = w.obstacles.find((o) => o.vol === v)
    const crater = mesh(
      scene,
      new T.CircleGeometry(CONE.crater * 0.8, 24),
      new T.MeshBasicMaterial({ map: lavaTexture(64, 3, l.seed + v) }),
      a,
      floor + 0.7,
      b,
    )
    crater.rotation.x = -PI / 2
    const halo = glow(scene, 0xff5a16, a, floor + 3, b, 16)
    // A glowing column of ash marks each volcano from anywhere in the level.
    const puffs = Array.from({ length: 60 }, (_, i) => ({ phase: i / 60, a: rng() * 2 * PI, s: rng() }))
    updates.push((t) => {
      const k = first ? (t + first.offset) % first.C : 1,
        flare = first ? Math.max(clamp(1 - k / 0.9), clamp(1 - (first.C - k) / 1.1)) : 0
      halo.scale.setScalar(16 + 18 * flare)
      halo.material.opacity = 0.6 + 0.4 * flare
      crater.material.color.setScalar(0.75 + 0.25 * flare)
      puffs.forEach((p, j) => {
        const f = (t / 7 + p.phase) % 1,
          i = v * 60 + j,
          spread = 0.6 + f * 4.5 * p.s
        ash.pos.setXYZ(i, a + cos(p.a) * spread + f * 3, floor + 2 + f * 17, b + sin(p.a) * spread)
        const fade = (1 - f) * clamp(f * 8) * (0.32 + 0.25 * flare)
        ash.col.setXYZ(i, 0.6 * fade, 0.24 * fade, 0.1 * fade)
      })
      for (let i = v * 40; i < v * 40 + 40; i++) {
        const e = embers[i],
          life = 1.5,
          f = (t / life + e.phase) % 1,
          tau = f * life
        const y = floor + 0.6 + e.vy * (1 + 0.5 * flare) * tau - 3.6 * tau * tau
        fountain.pos.setXYZ(i, a + cos(e.a) * e.s * tau, y < floor ? -500 : y, b + sin(e.a) * e.s * tau)
        const fade = 1 - f
        fountain.col.setXYZ(i, fade, 0.55 * fade * fade, 0.12 * fade ** 3)
      }
    })
  })
  updates.push(() => (fountain.pos.needsUpdate = fountain.col.needsUpdate = true))
  updates.push(() => (ash.pos.needsUpdate = ash.col.needsUpdate = true))

  // Lava bombs: shaded dark rock with glowing seams, a trail, a ground shadow and the
  // ring where they will land. Together they give the depth cues a flat glow lacks.
  const seams = lavaTexture(64, 4, l.seed + 5, 1.15)
  const rock = new T.MeshStandardMaterial({
    color: 0x2a1c16,
    emissive: 0xffffff,
    emissiveMap: seams,
    emissiveIntensity: 1.25,
    roughness: 0.85,
    flatShading: true,
  })
  const shade = softDot('rgba(0,0,0,0.9)'),
    warning = ringTexture(true),
    closing = ringTexture(false)
  const TRAIL = 32,
    SPARKS = 12
  const trail = points(w.obstacles.length * TRAIL, 1, dot),
    splash = points(w.obstacles.length * SPARKS, 0.36, dot)
  scene.add(trail.o, splash.o)
  const up = new T.Vector3(0, 1, 0),
    normal = new T.Vector3()
  w.obstacles.forEach((o, n) => {
    const body = mesh(scene, new T.DodecahedronGeometry(o.r, 0), rock)
    glow(body, 0xff7a22, 0, 0, 0, o.r * 9)
    const shadow = mesh(
      scene,
      new T.CircleGeometry(1, 24).rotateX(-PI / 2),
      new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }),
    )
    const flat = (m) => {
      const plane = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), m)
      scene.add(plane)
      return plane
    }
    const ring = flat(new T.MeshBasicMaterial({ map: warning, transparent: true, depthWrite: false }))
    const shrink = flat(new T.MeshBasicMaterial({ map: closing, transparent: true, depthWrite: false }))
    ring.position.set(o.tx, Math.max(o.ty, LAVA) + 0.06, o.tz)
    shrink.position.copy(ring.position).y += 0.02
    ring.scale.setScalar(4.8)
    const flash = glow(scene, 0xffa040, o.tx, LAVA + 0.8, o.tz, 2)
    const sparks = Array.from({ length: SPARKS }, () => ({
      a: rng() * 2 * PI,
      s: 1 + rng() * 3,
      vy: 2 + rng() * 4,
    }))
    updates.push((t) => {
      const { live, k } = o
      body.visible = shadow.visible = ring.visible = shrink.visible = live
      if (live) {
        body.position.set(o.x, o.y, o.z)
        body.rotation.set(t * 2.3 + n, t * 1.7, 0)
        // The shadow sits on the slope directly below and darkens as the bomb drops.
        const h = w.height,
          ground = h(o.x, o.z)
        normal
          .set(h(o.x - 0.5, o.z) - h(o.x + 0.5, o.z), 1, h(o.x, o.z - 0.5) - h(o.x, o.z + 0.5))
          .normalize()
        shadow.position.set(o.x, ground + 0.07, o.z)
        shadow.quaternion.setFromUnitVectors(up, normal)
        const drop = Math.max(0, o.y - ground)
        shadow.scale.setScalar(o.r * (1.5 + drop * 0.05))
        shadow.material.opacity = 0.35 + 0.6 * clamp(1 - drop / 24)
        const pulse = 0.5 + 0.5 * sin(t * 12)
        ring.material.color.setRGB(1, 0.3 + 0.55 * pulse, 0.18 + 0.4 * pulse)
        shrink.scale.setScalar(4.8 + 9 * (1 - k / o.T))
        shrink.material.opacity = 0.35 + 0.65 * (k / o.T)
      }
      for (let j = 0; j < TRAIL; j++) {
        const i = n * TRAIL + j,
          back = k - j * 0.035
        if (!live || back < 0) {
          trail.pos.setXYZ(i, 0, -500, 0)
          continue
        }
        const f = 1 - j / TRAIL
        trail.pos.setXYZ(
          i,
          o.sx + o.ux * back,
          o.sy + o.uy * back - 0.5 * o.g * back * back,
          o.sz + o.uz * back,
        )
        trail.col.setXYZ(i, f, 0.42 * f * f + 0.08, 0.1 * f ** 3)
      }
      // Lava splashes up where the bomb lands.
      const since = live ? 9 : k - o.T,
        fade = clamp(1 - since / 1.1)
      flash.visible = fade > 0
      flash.scale.setScalar(2 + 9 * (1 - fade))
      flash.material.opacity = fade * fade
      sparks.forEach((p, j) => {
        const i = n * SPARKS + j,
          tau = since
        const y = LAVA + 0.3 + p.vy * tau - 2.5 * tau * tau
        splash.pos.setXYZ(
          i,
          o.tx + cos(p.a) * p.s * tau,
          fade > 0 && y > LAVA ? y : -500,
          o.tz + sin(p.a) * p.s * tau,
        )
        splash.col.setXYZ(i, fade, 0.6 * fade, 0.2 * fade)
      })
    })
  })
  updates.push(() => {
    trail.pos.needsUpdate = trail.col.needsUpdate = true
    splash.pos.needsUpdate = splash.col.needsUpdate = true
  })

  // Gas plumes: the column is exactly the lift radius and fades where the lift fades.
  const streaks = texture(64, 128, (c, n, m) => {
    const img = c.createImageData(n, m)
    for (let i = 0; i < n * m; i++) {
      const x = i % n,
        y = Math.floor(i / n)
      const band = noise((x / n) * 9, 0.5, 41) * 0.7 + noise((x / n) * 23, (y / m) * 3, 42) * 0.5
      const v = 255 * clamp(band ** 2.2 * 1.3)
      img.data.set([v, v, v, 255], i * 4)
    }
    c.putImageData(img, 0, 0)
  })
  streaks.wrapS = streaks.wrapT = T.RepeatWrapping
  streaks.repeat.set(3, 1.5)
  const gas = new T.MeshBasicMaterial({
    map: streaks,
    color: 0x9fd2ff,
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const profile = (y, base) => clamp((y - base) / 2) * clamp((PLUME.top - y) / PLUME.fade)
  const motes = points(w.vents.length * 130, 0.24, dot)
  scene.add(motes.o)
  w.vents.forEach((v, n) => {
    const base = w.height(v.x, v.z) - 0.3,
      height = PLUME.top - base
    const g = new T.CylinderGeometry(PLUME.R, PLUME.R * 0.82, height, 36, 18, true).translate(
      0,
      height / 2,
      0,
    )
    const shades = []
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) shades.push(...Array(3).fill(profile(base + p.getY(i), base)))
    g.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
    const column = mesh(scene, g, gas, v.x, base, v.z)
    column.renderOrder = 2
    // A ring on the ground marks the edge of the lift.
    const ring = new T.BufferGeometry(),
      edge = []
    for (let i = 0; i < 72; i++) {
      for (const k of [i, i + 1]) {
        const a = (k / 72) * 2 * PI
        for (const r of [PLUME.R - 0.2, PLUME.R]) {
          const x = v.x + sin(a) * r,
            z = v.z + cos(a) * r
          edge.push(x, w.height(x, z) + 0.08, z)
        }
      }
    }
    const tri = []
    for (let i = 0; i < 72; i++) tri.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 1, 4 * i + 3, 4 * i + 2)
    ring.setAttribute('position', new T.Float32BufferAttribute(edge, 3))
    ring.setIndex(tri)
    mesh(
      scene,
      ring,
      new T.MeshBasicMaterial({ color: 0xa9dcff, side: T.DoubleSide, transparent: true, opacity: 0.85 }),
    )
    const vent = glow(scene, 0xbfe4ff, v.x, base + 0.9, v.z, 5)
    const rise = Array.from({ length: 130 }, () => ({
      a: rng() * 2 * PI,
      r: PLUME.R * Math.sqrt(rng()) * 0.92,
      speed: 2 + rng() * 2.2,
      phase: rng(),
    }))
    updates.push((t) => {
      streaks.offset.y = -t * 0.32
      column.material.opacity = 0.62 * v.force
      vent.material.opacity = 0.6 + 0.3 * v.force
      rise.forEach((m, j) => {
        const i = n * 130 + j,
          y = base + ((m.phase * height + t * m.speed) % height),
          a = m.a + t * 0.35
        motes.pos.setXYZ(i, v.x + sin(a) * m.r, y, v.z + cos(a) * m.r)
        const f = profile(y, base) * 0.9
        motes.col.setXYZ(i, 0.75 * f, 0.9 * f, f)
      })
    })
  })
  updates.push(() => (motes.pos.needsUpdate = motes.col.needsUpdate = true))
  return (t) => updates.forEach((f) => f(t))
}
