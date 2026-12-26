import { route } from "@/server/http";
import { exportOwn } from "@/server/privacy";

export const GET = route(exportOwn);
