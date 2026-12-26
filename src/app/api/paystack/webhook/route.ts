import { handleWebhook } from "@/server/billing";
import { route } from "@/server/http";

/** Paystack calls this. The signature takes the place of the origin check. */
export const POST = route(handleWebhook, { anyOrigin: true });
