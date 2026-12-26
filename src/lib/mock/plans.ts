import type { Plan } from "../types";

export const plans: Plan[] = [
  { id: "free", name: "Free", price: 0, blurb: "For trying it on a real client", quotesPerMonth: 5, seats: 1, features: ["All free templates", "Share by link or WhatsApp", "Typed signatures"] },
  { id: "pro", name: "Pro", price: 9500, blurb: "For people who quote every week", quotesPerMonth: null, seats: 3, features: ["Every template", "Follow-up reminders", "Drawn signatures", "Save your own templates"] },
  { id: "business", name: "Business", price: 24000, blurb: "For teams with a sales process", quotesPerMonth: null, seats: 15, features: ["Everything in Pro", "Team roles", "Priority support", "Export all data"] },
];
