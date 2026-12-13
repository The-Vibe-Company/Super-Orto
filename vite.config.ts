import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'presentation-locale',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (/^\/maquette\/azur-(jour|soir)\.usdz($|\?)/.test(req.url ?? '')) {
            res.setHeader('Content-Type', 'model/vnd.usdz+zip')
          }
          next()
        })
        // Build on demand in development. Production serves the file prepared in Docker.
        let building: Promise<Buffer> | undefined
        server.middlewares.use('/super-orto-presentation.html', async (_req, res, next) => {
          try {
            building ??= promisify(execFile)(process.execPath, [
              'scripts/portable.mjs',
              'tmp/presentation-dev',
            ])
              .then(() => readFile('tmp/presentation-dev/super-orto-presentation.html'))
              .finally(() => {
                building = undefined
              })
            const bytes = await building
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.setHeader('Content-Disposition', 'attachment; filename="Super-Orto.html"')
            res.end(bytes)
          } catch (error) {
            next(error)
          }
        })
      },
    },
  ],
  build: {
    // Serve even small font subsets as files, in accordance with font-src 'self'.
    assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/i.test(file) ? false : undefined),
  },
  optimizeDeps: { include: ['pdf-lib', '@pdf-lib/fontkit'] },
  cacheDir: process.env.SO_MAIL_SPOOL ? 'node_modules/.vite-mail' : undefined,
  server: {
    // Saving a downloaded presentation in the test results must not reload the open app.
    watch: { ignored: ['**/tmp/**', '**/test-results/**'] },
    port: Number(process.env.SO_DEV_PORT || 5179),
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.PORT || 3109) },
  },
})
