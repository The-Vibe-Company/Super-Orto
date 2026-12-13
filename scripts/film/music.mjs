// Original scores for the two Super Orto films. All sounds are generated here.
// node scripts/film/music.mjs [extrait] · no music tracks or samples.
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resonance } from './resonance.mjs'
const short = process.argv.includes('extrait')
const rate = 48000,
  frames = (short ? 16 : 32) * rate
const { PI, sin, cos, exp, min, max, tanh } = Math
const TAU = 2 * PI
const hz = (note) => 440 * 2 ** ((note - 69) / 12)
const left = new Float32Array(frames),
  right = new Float32Array(frames)
let seed = 5423
function white() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2147483648 - 1
}
function voice(at, length, amplitude, pan, sample) {
  const first = Math.round(at * rate),
    end = Math.min(frames, first + Math.round(length * rate))
  const l = amplitude * cos((PI / 4) * (pan + 1)),
    r = amplitude * sin((PI / 4) * (1 + pan))
  for (let i = first; i < end; i++) {
    const t = (i - first) / rate
    const val = sample(t) * min(1, (length - t) * 45)
    if (i >= 0) {
      left[i] += val * l
      right[i] += val * r
    }
  }
}
function mallet(time, n, level, pan, ring = 0.98) {
  const w = TAU * hz(n)
  voice(time, ring * 2.7, level, pan, (t) => {
    const age = t / ring
    const u = w * t + 0.29 * exp(-age * 18) * sin(2.003 * w * t)
    const glass = sin(w * t * 3.017) * 0.15 * exp(-age * 8) + sin(w * t * 5.04) * 0.044 * exp(-age * 13)
    return (
      (1 - exp(-t * 135)) *
      (exp(-3.65 * age) * sin(u) + 0.17 * exp(-age * 5.78) * sin(2.002 * u) + glass)
    )
  })
}
function breath(time, n, level, pan) {
  const w = TAU * hz(n)
  voice(time, 3.8, level, pan, (t) => {
    const env = ((1 - exp(-6 * t)) * exp(-0.71 * t)) / (1 + exp((t - 2.37) * 3.2))
    const a = w * t + 0.026 * sin(3.21 * t)
    return (
      env * (sin(0.9988 * a) + sin(1.0016 * a) + 0.45 * sin(2.002 * a) + 0.114 * sin(3.002 * a)) * 0.47
    )
  })
}
function bass(time, n, level, duration = 1.34) {
  const w = TAU * hz(n)
  voice(time, duration, level, 0, (t) => {
    const p = w * t + 0.11 * (1 - exp(-t * 76))
    return (
      (1 - exp(-35 * t)) *
      exp(-1.87 * t) *
      (sin(p) + 0.42 * sin(2 * p) * exp(-t * 1.52) + 0.13 * sin(3 * p) * exp(-6 * t))
    )
  })
}
function pulse(time, level) {
  voice(time, 0.59, level, 0, (t) => {
    const phase = TAU * (53 * t + 3.1 * (1 - exp(-t * 33)))
    return (1 - exp(-t * 290)) * exp(-t * 10.6) * (sin(phase) + 0.11 * sin(phase * 2))
  })
}
function tick(time, level, pan, open = false) {
  let low = 0,
    air = 0
  voice(time, open ? 0.34 : 0.156, level, pan, (t) => {
    const x = white()
    low += 0.35 * (x - low)
    air += 0.84 * (x - air)
    return (air - low) * exp(-t * (open ? 20 : 47)) * (1 - exp(-t * 600))
  })
}
function snap(time, level) {
  for (const [a, b] of [
    [-0.006, -0.28],
    [0.006, 0.31],
    [0.018, 0.06],
  ]) {
    let low = 0,
      high = 0
    voice(time + a, 0.21, level, b, (t) => {
      const v = white()
      low += 0.14 * (v - low)
      high += 0.47 * (v - high)
      return (high - low + 0.085 * sin(t * TAU * (704 - 360 * t))) * exp(-t * 33) * (1 - exp(-t * 1700))
    })
  }
}
function wind(center, duration, amount, pan) {
  let l = 0,
    h = 0
  voice(center - 0.57 * duration, duration, amount, pan, (t) => {
    const phase = t / duration
    const x = white()
    const envelope = sin(PI * phase) ** 4
    l += (0.006 + phase * 0.032) * (x - l)
    h += (0.032 + 0.21 * envelope) * (x - h)
    return (h - l) * envelope
  })
}
// "Reflets" · 16 bars at 120 BPM for the full-length film.
function reflets() {
  // Bass, middle voices and a responding figure, in D major.
  const bars = [
    [38, [54, 57, 61, 64], [74, 81, 78]],
    [37, [52, 57, 61, 69], [76, 73]],
    [31, [50, 54, 59, 69], [74, 78, 81]],
    [33, [52, 57, 62, 69], [76, 83]],
    [35, [50, 54, 57, 62], [78, 76]],
    [33, [54, 57, 62, 66], [74, 78]],
    [31, [54, 57, 59, 62], [74, 81, 83]],
    [33, [52, 57, 61, 64], [81, 76, 73]],
    [35, [54, 57, 62, 64], [74, 76, 78]],
    [30, [49, 52, 57, 61], [81, 73]],
    [31, [50, 54, 57, 59], [83, 81, 78]],
    [38, [50, 54, 57, 64], [76, 74]],
    [31, [54, 59, 62, 69], [78, 74, 83]],
    [33, [52, 57, 62, 64], [81, 76, 73]],
    [38, [54, 57, 61, 64], [74, 81, 78]],
    [38, [50, 54, 57, 62], [74]],
  ]
  for (const [bar, [low, notes, phrase]] of bars.entries()) {
    const at = 2 * bar
    const weight = bar === 15 ? 0.32 : bar < 2 || bar === 8 ? 0.72 : 1
    for (const [i, n] of notes.entries()) {
      const p = [-0.48, 0.45, -0.69, 0.68][i]
      breath(at - 0.078 + i * 0.028, n, 0.052 * weight, p)
      mallet(at + i * 0.014, n, 0.064 * weight, p * 0.61, 1.35)
    }
    bass(at, low, 0.17 * weight, 1.9)
    if (bar > 1 && bar < 14) {
      bass(at + 1.246, low + 12, 0.098, 0.69)
      if (bar % 4 !== 0) bass(at + 0.752, low, 0.067, 0.41)
    }
    const onset =
      bar === 15 ? [0] : bar === 5 ? [0.554, 1.28] : bar % 2 ? [0.27, 1.012, 1.5] : [0.015, 0.758, 1.264]
    for (const [i, n] of phrase.entries()) {
      mallet(
        at + onset[i],
        n,
        (i === 0 ? 0.104 : 0.077) * (bar === 15 ? 0.73 : 1),
        i === 0 ? -0.08 : i === 1 ? 0.26 : -0.34,
        bar < 2 || bar >= 14 ? 1.56 : 1.04,
      )
    }
    if (bar > 1 && bar < 14 && bar !== 8) {
      pulse(at, 0.22)
      pulse(at + 1, 0.159)
      if (bar % 2 === 0) pulse(at + 1.746, 0.085)
      if (bar !== 9) snap(at + 0.501, 0.042)
      snap(at + 1.503, 0.049)
      for (let j = 0; j < 8; j++) {
        const when = at + j * 0.25 + (j % 2 ? 0.014 : 0)
        tick(when, j % 2 ? 0.036 : 0.015, j % 2 ? 0.43 : -0.4, j === 7)
        if (j % 2 && bar !== 9)
          mallet(when, notes[(7 - j) / 2] + 12, 0.028, j === 3 ? -0.51 : 0.49, 0.46)
      }
    } else if (bar !== 15) pulse(at, 0.15)
  }
  for (const t of [4, 8, 12, 16, 20, 24, 28]) {
    wind(t - 0.08, 0.821, 0.092, -0.54)
    wind(t + 0.027, 0.68, 0.079, 0.52)
  }
  // Two pitches of the waiting room's optional bell.
  for (const [i, n] of [74, 81].entries())
    voice(
      9.78 + 0.17 * i,
      1.15,
      0.095,
      0.07,
      (t) => sin(hz(n) * TAU * t) * (1 - exp(-t * 73)) * exp(-5.43 * t),
    )
  for (const at of [5.98, 13.98, 21.98, 25.98]) {
    wind(at, 0.42, 0.055, 0.32)
    mallet(at, 86, 0.034, -0.24, 0.55)
  }
  for (const t of [0, 16, 28]) {
    wind(t + 0.62, 1.92, 0.05, -0.36)
    for (let i = 0; i < 5; i++)
      mallet(t + [0.23, 0.35, 0.47, 0.72, 1.22][i], [69, 74, 81, 85, 90][i], 0.033, i / 3 - 0.54, 0.93)
  }
}
if (short) resonance({ voice, white, hz, mallet, breath, bass, pulse, tick, snap, wind })
else reflets()

