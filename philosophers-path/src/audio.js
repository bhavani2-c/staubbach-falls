// All sources are synthesized locally. The longer textures are generated once,
// then mixed at independent rates and positions by the Web Audio rendering thread.
const SR = 24000
const TAU = Math.PI * 2
const rand = Math.random
const hz = midi => 440 * 2 ** ((midi - 69) / 12)
const clamp = x => Math.max(0, Math.min(1, x))
const noise = () => rand() - rand()

function gain(output, level) {
  const g = output.context.createGain()
  g.gain.value = level
  g.connect(output)
  return g
}

function stereo(output, pan) {
  const p = output.context.createStereoPanner()
  p.pan.value = pan
  p.connect(output)
  return p
}

function play(output, buffer, when, rate = 1, loop = false) {
  const node = output.context.createBufferSource()
  node.buffer = buffer
  node.playbackRate.value = rate
  node.loop = loop
  node.connect(output)
  node.start(when, loop ? rand() * buffer.duration : 0)
  return node
}

// Damped modes of a struck object or string. Use a recurrence to avoid
// evaluating a trigonometric function per sample of every partial.
function mode(samples, start, frequency, amplitude, decay) {
  const w = TAU * frequency / SR
  const r = Math.exp(-1 / (SR * decay))
  const a = 2 * Math.cos(w) * r, b = -r * r
  let v = amplitude * Math.sin(w), u = 0
  const end = Math.min(samples.length, start + Math.ceil(7 * SR * decay))
  for (let i = start; i < end; i++) {
    samples[i] += v
    const next = a * v + b * u
    u = v
    v = next
  }
}

function texture(ctx, seconds, water) {
  const buffer = ctx.createBuffer(1, Math.floor(seconds * SR), SR)
  const s = buffer.getChannelData(0)
  let bass = 0, low = 0, mid = 0, high = 0, wash = 0, flutter = 0
  for (let i = 0; i < s.length; i++) {
    const n = noise()
    bass += .017 * (n - bass)
    low += .057 * (n - low)
    mid += .18 * (n - mid)
    high += .69 * (n - high)
    if (i % 480 === 0) {
      wash += .034 * (noise() - wash)
      flutter += .29 * (noise() - flutter)
    }
    s[i] = water
      ? (.33 * (mid - bass) + .083 * (high - mid)) * (1 + 1.8 * wash + .39 * flutter)
      : (low - bass + .15 * (mid - low) + .036 * (high - mid)) * (1 + 2 * wash + .42 * flutter)
  }
  if (water) {
    // Overlapping groups of tiny rising bubble resonances, each with a
    // different radius and lifetime. The largest ones are the least common.
    for (let j = 0; j < 74 * seconds; j++) {
      const onset = Math.floor(rand() * s.length)
      const base = 470 + 2150 * rand() ** 1.48
      const level = .027 + .095 * rand() ** 2
      for (let k = 0; k < 9; k++) {
        const start = onset + Math.floor(rand() ** 2 * SR * .11)
        const f = base * (.83 + rand() * 1.38)
        const life = SR * (.0013 + (4 + rand() * 7) / f)
        const sweep = (.01 + .039 * rand()) / life
        const end = Math.min(s.length - start, Math.floor(4.6 * life))
        // Sweep the resonator coefficient as each trapped bubble contracts.
        const r = Math.exp(-1 / life), w = TAU * f / SR
        const a = 2 * Math.cos(w) * r, b = -r * r
        const delta = 2 * r * Math.sin(w) * w * sweep
        let v = level * rand() * Math.sin(w), u = 0
        for (let i = 0; i < end; i++) {
          s[start + i] += v * Math.min(1, i / 28)
          const next = (a - i * delta) * v + b * u
          u = v
          v = next
        }
      }
    }
  }
  let sum = 0
  for (let i = 0; i < s.length; i++) sum += s[i] * s[i]
  const scale = .14 * Math.sqrt(s.length / sum)
  for (let i = 0; i < s.length; i++) s[i] *= scale * Math.min(1, i / 150, (s.length - i - 1) / 150)
  return buffer
}

