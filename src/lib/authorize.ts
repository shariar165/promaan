/** One policy table guards every route and button, and /security renders it. */
import type { Role } from "./schema";

export const ACTIONS = {
  "bid.view": "See bids, library and drafts of the own workspace",
  "bid.intake": "Add documents and confirm facts",
  "matrix.edit": "Edit requirements, owners and status",
  "decision.record": "Record the bid decision",
  "library.edit": "Add and edit evidence",
  "library.approve": "Approve evidence for citing",
  "section.edit": "Write and edit sections, comment",
  "ai.run": "Run agents and the copilot",
  "section.approve": "Approve a section",
  "bid.signoff": "Sign off the whole bid",
  "plan.edit": "Edit tasks and dates",
  "submission.log": "Log a submission receipt",
  "export.run": "Export files and data",
  "memory.edit": "Edit memory and consent",
  "workspace.delete": "Delete or restore the workspace",
  "automation.run": "Run and switch automations",
  "admin.view": "Open the admin console",
  "admin.edit": "Change members, agents, providers and flags",
  "audit.view": "Read the audit log",
} as const;
export type Action = keyof typeof ACTIONS;

const EDIT: Action[] = ["bid.view", "bid.intake", "matrix.edit", "library.edit", "section.edit", "ai.run", "plan.edit", "export.run", "audit.view"];
export const POLICY: Record<Role, readonly Action[]> = {
  proposal_manager: [...EDIT, "decision.record", "submission.log", "memory.edit", "automation.run"],
  contributor: EDIT,
  reviewer: ["bid.view", "section.edit", "ai.run", "library.approve", "section.approve", "bid.signoff", "export.run", "audit.view"],
  org_admin: ["bid.view", "library.edit", "library.approve", "ai.run", "export.run", "memory.edit", "workspace.delete", "automation.run", "admin.view", "admin.edit", "audit.view"],
  auditor: ["bid.view", "admin.view", "audit.view"],
};
export const ROLE_LABEL: Record<Role, string> = { proposal_manager: "Proposal manager", contributor: "Contributor", reviewer: "Reviewer", org_admin: "Workspace admin", auditor: "Auditor" };

export type Verdict = { ok: true } | { ok: false; reason: string };
/** `authorId` and `actorId` stop people from approving their own work. */
export function authorize(role: Role, action: Action, ctx: { actorId?: string; authorId?: string | null } = {}): Verdict {
  if (!POLICY[role]?.includes(action)) {
    const who = (Object.keys(POLICY) as Role[]).filter((r) => POLICY[r].includes(action)).map((r) => ROLE_LABEL[r].toLowerCase());
    return { ok: false, reason: `${ROLE_LABEL[role] ?? role}s cannot do this: ${ACTIONS[action].toLowerCase()}. Allowed: ${who.join(", ")}.` };
  }
  if ((action === "section.approve" || action === "library.approve") && ctx.authorId && ctx.authorId === ctx.actorId)
    return { ok: false, reason: "Nobody approves their own work. Ask another reviewer." };
  return { ok: true };
}
