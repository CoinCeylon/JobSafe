export type AgencyRow = {
  licence_no: string;
  name: string;
  pkh: string | null;
  address: string | null;
  status: string;
  expires_at: number | null;
  details_json: Record<string, unknown> | null;
  details_hash: string | null;
  token_unit: string | null;
  tx_hash: string | null;
};

export type JobOrderRow = {
  id: string;
  licence_no: string;
  employer: string;
  country: string;
  job_title: string;
  salary: number;
  currency: string;
  fee_cap: number;
  fee_lovelace: number;
  details_json: Record<string, unknown>;
  details_hash: string;
  status: string;
  expires_at: number | null;
  token_unit: string | null;
  tx_hash: string | null;
};

export type TxEntry = { action: string; txHash: string; at: string };

export type EscrowRow = {
  id: string;
  job_order_id: string;
  worker_pkh: string;
  worker_address: string;
  agency_pkh: string;
  fee: number;
  visa_share_bps: number;
  deadline: number;
  stage: string;
  commitment: string | null;
  midnight_tx: string | null;
  utxo_ref: string | null;
  tx_hashes: TxEntry[];
};

export type ComplaintRow = {
  id?: string;
  licence_no: string;
  category: string;
  body: string;
  midnight_tx: string | null;
  created_at?: string;
};

export type BotCheckRow = { id?: string; verdict: string; extracted: unknown; created_at?: string };

export type Tables = {
  agencies: AgencyRow;
  job_orders: JobOrderRow;
  escrows: EscrowRow;
  complaints: ComplaintRow;
  bot_checks: BotCheckRow;
};

export const KEYS: { [T in keyof Tables]: keyof Tables[T] & string } = {
  agencies: "licence_no",
  job_orders: "id",
  escrows: "id",
  complaints: "id",
  bot_checks: "id",
};

/** Tiny table API that both the in-memory store and Supabase implement. */
export interface Repo {
  get<T extends keyof Tables>(table: T, key: string): Promise<Tables[T] | null>;
  list<T extends keyof Tables>(table: T, where?: Partial<Tables[T]>): Promise<Tables[T][]>;
  insert<T extends keyof Tables>(table: T, row: Tables[T]): Promise<Tables[T]>;
  update<T extends keyof Tables>(table: T, key: string, patch: Partial<Tables[T]>): Promise<Tables[T]>;
}
