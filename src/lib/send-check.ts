import type { Quote } from "./types";

/**
 * What is still missing before a client should see a quotation. The send window lists these, and the
 * server refuses to send while there are any.
 */
export function sendProblems(q: Pick<Quote, "client" | "items" | "blocks">): string[] {
  const problems: string[] = [];
  const shown = q.blocks.filter((b) => !b.hidden);
  if (!q.client.name.trim() && !q.client.company.trim()) problems.push("Say who it is for. Add a client under Details.");
  if (!q.items.some((i) => i.name.trim())) problems.push("Add at least one item with a name.");
  else if (!shown.some((b) => b.type === "items")) problems.push("Show the Items section. Your client cannot see what they are paying for without it.");
  for (const b of shown.filter((x) => x.type === "payment")) {
    // Rounded, because 33.3 + 33.3 + 33.4 is not exactly 100 to a computer.
    const sum = Math.round((b.milestones ?? []).reduce((s, m) => s + m.percent, 0) * 100) / 100;
    if (sum !== 100) problems.push(`Make the payments in “${b.title || "Payment schedule"}” add up to 100%. They add up to ${sum}% now.`);
  }
  return problems;
}
