import * as T from 'three'
import { V, texture } from './lander.js'
import { impactEffects } from './impact.js'
export function effects(scene, world) {
  const impact = impactEffects(scene, world)
  const n = 180,
    xyz = new Float32Array(n * 3),
    colors = new Float32Array(n * 3)
  const g = new T.BufferGeometry()
  const a = new T.BufferAttribute(xyz, 3),
    b = new T.BufferAttribute(colors, 3)
  g.setAttribute('position', a)
  g.setAttribute('color', b)
  const map = texture(32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, 'white')
    g.addColorStop(1, 'transparent')
    c.fillStyle = g
    c.fillRect(0, 0, 32, 32)
  })
  const cloud = new T.Points(
    g,
    new T.PointsMaterial({
      size: 0.85,
      transparent: true,
      opacity: 0.18,
      blending: T.AdditiveBlending,
      vertexColors: true,
      depthWrite: false,
      map,
    }),
  )
  cloud.frustumCulled = false
  scene.add(cloud)
  const dust = Array.from({ length: n }, () => ({ p: V(), v: V(), t: 0 }))
  let i = 0
  function emit(start, vel, r, g, b, t) {
    const d = dust[i]
    d.p.copy(start)
    d.v.copy(vel)
    d.t = t
    colors.set([r, g, b], i * 3)
    i = (i + 1) % n
  }
  return (pos, alt, f, dt, event) => {
    const rand = () => Math.random() - 0.5
    impact(event, pos, dt)
    if (f && !event)
      for (let j = 0; j < Math.ceil(dt * 75); j++) {
        emit(
          V(pos.x + rand() * 0.52, pos.y - 1.8, pos.z + rand() * 0.52),
          V(rand(), -4, rand()),
          0.38,
          0.71,
          1,
          0.41,
        )
        if (alt < 5)
          emit(
            V(pos.x, pos.y - 1.8 - alt, pos.z),
            V(rand() * 10, Math.random() * 0.92, rand() * 10),
            0.55,
            0.59,
            0.66,
            1.05,
          )
      }
    dust.forEach((d, i) => {
      d.t -= dt
      if (d.t <= 0) a.setXYZ(i, 0, -500, 0)
      else {
        d.p.addScaledVector(d.v, dt)
        a.setXYZ(i, d.p.x, d.p.y, d.p.z)
      }
    })
    a.needsUpdate = b.needsUpdate = true
  }
}
