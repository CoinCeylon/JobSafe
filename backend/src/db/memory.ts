import { randomUUID } from "node:crypto";
import { KEYS, type Repo, type Tables } from "./types.js";

/** In-process store: for tests and for running the API with no Supabase (data lost on restart). */
export function memoryRepo(): Repo {
  const data: { [T in keyof Tables]: Map<string, Tables[T]> } = {
    agencies: new Map(),
    job_orders: new Map(),
    escrows: new Map(),
    complaints: new Map(),
    bot_checks: new Map(),
    activity: new Map(),
  };
  const clone = <V>(v: V): V => structuredClone(v);
  return {
    async get(table, key) {
      const v = data[table].get(key);
      return v ? clone(v) : null;
    },
    async list(table, where = {}) {
      return [...data[table].values()]
        .filter((r) => Object.entries(where).every(([k, v]) => (r as Record<string, unknown>)[k] === v))
        .map(clone);
    },
    async insert(table, row) {
      const k = KEYS[table];
      const r = { ...row } as Record<string, unknown>;
      if (r[k] === undefined) r[k] = randomUUID();
      if (table === "complaints" || table === "bot_checks") r.created_at ??= new Date().toISOString();
      const key = String(r[k]);
      if (data[table].has(key)) throw new Error(`${table} ${key} already exists`);
      (data[table] as Map<string, unknown>).set(key, r);
      return clone(r) as never;
    },
    async update(table, key, patch) {
      const cur = data[table].get(key);
      if (!cur) throw new Error(`${table} ${key} not found`);
      const next = { ...cur, ...patch };
      (data[table] as Map<string, unknown>).set(key, next);
      return clone(next) as never;
    },
  };
}
