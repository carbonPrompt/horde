// 0.71 Tasks 3-4: water drops. C-130 MAFFS (a line) and the Black Hawk bucket; drops over the zone.
import { expect, test } from "bun:test";
import * as C from "../src/config";
import { Sim, CIV, SAFE_CIV, DEAD } from "../src/sim";
import { ROAD, PARK, BUILDING, WATER } from "../src/map";
import { disc } from "../src/fire";

const ticks = (sec: number) => Math.round(sec * C.TICK_HZ);
function dropBattle(seed = 61) {
  const s = new Sim(seed, { budget: 400_000_000 });
  const cx = s.w / 2, cy = s.h / 4, half = 30;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  s.startBattle();
  s.dev.waves = false; s.dev.bites = false; s.dev.fireSpread = false; s.dev.unlimitedMoney = true; s.dev.noStockpileLimits = true;
  return s;
}
/** A park strip (horizontal run of `n` PARK cells, outside any zone): its left end. */
function parkRun(s: Sim, n = 12): [number, number] {
  for (let y = s.h - 3; y > 2; y--) for (let x = 2; x < s.w - n - 2; x++) {
    let ok = true; for (let i = 0; i < n && ok; i++) { const c = s.idx(x + i, y); if (s.map.tile[c] !== PARK || s.inZone[c]) ok = false; }
    if (ok) return [x, y];
  }
  throw new Error("no park run");
}
function buildingCell(s: Sim): number {
  for (let i = s.inZone.length - 1; i >= 0; i--) if (s.map.tile[i] === BUILDING && !s.inZone[i]) return i;
  throw new Error("no building");
}
const killOthers = (s: Sim) => { for (let k = 0; k < s.civN; k++) s.state[k] = DEAD; };

test("0.71: MAFFS puts out park and street fire on its line and wets it", () => {
  const s = dropBattle(); killOthers(s);
  const [x, y] = parkRun(s), cells: number[] = []; for (let i = 0; i < 12; i++) cells.push(s.idx(x + i, y));
  s.lightFire(Int32Array.from(cells), 120, "napalm", -1);
  s.charges.maffs = 1;
  expect(s.useAbility("maffs", x, y + 0.5, x + 12, y + 0.5)).toBeNull();
  for (let i = 0; i < ticks(C.ABILITIES.maffs.delay + 0.5); i++) s.step();
  for (const c of cells) { expect(s.fire.t[c]).toBe(0); expect(s.fire.wet[c]).toBeGreaterThanOrEqual(Math.round((C.WET_DROP_S - 2) / C.FIRE_Q)); }
  expect(s.stats.c.dropDoused ?? 0).toBeGreaterThanOrEqual(12);
});

test("0.71: MAFFS only knocks a building fire down partway", () => {
  const s = dropBattle(); killOthers(s);
  const c = buildingCell(s), x = c % s.w, y = (c / s.w) | 0;
  s.lightFire(Int32Array.of(c), 200, "charge", -1);
  s.step();
  const t0 = s.fire.t[c];
  s.charges.maffs = 1;
  expect(s.useAbility("maffs", x - 5, y + 0.5, x + 5, y + 0.5)).toBeNull();
  for (let i = 0; i < ticks(C.ABILITIES.maffs.delay + 0.3); i++) s.step();
  expect(s.fire.t[c]).toBeGreaterThan(0);
  expect(Math.abs(s.fire.t[c] - (t0 - Math.round(C.MAFFS_BLD_KNOCK_S / C.FIRE_Q)))).toBeLessThanOrEqual(Math.round((C.ABILITIES.maffs.delay + 1.5) / C.FIRE_Q));
});

test("0.71: drops are not refused near the zone, and dropTouchesZone says when a footprint reaches a zone", () => {
  const s = dropBattle();
  const cx = Math.round(s.w / 2), cy = Math.round(s.h / 4), edge = cx + 30;
  expect(s.dropTouchesZone("maffs", edge + 10, cy, edge + 40, cy)).toBe(false);
  expect(s.dropTouchesZone("maffs", edge + 20, cy, edge - 5, cy)).toBe(true);
  s.charges.maffs = 1;
  expect(s.useAbility("maffs", edge + 20, cy, edge - 5, cy)).toBeNull();
});

