// 0.71.4: soldiers on foot route around fire and its heat as people do: burning cells and the cells right beside
// them are closed to their routes and their steps. An order into the fire waits it out. Vehicles drive through.
import { expect, test } from "bun:test";
import * as C from "../src/config";
import { Sim, INF, DEAD } from "../src/sim";
import type { Unit } from "../src/sim";
import { ROAD, PARK } from "../src/map";
import { disc } from "../src/fire";

const ticks = (sec: number) => Math.round(sec * C.TICK_HZ);
function battle(seed = 71) {
  const s = new Sim(seed);
  const cx = s.w / 2, cy = s.h / 4, half = 30;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  s.dev.instantDeploy = true; s.dev.unlimitedMoney = true;
  s.startBattle();
  s.dev.waves = false; s.dev.bites = false; s.dev.fireSpread = false;
  return s;
}
/** A road cell far from the zone with road or park all around it (radius r). */
function openRoad(s: Sim, r: number): [number, number] {
  for (let y = s.h - r - 2; y > r; y--) for (let x = r + 1; x < s.w - r - 1; x++) {
    let ok = true;
    for (let j = -r; j <= r && ok; j++) for (let i = -r; i <= r && ok; i++) { const c = (y + j) * s.w + x + i; if ((s.map.tile[c] !== ROAD && s.map.tile[c] !== PARK) || s.inZone[c]) ok = false; }
    if (ok) return [x, y];
  }
  throw new Error("no open road");
}
const killInf = (s: Sim) => { for (let k = s.civN; k < s.n; k++) if (s.state[k] === INF) s.state[k] = DEAD; };
/** A unit bought at the zone, then set down at (x, y) with its soldiers around it. */
function squadAt(s: Sim, kind: "garrison" | "apc", x: number, y: number): Unit {
  if (kind === "garrison") expect(s.placeFromZone("garrison", 0)).toBeNull();
  else {
    let done = false;
    for (let i = 0; i < s.w * s.h && !done; i++) if (s.inZone[i] === 1 && s.canPlace("apc", i % s.w, (i / s.w) | 0) === null) { expect(s.place("apc", i % s.w, (i / s.w) | 0)).toBeNull(); done = true; }
    expect(done).toBe(true);
  }
  const u = s.units[s.units.length - 1];
  u.x = x; u.y = y; u.post = [x, y]; u.goal = undefined; u.nav = undefined;
  for (const so of u.soldiers ?? []) { so.x = x + 0.5; so.y = y + 0.5; }
  return u;
}
const cellOf = (s: Sim, x: number, y: number) => s.idx(Math.floor(x), Math.floor(y));

test("a squad sent past a fire walks around it: no soldier steps into the fire or right beside it, and it gets there", () => {
  const s = battle(), [x, y] = openRoad(s, 6);
  s.lightFire(disc(s, x + 0.5, y + 0.5, 1.5), 200, "napalm", -1);
  s.step(); s.step(); // (heat is worked out the step after)
  const u = squadAt(s, "garrison", x - 5, y);
  expect(s.issue(u, { k: "move", x: x + 5, y }, false)).toBeNull();
  const hp0 = u.soldiers!.map(so => so.hp);
  let hot = 0, arrived = false;
  for (let i = 0; i < ticks(25) && !arrived; i++) {
    killInf(s); s.step();
    if (s.hotFoot(cellOf(s, u.x + 0.5, u.y + 0.5))) hot++;
    for (const so of u.soldiers!) if (so.alive && s.hotFoot(cellOf(s, so.x, so.y))) hot++;
    arrived = Math.hypot(u.x - (x + 5), u.y - y) < 1.6;
  }
  expect(hot).toBe(0);
  expect(arrived).toBe(true);
  expect(u.soldiers!.map(so => so.hp)).toEqual(hp0); // the heat never touched them
}, 60000);

test("an order into the fire waits outside it (the order is kept) and goes on once the fire is out", () => {
  const s = battle(72), [x, y] = openRoad(s, 6);
  s.lightFire(disc(s, x + 0.5, y + 0.5, 1.5), 8, "napalm", -1); // (road: no fuel, it burns out on its own)
  s.step(); s.step();
  const u = squadAt(s, "garrison", x - 5, y);
  expect(s.issue(u, { k: "move", x, y }, false)).toBeNull();
  let hot = 0;
  for (let i = 0; i < ticks(4); i++) { killInf(s); s.step(); if (s.hotFoot(cellOf(s, u.x + 0.5, u.y + 0.5))) hot++; }
  expect(hot).toBe(0);
  expect(u.orders!.length).toBe(1); // still wants to go: not dropped as "can't get there"
  expect(Math.hypot(u.x - x, u.y - y)).toBeGreaterThan(2);
  for (let i = 0; i < ticks(20) && s.fire.n > 0; i++) { killInf(s); s.step(); }
  expect(s.fire.n).toBe(0);
  let arrived = false;
  for (let i = 0; i < ticks(10) && !arrived; i++) { killInf(s); s.step(); arrived = Math.hypot(u.x - x, u.y - y) < 1.6; }
  expect(arrived).toBe(true);
}, 60000);

test("a squad standing in the heat steps out of it", () => {
  const s = battle(73), [x, y] = openRoad(s, 6);
  s.lightFire(disc(s, x + 0.5, y + 0.5, 1.5), 200, "napalm", -1);
  s.step(); s.step();
  let hx = x; while (!(s.fire.t[s.idx(hx, y)] === 0 && s.fire.heat[s.idx(hx, y)] === 1)) hx++; // (right beside the flames)
  const u = squadAt(s, "garrison", hx, y);
  s.stopUnit(u);
  for (let i = 0; i < ticks(2); i++) { killInf(s); s.step(); }
  expect(s.hotFoot(cellOf(s, u.x + 0.5, u.y + 0.5))).toBe(false);
}, 60000);

test("vehicles still drive straight through: an APC sent past the fire crosses it", () => {
  const s = battle(74), [x, y] = openRoad(s, 6);
  s.lightFire(disc(s, x + 0.5, y + 0.5, 1.5), 200, "napalm", -1);
  s.step(); s.step();
  const u = squadAt(s, "apc", x - 5, y);
  expect(s.footUnit(u)).toBe(false);
  expect(s.issue(u, { k: "move", x: x + 5, y }, false)).toBeNull();
  let hot = 0;
  for (let i = 0; i < ticks(10); i++) { killInf(s); s.step(); if (s.hotFoot(cellOf(s, u.x + 0.5, u.y + 0.5))) hot++; }
  expect(hot).toBeGreaterThan(0);
}, 60000);
