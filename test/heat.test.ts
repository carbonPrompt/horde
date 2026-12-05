// 0.71.3: heat beside the flames. One cell (2 m) off is as bad as in the fire; two and three cells off hurt less.
// Infected, people and soldiers take it; soldiers heal when nothing is fighting or burning them, never to full.
import { expect, test } from "bun:test";
import * as C from "../src/config";
import { Sim, INF, DEAD, CIV } from "../src/sim";
import { ROAD, PARK, BUILDING } from "../src/map";
import { disc } from "../src/fire";
import { soldierStats } from "../src/squads";

const ticks = (sec: number) => Math.round(sec * C.TICK_HZ);
function battle(seed = 61) {
  const s = new Sim(seed);
  const cx = s.w / 2, cy = s.h / 4, half = 30;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  s.dev.instantDeploy = true; s.dev.unlimitedMoney = true;
  s.startBattle();
  s.dev.waves = false; s.dev.bites = false; s.dev.fireSpread = false;
  return s;
}
/** A road cell far from the zone with road all around it (radius r). */
function openRoad(s: Sim, r: number): [number, number] {
  for (let y = s.h - r - 2; y > r; y--) for (let x = r + 1; x < s.w - r - 1; x++) {
    let ok = true;
    for (let j = -r; j <= r && ok; j++) for (let i = -r; i <= r && ok; i++) { const c = (y + j) * s.w + x + i; if ((s.map.tile[c] !== ROAD && s.map.tile[c] !== PARK) || s.inZone[c]) ok = false; }
    if (ok) return [x, y];
  }
  throw new Error("no open road");
}
const killInf = (s: Sim) => { for (let k = s.civN; k < s.n; k++) if (s.state[k] === INF) s.state[k] = DEAD; };
/** A small fire on open road (lit, heat worked out) and, east of it, the first cell at each heat 1..5. */
function fireWithRing(s: Sim, strike = -1) {
  const [x, y] = openRoad(s, 6);
  s.lightFire(disc(s, x + 0.5, y + 0.5, 1.5), 60, "napalm", strike);
  s.step(); s.step(); // (heat is worked out the step after)
  const at: Record<number, [number, number]> = {};
  for (let dx = 0; dx <= 6; dx++) { const h = s.fire.heat[s.idx(x + dx, y)]; if (!s.fire.t[s.idx(x + dx, y)] && h <= 5 && !at[h]) at[h] = [x + dx + 0.5, y + 0.5]; }
  for (const h of [1, 2, 3, 5]) expect(at[h]).toBeDefined();
  return at;
}
function inf(s: Sim, [x, y]: [number, number], hp = 1e6) {
  expect(s.spawnInfected(x, y, hp)).toBe(true);
  for (let k = s.n - 1; k >= s.civN; k--) if (s.state[k] === INF && s.ax[k] === x && s.ay[k] === y) return k;
  throw new Error("spawned infected not found");
}
/** Run `sec` seconds holding agent k at p (no walking off). */
function hold(s: Sim, k: number, [x, y]: [number, number], sec: number) { for (let i = 0; i < ticks(sec); i++) { s.ax[k] = x; s.ay[k] = y; s.step(); } }

test("infected: 1 cell off burns like the fire, 2 and 3 cells off take HEAT_DPS_2 and HEAT_DPS_3, 5 cells off nothing", () => {
  const s = battle(), at = fireWithRing(s);
  const lost: Record<number, number> = {};
  for (const h of [1, 2, 3, 5]) { const k = inf(s, at[h]), h0 = s.hp[k]; hold(s, k, at[h], 1); lost[h] = h0 - s.hp[k]; s.state[k] = DEAD; }
  expect(lost[1]).toBeGreaterThan(C.FIRE_DPS * 0.9); expect(lost[1]).toBeLessThan(C.FIRE_DPS * 1.1);
  expect(lost[2]).toBeGreaterThan(C.HEAT_DPS_2 * 0.9); expect(lost[2]).toBeLessThan(C.HEAT_DPS_2 * 1.1);
  expect(lost[3]).toBeGreaterThan(C.HEAT_DPS_3 * 0.9); expect(lost[3]).toBeLessThan(C.HEAT_DPS_3 * 1.1);
  expect(lost[5]).toBe(0);
});

test("infected 1 cell off catch fire: they burn on after stepping away", () => {
  const s = battle(), at = fireWithRing(s);
  const k = inf(s, at[1]);
  hold(s, k, at[1], 0.5);
  expect(s.burnT[k]).toBeGreaterThan(0);
  const h0 = s.hp[k]; hold(s, k, at[5], 1);
  expect(h0 - s.hp[k]).toBeGreaterThan(C.AFTERBURN_DPS * 0.8);
});

test("a heat kill is credited to the fire's strike", () => {
  const s = battle();
  const si = s.stats.strikes.length; s.stats.strikes.push({ kind: "firebomb", t: s.time, x: 0, y: 0, kills: 0, civ: 0 });
  const at = fireWithRing(s, si);
  const k = inf(s, at[2], 5);
  hold(s, k, at[2], 1);
  expect(s.state[k]).toBe(DEAD);
  expect(s.stats.strikes[si].kills).toBe(1);
});

