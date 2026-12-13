import * as T from 'three'
import { noise, random } from './terrain.js'
import { mesh, texture, glow } from './lander.js'
function fbm(x, y) {
  let a = 0.52,
    v = 0
  for (let i = 0; i < 6; i++) {
    v += noise(x, y, 716) * a
    x = x * 2.09 + 7
    y = y * 2.09 - 13
    a *= 0.51
  }
  return v
}
const maps = new Map()
function planet(kind) {
  if (!maps.has(kind)) maps.set(kind, generate(kind))
  return maps.get(kind).clone()
}
function generate(kind) {
  return texture(640, 640, (c, n) => {
    const img = c.createImageData(n, n)
    for (let i = 0; i < n * n; i++) {
      const x = (i % n) / 320 - 1,
        y = Math.floor(i / n) / 320 - 1,
        q = x * x + y * y
      if (q > 1) continue
      const z = Math.sqrt(1 - q),
        u = Math.atan2(x, z),
        v = Math.asin(y)
      const day = Math.max(0, -0.81 * x - 0.59 * y - 0.16 * z)
      const land = fbm(3 * u, 3 * v + 21)
      const w = fbm(u * 5 + land * 3, v * 10 + land * 3)
      const cloud = Math.min(1, Math.max(0, (w - 0.42) * 4))
      const edge = (1 - z) ** 3
      let rgb
      if (kind === 'earth') {
        const sea = land < 0.56
        rgb = (sea ? [10, 76 * land + 33, 128 + 92 * land] : [70 + 72 * w, 100 + 75 * w, 118 + 55 * w]).map(
          (a, j) => a * (1 - cloud) + cloud * (220 + 35 * w) + [75, 150, 210][j] * edge,
        )
      } else {
        const k = 0.7 + 0.19 * Math.sin(26 * v + 3 * land) + 0.12 * Math.sin(85 * v + 6 * w)
        rgb = (kind === 'jupiter' ? [245, 172, 117] : [255, 224, 177]).map((a) => a * k)
      }
      for (let j = 0; j < 3; j++)
        img.data[i * 4 + j] =
          rgb[j] * (day ** 0.55 + 0.032) + [1, 5, 13][j] + edge * [37, 120, 220][j] * (day + 0.17)
      img.data[i * 4 + 3] = 255
    }
    c.putImageData(img, 0, 0)
  })
}
export function sky(scene, l, menu) {
  const group = new T.Group(),
    rng = random(l.seed)
  scene.add(group)
  scene.background = new T.Color(l.colors[1])
  if (!l.canyon && !l.dark) {
    const map = texture(1024, 512, (c, w, h) => {
      c.fillStyle = scene.background.getStyle()
      c.fillRect(0, 0, w, h)
      const img = c.getImageData(0, 0, w, h)
      for (let y = 65; y < 425; y++)
        for (let x = 0; x < w; x++) {
          const k = (y * w + x) * 4
          const band = Math.exp(-(((y * 2 - 474 - 110 * Math.sin(x * 0.014)) / 95) ** 2))
          const v = band * Math.max(0, fbm(x * 0.018, y * 0.018) - 0.31) ** 2
          img.data[k] += v * 135
          img.data[k + 1] += v * 200
          img.data[k + 2] += v * 325
        }
      c.putImageData(img, 0, 0)
    })
    mesh(
      group,
      new T.SphereGeometry(420, 64, 32),
      new T.MeshBasicMaterial({ map, side: T.BackSide, fog: false, depthWrite: false }),
    ).renderOrder = -4
    const pos = [],
      colors = []
    for (let i = 0; i < 16500; i++) {
      let a = rng() * Math.PI * 2,
        v = rng() * 2 - 1,
        r = 350 * Math.sqrt(1 - v * v)
      pos.push(Math.cos(a) * r, 350 * v, Math.sin(a) * r)
      const b = 0.04 + rng() ** 5 * 0.85
      colors.push(b * 0.85, b * 0.89, b)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const stars = new T.Points(
      g,
      new T.PointsMaterial({ vertexColors: true, size: 1.25, sizeAttenuation: false, fog: false }),
    )
    group.add(stars)
    for (let i = 0; i < 65; i++)
      glow(group, 0xbedcff, rng() * 450 - 225, rng() * 130, -245, rng() * 4 + 1).material.fog = false
  }
  if (l.planet) {
    const r = menu ? 18.8 : l.station ? 136 : l.planet === 'earth' ? 33 : 66
    const x = menu ? 18 : -56,
      y = menu ? 76 : l.station ? -137 : 31
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: planet(l.planet), fog: false, depthWrite: false }),
    )
    sprite.position.set(x, y, -244)
    sprite.scale.setScalar(r * 2)
    group.add(sprite)
    const halo = glow(group, 0x267eff, x, y, -246, r * 3.9)
    halo.material.fog = false
    halo.material.opacity = 0.65
    halo.renderOrder = -2
    if (l.planet === 'saturn') {
      for (let i = 0; i < 12; i++) {
        let o = mesh(
          group,
          new T.RingGeometry(r * 1.2 + i * 4, r * 1.2 + i * 4 + 3.7, 96),
          new T.MeshBasicMaterial({
            side: T.DoubleSide,
            color: 0xffdcba,
            fog: false,
            transparent: true,
            opacity: 0.25 + rng() * 0.53,
          }),
          x,
          y,
          -244,
        )
        o.rotation.set(1.37, 0.05, 0.36, 'ZXY')
      }
    }
  }
  if (l.storm || l.rock || l.canyon)
    for (let i = 0; i < (l.storm ? 2 : 1); i++) {
      const x = 74 + i * 37,
        y = l.rock ? 12 : 48 + i * 27
      mesh(
        group,
        new T.SphereGeometry(10 - i * 3, 24, 16),
        new T.MeshBasicMaterial({ color: 0xffefbf, fog: false }),
        x,
        y,
        -218,
      )
      glow(group, 0xff9d52, x, y, -210, 150).material.fog = false
    }
  return group
}
