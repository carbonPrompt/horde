// 0.70: fire slice 2a. The grid on its own (no Sim): fuel, per-cell blocking, spread with wind, the cap.
import { expect, test } from "bun:test";
import * as C from "../src/config";
import { ROAD, PARK, WATER, BUILDING, BRIDGE, rng } from "../src/map";
import { makeFireGrid, initFuel, light, tickFire, spreadTick, windAt, burnSeconds, fireImageBox, FUEL_NONE, FUEL_PARK, FUEL_BLD, type FireSrc, type FireGrid, type Wind } from "../src/fire";

interface Host { w: number; h: number; map: { tile: Uint8Array; height: Uint8Array } }
function host(w: number, h: number, fill = ROAD): Host {
  return { w, h, map: { tile: new Uint8Array(w * h).fill(fill), height: new Uint8Array(w * h) } };
}
function rect(hs: Host, x0: number, y0: number, x1: number, y1: number, tile: number, floors = 0) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { hs.map.tile[y * hs.w + x] = tile; hs.map.height[y * hs.w + x] = floors; }
}
function cellsOf(hs: Host, x0: number, y0: number, x1: number, y1: number): number[] {
  const out: number[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(y * hs.w + x);
  return out;
}
const mkSrc = (): FireSrc => ({ kind: "napalm", strike: -1, cells: new Int32Array(0) });
function grid(hs: Host): FireGrid { const g = makeFireGrid(hs.w * hs.h); initFuel(g, hs); return g; }
/** Run `n` spread ticks with burn decay on its own cadence (FIRE_TICK_S per FIRE_SPREAD_S). */
function run(g: FireGrid, hs: Host, wind: Wind, n: number, seed = 1, cap = 1e9, onTick?: (i: number) => void) {
  const r = rng(seed), per = Math.max(1, Math.round(C.FIRE_TICK_S / C.FIRE_SPREAD_S));
  for (let i = 0; i < n; i++) {
    spreadTick(g, hs, wind, r, cap);
    if ((i + 1) % per === 0) tickFire(g, 1, hs.w);
    onTick?.(i);
  }
}
/** Two building blocks side by side (A left, B right) split by a road `gap` cells wide. */
function twoBlocks(gap: number) {
  const hs = host(40 + gap, 20);
  rect(hs, 0, 0, 19, 19, BUILDING, 3);
  rect(hs, 20 + gap, 0, 39 + gap, 19, BUILDING, 3);
  return { hs, A: cellsOf(hs, 0, 0, 19, 19), B: cellsOf(hs, 20 + gap, 0, 39 + gap, 19) };
}
function burnB(gap: number, wind: Wind, seed: number, ticks = 400): number {
  const { hs, A, B } = twoBlocks(gap), g = grid(hs);
  light(g, hs, A, 60, mkSrc(), rng(seed));
  const seen = new Set<number>();
  run(g, hs, wind, ticks, seed, 1e9, () => { for (const c of B) if (g.t[c] > 0) seen.add(c); });
  return seen.size;
}

test("fuel from tiles: buildings and parks burn, roads, water and bridges don't", () => {
  const hs = host(5, 1);
  hs.map.tile.set([BUILDING, PARK, ROAD, WATER, BRIDGE]);
  const g = grid(hs);
  expect([...g.fuel]).toEqual([FUEL_BLD, FUEL_PARK, FUEL_NONE, FUEL_NONE, FUEL_NONE]);
});

test("a cell blocks while it burns, then it is out, spent and reported", () => {
  const hs = host(10, 10, PARK), g = grid(hs), c = 55;
  light(g, hs, [c], 3, mkSrc(), () => 0.5);
  expect(g.t[c]).toBeGreaterThan(0);
  for (let i = 0; i < 10; i++) tickFire(g, 1, hs.w);
  expect(g.t[c]).toBe(0);
  expect(g.fuel[c]).toBe(FUEL_NONE);
  expect(g.out).toContain(c);
});

test("spread crosses a park and burns it out", () => {
  const hs = host(40, 10, PARK), g = grid(hs);
  light(g, hs, cellsOf(hs, 0, 0, 1, 9), 10, mkSrc(), rng(3));
  run(g, hs, { dir: 0, str: 0 }, 200, 3);
  let spent = 0;
  for (let i = 0; i < hs.w * hs.h; i++) if (g.fuel[i] === FUEL_NONE) spent++;
  expect(spent / (hs.w * hs.h)).toBeGreaterThanOrEqual(0.9);
});

test("a wide road holds in still air", () => {
  for (const seed of [1, 2, 3]) expect(burnB(6, { dir: 0, str: 0 }, seed)).toBe(0);
});

test("a narrow road is crossed downwind in strong wind", () => {
  let any = 0;
  for (const seed of [1, 2, 3]) any += burnB(2, { dir: 0, str: 2 }, seed); // blowing +x: from A toward B
  expect(any).toBeGreaterThan(0);
});

test("upwind is slow", () => {
  let down = 0, up = 0;
  for (const seed of [1, 2, 3, 4, 5]) { down += burnB(2, { dir: 0, str: 2 }, seed, 200); up += burnB(2, { dir: Math.PI, str: 2 }, seed, 200); }
  expect(up).toBeLessThan(down);
});

test("credit is inherited: spread cells carry the source of the fire that lit them", () => {
  const hs = host(30, 30, PARK), g = grid(hs);
  light(g, hs, [15 * 30 + 15], 20, mkSrc(), rng(5));
  run(g, hs, { dir: 0, str: 1 }, 30, 5);
  let n = 0;
  for (let j = 0; j < g.n; j++) { expect(g.src[g.list[j]]).toBe(0); n++; }
  expect(n).toBeGreaterThan(1);
});

test("napalm on bare road does not spread", () => {
  const hs = host(30, 30), g = grid(hs), strip = cellsOf(hs, 5, 15, 25, 16);
  light(g, hs, strip, 20, mkSrc(), rng(1));
  const inStrip = new Set(strip);
  run(g, hs, { dir: 0, str: 2 }, 60, 1, 1e9, () => { for (let j = 0; j < g.n; j++) expect(inStrip.has(g.list[j])).toBe(true); });
});

test("windAt is deterministic, shifts over time, and turns at most WIND_TURN_MAX a shift", () => {
  expect(windAt(42, 500)).toEqual(windAt(42, 500));
  let changed = false;
  for (let seed = 1; seed <= 20; seed++) {
    if (Math.abs(windAt(seed, 0).dir - windAt(seed, C.WIND_SHIFT_S * 5).dir) > 1e-6) changed = true;
    for (let k = 0; k < 10; k++) {
      const a = windAt(seed, k * C.WIND_SHIFT_S).dir, b = windAt(seed, (k + 1) * C.WIND_SHIFT_S).dir;
      const d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
      expect(d).toBeLessThanOrEqual(C.WIND_TURN_MAX + 1e-9);
    }
    expect([0, 1, 2]).toContain(windAt(seed, 0).str);
  }
  expect(changed).toBe(true);
});

test("the cap slows spread but does not stop it", () => {
  const lit = (cap: number) => {
    const hs = host(120, 120, PARK), g = grid(hs);
    light(g, hs, cellsOf(hs, 55, 55, 64, 64), 60, mkSrc(), rng(9)); // 100 burning
    const r = rng(9); let n = 0;
    for (let i = 0; i < 6; i++) n += spreadTick(g, hs, { dir: 0, str: 0 }, r, cap);
    return n;
  };
  const capped = lit(50), free = lit(1e9);
  expect(capped).toBeLessThan(free);
  expect(capped).toBeGreaterThan(0);
});

test("building burn time grows with floors and fits a byte", () => {
  const hs = host(3, 1, BUILDING); hs.map.height.set([1, 5, 200]);
  const g = grid(hs);
  const a = burnSeconds(g, hs, 0), b = burnSeconds(g, hs, 1), c = burnSeconds(g, hs, 2);
  expect(b).toBeGreaterThan(a);
  expect(c / C.FIRE_Q).toBeLessThanOrEqual(255);
  hs.map.tile[0] = PARK; initFuel(g, hs);
  expect(burnSeconds(g, hs, 0)).toBe(C.FIRE_PARK_S);
});

test("over the cap a spread tick works through about cap cells, not every burning cell", () => {
  const hs = host(120, 120, PARK), g = grid(hs);
  light(g, hs, cellsOf(hs, 10, 10, 109, 109), 60, mkSrc(), rng(4)); // 10000 burning
  const r = rng(4); let calls = 0;
  const counted = () => { calls++; return r(); };
  spreadTick(g, hs, { dir: 0, str: 0 }, counted, 500);
  expect(calls).toBeLessThanOrEqual(1 + 4 * C.FIRE_SPREAD_TRIES * 500 * 1.1); // 4 draws a try (5 when it lights)
  expect(calls).toBeGreaterThan(0);
});

test("0.70: burning building cells draw solid and orange (never flat yellow); ground fire stays see-through", () => {
  const hs = host(2, 1); hs.map.tile.set([BUILDING, PARK]);
  const g = grid(hs);
  light(g, hs, [0, 1], 60, mkSrc(), () => 0.5);
  g.t[0] = g.t[1] = 60; // same age
  const img = fireImageBox(g, hs.w)!;
  const px = (i: number) => [img.rgba[i * 4 + 1], img.rgba[i * 4 + 3]];
  const [bG, bA] = px(0), [pG, pA] = px(1);
  expect(bA).toBe(255);
  expect(pA).toBeLessThan(255);
  expect(bG).toBeLessThanOrEqual(190); // orange: red full, green held down
  expect(pG).toBeGreaterThan(0);
});

// ---- 0.70.1 minors
test("0.70.1: a short strike fire on a building burns the building's own time (napalm doesn't gut it in seconds)", () => {
  const hs = host(3, 1); rect(hs, 0, 0, 0, 0, BUILDING, 4); rect(hs, 1, 0, 1, 0, PARK);
  const g = grid(hs);
  light(g, hs, [0, 1, 2], 8, mkSrc(), () => 0.5);
  expect(g.t[0]).toBe(Math.round(burnSeconds(g, hs, 0) / C.FIRE_Q)); // the building: its own burn time
  expect(g.t[1]).toBe(Math.round(8 / C.FIRE_Q)); // open ground and parks: the strike's time
  expect(g.t[2]).toBe(Math.round(8 / C.FIRE_Q));
});

test("0.70.1: just over the cap a burning cell tries at about its normal odds (no doubled chance)", () => {
  const ratio = (cap: number) => {
    let lit = 0, tries = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const hs = host(200, 200, PARK), g = grid(hs);
      light(g, hs, cellsOf(hs, 50, 50, 149, 149), 60, mkSrc(), rng(seed)); // 10000 burning in a big park
      const r = rng(seed); let calls = 0;
      const n = spreadTick(g, hs, { dir: 0, str: 0 }, () => { calls++; return r(); }, cap);
      lit += n; tries += (calls - n - 1) / 4; // 4 draws a try, 1 more when it lights, 1 for the start offset
    }
    return lit / tries;
  };
  const at = ratio(10000), over = ratio(9999);
  expect(over / at).toBeGreaterThan(0.85);
  expect(over / at).toBeLessThan(1.15);
});

