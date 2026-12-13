import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { zipSync } from 'fflate'

export const publicSite = 'https://super-orto-production.up.railway.app'

// This is a fixed list of published materials. In particular, never glob
// downloads, working directories, account files or the server environment.
export async function makeKit(dir, html) {
  const captions = await readFile('public/super-orto-3d.vtt')
  const cover = 'Super-Orto-carte-nebuleuse'
  const files = {
    'LISEZ-MOI.txt': await readFile('scripts/supports/LISEZ-MOI.txt'),
    'Super-Orto.html': [Buffer.from(html), { level: 4 }],
    'Super-Orto-visite.pdf': await readFile('public/super-orto-visite.pdf'),
    'Super-Orto-3D.mp4': await readFile('public/super-orto-3d.mp4'),
    'Super-Orto-3D-vertical.mp4': await readFile('public/super-orto-3d-vertical.mp4'),
    'Super-Orto-3D.vtt': captions,
    'Super-Orto-3D-vertical.vtt': captions,
  }
  for (const suffix of ['.png', '-a-plier.pdf', '-recto-verso.pdf']) {
    const name = cover + suffix
    files[name] = await readFile('scripts/supports/' + name)
  }
  // The movies and artwork are already compressed.
  const bytes = zipSync({ 'Super-Orto': files }, { level: 0 })
  const name = path.join(dir, 'super-orto-kit.zip')
  await writeFile(name, bytes)
  console.log('Dossier de démonstration · ' + name + ' · ' + (bytes.byteLength / 1e6).toFixed(1) + ' Mo')
}
