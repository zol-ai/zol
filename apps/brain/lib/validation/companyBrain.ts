import { z } from "zod";
import {
  cardCreateSchema,
  cardUpdateSchema,
  clientCreateSchema,
  clientUpdateSchema,
  noteCreateSchema,
  noteUpdateSchema,
  taskCreateSchema,
  teamMemberCreateSchema,
  teamMemberUpdateSchema,
} from "./schemas";

const taskAgentInputSchema = taskCreateSchema.omit({ assignedToName: true }).strict();

export const companyBrainRequestSchema = z
  .object({
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().min(1).max(3000),
        }),
      )
      .min(1)
      .max(12),
  })
  .strict()
  .refine(
    ({ messages }) =>
      messages.reduce((total, message) => total + message.content.length, 0) <= 12000,
    "Conversation is too long. Clear the chat and try again.",
  )
  .refine(
    ({ messages }) => messages.at(-1)?.role === "user",
    "The last message must be from the user.",
  );

export const workspaceSummaryArgsSchema = z.object({}).strict();

export const findTasksArgsSchema = z
  .object({
    status: z.enum(["todo", "in_progress", "completed"]).optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    assigneeName: z.string().trim().min(1).max(120).optional(),
    clientName: z.string().trim().min(1).max(160).optional(),
    dueDateState: z
      .enum(["today", "overdue", "upcoming", "no_due"])
      .optional(),
    limit: z.number().int().min(1).max(20).default(10),
  })
  .strict();

export const teamWorkloadArgsSchema = z
  .object({
    memberName: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const clientSummaryArgsSchema = z
  .object({
    clientName: z.string().trim().min(1).max(160).optional(),
    status: z.enum(["lead", "active", "paused", "closed"]).optional(),
    limit: z.number().int().min(1).max(20).default(10),
  })
  .strict();

export const listRecordsArgsSchema = z
  .object({
    limit: z.number().int().min(1).max(50).default(20),
  })
  .strict();

export const listTeamMembersArgsSchema = z
  .object({
    activeOnly: z.boolean().default(false),
    limit: z.number().int().min(1).max(50).default(20),
  })
  .strict();

export const idArgsSchema = z
  .object({
    id: z.string().trim().min(1).max(160),
  })
  .strict();

export const taskMutationArgsSchema = taskAgentInputSchema;
export const taskUpdateArgsSchema = z
  .object({
    id: z.string().trim().min(1).max(160),
    changes: taskAgentInputSchema.partial().refine(
      (value) => Object.keys(value).length > 0,
      "At least one field is required",
    ),
  })
  .strict();
export const taskStatusArgsSchema = z
  .object({
    id: z.string().trim().min(1).max(160),
    action: z.enum(["complete", "reopen"]),
  })
  .strict();

export const noteMutationArgsSchema = noteCreateSchema.strict();
export const noteUpdateArgsSchema = z
  .object({
    id: z.string().trim().min(1).max(160),
    changes: noteUpdateSchema,
  })
  .strict();

export const clientMutationArgsSchema = clientCreateSchema.strict();
export const clientUpdateArgsSchema = z
  .object({
    id: z.string().trim().min(1).max(160),
    changes: clientUpdateSchema,
  })
  .strict();

export const teamMemberMutationArgsSchema = teamMemberCreateSchema.strict();
export const teamMemberUpdateArgsSchema = z
  .object({
    id: z.string().trim().min(1).max(160),
    changes: teamMemberUpdateSchema,
  })
  .strict();

export const cardMutationArgsSchema = cardCreateSchema.strict();
export const cardUpdateArgsSchema = z
  .object({
    id: z.string().trim().min(1).max(160),
    changes: cardUpdateSchema,
  })
  .strict();

export type FindTasksArgs = z.infer<typeof findTasksArgsSchema>;
export type TeamWorkloadArgs = z.infer<typeof teamWorkloadArgsSchema>;
export type ClientSummaryArgs = z.infer<typeof clientSummaryArgsSchema>;
export type ListRecordsArgs = z.infer<typeof listRecordsArgsSchema>;
export type ListTeamMembersArgs = z.infer<typeof listTeamMembersArgsSchema>;
