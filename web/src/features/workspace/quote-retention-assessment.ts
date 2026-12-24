import type { Client } from "pg";

// Review artifact only. Not registered with intake, a migration, or a scheduled job.
// The recorded consent version is available, but the process ID and legal holds
// are not recorded per request. Even a matching, old closure is NOT purge authority.
export const proposedNoticeVersion = "azurapc-quote-v1";
export const proposedWindowMs = 180 * 24 * 60 * 60 * 1000;

export function proposedClosureCutoff(evaluatedAt: Date): string {
  if (Number.isNaN(evaluatedAt.getTime())) {
    throw new RangeError("Invalid evaluation date");
  }
  return new Date(evaluatedAt.getTime() - proposedWindowMs).toISOString();
}

type Counts = {
  other_notice: string;
  open: string;
  cancelled: string;
  closed_within_window: string;
  closed_at_or_past_window: string;
};

// Single snapshot of the caller's currently visible requests, not a historical
// reconstruction. evaluateAt controls only the elapsed-time comparison. No IDs,
// notes, contacts, replies, or request snapshots leave the database.
export async function assessProposedQuoteRetention(client: Pick<Client, "query">, evaluatedAt: Date) {
  const cutoff = proposedClosureCutoff(evaluatedAt);
  const { rows } = await client.query<Counts>(`
    WITH classified AS (
      SELECT CASE
        WHEN q.consent_version <> $1 THEN 'other_notice'
        WHEN e.status = 'cancelled' THEN 'cancelled'
        WHEN e.status = 'closed' AND e.created_at <= $2::timestamptz THEN 'past_window'
        WHEN e.status = 'closed' THEN 'within_window'
        ELSE 'open' END AS bucket
      FROM workspace.quote_request AS q
      LEFT JOIN LATERAL (
        SELECT status, created_at FROM workspace.quote_event
        WHERE quote_id = q.id ORDER BY seq DESC LIMIT 1
      ) AS e ON true
    )
    SELECT count(*) FILTER (WHERE bucket = 'other_notice')::text AS other_notice,
           count(*) FILTER (WHERE bucket = 'open')::text AS open,
           count(*) FILTER (WHERE bucket = 'cancelled')::text AS cancelled,
           count(*) FILTER (WHERE bucket = 'within_window')::text AS closed_within_window,
           count(*) FILTER (WHERE bucket = 'past_window')::text AS closed_at_or_past_window
    FROM classified`, [proposedNoticeVersion, cutoff]);
  return { mode: "proposal-only" as const, evaluatedAt: evaluatedAt.toISOString(), cutoff, counts: rows[0] };
}
