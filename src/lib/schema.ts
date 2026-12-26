/**
 * Single source of truth for every type, form, API check and the /data dictionary.
 * Each field carries a privacy class through zod metadata: see `fieldInfo()`.
 */
import { z } from "zod";

export const ROLES = ["proposal_manager", "contributor", "reviewer", "org_admin", "auditor"] as const;
export const STAGES = ["new", "qualify", "draft", "review", "submitted"] as const;
export const REQ_TYPES = ["eligibility", "mandatory", "scored", "format", "submission", "contract"] as const;
export const STRENGTHS = ["must", "should", "may"] as const;
export const REQ_STATUS = ["open", "in_progress", "answered", "not_applicable"] as const;
export const EVIDENCE_KINDS = ["fact", "certificate", "project", "cv", "policy", "boilerplate"] as const;
export const CLASSES = ["Public", "Confidential", "Restricted"] as const;
export const PROOFS = ["green", "amber", "red"] as const;
export const LANGS = ["en", "bn", "fr", "es"] as const;
export const SECTION_STATUS = ["empty", "draft", "in_review", "approved"] as const;
export const PROVIDERS = ["groq", "openrouter", "rules"] as const;

export type Role = (typeof ROLES)[number];
export type Stage = (typeof STAGES)[number];
export type ReqType = (typeof REQ_TYPES)[number];
export type Strength = (typeof STRENGTHS)[number];
export type ReqStatus = (typeof REQ_STATUS)[number];
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];
export type DataClass = (typeof CLASSES)[number];
export type Proof = (typeof PROOFS)[number];
export type Lang = (typeof LANGS)[number];

/** Privacy classes used by the dictionary on /data. */
export type Privacy = "public" | "internal" | "confidential" | "personal" | "security";
const tag = (privacy: Privacy) => <T extends z.ZodType>(s: T, note = ""): T => s.meta({ privacy, note }) as T;
const pub = tag("public");
const int = tag("internal");
const conf = tag("confidential");
const pers = tag("personal");
const sec = tag("security");

const id = () => int(z.string().min(1).max(80), "Stable identifier");
const text = (max = 400) => z.string().max(max);
const iso = () => z.string().min(10).max(40);
const lang = () => z.enum(LANGS);

