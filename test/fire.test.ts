// 0.69: fire slice 1. The fire grid: cells burn for a time, infected walk in and burn, units are untouched.
import { expect, test } from "bun:test";
import * as C from "../src/config";
import { Sim, INF, DEAD, SAFE_CIV } from "../src/sim";
import { ROAD, PARK, WATER, BUILDING } from "../src/map";
import { light, disc, tickFire, burning, type FireSrc } from "../src/fire";

function battle(seed = 7) {
  const s = new Sim(seed);
  const cx = s.w / 2, cy = s.h / 4, half = 30;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  s.startBattle();
  s.dev.waves = false; s.dev.bites = false;
  s.dev.fireSpread = false; // 0.70: the 0.69 tests below check fire events on their own (spread has its own tests)
  return s;
}
/** A road cell far from the zone with road all around it (radius r). */
function openRoad(s: Sim, r = 6): [number, number] {
  for (let y = s.h - r - 2; y > r; y--) for (let x = r + 1; x < s.w - r - 1; x++) {
    let ok = true;
    for (let j = -r; j <= r && ok; j++) for (let i = -r; i <= r && ok; i++) { const t = s.map.tile[(y + j) * s.w + x + i]; if ((t !== ROAD && t !== PARK) || s.inZone[(y + j) * s.w + x + i]) ok = false; }
    if (ok) return [x, y];
  }
  throw new Error("no open road");
}
const src = (s: Sim, kind: FireSrc["kind"] = "napalm", strike = -1): FireSrc => ({ kind, strike, cells: new Int32Array(0) });
const ticks = (sec: number) => Math.round(sec * C.TICK_HZ);
/** Burning cells that are not buildings (open ground and parks keep a strike's own burn time). */
function groundBurning(s: Sim) { let n = 0; for (let j = 0; j < s.fire.n; j++) if (s.map.tile[s.fire.list[j]] !== BUILDING) n++; return n; }
function newInf(s: Sim, x: number, y: number, hp = 1e6) {
  expect(s.spawnInfected(x, y, hp)).toBe(true);
  for (let k = s.n - 1; k >= s.civN; k--) if (s.state[k] === INF && s.ax[k] === x && s.ay[k] === y) return k;
  throw new Error("spawned infected not found");
}

test("light then decay: a disc burns for its time (+/-15%) and then nothing is listed", () => {
  const s = battle(), [x, y] = openRoad(s), cells = disc(s, x + 0.5, y + 0.5, 3);
  light(s.fire, s, cells, 2, src(s), () => 0.5);
  for (const c of cells) expect(s.fire.t[c]).toBeGreaterThan(0);
  for (let i = 0; i < ticks(2.3 * 1.15 / 1.0); i++) s.step();
  for (const c of cells) expect(burning(s.fire, c)).toBe(false);
  expect(s.fire.n).toBe(0);
});

test("infected in fire take FIRE_DPS per second, credited to the fire's strike", () => {
  const s = battle(), [x, y] = openRoad(s, 3);
  const si = s.stats.strikes.length; s.stats.strikes.push({ kind: "firebomb", t: s.time, x, y, kills: 0, civ: 0 });
  light(s.fire, s, disc(s, x + 0.5, y + 0.5, 8), 30, src(s, "napalm", si), () => 0.5);
  const k = newInf(s, x + 0.5, y + 0.5), hp0 = s.hp[k];
  for (let i = 0; i < ticks(1); i++) s.step();
  expect(hp0 - s.hp[k]).toBeGreaterThan(C.FIRE_DPS * 0.9);
  expect(hp0 - s.hp[k]).toBeLessThan(C.FIRE_DPS * 1.1);
  const k2 = newInf(s, x + 0.5, y + 0.5, 50);
  for (let i = 0; i < ticks(1); i++) s.step();
  expect(s.state[k2]).toBe(DEAD);
  expect(s.stats.strikes[si].kills).toBeGreaterThan(0);
});

test("afterburn: out of the fire an infected burns AFTERBURN_DPS for AFTERBURN_S, then stops", () => {
  const s = battle(), [x, y] = openRoad(s, 3);
  const cells = disc(s, x + 0.5, y + 0.5, 2);
  light(s.fire, s, cells, 30, src(s), () => 0.5);
  const k = newInf(s, x + 0.5, y + 0.5);
  s.step();
  s.dev.friendlyFire = true;
  for (const c of cells) s.fire.t[c] = 0; // fire out under it
  s.fire.n = 0; s.fire.heat.fill(255); // (0.71.3: and its heat, as a fire going out would)
  const h0 = s.hp[k];
  for (let i = 0; i < ticks(1); i++) s.step();
  expect(h0 - s.hp[k]).toBeGreaterThan(C.AFTERBURN_DPS * 0.85);
  expect(h0 - s.hp[k]).toBeLessThan(C.AFTERBURN_DPS * 1.15);
  for (let i = 0; i < ticks(C.AFTERBURN_S); i++) s.step();
  const h1 = s.hp[k];
  for (let i = 0; i < ticks(1); i++) s.step();
  expect(s.hp[k]).toBe(h1);
});

test("units are untouched by fire", () => {
  const s = new Sim(7);
  const cx = s.w / 2, cy = s.h / 4, half = 30;
  s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]]);
  let placed = false;
  for (let i = 0; i < s.inZone.length && !placed; i++) if (s.inZone[i] === 1 && s.map.tile[i] === BUILDING && s.place("garrison", i % s.w, (i / s.w) | 0) === null) placed = true;
  s.startBattle();
  const u = s.units[0];
  light(s.fire, s, disc(s, u.x + 0.5, u.y + 0.5, 3), 10, src(s), () => 0.5);
  const hp = u.hp;
  for (let i = 0; i < ticks(2); i++) s.step();
  expect(u.hp).toBe(hp);
});

test("no fire costs nothing: tickFire with an empty list touches no cells", () => {
  const s = battle();
  expect(s.fire.n).toBe(0);
  const before = s.fire.t.slice();
  tickFire(s.fire, 1, s.w);
  expect(s.fire.n).toBe(0);
  expect(s.fire.t).toEqual(before);
});

test("water does not burn; buildings do (0.70)", () => {
  const s = battle();
  let wx = -1, wy = -1;
  for (let i = 0; i < s.map.tile.length && wx < 0; i++) if (s.map.tile[i] === WATER) { wx = i % s.w; wy = (i / s.w) | 0; }
  const cells = disc(s, wx + 0.5, wy + 0.5, 4);
  light(s.fire, s, cells, 10, src(s), () => 0.5);
  for (const c of cells) if (s.map.tile[c] === WATER) expect(s.fire.t[c]).toBe(0);
  for (const c of cells) if (s.map.tile[c] === BUILDING) expect(s.fire.t[c]).toBeGreaterThan(0);
});

// ---- 0.69 Task 2: fire events. Civilians feel the heat, flee, route around active fire and resume; infected walk on.
import { CIV } from "../src/sim";
import { encode, decode } from "../src/snapshot";

