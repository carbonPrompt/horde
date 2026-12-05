// 0.74: the wall guards stay unseen and take no orders, but every shot is a small-arms round from their zone's stock.
import { expect, test } from "bun:test";
import { Sim } from "../src/sim";
import { inventoryHtml, type InvZone } from "../src/inventory";

/** A battle where the zone's guards see infected pressing on the wall. */
function guardBattle(small: number) {
  const s = new Sim(42, { budget: 900_000_000 } as any) as any; const cx = s.w / 2, cy = s.h / 4;
  s.setZone([[cx - 30, cy - 30], [cx + 30, cy - 30], [cx + 30, cy + 30], [cx - 30, cy + 30]]);
  s.dev.waves = false; s.dev.bites = false; s.devRemoveCivilians(0); s.startBattle(); s.outbreak = true; s.devClearInfected();
  for (const z of s.supply) { z.crew.length = 0; z.auto = false; z.small = small; }
  for (let j = 0; j < 40; j++) s.spawnInfected(cx + 34 + (j % 4), cy - 10 + j * 0.5, 1e6, false);
  return s;
}

test("0.74: each guard shot uses a small-arms round from its zone", () => {
  const s = guardBattle(5000);
  const before = s.supply[0].small, shots0 = s.shots.length;
  let guardShots = 0, last = 0;
  for (let t = 0; t < 10 * 20; t++) { s.step(); for (let i = last; i < s.shots.length; i++) guardShots++; last = s.shots.length; }
  expect(guardShots).toBeGreaterThan(0);
  expect(s.supply[0].small).toBeLessThan(before);
  expect(before - s.supply[0].small).toBe(s.guardRounds);
});

test("0.74: guards go silent at 0 and resume after a refill", () => {
  const s = guardBattle(3);
  for (let t = 0; t < 10 * 20; t++) s.step();
  expect(s.supply[0].small).toBe(0);
  expect(s.guardsDry(0)).toBe(true);
  const r0 = s.guardRounds;
  for (let t = 0; t < 5 * 20; t++) s.step();
  expect(s.guardRounds).toBe(r0); // silent
  s.supply[0].small = 500;
  for (let t = 0; t < 5 * 20; t++) s.step();
  expect(s.guardRounds).toBeGreaterThan(r0);
  expect(s.guardsDry(0)).toBe(false);
});

test("0.74: the HUD warns when a zone's guards are dry", () => {
  const s = guardBattle(2);
  for (let t = 0; t < 10 * 20; t++) s.step();
  expect(s.pingLog.some((p: { kind: string }) => p.kind === "ammo")).toBe(true);
  const z: InvZone = { name: "Safe zone", small: 0, vehicle: 0, capSmall: 100, capVehicle: 100, rateSmall: 0, rateVehicle: 0, auto: false, prio: "ammo",
    engineers: 0, depot: 0, engineerPrice: 1, inbound: [], waiting: [], waitingMoney: false, batteries: [], guardsDry: true };
  expect(inventoryHtml([z], 0, 0, "battle")).toContain("Wall guards are out of rounds");
  expect(inventoryHtml([{ ...z, guardsDry: false }], 0, 0, "battle")).not.toContain("Wall guards are out of rounds");
});
