"use client";

import { create } from "zustand";
import { toast } from "sonner";
import { api, type Loaded, type Scope } from "@/lib/api";
import { isLeaving } from "@/lib/leaving";
import type { CollectionName, Collections, Database, Quote, RecordName, Records } from "@/lib/types";

type Data = Database;
type Item = { id: string };

interface AppState {
  data: Data;
  status: Record<Scope, "idle" | "loading" | "ready" | "error">;
  error: string;
  /** Whether quotations are still arriving after the first part. */
  older: "done" | "loading" | "failed";
  loadOlder: () => Promise<void>;
  load: (scope: Scope, opts?: { silent?: boolean }) => Promise<void>;
  /** Creates or replaces an item. The screen updates at once and rolls back if saving fails. */
  put: <K extends CollectionName>(collection: K, item: Collections[K]) => Promise<boolean>;
  remove: (collection: CollectionName, id: string) => Promise<boolean>;
  /** Shows a version that the server has already stored. */
  receive: <K extends CollectionName>(collection: K, item: Collections[K]) => void;
  setRecord: <K extends RecordName>(name: K, value: Records[K]) => Promise<boolean>;
}

/** Changes to one item or record that are still being saved. */
interface Queue {
  /** What the server is known to hold. Failed changes go back to this. */
  saved: unknown;
  last: Promise<unknown>;
  waiting: number;
}
const queues = new Map<string, Queue>();
let writes = 0;
let refreshedAt = 0;
/** Where the next part of older quotations starts. */
let next: string | null = null;
let run = 0;

/** A refresh brings only the newest part. Older ones already on screen stay. Newer ones that are missing were deleted. */
function withOlder(loaded: Loaded, shown: Quote[] = []) {
  const { older, quotes } = loaded;
  if (!older || !quotes) return quotes;
  const have = new Set(quotes.map((q) => q.id));
  return [...quotes, ...shown.filter((q) => !have.has(q.id) && `${q.updatedAt}~${q.id}` < older)];
}

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export const useApp = create<AppState>()((set, get) => {
  /**
   * Shows a change at once, then saves it. Changes to the same item are sent one after another, so a
   * slow save can never overwrite a newer one. A failure undoes that item only.
   */
  async function commit<V>(key: string, value: V, read: () => V, show: (v: V) => void, send: () => Promise<V | void>) {
    const queue: Queue = queues.get(key) ?? { saved: read(), last: Promise.resolve(), waiting: 0 };
    queues.set(key, queue);
    queue.waiting++;
    writes++;
    show(value);
    // A closing page has no time to wait for its turn.
    const job = isLeaving() || queue.waiting === 1 ? send() : queue.last.then(send);
    queue.last = job.catch(() => undefined);
    try {
      const stored = (await job) as V | undefined;
      queue.saved = stored ?? value;
      // The server may have changed something, such as the number. A newer change on screen comes first.
      if (stored && read() === value) show(stored);
      return true;
    } catch (e) {
      // If a newer change is already on screen, leave it: it has its own save.
      if (read() === value) show(queue.saved as V);
      toast.error("Your change was not saved", { description: message(e) });
      return false;
    } finally {
      if (--queue.waiting === 0) queues.delete(key);
    }
  }

  function commitItem(collection: CollectionName, id: string, value: Item | undefined, send: () => Promise<Item | void>) {
    const list = () => get().data[collection] as Item[];
    const place = Math.max(0, list().findIndex((x) => x.id === id));
    return commit<Item | undefined>(
      `${collection}/${id}`,
      value,
      () => list().find((x) => x.id === id),
      (v) => {
        const now = list();
        const exists = now.some((x) => x.id === id);
        const next = !v ? now.filter((x) => x.id !== id) : exists ? now.map((x) => (x.id === id ? v : x)) : now.toSpliced(place, 0, v);
        set((s) => ({ data: { ...s.data, [collection]: next } }));
      },
      send,
    );
  }

  return {
    // Filled by load(). Screens render only after their scope is ready.
    data: {} as Data,
    status: { app: "idle", admin: "idle" },
    error: "",
    older: "done",

    async loadOlder() {
      const mine = ++run;
      set({ older: "loading" });
      try {
        while (next) {
          const part = await api.olderQuotes(next);
          if (mine !== run) return;
          next = part.older;
          set((s) => {
            const have = new Set(s.data.quotes.map((q) => q.id));
            return { data: { ...s.data, quotes: [...s.data.quotes, ...part.quotes.filter((q) => !have.has(q.id))] } };
          });
        }
        set({ older: "done" });
      } catch {
        if (mine === run) set({ older: "failed" });
      }
    },

    async load(scope, { silent = false } = {}) {
      if (silent) {
        // Returning to a tab fires two browser events. One refresh is enough.
        if (queues.size > 0 || get().status[scope] !== "ready" || Date.now() - refreshedAt < 2000) return;
        refreshedAt = Date.now();
      } else set((s) => ({ status: { ...s.status, [scope]: "loading" }, error: "" }));
      const before = writes;
      try {
        const loaded = await api.load(scope);
        // Something was saved in the meantime, so this answer may already be out of date.
        if (silent && writes !== before) return;
        const { older, ...data } = loaded;
        const start = !silent && scope === "app";
        if (data.quotes) data.quotes = withOlder(loaded, silent ? get().data.quotes : []);
        set((s) => ({ data: { ...s.data, ...data }, status: { ...s.status, [scope]: "ready" }, ...(start && { older: older ? "loading" : "done" }) }));
        if (start) {
          next = older ?? null;
          if (next) void get().loadOlder();
          else run++;
        }
      } catch (e) {
        if (!silent) set((s) => ({ status: { ...s.status, [scope]: "error" }, error: message(e) }));
      }
    },

    put: (collection, item) => commitItem(collection, item.id, item, () => api.save(collection, item)),

    receive: (collection, item) => {
      writes++;
      set((s) => ({ data: { ...s.data, [collection]: (s.data[collection] as Item[]).map((x) => (x.id === item.id ? item : x)) } }));
    },

    remove: (collection, id) => commitItem(collection, id, undefined, () => api.remove(collection, id)),

    setRecord: (name, value) =>
      commit(
        name,
        value,
        () => get().data[name] as typeof value,
        (v) => set((s) => ({ data: { ...s.data, [name]: v } })),
        () => api.saveRecord(name, value),
      ),
  };
});

/** Reads one slice of loaded data. */
export const useData = <K extends keyof Data>(key: K): Data[K] => useApp((s) => s.data[key]);

/**
 * What this person may change. The server decides for real. This only keeps buttons that it would refuse
 * off the screen. Owners may do everything, Editors all daily work, and Viewers only read.
 */
export const useCan = () => {
  const access = useApp((s) => s.data.me?.access);
  return { edit: access === "Owner" || access === "Editor", manage: access === "Owner" };
};
