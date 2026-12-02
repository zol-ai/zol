import "server-only";

import type { FunctionTool } from "openai/resources/responses/responses";
import {
  findTasksForAssistant,
  getClientSummaries,
  getTeamWorkload,
  getWorkspaceSummary,
} from "@/lib/firestore/assistantQueries";
import {
  createCard,
  deleteCard,
  getCards,
  updateCard,
} from "@/lib/firestore/cards";
import {
  createClient,
  deleteClient,
  getClients,
  updateClient,
} from "@/lib/firestore/clients";
import {
  createNote,
  deleteNote,
  getNotes,
  updateNote,
} from "@/lib/firestore/notes";
import {
  completeTask,
  createTask,
  deleteTask,
  reopenTask,
  updateTask,
} from "@/lib/firestore/tasks";
import {
  createTeamMember,
  deactivateTeamMember,
  getTeamMembers,
  updateTeamMember,
} from "@/lib/firestore/teamMembers";
import {
  cardMutationArgsSchema,
  cardUpdateArgsSchema,
  clientMutationArgsSchema,
  clientSummaryArgsSchema,
  clientUpdateArgsSchema,
  findTasksArgsSchema,
  idArgsSchema,
  listRecordsArgsSchema,
  listTeamMembersArgsSchema,
  noteMutationArgsSchema,
  noteUpdateArgsSchema,
  taskMutationArgsSchema,
  taskStatusArgsSchema,
  taskUpdateArgsSchema,
  teamMemberMutationArgsSchema,
  teamMemberUpdateArgsSchema,
  teamWorkloadArgsSchema,
  workspaceSummaryArgsSchema,
} from "@/lib/validation/companyBrain";

const colorEnum = ["blue", "green", "amber", "rose", "violet", "slate"];
const taskStatusEnum = ["todo", "in_progress", "completed"];
const taskPriorityEnum = ["low", "medium", "high"];
const clientStatusEnum = ["lead", "active", "paused", "closed"];

function objectParameters(
  properties: Record<string, unknown>,
  required: string[] = [],
) {
  return {
    type: "object",
    properties,
    required,
    additionalProperties: false,
  };
}

const listParameters = objectParameters({
  limit: { type: "integer", minimum: 1, maximum: 50 },
});

const idParameters = objectParameters(
  { id: { type: "string", description: "The exact Firestore document id." } },
  ["id"],
);

const taskInputProperties = {
  title: { type: "string", minLength: 1, maxLength: 200 },
  description: {
    type: "string",
    maxLength: 2000,
    description: "Optional details. Use an empty string to clear it during updates.",
  },
  assignedToId: {
    type: "string",
    description: "Exact team member id. Use list_team_members or get_team_workload first when needed.",
  },
  status: { type: "string", enum: taskStatusEnum },
  priority: { type: "string", enum: taskPriorityEnum },
  dueDate: {
    type: "string",
    pattern: "^\\d{4}-\\d{2}-\\d{2}$",
    description: "YYYY-MM-DD. Use an empty string to clear it during updates.",
  },
  clientId: {
    type: "string",
    description: "Exact client id. Use get_client_summaries or list_clients first when needed.",
  },
};

const noteInputProperties = {
  title: { type: "string", minLength: 1, maxLength: 160 },
  body: { type: "string", maxLength: 4000 },
  color: { type: "string", enum: colorEnum },
};

const clientInputProperties = {
  name: { type: "string", minLength: 1, maxLength: 160 },
  contactName: { type: "string", maxLength: 160 },
  contactEmail: { type: "string", format: "email" },
  status: { type: "string", enum: clientStatusEnum },
  color: { type: "string", enum: colorEnum },
  notes: { type: "string", maxLength: 2000 },
};

const teamMemberInputProperties = {
  name: { type: "string", minLength: 1, maxLength: 120 },
  email: { type: "string", format: "email" },
  role: { type: "string", maxLength: 120 },
  active: { type: "boolean" },
};

const cardTodoProperties = objectParameters(
  {
    id: { type: "string", minLength: 1, maxLength: 120 },
    text: { type: "string", minLength: 1, maxLength: 240 },
    done: { type: "boolean" },
  },
  ["id", "text", "done"],
);

const cardInputProperties = {
  title: { type: "string", minLength: 1, maxLength: 160 },
  todos: { type: "array", maxItems: 50, items: cardTodoProperties },
  color: { type: "string", enum: colorEnum },
  order: { type: "number", minimum: 0 },
};

function createTool(
  name: string,
  description: string,
  parameters: ReturnType<typeof objectParameters>,
): FunctionTool {
  return {
    type: "function" as const,
    name,
    description,
    strict: false,
    parameters,
  };
}

