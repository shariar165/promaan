/** Request and response shapes of every API route. Routes parse the request with these; pages import the types. */
import { z } from "zod";
import { AuditEventSchema, AuditLogSchema, AiRunSchema, CLASSES, LANGS, PROOFS, REQ_TYPES } from "./schema";

const id = z.string().min(1).max(80);
const chunk = z.object({ id, evidence_id: id, org_id: id, title: z.string().max(200), text: z.string().max(1500), class: z.enum(CLASSES) });
const reqLite = z.object({ id, ref: z.string().max(20), quote: z.string().max(1200), strength: z.enum(["must", "should", "may"]).default("must") });
const sentenceLite = z.object({ text: z.string().max(1500), evidence_ids: z.array(z.string()).max(8), requirement_ids: z.array(z.string()).max(12) });
export type ChunkLite = z.infer<typeof chunk>;

/* POST /api/session {profile_id} -> SessionInfo. GET returns the present one. */
export const SessionRequest = z.object({ profile_id: id });
export type SessionInfo = { profile_id: string; name: string; role: import("./schema").Role; org_id: string };

/* POST /api/ai: one route, five tasks. Every answer carries `run` (store it in ai_runs) and `mode`. */
/** `providers`: from usePromaan().aiOptions. `synthetic`: true for seed bids; free models only see Public or synthetic text. */
const common = { opportunity_id: z.string().max(80).nullable().default(null), providers: z.array(z.enum(["groq", "openrouter"])).max(2).default([]), synthetic: z.boolean().default(false) };
export const AiRequest = z.discriminatedUnion("task", [
  z.object({ task: z.literal("classify"), ...common, items: z.array(z.object({ id, ref: z.string().max(20), quote: z.string().max(1200) })).min(1).max(8) }),
  z.object({
    task: z.literal("draft"), ...common, lang: z.enum(LANGS).default("en"), section: z.object({ id, title: z.string().max(200), target_words: z.number() }), org_name: z.string().max(120), issuer: z.string().max(160),
    requirements: z.array(reqLite).max(14), evidence: z.array(chunk).max(14), memories: z.array(z.string().max(600)).max(5).default([]),
  }),
  z.object({
    task: z.literal("rewrite"), ...common, mode: z.enum(["improve", "shorten", "translate"]), lang: z.enum(LANGS).default("en"), section: z.object({ id, title: z.string().max(200) }), org_name: z.string().max(120), issuer: z.string().max(160),
    sentences: z.array(sentenceLite).min(1).max(40), requirements: z.array(reqLite).max(14).default([]), evidence: z.array(chunk).max(14),
  }),
  z.object({
    task: z.literal("evaluate"), ...common,
    criteria: z.array(z.object({ id, title: z.string().max(160), weight: z.number(), text: z.string().max(2500), proven: z.number(), total: z.number(), open: z.array(z.string().max(200)).max(20) })).min(1).max(10),
  }),
  z.object({
    task: z.literal("copilot"), ...common, question: z.string().min(1).max(1000), lang: z.enum(["en", "bn"]).default("en"),
    context: z.object({
      bid: z.string().max(600), facts: z.array(z.object({ label: z.string().max(200), quote: z.string().max(1200), href: z.string().max(300) })).max(12), summary: z.string().max(1500),
    }),
  }),
]);
export type AiRequest = z.input<typeof AiRequest>;
export type RunInfo = Omit<z.infer<typeof AiRunSchema>, "id" | "org_id" | "at" | "feedback">;
export type ProvenSentence = { text: string; evidence_ids: string[]; requirement_ids: string[]; proof: (typeof PROOFS)[number]; reason: string };
export type AiMode = "online" | "offline";
export type ClassifyResult = { mode: AiMode; run: RunInfo; items: { id: string; type: (typeof REQ_TYPES)[number]; title: string; ambiguity: string | null }[] };
export type DraftResult = { mode: AiMode; run: RunInfo; sentences: ProvenSentence[]; unanswered: string[]; note: string };
export type EvaluateResult = { mode: AiMode; run: RunInfo; criteria: { id: string; score: number; reason: string; fix: string }[] };
export type CopilotResult = { mode: AiMode; run: RunInfo; answer: string; agents: string[]; tools: string[]; sources: { label: string; quote: string; href: string }[]; confidence: number };
export type AiResult<T extends AiRequest["task"]> = T extends "classify" ? ClassifyResult : T extends "draft" | "rewrite" ? DraftResult : T extends "evaluate" ? EvaluateResult : CopilotResult;

