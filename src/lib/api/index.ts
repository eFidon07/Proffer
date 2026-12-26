import { httpApi } from "./http";
import type { Api } from "./types";

export const isDemo = !process.env.NEXT_PUBLIC_API_URL;

/** Loaded only when needed, so visitors to the live site never download the demo data. */
const demo = () => import("./mock").then((m) => m.mockApi);

const demoApi: Api = {
  load: async (scope) => (await demo()).load(scope),
  olderQuotes: async (after) => (await demo()).olderQuotes(after),
  save: async (collection, item) => (await demo()).save(collection, item),
  remove: async (collection, id) => (await demo()).remove(collection, id),
  saveRecord: async (name, value) => (await demo()).saveRecord(name, value),
  emailQuote: async (id, input) => (await demo()).emailQuote(id, input),
  startCheckout: async (plan) => (await demo()).startCheckout(plan),
  changePlan: async (plan) => (await demo()).changePlan(plan),
  confirmPayment: async (reference) => (await demo()).confirmPayment(reference),
  exportData: async (userId) => (await demo()).exportData(userId),
  publicQuote: async (id) => (await demo()).publicQuote(id),
  respond: async (id, response) => (await demo()).respond(id, response),
};

export const api: Api = process.env.NEXT_PUBLIC_API_URL ? httpApi : demoApi;
export * from "./types";
