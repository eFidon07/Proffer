"use client";

import { now } from "@/lib/dates";
import type { AuditEntry } from "@/lib/types";
import { uid } from "@/lib/utils";
import { useApp } from "@/stores/app-store";

export const ADMIN_NAME = "Admin User"; // INTEGRATION: read from the admin session.

/** Records an admin action. A real backend should write this itself and make this call unnecessary. */
export function audit(area: AuditEntry["area"], action: string, target: string) {
  void useApp.getState().put("audit", { id: uid("au"), actor: ADMIN_NAME, action, target, area, at: now() });
}
