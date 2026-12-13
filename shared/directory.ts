import { z } from 'zod'
import { plain, profileSchema, type EntityVersion } from './models.ts'
export const specialties = [
  'Chirurgie dentaire',
  'Orthodontie',
  'Chirurgie maxillo-faciale',
  'Pédodontie',
  'Parodontologie',
  'Endodontie',
  'Médecine générale',
  'ORL',
  'Orthophonie',
  'Kinésithérapie',
  'Radiologie',
  'Laboratoire',
  'Autre',
] as const
const short = (max: number) => z.string().trim().max(max).default('')
export const contactSchema = z
  .object({
    name: z.string().trim().min(1).max(150),
    specialty: z.enum(specialties).default('Chirurgie dentaire'),
    practice: short(150),
    email: profileSchema.shape.email,
    phone: profileSchema.shape.phone,
    address: profileSchema.shape.address,
    zip: profileSchema.shape.zip,
    city: profileSchema.shape.city,
    notes: short(1200),
  })
  .strict()
export type ContactInfo = z.output<typeof contactSchema>
export type Contact = ContactInfo & EntityVersion & { archivedAt: string | null; isExample: boolean }
export function lookup(c: ContactInfo) {
  return [c.name, c.practice, c.city, c.email].map((t) => plain(t).replace(/\s+/g, ' ')).join('|')
}
export const contactPlace = (c: ContactInfo) =>
  [c.address, [c.zip, c.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')
export const contactLabel = (c: ContactInfo) => [c.name, c.practice, c.city].filter(Boolean).join(' · ')
export function matchesContact(c: ContactInfo, search: string) {
  const corpus = plain(
    [c.name, c.practice, c.city, c.specialty, c.phone, c.phone.replace(/\D/g, ''), c.email, c.zip].join(
      ' ',
    ),
  )
  return plain(search)
    .split(/\s+/)
    .every((t) => corpus.includes(t))
}