test("0.71: people under a drop are knocked down; with death chance 1 they die as our loss", () => {
  const was = C.WATER_DEATH_P;
  try {
    for (const p of [0, 1]) {
      C.TUNABLE.WATER_DEATH_P[1](p);
      const s = dropBattle(62), [x, y] = parkRun(s);
      const under: number[] = [];
      for (let k = 0; k < s.civN && under.length < 4; k++) if (s.state[k] === CIV) { s.ax[k] = x + 2 + under.length * 2 + 0.5; s.ay[k] = y + 0.5; s.velX[k] = 0; s.velY[k] = 0; under.push(k); }
      for (let k = 0; k < s.civN; k++) if (!under.includes(k)) s.state[k] = DEAD; // nobody else wanders under it
      s.charges.maffs = 1;
      const civ0 = s.civKilledByUs;
      expect(s.useAbility("maffs", x, y + 0.5, x + 12, y + 0.5)).toBeNull();
      const si = s.stats.strikes.length - 1;
      for (const k of under) { s.ax[k] = x + 2 + under.indexOf(k) * 2 + 0.5; s.ay[k] = y + 0.5; }
      for (let i = 0; i < ticks(C.ABILITIES.maffs.delay) + 1; i++) { s.step(); for (const k of under) if (s.state[k] === CIV && !(s.downT[k] > 0)) { s.ax[k] = x + 2 + under.indexOf(k) * 2 + 0.5; s.ay[k] = y + 0.5; } }
      if (p === 0) {
        for (const k of under) { expect(s.state[k]).toBe(CIV); expect(s.downT[k]).toBeGreaterThan(C.WATER_KNOCK_DOWN_S - 1); }
        expect(s.stats.c.waterDowned ?? 0).toBe(under.length);
      } else {
        for (const k of under) expect(s.state[k]).toBe(DEAD);
        expect(s.civKilledByUs - civ0).toBe(under.length);
        expect(s.stats.strikes[si].civ).toBe(under.length);
        expect(s.stats.c.waterKilled ?? 0).toBe(under.length);
      }
    }
  } finally { C.TUNABLE.WATER_DEATH_P[1](was); }
});

// ---- 0.71 Task 4: the Black Hawk bucket
import { encode, decode } from "../src/snapshot";
/** A park disc of radius r, outside the zone, at least `far` cells from any water (or none required). */
function parkDisc(s: Sim, r: number): [number, number] {
  for (let y = s.h - r - 3; y > r + 3; y--) for (let x = r + 3; x < s.w - r - 3; x++) {
    let ok = true;
    for (let j = -r; j <= r && ok; j++) for (let i = -r; i <= r && ok; i++) { const c = s.idx(x + i, y + j); if (s.map.tile[c] !== PARK || s.inZone[c]) ok = false; }
    if (ok) return [x, y];
  }
  throw new Error("no park disc");
}
const hasWater = (s: Sim) => s.map.tile.some(t => t === WATER);
function loopS(s: Sim, x: number, y: number) { const [wx, wy] = s.bucketWater(x, y); return 2 * Math.hypot(wx - x, wy - y) / C.BUCKET_SPEED + C.BUCKET_FILL_S; }

test("0.71: the bucket drops, refills at the nearest water and drops again on the nearest burning cell", () => {
  const s = dropBattle(63); killOthers(s);
  expect(hasWater(s)).toBe(true);
  const [x, y] = parkDisc(s, 6), fire = Array.from(disc(s, x + 0.5, y + 0.5, 6));
  s.lightFire(Int32Array.from(fire), 200, "napalm", -1);
  s.charges.bucket = 1;
  expect(s.useAbility("bucket", x + 0.5, y + 0.5)).toBeNull();
  for (let i = 0; i < ticks(C.ABILITIES.bucket.delay + 0.3); i++) s.step();
  const out1 = fire.filter(c => !s.fire.t[c]).length;
  expect(out1).toBeGreaterThan(0);
  expect(s.bucketHelos.length).toBe(1);
  const [wx, wy] = s.bucketWater(x, y); expect(s.map.tile[s.idx(wx, wy)]).toBe(WATER);
  for (let i = 0; i < ticks(loopS(s, x, y) + 1.5); i++) s.step();
  expect(fire.filter(c => !s.fire.t[c]).length).toBeGreaterThan(out1);
}, 120000);

test("0.71: with no water on the map the bucket fills at the map edge and keeps cycling", () => {
  const s = dropBattle(64); killOthers(s);
  for (let i = 0; i < s.map.tile.length; i++) if (s.map.tile[i] === WATER) s.map.tile[i] = ROAD;
  const [x, y] = parkDisc(s, 6), fire = Array.from(disc(s, x + 0.5, y + 0.5, 6));
  const [wx, wy] = s.bucketWater(x, y);
  expect(wx === 0 || wy === 0 || wx === s.w - 1 || wy === s.h - 1).toBe(true);
  s.lightFire(Int32Array.from(fire), 200, "napalm", -1);
  s.charges.bucket = 1;
  expect(s.useAbility("bucket", x + 0.5, y + 0.5)).toBeNull();
  for (let i = 0; i < ticks(C.ABILITIES.bucket.delay + 0.3); i++) s.step();
  const out1 = fire.filter(c => !s.fire.t[c]).length;
  for (let i = 0; i < ticks(loopS(s, x, y) + 1.5); i++) s.step();
  expect(fire.filter(c => !s.fire.t[c]).length).toBeGreaterThan(out1);
}, 120000);

