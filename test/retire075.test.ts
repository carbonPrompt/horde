// 0.75: the Tomahawk is retired; the Fire Engine moves to Units and the two water drops to Actions; the Fuel Tank tool
// is folded into Fire Charge (one Actions item plants and lights charges and, in battle, sets off fuel tanks).
import { expect, test } from "bun:test";
import { Sim } from "../src/sim";
import * as C from "../src/config";
import { MENU_ITEMS, presetDefaults, ACTIONS } from "../src/keymap";
import { cleanQuickbar } from "../src/quickbar";
import { ACHIEVEMENTS } from "../src/achievements";
import { UNLOCK_XP } from "../src/progress";

test("0.75: menus: Fire Engine in Units, MAFFS and Bucket in Actions, no Tomahawk or Fuel Tank anywhere", () => {
  expect(MENU_ITEMS.units).toContain("fireengine");
  expect(MENU_ITEMS.actions).toEqual(expect.arrayContaining(["maffs", "bucket", "firecharge"]));
  expect(MENU_ITEMS.support).toEqual(["evac", "budget", "repair", "radio", "supply", "command"]);
  const all = [...MENU_ITEMS.units, ...MENU_ITEMS.actions, ...MENU_ITEMS.support];
  for (const gone of ["tomahawk", "depot"]) expect(all).not.toContain(gone);
  for (const id of ["build.tomahawk", "build.depot"]) expect(ACTIONS.some(a => a.id === id)).toBe(false);
  const g = presetDefaults("grid"), w = presetDefaults("wasd");
  expect([g["build.fireengine"], g["build.bucket"], g["build.maffs"], g["build.firecharge"]]).toEqual(["w", "t", "a", "v"]);
  expect([w["build.fireengine"], w["build.bucket"], w["build.maffs"], w["build.firecharge"], w["build.a10"]]).toEqual(["f", "t", "l", "i", "h"]);
});

test("0.75: an old plan's or replay's Tomahawk is refused by name and costs nothing", () => {
  const s = new Sim(42, { budget: 70_000_000, civilians: 300 }) as any, cx = s.w >> 1, cy = s.h >> 1;
  expect(s.setZone([[cx - 14, cy - 12], [cx + 14, cy - 12], [cx + 14, cy + 12], [cx - 14, cy + 12]])).toBeNull();
  const before = s.remaining();
  expect(s.buyAbility("tomahawk")).toBe("The Tomahawk has been retired.");
  expect(s.remaining()).toBe(before);
  s.startBattle();
  expect(s.useAbility("tomahawk", cx + 40, cy)).toBe("The Tomahawk has been retired.");
  expect(C.retiredPlanItems([], { tomahawk: 2 })).toEqual(["Tomahawk"]);
  expect((C.ABILITIES as Record<string, unknown>).tomahawk).toBeUndefined();
  expect(C.STRIKE_NAMES.tomahawk).toBe("Tomahawk"); // old records keep the name
  expect("tomahawk" in UNLOCK_XP).toBe(false);
});

test("0.75: Deep Strike is gone; Ground Pounder still allows an old record's Tomahawk", () => {
  expect(ACHIEVEMENTS.some(a => a.id === "strike_tomahawk")).toBe(false);
  expect(ACHIEVEMENTS.find(a => a.id === "ground_pounder")!.how).not.toContain("Tomahawk");
});

test("0.75: Boston lends the Battleship", async () => {
  const cat = await import("../src/realcity/catalogue");
  expect(cat.CATALOGUE.find(c => c.id === "boston")!.trial).toBe("battleship");
  expect(JSON.stringify(cat)).not.toContain('"trial":"tomahawk"');
});

test("0.75: a quick-bar slot that held the Fuel Tank holds Fire Charge (once)", () => {
  const known = (t: string) => ["firecharge", "c4", "maffs"].includes(t);
  expect(cleanQuickbar(["depot", "c4", null, "tomahawk", null], known)).toEqual(["firecharge", "c4", null, null, null]);
  expect(cleanQuickbar(["firecharge", "depot", "maffs"], known)).toEqual(["firecharge", null, "maffs", null, null]);
});
