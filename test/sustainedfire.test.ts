// 0.74: Sustained Fire: a unit order to keep firing on a spot. Artillery shells it whether or not anything is
// there; Tanks, APCs and squads move into range and sight and shoot infected inside SF_RADIUS of it (self-defence
// first). It runs until another order, Stop, or the reload point (artillery: until magazine and reserve are empty).
import { expect, test } from "bun:test";
import { Sim, INF, DEAD, CIV, type Unit } from "../src/sim";
import { BUILDING, WATER } from "../src/map";
import * as C from "../src/config";
import { cleanOrders } from "../src/orders";

const zoneOf = (s: Sim, half = 30): [number, number][] => { const cx = s.w / 2, cy = s.h / 4; return [[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]]; };
function setup(seed = 42, civilians = true) {
  const s = new Sim(seed, { budget: 900_000_000 } as any) as any;
  expect(s.setZone(zoneOf(s))).toBeNull();
  s.dev.instantDeploy = true;
  return s;
}
function battle(s: any, civilians = false) {
  s.dev.waves = false; s.dev.bites = false; s.dev.unitDamage = false;
  if (!civilians) s.devRemoveCivilians(0);
  s.startBattle(); s.outbreak = true; s.devClearInfected();
}
/** Place `kind` at the first cell that takes it, inside the zone or outside it. */
function put(s: any, kind: C.UnitKind, inside: boolean, near?: [number, number]): Unit {
  near ??= inside ? undefined : [s.w / 2 + 45, s.h / 4]; // outside: on a street just east of the zone
  const cells: number[] = [];
  for (let i = 0; i < s.w * s.h; i++) if ((s.inZone[i] === 1) === inside && (inside || s.inZone[i] === 0)) cells.push(i);
  if (near) cells.sort((a, b) => Math.hypot(a % s.w - near[0], ((a / s.w) | 0) - near[1]) - Math.hypot(b % s.w - near[0], ((b / s.w) | 0) - near[1]));
  for (const i of cells) if (s.canPlace(kind, i % s.w, (i / s.w) | 0) === null) { expect(s.place(kind, i % s.w, (i / s.w) | 0)).toBeNull(); return s.units[s.units.length - 1]; }
  throw new Error("no room for " + kind);
}
/** A street cell about `d` cells from (x, y), away from the zone. */
function streetAt(s: any, x: number, y: number, d: number): [number, number] {
  let best: [number, number] | null = null, bs = Infinity;
  for (let i = 0; i < s.w * s.h; i++) {
    if (s.map.tile[i] !== 0 || s.inZone[i] !== 0) continue;
    const cx = i % s.w, cy = (i / s.w) | 0, e = Math.abs(Math.hypot(cx - x, cy - y) - d) + (s.distToZone(cx, cy) < 25 ? 1000 : 0);
    if (e < bs) { bs = e; best = [cx, cy]; }
  }
  return best!;
}
function pin(s: any, pts: [number, number][]) {
  const ks: number[] = [];
  for (const [x, y] of pts) {
    expect(s.spawnInfected(x + 0.5, y + 0.5, 1e9, false)).toBe(true);
    for (let k = s.civN; k < s.n; k++) if (s.state[k] === INF && s.ax[k] === x + 0.5 && s.ay[k] === y + 0.5 && !ks.includes(k)) { ks.push(k); break; }
  }
  expect(ks.length).toBe(pts.length);
  return () => { for (let j = 0; j < ks.length; j++) { s.ax[ks[j]] = pts[j][0] + 0.5; s.ay[ks[j]] = pts[j][1] + 0.5; s.state[ks[j]] = INF; s.hp[ks[j]] = 1e9; } };
}
const run = (s: any, secs: number, each?: () => void) => { for (let t = 0; t < secs * C.TICK_HZ; t++) { s.step(); each?.(); } };
/** Every new shot of unit u: where it was aimed and where u stood. */
function shotsOf(s: any, u: Unit) { const log: { x: number; y: number; ux: number; uy: number }[] = []; let last = u.shotT; return { log, tick: () => { if (u.shotT !== last && u.shotT >= 0) { log.push({ x: u.shotX, y: u.shotY, ux: u.x, uy: u.y }); last = u.shotT; } } }; }