/** A strip of cells across the map's widest open road row, away from the zone. */
function strip(s: Sim, x: number, y: number, len = 10, wid = 3) {
  const out: number[] = [];
  for (let j = 0; j < wid; j++) for (let i = -len; i <= len; i++) { const cx = x + i, cy = y + j - (wid >> 1); if (cx >= 0 && cy >= 0 && cx < s.w && cy < s.h) out.push(cy * s.w + cx); }
  return Int32Array.from(out);
}
const civsOnFire = (s: Sim) => { let n = 0; for (let k = 0; k < s.civN; k++) if (s.state[k] === CIV && s.fire.t[s.idx(s.ax[k] | 0, s.ay[k] | 0)]) n++; return n; };
/** A civilian outside every zone, standing on a walkable cell with walkable cells around it. */
function civOutside(s: Sim) {
  for (let k = 0; k < s.civN; k++) if (s.state[k] === CIV && !s.inZone[s.idx(s.ax[k] | 0, s.ay[k] | 0)]) return k;
  throw new Error("no civilian outside");
}

test("civilians never step into active fire (everyone still outside is off the burning cells)", () => {
  const s = battle(3);
  for (let i = 0; i < ticks(5); i++) s.step();
  const k = civOutside(s), cx = s.ax[k] | 0, cy = s.ay[k] | 0;
  s.lightFire(strip(s, cx + 3, cy, 12, 5), 20, "napalm", -1);
  s.step(); // the ones it landed on are gone
  for (let i = 0; i < ticks(10); i++) { s.step(); expect(civsOnFire(s)).toBe(0); }
}, 60000);

test("lit on a civilian kills them (counted as ours); with friendly fire off it doesn't", () => {
  for (const ff of [true, false]) {
    const s = battle(4);
    s.dev.friendlyFire = ff;
    const k = civOutside(s), was = s.civKilledByUs;
    s.lightFire(disc(s, s.ax[k], s.ay[k], 1.5), 10, "napalm", -1);
    s.step();
    expect(s.state[k] === DEAD).toBe(ff);
    expect(s.civKilledByUs - was >= 1).toBe(ff);
  }
});

test("shoved in dies: a civilian put onto a burning cell is dead next tick", () => {
  const s = battle(5), [x, y] = openRoad(s, 3);
  s.lightFire(disc(s, x + 0.5, y + 0.5, 3), 20, "napalm", -1);
  s.step();
  const k = civOutside(s), was = s.civKilledByUs;
  s.ax[k] = x + 0.5; s.ay[k] = y + 0.5;
  s.step();
  expect(s.state[k]).toBe(DEAD);
  expect(s.civKilledByUs).toBe(was + 1);
});

test("heat pushes civilians away: one 3 cells from fire backs off at least 2 more cells within 2 s, never touching it", () => {
  const s = battle(6), [x, y] = openRoad(s, 3);
  const k = civOutside(s);
  s.lightFire(disc(s, x + 0.5, y + 0.5, 1.5), 30, "napalm", -1);
  s.step(); s.step(); // (0.70: the heat waits a step when that step rebuilt the fields, as the battle's first does)
  s.ax[k] = x + 3.5; s.ay[k] = y + 0.5; s.velX[k] = 0; s.velY[k] = 0;
  const h0 = s.fire.heat[s.idx(s.ax[k] | 0, s.ay[k] | 0)];
  let best = h0;
  for (let i = 0; i < ticks(2); i++) { s.step(); const h = s.fire.heat[s.idx(s.ax[k] | 0, s.ay[k] | 0)]; expect(h).toBeGreaterThan(0); best = Math.max(best, h); }
  expect(best).toBeGreaterThanOrEqual(h0 + 2);
});

test("active fire closes the civilian route field there; after it burns out the field is as before", () => {
  const s = battle(7);
  for (let i = 0; i < 3; i++) s.step();
  const before = s.civField.slice();
  let c0 = -1; for (let i = 0; i < before.length; i++) if (before[i] !== 65535 && before[i] > 400 && s.map.tile[i] === ROAD) { c0 = i; break; }
  const cells = disc(s, (c0 % s.w) + 0.5, ((c0 / s.w) | 0) + 0.5, 3);
  const src = s.lightFire(cells, 3, "napalm", -1);
  s.step(); s.step();
  for (let i = 0; i < 30 && s.civBuilding; i++) s.step(); // 0.69: rebuilt over several steps
  for (const c of src.cells) { expect(s.fire.t[c]).toBeGreaterThan(0); expect(s.civField[c]).toBe(65535); }
  expect(s.infField[c0]).not.toBe(65535); // infected still walk there
  for (let i = 0; i < ticks(5); i++) s.step();
  for (const c of src.cells) expect(s.fire.t[c]).toBe(0);
  expect(s.fire.heat[c0]).toBe(255);
  for (let i = 0; i < 30 && (s.civBuilding || s.civFieldDirty || i === 0); i++) s.step();
  expect(s.civField).toEqual(before);
});

test("overlapping fire events: shared cells burn (and stay closed) for the longer of the two", () => {
  const s = battle(8), [x, y] = openRoad(s, 3);
  const a = s.lightFire(disc(s, x + 0.5, y + 0.5, 3), 4, "napalm", -1);
  const b = s.lightFire(disc(s, x + 1.5, y + 0.5, 3), 9, "charge", -1);
  const shared = [...a.cells].filter(c => b.cells.includes(c));
  expect(shared.length).toBeGreaterThan(0);
  for (let i = 0; i < ticks(6.5); i++) s.step();
  for (const c of shared) expect(s.fire.t[c]).toBeGreaterThan(0);
  for (let i = 0; i < ticks(5); i++) s.step();
  for (const c of shared) expect(s.fire.t[c]).toBe(0);
}, 30000); // 3.4 s alone; late in a full-suite process it passes bun's 5 s default

test("infected are not blocked: one tick into fire moves exactly like its no-fire twin", () => {
  const a = battle(9), b = battle(9), [x, y] = openRoad(a, 3);
  for (const s of [a, b]) { for (let k = 0; k < s.civN; k++) s.state[k] = DEAD; for (let i = 0; i < 3; i++) s.step(); } // nobody to chase or scare
  const ka = newInf(a, x + 0.5, y + 0.5), kb = newInf(b, x + 0.5, y + 0.5);
  a.lightFire(disc(a, x + 0.5, y + 0.5, 3), 10, "napalm", -1);
  b.lightFire(new Int32Array(0), 10, "napalm", -1); // same event count, no cells
  a.step(); b.step();
  expect(a.ax[ka]).toBe(b.ax[kb]); expect(a.ay[ka]).toBe(b.ay[kb]);
});

test("snapshot mid-burn replays identically (fields built lazily after the load included)", () => {
  const a = battle(10);
  for (let i = 0; i < 200; i++) a.step();
  const k = civOutside(a);
  a.lightFire(strip(a, (a.ax[k] | 0) + 3, a.ay[k] | 0, 12, 5), 20, "napalm", -1);
  for (let i = 0; i < 40; i++) a.step();
  const b = decode(encode({ sim: a as any }, new Set([a]))).sim as any as Sim; Object.setPrototypeOf(b, Sim.prototype);
  for (let i = 0; i < 400; i++) { a.step(); b.step(); }
  expect(Array.from(b.ax.slice(0, 2000))).toEqual(Array.from(a.ax.slice(0, 2000)));
  expect(Array.from(b.state)).toEqual(Array.from(a.state));
  expect(b.kills).toBe(a.kills);
}, 120000);

// ---- 0.69 Task 3: Napalm (the Firebomb restyled as a two-click strip)
function napalmReady(seed: number) {
  const s = battle(seed);
  s.charges.firebomb = 3;
  return s;
}
function segDist(px: number, py: number, x: number, y: number, x2: number, y2: number) {
  const dx = x2 - x, dy = y2 - y, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / l2)) : 0;
  return Math.hypot(px - (x + t * dx), py - (y + t * dy));
}

