import { laboratory } from './lab.mjs'
import { seat, treatment } from './chair.mjs'
import { reception } from './reception.mjs'
import { mkdirSync, existsSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pack } from './pack.mjs'
import { availableParallelism } from 'node:os'
import { exportScene } from './geometry.mjs'
import { structure } from './structure.mjs'

const standalone = process.argv.includes('fauteuil')
const work = 'tmp/maquette'
mkdirSync(work, { recursive: true })
const raw = work + (standalone ? '/seat.raw' : '/geometry.raw'),
  lit = work + (standalone ? '/seat-lit.raw' : '/lit.raw'),
  model = standalone ? 'src/passages/seat.pack' : 'src/maquette/azur.pack'
const source = 'scripts/maquette/bake.cpp',
  exe = work + '/lighting'
if (!existsSync(exe) || statSync(exe).mtimeMs < statSync(source).mtimeMs)
  execFileSync(process.env.CXX || 'c++', [
    '-std=c++20',
    '-O3',
    '-march=native',
    '-ffast-math',
    '-fopenmp',
    source,
    '-o',
    exe,
  ])
if (standalone) seat()
else {
  structure()
  reception()
  treatment()
  laboratory()
}
exportScene(raw)
execFileSync(exe, [raw, lit, process.argv.slice(2).find((a) => /^[012]$/.test(a)) || '2'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    OMP_NUM_THREADS: process.env.OMP_NUM_THREADS || String(Math.min(20, availableParallelism())),
  },
})
await pack(raw, lit, model, standalone)
