import { beforeEach, describe, expect, it } from "vitest";
import { pureCircuits } from "../src/managed/complaints/contract/index.js";
import { agencyIdOf, escrowIdOf, newSecret } from "../src/ids.js";
import { ComplaintsSimulator } from "./simulator.js";

const adminSecret = newSecret();
const admin = { adminSecret };
const blueLotus = agencyIdOf("JS-LIC-1001");
const goldenGate = agencyIdOf("JS-LIC-1002");

const worker = (escrow: string) => ({ workerSecret: newSecret(), escrowId: escrowIdOf(escrow) });
const innerOf = (w: { workerSecret: Uint8Array; escrowId: Uint8Array }) => pureCircuits.innerOf(w.workerSecret, w.escrowId);
const count = (sim: ComplaintsSimulator, agency: Uint8Array) =>
  sim.ledger().complaints.member(agency) ? sim.ledger().complaints.lookup(agency).read() : 0n;

let sim: ComplaintsSimulator;
beforeEach(async () => {
  sim = await ComplaintsSimulator.deploy(adminSecret);
});

describe("complaints contract", () => {
  it("plan test: two registered workers complain → counter = 2", async () => {
    const w1 = worker("ESC-1");
    const w2 = worker("ESC-2");
    await sim.call("register", admin, innerOf(w1), blueLotus);
    await sim.call("register", admin, innerOf(w2), blueLotus);
    await sim.call("fileComplaint", w1, blueLotus);
    await sim.call("fileComplaint", w2, blueLotus);
    expect(count(sim, blueLotus)).toBe(2n);
    expect(sim.ledger().used.size()).toBe(2n);
  });

  it("plan test: the same worker complaining again is rejected", async () => {
    const w = worker("ESC-1");
    await sim.call("register", admin, innerOf(w), blueLotus);
    await sim.call("fileComplaint", w, blueLotus);
    await expect(sim.call("fileComplaint", w, blueLotus)).rejects.toThrow(/already complained/);
    expect(count(sim, blueLotus)).toBe(1n);
  });

  it("plan test: an unknown secret is rejected", async () => {
    await sim.call("register", admin, innerOf(worker("ESC-1")), blueLotus);
    await expect(sim.call("fileComplaint", worker("ESC-1"), blueLotus)).rejects.toThrow(/not a participant/);
  });

  it("a worker cannot complain about an agency they did not pay", async () => {
    const w = worker("ESC-1");
    await sim.call("register", admin, innerOf(w), blueLotus);
    await expect(sim.call("fileComplaint", w, goldenGate)).rejects.toThrow(/not a participant/);
  });

  it("only SLBFE can register participants", async () => {
    await expect(sim.call("register", { adminSecret: newSecret() }, innerOf(worker("ESC-1")), blueLotus)).rejects.toThrow(/not admin/);
  });

  it("a worker can still complain after more escrows are registered (historic roots)", async () => {
    const w = worker("ESC-1");
    await sim.call("register", admin, innerOf(w), blueLotus);
    for (let i = 2; i <= 4; i++) await sim.call("register", admin, innerOf(worker(`ESC-${i}`)), goldenGate);
    await sim.call("fileComplaint", w, blueLotus);
    expect(count(sim, blueLotus)).toBe(1n);
  });

  it("a worker with escrows at two agencies can complain once about each", async () => {
    const secret = newSecret();
    const a = { workerSecret: secret, escrowId: escrowIdOf("ESC-A") };
    const b = { workerSecret: secret, escrowId: escrowIdOf("ESC-B") };
    await sim.call("register", admin, innerOf(a), blueLotus);
    await sim.call("register", admin, innerOf(b), goldenGate);
    await sim.call("fileComplaint", a, blueLotus);
    await sim.call("fileComplaint", b, goldenGate);
    expect([count(sim, blueLotus), count(sim, goldenGate)]).toEqual([1n, 1n]);
  });

  it("addAgency shows 0 complaints before any complaint", async () => {
    expect(sim.ledger().complaints.member(blueLotus)).toBe(false);
    await sim.call("addAgency", admin, blueLotus);
    expect(count(sim, blueLotus)).toBe(0n);
    await sim.call("addAgency", admin, blueLotus); // idempotent
  });

  it("the public ledger never contains the worker secret, escrow id or inner commitment", async () => {
    const w = worker("ESC-1");
    await sim.call("register", admin, innerOf(w), blueLotus);
    await sim.call("fileComplaint", w, blueLotus);
    const l = sim.ledger();
    const publicValues = [...l.used, l.admin].map((b) => Buffer.from(b).toString("hex"));
    for (const secret of [w.workerSecret, w.escrowId, innerOf(w)]) {
      expect(publicValues).not.toContain(Buffer.from(secret).toString("hex"));
    }
    // the nullifier is public but cannot be computed without the worker secret
    expect(publicValues).toContain(Buffer.from(pureCircuits.nullifierOf(w.workerSecret, blueLotus)).toString("hex"));
  });
});
