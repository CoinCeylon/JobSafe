import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { verdict, type JobAd } from "../src/verdict.js";
import { canonical, detailsHash } from "../src/chain/hash.js";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const seed = read("../../scripts/seed-data.json");
const ads: { id: string; expected: JobAd; expected_verdict: string }[] = read("../../ai-bot/fixtures/ads.json");

const licence = (no?: string | null) => seed.licences.find((l: { licence_no: string }) => l.licence_no === no) ?? null;
const job = (id?: string | null) => seed.job_orders.find((j: { id: string }) => j.id === id) ?? null;

describe("verdict rule vs AI fixtures", () => {
  it.each(ads.map((a) => [a.id, a]))("%s", (_id, a) => {
    expect(verdict(a.expected, licence(a.expected.licence_no), job(a.expected.job_order_id)).verdict).toBe(
      a.expected_verdict,
    );
  });
});

describe("details hash", () => {
  it("ignores key order", () => {
    expect(detailsHash({ b: 1, a: { y: 2, x: 3 } })).toBe(detailsHash({ a: { x: 3, y: 2 }, b: 1 }));
    expect(canonical({ b: 1, a: [2, { d: 1, c: 0 }] })).toBe('{"a":[2,{"c":0,"d":1}],"b":1}');
  });

  it("changes when any field changes", () => {
    expect(detailsHash({ salary: 1800 })).not.toBe(detailsHash({ salary: 1900 }));
    expect(detailsHash({ salary: 1800 })).toHaveLength(64);
  });
});
