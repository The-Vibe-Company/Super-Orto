// Run locally with npm run build:fiche. Docker only needs the final PDF.
// Use the same visit routes as the application, never data from a logged-in session.
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import QRCode from 'qrcode'
import sharp from 'sharp'
import { workshops, workshopLink } from '../src/lib/workshops.ts'
import { guestHours } from '../shared/guide.ts'
import { publicSite as site } from './kit.mjs'

const bytes = async (path) => (await readFile(path)).toString('base64')
async function img(path) {
  // Avoid uncompressed WebP rasters in Chromium's PDF output. Render assets at
  // twice their physical width and match the background behind each cutout.
  const source = 'public/' + path
  if (path.endsWith('.jpg')) return 'data:image/jpeg;base64,' + (await bytes(source))
  const plan = path.endsWith('/plan.webp')
  const photo = await sharp(source)
    .resize(plan ? 1100 : 608)
    .flatten({ background: '#fff' })
    .jpeg({ quality: 91, chromaSubsampling: '4:4:4' })
    .toBuffer()
  return 'data:image/jpeg;base64,' + photo.toString('base64')
}
const glyph =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg>'
const logo =
  '<svg viewBox="0 0 44 38" width="38" height="33" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-width="5.6" stroke-linecap="round" transform="translate(0 3)"><path d="M3.5 10.5a18.5 18.5 0 0 0 37 0"/><path d="M12.5 7.5a9.5 9.5 0 0 0 19 0"/></g></svg>'
async function code(path, label) {
  const svg = await QRCode.toString(site + path, {
    type: 'svg',
    margin: 4,
    errorCorrectionLevel: 'M',
    color: { dark: '#081B40' },
  })
  return '<a class="code" href="' + site + path + '" aria-label="' + label + '">' + svg + '</a>'
}
const fonts = []
for (const [family, file, weight, style] of [
  ['Sans', '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal', '100 1000', 'normal'],
  ['Title', '@fontsource-variable/manrope/files/manrope-latin-wght-normal', '200 800', 'normal'],
  [
    'Instrument',
    '@fontsource/instrument-serif/files/instrument-serif-latin-400-italic',
    '400',
    'italic',
  ],
]) {
  const data = await bytes('node_modules/' + file + '.woff2')
  fonts.push(
    '@font-face{font-family:"' +
      family +
      '";src:url(data:font/woff2;base64,' +
      data +
      ') format("woff2");font-weight:' +
      weight +
      ';font-style:' +
      style +
      '}',
  )
}
const stories = [
  [
    'reception',
    '08 h 30',
    'Une fratrie à accueillir',
    'Cherchez une place après l’école et comparez les horaires pour recevoir deux enfants ensemble.',
  ],
  [
    'soins',
    '14 h 00',
    'Louise au fauteuil',
    'Faites défiler les versions du schéma 3D de Louise. Superposez deux photos et préparez sa consultation.',
  ],
  [
    'laboratoire',
    '18 h 30',
    'La journée se termine',
    'Vérifiez les livraisons du laboratoire et les stocks à renouveler. Consultez les factures avant de faire le bilan.',
  ],
]
const tours = await Promise.all(
  workshops.map(async (w, i) => {
    const path = workshopLink(w)
    const [room, hour, title, copy] = stories[i]
    return `<article>
  <a href="${site}/cabinet-3d?piece=${room}" class="room"><img src="${await img('pavillon/' + room + '.webp')}" alt="Explorer la pièce en 3D"></a>
  <section><div class="label">${hour} <i></i> ${w.label}</div><h3>${title}</h3><p>${copy}</p>
  <a class="link" href="${site}${path}">Essayer les ${w.steps.length} gestes ${glyph}</a></section>
  ${await code(path, 'Ouvrir le parcours « ' + w.label + ' »')}
 </article>`
  }),
)
const footer = (page) =>
  `<footer><a href="${site}/">${site.slice(8)} ${glyph}</a><span>${page === 1 ? 'Démonstration · Données fictives uniquement' : 'Aucune télétransmission à l’Assurance Maladie'}</span><b>0${page} / 02</b></footer>`