export const companyBrainTools: FunctionTool[] = [
  createTool(
    "get_workspace_summary",
    "Get exact current totals for tasks, task statuses, due and overdue work, people, and clients. Use this for any count or overall status question.",
    objectParameters({}),
  ),
  createTool(
    "find_tasks",
    "Find current tasks using optional status, priority, assignee name, client name, or due-date filters. Results include task ids and are ordered with open due work first.",
    objectParameters({
      status: { type: "string", enum: taskStatusEnum },
      priority: { type: "string", enum: taskPriorityEnum },
      assigneeName: { type: "string" },
      clientName: { type: "string" },
      dueDateState: {
        type: "string",
        enum: ["today", "overdue", "upcoming", "no_due"],
      },
      limit: { type: "integer", minimum: 1, maximum: 20 },
    }),
  ),
  createTool(
    "get_team_workload",
    "Get exact assigned task counts for every team member or one named person.",
    objectParameters({ memberName: { type: "string" } }),
  ),
  createTool(
    "get_client_summaries",
    "Get clients with ids, current status, and exact related open/completed task counts.",
    objectParameters({
      clientName: { type: "string" },
      status: { type: "string", enum: clientStatusEnum },
      limit: { type: "integer", minimum: 1, maximum: 20 },
    }),
  ),
  createTool(
    "list_team_members",
    "List team member records with ids for assignment, editing, activation, or deactivation.",
    objectParameters({
      activeOnly: { type: "boolean" },
      limit: { type: "integer", minimum: 1, maximum: 50 },
    }),
  ),
  createTool("list_notes", "List workspace notes with ids for reading or editing.", listParameters),
  createTool("list_clients", "List CRM clients with ids and contact fields for CRM work.", listParameters),
  createTool("list_cards", "List dashboard cards with ids and todos for board/card work.", listParameters),
  createTool(
    "create_task",
    "Create a task. Use this only when the user explicitly asks to add work.",
    objectParameters(taskInputProperties, ["title"]),
  ),
  createTool(
    "update_task",
    "Update a task by exact id. Resolve names to ids first when the user gives a name or title.",
    objectParameters(
      {
        id: { type: "string" },
        changes: objectParameters(taskInputProperties),
      },
      ["id", "changes"],
    ),
  ),
  createTool(
    "set_task_status",
    "Complete or reopen a task by exact id.",
    objectParameters(
      {
        id: { type: "string" },
        action: { type: "string", enum: ["complete", "reopen"] },
      },
      ["id", "action"],
    ),
  ),
  createTool("delete_task", "Delete a task by exact id. Use only for explicit delete requests.", idParameters),
  createTool(
    "create_note",
    "Create a workspace note. Use this only when the user explicitly asks to add or save a note.",
    objectParameters(noteInputProperties, ["title"]),
  ),
  createTool(
    "update_note",
    "Update a workspace note by exact id.",
    objectParameters(
      {
        id: { type: "string" },
        changes: objectParameters(noteInputProperties),
      },
      ["id", "changes"],
    ),
  ),
  createTool("delete_note", "Delete a workspace note by exact id. Use only for explicit delete requests.", idParameters),
  createTool(
    "create_client",
    "Create a CRM client record. Use this only when the user explicitly asks to add a client.",
    objectParameters(clientInputProperties, ["name"]),
  ),
  createTool(
    "update_client",
    "Update a CRM client by exact id.",
    objectParameters(
      {
        id: { type: "string" },
        changes: objectParameters(clientInputProperties),
      },
      ["id", "changes"],
    ),
  ),
  createTool("delete_client", "Delete a CRM client by exact id. This fails if tasks still reference the client.", idParameters),
  createTool(
    "create_team_member",
    "Create a team member record. Team records are assignment metadata and do not grant app login access.",
    objectParameters(teamMemberInputProperties, ["name"]),
  ),
  createTool(
    "update_team_member",
    "Update a team member record by exact id. This changes assignment metadata, not auth allowlist access.",
    objectParameters(
      {
        id: { type: "string" },
        changes: objectParameters(teamMemberInputProperties),
      },
      ["id", "changes"],
    ),
  ),
  createTool(
    "deactivate_team_member",
    "Archive/deactivate a team member by exact id while preserving historical task assignments.",
    idParameters,
  ),
  createTool(
    "create_card",
    "Create a dashboard card with optional todos. Use this only when the user explicitly asks to add a card.",
    objectParameters(cardInputProperties, ["title"]),
  ),
  createTool(
    "update_card",
    "Update a dashboard card by exact id. To edit todos, send the complete desired todos array.",
    objectParameters(
      {
        id: { type: "string" },
        changes: objectParameters(cardInputProperties),
      },
      ["id", "changes"],
    ),
  ),
  createTool("delete_card", "Delete a dashboard card by exact id. Use only for explicit delete requests.", idParameters),
];

