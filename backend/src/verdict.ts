// Shared verdict rule (plan Phase 4). Used by /api/bot/check and the verify page,
// so the bot and the web always agree.

export const RED_FLAGS = [
  "payment_to_personal_account",
  "whatsapp_only_contact",
  "no_slbfe_registration_needed",
  "urgent_pressure",
  "fee_above_normal",
  "no_licence_number",
] as const;

export type RedFlag = (typeof RED_FLAGS)[number];
export type Verdict = "VERIFIED" | "CAUTION" | "HIGH_RISK";

export type JobAd = {
  agency_name?: string | null;
  licence_no?: string | null;
  job_order_id?: string | null;
  country?: string | null;
  job_title?: string | null;
  salary?: number | null;
  currency?: string | null;
  contact_phone?: string | null;
  fee_demanded?: number | null;
  payment_method?: string | null;
  language?: string;
  red_flags?: RedFlag[];
};

export type LicenceView = { licence_no: string; status: string };
export type JobView = { id: string; status: string; country: string; salary: number; fee_cap: number };

/** Reason codes are stable (the bot translates them); the text here is the English wording. */
const REASON_TEXT = {
  licence_not_active: "Agency licence not found or not active",
  job_not_approved: "Licensed agency, but this job is not SLBFE-approved",
  country_differs: "Country differs from the approved job",
  salary_differs: "Salary differs from the approved job",
  fee_above_cap: "Fee is above the approved cap",
  payment_to_personal_account: "Asks for payment to a personal bank account",
  whatsapp_only_contact: "Contact is WhatsApp only, no office",
  no_slbfe_registration_needed: "Says SLBFE registration is not needed",
  urgent_pressure: "Pressure to pay or apply urgently",
  fee_above_normal: "Fee looks higher than normal",
  no_licence_number: "No SLBFE licence number in the ad",
  record_tampered: "Details do not match what SLBFE signed",
  approval_expired: "SLBFE approval has expired",
  licence_suspended: "Agency licence is suspended",
  licence_revoked: "Agency licence is revoked",
  not_in_registry: "Not found in the SLBFE registry",
} as const;

export type ReasonCode = keyof typeof REASON_TEXT;
export const REASON_CODES = Object.keys(REASON_TEXT) as ReasonCode[];
export const reasonText = (code: ReasonCode): string => REASON_TEXT[code];

export function verdict(
  ad: JobAd,
  licence: LicenceView | null,
  job: JobView | null,
): { verdict: Verdict; codes: ReasonCode[] } {
  const flags = ad.red_flags ?? [];
  if (!licence || licence.status !== "Active") {
    return { verdict: "HIGH_RISK", codes: ["licence_not_active", ...flags] };
  }
  if (!job || job.status !== "Active") {
    return { verdict: "CAUTION", codes: ["job_not_approved", ...flags] };
  }
  const codes: ReasonCode[] = [];
  if (ad.country && ad.country.toLowerCase() !== job.country.toLowerCase()) codes.push("country_differs");
  if (ad.salary && Math.abs(ad.salary - job.salary) / job.salary > 0.1) codes.push("salary_differs");
  if (ad.fee_demanded && ad.fee_demanded > job.fee_cap) codes.push("fee_above_cap");
  codes.push(...flags);
  return { verdict: codes.length ? "CAUTION" : "VERIFIED", codes };
}
