import { effects } from './fx.js'
import * as T from 'three'
import { makeLander, V } from './lander.js'
import { sky } from './sky.js'
import { ground, scenery } from './ground.js'
import { clamp } from './physics.js'
const renderer = new T.WebGLRenderer({
  canvas: document.querySelector('#scene'),
  antialias: true,
  powerPreference: 'high-performance',
})
const camera = new T.PerspectiveCamera(40, 1, 0.08, 550)
renderer.shadowMap.type = T.PCFSoftShadowMap
let surface,
  scene,
  stars,
  ship,
  sun,
  animate,
  spot,
  fx,
  quality = 'Medium',
  first = true
export let mode = 0
let az = 0,
  el = 0.59,
  zoom = 1
export function changeCamera(next = (mode + 1) % 3) {
  if (next === mode) return
  mode = next
  first = true
}
export function adjustZoom(amount) {
  if (mode === 1) changeCamera(0)
  zoom = clamp(zoom * Math.exp(amount), 0.73, 2.35)
}
const flying = () => document.body.classList.contains('flight') && !document.querySelector('#hud.impact')
let drag = null
addEventListener('pointerdown', (e) => {
  if (flying() && !e.target.closest('button') && mode === 2)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
})
addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId || !flying() || mode !== 2) return
  az -= (e.clientX - drag.x) * 0.008
  el = clamp(el + (e.clientY - drag.y) * 0.008, 0.02, 1.53)
  drag.x = e.clientX
  drag.y = e.clientY
})
for (const k of ['pointerup', 'pointercancel'])
  addEventListener(k, (e) => {
    if (drag?.id === e.pointerId) drag = null
  })
