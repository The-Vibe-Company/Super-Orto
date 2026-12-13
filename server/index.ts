import { householdRouter } from './routes/households.ts'
import { purgeScenes, relayPublic } from './routes/relay.ts'
import { arrival, preview } from '../shared/azur.ts'
import { crystalPose, finishes, materials } from '../shared/crystal.ts'
import { collection } from '../shared/invitation.ts'
import { questionnaireRouter, formPublic } from './routes/forms.ts'
import { liaisonRouter } from './routes/liaison.ts'
import { liveRouter, listenForActivity, stopActivity } from './live.ts'
import { letterRouter } from './routes/letters.ts'
import { directoryRouter } from './routes/directory.ts'
import { receptionRouter, receptionPublic } from './routes/reception.ts'
import { closuresRouter } from './routes/closures.ts'
import { bookingPublic, bookingRouter as onlineRequests } from './routes/booking.ts'
import { expenseRouter } from './routes/expenses.ts'
import { treatmentRouter } from './routes/treatment.ts'
import { offersRouter, bookingRouter } from './routes/offers.ts'
import { familyRouter, familyPublic } from './routes/family.ts'
import { coloursRouter } from './routes/colours.ts'
import express from 'express'
import compression from 'compression'
import helmet from 'helmet'
import { toNodeHandler } from 'better-auth/node'
import { auth, appUrl, prepareAuth, purgeExpiredDemos } from './auth.ts'
import { pool, migrate } from './db.ts'
import { sameOrigin, loggedIn, inClinic, errors } from './http.ts'
import { accountRouter, clinicRouter } from './routes/clinics.ts'
import { purchasesRouter } from './routes/purchases.ts'
import { operationsRouter } from './routes/operations.ts'
import { routineRouter } from './routes/routine.ts'
import { coverageRouter } from './routes/coverage.ts'
import { depositRouter } from './routes/deposits.ts'
import { billingRouter } from './routes/billing.ts'
import { financeRouter } from './routes/finance.ts'
import { mediaRouter } from './routes/media.ts'
import { clinicalRouter } from './routes/clinical.ts'
import { transferHistoryRouter } from './routes/transferHistory.ts'
import { transferFilesRouter } from './routes/transferFiles.ts'
import { transferRouter } from './routes/transfer.ts'
import { teamRouter, invitationsRouter } from './routes/team.ts'
import { examplesRouter } from './routes/examples.ts'
import { worklistRouter } from './routes/worklist.ts'
import { remindersRouter } from './routes/reminders.ts'
import { callsRouter } from './routes/calls.ts'
import { departuresRouter } from './routes/departures.ts'
import { briefingRouter } from './routes/briefing.ts'
import { planningRouter } from './routes/planning.ts'
import { patientsRouter } from './routes/patients.ts'
import { timelineRouter } from './routes/timeline.ts'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'

await migrate(prepareAuth)
listenForActivity()
const purge = () =>
  Promise.all([purgeExpiredDemos(), purgeScenes()]).catch(() =>
    console.error('Nettoyage des essais à reprendre'),
  )
