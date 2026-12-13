// Sign-in with a wallet, no passwords. The person signs a one-time message (free, nothing goes on-chain);
// the server checks the signature and gives a session cookie with one role.
// The role only opens the desk and the API. Money and approvals still need the same wallet's signature on-chain.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { addressToBech32, checkSignature, deserializeAddress, getPublicKeyFromCoseKey } from "@meshsdk/core-cst";
import { blake2b } from "@noble/hashes/blake2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { Router, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { recordActivity } from "./activity.js";
import { pkhOf } from "./chain/builders.js";
import type { Deps } from "./deps.js";
import { HttpError } from "./http.js";

export type Role = "slbfe" | "agency";
export type Session = { role: Role; pkh: string; licence_no: string | null; name: string; exp: number; demo?: true };

const COOKIE = "jobsafe_session";
const SESSION_MS = 8 * 3_600_000; // one working day
const CHALLENGE_MS = 5 * 60_000;

export function sessions(secret = randomBytes(32).toString("hex")) {
  const mac = (body: string) => createHmac("sha256", secret).update(body).digest();
  return {
    seal(s: Session) {
      const body = Buffer.from(JSON.stringify(s), "utf8").toString("base64url");
      return `${body}.${mac(body).toString("base64url")}`;
    },
    open(token: string | undefined, now: number): Session | null {
      const [body, sig] = (token ?? "").split(".");
      if (!body || !sig) return null;
      const given = Buffer.from(sig, "base64url");
      const right = mac(body);
      if (given.length !== right.length || !timingSafeEqual(given, right)) return null;
      const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Session;
      return s.exp > now ? s : null;
    },
  };
}

const cookieOf = (req: Request) =>
  (req.headers.cookie ?? "")
    .split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);

export const sessionOf = (res: Response) => (res.locals.session ?? null) as Session | null;

/** 401 = sign in first, 403 = signed in, but as somebody else. */
export function need(res: Response, role: Role): Session {
  const s = sessionOf(res);
  if (!s) throw new HttpError(401, "Please sign in with your wallet first");
  if (s.role !== role) throw new HttpError(403, role === "slbfe" ? "Only an SLBFE officer can do this" : "Only a registered agency can do this");
  return s;
}

/**
 * Was this message signed by the key that owns the address? The key hash is compared here too:
 * the library also accepts the address's stake key, and anyone can join their own stake key to
 * somebody else's payment key.
 */
export async function signedBy(message: string, address: string, signed: { signature: string; key: string }) {
  try {
    const keyHash = bytesToHex(blake2b(getPublicKeyFromCoseKey(signed.key), { dkLen: 28 }));
    return keyHash === pkhOf(address) && (await checkSignature(message, signed, address));
  } catch {
    return false;
  }
}

export function auth(deps: Deps): { withSession: RequestHandler; routes: Router } {
  const box = sessions(deps.sessionSecret);
  const open = new Map<string, { address: string; message: string; until: number }>();
  const secure = deps.frontendUrl.startsWith("https://") ? "; Secure" : "";
  const cookie = (value: string, seconds: number) => `${COOKIE}=${value}; Path=/api; Max-Age=${seconds}; HttpOnly; SameSite=Strict${secure}`;
  const isDemo = () => !deps.publicConfig?.slbfe_pkh && !!deps.demoAccess;

  const start = async (res: Response, who: Omit<Session, "exp">) => {
    const session: Session = { ...who, exp: deps.now() + SESSION_MS };
    await recordActivity(deps, session, { action: "signed_in", subject: who.licence_no ?? "SLBFE", licence_no: who.licence_no });
    res.setHeader("Set-Cookie", cookie(box.seal(session), SESSION_MS / 1000));
    res.json(session);
  };

  const routes = Router();

  routes.get("/auth/me", (_req, res) => {
    res.json({ session: sessionOf(res), demo: isDemo() });
  });

  routes.post("/auth/challenge", (req, res) => {
    const { address: given } = z.object({ address: z.string().max(200) }).parse(req.body);
    let address: string;
    try {
      address = given.startsWith("addr") ? given : String(addressToBech32(deserializeAddress(given)));
      pkhOf(address);
    } catch {
      throw new HttpError(400, "That is not a wallet address");
    }
    if (!address.startsWith("addr_test1")) throw new HttpError(400, "Switch the wallet to Preprod");
    for (const [k, c] of open) if (c.until < deps.now() || open.size > 5000) open.delete(k);
    const nonce = randomBytes(16).toString("hex");
    const message = [
      "JobSafe sign-in",
      "",
      "Signing this proves who you are. It is free and moves no money.",
      "",
      `Site: ${deps.frontendUrl}`,
      `Time: ${new Date(deps.now()).toISOString()}`,
      `Code: ${nonce}`,
    ].join("\n");
    open.set(nonce, { address, message, until: deps.now() + CHALLENGE_MS });
    res.json({ nonce, message });
  });

  routes.post("/auth/sign-in", async (req, res) => {
    const hex = z.string().regex(/^([0-9a-f]{2})+$/i).max(4000);
    const b = z.object({ nonce: z.string().max(64), signature: hex, key: hex }).parse(req.body);
    const c = open.get(b.nonce);
    open.delete(b.nonce); // one try for each code
    if (!c || c.until < deps.now()) throw new HttpError(401, "This sign-in took too long. Please try again.");
    if (!(await signedBy(c.message, c.address, b))) throw new HttpError(401, "The wallet signature is not right");
    const pkh = pkhOf(c.address);
    if (pkh === deps.publicConfig?.slbfe_pkh) return start(res, { role: "slbfe", pkh, licence_no: null, name: "SLBFE officer" });
    const agency = (await deps.repo.list("agencies", { pkh })).find((a) => a.status !== "Pending");
    if (!agency) throw new HttpError(403, "This wallet belongs to no SLBFE officer and no licensed agency");
    return start(res, { role: "agency", pkh, licence_no: agency.licence_no, name: agency.name });
  });

  // Fresh clone without keys: sample data, nothing on-chain. Lets people look at the desks without a wallet.
  routes.post("/auth/demo", async (req, res) => {
    if (!isDemo()) throw new HttpError(404, "No such endpoint");
    const { role } = z.object({ role: z.enum(["slbfe", "agency"]) }).parse(req.body);
    if (role === "slbfe") return start(res, { role, pkh: "", licence_no: null, name: "Sample SLBFE officer", demo: true });
    const agency = (await deps.repo.list("agencies", { status: "Active" }))[0];
    if (!agency) throw new HttpError(409, "There is no sample agency");
    return start(res, { role, pkh: "", licence_no: agency.licence_no, name: agency.name, demo: true });
  });

  routes.post("/auth/sign-out", (_req, res) => {
    res.setHeader("Set-Cookie", cookie("", 0));
    res.json({ ok: true });
  });

  return {
    routes,
    withSession: (req, res, next) => {
      res.locals.session = box.open(cookieOf(req), deps.now());
      next();
    },
  };
}