function shoe(ctx) {
  const buffer = ctx.createBuffer(1, Math.ceil(.35 * SR), SR)
  const s = buffer.getChannelData(0)
  const roll = .049 + .043 * rand()
  for (const [t, strength] of [[.011, 1], [roll, .55 + rand() * .24]]) {
    const at = Math.floor(t * SR)
    for (const [f, level, decay] of [[101, .36, .025], [162, .31, .022], [420, .19, .014], [1390, .12, .009]]) {
      mode(s, at, f * (.86 + .25 * rand()), strength * level, decay)
    }
    let soft = 0, hard = 0
    for (let i = 0; i < SR * .2; i++) {
      const n = noise()
      soft += .082 * (n - soft)
      hard += .72 * (n - hard)
      s[at + i] += (1.66 * soft + .41 * hard) * strength * Math.exp(-i / (SR * .023))
    }
    // Small, irregular contacts as the sole rolls across grit.
    for (let j = 0; j < 45; j++) {
      const delay = rand() ** 1.6
      mode(s, at + Math.floor(delay * .133 * SR), 850 + rand() * 5100,
        .116 * rand() * (1 - delay), .00085 + rand() * .002)
    }
  }
  return buffer
}

function string(ctx, key, pluck) {
  const f = hz(key)
  const buffer = ctx.createBuffer(1, SR * (pluck ? 4 : 7), SR)
  const s = buffer.getChannelData(0)
  // A felt hammer excites coupled unison strings. For a pluck, the point
  // where the finger leaves the string sets the spectral notches instead.
  const partials = key < 57
    ? [.83, .8, .52, .27, -.19, .084, -.04, -.027, -.09, -.047, -.07, -.04]
    : [1, .42, -.16, -.068, .054, -.022, .009, .002, .014, .015]
  for (let n = 1; n <= (pluck ? 19 : partials.length); n++) {
    const partial = n * f * Math.sqrt(1 + (pluck ? .00009 : .00029) * n * n)
    if (partial > 10500) break
    if (pluck) {
      mode(s, 0, partial, 1.81 * Math.sin(n * .47) / n ** 1.42, .69 / (1 + .45 * (n - 1)))
    } else {
      const strength = partials[n - 1], decay = 1.29 / n ** .68
      const delay = Math.floor(SR * .32 * rand() / partial)
      mode(s, delay, partial, strength * .43, decay)
      mode(s, delay + 3, partial * 1.00113, strength * .48, decay * .66)
      mode(s, delay + 2, partial * .99831, strength * .61, decay * .08)
    }
  }
  if (!pluck) {
    // Soundboard and keybed transients.
    mode(s, 0, 103, .219, .069)
    mode(s, 0, 199, .189, .036)
    mode(s, 0, 369, .125, .017)
    mode(s, 0, 872, .102, .026)
  }
  let felt = 0
  for (let i = 0; i < s.length; i++) {
    if (i < SR * .12) {
      felt += (noise() - felt) * (pluck ? .64 : .089)
      s[i] += (pluck ? .53 : 1.45) * felt * Math.exp(-i / 730)
    }
    const attack = pluck ? 34 : 178
    s[i] *= Math.min(1, i / attack, (s.length - i - 1) / 4300)
  }
  return buffer
}

