import { readFileSync } from "node:fs";
import {
  applyParamsToScript,
  resolveScriptHash,
  serializePlutusScript,
} from "@meshsdk/core";

type Blueprint = { validators: { title: string; compiledCode: string }[] };

const blueprint: Blueprint = JSON.parse(
  readFileSync(new URL("../../../contracts/aiken/plutus.json", import.meta.url), "utf8"),
);

export type Script = { cbor: string; address: string; hash: string };
export type Scripts = { escrow: Script; registry: Script; tokens: Script; slbfePkh: string };

function load(title: string, slbfePkh: string, networkId: 0 | 1): Script {
  const v = blueprint.validators.find((x) => x.title === title);
  if (!v) throw new Error(`Validator ${title} not in plutus.json — run pnpm contracts:build`);
  const cbor = applyParamsToScript(v.compiledCode, [slbfePkh]);
  const { address } = serializePlutusScript({ code: cbor, version: "V3" }, undefined, networkId);
  return { cbor, address, hash: resolveScriptHash(cbor, "V3") };
}

const cache = new Map<string, Scripts>();

/** All three validators, parameterised by the SLBFE key hash. */
export function makeScripts(slbfePkh: string, networkId: 0 | 1 = 0): Scripts {
  const key = `${slbfePkh}:${networkId}`;
  let s = cache.get(key);
  if (!s) {
    s = {
      escrow: load("escrow.escrow.spend", slbfePkh, networkId),
      registry: load("registry.registry.spend", slbfePkh, networkId),
      tokens: load("jobsafe_tokens.jobsafe_tokens.mint", slbfePkh, networkId),
      slbfePkh,
    };
    cache.set(key, s);
  }
  return s;
}
