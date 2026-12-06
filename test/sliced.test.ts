// 0.68: a sim step spread over several frames must give exactly what whole steps give, and anything the UI calls
// that changes the sim must first finish a step in progress.
import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { Sim } from "../src/sim";
import { BUILDING } from "../src/map";

function setup(seed: number) {
  const s = new Sim(seed);
  const cx = s.w / 2, cy = s.h / 4, half = 30;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  let n = 0;
  for (let i = 0; i < s.inZone.length && n < 3; i++) if (s.inZone[i] === 1 && s.map.tile[i] === BUILDING && s.place("garrison", i % s.w, (i / s.w) | 0) === null) n++;
  s.startBattle();
  return s;
}

function hash(s: Sim) {
  let h = 2166136261;
  const mix = (b: Uint8Array) => { for (let i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); };
  for (const a of [s.ax, s.ay, s.hp, s.state, s.wallHp, s.zVx]) mix(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  mix(new TextEncoder().encode(JSON.stringify([s.time, s.tick, s.kills, s.earned, s.n, s.units.map(u => [u.x, u.y, u.hp, u.ammo])])));
  return h >>> 0;
}

test("sliced steps give the same battle as whole steps, with a command arriving mid-step", () => {
  const a = setup(11), b = setup(11);
  const TICKS = 1400, CMD_AT = 700, checks: [number, number][] = [];
  let slicesSeen = 0;
  for (let t = 0; t < TICKS && a.phase === "battle"; t++) {
    a.step();
    b.beginStep();
    let slices = 0;
    // performance.now() as the deadline: one 512-agent chunk per call
    while (!b.stepAgents(performance.now())) {
      slices++;
      if (t === CMD_AT && slices === 2) { expect(b.midStep).toBe(true); b.spawnInfected(b.w / 2, b.h / 2, 5); expect(b.midStep).toBe(false); }
    }
    slicesSeen = Math.max(slicesSeen, slices);
    if (t === CMD_AT) a.spawnInfected(a.w / 2, a.h / 2, 5);
    if (t % 350 === 349) checks.push([hash(a), hash(b)]);
  }
  expect(slicesSeen).toBeGreaterThan(5); // really was sliced
  expect(a.counts().inf).toBeGreaterThan(0);
  for (const [x, y] of checks) expect(y).toBe(x);
  expect(hash(b)).toBe(hash(a));
}, 600000);

test("step() and a snapshot-style read finish a step in progress first", () => {
  const s = setup(5);
  for (let t = 0; t < 40; t++) s.step();
  s.beginStep();
  s.stepAgents(performance.now());
  expect(s.midStep).toBe(true);
  s.finishStep();
  expect(s.midStep).toBe(false);
  s.beginStep(); s.stepAgents(performance.now());
  const tick = s.tick;
  s.step(); // finishes the open step, then runs a whole new one
  expect(s.midStep).toBe(false);
  expect(s.tick).toBe(tick + 1);
});

// Every Sim method called from outside sim.ts is either a read (safe mid-step) or a command that starts with
// this.fin(). A new call from the UI has to be put on one list.
const QUERIES = new Set(("abilityCost atCap armedCivAt bevCenter bevLive bevUrgent bridgeAt canOrder canPlace canPlaceSupport civAt counts " +
  "cycleTargetOf demoAt demoCells depotAt fireChAt edgeEntry endRoundSummary entityAt escortCenter exportSupplyPlan footRect fortBoxOf gateMaxHp groupAlive " +
  "hasActiveSupport heatNow idx isFortified isSupplied isSwitching mobileAt nearest offerEnd orbitAlive orbitPos priceOf redeployNote " +
  "remaining leaderOf teamOf canFireAt guardsDry planOrdersOk roughMul scoreNow sidOf soldierAt squadCenter storyOf strikeRefusal supportCost unitBySid unitCost wallMaxHp zoneAt zoneCost " +
  "windNow dropTouchesZone engineLeashOk zoneHitShare zoneIndexAt zoneOfUnit zoneWallCells finishStep step beginStep stepAgents").split(" "));

test("every sim call from the UI is a read or a guarded command", () => {
  const src = readFileSync(new URL("../src/sim.ts", import.meta.url), "utf8");
  const dir = new URL("../src/", import.meta.url);
  const called = new Set<string>();
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".ts") || f === "sim.ts") continue;
    const t = readFileSync(new URL(f, dir), "utf8");
    for (const m of t.matchAll(/\bsim\.(\w+)\(/g)) called.add(m[1]);
  }
  const unguarded: string[] = [];
  for (const name of called) {
    if (QUERIES.has(name)) continue;
    const def = src.match(new RegExp(`^  (?:private |async )?${name}\\(.*$`, "m"));
    if (!def) continue; // not a Sim method (a field's own method, e.g. sim.map...)
    if (!/\{ this\.fin\(\);/.test(def[0])) unguarded.push(name);
  }
  expect(unguarded).toEqual([]);
});

test("0.69: sliced steps equal whole steps with fire burning (napalm landed mid-run)", () => {
  const a = setup(13), b = setup(13);
  const lightAt = 300, cells = (s: Sim) => { const out: number[] = []; const cx = (s.w / 2) | 0, cy = (s.h * 0.7) | 0; for (let j = -2; j <= 2; j++) for (let i = -12; i <= 12; i++) out.push((cy + j) * s.w + cx + i); return Int32Array.from(out); };
  for (let t = 0; t < 900 && a.phase === "battle"; t++) {
    if (t === lightAt) { a.lightFire(cells(a), 20, "napalm", -1); b.lightFire(cells(b), 20, "napalm", -1); }
    a.step();
    b.beginStep();
    while (!b.stepAgents(performance.now())) { /* sliced */ }
  }
  expect(a.fire.lit).toBe(1);
  expect(hash(b)).toBe(hash(a));
}, 600000);