export const OrganizationSchema = z.object({
  id: id(),
  name: pub(text(120), "Workspace name"),
  kind: pub(z.enum(["firm", "ngo", "nonprofit", "product"])),
  country: pub(text(60)),
  city: pub(text(60)),
  timezone: pub(text(60), "IANA zone"),
  about: pub(text(600)),
});
export const ProfileSchema = z.object({
  id: id(),
  org_id: id(),
  name: pers(text(80), "Synthetic person"),
  role: int(z.enum(ROLES)),
  title: int(text(80)),
});
export const ConsentSchema = z.object({
  id: id(),
  org_id: id(),
  key: int(z.enum(["ai_drafting", "openrouter_free", "memory", "analytics"])),
  label: int(text(160)),
  granted: int(z.boolean()),
  updated_at: int(iso()),
});
export const OpportunitySchema = z.object({
  id: id(),
  org_id: id(),
  title: conf(text(200)),
  issuer: conf(text(160)),
  country: int(text(60)),
  kind: int(z.enum(["tender", "grant", "rfp", "contest"])),
  deadline: int(iso().nullable(), "UTC instant, null when the document gives none"),
  timezone: int(text(60), "Issuer's IANA zone"),
  budget: conf(text(160)),
  method: int(text(300), "How the issuer wants the bid delivered"),
  stage: int(z.enum(STAGES)),
  source_hash: int(text(80), "sha256 of the source text, catches duplicate uploads"),
  language: int(lang()),
  page_limit: int(z.number().int().nullable()),
  deadline_confirmed: int(z.boolean(), "A person confirmed the deadline"),
  eligibility_confirmed: int(z.boolean(), "A person confirmed eligibility"),
  eligibility_failed: int(z.boolean()),
  outcome: conf(z.enum(["pending", "won", "lost", "no_bid"])),
  outcome_reason: conf(text(500)),
  summary: conf(text(800)),
  synthetic: int(z.boolean(), "True for seed data"),
  created_at: int(iso()),
});
export const DocumentSchema = z.object({
  id: id(),
  opportunity_id: id(),
  name: conf(text(200)),
  kind: int(z.enum(["source", "addendum"])),
  page_count: int(z.number().int().min(0).max(150)),
  chars: int(z.number().int()),
  hash: int(text(80)),
  language: int(lang()),
  flags: sec(z.array(text(400)), "Guardian findings such as injected commands"),
  uploaded_at: int(iso()),
});
export const PageSchema = z.object({
  id: id(),
  document_id: id(),
  number: int(z.number().int().min(1).max(150)),
  text: conf(z.string().max(20000), "Kept in the browser (IndexedDB for uploads)"),
});
export const RequirementSchema = z.object({
  id: id(),
  opportunity_id: id(),
  document_id: id(),
  ref: int(text(20), "Clause number in the source"),
  title: conf(text(160)),
  quote: conf(text(1200), "Word for word from the source"),
  page: int(z.number().int().min(1)),
  type: int(z.enum(REQ_TYPES)),
  strength: int(z.enum(STRENGTHS)),
  owner: pers(text(80), "Profile id"),
  status: int(z.enum(REQ_STATUS)),
  section_id: int(z.string().nullable()),
  evidence_ids: int(z.array(z.string())),
  ambiguity: int(text(400).nullable(), "Why this may need a question to the issuer"),
  classified_by: int(z.enum(["rules", "model", "person"])),
});
export const CriterionSchema = z.object({
  id: id(),
  opportunity_id: id(),
  ref: int(text(20)),
  title: conf(text(160)),
  weight: int(z.number().min(0).max(100)),
  quote: conf(text(600)),
  page: int(z.number().int().min(1)),
});
export const KeyDateSchema = z.object({
  id: id(),
  opportunity_id: id(),
  kind: int(z.enum(["deadline", "questions", "event", "start"])),
  label: int(text(160)),
  at: int(iso()),
  timezone: int(text(60)),
  quote: conf(text(600)),
  page: int(z.number().int().min(1)),
});
export const AddendumSchema = z.object({
  id: id(),
  opportunity_id: id(),
  document_id: id(),
  title: conf(text(200)),
  issued_on: int(iso()),
  new_deadline: int(iso().nullable()),
  applied: int(z.boolean()),
});
export const RequirementChangeSchema = z.object({
  id: id(),
  addendum_id: id(),
  opportunity_id: id(),
  kind: int(z.enum(["new", "changed", "removed"])),
  ref: int(text(20)),
  before: conf(text(1200)),
  after: conf(text(1200)),
  section_ids: int(z.array(z.string()), "Drafts this change affects"),
});
export const WeightsSchema = z.object({
  fit: z.number().min(0).max(100),
  evidence: z.number().min(0).max(100),
  capacity: z.number().min(0).max(100),
  value: z.number().min(0).max(100),
  competition: z.number().min(0).max(100),
});
export const BidScoreSchema = z.object({
  id: id(),
  opportunity_id: id(),
  factors: conf(WeightsSchema, "Each factor 0 to 100"),
  weights: int(WeightsSchema, "Shares that add up to 100"),
  total: conf(z.number()),
  verdict: conf(z.enum(["bid", "consider", "no_bid"])),
  failed_gates: conf(z.array(z.string())),
});
export const DecisionSchema = z.object({
  id: id(),
  opportunity_id: id(),
  choice: conf(z.enum(["bid", "no_bid", "hold"])),
  reason: conf(text(800)),
  score: conf(z.number()),
  by: pers(text(80), "Named person who decided"),
  at: int(iso()),
});
export const EvidenceItemSchema = z.object({
  id: id(),
  org_id: id(),
  kind: int(z.enum(EVIDENCE_KINDS)),
  title: conf(text(200)),
  body: conf(z.string().max(6000)),
  owner: pers(text(80)),
  expires_on: int(iso().nullable()),
  approved: int(z.boolean()),
  approved_by: pers(z.string().nullable()),
  class: int(z.enum(CLASSES)),
  source: int(text(200), "Where the passage comes from"),
  updated_at: int(iso()),
});
export const EvidenceChunkSchema = z.object({
  id: id(),
  evidence_id: id(),
  org_id: id(),
  title: conf(text(200)),
  text: conf(text(1500)),
  class: int(z.enum(CLASSES)),
});
export const SectionSchema = z.object({
  id: id(),
  opportunity_id: id(),
  title: conf(text(200)),
  order: int(z.number().int()),
  criterion_ids: int(z.array(z.string())),
  requirement_ids: int(z.array(z.string())),
  target_words: int(z.number().int()),
  max_words: int(z.number().int()),
  status: int(z.enum(SECTION_STATUS)),
  author_id: pers(text(80)),
  approved_by: pers(z.string().nullable()),
  lang: int(lang()),
  flagged: int(z.boolean(), "Set when an addendum affects this draft"),
  updated_at: int(iso()),
});
export const SentenceSchema = z.object({
  id: id(),
  section_id: id(),
  opportunity_id: id(),
  order: int(z.number().int()),
  text: conf(text(1500)),
  evidence_ids: int(z.array(z.string()), "Chunk ids this sentence cites"),
  requirement_ids: int(z.array(z.string())),
  proof: int(z.enum(PROOFS)),
  reason: int(text(400), "Why the proof check chose this colour"),
  ai_written: int(z.boolean()),
});
export const VersionSchema = z.object({
  id: id(),
  section_id: id(),
  opportunity_id: id(),
  label: int(text(120)),
  at: int(iso()),
  by: pers(text(80)),
  text: conf(z.string().max(30000)),
});
export const CommentSchema = z.object({
  id: id(),
  section_id: id(),
  opportunity_id: id(),
  by: pers(text(80)),
  at: int(iso()),
  text: conf(z.string().min(1).max(1000)),
  resolved: int(z.boolean()),
});
export const TaskSchema = z.object({
  id: id(),
  opportunity_id: id(),
  title: conf(text(200)),
  kind: int(z.enum(["questions", "evidence", "draft", "review", "signoff", "submit", "fix"])),
  due: int(iso()),
  owner: pers(text(80)),
  status: int(z.enum(["todo", "doing", "done"])),
});
export const ApprovalSchema = z.object({
  id: id(),
  opportunity_id: id(),
  kind: int(z.enum(["section", "signoff", "evidence"])),
  target_id: id(),
  by: pers(text(80)),
  at: int(iso()),
  note: conf(text(500)),
});
export const SubmissionSchema = z.object({
  id: id(),
  opportunity_id: id(),
  method: int(text(200)),
  receipt: conf(text(200)),
  by: pers(text(80), "Named person who submitted"),
  at: int(iso()),
});
export const MemorySchema = z.object({
  id: id(),
  org_id: id(),
  kind: int(z.enum(["organisation", "episode"])),
  text: conf(z.string().min(1).max(600)),
  source: int(text(200)),
  confirmed_by: pers(z.string().nullable()),
  created_at: int(iso()),
  expires_at: int(iso().nullable()),
  paused: int(z.boolean()),
});
export const GuidanceNoteSchema = z.object({
  id: id(),
  topic: pub(z.enum(["rfp", "grant", "tender"])),
  title: pub(text(160)),
  body: pub(text(900)),
  source: pub(text(300)),
  review_status: pub(z.enum(["reviewed", "needs_review"])),
});
export const AiRunSchema = z.object({
  id: id(),
  org_id: id(),
  opportunity_id: int(z.string().nullable()),
  agent: int(text(60)),
  purpose: int(text(160)),
  provider: int(z.enum(PROVIDERS)),
  model: int(text(80)),
  latency_ms: int(z.number()),
  tokens: int(z.number()),
  confidence: int(z.number().min(0).max(1)),
  fallback: int(z.boolean(), "True when an earlier model in the chain was skipped"),
  flags: sec(z.array(text(300))),
  feedback: int(z.enum(["none", "up", "down"])),
  at: int(iso()),
});
export const MessageSchema = z.object({
  id: id(),
  org_id: id(),
  opportunity_id: int(z.string().nullable()),
  role: int(z.enum(["user", "assistant"])),
  text: conf(z.string().max(6000)),
  lang: int(lang()),
  at: int(iso()),
  agents: int(z.array(z.string())),
  tools: int(z.array(z.string())),
  sources: int(z.array(z.object({ label: z.string(), quote: z.string(), href: z.string() }))),
  confidence: int(z.number().min(0).max(1)),
  mode: int(z.enum(["online", "offline"])),
});
export const AgentSchema = z.object({
  id: id(),
  name: pub(text(60)),
  purpose: pub(text(300)),
  version: pub(z.number().int().min(1)),
  prompt: int(z.string().min(20).max(4000)),
  previous_prompt: int(z.string().max(4000), "Last version, used for the diff"),
  tools: pub(z.array(z.string())),
  output: pub(text(300), "Name and shape of the output schema"),
  keywords: pub(z.array(z.string()), "Orchestrator routing words"),
  enabled: int(z.boolean()),
});
export const AutomationSchema = z.object({
  id: id(),
  name: pub(text(80)),
  description: pub(text(300)),
  cadence: pub(text(80)),
  enabled: int(z.boolean()),
  last_run: int(iso().nullable()),
});
export const AutomationRunSchema = z.object({
  id: id(),
  org_id: id(),
  automation_id: id(),
  at: int(iso()),
  trigger: int(z.enum(["manual", "app_open"])),
  result: int(text(600)),
  items: int(z.number().int()),
});
export const FeatureFlagSchema = z.object({
  id: id(),
  label: pub(text(120)),
  description: pub(text(300)),
  enabled: int(z.boolean()),
});
export const DataRequestSchema = z.object({
  id: id(),
  org_id: id(),
  kind: int(z.enum(["access", "export", "correct", "delete"])),
  subject: pers(text(120)),
  status: int(z.enum(["open", "in_progress", "done", "declined"])),
  opened_at: int(iso()),
  due_at: int(iso()),
  note: int(text(400)),
});
export const AuditEventSchema = z.object({
  action: int(z.string().min(2).max(60), "Dotted verb such as section.edit"),
  target: int(z.string().max(160)),
  detail: conf(z.string().max(500)),
});
export const AuditLogSchema = AuditEventSchema.extend({
  id: id(),
  seq: int(z.number().int().min(1)),
  at: int(iso(), "Server time"),
  actor: pers(text(80)),
  role: int(z.enum(ROLES)),
  org_id: id(),
  prev_hash: sec(z.string().max(64)),
  hash: sec(z.string().max(64), "sha256(previous hash + event)"),
  sig: sec(z.string().max(64), "HMAC-SHA256 over the hash"),
});