test("napalm strip clamps to NAPALM_LEN_MAX", () => {
  const s = napalmReady(11), [x, y] = openRoad(s, 3);
  const cells = s.napalmCells(x + 0.5, y + 0.5, x + 80.5, y + 0.5);
  expect(cells.length).toBeGreaterThan(0);
  for (const c of cells) expect(Math.hypot((c % s.w) + 0.5 - (x + 0.5), ((c / s.w) | 0) + 0.5 - (y + 0.5))).toBeLessThanOrEqual(C.NAPALM_LEN_MAX + C.NAPALM_W);
});

test("napalm strip: no water lit, buildings lit (0.70), parks wider", () => {
  const s = napalmReady(12);
  let px = -1, py = -1;
  for (let i = 0; i < s.map.tile.length && px < 0; i++) { const x = i % s.w, y = (i / s.w) | 0; if (x > 40 && x < s.w - 40 && y > 10 && y < s.h - 10 && s.map.tile[i] === PARK && !s.inZone[i]) { px = x; py = y; } }
  const cells = s.napalmCells(px + 0.5, py + 0.5, px + 20.5, py + 0.5);
  s.lightFire(cells, 10, "napalm", -1);
  let parkFar = 0, roadFar = 0;
  for (const c of cells) {
    const t = s.map.tile[c];
    if (t === WATER) expect(s.fire.t[c]).toBe(0);
    const d = segDist((c % s.w) + 0.5, ((c / s.w) | 0) + 0.5, px + 0.5, py + 0.5, px + 20.5, py + 0.5);
    if (d > C.NAPALM_W / 2 + 0.01) { if (t === PARK) parkFar++; else roadFar++; }
  }
  expect(roadFar).toBe(0);
  expect(parkFar).toBeGreaterThan(0);
});

test("napalm lands as one strip burning about NAPALM_S, all kills on one firebomb strike", () => {
  const s = napalmReady(13), [x, y] = openRoad(s, 3);
  for (let k = 0; k < s.civN; k++) s.state[k] = DEAD; // nothing to refuse it near
  expect(s.useAbility("firebomb", x + 0.5, y + 0.5, x + 20.5, y + 0.5)).toBeNull();
  for (let i = 0; i < ticks(C.ABILITIES.firebomb.delay + 0.5); i++) s.step();
  expect(s.fire.lit).toBe(1);
  const src = s.fire.srcs[0];
  expect(src.cells.length).toBeGreaterThan(20);
  const si = s.stats.strikes.length - 1;
  expect(s.stats.strikes[si].kind).toBe("firebomb");
  expect(src.strike).toBe(si);
  for (let i = 0; i < 6; i++) newInf(s, x + 2.5 + i * 2, y + 0.5, 40);
  for (let i = 0; i < ticks(1); i++) s.step();
  expect(s.stats.strikes[si].kills).toBeGreaterThanOrEqual(6);
  for (let i = 0; i < ticks(C.NAPALM_S * 0.85 - 2.5); i++) s.step();
  expect(s.fire.n).toBeGreaterThan(0);
  for (let i = 0; i < ticks(C.NAPALM_S * 0.3 + 2); i++) s.step();
  expect(groundBurning(s)).toBe(0); // (0.70.1: building cells under it burn their own, longer time)
});

test("napalm refuses a too-short run and the no-fire band near the zone", () => {
  const s = napalmReady(14), [x, y] = openRoad(s, 3);
  expect(s.useAbility("firebomb", x + 0.5, y + 0.5, x + 1.5, y + 0.5)).toMatch(/longer/);
  const zx = s.w / 2, zy = s.h / 4 + 31; // just past the zone's south wall
  expect(s.strikeRefusal("firebomb", zx - 10, zy, zx + 10, zy)).toMatch(/Too close/);
});

test("fire reroutes over several steps, never in one: old routes until the new field is whole, which equals a full rebuild", () => {
  const s = battle(15);
  for (let i = 0; i < 3; i++) s.step();
  let c0 = -1; for (let i = 0; i < s.civField.length; i++) if (s.civField[i] !== 65535 && s.civField[i] > 400 && s.map.tile[i] === ROAD) { c0 = i; break; }
  const src = s.lightFire(disc(s, (c0 % s.w) + 0.5, ((c0 / s.w) | 0) + 0.5, 3), 20, "napalm", -1);
  s.step(); // the event is seen: the rebuild starts next step
  let steps = 0;
  s.step(); expect(s.civBuilding).toBe(true);
  expect(s.civField[src.cells[0]]).not.toBe(65535); // still the old routes while the new field is built
  while (s.civBuilding && steps < 30) { s.step(); steps++; }
  expect(steps).toBeGreaterThanOrEqual(2);
  for (const c of src.cells) expect(s.civField[c]).toBe(65535);
  const spread = s.civField.slice(), dirs = s.civDir.slice();
  (s as any).buildFields(true);
  expect(s.civField).toEqual(spread);
  expect(s.civDir).toEqual(dirs);
});

// ---- 0.69 Task 4: Fire Charge (planted like C4, lit on command)
function planning(seed: number) {
  const s = new Sim(seed);
  const cx = s.w / 2, cy = s.h / 4, half = 30;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  return s;
}
function firstTile(s: Sim, want: (t: number, i: number) => boolean) {
  for (let i = 0; i < s.map.tile.length; i++) { const x = i % s.w, y = (i / s.w) | 0; if (x > 5 && y > 5 && x < s.w - 5 && y < s.h - 5 && want(s.map.tile[i], i)) return [x, y] as const; }
  throw new Error("no such tile");
}

test("fire charges go on streets, parks and bridges only, never in the zone", () => {
  const s = planning(21);
  const [rx, ry] = firstTile(s, (t, i) => t === ROAD && !s.inZone[i]);
  const [px, py] = firstTile(s, (t, i) => t === PARK && !s.inZone[i]);
  const [wx, wy] = firstTile(s, t => t === WATER);
  const [bx, by] = firstTile(s, (t, i) => t === BUILDING && !s.inZone[i]);
  const [zx, zy] = firstTile(s, (t, i) => s.inZone[i] === 1 && t === ROAD);
  expect(s.toggleFireCharge(rx, ry)).toBeNull();
  expect(s.toggleFireCharge(px, py)).toBeNull();
  expect(s.toggleFireCharge(wx, wy)).toMatch(/street, park or bridge/);
  expect(s.toggleFireCharge(bx, by)).toMatch(/street, park or bridge/);
  expect(s.toggleFireCharge(zx, zy)).toMatch(/safe zone/);
  expect(s.fireCh.size).toBe(2);
});

test("removing a fire charge in planning refunds it; in battle it can't be removed", () => {
  const s = planning(22);
  const [rx, ry] = firstTile(s, (t, i) => t === ROAD && !s.inZone[i]);
  const m0 = s.remaining();
  expect(s.toggleFireCharge(rx, ry)).toBeNull();
  expect(s.remaining()).toBe(m0 - C.FIRE_CHARGE_COST);
  expect(s.toggleFireCharge(rx, ry)).toBeNull();
  expect(s.remaining()).toBe(m0);
  expect(s.toggleFireCharge(rx, ry)).toBeNull();
  s.startBattle();
  expect(s.toggleFireCharge(rx, ry)).toMatch(/Already/);
  expect(s.fireCh.size).toBe(1);
});