import { isGutted } from "../src/fire";
test("0.70.1: gutted means the building burned out, not just that it was hit hard", () => {
  const hs = host(2, 1); rect(hs, 0, 0, 1, 0, BUILDING, 2);
  const g = grid(hs);
  light(g, hs, [0], 60, mkSrc(), () => 0.5);
  expect(isGutted(g, hs.map.tile, 0)).toBe(false); // still burning
  tickFire(g, 255, hs.w);
  expect(isGutted(g, hs.map.tile, 0)).toBe(true);
  expect(isGutted(g, hs.map.tile, 1)).toBe(false); // never burned (blast damage alone is not gutting)
});

import { fireHeatTick } from "../src/fire";
test("0.70.1: heat after a big rebuild then a small one equals heat built fresh (reused buffers leave no trace)", () => {
  const hs = host(80, 80, PARK), a = grid(hs), b = grid(hs);
  light(a, hs, cellsOf(hs, 5, 5, 70, 70), 60, mkSrc(), () => 0.5); fireHeatTick(a, hs); // big box
  for (const c of cellsOf(hs, 5, 5, 70, 70)) a.t[c] = 0;
  a.n = 0; a.heat.fill(255);
  light(a, hs, [40 * 80 + 40], 60, mkSrc(), () => 0.5); fireHeatTick(a, hs); // small box
  light(b, hs, [40 * 80 + 40], 60, mkSrc(), () => 0.5); fireHeatTick(b, hs);
  expect(Array.from(a.heat)).toEqual(Array.from(b.heat));
});