/** Every table in one map: the store, the API and /data are all built from it. */
export const TABLES = {
  organizations: OrganizationSchema,
  profiles: ProfileSchema,
  consents: ConsentSchema,
  opportunities: OpportunitySchema,
  documents: DocumentSchema,
  pages: PageSchema,
  requirements: RequirementSchema,
  criteria: CriterionSchema,
  key_dates: KeyDateSchema,
  addenda: AddendumSchema,
  requirement_changes: RequirementChangeSchema,
  bid_scores: BidScoreSchema,
  decisions: DecisionSchema,
  evidence_items: EvidenceItemSchema,
  evidence_chunks: EvidenceChunkSchema,
  sections: SectionSchema,
  sentences: SentenceSchema,
  versions: VersionSchema,
  comments: CommentSchema,
  tasks: TaskSchema,
  approvals: ApprovalSchema,
  submissions: SubmissionSchema,
  memories: MemorySchema,
  guidance_notes: GuidanceNoteSchema,
  messages: MessageSchema,
  agents: AgentSchema,
  ai_runs: AiRunSchema,
  automations: AutomationSchema,
  automation_runs: AutomationRunSchema,
  feature_flags: FeatureFlagSchema,
  data_requests: DataRequestSchema,
  audit_logs: AuditLogSchema,
} as const;

