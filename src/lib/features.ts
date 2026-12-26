import type { PlanId } from "./types";

/**
 * Parts of the UI that depend on something outside this project. They stay hidden until it is ready, so
 * that no button claims to do something it cannot.
 */
export const features = {
  /** Selling plans: prices, checkout, trials, and what only paid plans include. Needs the Paystack keys. The demo always shows it. */
  paidPlans: !process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_PAID_PLANS === "1",
};

/** True for people who would have to pay for the extras. While nothing is for sale, everyone has them. */
export const isBasic = (plan: PlanId) => features.paidPlans && plan === "free";
