// 0.73: the route-field rebuild as a pure function of plain arrays, so a Worker can run it off the main thread
// (src/fieldsWorker.ts) and the Sim can run the very same code when the worker's answer isn't back in time.
// The body is Sim.buildFields as it stood in 0.72.0, moved unchanged: same rules, same order, same bits.
import { walkable, WATER } from "./tiles";

/** Distance-field units (see sim.ts): a straight step, a diagonal (~sqrt 2) and a cell under a standing ground unit. */
export const FIELD_STEP = 10, FIELD_DIAG = 14, FIELD_OCC = 300;

/** What a rebuild reads: copies taken when it starts (the live arrays go on changing while a worker builds). */
export interface FieldInputs {
  w: number; h: number;
  tile: Uint8Array; inZone: Uint8Array; wallHp: Float32Array; fireT: Uint8Array; occStatic: Uint8Array;
  gateClearDepth: number; // C.GATE_CLEAR_DEPTH (moddable, and a worker has no mods: passed in)
}
export interface FieldOutputs {
  civField: Uint16Array; civDir: Float32Array; infField: Uint16Array; infDir: Float32Array;
  swimField: Uint16Array; swimDir: Float32Array; depth: Uint8Array; apcField: Uint16Array;
}
export const FIELD_OUT_KEYS = ["civField", "civDir", "infField", "infDir", "swimField", "swimDir", "depth", "apcField"] as const;

const hyp = (a: number, b: number) => Math.sqrt(a * a + b * b);

/** Smooth direction down a distance field at (x,y): a weighted sum over the 8 neighbors, so crowds spread
 *  over the whole street instead of marching in one line. Returns [dx,dy] or null at the goal / off-field. */
export function downhillAt(field: Uint16Array, w: number, h: number, x: number, y: number, tie = false): [number, number] | null {
  const f0 = field[y * w + x];
  if (f0 === 65535 || f0 === 0) return null;
  let gx = 0, gy = 0, bx = 0, by = 0, bf = f0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    const f = field[ny * w + nx];
    if (f === 65535 || f >= f0) continue;
    if (dx && dy && (field[y * w + x + dx] === 65535 || field[(y + dy) * w + x] === 65535)) continue;
    const wgt = (f0 - f) / (dx && dy ? 1.414 : 1);
    gx += dx * wgt; gy += dy * wgt;
    if (f < bf) { bf = f; bx = dx; by = dy; }
  }
  const l = hyp(gx, gy);
  if (tie && l < 1e-6 && (bx || by)) { const m = hyp(bx, by); return [bx / m, by / m]; } // 0.71.4: a unit's two equal ways around (a fire, a block) cancel out: take the first (people's fields unchanged)
  return l < 1e-6 ? null : [gx / l, gy / l];
}

/** The direction down `f` for every cell: downhillAt() on each, written out flat (0.71.2; the same sums in the same
 *  order, so the same bits). `only` limits it to those cells (only[from..to)). */
export function fieldDirs(f: Uint16Array, dir: Float32Array, w: number, h: number, only: Int32Array | null = null, from = 0, to = w * h) {
  for (let q = from; q < to; q++) {
    const i = only ? only[q] : q, f0 = f[i];
    if (f0 === 65535 || f0 === 0) { dir[2 * i] = 0; dir[2 * i + 1] = 0; continue; }
    const x = i % w, y = (i / w) | 0;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { const d = downhillAt(f, w, h, x, y); dir[2 * i] = d ? d[0] : 0; dir[2 * i + 1] = d ? d[1] : 0; continue; }
    const n = f[i - w], west = f[i - 1], e = f[i + 1], s = f[i + w];
    let gx = 0, gy = 0, v = 0;
    // (f < f0 also rules out 65535; a diagonal needs both its straight neighbors on the field)
    v = f[i - w - 1]; if (v < f0 && west !== 65535 && n !== 65535) { v = (f0 - v) / 1.414; gx -= v; gy -= v; }
    if (n < f0) gy -= f0 - n;
    v = f[i - w + 1]; if (v < f0 && e !== 65535 && n !== 65535) { v = (f0 - v) / 1.414; gx += v; gy -= v; }
    if (west < f0) gx -= f0 - west;
    if (e < f0) gx += f0 - e;
    v = f[i + w - 1]; if (v < f0 && west !== 65535 && s !== 65535) { v = (f0 - v) / 1.414; gx -= v; gy += v; }
    if (s < f0) gy += f0 - s;
    v = f[i + w + 1]; if (v < f0 && e !== 65535 && s !== 65535) { v = (f0 - v) / 1.414; gx += v; gy += v; }
    const l = hyp(gx, gy);
    if (l < 1e-6) { dir[2 * i] = 0; dir[2 * i + 1] = 0; } else { dir[2 * i] = gx / l; dir[2 * i + 1] = gy / l; }
  }
}

