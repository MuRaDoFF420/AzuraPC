import { expect, it, vi } from "vitest";
import {
  assessProposedQuoteRetention,
  proposedClosureCutoff,
} from "../src/features/workspace/quote-retention-assessment";

it("measures exactly 180 UTC days across a leap day and daylight saving changes", () => {
  expect(proposedClosureCutoff(new Date("2024-08-27T01:00:00.001+01:00"))).toBe("2024-02-29T00:00:00.001Z");
});

it("rejects an invalid clock without issuing a query", async () => {
  const query = vi.fn();
  await expect(assessProposedQuoteRetention({ query }, new Date(NaN))).rejects.toThrow(RangeError);
  expect(query).not.toHaveBeenCalled();
});

it("makes one parameterized aggregate read without taking over the caller's transaction", async () => {
  const counts = { other_notice: "2", open: "1", cancelled: "0", closed_within_window: "3", closed_at_or_past_window: "4" };
  const query = vi.fn().mockResolvedValue({ rows: [counts] });
  const evaluatedAt = new Date("2024-08-27T00:00:00Z");
  const result = await assessProposedQuoteRetention({ query }, evaluatedAt);
  expect(query).toHaveBeenCalledTimes(1);
  expect(query).toHaveBeenCalledWith(expect.any(String), ["azurapc-quote-v1", "2024-02-29T00:00:00.000Z"]);
  expect(result).toEqual({ mode: "proposal-only", evaluatedAt: evaluatedAt.toISOString(), cutoff: "2024-02-29T00:00:00.000Z", counts });
});
