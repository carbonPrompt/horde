// 0.73: a battle's route-field rebuild runs as a job that swaps in FIELD_SWAP_TICKS later, from a worker when its
// answer is back and otherwise built by the Sim from the job's own inputs. Same fields either way, on the same tick.
import { expect, test } from "bun:test";
import { Sim } from "../src/sim";
import * as C from "../src/config";
import { computeFields, FIELD_OUT_KEYS } from "../src/fields";

const KEYS = FIELD_OUT_KEYS;
const same = (a: ArrayBufferView, b: ArrayBufferView) => Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;

function battle(seed = 7) {
  const s = new Sim(seed) as any, cx = s.w >> 1, cy = s.h >> 1;
  s.setZone([[cx - 22, cy - 18], [cx + 22, cy - 18], [cx + 22, cy + 18], [cx - 22, cy + 18]]);
  s.startBattle();
  s.step(); // the first build is done at once
  return s;
}
/** Knock down some of the perimeter (gates here: a breach, so the infected's field changes). */
function breach(s: any) {
  let n = 0;
  for (let i = 0; i < s.w * s.h && n < 6; i++) if (s.inZone[i] >= 2 && s.wallHp[i] > 0) { s.wallHp[i] = 0; n++; }
  s.fieldDirty = true;
  return n;
}

test("0.73: the first build is at once; a change in battle swaps in exactly FIELD_SWAP_TICKS later", () => {
  expect(C.FIELD_SWAP_TICKS).toBe(10);
  const s = battle();
  expect(s.fieldsReady).toBe(true);
  expect(s.fieldJob).toBeNull();
  expect(breach(s)).toBeGreaterThan(0);
  const before = s.infField.slice(), t0 = s.tick;
  s.step();
  expect(s.fieldJob).not.toBeNull();
  expect(s.fieldJob.due).toBe(t0 + 10);
  const want = computeFields(s.fieldJob.inp);
  expect(same(want.infField, before)).toBe(false); // (the breach does change the route)
  while (s.tick < t0 + 10) { s.step(); expect(same(s.infField, before)).toBe(true); }
  s.step(); // the step on the due tick
  expect(s.fieldJob).toBeNull();
  for (const k of KEYS) expect(same(s[k], want[k]), k).toBe(true);
}, 120000);

test("0.73: the job reads the state when it starts, not when it lands", () => {
  const s = battle(42);
  breach(s); s.step();
  const want = computeFields(s.fieldJob.inp);
  for (let i = 0; i < s.w * s.h; i++) if (s.inZone[i] >= 2) s.wallHp[i] = 0; // the rest falls during the job
  s.fieldDirty = true;
  for (let i = 0; i < 10; i++) s.step();
  for (const k of KEYS) expect(same(s[k], want[k]), k).toBe(true);
  expect(s.fieldJob).not.toBeNull(); // the second change started the next job as the first landed
  const want2 = computeFields(s.fieldJob.inp);
  expect(same(want2.infField, want.infField)).toBe(false);
  for (let i = 0; i < 10; i++) s.step();
  for (const k of KEYS) expect(same(s[k], want2[k]), k).toBe(true);
}, 120000);

test("0.73: fieldDelay 0 builds at once (the pre-0.73 behavior)", () => {
  const s = battle(); s.fieldDelay = 0;
  breach(s); s.step();
  expect(s.fieldJob).toBeNull();
  expect(s.fieldDirty).toBe(false);
});

test("0.73: flushFields lands a job and builds a newer change at once (bridge blowing uses it)", () => {
  const s = battle(99);
  expect(breach(s)).toBeGreaterThan(0); s.step();
  const job = s.fieldJob.inp;
  s.flushFields();
  expect(s.fieldJob).toBeNull();
  for (const k of KEYS) expect(same(s[k], computeFields(job)[k]), k).toBe(true);
});

test("0.73: a battle saved mid-job replays identically", async () => {
  const { pack, unpack } = await import("../src/snapshot");
  const s = battle(5);
  for (let i = 0; i < 20 * 3; i++) s.step();
  breach(s); s.step(); s.step();
  expect(s.fieldJob).not.toBeNull();
  const b = (await unpack(await pack("t", "t", s, {}))).sim as any;
  expect(b.fieldJob).not.toBeNull();
  for (let i = 0; i < 20 * 5; i++) { s.step(); b.step(); }
  let diff = 0; for (let j = 0; j < s.n; j++) if (s.ax[j] !== b.ax[j] || s.ay[j] !== b.ay[j] || s.state[j] !== b.state[j]) diff++;
  expect(diff).toBe(0);
  for (const k of KEYS) expect(same(s[k], b[k]), k).toBe(true);
}, 300000);

test("0.73: the worker's answer is the same as the Sim's own build", async () => {
  // the shipped worker code, run in a real Worker (as the page does from window.HORDE_FIELDS_WORKER)
  const out = await Bun.build({ entrypoints: ["src/fieldsWorker.ts"], target: "browser" });
  const src = await out.outputs[0].text();
  const s = battle(1234);
  breach(s); s.step();
  const inp = s.fieldJob.inp, want = computeFields(inp);
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
  const got: any = await new Promise((res, rej) => { w.onmessage = e => res(e.data); w.onerror = rej; w.postMessage({ seq: 1, inp }); });
  w.terminate();
  expect(got.seq).toBe(1);
  for (const k of KEYS) expect(same(got.out[k], want[k]), k).toBe(true);
}, 120000);

test("0.73: a page with a worker and a run without one play the same battle", async () => {
  const out = await Bun.build({ entrypoints: ["src/fieldsWorker.ts"], target: "browser" });
  const g = globalThis as any;
  const a = battle(3), b = battle(3);
  const run = async (s: any, worker: boolean) => {
    g.HORDE_FIELDS_WORKER = worker ? await out.outputs[0].text() : undefined;
    for (let i = 0; i < 60; i++) {
      if (i === 5 || i === 9 || i === 30) breach(s);
      s.step();
      if (worker) await new Promise(r => setTimeout(r, 5)); // give the worker time to answer
    }
  };
  const { fieldWorkerStats } = await import("../src/fieldsPool");
  const n0 = fieldWorkerStats.answers;
  await run(a, true);
  expect(fieldWorkerStats.answers - n0).toBeGreaterThanOrEqual(2); // (the worker did answer: two jobs or more came from it)
  g.HORDE_FIELDS_WORKER = undefined;
  await run(b, false);
  let diff = 0; for (let j = 0; j < a.n; j++) if (a.ax[j] !== b.ax[j] || a.ay[j] !== b.ay[j] || a.state[j] !== b.state[j]) diff++;
  expect(diff).toBe(0);
  for (const k of KEYS) expect(same(a[k], b[k]), k).toBe(true);
}, 120000);
