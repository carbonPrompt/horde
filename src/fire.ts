// 0.69: fire grid. One byte per cell: burn time left in FIRE_Q-second quanta (0 = not burning), plus the list of
// burning cells so the update walks only those. Fires are lit by events (a napalm strip, a fire charge, a depot, a
// strike); each event is a FireSrc that carries the kill credit. Plain data (no class), so battle snapshots carry it.
// Infected read the byte under them as they walk and burn (fire is never a wall to them).
// 0.70: fire spreads. Each cell has a fuel class (buildings burn long, parks fast, the rest not at all); burning cells
// light fuel within reach, stretched downwind; a cell that burned out keeps no fuel. A cell is closed to civilians
// exactly while it burns. Spread cells inherit the source of the fire that lit them, so kill credit follows the fire.
import * as C from "./config";
import { walkable, BUILDING, PARK, WATER } from "./map";

export const FUEL_NONE = 0, FUEL_PARK = 1, FUEL_BLD = 2;

/** One fire event. cells: the cells it lit itself (spread cells are not listed; they point back here through src). */
export interface FireSrc { kind: "napalm" | "charge" | "depot" | "nuke" | "blast" | "spark"; strike: number; cells: Int32Array }
export interface FireGrid {
  t: Uint8Array; // quanta of burn left per cell
  src: Uint16Array; // per cell: index into srcs of the fire that lit it (valid while t > 0)
  list: Int32Array; n: number; // the cells burning now (list[0..n))
  srcs: FireSrc[];
  lit: number; // fire events lit so far (sound and drawing notice new ones)
  fuel: Uint8Array; // 0.70: FUEL_* per cell (FUEL_NONE once burned out)
  out: number[]; // 0.70: cells that went out since the sim last drained this
  // Civilians: heat is cells to the nearest burning cell up to FIRE_FEAR (255 beyond), rebuilt by fireHeatTick
  // inside the box of cells that lit or went out since last time.
  heat: Uint8Array;
  dirty: number[] | null; // [x0, y0, x1, y1] of cells lit or gone out since the last fireHeatTick
  // 0.71: water. wet: seconds (FIRE_Q quanta) a cell stays wet; a wet cell can't catch from spread or a strike.
  wet: Uint8Array; wetList: Int32Array; wetN: number;
  doused: number[]; // building cells put out (fuel kept) since the sim last drained this
}
/** 0.70: the wind. dir: the way it blows toward (radians, map axes); str 0 calm, 1 light, 2 strong. */
export interface Wind { dir: number; str: 0 | 1 | 2 }

interface GridHost { w: number; h: number; map: { tile: Uint8Array } }
interface FuelHost { w: number; h: number; map: { tile: Uint8Array; height: Uint8Array } }

export function makeFireGrid(cells: number): FireGrid {
  return { t: new Uint8Array(cells), src: new Uint16Array(cells), list: new Int32Array(1024), n: 0, srcs: [], lit: 0,
    fuel: new Uint8Array(cells), out: [], heat: new Uint8Array(cells).fill(255), dirty: null,
    wet: new Uint8Array(cells), wetList: new Int32Array(256), wetN: 0, doused: [] };
}

/** 0.70.1: a building cell that burned out (its fuel spent): drawn charred. Heavy blast damage alone is not gutting. */
export function isGutted(g: FireGrid, tile: Uint8Array, c: number): boolean { return tile[c] === BUILDING && g.fuel[c] === FUEL_NONE && g.t[c] === 0; }

/** 0.70: fuel from the map: buildings and parks burn, everything else doesn't. */
export function initFuel(g: FireGrid, host: FuelHost): void {
  const tile = host.map.tile;
  for (let i = 0; i < g.fuel.length; i++) g.fuel[i] = tile[i] === BUILDING ? FUEL_BLD : tile[i] === PARK ? FUEL_PARK : FUEL_NONE;
}

/** 0.70: seconds a cell lit by spread or a strike burns: parks FIRE_PARK_S, buildings longer by floors (fits the byte). */
export function burnSeconds(g: FireGrid, host: FuelHost, c: number): number {
  if (g.fuel[c] === FUEL_PARK) return C.FIRE_PARK_S;
  return Math.min(250 * C.FIRE_Q, C.FIRE_BLD_S + host.map.height[c] * C.FIRE_BLD_PER_FLOOR_S);
}

/** Cells whose centers lie within r of (x, y), clipped to the map. */
export function disc(sim: GridHost, x: number, y: number, r: number): Int32Array {
  const out: number[] = [], r2 = r * r;
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(sim.w - 1, Math.ceil(x + r));
  const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(sim.h - 1, Math.ceil(y + r));
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const dx = cx + 0.5 - x, dy = cy + 0.5 - y;
    if (dx * dx + dy * dy <= r2) out.push(cy * sim.w + cx);
  }
  return Int32Array.from(out);
}