test("a fire charge lights only in battle: a FIRE_CHARGE_R pool burning ~FIRE_CHARGE_S, kills on a firecharge strike", () => {
  const s = planning(23);
  const [rx, ry] = openRoad(s, 3);
  expect(s.toggleFireCharge(rx, ry)).toBeNull();
  expect(s.lightFireCharge(rx, ry)).toMatch(/battle/);
  s.startBattle(); s.dev.waves = false; s.dev.bites = false; s.dev.fireSpread = false;
  expect(s.lightFireCharge(rx, ry)).toBeNull();
  expect(s.lightFireCharge(rx, ry)).toMatch(/burning/);
  const src = s.fire.srcs[s.fire.srcs.length - 1];
  expect(src.kind).toBe("charge");
  expect(s.stats.strikes[src.strike].kind).toBe("firecharge");
  for (const c of src.cells) expect(Math.hypot((c % s.w) + 0.5 - (rx + 0.5), ((c / s.w) | 0) + 0.5 - (ry + 0.5))).toBeLessThanOrEqual(C.FIRE_CHARGE_R + 0.01);
  const k = newInf(s, rx + 0.5, ry + 0.5, 40);
  for (let i = 0; i < ticks(1); i++) s.step();
  expect(s.state[k]).toBe(DEAD);
  expect(s.stats.strikes[src.strike].kills).toBeGreaterThan(0);
  for (let i = 0; i < ticks(C.FIRE_CHARGE_S * 0.85 - 2); i++) s.step();
  expect(s.fire.n).toBeGreaterThan(0);
  for (let i = 0; i < ticks(C.FIRE_CHARGE_S * 0.3 + 2); i++) s.step();
  expect(groundBurning(s)).toBe(0); // (0.70.1: building cells in the pool burn their own, longer time)
}, 120000);

test("plans: fireCharges survive Save.clean (junk dropped); an old plan without them keeps its Napalm charges", async () => {
  const Save = await import("../src/save");
  const base = { settings: { fullscreen: false, edgeScroll: false, showRanges: false }, best: {} } as any;
  const out = Save.clean({ ...base, plans: { "riverside": { poly: [[0, 0]], walls: [], units: [], fireCharges: [12, -3, 4.5, "x", 99] }, "old": { poly: [[0, 0]], walls: [], units: [], abilities: { firebomb: 2 } } } });
  expect(out.plans["riverside"].fireCharges).toEqual([12, 99]);
  expect(out.plans["old"].fireCharges).toBeUndefined();
  expect(out.plans["old"].abilities!.firebomb).toBe(2);
});

// ---- 0.69 Task 5: the fire drawn as one image
import { fireImageBox } from "../src/fire";
test("fireImageBox: the bounding box of the burning cells, colored by burn left, clear elsewhere", () => {
  const s = battle(31), [x, y] = openRoad(s, 3);
  const cells = disc(s, x + 0.5, y + 0.5, 2);
  light(s.fire, s, cells, 10, { kind: "napalm", strike: -1, cells }, () => 0.5);
  const img = fireImageBox(s.fire, s.w)!;
  expect(img.x0).toBe(x - 2); expect(img.y0).toBe(y - 2); expect(img.w).toBe(5); expect(img.h).toBe(5);
  const at = (cx: number, cy: number) => img.rgba[((cy - img.y0) * img.w + (cx - img.x0)) * 4 + 3];
  expect(at(x, y)).toBeGreaterThan(150);
  expect(at(x - 2, y - 2)).toBe(0); // a corner of the box outside the disc
  tickFire(s.fire, 255, s.w);
  expect(fireImageBox(s.fire, s.w)).toBeNull();
});

// ---- 0.69 final review: fixes
import { navOf } from "../src/nav";
import { PLAN_GATHER, PLAN_HOME_WAIT, EV_GAVE_UP } from "../src/people";
function pikeDay(civilians = 6000) {
  const c = C.CITIES[1];
  const s = new Sim(c.seed, { recipe: c.recipe, budget: 80_000_000, civilians });
  s.setStartTime(600);
  const cx = s.w / 2, cy = s.h / 4, half = 30;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  s.startBattle();
  s.dev.waves = false; s.dev.bites = false; s.dev.fireSpread = false; // 0.70: these check 0.69's fire events
  return s;
}
/** Road cells near people walking somewhere (deterministic pick), for fires that touch their routes. */
function roadsNearWalkers(s: Sim, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < s.civN && out.length < n; k += 97) {
    if (s.state[k] !== CIV || s.plan[k] !== PLAN_GATHER) continue;
    const c = s.idx((s.ax[k] | 0) + 4, s.ay[k] | 0);
    if (s.map.tile[c] === ROAD && !s.inZone[c]) out.push(c);
  }
  return out;
}

test("review C1: a fire event keeps the whole-map district fields (only nearby windows rebuild)", () => {
  const s = pikeDay();
  for (let i = 0; i < 400; i++) s.step();
  const nav = navOf(s), d0 = nav.stats().districts;
  expect(d0).toBeGreaterThan(0);
  const bl0 = nav.stats().blocks;
  for (const c of roadsNearWalkers(s, 6)) s.lightFire(disc(s, (c % s.w) + 0.5, ((c / s.w) | 0) + 0.5, 4), 20, "napalm", -1);
  let most = 0, any = 0;
  for (let i = 0; i < 40; i++) { const f0 = nav.stats().fblocks; s.step(); const df = nav.stats().fblocks - f0; most = Math.max(most, df); any += df; }
  expect(nav.stats().districts).toBeGreaterThanOrEqual(d0); // none thrown away
  expect(nav.stats().blocks).toBeGreaterThanOrEqual(bl0); // nor the plain block windows
  expect(any).toBeGreaterThan(0); // people near the fires got ways around it
  expect(most).toBeLessThanOrEqual(C.FIRE_ROUTES_PER_STEP); // a few a step, never all at once
}, 120000);

test("review C2: a snapshot taken right after fire is lit (people on errands) replays identically", () => {
  const a = pikeDay();
  for (let i = 0; i < 300; i++) a.step();
  for (const c of roadsNearWalkers(a, 20)) a.lightFire(disc(a, (c % a.w) + 0.5, ((c / a.w) | 0) + 0.5, 4), 20, "charge", -1);
  const b = decode(encode({ sim: a as any }, new Set([a]))).sim as any as Sim; Object.setPrototypeOf(b, Sim.prototype);
  for (let i = 0; i < 200; i++) { a.step(); b.step(); }
  expect(Array.from(b.ax)).toEqual(Array.from(a.ax));
  expect(Array.from(b.state)).toEqual(Array.from(a.state));
}, 120000);