// Early reflections and a diffuse stereo tail. Delays do not feed back into the dry signal.
const bounce = [0.373, 0.492, 0.099, 0.149, 0.245]
const l0 = left.slice(),
  r0 = right.slice()
for (const [j, delay] of bounce.entries()) {
  const initial = j === 0 ? 0.169 : j === 1 ? 0.108 : 0.058
  let a = 0,
    b = 0
  for (let k = 1; k <= 4; k++) {
    const off = Math.round(delay * rate * k),
      gain = initial * 0.53 ** (k - 1)
    for (let i = off; i < frames; i++) {
      a += 0.16 * (r0[i - off] - a)
      b += 0.14 * (l0[i - off] - b)
      left[i] += gain * a
      right[i] += gain * b
    }
  }
}
const stereo = new Float32Array(frames * 2)
for (let i = 0; i < frames; i++) {
  const fade = Math.min(1, i / (0.038 * rate), ((frames - i) / (1.45 * rate)) ** 1.5)
  stereo[2 * i] = 0.85 * tanh(1.25 * left[i]) * fade
  stereo[2 * i + 1] = 0.85 * tanh(1.25 * right[i]) * fade
}
const folder = short ? 'tmp/film/extrait' : 'tmp/film'
mkdirSync(folder, { recursive: true })
const stem = folder + (short ? '/resonance' : '/reflets')
const raw = stem + '.f32'
writeFileSync(raw, Buffer.from(stereo.buffer))
const input = [
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-f',
  'f32le',
  '-ar',
  String(rate),
  '-ac',
  '2',
  '-i',
  raw,
]
const res = spawnSync(
  'ffmpeg',
  [
    ...input,
    '-af',
    'loudnorm=I=-17:TP=-1.9:LRA=8',
    '-ar',
    String(rate),
    '-c:a',
    'pcm_s24le',
    stem + '.wav',
  ],
  { stdio: 'inherit' },
)
if (res.status !== 0) throw res.error || Error('Échec de la création de la bande son')