/** Light `cells` for about `seconds` (each cell 0.85..1.15 of it, from rand, so a fire dies out raggedly), or for
 *  `seconds(c)` per cell. Water doesn't burn; buildings burn at least their own time (0.70.1); open ground burns for the event's time. A cell
 *  already burning keeps the longer of the two. */
export function light(g: FireGrid, sim: FuelHost, cells: ArrayLike<number>, seconds: number | ((c: number) => number), src: FireSrc, rand: () => number): void {
  const si = g.srcs.length;
  g.srcs.push(src); g.lit++;
  const tile = sim.map.tile, mine: number[] = []; let dried = false;
  for (let j = 0; j < cells.length; j++) {
    const c = cells[j];
    if (!walkable(tile[c]) && g.fuel[c] !== FUEL_BLD) continue;
    mine.push(c);
    let sec = typeof seconds === "number" ? seconds : seconds(c);
    if (g.fuel[c] === FUEL_BLD) sec = Math.max(sec, burnSeconds(g, sim, c)); // 0.70.1: a building burns its own time, however short the strike
    const q = Math.min(255, Math.max(1, Math.round((sec * (0.85 + 0.3 * rand())) / C.FIRE_Q)));
    if (g.t[c] === 0) push(g, c);
    if (q >= g.t[c]) { g.t[c] = q; g.src[c] = si; }
    if (g.wet[c]) { g.wet[c] = 0; dried = true; } // 0.71: the player's own fire lights a wet cell and dries it
  }
  if (dried) { let m = 0; for (let j = 0; j < g.wetN; j++) if (g.wet[g.wetList[j]]) g.wetList[m++] = g.wetList[j]; g.wetN = m; } // (off the list too: soaked again, it is listed once)
  src.cells = Int32Array.from(mine);
  if (mine.length) grow(g, sim.w, mine);
}

function push(g: FireGrid, c: number) {
  if (g.n === g.list.length) { const l = new Int32Array(g.list.length * 2); l.set(g.list); g.list = l; }
  g.list[g.n++] = c;
}

function grow(g: FireGrid, w: number, cells: ArrayLike<number>) {
  const d = g.dirty ?? (g.dirty = [Infinity, Infinity, -1, -1]);
  for (let j = 0; j < cells.length; j++) {
    const x = cells[j] % w, y = (cells[j] / w) | 0;
    if (x < d[0]) d[0] = x; if (y < d[1]) d[1] = y; if (x > d[2]) d[2] = x; if (y > d[3]) d[3] = y;
  }
}

let heatDist = new Uint8Array(0), heatQ = new Int32Array(0); // scratch for fireHeatTick (not sim state)
/** If any cell lit or went out since last time, rebuild the heat around them. Returns the changed box
 *  [x0, y0, x1, y1] (heat margin included) for the route fields, or null. */
export function fireHeatTick(g: FireGrid, sim: GridHost): number[] | null {
  if (!g.dirty) return null;
  const F = C.FIRE_FEAR, w = sim.w, h = sim.h, d = g.dirty;
  g.dirty = null;
  const x0 = Math.max(0, d[0] - F), y0 = Math.max(0, d[1] - F), x1 = Math.min(w - 1, d[2] + F), y1 = Math.min(h - 1, d[3] + F);
  // seeds may sit up to F outside the rewritten box and still reach into it
  const sx0 = Math.max(0, x0 - F), sy0 = Math.max(0, y0 - F), sx1 = Math.min(w - 1, x1 + F), sy1 = Math.min(h - 1, y1 + F);
  const sw = sx1 - sx0 + 1, sh = sy1 - sy0 + 1, N = sw * sh;
  if (heatDist.length < N) { heatDist = new Uint8Array(N); heatQ = new Int32Array(N); } // 0.70.1: scratch reused between calls
  const dist = heatDist, q = heatQ;
  dist.fill(255, 0, N);
  let qh = 0, qt = 0;
  for (let y = sy0; y <= sy1; y++) for (let x = sx0; x <= sx1; x++) if (g.t[y * w + x]) { const l = (y - sy0) * sw + x - sx0; dist[l] = 0; q[qt++] = l; }
  while (qh < qt) {
    const l = q[qh++], lx = l % sw, ly = (l / sw) | 0, nd = dist[l] + 1;
    if (nd > F) continue;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const nx = lx + i, ny = ly + j;
      if ((!i && !j) || nx < 0 || ny < 0 || nx >= sw || ny >= sh) continue;
      const m = ny * sw + nx;
      if (dist[m] > nd) { dist[m] = nd; q[qt++] = m; }
    }
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.heat[y * w + x] = dist[(y - sy0) * sw + x - sx0];
  return [x0, y0, x1, y1];
}

