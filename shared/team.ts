import { z } from 'zod'
import type { ClinicRef } from './models.ts'
export const colleagueRole = z.enum(['assistant', 'practitioner'])
export const inviteSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    role: colleagueRole,
    send: z.boolean().default(false),
  })
  .strict()
export type Invitation = {
  id: string
  email: string
  role: z.output<typeof colleagueRole>
  expiresAt: string
}
export type IncomingInvitation = Omit<Invitation, 'email'> & { clinicId: string; clinicName: string }
export type InviteResponse = { invitation: Invitation; sent: boolean }
export type Joined = Pick<ClinicRef, 'id'>
