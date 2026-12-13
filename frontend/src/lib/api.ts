export type Verdict = "VERIFIED" | "CAUTION" | "HIGH_RISK";
export type Links = { tx: string; token: string } | null;
export type RecordInfo = {
  source: "chain" | "db";
  status: string;
  onChain: boolean;
  txHash?: string;
  unit?: string;
  hashMatches?: boolean;
  links: Links;
};

export type JobCheck = {
  verdict: Verdict;
  reason_codes: string[];
  reasons: string[];
  job: {
    id: string;
    employer: string;
    country: string;
    job_title: string;
    salary: number;
    currency: string;
    fee_cap: number;
    fee_lovelace: number;
    status: string;
    expires_at: number | null;
  };
  licence: { licence_no: string; name: string; status: string; expires_at: number | null } | null;
  complaints: number;
  advanced: { source: string; job: RecordInfo | null; licence: RecordInfo | null; details_hash: string };
};

export type Licence = { licence_no: string; name: string; pkh: string | null; status: string; expires_at: number | null; tx_hash: string | null };
export type Job = JobCheck["job"] & { licence_no: string; tx_hash: string | null };
export type Escrow = {
  id: string;
  job_order_id: string;
  worker_pkh: string;
  agency_pkh: string;
  fee: number;
  visa_share_bps: number;
  deadline: number;
  stage: "Pending" | "Funded" | "VisaIssued" | "Departed" | "Refunded" | "Resolved";
  commitment: string | null;
  midnight_tx: string | null;
  tx_hashes: { action: string; txHash: string; at: string }[];
};
export type Config = { network: string; slbfe_pkh?: string; midnight_contract?: string; telegram_bot?: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(method: string, path: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "offline");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    // No JSON body means the proxy answered: the backend itself is not running.
    if (!json) throw new ApiError(0, "offline");
    throw new ApiError(res.status, [json.error, ...(json.issues ?? [])].filter(Boolean).join(" · "));
  }
  return json as T;
}

export const get = <T>(path: string) => api<T>("GET", path);
export const explorerTx = (hash: string) => `https://preprod.cardanoscan.io/transaction/${hash}`;