test("0.74: a Howitzer shells an empty spot until its ammo and reserve are gone", () => {
  const s = setup(); const h = put(s, "howitzer", true); battle(s);
  const spot = streetAt(s, h.x, h.y, 60);
  h.ammo = 3; h.reserve = 1;
  for (const z of s.supply) { z.crew.length = 0; z.auto = false; } // (no engineers, no auto-restock: its own rounds are all it fires)
  expect(s.issue(h, { k: "fire", x: spot[0], y: spot[1] }, false)).toBeNull();
  const land: number[] = [];
  run(s, 140, () => { for (const b of s.blasts) if (b.t === s.time && b.color === C.UNITS.howitzer.color) land.push(Math.hypot(b.x - spot[0] - 0.5, b.y - spot[1] - 0.5)); });
  expect(land.length).toBe(4);
  for (const d of land) expect(d).toBeLessThanOrEqual(C.UNITS.howitzer.splash! * C.SF_ART_SCATTER_MUL + 0.01);
  expect(h.ammo + (h.reserve ?? 0)).toBe(0);
  expect(h.orders?.length ?? 0).toBe(0);
}, 120000);

test("0.74: out of range and too close are refused with a reason", () => {
  const s = setup(); const h = put(s, "howitzer", true); battle(s);
  const near = [h.x + 10, h.y] as const, far = [Math.min(s.w - 1, h.x + 140), h.y] as const;
  expect(s.issue(h, { k: "fire", x: near[0], y: near[1] }, false)).toBe("Too close for the Howitzer.");
  expect(s.issue(h, { k: "fire", x: far[0], y: far[1] }, false)).toBe("Out of range for the Howitzer.");
  expect(s.issue(h, { k: "move", x: h.x + 30, y: h.y }, false)).toBe("This unit can't take orders.");
  expect(h.orders?.length ?? 0).toBe(0);
});

test("0.74: a Tank drives into range and sight, then fires only at infected in the circle", () => {
  const s = setup(); const t = put(s, "tank", false); battle(s);
  const spot = streetAt(s, t.x, t.y, 45);
  const ring = [[spot[0] + 3, spot[1]], [spot[0], spot[1] + 3], [spot[0] - 3, spot[1]]] as [number, number][];
  const outside = [[spot[0] + C.SF_RADIUS + 5, spot[1]], [spot[0], spot[1] - C.SF_RADIUS - 5]] as [number, number][];
  const keep = pin(s, [...ring, ...outside]);
  expect(s.issue(t, { k: "fire", x: spot[0], y: spot[1] }, false)).toBeNull();
  const sh = shotsOf(s, t);
  run(s, 60, () => { keep(); sh.tick(); });
  expect(Math.hypot(t.x - spot[0], t.y - spot[1])).toBeLessThanOrEqual(t.range + 0.5);
  expect(sh.log.length).toBeGreaterThan(0);
  for (const p of sh.log) expect(Math.hypot(p.x - spot[0] - 0.5, p.y - spot[1] - 0.5) <= C.SF_RADIUS + 0.01 || Math.hypot(p.x - p.ux - 0.5, p.y - p.uy - 0.5) <= C.SF_SELF + 0.01).toBe(true);
  expect(t.orders?.[0]?.k).toBe("fire"); // still on it
}, 120000);

test("0.74: self-defence: an infected within SF_SELF of the unit is shot first", () => {
  const s = setup(); const t = put(s, "tank", false); battle(s);
  const spot = streetAt(s, t.x, t.y, 10);
  // just off the tank's footprint, within SF_SELF of where it aims from (its corner cell, as all targeting does)
  const side = ([[0, -2], [-2, 0], [-2, -2], [-1, -3]] as [number, number][]).map(([dx, dy]) => [t.x + dx, t.y + dy] as [number, number]).find(([x, y]) => s.map.tile[s.idx(x, y)] !== WATER)!;
  const keep = pin(s, [[spot[0], spot[1]], side]);
  t.ammo = 1000;
  expect(s.issue(t, { k: "fire", x: spot[0], y: spot[1] }, false)).toBeNull();
  const sh = shotsOf(s, t);
  run(s, 2, () => { keep(); sh.tick(); });
  expect(sh.log.length).toBeGreaterThan(0);
  expect(Math.hypot(sh.log[0].x - sh.log[0].ux - 0.5, sh.log[0].y - sh.log[0].uy - 0.5)).toBeLessThanOrEqual(C.SF_SELF + 0.01);
}, 60000);

test("0.74: a Tank ends the order at the reload point and heads home", () => {
  const s = setup(); const t = put(s, "tank", false); battle(s);
  const spot = streetAt(s, t.x, t.y, 8);
  const keep = pin(s, [[spot[0], spot[1]], [spot[0] + 1, spot[1]]]);
  const cut = C.UNITS.tank.ammo * C.AMMO_RTB;
  t.reserve = 0; t.ammo = Math.ceil(cut) + 3;
  expect(s.issue(t, { k: "fire", x: spot[0], y: spot[1] }, false)).toBeNull();
  run(s, 20, keep);
  expect(t.orders?.length ?? 0).toBe(0);
  expect(t.ai).toBe("supply");
}, 60000);

