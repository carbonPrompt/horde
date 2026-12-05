// 0.74 final review fixes: Stop reaches artillery on Sustained Fire, a refusal inside a group is never silent, a dry
// APC team stays aboard until its APC reloads, team kills count for the APC, a sold APC takes its team with it,
// artillery fire orders survive a saved plan, and an old plan's retired buildings and strikes are named.
import { expect, test } from "bun:test";
import { Sim, INF, type Unit } from "../src/sim";
import * as C from "../src/config";
import { commandCard } from "../src/hud";

const zoneOf = (s: Sim, half = 30): [number, number][] => { const cx = s.w / 2, cy = s.h / 4; return [[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]]; };
function setup() {
  const s = new Sim(42, { budget: 900_000_000 } as any) as any;
  expect(s.setZone(zoneOf(s))).toBeNull();
  s.dev.instantDeploy = true;
  return s;
}
function battle(s: any) { s.dev.waves = false; s.dev.bites = false; s.dev.unitDamage = false; s.devRemoveCivilians(0); s.startBattle(); s.outbreak = true; s.devClearInfected(); }
function put(s: any, kind: C.UnitKind, inside: boolean, near?: [number, number]): Unit {
  near ??= inside ? undefined : [s.w / 2 + 45, s.h / 4];
  const cells: number[] = [];
  for (let i = 0; i < s.w * s.h; i++) if ((s.inZone[i] === 1) === inside && (inside || s.inZone[i] === 0)) cells.push(i);
  if (near) cells.sort((a, b) => Math.hypot(a % s.w - near![0], ((a / s.w) | 0) - near![1]) - Math.hypot(b % s.w - near![0], ((b / s.w) | 0) - near![1]));
  for (const i of cells) if (s.canPlace(kind, i % s.w, (i / s.w) | 0) === null) { expect(s.place(kind, i % s.w, (i / s.w) | 0)).toBeNull(); return s.units[s.units.length - 1]; }
  throw new Error("no room for " + kind);
}
function withApc(seed = 42) {
  const s = new Sim(seed, { budget: 70_000_000, civilians: 800 }) as any, cx = s.w >> 1, cy = s.h >> 1;
  expect(s.setZone([[cx - 14, cy - 12], [cx + 14, cy - 12], [cx + 14, cy + 12], [cx - 14, cy + 12]])).toBeNull();
  s.startBattle();
  let cell = -1;
  for (let i = 0; i < s.w * s.h && cell < 0; i++) {
    const x = i % s.w, y = (i / s.w) | 0;
    if (s.inZone[i] === 0 && s.map.tile[i] === 0 && Math.abs(x - cx) < 40 && Math.abs(y - cy) < 40 && Math.abs(x - cx) > 20 && s.canPlace("apc", x, y) === null) cell = i;
  }
  expect(s.place("apc", cell % s.w, (cell / s.w) | 0)).toBeNull();
  for (let i = 0; i < 20 * 25 && !s.units.some((u: Unit) => u.kind === "apc" && !((u.deployT ?? 0) > 0)); i++) s.step();
  return { s, apc: s.units.find((u: Unit) => u.kind === "apc") as Unit };
}

test("0.74 review: the command card offers Stop and Stand by for a Howitzer selected alone", () => {
  const ids = commandCard({ phase: "battle", orderable: [], anySelected: true, armed: null, tool: "pan", fire: true }).map(b => b.id);
  expect(ids).toContain("stop");
  expect(ids).toContain("standby");
});

test("0.74 review: Stop ends a Howitzer's Sustained Fire", () => {
  const s = setup(); const h = put(s, "howitzer", true); battle(s);
  expect(s.issue(h, { k: "fire", x: Math.round(h.x) - 50, y: Math.round(h.y) }, false)).toBeNull();
  expect(h.orders?.[0]?.k).toBe("fire");
  s.stopUnit(h);
  expect(h.orders?.length ?? 0).toBe(0);
  expect(s.fireOrderOf(h)).toBeFalsy();
}, 60000);

test("0.74 review: a Howitzer too close inside a group with a Tank says why in the log", () => {
  const s = setup(); const h = put(s, "howitzer", true); const t = put(s, "tank", false); battle(s);
  const spot = [Math.round(h.x) + 3, Math.round(h.y)]; // inside the Howitzer's minimum range
  const n0 = s.orderLog.length;
  expect(s.issueGroup([h, t], { k: "fire", x: spot[0], y: spot[1] }, false)).toBeNull();
  expect(t.orders?.[0]?.k).toBe("fire");
  expect(s.orderLog.slice(n0).some((m: string) => m.includes("Too close for the"))).toBe(true);
}, 60000);

