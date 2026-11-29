// 0.65: the evac lift waits on the pad until it is full; crowds share the pads.
import { expect, test, afterEach } from "bun:test";
import { Sim, SAFE_CIV, DEAD } from "../src/sim";
import type { Support } from "../src/sim";
import { BUILDING, WATER } from "../src/map";
import * as C from "../src/config";
import { encode, decode } from "../src/snapshot";

const cap0 = C.EVAC_CAP;
afterEach(() => C.TUNABLE.EVAC_CAP[1](cap0));

function zoneAround(s: Sim, half = 34): [number, number][] {
  const cx = s.w >> 1, cy = s.h >> 1;
  return [[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]];
}
/** A zone with one pad on a roof; battle started, no bites, no waves, the city emptied. */
function mkPad(): { s: Sim; pad: Support } {
  const s = new Sim(42, { budget: 80_000_000 });
  expect(s.setZone(zoneAround(s))).toBeNull();
  let pad: Support | undefined;
  for (let i = 0; i < s.inZone.length && !pad; i++) {
    if (s.inZone[i] !== 1 || s.map.tile[i] !== BUILDING) continue;
    if (!s.placeSupport("evac", i % s.w, (i / s.w) | 0)) pad = s.supports[s.supports.length - 1];
  }
  expect(pad).toBeDefined();
  s.dev.bites = false; s.dev.waves = false;
  s.startBattle();
  s.devRemoveCivilians();
  return { s, pad: pad! };
}
/** Bring n people back as SAFE_CIV on zone street cells at distance >= minD from the pad (nearest such cells first). */
function people(s: Sim, pad: Support, n: number, minD = 0, maxD = 1e9): number[] {
  const cells: [number, number][] = [];
  for (let i = 0; i < s.inZone.length; i++) {
    if (s.inZone[i] !== 1 || s.map.tile[i] === BUILDING || s.map.tile[i] === WATER || s.padField[i] === 65535) continue;
    const d = Math.hypot((i % s.w) - pad.x, ((i / s.w) | 0) - pad.y);
    if (d >= minD && d <= maxD) cells.push([d, i]);
  }
  cells.sort((a, b) => a[0] - b[0]);
  expect(cells.length).toBeGreaterThan(0);
  const ks: number[] = [];
  for (let k = 0; k < s.civN && ks.length < n; k++) {
    if (s.state[k] !== DEAD) continue;
    const c = cells[ks.length % cells.length][1];
    s.state[k] = SAFE_CIV; s.ax[k] = (c % s.w) + 0.5; s.ay[k] = ((c / s.w) | 0) + 0.5;
    ks.push(k);
  }
  return ks;
}
const run = (s: Sim, sec: number, until?: () => boolean) => { const t0 = s.time; while (s.time < t0 + sec) { s.step(); if (until?.()) return true; } return false; };

test("0.65: the lift stays down until it is full", () => {
  const { s, pad } = mkPad();
  for (let i = 0; i < 40; i++) s.step(); // the pad field exists
  C.TUNABLE.EVAC_CAP[1](20 / s.popMul);
  const cap = Math.round(C.EVAC_CAP * s.popMul);
  expect(cap).toBe(20);
  people(s, pad, 8, 0, 6); // a few already at the pad
  people(s, pad, 40, 25, 60); // and more walking in from across the zone
  expect(run(s, 60, () => pad.down === true)).toBe(true);
  const flown0 = s.liftsFlown;
  let downFor = 0;
  run(s, 120, () => { if (pad.down) downFor += C.DT; return !pad.down; });
  expect(pad.down).toBeFalsy();
  expect(s.liftsFlown).toBe(flown0 + 1); // counted once, at takeoff
  expect(s.evacuated).toBe(20); // full
  expect(downFor).toBeGreaterThan(1); // it waited for the walkers
}, 120000);

test("0.65: the last few still leave: no one heading to the pad, it takes off", () => {
  const { s, pad } = mkPad();
  for (let i = 0; i < 40; i++) s.step();
  people(s, pad, 5, 0, 6);
  expect(run(s, 60, () => pad.down === true)).toBe(true);
  let last = s.time, prev = -1;
  run(s, 30, () => { if ((pad.aboard ?? 0) !== prev) { prev = pad.aboard ?? 0; last = s.time; } return !pad.down; });
  expect(pad.down).toBeFalsy();
  expect(s.evacuated).toBe(5);
  expect(s.liftsFlown).toBe(1);
  expect(s.time - last).toBeLessThanOrEqual(2);
}, 120000);

test("0.65: swarmed while down: it lifts off with whoever is aboard and counts a wave-off", () => {
  const { s, pad } = mkPad();
  for (let i = 0; i < 40; i++) s.step();
  people(s, pad, 6, 0, 6);
  people(s, pad, 60, 30, 70); // keeps it waiting
  expect(run(s, 60, () => pad.down === true && (pad.aboard ?? 0) > 0)).toBe(true);
  let sw = -1;
  for (let r = 1; r <= 8 && sw < 0; r++) for (let dy = -r; dy <= r && sw < 0; dy++) for (let dx = -r; dx <= r && sw < 0; dx++) {
    const i = s.idx(pad.x + dx, pad.y + dy);
    if (s.inZone[i] === 1 && s.map.tile[i] !== BUILDING && s.map.tile[i] !== WATER) sw = i;
  }
  const aborted0 = s.liftsAborted;
  for (let j = 0; j < C.EVAC_ABORT_INF + 4; j++) s.spawnInfected((sw % s.w) + 0.5, ((sw / s.w) | 0) + 0.5, 1e9);
  run(s, 3, () => !pad.down);
  expect(pad.down).toBeFalsy();
  expect(s.liftsAborted).toBe(aborted0 + 1);
  expect(s.evacuated).toBeGreaterThan(0); // the ones aboard got out
}, 120000);