test("0.74: Shift queues fire after a move", () => {
  const s = setup(); const t = put(s, "tank", false); battle(s);
  const a = streetAt(s, t.x, t.y, 12), b = streetAt(s, t.x, t.y, 30);
  expect(s.issue(t, { k: "move", x: a[0], y: a[1] }, false)).toBeNull();
  expect(s.issue(t, { k: "fire", x: b[0], y: b[1] }, true)).toBeNull();
  expect(t.orders!.map(o => o.k)).toEqual(["move", "fire"]);
});

test("0.74: issueGroup with a mixed group gives fire to the eligible ones and one message for the rest", () => {
  const s = setup(); const h = put(s, "howitzer", true), t = put(s, "tank", false), fe = put(s, "fireengine", true); battle(s);
  const spot = streetAt(s, h.x, h.y, 50);
  s.orderLog.length = 0;
  expect(s.issueGroup([h, t, fe], { k: "fire", x: spot[0], y: spot[1] }, false)).toBeNull();
  expect(h.orders?.[0]).toEqual({ k: "fire", x: spot[0], y: spot[1] });
  expect(t.orders?.[0]).toEqual({ k: "fire", x: spot[0], y: spot[1] }); // the same spot, no spreading
  expect(fe.orders?.length ?? 0).toBe(0);
  expect(s.orderLog.filter((m: string) => /can't fire on a spot/.test(m)).length).toBe(1);
  expect(s.issueGroup([fe], { k: "fire", x: spot[0], y: spot[1] }, false)).toBe("This unit can't fire on a spot.");
});

test("0.74: an APC on fire puts its team on the same circle", () => {
  const s = setup(); const apc = put(s, "apc", false); battle(s);
  const spot = streetAt(s, apc.x, apc.y, 6);
  const keep = pin(s, [[spot[0], spot[1]], [spot[0] + 1, spot[1] + 1]]);
  expect(s.issue(apc, { k: "fire", x: spot[0], y: spot[1] }, false)).toBeNull();
  let team: Unit | null = null;
  run(s, 15, () => { keep(); team ??= s.teamOf(apc); });
  expect(team).not.toBeNull();
  expect(s.fireOrderOf(team!)).toEqual(apc.orders![0]);
}, 60000);

test("0.74: a Howitzer's kills under Sustained Fire are counted", () => {
  const s = setup(); const h = put(s, "howitzer", true); battle(s);
  const spot = streetAt(s, h.x, h.y, 50);
  for (let j = 0; j < 60; j++) s.spawnInfected(spot[0] + (j % 8) - 4 + 0.5, spot[1] + ((j / 8) | 0) - 4 + 0.5, 50, false);
  expect(s.issue(h, { k: "fire", x: spot[0], y: spot[1] }, false)).toBeNull();
  run(s, 40);
  expect(s.sfKills).toBeGreaterThan(0);
  expect(h.sfKills).toBe(s.sfKills);
}, 120000);

test("0.74: civilians in the circle put the warning in orderLog", () => {
  const s = setup(); const h = put(s, "howitzer", true); battle(s, true);
  let spot: [number, number] | null = null;
  for (let k = 0; k < s.civN && !spot; k++) if (s.state[k] === CIV) { const x = Math.floor(s.ax[k]), y = Math.floor(s.ay[k]), d = Math.hypot(x - h.x, y - h.y); if (d > 30 && d < 120 && !s.strikeBlocked(x, y, 4)) spot = [x, y]; }
  expect(spot).not.toBeNull();
  s.orderLog.length = 0;
  expect(s.issue(h, { k: "fire", x: spot![0], y: spot![1] }, false)).toBeNull();
  expect(s.orderLog).toContain("Civilians at the target: they will be hit.");
});

test("0.74: a fortified Troops squad fires from its roof when the spot is in range and sight, and is refused otherwise", () => {
  const s = setup();
  let roof: [number, number] | null = null;
  for (let i = 0; i < s.w * s.h && !roof; i++) if (s.inZone[i] === 1 && s.map.tile[i] === BUILDING) roof = [i % s.w, (i / s.w) | 0];
  const g = put(s, "garrison", true, roof!);
  expect(s.issue(g, { k: "fortify", x: roof![0], y: roof![1] }, false)).toBeNull();
  expect(g.fort).toBe("up");
  battle(s);
  let inRange: [number, number] | null = null;
  for (let d = 4; d < g.range && !inRange; d++) for (let a = 0; a < 16 && !inRange; a++) {
    const x = Math.round(g.x + Math.cos(a * 0.39) * d), y = Math.round(g.y + Math.sin(a * 0.39) * d);
    if (s.map.tile[s.idx(x, y)] === 0 && s.canSee(g, x, y)) inRange = [x, y];
  }
  expect(inRange).not.toBeNull();
  expect(s.issue(g, { k: "fire", x: inRange![0], y: inRange![1] }, false)).toBeNull();
  expect(g.fort).toBe("up");
  expect(s.issue(g, { k: "fire", x: Math.round(g.x + g.range + 20), y: Math.round(g.y) }, false)).toBe("Out of range for the Troops.");
  expect(g.fort).toBe("up");
});

test("0.74: a Howitzer on Sustained Fire sometimes starts fires (was the Barrage test)", () => {
  let lit = 0;
  for (let seed = 70; seed < 74 && lit === 0; seed++) {
    const s = setup(seed); const h = put(s, "howitzer", true), more = [put(s, "howitzer", true), put(s, "howitzer", true)]; battle(s); // (6% a round: three guns)
    let spot: [number, number] | null = null;
    const deep = (x: number, y: number) => { for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (s.map.tile[s.idx(x + i, y + j)] !== BUILDING) return false; return true; };
    for (let i = 0; i < s.w * s.h && !spot; i++) { const x = i % s.w, y = (i / s.w) | 0, d = Math.hypot(x - h.x, y - h.y); if (x > 5 && y > 5 && x < s.w - 5 && y < s.h - 5 && d > 40 && d < 120 && deep(x, y) && !s.strikeBlocked(x, y, 8)) spot = [x, y]; }
    expect(s.issueGroup([h, ...more], { k: "fire", x: spot![0], y: spot![1] }, false)).toBeNull();
    run(s, 200);
    lit += s.fire.lit;
  }
  expect(lit).toBeGreaterThan(0);
}, 240000);

test("0.74: sustained fire replays identically from a snapshot", async () => {
  const { pack, unpack } = await import("../src/snapshot");
  const s = setup(); const h = put(s, "howitzer", true), t = put(s, "tank", false); s.dev.instantDeploy = true; s.startBattle();
  const spot = streetAt(s, h.x, h.y, 50);
  expect(s.issueGroup([h, t], { k: "fire", x: spot[0], y: spot[1] }, false)).toBeNull();
  run(s, 30);
  const b = (await unpack(await pack("t", "t", s, {}))).sim as any;
  for (let i = 0; i < 20 * 30; i++) { s.step(); b.step(); }
  expect(b.units.map((u: Unit) => [u.kind, u.x, u.y, u.ammo, u.orders?.map(o => o.k)])).toEqual(s.units.map((u: Unit) => [u.kind, u.x, u.y, u.ammo, u.orders?.map(o => o.k)]));
  expect(b.kills).toBe(s.kills);
}, 180000);

test("0.74: a saved plan keeps fire orders", () => {
  expect(cleanOrders([{ k: "fire", x: 10, y: 20 }])).toEqual([{ k: "fire", x: 10, y: 20 }]);
  expect(cleanOrders([{ k: "move", x: 1, y: 2 }, { k: "fire", x: 10, y: 20 }])).toEqual([{ k: "move", x: 1, y: 2 }, { k: "fire", x: 10, y: 20 }]);
});

test("0.74: a Tank ordered onto a building beside a street takes the order and shoots on the street next to it", () => {
  const s = setup(); const t = put(s, "tank", false); battle(s);
  // a building cell next to a street, about 10 cells from the tank
  let spot: [number, number] | null = null, st: [number, number] | null = null;
  for (let i = 0; i < s.w * s.h && !spot; i++) {
    const x = i % s.w, y = (i / s.w) | 0;
    if (s.map.tile[i] !== BUILDING || s.inZone[i] !== 0 || Math.abs(Math.hypot(x - t.x, y - t.y) - 10) > 1.5) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (s.map.tile[s.idx(x + dx, y + dy)] === 0 && s.distToZone(x + dx, y + dy) > 4) { spot = [x, y]; st = [x + dx, y + dy]; break; }
  }
  expect(spot).not.toBeNull();
  const keep = pin(s, [st!]);
  expect(s.issue(t, { k: "fire", x: spot![0], y: spot![1] }, false)).toBeNull();
  const sh = shotsOf(s, t);
  run(s, 15, () => { keep(); sh.tick(); });
  expect(t.orders?.[0]?.k).toBe("fire"); // (kept: not "can't get in range")
  expect(sh.log.length).toBeGreaterThan(0);
}, 60000);
