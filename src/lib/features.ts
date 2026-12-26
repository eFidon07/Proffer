/**
 * Parts of the UI whose server side does not exist yet. They stay hidden so that no button claims
 * to do something it cannot. Turn one on when its server code works.
 */
export const features: Record<"reminders" | "paidPlans" | "refunds" | "accountRules", boolean> = {
  /** "Send reminder" and the automatic reminders in Settings. */
  reminders: false,
  /** Paid plans on the landing page, choosing a plan, and Pro templates for people on Free. */
  paidPlans: false,
  /** Refund and Retry in the admin payments list. */
  refunds: false,
  /** Platform settings: closed sign-ups, email confirmation, maintenance mode, trial length, support email. */
  accountRules: false,
};