void purge()
const cleanup = setInterval(purge, 5 * 60_000)
cleanup.unref()
const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 1)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        connectSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
      },
    },
  }),
)
app.use(compression())
app.use('/api', sameOrigin)
app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1')
  res.json({ ok: true })
})
app.all('/api/auth/*splat', toNodeHandler(auth))
app.use('/api/booking', bookingPublic)
app.use('/api/screen', receptionPublic)
app.use('/api/forms', formPublic)
app.use('/api/family', familyPublic, bookingRouter)
app.use('/api/duo', relayPublic)
app.use('/api', loggedIn, express.json({ limit: '2mb' }), accountRouter, invitationsRouter)
app.use(
  '/api/clinics/:clinicId',
  inClinic,
  liveRouter,
  clinicRouter,
  teamRouter,
  transferRouter,
  transferHistoryRouter,
  transferFilesRouter,
  clinicalRouter,
  treatmentRouter,
  mediaRouter,
  financeRouter,
  billingRouter,
  depositRouter,
  expenseRouter,
  coverageRouter,
  operationsRouter,
  purchasesRouter,
  routineRouter,
  onlineRequests,
  householdRouter,
  familyRouter,
  coloursRouter,
  offersRouter,
  patientsRouter,
  timelineRouter,
  planningRouter,
  briefingRouter,
  departuresRouter,
  callsRouter,
  remindersRouter,
  worklistRouter,
  closuresRouter,
  receptionRouter,
  directoryRouter,
  letterRouter,
  liaisonRouter,
  questionnaireRouter,
  examplesRouter,
)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Cette page est introuvable.' })
})
app.use('/assets', express.static('dist/assets', { maxAge: '1y', immutable: true }))
app.use('/assets', (_req, res) => {
  res.status(404).set('Cache-Control', 'no-store').end()
})
// Start loading the WebGL poster alongside the application on the home page only.
let landing: string | undefined
app.get(['/', '/index.html'], async (req, res) => {
  landing ??= await readFile('dist/index.html', 'utf8')
  const pose = crystalPose(req.query.sculpture)
  const name = finishes[pose?.finish ?? 0]
  const mini = name === 'cristal' || name === 'nebuleuse' ? '-mini' : ''
  const image = '<link rel="preload" as="image" fetchpriority="high" href="/' + name
  const poster = landing.replace(
    '</head>',
    image +
      '.webp" media="(width > 580px)">' +
      image +
      mini +
      '.webp" media="(max-width: 580px)"></head>',
  )
  let page = poster
  if (pose && pose.opening > 0) {
    page = shareCard(
      poster,
      'Super Orto · La sculpture en onze lamelles',
      'Faites tourner le cristal, changez sa matière et réglez son ouverture. Explorez ensuite le cabinet d’orthodontie en 3D.',
    )
      .replace(
        /(<meta property="og:image" content=")[^"]+/,
        '$1' + appUrl + '/lamelles/' + name + '.jpg',
      )
      .replace(
        /(<meta property="og:image:alt" content=")[^"]+/,
        '$1Sculpture de Super Orto déployée en onze lamelles lumineuses.',
      )
  } else if (name === 'nebuleuse') {
    page = shareCard(
      poster,
      'Super Orto · Nébuleuse',
      'Une galaxie dans le cristal. Faites tourner la sculpture en 3D ou déployez ses onze lamelles avant de visiter le cabinet.',
    )
      .replace(/(<meta property="og:image" content=")[^"]+/, '$1' + appUrl + '/nebuleuse.jpg')
      .replace(
        /(<meta property="og:image:alt" content=")[^"]+/,
        '$1Une galaxie rose et bleue dans la molaire de Super Orto.',
      )
  }
  res.set('Cache-Control', 'no-cache').type('html').send(page)
})
// Public link previews should work without running WebGL or the video player.
function shareCard(document: string, title: string, description: string) {
  return document
    .replace(/<title>.*?<\/title>/, '<title>' + title + '</title>')
    .replace(/(<meta property="og:title" content=")[^"]+/, '$1' + title)
    .replace(
      /(<meta (?:name="description"|property="og:description") content=")[^"]+/g,
      '$1' + description,
    )
}
let gallery: string | undefined
app.get('/galerie', async (_req, res) => {
  gallery ??= shareCard(
    await readFile('dist/index.html', 'utf8'),
    'Super Orto · La galerie 3D',
    'Cinq bulles à explorer sans compte. Entrez dans le cabinet miniature, changez les élastiques ou transformez une dent en sourire lumineux.',
  )
    .replace(/(<meta property="og:image" content=")[^"]+/, '$1' + appUrl + '/galerie/partage.jpg')
    .replace(
      /(<meta property="og:image:alt" content=")[^"]+/,
      '$1Super Orto · Le cabinet miniature, la dent lumineuse et les élastiques en trois dimensions',
    )
  res.set('Cache-Control', 'no-cache').type('html').send(gallery)
})
let palette: string | undefined
app.get('/couleurs', async (_req, res) => {
  palette ??= shareCard(
    await readFile('dist/index.html', 'utf8'),
    'Super Orto · L’atelier des couleurs',
    'Faites tourner le sourire en 3D, essayez seize couleurs d’élastiques et partagez votre palette. Une arcade fictive à explorer sans compte.',
  )
    .replace(/(<meta property="og:image" content=")[^"]+/, '$1' + appUrl + '/palette.jpg')
    .replace(
      /(<meta property="og:image:alt" content=")[^"]+/,
      '$1Super Orto · Arcade illustrée en 3D avec des élastiques turquoise, bleus, violets et roses',
    )
  res.set('Cache-Control', 'no-cache').type('html').send(palette)
})
const invitations = new Map<string, string>()
app.get('/carte', async (req, res) => {
  const { edition } = collection(req.url.slice(req.path.length))
  let page = invitations.get(edition)
  if (!page) {
    const design = materials[finishes.indexOf(edition)]
    page = shareCard(
      await readFile('dist/index.html', 'utf8'),
      'Super Orto · La carte ' + design,
      'Inclinez la carte 3D, changez de matière et retournez-la pour essayer le logiciel dans un cabinet fictif.',
    )
      .replace(
        /(<meta property="og:image" content=")[^"]+/,
        '$1' + appUrl + '/cartes/' + edition + '.jpg',
      )
      .replace(
        /(<meta property="og:image:alt" content=")[^"]+/,
        '$1La carte ' + design + ' de Super Orto au-dessus de l’eau.',
      )
    invitations.set(edition, page)
  }
  res.set('Cache-Control', 'no-cache').type('html').send(page)
})
// Only 12 fixed combinations can enter this cache, including on malformed URLs.
const cabinetCards = new Map<string, string>()
app.get(['/cabinet-3d', '/miniature'], async (req, res) => {
  const view = arrival(req.url.slice(req.path.length))
  const card = preview(view, /^\/miniature\/?$/i.test(req.path))
  let page = cabinetCards.get(card.image)
  if (!page) {
    page = shareCard(await readFile('dist/index.html', 'utf8'), card.title, card.description)
      .replace(/(<meta property="og:image" content=")[^"]+/, '$1' + appUrl + card.image)
      .replace(/(<meta property="og:image:alt" content=")[^"]+/, '$1' + card.alt)
    cabinetCards.set(card.image, page)
  }
  res.set('Cache-Control', 'no-cache').type('html').send(page)
})
// Scene Viewer may retrieve these four public objects independently of the website.
app.get(/^\/maquette\/azur-(jour|soir)\.(glb|usdz)$/, (req, res) => {
  const [light, format] = [req.params[0], req.params[1]]
  res
    .set({
      'Content-Type': format === 'usdz' ? 'model/vnd.usdz+zip' : 'model/gltf-binary',
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    })
    .sendFile(resolve('dist/maquette/azur-' + light + '.' + format), { maxAge: '1h' })
})
let projection: string | undefined
app.get('/presentation', async (_req, res) => {
  projection ??= shareCard(
    await readFile('dist/index.html', 'utf8'),
    'Super Orto · Une journée au cabinet Azur',
    'Projetez le film, explorez le cabinet en 3D et découvrez vingt écrans avec des patients fictifs. La présentation est aussi disponible hors ligne.',
  )
    .replace(/(<meta property="og:image" content=")[^"]+/, '$1' + appUrl + '/immersion/partage.jpg')
    .replace(
      /(<meta property="og:image:alt" content=")[^"]+/,
      '$1Super Orto · Présentation du cabinet en particules de lumière',
    )
  res.set('Cache-Control', 'no-cache').type('html').send(projection)
})
app.get('/super-orto-presentation.html', (_req, res) => {
  res.set('X-Robots-Tag', 'noindex').attachment('Super-Orto.html')
  res.sendFile(resolve('dist/super-orto-presentation.html'), { maxAge: '1h' })
})
app.get('/super-orto-kit.zip', (_req, res) => {
  res.set('X-Robots-Tag', 'noindex').attachment('Super-Orto-kit.zip')
  res.sendFile(resolve('dist/super-orto-kit.zip'), { maxAge: '1h' })
})
let immersion: string | undefined
app.get('/immersion', async (_req, res) => {
  immersion ??= shareCard(
    await readFile('dist/index.html', 'utf8'),
    'Super Orto · Immersion 3D',
    'Faites tourner trois sculptures de lumière. Transformez la dent en arcade, puis en sourire, et partagez votre vue.',
  )
    .replace(/(<meta property="og:image" content=")[^"]+/, '$1' + appUrl + '/immersion/partage.jpg')
    .replace(
      /(<meta property="og:image:alt" content=")[^"]+/,
      '$1Super Orto · Molaire en particules de lumière bleue',
    )
  res.set('Cache-Control', 'no-cache').type('html').send(immersion)
})
for (const short of [false, true]) {
  const path = short ? '/bande-annonce' : '/film'
  const title = short
    ? 'Super Orto · L’orthodontie en mouvement'
    : 'Super Orto · Le cabinet en 32 secondes'
  const description = short
    ? 'Un voyage de 16 secondes en 3D, du cristal au fauteuil. Voir la bande-annonce de Super Orto sur ordinateur ou sur mobile.'
    : 'Découvrez le planning, l’accueil, le suivi des aligneurs et l’imagerie 3D du Cabinet Azur, avec des patients fictifs.'
  const movie = short ? '/super-orto-3d.mp4' : '/super-orto.mp4'
  let card: string | undefined
  app.get(path, async (_req, res) => {
    if (!card) {
      card = shareCard(await readFile('dist/index.html', 'utf8'), title, description).replace(
        '<meta property="og:type" content="website" />',
        [
          '<meta property="og:type" content="video.other" />',
          '<meta property="og:url" content="' + appUrl + path + '" />',
          '<meta property="og:video" content="' + appUrl + movie + '" />',
          '<meta property="og:video:type" content="video/mp4" />',
          '<meta property="og:video:width" content="1920" />',
          '<meta property="og:video:height" content="1080" />',
        ].join('\n    '),
      )
      card = card.replace(/(<meta property="og:image" content=")[^"]+/, '$1' + appUrl + path + '.jpg')
      if (short)
        card = card.replace(
          /(<meta property="og:image:alt" content=")[^"]+/,
          '$1Super Orto, l’orthodontie en mouvement. Une molaire en onze lamelles de cristal.',
        )
    }
    res.set('Cache-Control', 'no-cache').type('html').send(card)
  })
}
app.use(express.static('dist', { index: false, maxAge: '1h' }))
app.get('/{*path}', (_req, res) => {
  res.set('Cache-Control', 'no-cache').sendFile(resolve('dist/index.html'))
})
app.use(errors)
const port = Number(process.env.PORT ?? 3109)
const server = app.listen(port, '0.0.0.0', () => console.log('Super Orto · port', port))
process.on('SIGTERM', () => {
  clearInterval(cleanup)
  stopActivity()
  server.close(() => void pool.end())
})
