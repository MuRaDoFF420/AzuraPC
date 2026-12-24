import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Pool } from "pg";
import { z } from "zod";
import { approvalAcknowledgment, rejectionAcknowledgment, decisionInput, ReviewReceipts } from "./review-protocol";
import { type Candidate, evidenceFor, prepareReview, snapshot } from "./review-evidence";

class ReviewError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function createReviewService(config: { databaseUrl: string; appOrigin: string; origin: string; ownerId: string }) {
  const pool = new Pool({ connectionString: config.databaseUrl, max: 3, statement_timeout: 10000 });
  const inspections = new ReviewReceipts<string>(15 * 60_000);
  const tickets = new ReviewReceipts<{ candidateId: string; decision: "verified" | "rejected"; review: ReturnType<typeof prepareReview> }>(60_000);
  // Cache only signed-cookie validation, never current permissions/session validity.
  // Every successful private read/write still passes a current DB session/role check.
  const proofs = new Map<string, { actor: string; session: string; createdAt: number; expires: number }>();
  let attempts = 0;
  let windowStart = Date.now();
  async function identity(req: IncomingMessage) {
    if (req.headers.origin !== config.origin || req.headers["sec-fetch-site"] === "cross-site") throw new Error("Denied");
    if (Date.now() - windowStart > 60000) { attempts = 0; windowStart = Date.now(); }
    if (++attempts > 60) throw new Error("Denied");
    const proofKey = createHash("sha256").update(req.headers.cookie ?? "").digest("hex");
    for (const [key, proof] of proofs) if (proof.expires <= Date.now()) proofs.delete(key);
    const cached = proofs.get(proofKey);
    if (cached) return { actor: cached.actor, session: cached.session, fresh: Date.now() - cached.createdAt < 15 * 60_000 };
    // Validate the signed cookie through Better Auth; no actor from a request body.
    const response = await fetch(`${config.appOrigin}/api/auth/get-session?disableCookieCache=true`, {
      headers: { cookie: req.headers.cookie ?? "" }, redirect: "error", signal: AbortSignal.timeout(5000), cache: "no-store",
    });
    if (!response.ok) throw new ReviewError(401, "Sessiyanı yoxlamaq mümkün olmadı. Əsas sayta yenidən daxil olun.");
    const raw = await response.json();
    if (!raw) throw new ReviewError(401, "Əsas sayta sahib hesabınızla daxil olun.");
    const value = z.object({ user: z.object({ id: z.string(), role: z.string() }), session: z.object({ id: z.string(), createdAt: z.string() }) }).parse(raw);
    if (value.user.id !== config.ownerId || value.user.role !== "admin") throw new ReviewError(403, "Sahib yoxlaması üçün səlahiyyətiniz yoxdur.");
    const createdAt = Date.parse(value.session.createdAt), age = Date.now() - createdAt;
    if (!Number.isFinite(age) || age < 0) throw new Error("Invalid session date");
    if (proofs.size >= 32) proofs.delete(proofs.keys().next().value!);
    proofs.set(proofKey, { actor: value.user.id, session: value.session.id, createdAt, expires: Date.now() + 30_000 });
    return { actor: value.user.id, session: value.session.id, fresh: age >= 0 && age < 15 * 60_000 };
  }
  async function read(who: { actor: string; session: string }, candidateId: string | null = null, offset = 0) {
    const result = await pool.query("SELECT catalog.owner_review_read_v2($1,$2,$3,$4) data", [who.actor, who.session, candidateId, offset]);
    return result.rows[0].data as { candidates: Candidate[]; total: number; counts: Record<string, number>; offset: number; pageSize: number; canDecide: boolean };
  }
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      if (req.headers.host !== new URL(config.origin).host) throw new Error("Denied");
      if (req.method === "GET" && ["/", "/review.js", "/review.css"].includes(req.url ?? "")) {
        const file = req.url === "/" ? "review.html" : req.url!.slice(1);
        res.setHeader("Content-Type", file.endsWith("html") ? "text/html; charset=utf-8" : file.endsWith("js") ? "text/javascript; charset=utf-8" : "text/css; charset=utf-8");
        res.end(await readFile(new URL(file, import.meta.url))); return;
      }
      if (req.method !== "POST" || req.headers["content-type"] !== "application/json") throw new Error("Denied");
      const who = await identity(req);
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) { body += chunk.toString(); if (Buffer.byteLength(body) > 12000) throw new Error("Too large"); }
      const raw = JSON.parse(body);
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/queue") {
        z.strictObject({}).parse(raw);
        const data = await read(who);
        res.end(JSON.stringify({ ...data, fresh: who.fresh, canDecide: data.canDecide })); return;
      }
      if (req.url === "/page") {
        const { offset } = z.strictObject({ offset: z.number().int().min(0).max(1000000) }).parse(raw);
        const data = await read(who, null, offset);
        res.end(JSON.stringify({ ...data, fresh: who.fresh, canDecide: data.canDecide })); return;
      }
      if (req.url === "/detail") {
        const { candidateId } = z.strictObject({ candidateId: z.uuid() }).parse(raw);
        const readData = await read(who, candidateId);
        const candidate = readData.candidates[0];
        if (!candidate) throw new ReviewError(404, "Namizəd tapılmadı.");
        const inspection = inspections.issue(who.actor, who.session, JSON.stringify(snapshot(candidate)));
        res.end(JSON.stringify({ candidate, evidence: evidenceFor(candidate), inspection, fresh: who.fresh, canDecide: readData.canDecide })); return;
      }
      if (!who.fresh) throw new ReviewError(428, "Qərar üçün son 15 dəqiqədə giriş tələb olunur. Əsas saytda yenidən daxil olub namizədi açın.");
      if (req.url === "/prepare") {
        const decision = decisionInput.parse(raw);
        const current = await read(who, decision.candidateId);
        if (!current.canDecide) throw new ReviewError(428, "Qərar üçün əsas saytda yenidən daxil olub namizədi açın.");
        const candidate = current.candidates[0];
        if (!candidate || inspections.get(decision.inspection, who.actor, who.session) !== JSON.stringify(snapshot(candidate)))
          throw new ReviewError(409, "Namizədin aktual sübutlarını yenidən açın.");
        let review;
        try { review = prepareReview(candidate, decision.decision, decision.note, decision.rightsResolution); }
        catch (error) { throw new ReviewError(422, (error as Error).message); }
        const ticket = tickets.issue(who.actor, who.session, { candidateId: candidate.id, decision: decision.decision, review });
        res.end(JSON.stringify({ ticket, identity: `${candidate.manufacturer} ${candidate.model}`, partNumber: candidate.part_number,
          decision: decision.decision, summary: review.summary, note: review.note,
          acknowledgment: decision.decision === "verified" ? approvalAcknowledgment : rejectionAcknowledgment })); return;
      }
      if (req.url === "/decide") {
        const envelope = z.strictObject({ ticket: z.string().length(64), acknowledged: z.literal(true) }).parse(raw);
        const d = tickets.get(envelope.ticket, who.actor, who.session, true);
        if (!d) throw new ReviewError(409, "Təsdiq vaxtı bitib və ya artıq istifadə edilib. Qərarı yenidən hazırlayın.");
        const review = { ...d.review, acknowledged: true, acknowledgmentVersion: d.decision === "verified" ? "approve-v2" : "reject-v2",
          acknowledgmentText: d.decision === "verified" ? approvalAcknowledgment : rejectionAcknowledgment };
        const result = await pool.query("SELECT catalog.owner_review_decide_v2($1,$2,$3,$4,$5::jsonb) id", [who.actor, who.session, d.candidateId, d.decision, JSON.stringify(review)]);
        res.end(JSON.stringify({ canonicalId: result.rows[0].id, decision: d.decision })); return;
      }
      throw new Error("Denied");
    } catch (error) {
      if (error && typeof error === "object" && "code" in error) console.error("Review database denial", String(error.code));
      res.setHeader("Content-Type", "application/json");
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      res.statusCode = error instanceof ReviewError ? error.status : code === "28000" ? 401 : code === "23514" || code === "23505" ? 409 : code === "42883" ? 503 : 403;
      res.end(JSON.stringify({ error: error instanceof ReviewError ? error.message :
        code === "42883" ? "Yoxlama yeniləməsi verilənlər bazasında hələ aktiv deyil. Operatorla əlaqə saxlayın." :
        res.statusCode === 409 ? "Namizəd dəyişib, artıq yoxlanıb və ya sübut tələbləri ödənmir. Növbəni yeniləyin." :
        "Əməliyyat rədd edildi. Giriş, səlahiyyət, təsdiq və xidmət bağlantısını yoxlayın." }));
    }
  });
  server.requestTimeout = 15000;
  return { server, close: () => pool.end() };
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("/review-service.ts")) {
  const config = z.object({ databaseUrl: z.string().url(), appOrigin: z.literal("http://127.0.0.1:3000"), origin: z.literal("http://127.0.0.1:3200"), ownerId: z.string().min(1) }).parse({
    databaseUrl: process.env.REVIEW_DATABASE_URL, appOrigin: process.env.REVIEW_APP_ORIGIN,
    origin: process.env.REVIEW_ORIGIN, ownerId: process.env.REVIEW_OWNER_ID,
  });
  const url = new URL(config.databaseUrl);
  if (url.hostname !== "127.0.0.1" || url.username !== "azurapc_review_login") throw new Error("Dedicated local service login required");
  createReviewService(config).server.listen(3200, "127.0.0.1", () => console.log("Owner Review: http://127.0.0.1:3200"));
}
