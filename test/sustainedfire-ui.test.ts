// 0.74: Sustained Fire in the action panel (button, key), Fire for Effect counting its kills, and the wall guards
// drawing their rounds from the zone's small-arms stock.
import { expect, test } from "bun:test";
import { Sim, INF } from "../src/sim";
import * as C from "../src/config";
import { commandCard } from "../src/hud";
import { ACTIONS, bindProblem, presetDefaults, setBinds, setPreset } from "../src/keymap";
import { keyIntent } from "../src/input";
import { ACHIEVEMENTS } from "../src/achievements";

const card = (orderable: { kind: string }[], fire: boolean) =>
  commandCard({ phase: "battle", orderable, anySelected: true, armed: null, tool: "pan", fire }).map(b => b.id);

test("0.74: the command card shows Sustained Fire for a Howitzer, a Tank group and a mixed selection, not for a Fire Engine alone", () => {
  expect(card([], true)).toContain("fire"); // a Howitzer: no other orders, but this one
  expect(card([], true)).not.toContain("amove");
  expect(card([{ kind: "tank" }, { kind: "tank" }], true)).toContain("fire");
  expect(card([{ kind: "tank" }, { kind: "fireengine" }], true)).toContain("fire");
  expect(card([{ kind: "fireengine" }], false)).not.toContain("fire");
});

test("0.74: the fire key arms the fire command in both presets and collides with nothing", () => {
  for (const p of ["grid", "wasd"] as const) {
    setPreset(p); const b = presetDefaults(p); setBinds(b);
    expect(b["order.fire"]).toBe(p === "grid" ? "g" : "z");
    expect(keyIntent(b["order.fire"]!, { shift: false, ctrl: false, alt: false }, true)).toEqual({ k: "arm", cmd: "fire" });
    expect(bindProblem("order.fire", b["order.fire"]!, { ...b, "order.fire": null }, p)).toBeNull();
    expect(ACTIONS.some(a => a.id === "order.fire")).toBe(true);
  }
  setPreset("grid"); setBinds(presetDefaults("grid"));
});

test("0.74: Fire for Effect counts kills under Sustained Fire", () => {
  const a = ACHIEVEMENTS.find(x => x.id === "strike_barrage")!;
  expect(a.name).toBe("Fire for Effect");
  expect(a.how).toContain("Sustained Fire");
  const s = new Sim(42, { budget: 900_000_000 } as any) as any; const cx = s.w / 2, cy = s.h / 4;
  s.setZone([[cx - 30, cy - 30], [cx + 30, cy - 30], [cx + 30, cy + 30], [cx - 30, cy + 30]]); s.dev.instantDeploy = true;
  let h: any; for (let i = 0; i < s.w * s.h && !h; i++) if (s.inZone[i] === 1 && s.canPlace("howitzer", i % s.w, (i / s.w) | 0) === null) { s.place("howitzer", i % s.w, (i / s.w) | 0); h = s.units[s.units.length - 1]; }
  s.dev.waves = false; s.devRemoveCivilians(0); s.startBattle(); s.outbreak = true; s.devClearInfected();
  const sx = Math.round(h.x - 50), sy = Math.round(h.y);
  for (let j = 0; j < 60; j++) s.spawnInfected(sx + (j % 8) - 4 + 0.5, sy + ((j / 8) | 0) - 4 + 0.5, 50, false);
  expect(s.issue(h, { k: "fire", x: sx, y: sy }, false)).toBeNull();
  for (let t = 0; t < 40 * 20; t++) s.step();
  expect(s.sfKills).toBeGreaterThan(0);
  expect(s.stats.c.sfKills).toBe(s.sfKills);
}, 60000);

test("0.74: Fire for Effect is reachable: 2 Howitzers and 2 Tanks on Sustained Fire at the main approach", () => {
  const s = new Sim(42, { budget: 900_000_000 } as any) as any; const cx = s.w / 2, cy = s.h / 4;
  s.setZone([[cx - 30, cy - 30], [cx + 30, cy - 30], [cx + 30, cy + 30], [cx - 30, cy + 30]]); s.dev.instantDeploy = true;
  const place = (k: C.UnitKind, inside: boolean, near: [number, number]) => {
    const cells: number[] = []; for (let i = 0; i < s.w * s.h; i++) if ((s.inZone[i] === 1) === inside && (inside || s.inZone[i] === 0)) cells.push(i);
    cells.sort((a, b) => Math.hypot(a % s.w - near[0], ((a / s.w) | 0) - near[1]) - Math.hypot(b % s.w - near[0], ((b / s.w) | 0) - near[1]));
    for (const i of cells) if (s.canPlace(k, i % s.w, (i / s.w) | 0) === null) { s.place(k, i % s.w, (i / s.w) | 0); return s.units[s.units.length - 1]; }
  };
  const hs = [place("howitzer", true, [cx, cy]), place("howitzer", true, [cx, cy])];
  s.startBattle();
  while (!s.outbreak) s.step();
  const t0 = s.time;
  // the main approach: where the horde is thickest inside Howitzer range of the zone, once it closes in
  const R = C.UNITS.howitzer.range, inf = () => { const g = new Map<number, number>(); for (let k = 0; k < s.n; k++) if (s.state[k] === INF) { const key = ((s.ay[k] / 4) | 0) * 1024 + ((s.ax[k] / 4) | 0); g.set(key, (g.get(key) ?? 0) + 1); } return g; };
  let ax = -1, ay = -1, best = 0;
  while (s.time - t0 < 300 && best < 40) {
    for (let i = 0; i < 5 * 20; i++) s.step();
    for (const [key, n] of inf()) {
      const x = (key % 1024) * 4 + 2, y = ((key / 1024) | 0) * 4 + 2;
      if (n <= best || Math.hypot(x - cx, y - cy) > R - 4 || s.strikeBlocked(x + 0.5, y + 0.5, C.UNITS.howitzer.splash ?? 0)) continue;
      best = n; ax = x; ay = y;
    }
  }
  expect(ax).toBeGreaterThan(-1);
  const us = [...hs, place("tank", false, [ax, ay]), place("tank", false, [ax, ay])];
  for (const u of us) u.deployT = 0;
  expect(s.issueGroup(us, { k: "fire", x: ax, y: ay }, false)).toBeNull();
  while (s.time - t0 < 900 && s.phase === "battle") s.step();
  console.log({ sfKills: s.sfKills, kills: s.kills, spot: [ax, ay], best, orders: us.map((u: any) => u.orders?.[0]?.k ?? "-") });
  expect(s.sfKills).toBeGreaterThanOrEqual(400);
}, 1800000); // (a full 900 s battle: ~460 s alone, over 1,000 s on a busy machine)
