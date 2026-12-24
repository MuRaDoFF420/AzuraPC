import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

export const rightsResolution = z.strictObject({
  basis: z.string().trim().min(20).max(1000),
  evidenceUrl: z.url().max(2000).refine(value => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  }),
  attribution: z.string().trim().min(3).max(1000),
});
export const decisionInput = z.strictObject({
  candidateId: z.uuid(), decision: z.enum(["verified", "rejected"]),
  inspection: z.string().length(64),
  note: z.string().trim().max(1000),
  rightsResolution: rightsResolution.optional(),
}).superRefine((value, ctx) => {
  if (value.decision === "rejected" && value.note.length < 20)
    ctx.addIssue({ code: "custom", message: "Rədd səbəbini ən azı 20 simvolla izah edin." });
});
export const approvalAcknowledgment = "Mənbələri, istifadə hüququnu və aidetmə şərtlərini, orijinal müşahidə tarixini, dəqiq model kimliyini və göstərilən məlum texniki faktların sübutlarını şəxsən yoxladım. Bu modeli təsdiqləyirəm; naməlum dəyərlər naməlum qalır.";
export const rejectionAcknowledgment = "Göstərilən namizədin rədd edilməsini və yazdığım səbəbin adımla dəyişməz qərar tarixçəsinə əlavə olunmasını təsdiqləyirəm.";

// Also used for detail receipts. A receipt proves delivery, never human inspection.
export class DecisionTickets {
  private tickets = new Map<string, { actor: string; session: string; digest: string; expires: number }>();
  issue(actor: string, session: string, decision: unknown, now = Date.now()) {
    for (const [key, value] of this.tickets) if (value.expires <= now) this.tickets.delete(key);
    if (this.tickets.size >= 100) throw new Error("Too many outstanding decisions");
    const token = randomBytes(32).toString("hex");
    this.tickets.set(token, { actor, session, digest: this.digest(decision), expires: now + 60_000 });
    return token;
  }
  consume(token: string, actor: string, session: string, decision: unknown, now = Date.now()) {
    const ticket = this.tickets.get(token);
    this.tickets.delete(token); // Every attempt consumes the capability, including mismatches.
    return !!ticket && ticket.actor === actor && ticket.session === session && ticket.expires > now && ticket.digest === this.digest(decision);
  }
  private digest(value: unknown) { return createHash("sha256").update(JSON.stringify(value)).digest("hex"); }
}

export class ReviewReceipts<T> {
  private values = new Map<string, { actor: string; session: string; value: T; expires: number }>();
  constructor(private lifetime: number) {}
  issue(actor: string, session: string, value: T, now = Date.now()) {
    for (const [key, receipt] of this.values) if (receipt.expires <= now) this.values.delete(key);
    if (this.values.size >= 100) throw new Error("Too many review receipts");
    const token = randomBytes(32).toString("hex");
    this.values.set(token, { actor, session, value, expires: now + this.lifetime });
    return token;
  }
  get(token: string, actor: string, session: string, consume = false, now = Date.now()) {
    const receipt = this.values.get(token);
    if (consume) this.values.delete(token);
    return receipt && receipt.actor === actor && receipt.session === session && receipt.expires > now ? receipt.value : undefined;
  }
}
