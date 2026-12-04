// 0.71 Task 2: the Fire Engine. Near the zone only, sprays fires in hose range (zone cells first), a wet order.
import { expect, test } from "bun:test";
import * as C from "../src/config";
import { Sim, INF } from "../src/sim";
import { BUILDING, WATER, PARK, walkable } from "../src/map";
import { mk, zoneStreet } from "./troopsFixture";

const ticks = (s: number) => Math.round(s / C.DT);
/** Distance (cells, Chebyshev) from (x, y) to the nearest zone cell (inside, wall or gate), up to `max`. */
function zoneDist(s: Sim, x: number, y: number, max: number) {
  for (let r = 0; r <= max; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
    const nx = x + i, ny = y + j; if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) continue;
    if (s.inZone[ny * s.w + nx]) return r;
  }
  return Infinity;
}
/** An open street/park cell outside the zone, `d0`..`d1` cells from it, with room for the 3-cell footprint. */
function outside(s: Sim, d0: number, d1: number): [number, number] {
  for (let y = 3; y < s.h - 3; y++) for (let x = 3; x < s.w - 3; x++) {
    const i = s.idx(x, y); if (s.inZone[i] || !walkable(s.map.tile[i])) continue;
    let ok = true; for (let j = -1; j <= 1 && ok; j++) for (let k = -1; k <= 1 && ok; k++) if (!walkable(s.map.tile[s.idx(x + k, y + j)]) || s.inZone[s.idx(x + k, y + j)]) ok = false;
    if (!ok) continue;
    const d = zoneDist(s, x, y, d1 + 1); if (d >= d0 && d <= d1) return [x, y];
  }
  throw new Error("no cell");
}
function engineBattle() {
  const s = mk(); s.dev.instantDeploy = true; s.dev.unlimitedMoney = true; s.dev.waves = false; s.dev.bites = false; s.dev.fireSpread = false;
  return s;
}
function placeEngine(s: Sim): import("../src/sim").Unit {
  const [x, y] = zoneStreet(s); expect(s.place("fireengine", x, y)).toBeNull(); return s.units[s.units.length - 1];
}
/** A park or street cell (not water) about `d` cells from (x, y), inside (want 1) or outside (want 0) the zone. */
function burnable(s: Sim, x: number, y: number, d: number, want: 0 | 1): number {
  let best = -1, bd = Infinity;
  for (let i = 0; i < s.inZone.length; i++) {
    if (s.inZone[i] !== want || s.map.tile[i] === WATER || s.map.tile[i] === BUILDING) continue;
    const e = Math.abs(Math.hypot((i % s.w) - x, ((i / s.w) | 0) - y) - d); if (e < bd) { bd = e; best = i; }
  }
  return best;
}

test("0.71: a Fire Engine places in the zone or within 20 m of it, not farther", () => {
  const s = mk();
  const [zx, zy] = zoneStreet(s); expect(s.place("fireengine", zx, zy)).toBeNull();
  const [nx, ny] = outside(s, 4, 8); expect(s.place("fireengine", nx, ny)).toBeNull();
  const [fx, fy] = outside(s, 20, 40); expect(s.place("fireengine", fx, fy)).toBe("Fire crews won't drive into the horde.");
});

test("0.71: a move order past the leash is refused; amove and patrol are not for engines", () => {
  const s = engineBattle(), u = placeEngine(s); s.startBattle();
  const [fx, fy] = outside(s, 20, 40); expect(s.issue(u, { k: "move", x: fx, y: fy }, false)).toBe("Fire crews won't drive into the horde.");
  const [nx, ny] = outside(s, 3, 8); expect(s.issue(u, { k: "move", x: nx, y: ny }, false)).toBeNull();
  expect(s.issue(u, { k: "amove", x: nx, y: ny }, false)).toBe("A Fire Engine only drives and sprays.");
});

/** An engine parked just outside the zone edge, so cells inside and outside are both in reach. */
function edgeEngine(s: Sim): import("../src/sim").Unit {
  const [x, y] = outside(s, 3, 6); expect(s.place("fireengine", x, y)).toBeNull(); return s.units[s.units.length - 1];
}

test("0.71: the engine soaks zone cells first when it can't reach them all, then puts the rest out, and wets them", () => {
  const s = engineBattle(), u = edgeEngine(s); s.startBattle(); s.devClearInfected();
  const a = burnable(s, u.x, u.y, 8, 1), many: number[] = [];
  for (let d = 4; many.length < 30 && d < 20; d += 0.5) { const c = burnable(s, u.x + (d % 3), u.y + d / 3, d, 0); if (c >= 0 && !many.includes(c)) many.push(c); }
  s.lightFire(Int32Array.of(a, ...many), 60, "napalm", -1);
  s.step();
  const ta = s.fire.t[a];
  for (let i = 0; i < ticks(C.FIRE_SPREAD_S); i++) s.step();
  expect(s.fire.t[a]).toBeLessThanOrEqual(Math.max(0, ta - Math.round(C.ENGINE_KNOCK_S / C.FIRE_Q) + 1)); // the zone cell got the first soak
  for (let i = 0; i < ticks(20); i++) s.step();
  expect(s.fire.t[a]).toBe(0);
  for (const c of many) expect(s.fire.t[c]).toBe(0);
  expect(s.fire.wet[a]).toBeGreaterThan(0);
  expect(s.stats.c.engineSoaked ?? 0).toBeGreaterThan(10); // cells it put out (review I4), some of the 31 burn out on their own
  expect(s.stats.c.engineSoaked ?? 0).toBeLessThanOrEqual(31);
}, 120000);

