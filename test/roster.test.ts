// 0.65: the squads roster folded by kind, squads in trouble on top.
import { expect, test } from "bun:test";
import * as C from "../src/config";
import { troubleOf, rosterGroups, rosterLine, LOSS_S } from "../src/roster";

type U = Parameters<typeof troubleOf>[0];
const sq = (kind: C.UnitKind, o: Partial<U> = {}): U => ({ kind, ammo: C.UNITS[kind].ammo, soldiers: [{ alive: true }, { alive: true }, { alive: true }, { alive: true }], ...o } as U);

test("troubleOf: ammo before losses before attack; none when fine", () => {
  expect(troubleOf(sq("garrison"), 100)).toBeNull();
  expect(troubleOf(sq("garrison", { ammo: Math.floor(C.UNITS.garrison.ammo * C.AMMO_RTB) - 1 }), 100)).toBe("ammo");
  expect(troubleOf(sq("garrison", { ammo: 10, reserve: C.UNITS.garrison.ammo }), 100)).toBeNull(); // spares count
  expect(troubleOf(sq("garrison", { soldiers: [{ alive: true }, { alive: false }] }), 100)).toBe("losses");
  expect(troubleOf(sq("garrison", { hitT: 97 }), 100)).toBe("attack");
  expect(troubleOf(sq("garrison", { hitT: 90 }), 100)).toBeNull(); // 10 s ago: over
  expect(troubleOf(sq("garrison", { ammo: 1, soldiers: [{ alive: true }, { alive: false }], hitT: 99 }), 100)).toBe("ammo");
});

test("rosterGroups: one group per kind with state counts, trouble listed first and still counted", () => {
  const a = sq("garrison"), b = sq("garrison"), c = sq("garrison", { ammo: 1 }), d = sq("sniper"), e = sq("para", { hitT: 99 });
  const st = new Map<U, string>([[a, "fortified"], [b, "fortified"], [c, "moving"], [d, "idle"], [e, "fighting"]]);
  const r = rosterGroups([e, d, c, b, a], u => st.get(u)!, 100);
  expect(r.trouble.map(t => [t.u, t.why])).toEqual([[c, "ammo"], [e, "attack"]]);
  expect(r.groups.map(g => g.kind)).toEqual(["garrison", "sniper", "para"]); // build order, then the others
  const g = r.groups[0];
  expect(g.total).toBe(3);
  expect(g.states).toEqual([["fortified", 2], ["moving", 1]]);
  expect(g.squads).toEqual([c, b, a]);
  expect(rosterLine(g)).toBe("Troops 3: 2 fortified, 1 moving");
});

test("rosterGroups: nothing in, nothing out; dead squads dropped", () => {
  expect(rosterGroups([], () => "idle", 0)).toEqual({ trouble: [], groups: [] });
  const dead = sq("garrison", { soldiers: [{ alive: false }] });
  expect(rosterGroups([dead], () => "idle", 0)).toEqual({ trouble: [], groups: [] });
});

test("rosterGroups: all in trouble still makes their groups", () => {
  const a = sq("garrison", { ammo: 0 }), b = sq("sniper", { ammo: 0 });
  const r = rosterGroups([a, b], () => "out of ammo", 0);
  expect(r.trouble.length).toBe(2);
  expect(r.groups.map(g => g.total)).toEqual([1, 1]);
});

test("0.65 review: lost soldiers count as trouble only for a while after the loss", () => {
  const u = sq("garrison", { soldiers: [{ alive: true }, { alive: false }], lossT: 100 });
  expect(troubleOf(u, 105)).toBe("losses");
  expect(troubleOf(u, 100 + LOSS_S + 1)).toBeNull();
});