// ---- 0.71 Task 1: water on the grid
import { douse, dryTick } from "../src/fire";
test("0.71: a wet cell can't catch from spread; it can once it dries", () => {
  const hs = host(40, 6, PARK), g = grid(hs);
  const right = cellsOf(hs, 20, 0, 39, 5), left = cellsOf(hs, 0, 0, 19, 5);
  douse(g, hs, right, 0, 0, 5);
  light(g, hs, left, 60, mkSrc(), rng(3));
  const r = rng(7);
  for (let i = 0; i < 4; i++) spreadTick(g, hs, { dir: 0, str: 0 }, r, 1e9);
  expect(right.some(c => g.t[c] > 0)).toBe(false);
  dryTick(g, 5);
  expect(right.every(c => g.wet[c] === 0)).toBe(true);
  for (let i = 0; i < 4; i++) spreadTick(g, hs, { dir: 0, str: 0 }, r, 1e9);
  expect(right.some(c => g.t[c] > 0)).toBe(true);
});

test("0.71: dousing knocks burn time off; a cell that reaches 0 goes out with its fuel kept", () => {
  const hs = host(3, 1); rect(hs, 1, 0, 1, 0, BUILDING, 3);
  const g = grid(hs), c = 1;
  light(g, hs, [c], 10, mkSrc(), () => 0.5);
  g.dirty = null;
  const out = douse(g, hs, [c], 0, burnSeconds(g, hs, c) + 1, 10);
  expect(out).toBe(1);
  expect(g.t[c]).toBe(0);
  expect(g.fuel[c]).toBe(FUEL_BLD);
  expect(g.doused).toContain(c);
  expect(g.out).not.toContain(c);
  expect(Array.from(g.list.subarray(0, g.n))).not.toContain(c);
  expect(g.dirty).not.toBeNull();
  expect(g.wet[c]).toBe(Math.round(10 / C.FIRE_Q));
});