test("0.65: a pad being pulled out or with nobody left never holds a lift", () => {
  const a = mkPad();
  for (let i = 0; i < 40; i++) a.s.step();
  people(a.s, a.pad, 4, 0, 6); people(a.s, a.pad, 60, 30, 70);
  expect(run(a.s, 60, () => a.pad.down === true)).toBe(true);
  expect(typeof a.s.sellEntity({ support: a.pad })).toBe("number");
  run(a.s, C.EVAC_LOAD_EVERY_S * 2 + 0.1);
  expect(a.pad.down).toBeFalsy();

  const b = mkPad();
  for (let i = 0; i < 40; i++) b.s.step();
  people(b.s, b.pad, 2, 0, 6); people(b.s, b.pad, 60, 30, 70);
  expect(run(b.s, 60, () => b.pad.down === true)).toBe(true);
  b.s.devRemoveCivilians(); // the zone fell: nobody left to wait for
  run(b.s, C.EVAC_LOAD_EVERY_S * 2 + 0.1);
  expect(b.pad.down).toBeFalsy();
}, 120000);

test("0.65: snapshot keeps a lift that is down", () => {
  const { s, pad } = mkPad();
  for (let i = 0; i < 40; i++) s.step();
  C.TUNABLE.EVAC_CAP[1](30 / s.popMul);
  people(s, pad, 6, 0, 6); people(s, pad, 40, 25, 60);
  expect(run(s, 60, () => pad.down === true && (pad.aboard ?? 0) > 0)).toBe(true);
  const t2 = decode(encode({ sim: s as any }, new Set([s]))).sim as any; Object.setPrototypeOf(t2, Sim.prototype);
  const p2 = t2.supports.find((b: Support) => b.kind === "evac") as Support;
  expect(p2.down).toBe(true);
  expect(p2.aboard).toBe(pad.aboard);
  for (let i = 0; i < 60 / C.DT && (pad.down || p2.down); i++) { s.step(); t2.step(); }
  expect(p2.down).toBeFalsy();
  expect(t2.evacuated).toBe(s.evacuated);
}, 240000);

test("0.65: two pads in one zone share the crowd", () => {
  const s = new Sim(42, { budget: 200_000_000 });
  expect(s.setZone(zoneAround(s))).toBeNull();
  // two roof pads at least 30 cells apart
  const pads: Support[] = [];
  for (let i = 0; i < s.inZone.length && pads.length < 2; i++) {
    if (s.inZone[i] !== 1 || s.map.tile[i] !== BUILDING) continue;
    const x = i % s.w, y = (i / s.w) | 0;
    if (pads.length && Math.hypot(x - pads[0].x, y - pads[0].y) < 30) continue;
    if (!s.placeSupport("evac", x, y)) pads.push(s.supports[s.supports.length - 1]);
  }
  expect(pads.length).toBe(2);
  s.dev.bites = false; s.dev.waves = false;
  s.startBattle(); s.devRemoveCivilians();
  for (let i = 0; i < 40; i++) s.step();
  C.TUNABLE.EVAC_CAP[1](40 / s.popMul);
  people(s, pads[0], 600, 0, 12); // everyone starts by pad A
  run(s, 10);
  const a = s.headingTo(pads[0]), b = s.headingTo(pads[1]), tot = a + b;
  expect(tot).toBeGreaterThan(0);
  expect(a / tot).toBeGreaterThan(0.35);
  expect(a / tot).toBeLessThan(0.65);
  const flown = new Map<Support, number>();
  const ll0 = s.liftLog.length;
  run(s, 40);
  for (const l of s.liftLog.slice(ll0)) if (l.kind === "ok") for (const p of pads) if (p.x === l.x && p.y === l.y) flown.set(p, (flown.get(p) ?? 0) + 1);
  expect(flown.get(pads[0]) ?? 0).toBeGreaterThanOrEqual(1);
  expect(flown.get(pads[1]) ?? 0).toBeGreaterThanOrEqual(1);
}, 240000);

test("0.65 review: a pad removed while its lift is down (a nuke) never leaves the Chinook hovering", () => {
  const { s, pad } = mkPad();
  for (let i = 0; i < 40; i++) s.step();
  people(s, pad, 4, 0, 6); people(s, pad, 60, 30, 70);
  expect(run(s, 60, () => pad.down === true)).toBe(true);
  const tr = s.transports.find(t => t.waitFor === pad)!;
  expect(tr).toBeDefined();
  s.supports.splice(s.supports.indexOf(pad), 1); // gone the way the nuke takes it
  run(s, 10);
  expect(s.transports.includes(tr)).toBe(false);
}, 120000);
