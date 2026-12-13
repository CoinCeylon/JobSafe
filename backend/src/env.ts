import { z } from "zod";

const hex56 = z.string().regex(/^[0-9a-f]{56}$/i, "must be a 56-char hex key hash");
const optional = <T extends z.ZodType>(s: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), s.optional());

const schema = z.object({
  NETWORK: z.literal("preprod").default("preprod"),
  PORT: z.coerce.number().default(4000),
  CHAIN_PROVIDER: optional(z.enum(["koios", "blockfrost"])),
  KOIOS_API_TOKEN: optional(z.string()),
  BLOCKFROST_PROJECT_ID: optional(z.string().startsWith("preprod")),
  SLBFE_PKH: optional(hex56),
  SUPABASE_URL: optional(z.url()),
  SUPABASE_SERVICE_ROLE_KEY: optional(z.string()),
  DB_PROVIDER: optional(z.enum(["memory", "supabase"])),
  MIDNIGHT_CONTRACT_ADDRESS: optional(z.string()),
  TELEGRAM_BOT_USERNAME: optional(z.string()),
  SESSION_SECRET: optional(z.string().min(32, "must have at least 32 characters")),
  VITE_FRONTEND_URL: z.string().default("http://localhost:5173"),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${msg}`);
  }
  return parsed.data;
}

export const env = loadEnv();

export function requireEnv<K extends keyof Env>(key: K): NonNullable<Env[K]> {
  const v = env[key];
  if (v === undefined || v === null || v === "") {
    throw new Error(`${String(key)} is not set. Add it to .env (see docs/phase0-setup-guide.md).`);
  }
  return v as NonNullable<Env[K]>;
}
