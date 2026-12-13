import { laboratory } from './lab.mjs'
import { treatment } from './chair.mjs'
import { reception } from './reception.mjs'
import { mkdirSync, existsSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pack } from './pack.mjs'
import { availableParallelism } from 'node:os'
import { exportScene } from './geometry.mjs'
import { structure } from './structure.mjs'

const work = 'tmp/maquette'
mkdirSync(work, { recursive: true })
const raw = work + '/geometry.raw',
  lit = work + '/lit.raw',
  model = 'src/maquette/azur.pack'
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
structure()
reception()
treatment()
laboratory()
exportScene(raw)
execFileSync(exe, [raw, lit, process.argv[2] || '2'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    OMP_NUM_THREADS: process.env.OMP_NUM_THREADS || String(Math.min(20, availableParallelism())),
  },
})
await pack(raw, lit, model)