/* POST /api/approve -> {ok:true, by, at} or 403 {error, reason} */
export const ApproveRequest = z.object({ kind: z.enum(["section", "signoff", "evidence"]), target_id: id, opportunity_id: z.string().max(80), author_id: z.string().max(80).nullable().default(null), note: z.string().max(500).default("") });
export type ApproveRequest = z.input<typeof ApproveRequest>;
export type ApproveResult = { ok: true; by: string; name: string; at: string };

/* POST /api/admin -> {ok:true, at} or 403. The route checks the role; the change itself lives in the visitor's sandbox. */
export const AdminRequest = z.object({ action: z.enum(["member.role", "agent.save", "agent.toggle", "provider.toggle", "automation.toggle", "flag.toggle", "request.update", "workspace.delete", "workspace.restore", "sandbox.reset"]), target: z.string().max(120), detail: z.string().max(500).default("") });
export type AdminRequest = z.input<typeof AdminRequest>;

/* /api/audit: GET -> {rows} (signed seed chain). POST -> {row}. /api/audit/verify: POST {rows} -> VerifyResult */
export const AuditAppend = z.object({ seq: z.number().int().min(1).max(100000), prev_hash: z.string().max(64), event: AuditEventSchema });
export const AuditVerify = z.object({ rows: z.array(AuditLogSchema).min(1).max(1500) });
export type VerifyResult = { ok: boolean; checked: number; first_bad: number | null; reason: string };

/* GET /api/self-audit */
export type RouteCheck = { route: string; status: number; ok: boolean; heading: boolean; ms: number };
export type SelfAudit = { origin: string; at: string; passed: number; total: number; checks: RouteCheck[] };
/* GET /api/health */
export type Health = { ok: boolean; mode: AiMode; providers: { groq: boolean; openrouter: boolean }; session_secret: "set" | "development fallback"; seed_checksum: string; time: string };
export type ApiError = { error: string; reason: string };

export const PUBLIC_ROUTES: { href: string; label: string; heading: string }[] = [
  { href: "/", label: "Home", heading: "No proof, no claim" },
  { href: "/app", label: "App", heading: "Pipeline" },
  { href: "/demo-user", label: "Demo user", heading: "Demo user" },
  { href: "/demo-admin", label: "Demo admin", heading: "Demo admin" },
  { href: "/admin", label: "Admin", heading: "Admin" },
  { href: "/self-audit", label: "Self-audit", heading: "Self-audit" },
  { href: "/data", label: "Data", heading: "Data" },
  { href: "/security", label: "Security", heading: "Security" },
  { href: "/architecture", label: "Architecture", heading: "Architecture" },
  { href: "/audit", label: "Audit", heading: "Audit" },
  { href: "/presentation", label: "Presentation", heading: "Presentation" },
  { href: "/pitchdeck", label: "Pitch deck", heading: "Pitch deck" },
  { href: "/docs", label: "Docs", heading: "Docs" },
  { href: "/prompt", label: "Prompt", heading: "Prompt" },
];
export const APP_ROUTES = ["/app", "/app/intake", "/app/matrix", "/app/decision", "/app/library", "/app/studio", "/app/review", "/app/plan", "/app/submit", "/app/copilot", "/app/memory"];
