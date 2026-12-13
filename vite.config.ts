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
        let building: Promise<unknown> | undefined
        const output = 'tmp/presentation-dev'
        for (const [file, name, mime] of [
          ['super-orto-presentation.html', 'Super-Orto.html', 'text/html; charset=utf-8'],
          ['super-orto-kit.zip', 'Super-Orto-kit.zip', 'application/zip'],
        ]) {
          server.middlewares.use('/' + file, async (_req, res, next) => {
            try {
              building ??= promisify(execFile)(process.execPath, [
                'scripts/portable.mjs',
                output,
              ]).finally(() => {
                building = undefined
              })
              await building
              const bytes = await readFile(output + '/' + file)
              res.setHeader('Content-Type', mime)
              res.setHeader('Content-Disposition', 'attachment; filename="' + name + '"')
              res.setHeader('Content-Length', bytes.length)
              res.end(bytes)
            } catch (error) {
              next(error)
            }
          })
        }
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
