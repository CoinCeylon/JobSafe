// SLBFE's admin key for the Midnight contract. Whoever holds it can switch on anonymous reports for a payment.
// It cannot read reports or find out who sent them. Kept in the office computer's browser (DECISIONS.md D6.2).
import { toHex } from "./secrets";

const KEY = "jobsafe.midnight.admin";
const CONTRACT = "jobsafe.midnight.contract";

export const isAdminKey = (s: string) => /^[0-9a-f]{64}$/.test(s);
export const readAdminKey = () => localStorage.getItem(KEY);
export const saveAdminKey = (hex: string) => localStorage.setItem(KEY, hex);
export function newAdminKey() {
  const hex = toHex(crypto.getRandomValues(new Uint8Array(32)));
  saveAdminKey(hex); // before deploying: a contract whose key is lost is useless
  return hex;
}

/** The address of a contract deployed from this browser, until it is in the server's .env. */
export const readDeployed = () => localStorage.getItem(CONTRACT);
export const saveDeployed = (address: string) => localStorage.setItem(CONTRACT, address);