test("0.71: a building cell loses bldKnockS of burn, open ground knockS", () => {
  const hs = host(2, 1); rect(hs, 0, 0, 0, 0, PARK); rect(hs, 1, 0, 1, 0, BUILDING, 3);
  const g = grid(hs);
  light(g, hs, [0, 1], 30, mkSrc(), () => 0.5);
  const tb = g.t[1];
  douse(g, hs, [0, 1], 999, 10, 5);
  expect(g.t[0]).toBe(0);
  expect(g.t[1]).toBe(tb - Math.round(10 / C.FIRE_Q));
});

test("0.71: napalm lights a wet cell and dries it", () => {
  const hs = host(1, 1, PARK), g = grid(hs);
  douse(g, hs, [0], 0, 0, 30);
  expect(g.wet[0]).toBeGreaterThan(0);
  light(g, hs, [0], 30, mkSrc(), () => 0.5);
  expect(g.t[0]).toBeGreaterThan(0);
  expect(g.wet[0]).toBe(0);
});

test("0.71.2: a cell soaked, relit and soaked again is on the wet list once and dries at normal speed", () => {
  const hs = host(3, 1, PARK), g = grid(hs);
  douse(g, hs, [0, 1], 0, 0, 30);
  light(g, hs, [0], 30, mkSrc(), () => 0.5);
  douse(g, hs, [0], 999, 999, 30);
  expect(Array.from(g.wetList.subarray(0, g.wetN)).sort()).toEqual([0, 1]);
  const w0 = g.wet[0]; dryTick(g, 4);
  expect(g.wet[0]).toBe(w0 - 4);
});
