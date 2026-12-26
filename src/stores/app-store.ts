"use client";

import { create } from "zustand";
import { toast } from "sonner";
import { api, type Scope } from "@/lib/api";
import type { CollectionName, Collections, Database, RecordName, Records } from "@/lib/types";

type Data = Database;

interface AppState {
  data: Data;
  status: Record<Scope, "idle" | "loading" | "ready" | "error">;
  error: string;
  load: (scope: Scope, opts?: { silent?: boolean }) => Promise<void>;
  /** Creates or replaces an item. The screen updates at once and rolls back if saving fails. */
  put: <K extends CollectionName>(collection: K, item: Collections[K]) => Promise<boolean>;
  remove: (collection: CollectionName, id: string) => Promise<boolean>;
  setRecord: <K extends RecordName>(name: K, value: Records[K]) => Promise<boolean>;
}

let pending = 0;
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export const useApp = create<AppState>()((set, get) => {
  async function commit(name: keyof Data, next: unknown, send: () => Promise<void>) {
    const before = get().data[name];
    set((s) => ({ data: { ...s.data, [name]: next } }));
    pending++;
    try {
      await send();
      return true;
    } catch (e) {
      set((s) => ({ data: { ...s.data, [name]: before } }));
      toast.error("Your change was not saved", { description: message(e) });
      return false;
    } finally {
      pending--;
    }
  }

  return {
    // Filled by load(). Screens render only after their scope is ready.
    data: {} as Data,
    status: { app: "idle", admin: "idle" },
    error: "",

    async load(scope, { silent = false } = {}) {
      if (silent && (pending > 0 || get().status[scope] !== "ready")) return;
      if (!silent) set((s) => ({ status: { ...s.status, [scope]: "loading" }, error: "" }));
      try {
        const loaded = await api.load(scope);
        if (silent && pending > 0) return;
        set((s) => ({ data: { ...s.data, ...loaded }, status: { ...s.status, [scope]: "ready" } }));
      } catch (e) {
        if (!silent) set((s) => ({ status: { ...s.status, [scope]: "error" }, error: message(e) }));
      }
    },

    put(collection, item) {
      const list = get().data[collection] as { id: string }[];
      const exists = list.some((x) => x.id === item.id);
      const next = exists ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];
      return commit(collection, next, () => api.save(collection, item));
    },

    remove(collection, id) {
      const list = get().data[collection] as { id: string }[];
      return commit(collection, list.filter((x) => x.id !== id), () => api.remove(collection, id));
    },

    setRecord(name, value) {
      return commit(name, value, () => api.saveRecord(name, value));
    },
  };
});

/** Reads one slice of loaded data. */
export const useData = <K extends keyof Data>(key: K): Data[K] => useApp((s) => s.data[key]);
