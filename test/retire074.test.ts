// 0.74: Barrage, the Armory (and its Militia) and the Precinct (and its Police) are retired. Sustained Fire does the
// Barrage's job; Troops handle trouble inside the zone; an APC's team is Troops.
import { expect, test } from "bun:test";
import { Sim } from "../src/sim";
import * as C from "../src/config";
import { MENU_ITEMS, presetDefaults } from "../src/keymap";

const KEYS_073: Record<string, Record<string, string | null>> = {"grid":{"build.garrison":"q","build.mortar":"a","build.howitzer":"s","build.apc":"r","build.tank":"t","build.gunboat":"f","build.battleship":"g","build.apache":"z","build.reaper":"v","build.gunship":"b","build.airstrike":"q","build.a10":"w","build.firebomb":"e","build.cluster":"r","build.tomahawk":"a","build.moab":"s","build.nuke":"d","build.para":"f","build.c4":"g","build.supply_drop":"x","build.depot":"v","build.firecharge":"b","build.evac":"q","build.budget":"a","build.repair":"e","build.radio":"r","build.supply":"t","build.command":"w","build.fireengine":"f","build.maffs":"g","build.bucket":"b"},"wasd":{"build.garrison":"t","build.mortar":"r","build.howitzer":"h","build.apc":"p","build.tank":"k","build.gunboat":"o","build.battleship":"l","build.apache":"c","build.reaper":"e","build.gunship":"g","build.airstrike":"r","build.a10":"h","build.firebomb":"f","build.cluster":"c","build.tomahawk":"t","build.moab":"o","build.nuke":"n","build.para":"p","build.c4":"x","build.supply_drop":"u","build.depot":"l","build.firecharge":"i","build.evac":"e","build.budget":"g","build.repair":"r","build.radio":"i","build.supply":"u","build.command":"c","build.fireengine":"f","build.maffs":"l","build.bucket":"h"}};

test("0.74: Barrage, Armory and Precinct are gone from the menus, keys unchanged", () => {
  const all = [...MENU_ITEMS.units, ...MENU_ITEMS.actions, ...MENU_ITEMS.support];
  for (const gone of ["barrage", "police", "militia"]) expect(all).not.toContain(gone);
  for (const p of ["grid", "wasd"] as const) {
    const b = presetDefaults(p);
    const moved075 = new Set(["build.tomahawk", "build.depot", "build.firecharge", "build.fireengine", "build.maffs", "build.bucket"]); // 0.75 moved or retired these on purpose
    for (const [id, key] of Object.entries(KEYS_073[p])) if (!moved075.has(id)) expect([id, b[id]]).toEqual([id, key]);
    for (const id of Object.keys(b)) expect(/build\.(barrage|police|militia)$/.test(id)).toBe(false);
  }
});

test("0.74: an old plan's Precinct, Armory, Police, Militia or Barrage is refused by name and costs nothing", () => {
  const s = new Sim(42, { budget: 70_000_000, civilians: 300 }) as any, cx = s.w >> 1, cy = s.h >> 1;
  expect(s.setZone([[cx - 14, cy - 12], [cx + 14, cy - 12], [cx + 14, cy + 12], [cx - 14, cy + 12]])).toBeNull();
  const before = s.remaining();
  expect(s.placeSupport("police", cx, cy)).toBe("The Precinct has been retired.");
  expect(s.placeSupport("militia", cx, cy)).toBe("The Armory has been retired.");
  expect(s.place("police", cx, cy)).toBe("The Police has been retired.");
  expect(s.place("militia", cx, cy)).toBe("The Militia has been retired.");
  expect(s.buyAbility("barrage")).toBe("The Artillery Barrage has been retired.");
  expect(s.remaining()).toBe(before);
  expect(s.supports.length).toBe(0);
});

test("0.74: records and stats show retired names", () => {
  expect(C.RETIRED_UNITS.police).toBe("Police");
  expect(C.RETIRED_UNITS.militia).toBe("Militia");
  expect(C.STRIKE_NAMES.barrage).toBe("Artillery Barrage");
  expect(C.RETIRED_NAMES).toEqual({ barrage: "Artillery Barrage", militia: "Armory", police: "Precinct", tomahawk: "Tomahawk" }); // 0.75: + tomahawk
  expect((C.ABILITIES as Record<string, unknown>).barrage).toBeUndefined();
  expect((C.SUPPORTS as Record<string, unknown>).police).toBeUndefined();
  expect((C.UNITS as Record<string, unknown>).militia).toBeUndefined();
});

test("0.74: the real-city trial that was the Precinct is the Howitzer", async () => {
  const cat = await import("../src/realcity/catalogue");
  expect(cat.CATALOGUE.find(c => c.id === "paris")!.trial).toBe("howitzer");
  const src = await Bun.file(new URL("../src/realcity/catalogue.ts", import.meta.url)).text();
  expect(src).not.toContain('trial: "police"');
  expect(JSON.stringify(cat)).not.toContain('"trial":"police"');
});

test("0.74: armed civilians' shots use the Troops look", () => {
  const s = new Sim(42, { budget: 70_000_000 }) as any;
  s.setZone([[(s.w >> 1) - 14, (s.h >> 1) - 12], [(s.w >> 1) + 14, (s.h >> 1) - 12], [(s.w >> 1) + 14, (s.h >> 1) + 12], [(s.w >> 1) - 14, (s.h >> 1) + 12]]);
  s.startBattle();
  const kinds = new Set<string>();
  for (let i = 0; i < 20 * 140 && kinds.size === 0; i++) { s.step(); for (const sh of s.shots) if (sh.kind === "garrison" || sh.kind === "militia") kinds.add(sh.kind); }
  expect([...kinds]).toEqual(["garrison"]);
}, 120000);
