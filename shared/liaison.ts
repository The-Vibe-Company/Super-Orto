import { z } from 'zod'
import { idSchema, type EntityVersion } from './models.ts'
export const remarkSchema = z.string().trim().min(1).max(4000)
export const discussionSchema = z
  .object({
    subject: z.string().trim().min(1).max(150),
    body: remarkSchema,
    targetId: z.string().min(1).max(128).nullable().default(null),
    patientId: idSchema.nullable().default(null),
    clinical: z.boolean().default(false),
    urgent: z.boolean().default(false),
  })
  .strict()
export type DiscussionInput = z.output<typeof discussionSchema>
export type Discussion = EntityVersion &
  Omit<DiscussionInput, 'body'> & {
    authorId: string | null
    sequence: number
    latest: number
    taskId: string | null
    preview: string
    pinned: boolean
    updatedAt: string
    closedAt: string | null
  }
export type Remark = { authorId: string | null; ordinal: number; body: string; createdAt: string }
export type Seen = { userId: string; latest: number; seenAt: string }
export type Conversation = { messages: Remark[]; seen: Seen[] }
export type HandoverSummary = { unread: number; urgent: number }
export const unread = (d: Discussion) => d.latest < d.sequence && !d.closedAt
