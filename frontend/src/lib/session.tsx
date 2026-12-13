// Who is signed in. The session lives in a cookie that page scripts cannot read; here is only what the server says about it.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, get } from "./api";
import { signMessage, useWallet, type Wallet } from "./wallet";

export type Session = { role: "slbfe" | "agency"; pkh: string; licence_no: string | null; name: string; exp: number; demo?: true };
type Me = { session: Session | null; demo: boolean };

export const deskOf = (s: Session) => (s.role === "slbfe" ? "/slbfe" : "/agency");

// Remembers that this browser's wallet is for a desk, so an officer whose session ended sees "Sign in", not a worker's page.
const STAFF = "jobsafe.staff";
export const usedByWorker = () => localStorage.removeItem(STAFF);

/** The one page that belongs to this person, or null when nobody is signed in. A worker is signed in by connecting a wallet. */
export function useOwnPage() {
  const { session } = useSession();
  const { wallet } = useWallet();
  if (session) return session.role === "slbfe" ? (["/slbfe", "nav.slbfe"] as const) : (["/agency", "nav.agency"] as const);
  return wallet && !localStorage.getItem(STAFF) ? (["/worker", "nav.my_payments"] as const) : null;
}

export function useSession() {
  const { data, isPending, error, refetch } = useQuery({ queryKey: ["session"], queryFn: () => get<Me>("/auth/me"), staleTime: 60_000 });
  return { session: data?.session ?? null, demo: !!data?.demo, isPending, error, refetch };
}

export function useSignIn() {
  const queries = useQueryClient();
  const { disconnect } = useWallet();
  const started = async (session: Session) => {
    localStorage.setItem(STAFF, "1");
    queries.setQueryData<Me>(["session"], (old) => ({ demo: old?.demo ?? false, session }));
    await queries.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "session" });
    return session;
  };
  return {
    withWallet: async (w: Wallet) => {
      const { nonce, message } = await api<{ nonce: string; message: string }>("POST", "/auth/challenge", { address: w.hex });
      return started(await api<Session>("POST", "/auth/sign-in", { nonce, ...(await signMessage(w, message)) }));
    },
    asSample: async (role: Session["role"]) => started(await api<Session>("POST", "/auth/demo", { role })),
    signOut: async () => {
      await api("POST", "/auth/sign-out", {});
      disconnect();
      usedByWorker();
      queries.setQueryData<Me>(["session"], (old) => ({ demo: old?.demo ?? false, session: null }));
      queries.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" && q.queryKey[0] !== "config" });
    },
  };
}