addEventListener('wheel', (e) => {
  if (flying() && !e.ctrlKey && !e.metaKey)
    adjustZoom(clamp(e.deltaY * (e.deltaMode ? 0.035 : 0.0016), -0.24, 0.24))
})
export function resize(q = quality) {
  quality = q
  renderer.setPixelRatio(Math.min(devicePixelRatio, { Low: 0.75, Medium: 1, High: 2 }[quality]))
  renderer.setSize(innerWidth, innerHeight, false)
  renderer.shadowMap.enabled = q !== 'Low'
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  first = true
}
addEventListener('resize', () => resize())
export function setup(w, menu = false) {
  scene?.traverse((o) => {
    if (o.isInstancedMesh) o.dispose()
    o.geometry?.dispose()
    if (o.material) {
      o.material.map?.dispose()
      o.material.dispose()
    }
    o.shadow?.dispose()
  })
  scene = new T.Scene()
  mode = 0
  first = true
  az = 0
  el = 0.59
  drag = null
  const l = w.level
  stars = sky(scene, l, menu)
  scene.fog = new T.FogExp2(l.colors[2], l.dark ? 0.052 : l.canyon ? 0.016 : menu ? 0.009 : 0.0065)
  sun = new T.DirectionalLight(l.colors[3], l.dark ? 0.04 : 3.15)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(quality === 'High' ? 2048 : 1024)
  const d = menu ? 16 : 32
  Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 1, far: 150 })
  sun.shadow.bias = -0.00032
  sun.shadow.normalBias = 0.025
  scene.add(sun, sun.target, new T.HemisphereLight(l.colors[4], 0x33344a, l.dark ? 0.08 : 0.86))
  const rim = new T.DirectionalLight(0xaaccff, l.dark ? 0.1 : 1.55)
  rim.position.set(4, 2, -4)
  scene.add(rim)
  surface = ground(scene, w, menu)
  animate = menu ? () => {} : scenery(scene, w)
  ship = makeLander()
  scene.add(ship.root)
  if (l.dark) {
    ship.root.traverse((o) => {
      if (o.material) o.material.fog = false
    })
    const cabin = new T.PointLight(0xbadaff, 12, 5)
    cabin.position.set(-2, 2, 2)
    ship.root.add(cabin)
  }
  fx = effects(scene, w)
  spot = new T.SpotLight(0xffefcb, 2400, 65, 0.48, 0.46)
  scene.add(spot, spot.target)
  spot.visible = !!l.dark
}
export function render(w, t, dt, menu = false, impact = null) {
  const { s, level: l } = w,
    b = ship.root,
    a = camera.aspect
  const aim = V(),
    eye = V()
  if (menu) {
    const narrow = a < 1
    const z = narrow ? 29 : 12.2
    const x = narrow ? 0 : Math.min(a * 0.194 * 2 * z * 0.364, 5.9)
    b.position.set(x, 3.48 + 0.095 * Math.sin(t * 1.4), 0)
    b.rotation.set(0.014, 0.105 + 0.078 * Math.sin(t * 0.45), 0.064 + 0.022 * Math.sin(t * 1.15), 'YXZ')
    eye.set(0, narrow ? 3.1 : 2.52, z)
    aim.set(0, narrow ? -2.1 : 3.56, 0)
  } else {
    b.position.copy(s)
    b.rotation.set(s.pitch, s.yaw, -s.roll, 'YXZ')
    const h = clamp(w.alt / 28),
      r =
        (14 + 15 * h) *
        zoom *
        (impact?.explodes ? 1 + 0.28 * impact.severity * (1 - Math.exp(-impact.age * 4)) : 1)
    if (mode === 1) {
      eye.copy(b.position).add(V(0, 0.8, -0.4).applyQuaternion(b.quaternion))
      aim.copy(eye).add(V(0, -1, -0.05).applyQuaternion(b.quaternion))
    } else if (mode === 2) {
      aim.copy(b.position)
      eye
        .copy(aim)
        .addScaledVector(V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), r)
    } else {
      eye
        .copy(b.position)
        .add(V(Math.sin(s.yaw) * r, r * (l.station ? 1.34 : 0.29 + Math.sqrt(h) * 0.73), Math.cos(s.yaw) * r))
      aim.copy(b.position)
      aim.y -= Math.min(w.alt * 0.43 + 0.4, 14)
    }
  }
  if (!menu && mode !== 1) {
    // Lift the sight line over intervening terrain when pulling back near cliffs.
    for (let i = 1; i <= 16; i++) {
      const u = i / 16
      const floor = w.height(
        b.position.x + (eye.x - b.position.x) * u,
        b.position.z + (eye.z - b.position.z) * u,
      )
      eye.y = Math.max(eye.y, b.position.y + (floor + 0.85 - b.position.y) / u)
    }
  }
  b.visible = menu || (mode !== 1 && !impact?.explodes)
  ship.update(s, t, menu, impact)
  const { x, y, z } = b.position
  spot.position.set(x, y - 0.9, z)
  spot.target.position.set(x, 0, z)
  sun.position.set(x - 45, 18, z + 19)
  sun.target.position.set(x, 0, z)
  if (l.storm) sun.intensity = Math.sin(t * 1.71) > 0.985 && Math.sin(t * 45) > 0 ? 10 : 3
  if (l.rock) surface.rotation.y = w.time * l.rate
  animate(w.time)
  camera.position.lerp(eye, first || mode === 1 ? 1 : 1 - Math.exp(-dt * 9))
  first = false
  camera.up.set(0, 1, 0)
  if (mode === 1) camera.up.set(0, 0, -1).applyQuaternion(b.quaternion)
  camera.lookAt(aim)
  const shake =
    impact && !impact.miss
      ? (0.016 + 0.52 * impact.severity) * Math.exp(-3.8 * impact.age)
      : menu
        ? 0
        : s.burn * 0.025
  camera.position.x += (Math.random() - 0.5) * shake
  camera.position.y += (Math.random() - 0.5) * shake
  fx(b.position, menu ? y - 1.95 : w.alt, menu ? 0.9 : s.burn, dt, impact)
  stars.position.copy(camera.position)
  renderer.render(scene, camera)
}

// Called after rendering so the overlay follows this frame's smoothed camera.
// Use the horizontal projection of camera right for a top-down drift bearing.
export function padProjection(p, s) {
  const pos = V(p.x, p.y, p.z).project(camera)
  const right = V().setFromMatrixColumn(camera.matrixWorld, 0)
  const vx = s.vx - p.vx,
    vz = s.vz - p.vz
  return {
    x: pos.z > 1 ? 0.5 : (1 + pos.x) / 2,
    y: pos.z > 1 ? 0.5 : (1 - pos.y) / 2,
    bearing: Math.atan2(vx * right.x + vz * right.z, vx * right.z - vz * right.x),
  }
}