/** Burn `quanta` off every listed cell and drop the ones that went out (0.70: spent, reported in g.out). */
export function tickFire(g: FireGrid, quanta: number, w: number): void {
  let m = 0;
  for (let j = 0; j < g.n; j++) {
    const c = g.list[j], v = g.t[c] - quanta;
    if (v > 0) { g.t[c] = v; g.list[m++] = c; }
    else {
      g.t[c] = 0; g.fuel[c] = FUEL_NONE; g.out.push(c);
      const d = g.dirty ?? (g.dirty = [Infinity, Infinity, -1, -1]), x = c % w, y = (c / w) | 0; // (the box grown in place: no array per cell)
      if (x < d[0]) d[0] = x; if (y < d[1]) d[1] = y; if (x > d[2]) d[2] = x; if (y > d[3]) d[3] = y;
    }
  }
  g.n = m;
}

/** 0.71: water on `cells`: burning cells lose knockS seconds of burn (building cells bldKnockS); one that reaches 0
 *  goes out with its fuel kept (doused building cells are reported in g.doused, not g.out). Every cell that isn't
 *  water stays wet for at least wetS. Returns the cells put out. */
export function douse(g: FireGrid, sim: GridHost, cells: ArrayLike<number>, knockS: number, bldKnockS: number, wetS: number): number {
  const tile = sim.map.tile, w = sim.w, wq = Math.min(255, Math.round(wetS / C.FIRE_Q));
  let put = 0, gone = false;
  for (let j = 0; j < cells.length; j++) {
    const c = cells[j];
    if (tile[c] === WATER) continue;
    if (g.t[c]) {
      const k = Math.round((g.fuel[c] === FUEL_BLD ? bldKnockS : knockS) / C.FIRE_Q), v = g.t[c] - k;
      if (v > 0) g.t[c] = v;
      else {
        g.t[c] = 0; put++; gone = true;
        if (g.fuel[c] === FUEL_BLD) g.doused.push(c);
        const d = g.dirty ?? (g.dirty = [Infinity, Infinity, -1, -1]), x = c % w, y = (c / w) | 0;
        if (x < d[0]) d[0] = x; if (y < d[1]) d[1] = y; if (x > d[2]) d[2] = x; if (y > d[3]) d[3] = y;
      }
    }
    if (wq > g.wet[c]) {
      if (g.wet[c] === 0) { if (g.wetN === g.wetList.length) { const l = new Int32Array(g.wetList.length * 2); l.set(g.wetList); g.wetList = l; } g.wetList[g.wetN++] = c; }
      g.wet[c] = wq;
    }
  }
  if (gone) { let m = 0; for (let j = 0; j < g.n; j++) { const c = g.list[j]; if (g.t[c]) g.list[m++] = c; } g.n = m; }
  return put;
}

/** 0.71: wet cells dry by `quanta`; dry ones leave the wet list (also cells napalm already dried). */
export function dryTick(g: FireGrid, quanta: number): void {
  let m = 0;
  for (let j = 0; j < g.wetN; j++) {
    const c = g.wetList[j], v = g.wet[c] - quanta;
    if (v > 0) { g.wet[c] = v; g.wetList[m++] = c; } else g.wet[c] = 0;
  }
  g.wetN = m;
}