test("review I1: fire on people's homes: they wait it out instead of giving up, then go home", () => {
  const s = pikeDay();
  for (let i = 0; i < 20; i++) s.step();
  const ks: number[] = [];
  for (let k = 0; k < s.civN && ks.length < 6; k++) {
    if (s.state[k] !== CIV || s.plan[k] !== PLAN_GATHER || s.famLead[k] !== k) continue;
    const h = s.homeCell[k], d = Math.hypot(s.ax[k] - (h % s.w), s.ay[k] - ((h / s.w) | 0));
    if (d > 25 && d < 60 && ks.every(j => Math.abs(s.homeCell[j] - h) > 4 * s.w)) ks.push(k);
  }
  expect(ks.length).toBeGreaterThanOrEqual(4);
  for (const k of ks) { const h = s.homeCell[k]; s.lightFire(disc(s, (h % s.w) + 0.5, ((h / s.w) | 0) + 0.5, 3).filter(c => s.map.tile[c] !== BUILDING), 30, "charge", -1); } // (0.70: the street at the door, not the house)
  const gaveUp = (k: number) => s.storyOf(k).some(e => e.code === EV_GAVE_UP);
  const t0 = s.time;
  const step = () => { for (let k = s.civN; k < s.n; k++) if (s.state[k] === INF) s.state[k] = DEAD; s.step(); }; // (0.70: no infected, so only the fire scares them)
  while (s.time < t0 + 30) step();
  for (const k of ks) expect(gaveUp(k) ? `gave up ${k}` : "waiting").toBe("waiting");
  while (s.time < t0 + 30 * 1.15 + 60) step();
  const home = ks.filter(k => s.plan[k] === PLAN_HOME_WAIT || s.state[k] === SAFE_CIV || s.plan[k] !== PLAN_GATHER && !gaveUp(k)).length;
  for (const k of ks) expect(gaveUp(k) ? `gave up ${k}` : "ok").toBe("ok");
  expect(home).toBeGreaterThanOrEqual(ks.length - 1);
}, 120000);

test("review I2: afterburn deals the same damage at 4x speed (2x tick) and 8x (4x tick)", () => {
  const out: number[] = [];
  for (const mul of [1, 2, 4]) {
    const s = battle(), [x, y] = openRoad(s, 3);
    const cells = disc(s, x + 0.5, y + 0.5, 2);
    light(s.fire, s, cells, 30, src(s), () => 0.5);
    const k = newInf(s, x + 0.5, y + 0.5);
    s.step();
    for (const c of cells) s.fire.t[c] = 0;
    s.fire.n = 0; s.fire.heat.fill(255); // (0.71.3: and its heat)
    const h0 = s.hp[k];
    for (let i = 0; i < ticks(C.AFTERBURN_S + 2) / mul; i++) s.step(C.DT * mul);
    out.push(h0 - s.hp[k]);
  }
  for (const d of out) expect(Math.abs(d - C.AFTERBURN_DPS * C.AFTERBURN_S)).toBeLessThan(C.AFTERBURN_DPS * 0.15);
});

// ---- 0.70 Task 2: fire spreads in battle (buildings gut, routes keep, the civilian field finishes)
import { FUEL_NONE, FUEL_BLD, burnSeconds } from "../src/fire";
function spreadBattle(seed = 41) {
  const s = new Sim(seed);
  const cx = s.w / 2, cy = s.h / 4, half = 30;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  s.startBattle();
  s.dev.waves = false; s.dev.bites = false;
  return s;
}
/** A building cell in the lower half of the map, away from the zone, with building cells all around it (radius r). */
function deepBuilding(s: Sim, r = 2): [number, number] {
  for (let y = s.h - r - 3; y > s.h / 2; y--) for (let x = r + 3; x < s.w - r - 3; x++) {
    let ok = true;
    for (let j = -r; j <= r && ok; j++) for (let i = -r; i <= r && ok; i++) if (s.map.tile[(y + j) * s.w + x + i] !== BUILDING) ok = false;
    if (ok) return [x, y];
  }
  throw new Error("no deep building");
}
function bigPark(s: Sim, r = 4): [number, number] {
  for (let y = s.h - r - 3; y > r + 3; y--) for (let x = r + 3; x < s.w - r - 3; x++) {
    let ok = true;
    for (let j = -r; j <= r && ok; j++) for (let i = -r; i <= r && ok; i++) { const c = (y + j) * s.w + x + i; if (s.map.tile[c] !== PARK || s.inZone[c]) ok = false; }
    if (ok) return [x, y];
  }
  throw new Error("no big park");
}

test("0.70: napalm over buildings: they burn, spread, gut (height and tile kept, no map rebuild), the score and the strike see it", () => {
  const s = spreadBattle(), [bx, by] = deepBuilding(s);
  for (let k = 0; k < s.civN; k++) s.state[k] = DEAD;
  s.charges.firebomb = 1;
  const intact0 = s.intactPct();
  expect(s.useAbility("firebomb", bx - 8.5, by + 0.5, bx + 8.5, by + 0.5)).toBeNull();
  const si = s.stats.strikes.length - 1;
  while (s.fire.lit === 0) s.step();
  s.step();
  const h0 = s.map.height.slice(), mv0 = s.mapVersion; // after the canisters' own blast
  const t0 = s.time;
  while (s.time < t0 + 220) s.step();
  expect(s.fireGutted).toBeGreaterThan(0);
  let gutted = 0;
  for (let i = 0; i < s.map.tile.length; i++) if (s.map.tile[i] === BUILDING && s.fire.fuel[i] === FUEL_NONE && s.fire.t[i] === 0) {
    gutted++;
    expect(s.damage[i]).toBeGreaterThanOrEqual(C.FIRE_GUT_DMG);
    expect(s.map.height[i]).toBe(h0[i]);
  }
  expect(gutted).toBe(s.fireGutted);
  expect(s.mapVersion).toBe(mv0);
  expect(s.intactPct()).toBeLessThan(intact0);
  expect(s.stats.strikes[si].burned ?? 0).toBeGreaterThan(0);
}, 300000);

test("0.70: a detour near one fire survives spread at another fire far away", () => {
  const s = spreadBattle(42), [px, py] = bigPark(s);
  const nav = navOf(s);
  const far = s.idx(Math.max(0, px - 120 < 0 ? px + 120 : px - 120), py); // a block well away from the park
  const fx = far % s.w, fy = (far / s.w) | 0;
  expect(Math.abs(fx - px)).toBeGreaterThan(100);
  s.lightFire(disc(s, px + 0.5, py + 0.5, 2), 10, "napalm", -1);
  for (let i = 0; i < 3; i++) s.step();
  const bid = nav.blockOf(far);
  s.fireRoute.add(bid);
  for (let i = 0; i < ticks(C.FIRE_SPREAD_S * 20); i++) s.step();
  expect(s.fire.n).toBeGreaterThan(0);
  expect(s.fireRoute.has(bid)).toBe(true);
}, 120000);

test("0.70: the civilian field keeps finishing while a fire spreads", () => {
  const s = spreadBattle(43), [px, py] = bigPark(s), [bx, by] = deepBuilding(s);
  s.lightFire(disc(s, px + 0.5, py + 0.5, 2), 10, "napalm", -1);
  s.lightFire(disc(s, bx + 0.5, by + 0.5, 2), c => burnSeconds(s.fire, s, c), "napalm", -1);
  const d0 = s.civBuildsDone, t0 = s.time;
  while (s.time < t0 + 60) s.step();
  expect(s.fire.n).toBeGreaterThan(0);
  expect(s.civBuildsDone - d0).toBeGreaterThanOrEqual(Math.floor(60 / (C.FIRE_CIV_REBUILD_S + 3)));
}, 120000);

