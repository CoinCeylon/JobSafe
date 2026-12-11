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
  red_flags?: string[];
};

export type LicenceView = { licence_no: string; status: string };
export type JobView = { id: string; status: string; country: string; salary: number; fee_cap: number };

const REASON_TEXT: Record<string, string> = {
  payment_to_personal_account: "Asks for payment to a personal bank account",
  whatsapp_only_contact: "Contact is WhatsApp only, no office",
  no_slbfe_registration_needed: "Says SLBFE registration is not needed",
  urgent_pressure: "Pressure to pay or apply urgently",
  fee_above_normal: "Fee looks higher than normal",
  no_licence_number: "No SLBFE licence number in the ad",
};

export const reasonText = (code: string) => REASON_TEXT[code] ?? code;

export function verdict(
  ad: JobAd,
  licence: LicenceView | null,
  job: JobView | null,
): { verdict: Verdict; reasons: string[] } {
  if (!licence || licence.status !== "Active") {
    return { verdict: "HIGH_RISK", reasons: ["Agency licence not found or not active"] };
  }
  if (!job || job.status !== "Active") {
    return { verdict: "CAUTION", reasons: ["Licensed agency, but this job is not SLBFE-approved"] };
  }
  const reasons: string[] = [];
  if (ad.country && ad.country.toLowerCase() !== job.country.toLowerCase()) {
    reasons.push("Country differs from the approved job");
  }
  if (ad.salary && Math.abs(ad.salary - job.salary) / job.salary > 0.1) {
    reasons.push("Salary differs from the approved job");
  }
  if (ad.fee_demanded && ad.fee_demanded > job.fee_cap) {
    reasons.push("Fee is above the approved cap");
  }
  reasons.push(...(ad.red_flags ?? []).map(reasonText));
  return { verdict: reasons.length ? "CAUTION" : "VERIFIED", reasons };
}