test("0.74 review: the civilian warning shows once for a group", () => {
  const s = new Sim(42, { budget: 900_000_000 } as any) as any;
  expect(s.setZone(zoneOf(s))).toBeNull(); s.dev.instantDeploy = true;
  const a = put(s, "tank", false), b = put(s, "tank", false, [s.w / 2 + 45, s.h / 4 + 8]);
  s.dev.waves = false; s.startBattle();
  let spot: [number, number] | null = null; // a cell with a civilian on it
  for (let k = 0; k < s.civN && !spot; k++) if (s.state[k] === 0 && Math.hypot(s.ax[k] - a.x, s.ay[k] - a.y) < 14 && s.inZone[s.idx(s.ax[k] | 0, s.ay[k] | 0)] === 0) spot = [s.ax[k] | 0, s.ay[k] | 0];
  expect(spot).not.toBeNull();
  const n0 = s.orderLog.length;
  s.issueGroup([a, b], { k: "fire", x: spot![0], y: spot![1] }, false);
  expect(s.orderLog.slice(n0).filter((m: string) => m.startsWith("Civilians at the target")).length).toBe(1);
}, 60000);

test("0.74 review: a team out of ammo stays aboard (no popping out and back in) until its APC reloads", () => {
  const { s, apc } = withApc();
  s.spawnInfected(apc.x + 2, apc.y, 1e6, false);
  s.step();
  const team = s.teamOf(apc); expect(team).not.toBeNull();
  team.ammo = 0;
  const orig = s.squadFor.bind(s); let outs = 0; s.squadFor = (...a: unknown[]) => { outs++; return orig(...a); }; // (a dismount builds a squad)
  for (let i = 0; i < 20 * 10; i++) s.step();
  s.squadFor = orig;
  expect(outs).toBe(0);
  expect(apc.teamStore!.ammo).toBe(0);
  // the APC's own reload at home refills the team's rounds too
  apc.ai = "reload"; apc.reloadT = 0.01; apc.teamOut = false;
  s.step();
  expect(apc.teamStore!.ammo).toBe(C.APC_TEAM_AMMO);
}, 60000);

test("0.74 review: an APC team's kills count for its APC (no extra Troops in the record)", () => {
  const { s, apc } = withApc();
  for (let round = 0; round < 2; round++) {
    for (let j = 0; j < 6; j++) s.spawnInfected(apc.x + 3 + j * 0.5, apc.y + 1, 50, false);
    for (let i = 0; i < 20 * 20 && !s.teamOf(apc); i++) s.step();
    for (let i = 0; i < 20 * 25; i++) s.step(); // fight, then quiet: it boards
  }
  expect(s.stats.units.filter((r: { kind: string }) => r.kind === "garrison").length).toBe(0);
  const rec = s.stats.units.find((r: { kind: string }) => r.kind === "apc");
  expect(rec).toBeTruthy();
}, 120000);

test("0.74 review: selling an APC with its team out takes the team with it", () => {
  const { s, apc } = withApc();
  s.spawnInfected(apc.x + 2, apc.y, 1e6, false);
  s.step();
  expect(s.teamOf(apc)).not.toBeNull();
  expect(typeof s.sellEntity({ unit: apc })).toBe("number");
  for (let i = 0; i < 20 * 3; i++) s.step();
  expect(s.units.some((u: Unit) => u.kind === "garrison")).toBe(false);
}, 60000);

test("0.74 review: a Howitzer's planned fire order is accepted on plan import; other orders are not", () => {
  const s = setup(); const h = put(s, "howitzer", true);
  expect(s.planOrdersOk(h, [{ k: "fire", x: 10, y: 10 }])).toBe(true);
  expect(s.planOrdersOk(h, [{ k: "move", x: 10, y: 10 }])).toBe(false);
  const t = put(s, "tank", false);
  expect(s.planOrdersOk(t, [{ k: "move", x: 10, y: 10 }, { k: "fire", x: 10, y: 10 }])).toBe(true);
});

test("0.74 review: an old plan's retired buildings and strikes are named", () => {
  expect(C.retiredPlanItems([["police", 1, 1], ["militia", 2, 2], ["budget", 3, 3]], { barrage: 2, airstrike: 1 })).toEqual(["Precinct", "Armory", "Artillery Barrage"]);
  expect(C.retiredPlanItems([["budget", 3, 3]], { airstrike: 1 })).toEqual([]);
});