test("people: 1 cell off they die within a second (our loss), 3 and 5 cells off they are unhurt; friendly fire off spares them", () => {
  for (const ff of [true, false]) {
    const s = battle(62), at = fireWithRing(s);
    s.dev.friendlyFire = ff;
    killInf(s);
    let near = -1, far = -1, mid = -1;
    for (let k = 0; k < s.civN && (near < 0 || far < 0 || mid < 0); k++) if (s.state[k] === CIV && !s.inZone[s.idx(s.ax[k] | 0, s.ay[k] | 0)]) { if (near < 0) near = k; else if (far < 0) far = k; else mid = k; }
    const lost0 = s.civKilledByUs;
    for (let i = 0; i < ticks(1); i++) { s.ax[near] = at[1][0]; s.ay[near] = at[1][1]; s.ax[far] = at[5][0]; s.ay[far] = at[5][1]; s.ax[mid] = at[3][0]; s.ay[mid] = at[3][1]; s.step(); }
    expect(s.state[near]).toBe(ff ? DEAD : CIV);
    if (ff) expect(s.civKilledByUs - lost0).toBeGreaterThanOrEqual(1); else expect(s.civKilledByUs - lost0).toBe(0); // (others may wander near the test fire)
    expect(s.state[far]).toBe(CIV);
    expect(s.civHeat[far]).toBe(0);
    expect(s.state[mid]).toBe(CIV); expect(s.civHeat[mid]).toBe(0);
  }
});

function troops(s: Sim) {
  for (let y = s.h - 6; y > s.h / 2; y--) for (let x = 6; x < s.w - 6; x++) {
    let ok = true;
    for (let j = -3; j <= 3 && ok; j++) for (let i = -3; i <= 3 && ok; i++) if (s.map.tile[(y + j) * s.w + x + i] !== BUILDING) ok = false;
    if (ok && s.place("garrison", x, y) === null) return s.units[s.units.length - 1];
  }
  throw new Error("no roof");
}

test("soldiers take the heat too: 2 cells off they lose HEAT_DPS_2, 3 cells off nothing", () => {
  const s = battle(63), at = fireWithRing(s), u = troops(s), so = u.soldiers![0];
  const h0 = so.hp;
  for (let i = 0; i < ticks(1); i++) { killInf(s); so.x = at[2][0]; so.y = at[2][1]; s.step(); }
  expect(h0 - so.hp).toBeGreaterThan(C.HEAT_DPS_2 * 0.9);
  expect(h0 - so.hp).toBeLessThan(C.HEAT_DPS_2 * 1.1);
  const h1 = so.hp;
  for (let i = 0; i < ticks(1); i++) { killInf(s); so.x = at[3][0]; so.y = at[3][1]; s.step(); }
  expect(so.hp).toBe(h1);
});

test("a quiet soldier heals SOLDIER_REGEN_HPS up to SOLDIER_REGEN_CAP of full, never more; not right after being hurt", () => {
  const s = battle(64), u = troops(s), so = u.soldiers![0], max = soldierStats(u.kind, so.role).hp;
  killInf(s);
  so.hp = 20; so.hurtT = s.time;
  const t0 = s.time;
  while (s.time < t0 + C.SOLDIER_REGEN_QUIET_S - 1) { killInf(s); s.step(); }
  expect(so.hp).toBe(20); // still too soon
  while (s.time < t0 + C.SOLDIER_REGEN_QUIET_S + 10) { killInf(s); s.step(); }
  expect(so.hp).toBeGreaterThan(20 + C.SOLDIER_REGEN_HPS * 8);
  so.hp = max * C.SOLDIER_REGEN_CAP - 3 * C.SOLDIER_REGEN_HPS; // (near the cap: the rest of the climb is the same)
  const t1 = s.time; while (s.time < t1 + 5) { killInf(s); s.step(); }
  expect(so.hp).toBeCloseTo(max * C.SOLDIER_REGEN_CAP, 5);
  so.hp = max; // a full soldier stays full (healing never takes it down to the cap)
  for (let i = 0; i < ticks(2); i++) { killInf(s); s.step(); }
  expect(so.hp).toBe(max);
}, 120000);

test("a soldier who just fired does not heal; vehicles never heal", () => {
  const s = battle(65), u = troops(s), so = u.soldiers![0];
  killInf(s);
  so.hp = 20;
  for (let i = 0; i < ticks(5); i++) { killInf(s); so.shotT = s.time; s.step(); }
  expect(so.hp).toBe(20);
  let x = -1, y = -1;
  for (let yy = s.h - 4; yy > s.h / 2 && x < 0; yy--) for (let xx = 4; xx < s.w - 4; xx++) if (s.map.tile[s.idx(xx, yy)] === ROAD && s.place("tank", xx, yy) === null) { x = xx; y = yy; break; }
  const tank = s.units[s.units.length - 1], hp = tank.hp! / 2; tank.hp = hp;
  for (let i = 0; i < ticks(3); i++) { killInf(s); s.step(); } // (a fresh tank was never hit: a soldier would heal at once)
  expect(tank.hp).toBe(hp);
}, 120000);
