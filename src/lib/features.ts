/**
 * Parts of the UI whose server side does not exist yet. They stay hidden so that no button claims
 * to do something it cannot. Turn one on when its server code works.
 */
export const features: Record<"reminders" | "paidPlans" | "refunds", boolean> = {
  /** "Send reminder", the automatic reminders in Settings, and emails about quotations that are about to expire. */
  reminders: false,
  /** Paid plans on the landing page, choosing a plan, trial length, and Pro templates for people on Free. */
  paidPlans: false,
  /** Refund and Retry in the admin payments list. */
  refunds: false,
};