function parseArguments(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new Error("The model supplied invalid tool arguments.");
  }
}

function mutationResult(action: string, record: unknown) {
  return { action, record };
}

function deletionResult(action: string, id: string) {
  return { action, id, ok: true };
}

function limitRecords<T>(records: T[], limit: number) {
  return {
    generatedAt: new Date().toISOString(),
    total: records.length,
    returned: Math.min(records.length, limit),
    records: records.slice(0, limit),
  };
}

export async function executeCompanyBrainTool(name: string, argumentsJson: string) {
  const input = parseArguments(argumentsJson);
  switch (name) {
    case "get_workspace_summary":
      workspaceSummaryArgsSchema.parse(input);
      return getWorkspaceSummary();
    case "find_tasks":
      return findTasksForAssistant(findTasksArgsSchema.parse(input));
    case "get_team_workload":
      return getTeamWorkload(teamWorkloadArgsSchema.parse(input));
    case "get_client_summaries":
      return getClientSummaries(clientSummaryArgsSchema.parse(input));
    case "list_team_members": {
      const args = listTeamMembersArgsSchema.parse(input);
      return limitRecords(await getTeamMembers({ activeOnly: args.activeOnly }), args.limit);
    }
    case "list_notes": {
      const args = listRecordsArgsSchema.parse(input);
      return limitRecords(await getNotes(), args.limit);
    }
    case "list_clients": {
      const args = listRecordsArgsSchema.parse(input);
      return limitRecords(await getClients(), args.limit);
    }
    case "list_cards": {
      const args = listRecordsArgsSchema.parse(input);
      return limitRecords(await getCards(), args.limit);
    }
    case "create_task":
      return mutationResult(
        "created_task",
        await createTask({
          ...taskMutationArgsSchema.parse(input),
          assignedToName: undefined,
        }),
      );
    case "update_task": {
      const args = taskUpdateArgsSchema.parse(input);
      return mutationResult("updated_task", await updateTask(args.id, args.changes));
    }
    case "set_task_status": {
      const args = taskStatusArgsSchema.parse(input);
      return mutationResult(
        args.action === "complete" ? "completed_task" : "reopened_task",
        args.action === "complete" ? await completeTask(args.id) : await reopenTask(args.id),
      );
    }
    case "delete_task": {
      const { id } = idArgsSchema.parse(input);
      await deleteTask(id);
      return deletionResult("deleted_task", id);
    }
    case "create_note":
      return mutationResult("created_note", await createNote(noteMutationArgsSchema.parse(input)));
    case "update_note": {
      const args = noteUpdateArgsSchema.parse(input);
      return mutationResult("updated_note", await updateNote(args.id, args.changes));
    }
    case "delete_note": {
      const { id } = idArgsSchema.parse(input);
      await deleteNote(id);
      return deletionResult("deleted_note", id);
    }
    case "create_client":
      return mutationResult("created_client", await createClient(clientMutationArgsSchema.parse(input)));
    case "update_client": {
      const args = clientUpdateArgsSchema.parse(input);
      return mutationResult("updated_client", await updateClient(args.id, args.changes));
    }
    case "delete_client": {
      const { id } = idArgsSchema.parse(input);
      await deleteClient(id);
      return deletionResult("deleted_client", id);
    }
    case "create_team_member":
      return mutationResult(
        "created_team_member",
        await createTeamMember(teamMemberMutationArgsSchema.parse(input)),
      );
    case "update_team_member": {
      const args = teamMemberUpdateArgsSchema.parse(input);
      return mutationResult("updated_team_member", await updateTeamMember(args.id, args.changes));
    }
    case "deactivate_team_member": {
      const { id } = idArgsSchema.parse(input);
      return mutationResult("deactivated_team_member", await deactivateTeamMember(id));
    }
    case "create_card":
      return mutationResult("created_card", await createCard(cardMutationArgsSchema.parse(input)));
    case "update_card": {
      const args = cardUpdateArgsSchema.parse(input);
      return mutationResult("updated_card", await updateCard(args.id, args.changes));
    }
    case "delete_card": {
      const { id } = idArgsSchema.parse(input);
      await deleteCard(id);
      return deletionResult("deleted_card", id);
    }
    default:
      throw new Error(`Unknown Company Brain tool: ${name}`);
  }
}

