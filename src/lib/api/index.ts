import { httpApi } from "./http";
import { mockApi } from "./mock";

export const isDemo = !process.env.NEXT_PUBLIC_API_URL;
export const api = isDemo ? mockApi : httpApi;
export * from "./types";
