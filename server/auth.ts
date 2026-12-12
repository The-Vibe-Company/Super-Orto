import { betterAuth } from 'better-auth'
import { getMigrations } from 'better-auth/db/migration'
import { pool } from './db.ts'
import { mailAvailable, sendMail } from './mail.ts'
import { APIError } from 'better-auth/api'

const secret = process.env.BETTER_AUTH_SECRET
if (!secret || secret.length < 32) throw new Error('BETTER_AUTH_SECRET manquant ou trop court')
export const appUrl = new URL(process.env.BETTER_AUTH_URL!).origin
const production = process.env.NODE_ENV === 'production'
if (production && !appUrl.startsWith('https://'))
  throw new Error('Utilisez une origine HTTPS en production')

export const auth = betterAuth({
  appName: 'Super Orto',
  baseURL: appUrl,
  secret,
  database: pool,
  trustedOrigins: [appUrl],
  advanced: {
    cookiePrefix: 'superorto',
    useSecureCookies: appUrl.startsWith('https:'),
    ipAddress: { ipAddressHeaders: ['x-real-ip', 'x-forwarded-for'] },
    defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 1800,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendMail('reset', user.email, url)
    },
  },
  emailVerification: {
    sendOnSignUp: mailAvailable,
    sendVerificationEmail: async ({ user, url }) => {
      await sendMail('verify', user.email, url)
    },
    expiresIn: 3600,
    autoSignInAfterVerification: false,
  },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 12 },
  user: { deleteUser: { enabled: true } },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const name = user.name.trim()
          if (!name || name.length > 90 || user.email.length > 254)
            throw new APIError('BAD_REQUEST', { message: 'Nom ou adresse invalide.' })
          return { data: { ...user, name, image: null } }
        },
      },
      update: {
        before: async (data) => {
          if (data.name !== undefined && (!data.name.trim() || data.name.trim().length > 90))
            throw new APIError('BAD_REQUEST', { message: 'Nom invalide.' })
          return {
            data: {
              ...data,
              ...(data.name !== undefined ? { name: data.name.trim() } : {}),
              image: null,
            },
          }
        },
      },
    },
  },
  rateLimit: {
    enabled: production,
    storage: 'database',
    window: 60,
    max: 90,
    customRules: {
      '/sign-up/email': { window: 60, max: 5 },
      '/sign-in/email': { window: 60, max: 10 },
      '/request-password-reset': { window: 120, max: 3 },
      '/send-verification-email': { window: 120, max: 3 },
    },
  },
})
export async function prepareAuth() {
  const migrations = await getMigrations(auth.options)
  await migrations.runMigrations()
}
