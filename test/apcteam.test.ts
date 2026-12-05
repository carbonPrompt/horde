// 0.74: an APC's dismount team is a Troops squad tied to its APC: it gets out and back in as needed, and to the
// player the two are one unit (clicking or ordering either directs the APC; the team follows).
import { expect, test } from "bun:test";
import { Sim, INF, DEAD, type Unit } from "../src/sim";
import * as C from "../src/config";

/** A battle with an APC standing on a street outside the zone, deployed and ready. */
function withApc(seed = 42) {
  const s = new Sim(seed, { budget: 70_000_000, civilians: 800 }) as any, cx = s.w >> 1, cy = s.h >> 1;
  expect(s.setZone([[cx - 14, cy - 12], [cx + 14, cy - 12], [cx + 14, cy + 12], [cx - 14, cy + 12]])).toBeNull();
  s.startBattle();
  let cell = -1;
  for (let i = 0; i < s.w * s.h && cell < 0; i++) {
    const x = i % s.w, y = (i / s.w) | 0;
    if (s.inZone[i] === 0 && s.map.tile[i] === 0 && Math.abs(x - cx) < 40 && Math.abs(y - cy) < 40 && Math.abs(x - cx) > 20 && s.canPlace("apc", x, y) === null) cell = i;
  }
  expect(cell).toBeGreaterThan(-1);
  expect(s.place("apc", cell % s.w, (cell / s.w) | 0)).toBeNull();
  for (let i = 0; i < 20 * 25 && !s.units.some((u: Unit) => u.kind === "apc" && !((u.deployT ?? 0) > 0)); i++) s.step();
  const apc: Unit = s.units.find((u: Unit) => u.kind === "apc");
  return { s, apc };
}
const dist = (a: Unit, b: Unit) => Math.hypot(a.x - b.x, a.y - b.y);

test("0.74: an APC's team gets out as Troops near infected", () => {
  const { s, apc } = withApc();
  s.spawnInfected(apc.x + 2, apc.y, 2000, false);
  s.step();
  const team = s.teamOf(apc);
  expect(team).not.toBeNull();
  expect(team.kind).toBe("garrison");
  expect(team.apcTeam).toBe(true);
  expect(team.soldiers.length).toBe(C.SQUAD_GARRISON);
}, 60000);

test("0.74: the team gets back in when the APC is ordered to move", () => {
  const { s, apc } = withApc();
  s.spawnInfected(apc.x + 2, apc.y, 2000, false);
  s.step();
  expect(s.teamOf(apc)).not.toBeNull();
  const x0 = apc.x, y0 = apc.y;
  expect(s.issue(apc, { k: "move", x: apc.x + 12, y: apc.y }, false)).toBeNull();
  let boardedAt = -1, movedBefore = false;
  for (let i = 0; i < 20 * 10; i++) {
    s.step();
    if (s.teamOf(apc) && Math.hypot(apc.x - x0, apc.y - y0) > 1) movedBefore = true;
    if (!s.teamOf(apc) && boardedAt < 0) boardedAt = i;
  }
  expect(boardedAt).toBeGreaterThanOrEqual(0);
  expect(movedBefore).toBe(false); // (the APC waited for its team)
}, 60000);

test("0.74: the team boards after APC_REMOUNT_S with no infected in range", () => {
  expect(C.APC_REMOUNT_S).toBe(8);
  const { s, apc } = withApc(7);
  s.spawnInfected(apc.x + 2, apc.y, 50, false);
  s.step();
  expect(s.teamOf(apc)).not.toBeNull();
  for (let k = 0; k < s.n; k++) if (s.state[k] === INF) { s.state[k] = DEAD; s.hp[k] = 0; } // (the infected die: all quiet)
  let boarded = false;
  for (let i = 0; i < 20 * 20 && !boarded; i++) { s.step(); boarded = !s.teamOf(apc); }
  expect(boarded).toBe(true);
}, 60000);

test("0.74: the team stays within APC_TEAM_LEASH of its APC", () => {
  expect(C.APC_TEAM_LEASH).toBe(10);
  const { s, apc } = withApc();
  for (let j = 0; j < 6; j++) s.spawnInfected(apc.x + 6 + j * 3, apc.y + (j % 3) * 3, 3000, false);
  let far = 0;
  for (let i = 0; i < 20 * 30; i++) { s.step(); const t = s.teamOf(apc); if (t) far = Math.max(far, dist(t, apc)); }
  expect(far).toBeLessThanOrEqual(C.APC_TEAM_LEASH + 1);
}, 60000);

test("0.74: ordering or clicking the team directs its APC", () => {
  const { s, apc } = withApc();
  s.spawnInfected(apc.x + 2, apc.y, 2000, false);
  s.step();
  const team = s.teamOf(apc);
  expect(s.leaderOf(team)).toBe(apc);
  expect(s.leaderOf(apc)).toBe(apc);
  expect(s.issue(team, { k: "move", x: apc.x + 8, y: apc.y }, false)).toBeNull();
  expect(apc.orders?.[0]?.k).toBe("move");
  expect(s.entityAt(team.x + 0.5, team.y + 0.5)?.unit).toBe(apc);
}, 60000);

test("0.74: a snapshot with the team out replays identically", async () => {
  const { pack, unpack } = await import("../src/snapshot");
  const { s, apc } = withApc();
  s.spawnInfected(apc.x + 3, apc.y, 3000, false);
  for (let i = 0; i < 10; i++) s.step();
  expect(s.teamOf(apc)).not.toBeNull();
  const b = (await unpack(await pack("t", "t", s, {}))).sim as any;
  for (let i = 0; i < 20 * 15; i++) { s.step(); b.step(); }
  expect(b.units.map((u: Unit) => [u.kind, u.x, u.y])).toEqual(s.units.map((u: Unit) => [u.kind, u.x, u.y]));
}, 120000);