test("0.71: the engine does not soak cells out of hose range", () => {
  const s = engineBattle(), u = placeEngine(s); s.startBattle(); s.devClearInfected();
  const far = burnable(s, u.x, u.y, C.ENGINE_RANGE_M / C.CELL_M + 12, 1);
  s.lightFire(Int32Array.of(far), 60, "napalm", -1);
  for (let i = 0; i < ticks(5); i++) s.step();
  expect(s.fire.t[far]).toBeGreaterThan(0);
  expect(s.fire.wet[far]).toBe(0);
}, 120000);

test("0.71: a wet order soaks unburned cells ahead of a fire; a fire in range takes over", () => {
  const s = engineBattle(), u = placeEngine(s); s.startBattle(); s.devClearInfected();
  const t = burnable(s, u.x, u.y, 12, 1), tx = t % s.w, ty = (t / s.w) | 0;
  expect(s.issue(u, { k: "wet", x: tx, y: ty }, false)).toBeNull();
  for (let i = 0; i < ticks(3); i++) s.step();
  expect(s.fire.wet[t]).toBeGreaterThan(0);
  const f = burnable(s, u.x, u.y, 6, 1);
  s.lightFire(Int32Array.of(f), 60, "napalm", -1);
  for (let i = 0; i < ticks(2); i++) s.step();
  expect(s.fire.t[f]).toBe(0);
  const far = burnable(s, u.x, u.y, C.ENGINE_RANGE_M / C.CELL_M + 12, 1);
  expect(s.issue(u, { k: "wet", x: far % s.w, y: (far / s.w) | 0 }, false)).toBe("Out of reach of the hose.");
}, 120000);

test("0.71: no gun: an engine never fires at infected", () => {
  const s = engineBattle(), u = placeEngine(s); s.startBattle(); s.devClearInfected();
  for (let j = 0; j < 5; j++) { const k = s.n - 1 - j; s.state[k] = INF; s.ax[k] = u.x + 3 + j * 0.3; s.ay[k] = u.y + 0.5; s.hp[k] = 100; }
  for (let i = 0; i < ticks(3); i++) s.step();
  expect(u.kills).toBe(0);
}, 120000);

test("0.71.2: a big fire elsewhere does not change which cells the engine soaks", () => {
  const run = (big: boolean) => {
    const s = engineBattle(), u = edgeEngine(s); s.startBattle(); s.devClearInfected();
    const R = C.ENGINE_RANGE_M / C.CELL_M, near: number[] = [], far: number[] = [];
    for (let i = 0; i < s.inZone.length; i++) {
      if (s.map.tile[i] === WATER || s.map.tile[i] === BUILDING) continue;
      const d = Math.hypot((i % s.w) - u.x, ((i / s.w) | 0) - u.y);
      if (d < R - 3) near.push(i); else if (d > R + 8) far.push(i);
    }
    expect(far.length).toBeGreaterThan(3000);
    const f = s.fire, mark = (cells: number[]) => { for (const c of cells) if (!f.t[c]) { f.t[c] = 200; if (f.n === f.list.length) { const l = new Int32Array(f.n * 2); l.set(f.list); f.list = l; } f.list[f.n++] = c; } };
    const some = near.filter((_, k) => k % 5 === 0); mark(some); if (big) mark(far);
    (s as any).sprayHose(u, C.FIRE_SPREAD_S);
    return near.map(c => f.t[c] + ":" + f.wet[c]).join();
  };
  expect(run(true)).toBe(run(false));
}, 120000);

test("0.71.2: an engine backing off from a crowd stays within its leash of the zone", () => {
  const s = engineBattle(); s.dev.unitDamage = false; const u = edgeEngine(s); s.startBattle(); s.devClearInfected();
  (s as any).navTo = ((o: any) => function (this: any, v: any, goal: number) { if (v === u) goals.push(goal); return o.call(this, v, goal); })((s as any).navTo);
  const goals: number[] = [];
  (s as any).countInf = (x: number, y: number) => (s.engineLeashOk(x | 0, y | 0) ? 20 : 8); // a crowd everywhere, thinner away from the zone: it keeps running, and out there looks better
  for (let i = 0; i < ticks(20); i++) s.step();
  expect(goals.length).toBeGreaterThan(3);
  for (const g of goals) expect(s.engineLeashOk(g % s.w, (g / s.w) | 0)).toBe(true);
}, 120000);
