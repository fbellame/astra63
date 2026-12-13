import * as T from 'three'
import { noise, random, LAVA } from './terrain.js'
import { mesh, texture, box, cyl, rod, V, lightMat, batch, glow } from './lander.js'
import { ioColor, volcanoes } from './lava.js'
export function ground(parent, w, menu) {
  const scene = new T.Group()
  parent.add(scene)
  const { N, grid, height, level: l } = w,
    rng = random(l.seed)
  const base = new T.Color(l.colors[0])
  if (!l.station) {
    const g = new T.PlaneGeometry(N, N, N, N).rotateX(-Math.PI / 2)
    const col = []
    grid.forEach((h, i) => {
      g.attributes.position.setY(i, h)
      const x = (i % (N + 1)) - N / 2,
        z = Math.floor(i / (N + 1)) - N / 2
      const tone = 0.48 + 0.46 * noise(x / 5, z / 5) + 0.24 * rng()
      col.push(...(l.lava ? ioColor(l, x, z, h, tone) : base.clone().multiplyScalar(tone)).toArray())
    })
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    const map = texture(512, 512, (c, n) => {
      const img = c.createImageData(n, n)
      for (let i = 0; i < n * n; i++) {
        const x = i % n,
          z = Math.floor(i / n)
        const v =
          l.ice && Math.abs(noise(x / 40, z / 40) - 0.5) < 0.017
            ? 76
            : 156 + 66 * rng() + 32 * noise(x / 9, z / 9)
        img.data.set([v, v, v, 255], i * 4)
      }
      c.putImageData(img, 0, 0)
    })
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(12, 12)
    map.anisotropy = 4
    const o = mesh(scene, g, new T.MeshStandardMaterial({ map, vertexColors: true, flatShading: true }))
    o.receiveShadow = o.castShadow = true
    if (!l.rock)
      for (let k = 0; k < 3; k++) {
        const geometry = new T.PlaneGeometry(1, 1, 300, 18)
        const pos = geometry.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const t = ((i % 301) / 300) * 2 * Math.PI,
            j = Math.floor(i / 301)
          const r = (menu ? 31 : 97) + 28 * k + j * (1.8 + k * 0.8) + rng()
          const a = Math.sin(t),
            b = Math.cos(t)
          const peak =
            (menu ? 0.42 : 0.57) *
            (3 + noise(a * 6, b * 6, 91 + k) * 13 + noise(a * 19, b * 19, k) * 5) *
            (1 + k * 0.45)
          const h =
            Math.min(j / 10, 1, (18 - j) / 7) * peak + noise(a * 26 + j * 0.2, b * 26) * 3 + rng() * 1.7 - 3
          pos.setXYZ(i, a * r, h, b * r)
        }
        mesh(
          scene,
          geometry,
          new T.MeshStandardMaterial({ color: base, flatShading: true, side: T.DoubleSide }),
        ).receiveShadow = true
      }
    const rocks = new T.InstancedMesh(
      new T.DodecahedronGeometry(1, 0),
      new T.MeshStandardMaterial({ flatShading: true }),
      menu ? 2150 : 940,
    )
    const dummy = new T.Object3D()
    for (let i = 0; i < rocks.count; i++) {
      let x = menu ? rng() * 50 - 25 : rng() * 84 - 42,
        z = menu ? 13 - rng() * 40 : rng() * 84 - 42
      let scale = 0.025 + rng() ** 6 * 0.63
      if (menu && Math.abs(x - 3) < 3) scale *= 0.33
      if (!menu && l.pads.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 1 + (l.motion || 0))) scale = 0
      if (l.lava && height(x, z) <= LAVA + 0.001) scale = 0
      dummy.position.set(x, height(x, z) - 0.09 * scale, z)
      dummy.rotation.set(rng() * 0.3, rng() * 6, 0.24)
      dummy.scale.set(scale * (0.6 + rng()), scale * (0.4 + rng() * 0.55), scale * 0.86)
      dummy.updateMatrix()
      rocks.setMatrixAt(i, dummy.matrix)
      rocks.setColorAt(i, base.clone().multiplyScalar(0.34 + rng() * 0.6))
    }
    rocks.receiveShadow = rocks.castShadow = true
    scene.add(rocks)
  }
  if (l.dark) {
    const material = new T.MeshStandardMaterial({ color: 0x101724, roughness: 0.14 })
    mesh(scene, new T.PlaneGeometry(160, 160), material, 0, -0.035, 0).rotation.x = -Math.PI / 2
  }
  return scene
}
function padModel(scene, p, i, w) {
  const l = w.level,
    lamps = []
  const root = new T.Group(),
    parts = new T.Group()
  scene.add(root)
  root.add(parts)
  const light = lightMat(0x62f6ff),
    rim = lightMat(0xff802f),
    steel = new T.MeshStandardMaterial({ color: 0x354453, flatShading: true })
  cyl(parts, steel, 0, -0.25, 0, p.r, p.r + 0.18, 0.48, 32)
  const tex = texture(512, 512, (c) => {
    c.fillStyle = '#1a2938'
    c.fillRect(0, 0, 512, 512)
    c.translate(256, 256)
    for (let j = 0; j < 32; j++) {
      c.rotate(Math.PI / 16)
      c.fillStyle = '#526374'
      c.fillRect(-0.75, 100, 1.5, 148)
      c.fillStyle = '#50637a'
      c.fillRect(-18, 221, 36, 18)
    }
    for (const r of [73, 83, 206, 249]) {
      c.beginPath()
      c.arc(0, 0, r, 0, Math.PI * 2)
      c.lineWidth = 4
      c.strokeStyle = '#defaff'
      c.stroke()
    }
    c.fillStyle = 'white'
    c.font = 'bold 78px Arial'
    c.textAlign = 'center'
    c.fillText(l.rescue ? (i === 3 ? 'H' : i + 1) : '×' + p.m, 0, 25)
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2)
      c.fillRect(-6, 77, 12, 60)
    }
  })
  mesh(parts, new T.CircleGeometry(p.r, 64), new T.MeshBasicMaterial({ map: tex }), 0, 0, 0).rotation.x =
    -Math.PI / 2
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      x = Math.cos(a) * p.r,
      z = Math.sin(a) * p.r
    cyl(parts, steel, x, 0.1, z, 0.12, 0.17, 0.25)
    cyl(parts, light, x, 0.26, z, 0.115, 0.12, 0.14)
    lamps.push(glow(root, 0x57eaff, x, 0.33, z, 1.8))
  }
  mesh(parts, new T.RingGeometry(p.r * 0.735, p.r * 0.795, 96), light, 0, 0.018, 0).rotation.x = -Math.PI / 2
  // Repeat the approach color around the bullseye and rim, even when the legs hide the center.
  for (const [inner, outer] of [
    [0.304, 0.35],
    [0.938, 0.966],
  ]) {
    mesh(parts, new T.RingGeometry(p.r * inner, p.r * outer, 96), light, 0, 0.02, 0).rotation.x = -Math.PI / 2
  }
  let crew
  if (l.rescue && i < 3) {
    crew = new T.Group()
    root.add(crew)
    const white = lightMat(0xe1edf8)
    const x = p.r + 0.7
    box(crew, white, x, 0.66, 0, 0.66, 1.4, 0.58)
    cyl(crew, white, x, 1.6, 0, 0.41, 0.36, 0.58)
    box(crew, steel, x, 1.61, 0.29, 0.53, 0.35, 0.21)
    rod(crew, rim, V(x, 0.8, 0), V(x + 0.77, 1.55, 0), 0.14)
  }
  batch(parts)
  return () => {
    if (crew) crew.visible = !p.landed
    root.position.set(p.x, p.y, p.z)
    const cue = w.approach
    const selected = cue?.p === p
    light.color.set(selected ? cue.color : p.landed ? 0x36ff89 : p.active ? 0x62f6ff : 0x485560)
    for (const lamp of lamps) {
      lamp.material.color.copy(light.color)
      lamp.material.opacity = selected ? 1 : 0.35
    }
  }
}
export function scenery(scene, w) {
  const l = w.level,
    updates = w.pads.map((p, i) => padModel(scene, p, i, w))
  const steel = new T.MeshStandardMaterial({ color: 0x8293a6 }),
    orange = lightMat(0xff6120)
  for (const g of w.gems) {
    const o = mesh(
      scene,
      new T.OctahedronGeometry(1.32),
      new T.MeshStandardMaterial({ color: 0x85ffdd, emissive: 0x13ae71, flatShading: true, roughness: 0.21 }),
    )
    o.scale.y = 1.25
    const wire = new T.LineSegments(
      new T.EdgesGeometry(o.geometry),
      new T.LineBasicMaterial({ color: 0xbbffef }),
    )
    o.add(wire)
    const halo = glow(o, 0x21ffbf, 0, 0, 0, 6)
    const band = mesh(o, new T.TorusGeometry(1.57, 0.035, 6, 48), lightMat(0x67ffbd))
    band.rotation.x = Math.PI * 0.42
    updates.push((t) => {
      o.visible = !g.taken
      o.position.set(g.x, g.y + 0.26 * Math.sin(t * 3), g.z)
      halo.material.opacity = 0.7 + 0.27 * Math.sin(4 * t)
      o.rotation.y = t * 2
    })
  }
  const rng = random(l.seed)
  // Io draws its own plumes, bombs and lava in lava.js.
  if (l.lava) updates.push(volcanoes(scene, w))
  for (const v of l.lava ? [] : w.vents) {
    const o = cyl(
      scene,
      new T.MeshBasicMaterial({ color: l.ice ? 0x8cffff : 0xff5b15, transparent: true, opacity: 0.48 }),
      v.x,
      0,
      v.z,
      2.3,
      0.55,
      1,
    )
    const spray = new T.BufferGeometry(),
      points = new Float32Array(120 * 3)
    for (let i = 0; i < 120; i++) {
      const radius = rng() * 2.7,
        a = rng() * Math.PI * 2
      points.set([radius * Math.cos(a), rng(), radius * Math.sin(a)], 3 * i)
    }
    const attr = new T.BufferAttribute(points, 3)
    spray.setAttribute('position', attr)
    const jet = new T.Points(spray, new T.PointsMaterial({ size: 0.16, color: l.ice ? 0xcfffff : 0xffcc59 }))
    jet.position.set(v.x, 0, v.z)
    jet.frustumCulled = false
    scene.add(jet)
    let last = 0
    updates.push((t) => {
      o.scale.y = jet.scale.y = 20 * v.force
      o.position.y = o.scale.y / 2
      o.rotation.y = t * 4
      jet.visible = v.force > 0.01
      for (let j = 1; j < points.length; j += 3) points[j] = (points[j] + (t - last) * 0.96) % 1
      attr.needsUpdate = true
      last = t
    })
  }
  for (const o of l.lava ? [] : w.obstacles) {
    const a = mesh(scene, new T.DodecahedronGeometry(o.r), l.rock ? steel : orange)
    if (!l.rock) glow(a, 0xff4800, 0, 0, 0, 5)
    updates.push((t) => {
      a.position.copy(o)
      a.rotation.set(t, o.a, t * 0.2)
    })
  }
  if (l.canyon) {
    cyl(scene, steel, 7, 2.5, 0, 0.055, 0.12, 5)
    const sock = new T.Group()
    scene.add(sock)
    sock.position.set(7, 5, 0)
    for (let i = 0; i < 5; i++)
      cyl(sock, i % 2 ? steel : orange, 0, -i * 0.46, 0, 0.49 - 0.06 * i, 0.44 - 0.06 * i, 0.47).rotation.y =
        i
    updates.push(() =>
      sock.quaternion.setFromUnitVectors(V(0, -1, 0), V(w.air.x, -0.15, w.air.z).normalize()),
    )
  }
  if (l.station || l.rescue) {
    const root = new T.Group()
    scene.add(root)
    if (l.station) {
      for (const wall of w.walls) {
        const a = box(scene, steel, 0, 0, 0, wall.w, wall.h, wall.d)
        box(a, orange, 0, 2.5, 0, wall.w, 0.1, wall.d)
        updates.push(() => a.position.copy(wall))
      }
      mesh(root, new T.TorusGeometry(23, 1.6, 8, 48), steel, 0, -3, 0).rotation.x = Math.PI / 2
      for (let i = 0; i < 6; i++) box(root, steel, 0, -3, 0, 46, 1, 1).rotation.y = (i * Math.PI) / 6
      for (let x of [-1, 1]) box(root, 0x1b3b75, x * 34, -3, 0, 18, 0.4, 12)
      updates.push((t) => (root.rotation.y = t * 0.12))
    } else {
      for (let x of [14, 19, 24]) {
        cyl(root, steel, x, 2, -2, 2, 2, 4)
        cyl(root, orange, x, 3, -2, 2.06, 2.06, 0.29)
      }
      box(root, steel, 19, 1, -2, 12, 2, 2)
    }
  }
  return (t) => updates.forEach((f) => f(t))
}
