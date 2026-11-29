// 0.65: vehicles and squads in the field come home for ammo at AMMO_RTB, stock or not.
import { expect, test } from "bun:test";
import * as C from "../src/config";
import { Sim } from "../src/sim";
import { walkable } from "../src/map";
import { encode, decode } from "../src/snapshot";
import { zone } from "./troopsFixture";

function mkZ(): Sim { const s = new Sim(42, { budget: 400_000_000, difficulty: "medium" } as any); expect(s.setZone(zone(s))).toBeNull(); return s; }
function battle(s: Sim) { s.dev.bites = false; s.dev.waves = false; s.startBattle(); s.devClearInfected(); }
const run = (s: Sim, secs: number, until?: () => boolean) => { for (let t = 0; t < secs; t += C.DT) { s.step(C.DT); if (until?.()) return true; } return false; };
function oneGate(s: Sim) {
  s.closeAllGates();
  let g = -1, bd = Infinity; const cx = s.w / 2, cy = s.h / 4 + 34;
  for (let i = 0; i < s.inZone.length; i++) if (s.inZone[i] === 2) { const d = Math.hypot(i % s.w - cx, ((i / s.w) | 0) - cy); if (d < bd) { bd = d; g = i; } }
  expect(s.toggleGate(g % s.w, (g / s.w) | 0)).toBeNull();
}
/** An outside street cell d cells (Chebyshev) from the nearest wall cell. */
function outsideAt(s: Sim, d: number): [number, number] {
  for (let i = 0; i < s.inZone.length; i++) {
    if (s.inZone[i] !== 0 || !walkable(s.map.tile[i])) continue;
    const x = i % s.w, y = (i / s.w) | 0;
    let best = 99;
    for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) continue;
      if (s.inZone[s.idx(nx, ny)] === 2) best = Math.min(best, Math.max(Math.abs(dx), Math.abs(dy)));
    }
    if (best === d) return [x, y];
  }
  throw new Error("no cell");
}
/** A vehicle of `kind` placed ~d cells out, deployed, with `share` of its magazine on hand and no spares. */
function field(kind: "tank" | "apc", share: number, d = 14) {
  const s = mkZ(); oneGate(s);
  const [ox, oy] = outsideAt(s, d);
  let placed = false;
  for (let r = 0; r < 20 && !placed; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (!placed && s.place(kind, ox + dx, oy + dy) === null) placed = true;
  expect(placed).toBe(true);
  battle(s);
  const u = s.units.find(v => v.kind === kind)!; u.deployT = 0; u.ammo = Math.floor(C.UNITS[kind].ammo * share); u.reserve = 0; u.thinkT = 0;
  return { s, u };
}
const noSupply = (s: Sim) => { s.setAuto(0, false); s.supply[0].vehicle = 0; s.supply[0].small = 0; for (const e of s.engineersOf(0)) e.alive = false; };

test("0.65: AMMO_RTB is 30%", () => { expect(C.AMMO_RTB).toBe(0.3); });

for (const kind of ["tank", "apc"] as const) {
  test(`0.65: a ${kind} at 29% ammo heads for the wall`, () => {
    const { s, u } = field(kind, 0.29);
    expect(run(s, 3, () => u.ai === "supply")).toBe(true);
    expect(u.waitAt).toBeDefined();
  }, 60000);
}

test("0.65: no stock and no engineers: it still comes home and pings needs ammo once", () => {
  const { s, u } = field("tank", 0.2);
  noSupply(s);
  expect(run(s, 3, () => u.ai === "supply")).toBe(true);
  const wait = u.waitAt!;
  run(s, 60, () => u.needsAmmo === true);
  expect(u.needsAmmo).toBe(true);
  expect(Math.hypot(u.x + 0.5 - wait[0] - 0.5, u.y + 0.5 - wait[1] - 0.5)).toBeLessThan(2);
  const pings = () => s.pingLog.filter(p => p.kind === "ammo" && Math.hypot(p.x - u.x, p.y - u.y) < 6).length;
  const n0 = pings();
  expect(n0).toBeGreaterThanOrEqual(1);
  run(s, 30);
  expect(pings()).toBe(n0); // once, not over and over
  expect(u.ai).toBe("supply"); // still waiting at the wall
}, 180000);

test("0.65: stock arrives: the waiting unit is filled and goes back out", () => {
  const { s, u } = field("apc", 0.2, 1);
  s.setAuto(0, false); s.supply[0].vehicle = 0;
  run(s, 30, () => u.needsAmmo === true);
  expect(u.needsAmmo).toBe(true);
  expect(s.buySupply(0, "vehicle", 2)).toBeNull();
  run(s, 200, () => u.ai === "hunt" && !u.needsAmmo);
  expect(u.needsAmmo).toBeFalsy();
  expect(u.ammo).toBe(C.UNITS.apc.ammo);
}, 300000);

test("0.65: snapshot keeps a unit waiting for ammo", () => {
  const { s, u } = field("tank", 0.2);
  noSupply(s);
  run(s, 60, () => u.needsAmmo === true);
  expect(u.needsAmmo).toBe(true);
  const t2 = decode(encode({ sim: s as any }, new Set([s]))).sim as any; Object.setPrototypeOf(t2, Sim.prototype);
  const u2 = t2.units.find((v: any) => v.kind === "tank");
  expect(u2.ai).toBe("supply");
  expect(u2.needsAmmo).toBe(true);
  expect(u2.waitAt).toEqual(u.waitAt);
}, 180000);

test("0.65 review: a player's order sends a unit waiting at the wall for ammo back out", () => {
  const { s, u } = field("tank", 0.2);
  noSupply(s);
  run(s, 60, () => u.needsAmmo === true);
  expect(u.needsAmmo).toBe(true);
  const [ox, oy] = outsideAt(s, 20);
  expect(s.issue(u, { k: "move", x: ox, y: oy }, false)).toBeNull();
  const x0 = u.x, y0 = u.y;
  run(s, 6);
  expect(u.ai).not.toBe("supply");
  expect(u.waitingSupply).toBeFalsy();
  expect(Math.hypot(u.x - x0, u.y - y0)).toBeGreaterThan(2);
}, 180000);
