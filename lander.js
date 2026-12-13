import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LEG, HEIGHT } from './physics.js'
export const V = (...args) => new T.Vector3(...args)
export function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(
    g,
    typeof m === 'number' ? new T.MeshStandardMaterial({ color: m, flatShading: true }) : m,
  )
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
export const box = (p, m, x, y, z, w, h, d) => mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z)
export function cyl(p, m, x, y, z, r, b, h, n = 12) {
  const g = new T.CylinderGeometry(r, b, h, n)
  g.rotateY(Math.PI / n)
  return mesh(p, g, m, x, y, z)
}
export function rod(p, m, a, b, r, n = 8) {
  const mid = a.clone().lerp(b, 0.5)
  const obj = cyl(p, m, ...mid.toArray(), r, r, a.distanceTo(b), n)
  obj.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())
  return obj
}
export const lightMat = (color) => new T.MeshBasicMaterial({ color })
export function batch(p, shadow = true) {
  const groups = new Map()
  for (const o of [...p.children]) {
    if (!o.isMesh) continue
    o.updateMatrix()
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    g.applyMatrix4(o.matrix)
    if (!groups.has(o.material)) groups.set(o.material, [])
    groups.get(o.material).push(g)
    p.remove(o)
    if (g !== o.geometry) o.geometry.dispose()
  }
  for (const [m, gs] of groups) {
    const o = mesh(p, mergeGeometries(gs), m)
    o.castShadow = shadow
    o.receiveShadow = true
    gs.forEach((g) => g.dispose())
  }
}
export function texture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
export function glow(parent, color, x, y, z, size) {
  const tex = texture(64, 64, (c) => {
    const grad = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    ;[1, 0.38, 0.12, 0.04, 0].forEach((a, i) =>
      grad.addColorStop([0, 0.12, 0.32, 0.6, 1][i], 'rgba(255,255,255,' + a + ')'),
    )
    c.fillStyle = grad
    c.fillRect(0, 0, 64, 64)
  })
  const o = new T.Sprite(
    new T.SpriteMaterial({
      map: tex,
      color,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  parent.add(o)
  o.position.set(x, y, z)
  o.scale.setScalar(size)
  return o
}
export function makeLander() {
  const root = new T.Group(),
    p = new T.Group()
  root.add(p)
  const metal = (color, metalness = 0.26) =>
    new T.MeshStandardMaterial({ color, metalness, roughness: 0.46, flatShading: true })
  const white = metal(0xf3eee3, 0.09),
    gray = metal(0xa4aebb),
    dark = metal(0x19212e),
    black = metal(0x080f17),
    orange = metal(0xff580b, 0.09),
    gold = metal(0xe59936),
    silver = metal(0xd7e2ea, 0.5)
  const cyan = lightMat(0xb4faff),
    red = lightMat(0xff3213)
  const glass = new T.MeshBasicMaterial({
    map: texture(128, 128, (c) => {
      let g = c.createLinearGradient(0, 0, 18, 128)
      ;['#64e7ff', '#237eb1', '#073361', '#041229', '#030914'].forEach((v, i) => g.addColorStop(i / 4, v))
      c.fillStyle = g
      c.fillRect(0, 0, 128, 128)
      c.fillStyle = '#8ceaff35'
      c.beginPath()
      c.moveTo(38, 0)
      c.lineTo(59, 0)
      c.lineTo(15, 128)
      c.lineTo(0, 128)
      c.fill()
    }),
  })
  // Pressure capsule, segmented heat shield, deck and engine bell
  for (const [y, t, b, h, m] of [
    [-1.16, 0.28, 0.55, 0.63, dark],
    [-1.475, 0.56, 0.57, 0.08, gray],
    [-1.52, 0.51, 0.51, 0.03, cyan],
    [-0.95, 0.39, 0.39, 0.09, silver],
    [-0.77, 0.6, 0.45, 0.24, gold],
    [-0.64, 1.17, 0.89, 0.28, dark],
    [-0.52, 1.29, 1.26, 0.15, gray],
    [-0.37, 1.25, 1.27, 0.18, black],
    [-0.24, 1.26, 1.26, 0.1, orange],
    [-0.08, 1.12, 1.2, 0.24, white],
    [0.03, 1.09, 1.09, 0.065, dark],
    [0.31, 1.08, 1.1, 0.51, white],
    [0.61, 1.06, 1.1, 0.11, orange],
    [0.98, 0.88, 1.065, 0.64, black],
    [1.33, 0.91, 0.93, 0.1, white],
    [1.5, 0.68, 0.91, 0.26, white],
    [1.65, 0.66, 0.68, 0.06, dark],
    [1.71, 0.53, 0.58, 0.09, gray],
    [1.78, 0.46, 0.46, 0.06, white],
  ])
    cyl(p, m, 0, y, 0, t, b, h, 8)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      x = Math.sin(a),
      z = Math.cos(a)
    const panel = (m, y, r, w, h, d, tilt = 0) => {
      const o = box(p, m, x * r, y, z * r, w, h, d)
      o.rotation.set(tilt, a, 0, 'YXZ')
    }
    panel(gray, 0.98, 0.906, 0.704, 0.55, 0.045, -0.26)
    panel(glass, 0.98, 0.936, 0.635, 0.485, 0.035, -0.26)
    panel(cyan, 1.21, 0.899, 0.5, 0.014, 0.014, -0.26)
    panel(white, 0.293, 1.01, 0.79, 0.39, 0.044)
    panel(dark, -0.416, 1.18, 0.72, 0.126, 0.07)
    if (i % 2 === 0) panel(cyan, -0.41, 1.224, 0.38, 0.037, 0.023)
    if (i % 2 === 1) for (let j = 0; j < 4; j++) panel(dark, 0.21 + 0.055 * j, 1.04, 0.35, 0.028, 0.01)
    const a2 = a + Math.PI / 8
    rod(
      p,
      white,
      V(Math.sin(a2) * 1.066, 0.67, Math.cos(a2) * 1.066),
      V(Math.sin(a2) * 0.9, 1.32, Math.cos(a2) * 0.9),
      0.044,
    )
  }
  const decal = texture(384, 160, (c) => {
    c.fillStyle = '#172337'
    c.font = 'italic 900 136px Arial'
    c.fillText('63', 158, 132)
    c.fillStyle = '#ff5511'
    c.beginPath()
    c.moveTo(26, 130)
    c.lineTo(92, 27)
    c.lineTo(144, 130)
    c.lineTo(88, 104)
    c.fill()
  })
  mesh(
    p,
    new T.PlaneGeometry(0.72, 0.3),
    new T.MeshBasicMaterial({ map: decal, transparent: true }),
    0,
    0.298,
    1.035,
  )
  const jets = [],
    legs = []
  for (const side of [-1, 1]) {
    const x = side * 1.27
    for (const [y, t, b, h, m] of [
      [0.32, 0.31, 0.31, 1.14, orange],
      [0.96, 0.18, 0.31, 0.16, white],
      [1.08, 0.16, 0.18, 0.08, dark],
      [0.77, 0.325, 0.325, 0.08, gray],
      [0.07, 0.325, 0.325, 0.08, white],
      [-0.19, 0.33, 0.33, 0.12, dark],
      [-0.32, 0.31, 0.22, 0.15, gray],
      [-0.48, 0.13, 0.22, 0.19, black],
    ]) {
      cyl(p, m, x, y, 0, t, b, h, 10)
    }
    for (const sign of [-1, 1]) {
      const leg = new T.Group()
      root.add(leg)
      legs.push(leg)
      const a = V(side * 0.82, -0.29, sign * 0.82),
        b = V(side * LEG, -HEIGHT + 0.11, sign * LEG)
      rod(leg, dark, a, b, 0.095)
      rod(leg, orange, a, a.clone().lerp(b, 0.49), 0.107)
      rod(leg, silver, a.clone().lerp(b, 0.53), a.clone().lerp(b, 0.87), 0.073)
      for (const k of [0, 1]) {
        const c = V(side * (k ? 1.08 : 0.29), -0.56, sign * (k ? 0.29 : 1.08))
        rod(leg, silver, c, a.clone().lerp(b, 0.71), 0.042)
        rod(leg, dark, c, c.clone().lerp(a.clone().lerp(b, 0.71), 0.45), 0.067)
      }
      box(leg, gray, a.x, a.y, a.z, 0.29, 0.28, 0.28)
      box(leg, orange, a.x, a.y, a.z + sign * 0.15, 0.2, 0.19, 0.032)
      cyl(leg, dark, b.x, b.y, b.z, 0.11, 0.31, 0.16)
      cyl(leg, orange, b.x, b.y - 0.058, b.z, 0.31, 0.31, 0.036)
      cyl(leg, black, b.x, b.y - 0.099, b.z, 0.32, 0.32, 0.045)
      batch(leg)
      const j = glow(root, 0x46dcff, side * 1.27, -0.59, sign * 0.06, 0.84)
      jets.push(j)
    }
    const h = side === 1 ? 2.58 : 2.07
    cyl(p, dark, 0.54 * side, (1.46 + h) / 2, -0.18, 0.018, 0.024, h - 1.46)
    cyl(p, gray, 0.54 * side, 1.71, -0.18, 0.065, 0.09, 0.22)
    cyl(p, red, 0.54 * side, h, -0.18, 0.038, 0.038, 0.074)
    glow(root, 0xff3015, 0.54 * side, h, -0.18, 0.36)
    box(p, dark, side * 0.77, 0.05, 0.78, 0.23, 0.19, 0.1)
    box(p, cyan, side * 0.77, 0.05, 0.84, 0.155, 0.085, 0.025)
    glow(root, 0x83eaff, side * 0.77, 0.05, 0.9, 0.69)
  }
  batch(p)
  const plume = new T.Group()
  root.add(plume)
  plume.position.y = -1.51
  for (let i = 0; i < 3; i++) {
    const material = new T.MeshBasicMaterial({
      color: [0x238dff, 0x6decff, 0xfffefa][i],
      transparent: true,
      opacity: [0.35, 0.72, 0.96][i],
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
    const h = 2.35 - i * 0.51
    cyl(plume, material, 0, -h / 2, 0, 0.49 - 0.07 * i, 0.018, h, 11)
  }
  glow(plume, 0x299fff, 0, -0.65, 0, 4)
  glow(plume, 0x5beaff, 0, -0.22, 0, 2.3)
  const light = new T.PointLight(0x4bcfff, 12, 6)
  light.position.y = -1.75
  root.add(light)
  return {
    root,
    update(s, t, menu, impact) {
      legs.forEach((leg, i) => {
        const crush = impact?.leg === i ? s.gear || 0 : 0
        leg.scale.y = 1 - 0.37 * crush
        leg.rotation.z = (i < 2 ? -1 : 1) * 0.32 * crush
      })
      const f = menu ? 0.85 : s.burn
      plume.visible = f > 0
      plume.scale.y = f * (0.93 + 0.09 * Math.sin(t * 53))
      light.intensity = f * 26
      jets.forEach(
        (j, i) => (j.visible = !menu && s.rcs > 0.01 && (Math.abs(s.dp) > 0.01 || i < 2 === s.dr > 0)),
      )
    },
  }
}
