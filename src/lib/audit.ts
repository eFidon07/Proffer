import type { AdminUser, Announcement, AuditEntry, CollectionName, Payment, Plan, RecordName, Report, Template, Ticket } from "./types";

type Entry = Pick<AuditEntry, "area" | "action" | "target">;

/** Describes an admin's change for the audit log, or returns null if it is not worth an entry. */
export function describeChange(name: CollectionName | RecordName, before: unknown, after: unknown): Entry | null {
  switch (name) {
    case "users": {
      if (!after) return { area: "Users", action: "Deleted account", target: (before as AdminUser).id };
      const [a, b] = [before as AdminUser | undefined, after as AdminUser];
      const entry = (action: string): Entry => ({ area: "Users", action, target: b.business || b.email });
      if (!a) return entry("Invited user");
      if (a.status !== b.status) return entry(b.status === "suspended" ? "Suspended account" : "Restored account");
      if (a.plan !== b.plan) return entry(`Changed plan to ${b.plan[0].toUpperCase()}${b.plan.slice(1)}`);
      return a.note !== b.note ? entry("Updated note") : null;
    }
    case "templates": {
      const [a, b] = [before as Template | undefined, after as Template | undefined];
      const entry = (action: string): Entry => ({ area: "Templates", action, target: (b ?? a)!.name });
      if (!a) return entry("Created template");
      if (!b) return entry("Deleted template");
      if (a.published !== b.published) return entry(b.published ? "Published template" : "Hid template");
      if (a.featured !== b.featured) return entry(b.featured ? "Featured template" : "Stopped featuring template");
      return null; // The editor saves every few keystrokes, so ordinary edits are not logged.
    }
    case "reports": {
      const [a, b] = [before as Report, after as Report];
      if (a.status === b.status) return null;
      return { area: "Moderation", action: b.status === "removed" ? "Removed quotation" : "Cleared report", target: b.quoteNumber };
    }
    case "tickets": {
      const [a, b] = [before as Ticket | undefined, after as Ticket];
      return a && a.status !== b.status && b.status === "resolved" ? { area: "Support", action: "Resolved request", target: b.id } : null;
    }
    case "announcements": {
      const [a, b] = [before as Announcement | undefined, after as Announcement | undefined];
      const action = !b ? "Deleted announcement" : b.live ? "Published announcement" : "Stopped announcement";
      return { area: "Settings", action, target: (b ?? a)!.title };
    }
    case "payments": {
      const [a, b] = [before as Payment, after as Payment];
      return a.status !== b.status ? { area: "Billing", action: "Refunded payment", target: `${b.userName}, ${b.id}` } : null;
    }
    case "plans":
      return { area: "Billing", action: "Edited plan", target: (after as Plan).name };
    case "platform":
      return { area: "Settings", action: "Changed platform settings", target: "Platform" };
    default:
      return null;
  }
}