test("0.70: a snapshot taken mid-spread replays identically", () => {
  const a = spreadBattle(44), [px, py] = bigPark(a), [bx, by] = deepBuilding(a);
  for (let i = 0; i < 100; i++) a.step();
  a.lightFire(disc(a, px + 0.5, py + 0.5, 2), 10, "napalm", -1);
  a.lightFire(disc(a, bx + 0.5, by + 0.5, 2), 10, "charge", -1);
  const t0 = a.time; while (a.time < t0 + 30) a.step();
  const b = decode(encode({ sim: a as any }, new Set([a]))).sim as any as Sim; Object.setPrototypeOf(b, Sim.prototype);
  for (let i = 0; i < 300; i++) { a.step(); b.step(); }
  expect(Array.from(b.fire.t)).toEqual(Array.from(a.fire.t));
  expect(Array.from(b.fire.fuel)).toEqual(Array.from(a.fire.fuel));
  expect(Array.from(b.state)).toEqual(Array.from(a.state));
  expect(Array.from(b.damage)).toEqual(Array.from(a.damage));
  expect(Array.from(b.ax)).toEqual(Array.from(a.ax));
}, 180000);

test("0.70: no rooftop unit on a burning roof; a collapsed building cell has no fuel", () => {
  const s = spreadBattle(45), [bx, by] = deepBuilding(s);
  s.lightFire(Int32Array.of(s.idx(bx, by)), 60, "napalm", -1);
  expect(s.fire.t[s.idx(bx, by)]).toBeGreaterThan(0);
  expect(s.place("garrison", bx, by)).toMatch(/fire/);
  const [cx, cy] = deepBuilding(s, 1);
  expect(s.fire.fuel[s.idx(cx, cy)]).toBe(FUEL_BLD);
  s.damageTerrain(cx + 0.5, cy + 0.5, 0.4, 255);
  expect(s.map.tile[s.idx(cx, cy)]).not.toBe(BUILDING);
  expect(s.fire.fuel[s.idx(cx, cy)]).toBe(FUEL_NONE);
});

// ---- 0.70 Task 3: our troops burn: soldiers on foot and on roofs; vehicles only when they sit in fire
function troopBattle(seed = 51) {
  const s = spreadBattle(seed);
  s.dev.instantDeploy = true; s.dev.unlimitedMoney = true; s.dev.fireSpread = false;
  return s;
}
const killInf = (s: Sim) => { for (let k = s.civN; k < s.n; k++) if (s.state[k] === INF) s.state[k] = DEAD; };
function roadSpot(s: Sim, r = 2): [number, number] {
  for (let y = s.h - r - 3; y > s.h / 2; y--) for (let x = r + 3; x < s.w - r - 3; x++) {
    let ok = true;
    for (let j = -r; j <= r && ok; j++) for (let i = -r; i <= r && ok; i++) if (s.map.tile[(y + j) * s.w + x + i] !== ROAD) ok = false;
    if (ok) return [x, y];
  }
  throw new Error("no road spot");
}

test("0.70: soldiers on a burning roof burn; the count and the squad follow", () => {
  const s = troopBattle(), [bx, by] = deepBuilding(s, 3);
  expect(s.place("garrison", bx, by)).toBeNull();
  const u = s.units[s.units.length - 1];
  expect(u.soldiers!.length).toBeGreaterThan(0);
  s.lightFire(disc(s, bx + 0.5, by + 0.5, 3.5), 60, "napalm", -1);
  const t0 = s.time;
  while (s.time < t0 + 10) { killInf(s); s.step(); }
  const dead = u.soldiers!.filter(so => !so.alive).length;
  expect(dead).toBeGreaterThan(0);
  expect(s.soldiersBurned).toBe(dead);
}, 60000);

test("0.70: a tank driving through fire is unhurt; one parked in it burns", () => {
  const s = troopBattle(52), [x, y] = roadSpot(s);
  expect(s.place("tank", x, y)).toBeNull();
  const u = s.units[s.units.length - 1], hp0 = u.hp!;
  s.lightFire(disc(s, x + 0.5, y + 0.5, 3), 60, "napalm", -1);
  const pin = () => { u.x = x; u.y = y; };
  let t0 = s.time;
  while (s.time < t0 + 2) { killInf(s); pin(); s.step(); }
  expect(u.hp).toBe(hp0);
  t0 = s.time;
  while (s.time < t0 + 8) { killInf(s); pin(); s.step(); }
  expect(u.hp!).toBeLessThan(hp0);
}, 60000);

test("0.70: helicopters never burn (boats sit on water, which never burns)", () => {
  const s = troopBattle(53);
  const cx = Math.round(s.w / 2), cy = Math.round(s.h / 4);
  expect(s.place("apache", cx, cy)).toBeNull();
  const heli = s.units[s.units.length - 1];
  s.fire.t[s.idx(cx, cy)] = 200; // fire under it, whatever the tile
  const t0 = s.time, hp0 = heli.hp;
  while (s.time < t0 + 10) { killInf(s); heli.x = cx; heli.y = cy; s.fire.t[s.idx(cx, cy)] = 200; s.step(); }
  expect(heli.hp).toBe(hp0);
  expect(s.soldiersBurned).toBe(0);
}, 60000);

// ---- 0.70 Task 4: weapons that start fires
function strikeBattle(seed: number) {
  const s = spreadBattle(seed);
  s.dev.fireSpread = false; // where the fires start, not where they go
  for (let k = 0; k < s.civN; k++) s.state[k] = DEAD;
  return s;
}
function resolve(s: Sim) { for (let i = 0; i < ticks(30) && s.pending.length; i++) s.step(); s.step(); }
const burningAt = (s: Sim, x: number, y: number) => {
  const out: number[] = [];
  for (let j = 0; j < s.fire.n; j++) { const c = s.fire.list[j]; out.push(Math.hypot((c % s.w) + 0.5 - x, ((c / s.w) | 0) + 0.5 - y)); }
  return out;
};

test("0.70: a nuke ignites inside its blast and in a ring out to NUKE_IGNITE_R_MUL, not beyond; credited to it", () => {
  const s = strikeBattle(61), x = s.w / 2, y = s.h * 0.7;
  s.charges.nuke = 1;
  expect(s.useAbility("nuke", x, y)).toBeNull();
  const si = s.stats.strikes.length - 1;
  resolve(s);
  const d = burningAt(s, x, y), R = C.NUKE_RADIUS;
  expect(d.some(v => v < R)).toBe(true);
  expect(d.some(v => v > R && v <= R * C.NUKE_IGNITE_R_MUL)).toBe(true);
  expect(d.every(v => v <= R * C.NUKE_IGNITE_R_MUL + 1)).toBe(true);
  const src = s.fire.srcs.find(f => f.kind === "nuke")!;
  expect(src.strike).toBe(si);
}, 120000);

test("0.70: the MOAB starts a few fires", () => {
  let lit = 0;
  for (const seed of [62, 63, 64]) {
    const s = strikeBattle(seed), x = s.w / 2, y = s.h * 0.7;
    s.charges.moab = 1;
    expect(s.useAbility("moab", x, y)).toBeNull();
    resolve(s);
    lit += s.fire.n;
    expect(s.fire.n).toBeLessThan(200);
  }
  expect(lit).toBeGreaterThan(0);
}, 120000);

test("0.70: artillery shells sometimes start fires", () => {
  let lit = 0;
  for (let seed = 70; seed < 76; seed++) {
    const s = strikeBattle(seed), [bx, by] = deepBuilding(s, 3);
    s.charges.barrage = 1;
    expect(s.useAbility("barrage", bx + 0.5, by + 0.5)).toBeNull();
    resolve(s);
    lit += s.fire.lit;
  }
  expect(lit).toBeGreaterThan(0);
}, 120000);