/** Copy what a rebuild reads out of the live state. */
export function fieldInputs(w: number, h: number, tile: Uint8Array, inZone: Uint8Array, wallHp: Float32Array, fireT: Uint8Array,
  occStatic: Uint8Array, gateClearDepth: number): FieldInputs {
  return { w, h, tile: tile.slice(), inZone: inZone.slice(), wallHp: wallHp.slice(), fireT: fireT.slice(), occStatic: occStatic.slice(), gateClearDepth };
}

/** Distance fields (0.28): 8-way with true diagonal costs, Dial's bucket queue. Civilians head for the interior
 *  (through gates and breaches, never active fire); infected for the standing perimeter and the interior;
 *  swimmers as the infected with water open; depth = steps in from the perimeter; the APC field = 4-way to the
 *  interior over streets standing walls don't block. Writes into `out` when given (same sizes), else new arrays. */
export function computeFields(inp: FieldInputs, out?: FieldOutputs): FieldOutputs {
  const { w, h: H } = inp, cells = w * H, FS = FIELD_STEP, DG = FIELD_DIAG, OCC = FIELD_OCC;
  const o: FieldOutputs = out ?? {
    civField: new Uint16Array(cells), civDir: new Float32Array(cells * 2), infField: new Uint16Array(cells), infDir: new Float32Array(cells * 2),
    swimField: new Uint16Array(cells), swimDir: new Float32Array(cells * 2), depth: new Uint8Array(cells), apcField: new Uint16Array(cells),
  };
  const occS = inp.occStatic, tile = inp.tile, zone = inp.inZone, hp = inp.wallHp, blk = inp.fireT;
  // Dial's bucket queue: costs are small integers, so a ring of buckets replaces a heap.
  const RING = DG + OCC + 1;
  const pass = new Uint8Array(cells);
  // neighbor offsets: 4 straight then 4 diagonal
  const ODX = [1, -1, 0, 0, 1, 1, -1, -1], ODY = [0, 0, 1, -1, 1, -1, 1, -1];
  const NO = [1, -1, w, -w, w + 1, -w + 1, w - 1, -w - 1]; // (ODX/ODY as cell offsets)
  const flood = (field: Uint16Array, buckets: number[][], pending: number) => {
    for (let d = 0; pending > 0; d++) {
      const b = buckets[d % RING];
      while (b.length) {
        const c = b.pop()!; pending--;
        if (field[c] !== d) continue; // stale entry
        const cx = c % w, cy = (c / w) | 0, inner = cx > 0 && cy > 0 && cx < w - 1 && cy < H - 1;
        for (let j = 0; j < 8; j++) {
          if (!inner) { const nx = cx + ODX[j], ny = cy + ODY[j]; if (nx < 0 || ny < 0 || nx >= w || ny >= H) continue; }
          const n = c + NO[j];
          if (!pass[n]) continue;
          const nd = d + (j >= 4 ? DG : FS) + (occS[n] ? OCC : 0);
          if (nd >= field[n] || nd >= 65535) continue;
          if (j >= 4 && (!pass[c + ODX[j]] || !pass[c + ODY[j] * w])) continue; // no corner cutting
          field[n] = nd; buckets[nd % RING].push(n); pending++;
        }
      }
    }
  };
  const run = (field: Uint16Array, infected: boolean) => {
    field.fill(65535);
    for (let n = 0; n < cells; n++) {
      const t = tile[n];
      if (!walkable(t)) { pass[n] = 0; continue; }
      const z = zone[n];
      pass[n] = infected ? (z === 0 || z === 1 || hp[n] <= 0 ? 1 : 0) : ((z !== 2 || hp[n] <= 0) && !blk[n] ? 1 : 0); // civilians pass gates and breaches (0.69: never active fire)
    }
    const buckets: number[][] = Array.from({ length: RING }, () => []);
    let pending = 0;
    for (let i = 0; i < cells; i++) {
      const z = zone[i];
      if (!walkable(tile[i])) continue;
      // Infected aim at the standing perimeter and the interior; civilians at the interior.
      const seed = infected ? (z === 1 || ((z === 2 || z === 3) && hp[i] > 0)) : z === 1;
      if (seed) { field[i] = 0; buckets[0].push(i); pending++; }
    }
    flood(field, buckets, pending);
  };
  run(o.civField, false);
  fieldDirs(o.civField, o.civDir, w, H);
  run(o.infField, true);
  fieldDirs(o.infField, o.infDir, w, H);
  // 0.71.2: swimmers' field = the infected's, with water open. Opening water only ever shortens routes, and any new
  // step touches or cuts a corner of a water cell, so relaxing outward from the cells beside water is exact.
  const inf = o.infField, sw = o.swimField, swd = o.swimDir;
  sw.set(inf); swd.set(o.infDir);
  let wet = 0;
  for (let n = 0; n < cells; n++) if (tile[n] === WATER && (zone[n] === 0 || zone[n] === 1 || hp[n] <= 0)) { pass[n] = 1; wet++; }
  if (wet) {
    const buckets: number[][] = Array.from({ length: RING }, () => []);
    const start: number[] = [], seen = new Uint8Array(cells);
    for (let n = 0; n < cells; n++) if (tile[n] === WATER && pass[n]) {
      const x = n % w, y = (n / w) | 0;
      for (let j = 0; j < 8; j++) { const nx = x + ODX[j], ny = y + ODY[j]; if (nx < 0 || ny < 0 || nx >= w || ny >= H) continue; const c = ny * w + nx; if (!seen[c] && sw[c] !== 65535) { seen[c] = 1; start.push(c); } }
    }
    // (the ring only holds RING distances at once: feed the starts in as the distance reaches them)
    start.sort((p, q) => sw[p] - sw[q] || p - q);
    const at = start.map(c => inf[c]);
    let pending = 0, si = 0;
    for (let d = 0; pending > 0 || si < start.length; d++) {
      if (pending === 0 && at[si] > d) d = at[si];
      while (si < start.length && at[si] === d) { if (sw[start[si]] === d) { buckets[d % RING].push(start[si]); pending++; } si++; }
      const b2 = buckets[d % RING];
      while (b2.length) {
        const c = b2.pop()!; pending--;
        if (sw[c] !== d) continue;
        const cx = c % w, cy = (c / w) | 0;
        for (let j = 0; j < 8; j++) {
          const nx = cx + ODX[j], ny = cy + ODY[j]; if (nx < 0 || ny < 0 || nx >= w || ny >= H) continue;
          const n = ny * w + nx;
          if (!pass[n]) continue;
          const nd = d + (j >= 4 ? DG : FS) + (occS[n] ? OCC : 0);
          if (nd >= sw[n] || nd >= 65535) continue;
          if (j >= 4 && (!pass[cy * w + nx] || !pass[ny * w + cx])) continue;
          sw[n] = nd; buckets[nd % RING].push(n); pending++;
        }
      }
    }
    // directions only where the field, or a neighbor's, differs from the infected's
    const mark = seen.fill(0); let m = 0; const list = new Int32Array(cells);
    for (let n = 0; n < cells; n++) if (sw[n] !== inf[n]) {
      const x = n % w, y = (n / w) | 0;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(H - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) { const c = yy * w + xx; if (!mark[c]) { mark[c] = 1; list[m++] = c; } }
    }
    fieldDirs(sw, swd, w, H, list, 0, m);
  }
  // 0.28: steps inward from the perimeter for interior cells (0 at walls/gates, 255 = deep or unreachable).
  {
    const depth = o.depth, q = new Int32Array(cells), GCD = inp.gateClearDepth;
    depth.fill(255);
    let qh = 0, qt = 0;
    for (let i = 0; i < cells; i++) if (zone[i] === 2 || zone[i] === 3) { depth[i] = 0; q[qt++] = i; }
    while (qh < qt) {
      const c = q[qh++], cx = c % w, d = depth[c] + 1;
      if (d >= GCD + 1) continue;
      for (const n of [cx > 0 ? c - 1 : -1, cx < w - 1 ? c + 1 : -1, c - w, c + w]) {
        if (n < 0 || n >= cells || depth[n] !== 255 || zone[n] !== 1 || !walkable(tile[n])) continue;
        depth[n] = d; q[qt++] = n;
      }
    }
  }
  // 0.27: ground units drive through our own gates; standing walls stop them (Sim.unitPass).
  {
    const apc = o.apcField, q = new Int32Array(cells);
    apc.fill(65535);
    let qh = 0, qt = 0;
    for (let i = 0; i < cells; i++) if (zone[i] === 1 && walkable(tile[i])) { apc[i] = 0; q[qt++] = i; }
    while (qh < qt) {
      const c = q[qh++], cx = c % w, d = apc[c] + 1;
      for (const n of [cx > 0 ? c - 1 : -1, cx < w - 1 ? c + 1 : -1, c - w, c + w]) {
        if (n < 0 || n >= cells || apc[n] !== 65535 || !(walkable(tile[n]) && !(zone[n] === 2 && hp[n] > 0))) continue;
        apc[n] = d; q[qt++] = n;
      }
    }
  }
  return o;
}
