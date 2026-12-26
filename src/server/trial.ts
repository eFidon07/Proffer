import "server-only";
import type { StoredBilling } from "./db";

/** Time on a paid plan with no card and nothing to pay. */
export const newTrial = (days: number): StoredBilling => ({
  trial: true, price: 0, value: 0, reference: "", periodStart: new Date().toISOString(), paidUntil: new Date(Date.now() + days * 86_400_000).toISOString(), nextPlan: "free", card: null, method: "", attempts: 0, tryAt: "",
});