test("0.70: small arms and tanks start no fires", () => {
  const s = spreadBattle(77);
  s.dev.instantDeploy = true; s.dev.unlimitedMoney = true; s.dev.waves = true;
  const [x, y] = roadSpot(s);
  expect(s.place("tank", x, y)).toBeNull();
  const t0 = s.time;
  while (s.time < t0 + 60) s.step();
  expect(s.fire.lit).toBe(0);
}, 120000);

// ---- 0.70 Task 5: people and burning homes
import { PLAN_REFUSE, EV_HOME_BURNED } from "../src/people";
function homeTown(seedCity = 1) {
  const c = C.CITIES[seedCity];
  const s = new Sim(c.seed, { recipe: c.recipe, budget: 80_000_000, civilians: 6000, difficulty: "medium" });
  s.setStartTime(600);
  const cx = s.w >> 1, cy = s.h >> 1, half = 40;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  s.startBattle();
  s.dev.bites = false; s.dev.waves = false; s.dev.fireSpread = false;
  return s;
}
const noInf = (s: Sim) => { for (let k = s.civN; k < s.n; k++) if (s.state[k] === INF) s.state[k] = DEAD; };
/** Light the house at person k's door (its building cells only, so the person isn't burned). */
function burnHome(s: Sim, k: number) {
  const h = s.homeCell[k];
  const cells = disc(s, (h % s.w) + 0.5, ((h / s.w) | 0) + 0.5, 3).filter(c => s.map.tile[c] === BUILDING);
  expect(cells.length).toBeGreaterThan(0);
  s.lightFire(cells, 120, "charge", -1);
}
const told = (s: Sim, k: number, code: number) => s.storyOf(k).some(e => e.code === code);

test("0.70: a refuser at home leaves when the house catches fire", () => {
  const s = homeTown();
  let k = -1;
  for (let i = 0; i < ticks(240) && k < 0; i++) {
    noInf(s); s.step();
    if (i % 20 === 0) for (let j = 0; j < s.civN; j++) if (s.plan[j] === PLAN_REFUSE && s.state[j] === CIV && s.refuser[j] === 1) { k = j; break; }
  }
  expect(k).toBeGreaterThanOrEqual(0);
  burnHome(s, k);
  const t0 = s.time;
  while (s.time < t0 + 20) { noInf(s); s.step(); }
  expect(s.refuser[k]).not.toBe(1);
  expect(s.plan[k]).not.toBe(PLAN_REFUSE);
  expect(told(s, k, EV_HOME_BURNED)).toBe(true);
}, 300000);

test("0.70: someone heading home gives it up when the house catches fire", () => {
  const s = homeTown();
  for (let i = 0; i < 20; i++) s.step();
  const ks: number[] = [];
  for (let k = 0; k < s.civN && ks.length < 4; k++) {
    if (s.state[k] !== CIV || s.plan[k] !== PLAN_GATHER || s.refuser[k] || s.famLead[k] !== k) continue;
    const h = s.homeCell[k], d = Math.hypot(s.ax[k] - (h % s.w), s.ay[k] - ((h / s.w) | 0));
    if (d > 20 && d < 60) ks.push(k);
  }
  expect(ks.length).toBeGreaterThan(0);
  for (const k of ks) burnHome(s, k);
  const t0 = s.time;
  while (s.time < t0 + 5) { noInf(s); s.step(); }
  for (const k of ks) { expect(s.plan[k]).not.toBe(PLAN_GATHER); expect(told(s, k, EV_HOME_BURNED)).toBe(true); }
}, 300000);

test("0.70: Battle Event people sheltering indoors come out when their building burns", () => {
  const c = C.CITIES[0];
  const s = new Sim(c.seed, { recipe: c.recipe, difficulty: "medium", budget: 400_000_000, mutators: ["battle_events"] } as any);
  s.setStartTime(600);
  expect(s.setZone([[165, 82], [217, 82], [217, 130], [165, 130]])).toBeNull();
  s.startBattle(); s.dev.bites = false; s.dev.fireSpread = false;
  s.bev!.nextT = s.time - C.WARNING_S;
  for (let i = 0; i < 10; i++) s.step();
  const e = s.bevLive()!;
  expect(e).not.toBeNull();
  const bid = s.bevBuilding(e), cells: number[] = [];
  expect(bid).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < s.map.tile.length; i++) if (s.buildingId[i] === bid) cells.push(i);
  s.lightFire(Int32Array.from(cells), 120, "charge", -1);
  const t0 = s.time;
  while (s.time < t0 + 5) { noInf(s); s.step(); }
  for (const k of e.people) if (s.state[k] === CIV) { expect(s.bevMark![k]).toBe(0); expect(told(s, k, EV_HOME_BURNED)).toBe(true); }
}, 300000);

test("0.70: civilians killed by fire are counted as lit on or shoved in", () => {
  const s = battle(81);
  const k = civOutside(s);
  s.lightFire(disc(s, s.ax[k], s.ay[k], 1.5), 10, "napalm", -1);
  s.step();
  expect(s.state[k]).toBe(DEAD);
  expect((s.stats.c.fireCivLit ?? 0) + (s.stats.c.fireCivShoved ?? 0)).toBeGreaterThanOrEqual(1);
  expect(s.stats.c.fireCivLit).toBeGreaterThanOrEqual(1);
});

test("0.70: the power station crew run from a burning plant and the event is lost", () => {
  const c = C.CITIES[0];
  const s = new Sim(c.seed, { recipe: c.recipe, difficulty: "medium", budget: 400_000_000, mutators: ["battle_events"] } as any);
  s.setStartTime(600);
  expect(s.setZone([[165, 82], [217, 82], [217, 130], [165, 130]])).toBeNull();
  s.startBattle(); s.dev.bites = false; s.dev.fireSpread = false;
  let e = s.bev!.events.find(v => v.kind === "power");
  if (!e) return; // this city's roll has no power station event
  for (let i = 0; i < 12 && e.state !== "live"; i++) {
    for (const v of s.bev!.events) if (v !== e && v.state === "live") v.state = "lost"; // (the director waits for a live one)
    s.bev!.nextT = s.time - C.WARNING_S; for (let j = 0; j < 10; j++) s.step();
  }
  expect(e.state).toBe("live");
  const bid = s.bevBuilding(e), cells: number[] = [];
  for (let i = 0; i < s.map.tile.length; i++) if (s.buildingId[i] === bid) cells.push(i);
  s.lightFire(Int32Array.from(cells), 120, "charge", -1);
  for (let i = 0; i < 5; i++) s.step();
  expect(e.state).toBe("lost");
  for (const k of e.people) if (s.state[k] === CIV) expect(told(s, k, EV_HOME_BURNED)).toBe(true);
}, 300000);