test("0.71: the bucket leaves when nothing burns near its point", () => {
  const s = dropBattle(65); killOthers(s);
  const [x, y] = parkDisc(s, 3), c = s.idx(x, y);
  s.lightFire(Int32Array.of(c), 200, "napalm", -1);
  s.charges.bucket = 1;
  expect(s.useAbility("bucket", x + 0.5, y + 0.5)).toBeNull();
  for (let i = 0; i < ticks(C.ABILITIES.bucket.delay + 0.3); i++) s.step();
  expect(s.fire.t[c]).toBe(0);
  for (let i = 0; i < ticks(loopS(s, x, y) + 2); i++) s.step();
  expect(s.bucketHelos.length).toBe(0);
}, 120000);

test("0.71: a snapshot mid-loop and mid-spray replays identically", () => {
  const a = dropBattle(66); a.dev.instantDeploy = true;
  const [x, y] = parkDisc(a, 6), fire = Array.from(disc(a, x + 0.5, y + 0.5, 6));
  a.lightFire(Int32Array.from(fire), 200, "napalm", -1);
  const zc = a.inZone.findIndex((z, i) => z === 1 && a.map.tile[i] === PARK);
  if (zc >= 0) a.lightFire(Int32Array.of(zc), 200, "napalm", -1);
  a.charges.bucket = 1;
  expect(a.useAbility("bucket", x + 0.5, y + 0.5)).toBeNull();
  for (let i = 0; i < ticks(C.ABILITIES.bucket.delay + 2); i++) a.step();
  expect(a.bucketHelos.length).toBe(1);
  const b = decode(encode({ sim: a as any }, new Set([a]))).sim as any as Sim; Object.setPrototypeOf(b, Sim.prototype);
  for (let i = 0; i < ticks(20); i++) { a.step(); b.step(); }
  expect(Array.from(b.fire.t)).toEqual(Array.from(a.fire.t));
  expect(Array.from(b.fire.wet)).toEqual(Array.from(a.fire.wet));
  expect(b.bucketHelos).toEqual(a.bucketHelos);
  expect(b.stats.c).toEqual(a.stats.c);
}, 120000);

// ---- 0.71 final review fixes
test("0.71 review I2/I3: a snapshot taken right after an engine put cells out replays identically, people included", () => {
  const a = dropBattle(67); a.dev.instantDeploy = true; a.dev.fireSpread = true;
  const cx = Math.round(a.w / 2), cy = Math.round(a.h / 4);
  let placed = false;
  for (let d = 31; d < 40 && !placed; d++) for (let dy = -20; dy <= 20 && !placed; dy++) if (!a.place("fireengine", cx + d, cy + dy)) placed = true;
  expect(placed).toBe(true);
  const u = a.units[a.units.length - 1];
  const fire: number[] = [];
  for (let r = 4; r < 18 && fire.length < 60; r++) for (const c of disc(a, u.x + 0.5, u.y + 0.5, r)) if ((a.map.tile[c] === BUILDING || a.map.tile[c] === PARK) && !fire.includes(c)) fire.push(c);
  a.lightFire(Int32Array.from(fire), 200, "napalm", -1);
  const out0 = (s: Sim) => fire.filter(c => !s.fire.t[c]).length;
  // step until a spray tick has just put something out
  let prev = out0(a), guard = 0;
  while (out0(a) <= prev && guard++ < ticks(30)) { prev = out0(a); a.step(); }
  expect(out0(a)).toBeGreaterThan(prev);
  const b = decode(encode({ sim: a as any }, new Set([a]))).sim as any as Sim; Object.setPrototypeOf(b, Sim.prototype);
  for (let i = 0; i < ticks(15); i++) { a.step(); b.step(); }
  expect(Array.from(b.ax)).toEqual(Array.from(a.ax));
  expect(Array.from(b.ay)).toEqual(Array.from(a.ay));
  expect(Array.from(b.state)).toEqual(Array.from(a.state));
  expect(Array.from(b.fire.t)).toEqual(Array.from(a.fire.t));
  expect(b.units.map(x => [x.x, x.y, (x as any).hoseAcc ?? 0])).toEqual(a.units.map(x => [x.x, x.y, (x as any).hoseAcc ?? 0]));
}, 180000);

test("0.71 review I4: engineSoaked counts cells the engine put out, not soaks", () => {
  const s = dropBattle(68); s.dev.instantDeploy = true; killOthers(s);
  const cx = Math.round(s.w / 2), cy = Math.round(s.h / 4);
  let placed = false;
  for (let d = 31; d < 40 && !placed; d++) for (let dy = -20; dy <= 20 && !placed; dy++) if (!s.place("fireengine", cx + d, cy + dy)) placed = true;
  const u = s.units[s.units.length - 1], bld: number[] = [];
  for (let r = 3; r < 15 && bld.length < 10; r++) for (const c of disc(s, u.x + 0.5, u.y + 0.5, r)) if (s.map.tile[c] === BUILDING && !bld.includes(c) && bld.length < 10) bld.push(c);
  s.lightFire(Int32Array.from(bld), 200, "charge", -1);
  for (let i = 0; i < ticks(20); i++) s.step();
  const out = bld.filter(c => !s.fire.t[c]).length;
  expect(s.stats.c.engineSoaked ?? 0).toBeLessThanOrEqual(out);
});
