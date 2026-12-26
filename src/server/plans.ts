import "server-only";
import { plans as starting } from "@/lib/content/plans";
import type { Plan } from "@/lib/types";
import { getDb, withId, type Db } from "./db";

const order = { free: 0, pro: 1, business: 2 };

export const plansOf = async (d: Db): Promise<Plan[]> =>
  (await d.plans.find().toArray()).map((p) => withId(p)).sort((a, b) => order[a.id] - order[b.id]);

/** For the landing page, which must open even when the database does not answer. */
export async function publicPlans() {
  try {
    return await plansOf(await getDb());
  } catch (e) {
    console.error("The landing page could not read the plans.", e);
    return starting;
  }
}
