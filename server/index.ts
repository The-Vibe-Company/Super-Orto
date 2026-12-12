import express from 'express'
import compression from 'compression'
import helmet from 'helmet'
import { resolve } from 'node:path'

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
app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Cette page est introuvable.' })
})
app.use('/assets', express.static('dist/assets', { maxAge: '1y', immutable: true }))
app.use(express.static('dist', { index: false, maxAge: '1h' }))
app.get('/{*path}', (_req, res) => {
  res.set('Cache-Control', 'no-cache').sendFile(resolve('dist/index.html'))
})
const port = Number(process.env.PORT ?? 3109)
const server = app.listen(port, '0.0.0.0', () => console.log('Super Orto · port', port))
process.on('SIGTERM', () => server.close())