// ---- 0.70 final review fixes
test("0.70 review C1: fire spreads at the same pace at 4x speed (2x tick) and 8x (4x tick)", () => {
  const out: number[] = [];
  for (const mul of [1, 2, 4]) {
    let sum = 0;
    for (const seed of [41, 42]) {
      const s = spreadBattle(seed), [bx, by] = bigPark(s, 4);
      for (let k = 0; k < s.civN; k++) s.state[k] = DEAD;
      (s as any).windNow = () => ({ dir: 0, str: 0 });
      s.lightFire(disc(s, bx + 0.5, by + 0.5, 1), 20, "charge", -1);
      const seen = new Set<number>();
      for (let i = 0; i < ticks(30) / mul; i++) { s.step(C.DT * mul); const g = s.fire; for (let j = 0; j < g.n; j++) seen.add(g.list[j]); }
      sum += seen.size;
    }
    out.push(sum);
  }
  console.log("0.70 review C1 cells caught at 1x/2x/4x tick:", out.join(" "));
  expect(out[1] / out[0]).toBeGreaterThan(0.7); expect(out[1] / out[0]).toBeLessThan(1.4);
  expect(out[2] / out[0]).toBeGreaterThan(0.7); expect(out[2] / out[0]).toBeLessThan(1.4);
}, 300000);

test("0.70 review I1: a civilian the crowd shoved onto fire counts as pushed in, not caught in it", () => {
  const s = battle(5), [x, y] = openRoad(s, 3);
  s.lightFire(disc(s, x + 0.5, y + 0.5, 1.5), 20, "napalm", -1);
  s.step();
  const k = civOutside(s), sh0 = s.stats.c.fireCivShoved ?? 0, lit0 = s.stats.c.fireCivLit ?? 0;
  s.ax[k] = x + 0.5; s.ay[k] = y + 0.5;
  (s as any).shovedIn[k] = 1; // what moveCiv marks when the crowd's push carries someone onto a burning cell
  s.step();
  expect(s.state[k]).toBe(DEAD);
  expect((s.stats.c.fireCivShoved ?? 0) - sh0).toBe(1);
  expect((s.stats.c.fireCivLit ?? 0) - lit0).toBe(0);
  expect((s as any).shovedIn[k]).toBe(0);
});

test("0.70 review I3: people sheltering for an event not yet called leave when their building burns; the event is dropped", () => {
  const c = C.CITIES[0];
  const s = new Sim(c.seed, { recipe: c.recipe, difficulty: "medium", budget: 400_000_000, mutators: ["battle_events"] } as any);
  s.setStartTime(600);
  expect(s.setZone([[165, 82], [217, 82], [217, 130], [165, 130]])).toBeNull();
  s.startBattle(); s.dev.bites = false; s.dev.fireSpread = false;
  for (let i = 0; i < 5; i++) s.step();
  const e = s.bev!.events.find(v => v.state === "reserved" && v.kind !== "power");
  if (!e) return;
  const bid = s.bevBuilding(e); expect(bid).toBeGreaterThanOrEqual(0);
  const cells: number[] = []; for (let i = 0; i < s.map.tile.length; i++) if (s.buildingId[i] === bid) cells.push(i);
  s.lightFire(Int32Array.from(cells), 120, "charge", -1);
  for (let i = 0; i < 5; i++) s.step();
  expect(e.state).toBe("lost");
  for (const k of e.people) if (s.state[k] === CIV) { expect(s.bevMark![k]).toBe(0); expect(told(s, k, EV_HOME_BURNED)).toBe(true); }
}, 300000);

// ---- 0.70.1 minors
import { storyLine } from "../src/people";
test("0.70.1: the fire story fits where they were: home, a building they sheltered in, or away from home", () => {
  expect(storyLine(EV_HOME_BURNED, 0)).toBe("the house caught fire: ran for it");
  expect(storyLine(EV_HOME_BURNED, 1)).toBe("the building caught fire: got out");
  expect(storyLine(EV_HOME_BURNED, 2)).toBe("heard the house was burning: headed for the zone instead");
});

test("0.70.1: wall and gate cells carry no fuel once the battle starts (walls are masonry)", () => {
  const s = new Sim(7);
  const cx = s.w / 2, cy = s.h / 2, half = 25;
  expect(s.setZone([[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half]])).toBeNull();
  const walls: number[] = []; for (let i = 0; i < s.inZone.length; i++) if (s.inZone[i] === 2 || s.inZone[i] === 3) walls.push(i);
  expect(walls.length).toBeGreaterThan(0);
  for (const c of walls) s.fire.fuel[c] = 1; // as if a park under the wall
  s.startBattle();
  for (const c of walls) expect(s.fire.fuel[c]).toBe(0);
});

// ---- 0.71 Task 1: doused buildings, wet cells and strike ignitions
import { douse, dryTick } from "../src/fire";
test("0.71: a doused building cell is scorched, not gutted; burning out later guts it once", () => {
  const s = spreadBattle(46), [bx, by] = deepBuilding(s), c = s.idx(bx, by);
  for (let k = 0; k < s.civN; k++) s.state[k] = DEAD;
  s.dev.fireSpread = false;
  s.lightFire(Int32Array.of(c), 60, "charge", -1);
  s.step();
  const g0 = s.fireGutted;
  douse(s.fire, s, [c], 0, 999, 2);
  s.step();
  expect(s.fire.t[c]).toBe(0);
  expect(s.damage[c]).toBe(C.FIRE_SCORCH_DMG);
  expect(s.fireGutted).toBe(g0);
  dryTick(s.fire, 255);
  const si = s.stats.strikes.length; s.stats.strikes.push({ ...(s.stats.strikes[0] ?? {}), kind: "firecharge", burned: 0 } as any);
  s.lightFire(Int32Array.of(c), 1, "charge", si); // a building burns its own time
  for (let i = 0; i < ticks(burnSeconds(s.fire, s, c) * 1.2 + 3); i++) s.step();
  expect(s.fire.t[c]).toBe(0);
  expect(s.fireGutted).toBe(g0 + 1);
  expect(s.damage[c]).toBeGreaterThanOrEqual(C.FIRE_GUT_DMG);
  expect(s.stats.strikes[si].burned).toBe(1); // 0.71.2: credited to the strike that relit it, once
}, 120000);

test("0.71: a nuke's ignition skips wet cells", () => {
  const s = spreadBattle(47), [bx, by] = deepBuilding(s, 3);
  const cells = disc(s, bx + 0.5, by + 0.5, 3);
  douse(s.fire, s, cells, 0, 0, 60);
  s.igniteDisc(bx + 0.5, by + 0.5, 3, () => 1, "nuke", -1);
  for (const c of cells) expect(s.fire.t[c]).toBe(0);
  s.igniteTries(bx + 0.5, by + 0.5, 3, 40, "blast", -1);
  for (const c of cells) expect(s.fire.t[c]).toBe(0);
});

test("0.71 review I2: a snapshot taken right after water puts fire out (people on errands) replays identically", () => {
  const a = pikeDay();
  for (let i = 0; i < 300; i++) a.step();
  const lit: number[] = [];
  for (const c of roadsNearWalkers(a, 20)) { const d = disc(a, (c % a.w) + 0.5, ((c / a.w) | 0) + 0.5, 4); a.lightFire(d, 60, "charge", -1); lit.push(...d); }
  for (let i = 0; i < 40; i++) a.step(); // routes built around the fire
  a.douseCells(Int32Array.from(lit), 255, 255, C.WET_DROP_S, -1, false); // water at the end of a step, as stepPost does it
  const b = decode(encode({ sim: a as any }, new Set([a]))).sim as any as Sim; Object.setPrototypeOf(b, Sim.prototype);
  for (let i = 0; i < 200; i++) { a.step(); b.step(); }
  expect(Array.from(b.ax)).toEqual(Array.from(a.ax));
  expect(Array.from(b.state)).toEqual(Array.from(a.state));
}, 120000);