function warbler(ctx, reply) {
  const b = ctx.createBuffer(1, Math.ceil(2.1 * SR), SR)
  const s = b.getChannelData(0)
  function syllable(t, length, f0, f1, arch, volume) {
    let phase = 0, breath = 0
    const offset = Math.floor(SR * t)
    for (let i = 0; i < SR * length; i++) {
      const p = i / (SR * length)
      breath += .08 * (noise() - breath)
      const freq = f0 + (f1 - f0) * p + arch * Math.sin(Math.PI * p)
      phase += TAU / SR * freq * (1 + .006 * Math.sin(i * .009) + .026 * breath)
      s[offset + i] += volume * Math.sin(Math.PI * p) ** .65 *
        (Math.sin(phase) + .093 * Math.sin(phase * 2) + .13 * breath)
    }
  }
  if (reply) {
    for (let i = 0; i < 5; i++) syllable(.15 * i, .102, 2760 - i * 98, 1910, 680, .48 - i * .05)
  } else {
    // The sustained, rising "ho" and short, more inflected "hokekyo".
    syllable(0, .73, 985, 1340, 115, .62)
    syllable(.87, .104, 1160, 1760, 120, .81)
    syllable(.996, .127, 2150, 1670, 540, 1)
    syllable(1.134, .26, 1350, 1080, 960, .86)
  }
  return b
}

function reflections(output) {
  const ctx = output.context
  const sr = ctx.sampleRate
  const impulse = ctx.createBuffer(2, Math.floor(sr * 2.45), sr)
  for (let ch = 0; ch < 2; ch++) {
    const s = impulse.getChannelData(ch)
    let air = 0
    for (let i = Math.floor(.029 * sr); i < s.length; i++) {
      air += .31 * (noise() - air)
      s[i] = air * .026 * Math.sqrt(48000 / sr) * Math.exp(-i / (sr * .377))
    }
  }
  const room = ctx.createConvolver()
  room.normalize = false
  room.buffer = impulse
  room.connect(output)
  return room
}

// Six beats per phrase. Chord, felt piano entries [beat, MIDI note, strength],
// then koto responses. Leave rests for the birds and water.
const SCORE = [
  [[50, 57, 64], [[0, 50, .7], [.15, 57, .5], [1, 66], [2.5, 69, .8], [3, 71, .88]], [[4.5, 76]]],
  [[47, 54, 62], [[0, 47, .72], [1, 66, .74], [2.5, 64, .65], [3, 62, .8]], []],
  [[43, 50, 59], [[0, 55, .65], [.48, 62, .68], [2, 69, .91]], [[3.5, 71], [4, 74]]],
  [[45, 52, 62], [[0, 52, .56], [1.5, 64, .82], [3, 62, .66]], []],
  [[50, 57, 66], [[0, 50, .65], [1, 66], [2.5, 69, .76], [3, 74, .89], [4.5, 76, .62]], []],
  [[42, 54, 61], [[0, 54, .68], [.55, 61, .6], [1, 69, .89], [3, 66, .75]], [[4.5, 69], [5, 71]]],
  [[43, 50, 59], [[0, 55, .61], [.14, 62, .62], [2, 64, .85], [3, 62, .9]], [[5, 74]]],
  [[45, 57, 64], [[0, 57, .6], [1.5, 59, .86], [3, 57, .65]], []],
  [[47, 54, 62], [[0, 47, .67], [.12, 54, .5], [2, 62, .8]], [[1, 71], [2.5, 74], [3, 78]]],
  [[50, 57, 64], [[0, 50, .7], [1.5, 69, .75], [2, 71, .78], [3, 66, .92]], []],
  [[43, 50, 59], [[0, 55, .62], [2, 62, .77], [3.5, 64, .64]], [[.5, 74], [1, 71]]],
  [[45, 52, 62], [[0, 52, .63], [.25, 57, .48], [1.5, 62, .77], [3, 64, .66]], []],
  [[43, 50, 59], [[0, 55, .6], [.25, 62, .56], [1, 71, .9], [2.5, 74, .68], [3, 69, .81]], []],
  [[45, 52, 64], [[0, 57, .68], [1, 66, .75], [2, 64, .78]], [[3, 71], [4.5, 69]]],
  [[50, 57, 66], [[0, 50, .7], [.16, 57, .52], [1.5, 64, .58], [2, 62, .84]], [[3.5, 66]]],
  [[50, 57, 64], [[0, 57, .5], [1, 62, .62]], []]
]