export type TableName = keyof typeof TABLES;
export type Row<T extends TableName> = z.infer<(typeof TABLES)[T]>;
export type DB = { [T in TableName]: Row<T>[] };

export type Organization = Row<"organizations">;
export type Profile = Row<"profiles">;
export type Consent = Row<"consents">;
export type Opportunity = Row<"opportunities">;
export type Doc = Row<"documents">;
export type Page = Row<"pages">;
export type Requirement = Row<"requirements">;
export type Criterion = Row<"criteria">;
export type KeyDate = Row<"key_dates">;
export type Addendum = Row<"addenda">;
export type RequirementChange = Row<"requirement_changes">;
export type Weights = z.infer<typeof WeightsSchema>;
export type BidScore = Row<"bid_scores">;
export type Decision = Row<"decisions">;
export type EvidenceItem = Row<"evidence_items">;
export type EvidenceChunk = Row<"evidence_chunks">;
export type Section = Row<"sections">;
export type Sentence = Row<"sentences">;
export type Version = Row<"versions">;
export type Comment = Row<"comments">;
export type Task = Row<"tasks">;
export type Approval = Row<"approvals">;
export type Submission = Row<"submissions">;
export type Memory = Row<"memories">;
export type GuidanceNote = Row<"guidance_notes">;
export type AiRun = Row<"ai_runs">;
export type Message = Row<"messages">;
export type Agent = Row<"agents">;
export type Automation = Row<"automations">;
export type AutomationRun = Row<"automation_runs">;
export type FeatureFlag = Row<"feature_flags">;
export type DataRequest = Row<"data_requests">;
export type AuditEvent = z.infer<typeof AuditEventSchema>;
export type AuditLog = Row<"audit_logs">;

export type FieldInfo = { field: string; type: string; privacy: Privacy; note: string; nullable: boolean };
/** Reads the dictionary rows for one table straight from its zod schema. */
export function fieldInfo(table: TableName): FieldInfo[] {
  const shape = TABLES[table].shape as Record<string, z.ZodType>;
  return Object.entries(shape).map(([field, s]) => {
    const meta = (s.meta() ?? {}) as { privacy?: Privacy; note?: string };
    let inner = s as unknown as { def: { type: string; innerType?: unknown; entries?: Record<string, string> } };
    let nullable = false;
    while (inner.def.type === "nullable" || inner.def.type === "optional") {
      nullable = true;
      inner = inner.def.innerType as typeof inner;
    }
    const type = inner.def.type === "enum" && inner.def.entries ? Object.keys(inner.def.entries).join(" | ") : inner.def.type;
    return { field, type, privacy: meta.privacy ?? "internal", note: meta.note ?? "", nullable };
  });
}