/** 0.70: one spread step (see config FIRE_SPREAD_*). Returns the cells lit. Only cells burning at the start spread. */
export function spreadTick(g: FireGrid, sim: FuelHost, wind: Wind, rand: () => number, cap: number): number {
  const w = sim.w, h = sim.h, n0 = g.n, fuel = g.fuel, t = g.t;
  const wr = wind.str === 2 ? C.FIRE_WIND_REACH_STRONG : wind.str === 1 ? C.FIRE_WIND_REACH_LIGHT : 0;
  // over the cap: burning cells are sampled at a stride of n0/cap (from a random start), each that many times as likely,
  // so the expected spread is the (cap/n0)^2 slowdown and the work stays near cap cells a tick (0.70.1: a fractional
  // stride, so just over the cap a cell tries at about its normal odds instead of half the cells at double)
  const m = n0 > cap ? n0 / cap : 1, capScale = n0 <= cap ? 1 : (cap / n0) ** 2 * m, tries = C.FIRE_SPREAD_TRIES;
  let lit = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let jf = m > 1 ? rand() * m : 0; jf < n0; jf += m) {
    const c = g.list[jf | 0], f = fuel[c];
    if (f === FUEL_NONE) continue;
    const cx = c % w, cy = (c / w) | 0, base = f === FUEL_BLD ? C.FIRE_REACH_BLD : C.FIRE_REACH_PARK;
    for (let k = 0; k < tries; k++) {
      const th = rand() * 6.283185307179586, a = Math.cos(th - wind.dir);
      const reach = base * (1 + wr * Math.max(0, a)), d = 1 + rand() * Math.max(0, reach - 1);
      const tx = Math.round(cx + d * Math.cos(th)), ty = Math.round(cy + d * Math.sin(th));
      const roll = rand();
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      const tc = ty * w + tx, tf = fuel[tc];
      if (tf === FUEL_NONE || t[tc] || g.wet[tc]) continue; // 0.71: wet cells don't catch
      const p = (tf === FUEL_BLD ? C.FIRE_IGNITE_BLD : C.FIRE_IGNITE_PARK) * (a < 0 && wind.str > 0 ? C.FIRE_UPWIND_MUL : 1) * capScale;
      if (roll >= p) continue;
      t[tc] = Math.min(255, Math.max(1, Math.round(burnSeconds(g, sim, tc) * (0.85 + 0.3 * rand()) / C.FIRE_Q)));
      g.src[tc] = g.src[c];
      push(g, tc); lit++;
      if (tx < x0) x0 = tx; if (ty < y0) y0 = ty; if (tx > x1) x1 = tx; if (ty > y1) y1 = ty;
    }
  }
  if (lit) { const d = g.dirty ?? (g.dirty = [Infinity, Infinity, -1, -1]); if (x0 < d[0]) d[0] = x0; if (y0 < d[1]) d[1] = y0; if (x1 > d[2]) d[2] = x1; if (y1 > d[3]) d[3] = y1; }
  return lit;
}

/** 0.70: the wind at `time`, from the seed alone (no state): an opening direction and strength, then every
 *  WIND_SHIFT_S a turn of up to WIND_TURN_MAX and, with chance WIND_STR_CHANGE_P, a new strength. */
export function windAt(seed: number, time: number): Wind {
  const h = (a: number, b: number) => { let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(a + 1, 0xc2b2ae35) ^ Math.imul(b + 7, 0x27d4eb2f); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; x = Math.imul(x, 0x297a2d39); x ^= x >>> 15; return (x >>> 0) / 4294967296; };
  const k = Math.max(0, Math.floor(time / C.WIND_SHIFT_S));
  let dir = h(0, 0) * 6.283185307179586, str = Math.floor(h(1, 0) * 3) as 0 | 1 | 2;
  for (let i = 1; i <= k; i++) {
    dir += (h(2, i) * 2 - 1) * C.WIND_TURN_MAX;
    if (h(3, i) < C.WIND_STR_CHANGE_P) str = Math.min(2, Math.floor(h(4, i) * 3)) as 0 | 1 | 2;
  }
  return { dir: Math.atan2(Math.sin(dir), Math.cos(dir)), str };
}

export function burning(g: FireGrid, i: number): boolean { return g.t[i] > 0; }

/** 0.69: the burning cells as one RGBA image (a pixel per cell) over their bounding box, or null when nothing burns.
 *  Color by burn left: fresh fire yellow-orange flames, then orange, the last 2 s deep red embers fading. Each cell
 *  flickers on its own (a hash of the cell and its burn left, so it changes every quantum). */
export function fireImageBox(g: FireGrid, w: number): { x0: number; y0: number; w: number; h: number; rgba: Uint8ClampedArray } | null {
  if (!g.n) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let j = 0; j < g.n; j++) { const c = g.list[j], x = c % w, y = (c / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, rgba = new Uint8ClampedArray(bw * bh * 4), late = 2 / C.FIRE_Q;
  for (let j = 0; j < g.n; j++) {
    const c = g.list[j], t = g.t[c], o = (((c / w) | 0) - y0) * bw + (c % w) - x0, p = o * 4;
    const nz = ((Math.imul(c ^ (t * 2654435761), 1597334677) >>> 24) & 255) / 255; // 0..1 per cell, per quantum
    if (t > late) {
      const k = Math.min(1, (t - late) / 40); // 1 fresh .. 0 dying down
      rgba[p] = 255; rgba[p + 1] = 70 + 120 * k * (0.55 + 0.45 * nz) + 40 * nz; rgba[p + 2] = 10 + 40 * k * nz; rgba[p + 3] = 200 + 45 * nz;
      if (g.fuel[c] === FUEL_BLD) { rgba[p + 1] = 45 + (110 + 25 * k) * nz; rgba[p + 2] = 8 + 30 * nz * nz; rgba[p + 3] = 255; } // 0.70: a burning building: solid, mottled red to orange
    } else { const k = t / late; rgba[p] = 150 + 90 * k; rgba[p + 1] = 20 + 50 * k * nz; rgba[p + 2] = 0; rgba[p + 3] = 80 + 130 * k; }
  }
  return { x0, y0, w: bw, h: bh, rgba };
}