export class SpringAudio {
  constructor() {
    this.enabled = false
    this.music = true
    this.pose = {x: -2.52, y: 1.57, z: 8, yaw: .126}
    this.foot = 1
    this.phrase = 0
  }

  init() {
    const ctx = this.ctx = new AudioContext({latencyHint: 'interactive'})
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -13
    limiter.knee.value = 8
    limiter.ratio.value = 5
    limiter.attack.value = .004
    limiter.release.value = .19
    limiter.connect(ctx.destination)
    this.master = gain(limiter, 0)
    const room = reflections(this.master)
    this.musicBus = gain(this.master, this.music ? 1 : 0)
    this.musicBus.connect(gain(room, .74))
    this.birds = gain(this.master, 1)
    this.birds.connect(gain(room, .39))
    this.feet = gain(this.master, 1)
    this.feet.connect(gain(room, .09))

    const ripples = [texture(ctx, 9.46, true), texture(ctx, 13.13, true)]
    this.streams = Array.from({length: 4}, (_, i) => {
      const pan = stereo(this.master, 0)
      const level = gain(pan, 0)
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.Q.value = -.8
      filter.connect(level)
      play(filter, ripples[i % 2], 0, .91 + i * .055, true)
      return {pan: pan.pan, level: level.gain, cutoff: filter.frequency}
    })
    this.wind = [-.88, .88].map(side => {
      const layer = gain(stereo(this.master, side), 0)
      play(layer, texture(ctx, 12 + side, false), 0, 1, true)
      return layer.gain
    })
    this.shoes = Array.from({length: 6}, () => shoe(ctx))
    this.calls = [warbler(ctx, false), warbler(ctx, true)]
    this.keys = [50, 62, 71].map(key => string(ctx, key, false))
    this.koto = string(ctx, 72, true)
    this.timbre = ctx.createPeriodicWave([0, 0, 0, 0, 0, 0], [0, 1, .34, .14, .052, .035])
    this.nextBird = ctx.currentTime + 3.8
    this.nextPhrase = ctx.currentTime + .51
    this.reply = false
    document.addEventListener('visibilitychange', () => this.sync())
  }

  async setEnabled(enabled) {
    this.enabled = enabled
    if (enabled && !this.ctx) this.init()
    if (this.ctx) await this.sync()
  }

  async sync() {
    const ctx = this.ctx
    clearTimeout(this.pause)
    clearInterval(this.timer)
    if (this.enabled && !document.hidden) {
      const resumed = ctx.resume()
      this.update(this.pose)
      this.schedule()
      this.timer = setInterval(() => this.schedule(), 260)
      this.master.gain.setTargetAtTime(.95, ctx.currentTime, .13)
      await resumed
    } else {
      this.master.gain.setTargetAtTime(0, ctx.currentTime, .024)
      this.pause = setTimeout(() => ctx.suspend(), 165)
    }
  }

  setMusic(enabled) {
    this.music = enabled
    if (this.ctx) this.musicBus.gain.setTargetAtTime(enabled ? 1 : 0, this.ctx.currentTime, .12)
  }

  update({x, y, z, yaw}) {
    this.pose = {x, y, z, yaw}
    if (!this.enabled || !this.ctx || document.hidden) return
    const now = this.ctx.currentTime
    const bridge = clamp(1 - Math.min(Math.abs(z + 11.5), Math.abs(z + 41), Math.abs(z - 23)) / 3)
    // Four positions along a line source. The raised cosine crossfade goes to
    // zero where a source wraps to its next location along the canal.
    this.streams.forEach(({pan, level, cutoff}, i) => {
      const dx = (i % 2 ? .72 : -.72) - x
      const dz = ((i * 4.5 - z + 99) % 18) - 9
      const distance = Math.hypot(dx, y + 1.06, dz)
      const proximity = 1 / (1 + .049 * dx * dx)
      const weight = .5 + .5 * Math.cos(Math.PI * dz / 9)
      pan.setTargetAtTime(.96 * (dx * Math.cos(yaw) + dz * Math.sin(yaw)) / distance, now, .049)
      level.setTargetAtTime(.278 * proximity * weight * (1 + .29 * bridge), now, .073)
      cutoff.setTargetAtTime(1600 + 4100 * proximity, now, .14)
    })
    this.wind.forEach((volume, i) => {
      const t = now + i * .83
      const gust = 1 + .29 * Math.sin(.65 * t) + .21 * Math.sin(1.28 * t + .76) + .12 * Math.sin(2.7 * t + i)
      volume.setTargetAtTime(.084 * gust, now, .17)
    })
  }

