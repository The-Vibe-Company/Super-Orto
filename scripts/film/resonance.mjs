// "Résonance" · 120 BPM. Five beats for each scene, seven for the final mark.
// Note and camera cues are both in seconds so that the two cuts stay in sync.
export function resonance({ voice, white, hz, mallet, breath, bass, pulse, tick, snap, wind }) {
  const { PI, sin, exp } = Math
  const tau = 2 * PI
  // Bowed glass with a bright attack, tuned overtones and a slow stereo beating.
  function sing(at, note, level, pan, ring = 1) {
    const w = tau * hz(note)
    voice(at, ring * 2.7, level, pan, (t) => {
      const a = t / ring
      const x = w * t + 0.063 * sin(t * 24) * sin(2.4 * t)
      const bell = 0.21 * sin(2.006 * x) + 0.104 * sin(3.008 * x) + 0.058 * sin(3.941 * x)
      return (
        (1 - exp(-t * 82)) *
        (0.64 * sin(x) + 0.36 * sin(x * 1.0019) + bell * exp(-9 * a)) *
        exp(-2.51 * a)
      )
    })
  }
  // A filtered brush follows the glass rim across the stereo field.
  function iris(t, side) {
    wind(t - 0.074, 0.923, 0.145, -side * 0.82)
    wind(t + 0.028, 0.675, 0.167, side * 0.73)
    for (let j = 0; j < 2; j++) {
      let last = 0
      voice(t - 0.47 + j * 0.097, 0.875, 0.062, (j ? -0.47 : 0.58) * side, (s) => {
        const phase = s / 0.875
        last += 0.013 * (white() - last)
        const rush = sin(PI * phase) ** 5
        return rush * (0.25 * sin(tau * (110 * s + 74 * s * s)) + last * 2.1)
      })
    }
  }
  // Emaj9, B/F#, G#m9, C#m9 and F#sus. The pulse is grouped 3 + 2.
  const sections = [
    [40, [52, 59, 63, 66], [71, 78, 75], 0.84],
    [30, [54, 59, 63, 71], [71, 75, 78], 0.94],
    [32, [51, 58, 59, 66], [80, 78, 75], 1],
    [37, [52, 56, 59, 63], [73, 80, 78], 0.93],
    [30, [54, 59, 61, 68], [78], 1],
  ]
  for (const [i, [low, chord, theme, vel]] of sections.entries()) {
    const at = i * 2.5
    for (const [j, n] of chord.entries()) {
      const p = [-0.61, 0.5, -0.4, 0.74][j]
      breath(at - 0.084 + 0.036 * j, n, 0.075 * vel, p)
      mallet(at + 0.019 * j, n, 0.067 * vel, p * 0.65, 1.21)
      if (i !== 4) {
        mallet(at + 1.228 + j * 0.023, n, 0.041 * vel, -p, 0.75)
      }
    }
    bass(at, low, 0.188 * vel, 1.89)
    bass(at + 1.48, low, 0.143 * vel, 0.924)
    if (i > 0) bass(at + 0.759, low + 12, 0.092, 0.52)
    pulse(at, 0.234 * vel)
    pulse(at + 1.499, 0.192 * vel)
    if (i > 0) {
      pulse(at + 0.744, 0.118 * vel)
      snap(at + 0.505, 0.058 * vel)
      snap(at + 2.01, 0.066 * vel)
      for (let j = 0; j < 9; j++) {
        tick(at + j * 0.25 + (j % 2 ? 0.014 : 0), j % 2 ? 0.035 : 0.014, j % 2 ? 0.55 : -0.44, j === 7)
        if ((j % 2 === 1 || j === 6) && i < 4)
          mallet(
            at + j * 0.25,
            chord[[0, 2, 1, 3, 2, 2, 1, 0, 2][j]] + 12,
            0.028,
            j % 3 === 0 ? -0.44 : 0.43,
            0.41,
          )
      }
    }
    for (const [j, n] of theme.entries()) {
      const p = [-0.075, 0.32, -0.23][j]
      const start = at + (i % 2 ? [0.239, 0.751, 1.482] : [0.012, 0.731, 1.254])[j]
      sing(start, n, [0.116, 0.079, 0.086][j], p, 1.07)
      mallet(start + 0.014, n - 12, 0.061, -p, 0.69)
    }
    iris(at + 2.5, i % 2 ? -1 : 1)
  }
  // Eleven plates come together, a small glint as the light arcs around the tooth.
  wind(0.363, 1.06, 0.067, -0.42)
  for (let j = 0; j < 11; j++) {
    const at = 1.09 + 0.73 * Math.sqrt(j / 10)
    tick(at, 0.024, 0.72 - 0.145 * j)
    mallet(at, [59, 63, 66, 71, 75, 78, 75, 71, 75, 78, 83][j], 0.022, j * 0.14 - 0.7, 0.45)
  }
  sing(1.86, 83, 0.047, 0.57, 0.795)
  // Sunrise, screen change, seating of the transparent shell.
  for (const [at, n] of [
    [3.65, 83],
    [6.24, 78],
    [9.36, 80],
  ]) {
    wind(at, 0.58, 0.087, -0.2)
    mallet(at, n, 0.034, -0.315, 0.67)
    mallet(at + 0.12, n + 4, 0.022, 0.49, 0.5)
  }
  // Match the exact onset of each band in the 30 fps rendered animation.
  for (const [j, n] of [61, 66, 68, 71, 73, 78, 80, 78, 73, 78, 80, 83].entries()) {
    const at = 10 + (1 + Math.floor((0.38 + (j * (1.815 - 0.38)) / 12) * 30)) / 30
    const pan = 0.79 * (j / 5.5 - 1)
    mallet(at, n, j % 3 === 0 ? 0.066 : 0.044, pan, 0.51)
    tick(at, 0.018, pan)
  }
  // Break the pattern, leave space for the star cloud, return to B major.
  bass(12.505, 30, 0.163, 1.36)
  for (const [j, n] of [54, 61, 68, 73, 78, 80].entries()) {
    breath(12.42 + j * 0.052, n, 0.032, j % 2 ? 0.77 : -0.65)
    sing(12.501 + j * 0.127, n, 0.057, 0.69 - 0.24 * j, 0.84)
  }
  wind(13.71, 1.4, 0.116, -0.4)
  wind(13.98, 1.056, 0.104, 0.43)
  for (const [j, n] of [47, 54, 59, 63, 66, 73].entries()) {
    const pan = [-0.21, 0.49, -0.52, 0.62, -0.69, 0.485][j]
    mallet(13.93 + j * 0.018, n, 0.052, pan * 0.7, 1.55)
    breath(13.82 + j * 0.026, n, 0.057, pan)
  }
  bass(13.98, 35, 0.194, 1.94)
  pulse(13.97, 0.18)
  sing(13.792, 71, 0.091, -0.127)
  sing(14.057, 78, 0.086, 0.28, 1.37)
  sing(14.337, 75, 0.092, -0.18, 1.45)
  mallet(14.569, 83, 0.038, 0.45, 1.35)
}
