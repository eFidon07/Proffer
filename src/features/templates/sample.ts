import type { DocumentMeta } from "@/components/quote/document";
import type { Template } from "@/lib/types";

/** Fixed details used wherever a template is previewed. */
export const sampleMeta = (t: Template): DocumentMeta => ({
  number: "Q-1024",
  issueDate: "2026-06-01",
  validUntil: "2026-06-22",
  client: t.sampleClient,
});
