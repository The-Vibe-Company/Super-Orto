import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

const browser = process.env.SO_BROWSER || 'chromium'
if (browser !== 'chromium' && browser !== 'firefox' && browser !== 'webkit')
  throw new Error('Choisir chromium, firefox ou webkit pour SO_BROWSER.')
const capture = !!process.env.SO_MAIL_SPOOL
const localURL = capture ? 'http://127.0.0.1:5180' : 'http://127.0.0.1:5179'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npm run dev',
        url: localURL + '/api/health',
        reuseExistingServer: !capture,
        timeout: 60000,
      },
  use: {
    browserName: browser,
    baseURL: process.env.BASE_URL ?? localURL,
    launchOptions:
      browser === 'chromium' && existsSync('/usr/bin/chromium')
        ? { executablePath: '/usr/bin/chromium' }
        : {},
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    reducedMotion: 'reduce',
  },
})
