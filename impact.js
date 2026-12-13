import * as T from 'three'
import { V, texture, glow } from './lander.js'
import { clamp, distance } from './physics.js'
import { noise } from './terrain.js'

// Ejecta follows the normal of the struck surface, with a bias along the skid.
export function impactEffects(scene, world) {
  const root = new T.Group()
  scene.add(root)
  root.visible = false
  const flash = new T.PointLight(0xff7a24, 0, 22)
  const bloom = glow(root, 0xff9839, 0, 0, 0, 1)
  root.add(flash)
  const fragments = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ metalness: 0.42, roughness: 0.38 }),
    72,
  )
  const sparks = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    250,
  )
  fragments.castShadow = true
  const pieces = []
  for (const batch of [fragments, sparks]) {
    batch.frustumCulled = false
    root.add(batch)
  }
  // Graded, noisy alpha lets hot gas cool into drifting, translucent soot.
  const cloud = texture(128, 128, (c) => {
    const data = c.createImageData(128, 128)
    for (let i = 0; i < 128 ** 2; i++) {
      const x = i % 128,
        y = i >> 7,
        r = Math.hypot(x - 64, y - 64) / 64
      const f = 0.51 * noise(x / 22, y / 22) + 0.29 * noise(x / 9, y / 9) + 0.2 * noise(x / 4, y / 4)
      const lum = 255 * (0.56 + f * 0.72)
      data.data.set(
        [lum, lum, lum, 255 * clamp((1 - r + (f - 0.55) * 0.75) * 1.6) * clamp((1 - r) * 5)],
        4 * i,
      )
    }
    c.putImageData(data, 0, 0)
  })
  // A few hot lobes break through the cooler ejecta and follow the initial impulse.
  const jets = Array.from({ length: 14 }, () => {
    const o = new T.Sprite(
      new T.SpriteMaterial({
        map: cloud,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    o.renderOrder = 3
    root.add(o)
    return { o }
  })
  const vapor = Array.from({ length: 58 }, () => {
    const o = new T.Sprite(new T.SpriteMaterial({ map: cloud, transparent: true, depthWrite: false }))
    root.add(o)
    return { o }
  })
  const rand = Math.random,
    polar = () => 2 * Math.PI * rand()
  const up = V(0, 1, 0),
    axis = V(0, 0, 1),
    orientation = new T.Quaternion()
  const origin = V(),
    center = V(),
    drift = V()
  const hot = new T.Color(0xfff7b4),
    fire = new T.Color(0xff5309),
    ash = new T.Color(0x292631)
  const groundDust = new T.Color(world.level.colors[0]).lerp(new T.Color(0xb5a99a), 0.42)
  let last, age, energy
  function begin(event, pos) {
    last = event
    age = 0
    const { explodes: blast, severity, damaged } = event
    const hard = damaged || event.type === 'crash'
    energy = blast ? 0.5 + 0.75 * severity : hard ? 0.32 + 0.36 * severity : 0.12
    const normal = V().copy(event.normal)
    orientation.setFromUnitVectors(up, normal)
    origin.copy(event.point).addScaledVector(normal, 0.12)
    center.copy(blast ? pos : origin)
    drift.set(event.vx, event.vy, event.vz).projectOnPlane(normal).clampLength(0, 11)
    flash.position.copy(center)
    bloom.position.copy(center)
    pieces.length = 0
    fragments.count = blast ? Math.floor(26 + 44 * severity) : hard ? Math.floor(2 + 8 * severity) : 0
    sparks.count = blast ? Math.floor(130 + 120 * severity) : hard ? Math.floor(28 + 85 * severity) : 0
    for (const batch of [fragments, sparks]) {
      const spark = batch === sparks
      for (let i = 0; i < batch.count; i++) {
        const a = polar(),
          speed = (spark ? 9 : 3) * (1 + rand() * 1.5) * energy
        const velocity = V(Math.cos(a), rand() * (spark ? 0.69 : 1.4) + 0.06, Math.sin(a))
          .applyQuaternion(orientation)
          .multiplyScalar(speed)
          .addScaledVector(drift, 0.35 + rand() * 0.58)
        const obj = new T.Object3D()
        obj.position.copy(spark ? origin : center).addScaledVector(velocity, 0.03)
        const size = (0.12 + rand() ** 2 * 0.77) * (blast ? 1 : 0.31)
        obj.scale.set(size, 0.05 + size * 0.15, size * (0.3 + rand()))
        const spin = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(24)
        pieces.push({
          obj,
          batch,
          i,
          spark,
          velocity,
          spin,
          life: (0.34 + rand() * 0.98) * (blast ? 1 : 0.64),
        })
        const color = spark
          ? rand() < 0.5
            ? 0xff8122
            : 0xffed9e
          : [0xdbd6cc, 0x242837, 0xff5616, 0x8992ac][i % 4]
        batch.setColorAt(i, new T.Color(color))
      }
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true
    }
    jets.forEach((j, i) => {
      const a = polar()
      j.v = V(Math.cos(a), 0.18 + rand(), Math.sin(a)).multiplyScalar(
        energy * (i < 5 ? 1.2 : 2.8 + rand() * 4),
      )
      j.v.applyQuaternion(orientation).addScaledVector(drift, 0.31)
      j.delay = i < 5 ? 0 : rand() * 0.31
      j.life = (0.48 + rand() * 0.61) * energy
      j.size = (i < 5 ? 3.25 : 1.28 + rand() * 0.8) * energy
      j.o.material.rotation = polar()
    })
    vapor.forEach((p, i) => {
      const a = polar()
      p.dust = i < 22
      p.o.visible = false
      p.active = p.dust || hard
      p.delay = p.dust ? rand() * 0.08 : rand() * (blast ? 0.29 : 0.55)
      p.life = p.dust ? 0.6 + rand() * 0.97 : 1.05 + rand() * 1.23
      const speed = p.dust ? 3 + rand() * 6 : rand() * 4.7
      p.v = V(Math.cos(a) * speed, p.dust ? rand() * 0.92 : 1 + rand() * 3, Math.sin(a) * speed)
        .applyQuaternion(orientation)
        .multiplyScalar(energy)
      p.v.addScaledVector(drift, p.dust ? 0.4 : 0.24)
      p.size = (p.dust ? 3 : blast ? 4.8 : 2.1) * (0.55 + rand() * 0.68) * energy
      p.o.material.rotation = polar()
    })
  }
  return (event, pos, dt) => {
    root.visible = !!event && !event.miss
    if (!root.visible) {
      last = null
      return
    }
    if (event !== last) begin(event, pos)
    age += dt
    const blast = event.explodes
    const flare = Math.exp(-age * (blast ? 4 : 10))
    flash.intensity = flare * energy * (blast ? 480 : 45)
    bloom.scale.setScalar(energy * (blast ? 21 : 3))
    bloom.material.opacity = flare * 1.5
    for (const j of jets) {
      const t = age - j.delay,
        u = t / j.life,
        o = j.o
      o.visible = blast && u > 0 && u < 1
      if (!o.visible) continue
      o.position.copy(center).addScaledVector(j.v, t)
      o.scale.setScalar(j.size * (0.35 + Math.sin(Math.PI * u)))
      o.material.color.copy(hot).lerp(fire, clamp(u * 1.55))
      o.material.opacity = 1.25 * (1 - u)
    }
    for (const p of vapor) {
      const u = (age - p.delay) / p.life,
        o = p.o
      o.visible = p.active && u >= 0 && u < 1
      if (!o.visible) continue
      const t = u * p.life
      o.position.copy(p.dust ? origin : center).addScaledVector(p.v, t / (1 + t * 0.48))
      if (!p.dust) o.position.y += t * t * 0.45
      o.scale.setScalar(p.size * (0.27 + 1.7 * Math.sqrt(u)))
      o.material.rotation += dt * 0.47
      const color = o.material.color
      if (p.dust) color.copy(groundDust)
      else if (blast)
        color
          .copy(hot)
          .lerp(fire, clamp(u * 5))
          .lerp(ash, clamp((u - 0.13) * 3.45))
      else color.copy(ash)
      o.material.opacity = (p.dust ? 0.27 : blast ? 0.89 : 0.32) * (1 - u) ** 1.4
    }
    for (const { obj, batch, i, spark, velocity: v, spin, life } of pieces) {
      const p = obj.position
      if (spark && age > life) obj.scale.setScalar(0)
      else {
        v.y -= world.level.g * dt
        v.multiplyScalar(Math.exp(-world.level.drag * dt))
        p.addScaledVector(v, dt)
        let floor = world.height(p.x, p.z)
        for (const pad of world.pads) if (distance(p, pad) < pad.r) floor = Math.max(floor, pad.y)
        floor += spark ? 0.024 : 0.095
        if (p.y < floor && v.y < 0) {
          p.y = floor
          v.y *= -0.32
          v.x *= 0.65
          v.z *= 0.65
          spin.multiplyScalar(0.52)
        }
        if (spark) {
          const width = 0.033 * (1 - age / life)
          obj.scale.set(width, width, 0.055 + v.length() * 0.033)
          obj.quaternion.setFromUnitVectors(axis, v.clone().normalize())
        } else {
          obj.rotation.x += spin.x * dt
          obj.rotation.y += spin.y * dt
          obj.rotation.z += spin.z * dt
        }
      }
      obj.updateMatrix()
      batch.setMatrixAt(i, obj.matrix)
    }
    fragments.instanceMatrix.needsUpdate = sparks.instanceMatrix.needsUpdate = true
  }
}
