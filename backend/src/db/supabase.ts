import { createClient } from "@supabase/supabase-js";
import { KEYS, type Repo } from "./types.js";

/** Supabase-backed store. Uses the service_role key: server side only, never in the browser. */
export function supabaseRepo(url: string, serviceRoleKey: string): Repo {
  const db = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  const fail = (op: string, e: { message: string }) => {
    throw new Error(`Supabase ${op}: ${e.message}`);
  };
  return {
    async get(table, key) {
      const { data, error } = await db.from(table).select("*").eq(KEYS[table] as never, key).maybeSingle();
      if (error) fail("get", error);
      return data as never;
    },
    async list(table, where = {}) {
      // Supabase answers with at most 1000 rows at a time.
      const PAGE = 1000;
      const rows: unknown[] = [];
      for (let from = 0; ; from += PAGE) {
        let q = db.from(table).select("*");
        for (const [k, v] of Object.entries(where)) q = q.eq(k, v as string);
        const { data, error } = await q.order(KEYS[table] as string).range(from, from + PAGE - 1);
        if (error) fail("list", error);
        rows.push(...(data ?? []));
        if ((data?.length ?? 0) < PAGE) return rows as never;
      }
    },
    async insert(table, row) {
      const { data, error } = await db.from(table).insert(row as never).select().single();
      if (error) fail("insert", error);
      return data as never;
    },
    async update(table, key, patch) {
      const { data, error } = await db.from(table).update(patch as never).eq(KEYS[table] as never, key).select().single();
      if (error) fail("update", error);
      return data as never;
    },
  };
}
