import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    // Serve even small font subsets as files, in accordance with font-src 'self'.
    assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/i.test(file) ? false : undefined),
  },
  optimizeDeps: { include: ['pdf-lib', '@pdf-lib/fontkit'] },
  cacheDir: process.env.SO_MAIL_SPOOL ? 'node_modules/.vite-mail' : undefined,
  server: {
    port: Number(process.env.SO_DEV_PORT || 5179),
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.PORT || 3109) },
  },
})
