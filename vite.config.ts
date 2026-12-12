import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: { include: ['pdf-lib', '@pdf-lib/fontkit'] },
  cacheDir: process.env.SO_MAIL_SPOOL ? 'node_modules/.vite-mail' : undefined,
  server: {
    port: Number(process.env.SO_DEV_PORT || 5179),
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.PORT || 3109) },
  },
})
