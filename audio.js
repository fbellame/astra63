let ctx,
  master,
  engine,
  rcs,
  bed,
  lastAlarm = 0
function voice(freq, type = 'sine') {
  const osc = ctx.createOscillator(),
    gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.value = 0
  osc.connect(gain).connect(master)
  osc.start()
  return { osc, gain: gain.gain }
}
function noise(hz, loop = true) {
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain()
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
    data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  src.buffer = buf
  src.loop = loop
  filter.type = 'lowpass'
  filter.frequency.value = hz
  gain.gain.value = 0
  src.connect(filter).connect(gain).connect(master)
  src.start()
  return gain.gain
}
export function enable(prefs) {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
    engine = noise(260)
    rcs = noise(4800)
    bed = [voice(49), voice(74)]
  }
  if (ctx.state === 'suspended') ctx.resume()
  master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.volume, ctx.currentTime, 0.02)
}
export function sound(type) {
  if (!ctx) return
  const now = ctx.currentTime
  const notes = {
    land: [330, 440, 554, 660],
    perfect: [440, 554, 659, 880, 1108],

    gem: [740, 988],
    alarm: [810, 810],
    click: [520],
  }
  notes[type].forEach((f, i) => {
    const { osc, gain } = voice(f, type === 'alarm' ? 'square' : 'sine'),
      t = now + i * 0.118
    gain.setValueAtTime(0, t)
    gain.linearRampToValueAtTime(0.105, t + 0.01)
    gain.exponentialRampToValueAtTime(0.0001, t + (type === 'click' ? 0.09 : 0.48))
    osc.stop(t + 0.5)
  })
}
export function audio(w, live, warn) {
  if (!ctx) return
  const t = ctx.currentTime
  engine.setTargetAtTime(live ? w.s.burn * 1.5 : 0, t, 0.045)
  rcs.setTargetAtTime(live ? w.s.rcs * 0.13 : 0, t, 0.035)
  bed.forEach(({ osc, gain }, i) => {
    osc.frequency.value = (48 + (w.level.seed - 63) * 3.4) * (i ? 1.502 : 1)
    gain.setTargetAtTime(live ? 0.048 + 0.013 * Math.sin(w.time * 0.84 + i) : 0, t, 0.26)
  })
  if (live && warn && t > lastAlarm + 1.4) {
    lastAlarm = t
    sound('alarm')
  }
}

// Separate the low thump, metallic gear chatter and the longer blast tail.
export function impactSound(hit) {
  if (!ctx || hit.miss) return
  const t = ctx.currentTime,
    blast = hit.explodes,
    force = hit.severity
  const thump = voice(blast ? 144 : 90)
  thump.osc.frequency.exponentialRampToValueAtTime(blast ? 26 : 48, t + 0.26)
  thump.gain.setValueAtTime(0.14 + force * 0.56, t)
  thump.gain.exponentialRampToValueAtTime(0.001, t + (blast ? 1 : 0.32))
  thump.osc.stop(t + 1)
  if (!blast && !hit.damaged && hit.type === 'land') return
  const burst = noise(blast ? 900 : 2100, false)
  burst.setValueAtTime(blast ? 0.7 + 1.25 * force : 0.15 + force * 0.35, t)
  burst.exponentialRampToValueAtTime(0.001, t + (blast ? 1.78 : 0.33 + Math.min(hit.horizontal * 0.08, 0.55)))
  for (let i = 0; i < (blast ? 7 : 3); i++) {
    const when = t + 0.06 + i * (blast ? 0.128 : 0.063)
    const bell = voice((blast ? 82 : 390) * (1 + Math.random() * 2.1), 'triangle')
    bell.gain.setValueAtTime(0.1 / (i + 1), when)
    bell.gain.exponentialRampToValueAtTime(0.0001, when + 0.21)
    bell.osc.stop(when + 0.22)
  }
}
