// 0.66: the big strikes' caps doubled; after Keep fighting no per-battle caps at all.
import { expect, test } from "bun:test";
import * as C from "../src/config";
import { Sim } from "../src/sim";
import { encode, decode } from "../src/snapshot";
import { zone, zoneRoof } from "./troopsFixture";

function mkZ(): Sim { const s = new Sim(42, { budget: 400_000_000, difficulty: "medium" } as any); expect(s.setZone(zone(s))).toBeNull(); return s; }

test("0.66: big strike caps doubled", () => {
  expect(C.ABILITIES.moab.max).toBe(2);
  expect(C.ABILITIES.tomahawk.max).toBe(8);
  expect(C.ABILITIES.cluster.max).toBe(8);
  expect(C.ABILITIES.nuke.max).toBe(2);
});

test("0.66: buying past the cap is refused, then allowed after Keep fighting", () => {
  const s = mkZ();
  expect(s.buyAbility("moab")).toBeNull();
  expect(s.buyAbility("moab")).toBeNull();
  expect(s.buyAbility("moab")).toMatch(/Only 2/);
  s.dev.waves = false; s.startBattle();
  expect(s.buyAbility("moab")).toMatch(/Only 2/);
  s.markKeepFighting();
  expect(s.keepFighting).toBe(true);
  expect(s.buyAbility("moab")).toBeNull();
  expect(s.charges.moab).toBe(3);
});

test("0.66: atCap: bought to the cap with nothing left, until Keep fighting", () => {
  const s = mkZ();
  expect(s.atCap("moab")).toBe(false);
  s.buyAbility("moab"); s.buyAbility("moab");
  expect(s.atCap("moab")).toBe(false); // still has charges to fire
  s.charges.moab = 0;
  expect(s.atCap("moab")).toBe(true);
  expect(s.atCap("tank")).toBe(false);
  s.dev.waves = false; s.startBattle(); s.markKeepFighting();
  expect(s.atCap("moab")).toBe(false);
});

test("0.66: Repair Yard cap is off after Keep fighting (0.74: was the Armory)", () => {
  const s = mkZ();
  let placed = 0, skip = 0, refused = "";
  while (placed < C.REPAIR_MAX && skip < 4000) { const [x, y] = zoneRoof(s, skip); skip += 7; if (s.placeSupport("repair", x, y) === null) placed++; }
  expect(placed).toBe(C.REPAIR_MAX);
  expect(s.atCap("repair")).toBe(true);
  for (; skip < 4000; skip += 7) { const [x, y] = zoneRoof(s, skip); const e = s.placeSupport("repair", x, y); if (e && /Only/.test(e)) { refused = e; break; } }
  expect(refused).toMatch(/Only/);
  s.dev.waves = false; s.startBattle(); s.markKeepFighting();
  expect(s.atCap("repair")).toBe(false);
  let more = false;
  for (; skip < 4000 && !more; skip += 7) { const [x, y] = zoneRoof(s, skip); if (s.placeSupport("repair", x, y) === null) more = true; }
  expect(more).toBe(true);
}, 60000);

test("0.66: snapshot keeps Keep fighting (caps stay off)", () => {
  const s = mkZ();
  s.dev.waves = false; s.startBattle(); s.markKeepFighting();
  const t2 = decode(encode({ sim: s as any }, new Set([s]))).sim as any; Object.setPrototypeOf(t2, Sim.prototype);
  expect(t2.keepFighting).toBe(true);
  expect(t2.noLimits).toBe(true);
});