  step(speed) {
    if (!this.enabled || !this.ctx || document.hidden) return
    this.foot *= -1
    const strength = (.134 + .14 * clamp(speed / 2.2)) * (.84 + rand() * .27)
    const out = gain(stereo(this.feet, this.foot * .16), strength)
    play(out, this.shoes[Math.floor(rand() * this.shoes.length)], this.ctx.currentTime, .87 + .23 * rand())
  }

  // Schedule against the audio clock, independently of rendering frame rate.
  schedule() {
    const now = this.ctx.currentTime
    if (this.nextPhrase < now + .8) {
      const start = Math.max(now + .04, this.nextPhrase)
      const beat = 1.055 + .028 * noise()
      const [chord, piano, plucks] = SCORE[this.phrase++ % SCORE.length]
      this.nextPhrase = start + 6 * beat
      this.pad(start, beat, chord)
      for (const [offset, key, velocity = 1] of piano) {
        const register = key < 57 ? 0 : key < 67 ? 1 : 2
        const rate = hz(key) / hz([50, 62, 71][register])
        const out = gain(stereo(this.musicBus, (key - 61) * .018), .050 * velocity * (1 + .1 * noise()))
        play(out, this.keys[register], start + offset * beat + .017 * rand(), rate)
      }
      for (const [offset, key] of plucks) {
        const out = gain(stereo(this.musicBus, -.36), .035 * (1 + .13 * noise()))
        const t = start + offset * beat + .026 * rand()
        const node = play(out, this.koto, t, hz(key) / hz(72))
        node.detune.setValueAtTime(11, t)
        node.detune.exponentialRampToValueAtTime(.5, t + .077)
        if (rand() < .32) {
          node.detune.linearRampToValueAtTime(41, t + .4)
          node.detune.linearRampToValueAtTime(0, t + .71)
        }
      }
    }
    if (this.nextBird < now + .55) {
      const {x, z, yaw} = this.pose
      const dx = (rand() < .5 ? 1 : -1) * (7 + rand() * 5) - x
      const dz = Math.round(z / 12) * 12 + noise() * 13 - z
      const pan = .85 * (dx * Math.cos(yaw) + dz * Math.sin(yaw)) / Math.hypot(dx, dz, 5)
      const out = gain(stereo(this.birds, pan), .045 * (.67 + .4 * rand()))
      play(out, this.calls[+this.reply], Math.max(now, this.nextBird), .91 + .22 * rand())
      this.reply = !this.reply && rand() < .63
      this.nextBird = now + (this.reply ? 4 + rand() * 3 : 14 + rand() * 16)
    }
  }

  pad(start, beat, chord) {
    for (const side of [-1, 1]) {
      const layer = gain(stereo(this.musicBus, side * .73), 0)
      layer.gain.setValueAtTime(0, start)
      layer.gain.linearRampToValueAtTime(.012, start + 2.8 * beat)
      layer.gain.linearRampToValueAtTime(.009, start + 5 * beat)
      layer.gain.linearRampToValueAtTime(0, start + 8 * beat)
      for (const key of chord) {
        const osc = this.ctx.createOscillator()
        osc.setPeriodicWave(this.timbre)
        osc.frequency.value = hz(key)
        osc.detune.value = side * (1.8 + rand() * 2.4)
        osc.connect(layer)
        osc.start(start)
        osc.stop(start + 8 * beat)
      }
    }
  }
}