const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Super Orto · Une journée au cabinet Azur</title>
<style>
${fonts.join('')}
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;color:#081d41;font-family:Sans,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-size:16px;line-height:1.45;letter-spacing:-.02em}
a{color:inherit;text-decoration:none}
img,svg{display:block}
h1,h2,h3,p{margin:0}
h1,h2,h3,.brand{font-family:Title,sans-serif;letter-spacing:-.062em}
h1,h2{font-weight:620;font-size:48px;line-height:1.04}
h3{font-weight:660;font-size:26px;line-height:1.2}
em{font-family:Instrument,serif;font-weight:400;letter-spacing:-.021em;color:#174ed7;font-size:1.31em}
main{width:210mm;height:296.8mm;position:relative;overflow:hidden;padding:0 56px}
main+main{break-before:page}
.label{font-size:11.2px;font-weight:760;text-transform:uppercase;letter-spacing:.13em;color:#164ac5;display:flex;align-items:center;gap:12px}
.label i{display:block;width:24px;height:1px;background:currentColor;opacity:.65}
.link,.cta{font-weight:720;display:inline-flex;align-items:center;gap:10px;font-size:15px}
.link{color:#124ec9}
.link svg,footer svg{width:14px;height:14px}
.cta{border-radius:100px;padding:13px 22px;background:#1455ed;color:white;gap:19px}
.code{display:block;flex:none;border-radius:12px;background:white}
.code svg{width:100%;height:auto}
footer{position:absolute;bottom:32px;left:56px;right:56px;display:flex;align-items:center;justify-content:space-between;color:#435574;font-size:12px;padding-top:18px;border-top:1px solid #c8d8ed}
footer a,footer b{display:flex;align-items:center;gap:7px;color:#0b2856;font-weight:690}
footer b{letter-spacing:.05em}
.cover{background:#fff}
.hero{margin-inline:-56px;display:block;background:#05091a;position:relative}
.hero img{width:100%}
.hero-bar{display:flex;margin-inline:-56px;padding:19px 56px 27px;background:#070c22;align-items:center;gap:28px;color:white}
.hero-bar a{letter-spacing:-.02em}
.hero-bar .link{color:#d5ecff}
.hero-bar .link:last-child{margin-left:auto}
.hero-bar .cta{font-size:14px;background:white;color:#071731;padding:10px 19px;gap:12px}
.visit{position:relative;padding-top:37px;height:349px}
.visit h1{margin-top:17px}
.visit p{margin:19px 0 0;width:292px;font-size:17px;line-height:1.5;color:#2d4a72}
.plan{position:absolute;width:416px;top:19px;right:-39px}
.plan img{width:100%}
.visit .link{margin-top:19px}
.invite{display:flex;gap:24px;align-items:center;padding-top:27px;border-top:1px solid #cad9f1}
.invite .code{width:140px;outline:1px solid #cbd9ee;overflow:hidden}
.invite h3{font-size:22px;letter-spacing:-.05em}
.invite p{color:#354e71;margin:6px 0 12px}
.invite .cta{padding:10px 20px;font-size:14px}
.routes{background:linear-gradient(178deg,#eaf3ff 1%,#fff 35%)}
.routes header{display:flex;align-items:center;justify-content:space-between;padding-top:39px}
.brand{display:flex;align-items:center;gap:9px;font-size:26px;font-weight:800;letter-spacing:-.072em;color:#071b3d}
.brand svg{color:#1854ef}
.routes h2{margin-top:30px;font-size:48px}
.intro{color:#385072;font-size:16px;margin:12px 0 24px}
article{display:flex;gap:24px;align-items:center;padding:20px 0;border-top:1px solid #cfdbeb}
.room,.room img{width:144px;height:144px;border-radius:19px}
.room img{object-fit:cover}
article section{flex:1}
article .label{font-size:10px;gap:9px}
article h3{margin:5px 0 7px}
article p{font-size:15px;line-height:1.42;color:#324b6e}
article .link{margin-top:9px;font-size:14px}
article .code{width:115px;margin-right:-7px}
.duo{position:relative;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;height:180px;color:white;background:#091831;overflow:hidden;border-radius:23px;margin-top:12px;padding:0 29px}
.duo img{height:100%;position:absolute;right:0;top:0;width:251px;object-fit:cover;object-position:55% 41%}
.duo::before{content:'';position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,#091831 59%,#09183100 78%)}
.duo>*:not(img){position:relative;z-index:2}
.duo h3{font-size:24px}
.duo p{max-width:387px;font-size:14.5px;color:#dbe8ff;line-height:1.48;margin:9px 0 11px}
.duo .link{color:#92e7ff;font-size:14px}
.shortcuts{margin:21px 0 0;font-size:13px;display:flex;align-items:center;justify-content:space-between;gap:4px;color:#2b466e}
.shortcuts .link{font-size:14px}
.shortcuts kbd{font-family:Sans;font-weight:720;border:1px solid #c6d6ef;border-radius:6px;padding:3px 6px;margin-right:3px}
</style></head><body>
<main class="cover">
 <a href="${site}/?sculpture=nebuleuse.0" class="hero"><img src="${await img('nebuleuse.jpg')}" alt="Super Orto, logiciel d’orthodontie. Votre cabinet, bien aligné."></a>
 <nav class="hero-bar">
 <a href="${site}/bande-annonce" class="cta"><svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor" aria-hidden="true"><path d="M1 1L11 7L1 13Z"/></svg> Voir le film · 16 s</a>
 <a href="${site}/galerie" class="link">Galerie 3D ${glyph}</a>
 <a href="${site}/carte?matiere=nebuleuse" class="link">Partager la carte ${glyph}</a>
 </nav>
 <section class="visit">
 <div class="label">Visite libre <i></i> Sans inscription</div>
 <h1>Bienvenue au<br><em>cabinet Azur.</em></h1>
 <p>Un agenda rempli, quatre pièces à explorer et 16 dossiers fictifs pour essayer Super Orto.</p>
 <a class="link" href="${site}/cabinet-3d?piece=soins&amp;heure=soir">Voir le fauteuil au crépuscule ${glyph}</a>
 <a class="plan" href="${site}/cabinet-3d"><img src="${await img('pavillon/plan.webp')}" alt="Explorer le cabinet Azur en trois dimensions"></a>
 </section>
 <section class="invite">${await code('/demo', 'Ouvrir le cabinet de démonstration')}
 <div><h3>À vous de jouer pendant ${guestHours} heures.</h3>
 <p>Scannez le code pour un essai temporaire. Pour garder votre travail, <a class="link" href="${site}/inscription">créez votre compte</a> avant de commencer.</p>
 <a class="cta" href="${site}/demo">Ouvrir la démo ${glyph}</a></div>
 </section>
 ${footer(1)}
</main>
<main class="routes">
 <header><a class="brand" href="${site}/">${logo} Super Orto</a><div class="label">Le cabinet en pratique <i></i> 3 parcours</div></header>
 <h2>De l’accueil <em>au fauteuil.</em></h2>
 <p class="intro">Scannez un code ou cliquez sur un lien pour essayer le logiciel sur des dossiers fictifs.</p>
 ${tours.join('')}
 <aside class="duo">
 <img src="${await img('pavillon/soins-soir.webp')}" alt="">
 <h3>Et si vous jouiez la famille ?</h3>
 <p>Sur l’ordinateur, ouvrez la scène et cliquez sur «&nbsp;Jouer à deux&nbsp;». Scannez le dos du téléphone 3D avec votre mobile. Touchez «&nbsp;Jouer la famille&nbsp;» et observez le cabinet réagir.</p>
 <a class="link" href="${site}/#famille">Ouvrir la scène à deux ${glyph}</a>
 </aside>
 <div class="shortcuts"><a class="link" href="${site}/presentation">Projeter la visite ${glyph}</a><span><kbd>S</kbd> Sommaire</span><span><kbd>L</kbd> Boucle muette</span><span><kbd>F</kbd> Plein écran</span><span><kbd>Fin</kbd> Code QR</span></div>
 ${footer(2)}
</main>
</body></html>`
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
})
try {
  const page = await browser.newPage({ locale: 'fr-FR', offline: true })
  await page.setContent(html)
  await page.evaluate(() => document.fonts.ready)
  const result = await page.evaluate(() =>
    [...document.querySelectorAll('main')].map((main) => {
      const f = main.querySelector('footer')
      return Math.round(
        f.getBoundingClientRect().top - f.previousElementSibling.getBoundingClientRect().bottom,
      )
    }),
  )
  if (result.some((gap) => gap < 18))
    throw new Error('Le texte empiète sur le pied de page. Espaces restants (px) ' + result.join(', '))
  await page.pdf({
    path: 'public/super-orto-visite.pdf',
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
    outline: true,
  })
} finally {
  await browser.close()
}
