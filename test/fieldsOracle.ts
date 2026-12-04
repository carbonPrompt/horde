// 0.71.2: the field rebuild as it was in 0.71.1 (the oracle for test/fields.test.ts: the faster one must match bit for bit).
import { walkable, WATER } from "../src/map";
export function oracleFields(s: any, FIELD_STEP: number, FIELD_DIAG: number, FIELD_OCC: number) {
    const cells = s.w * s.h, w = s.w, FS = FIELD_STEP, DG = FIELD_DIAG, OCC = FIELD_OCC;
    const occS = s.occStatic;
    // Dial's bucket queue: costs are small integers, so a ring of buckets replaces a heap.
    const RING = DG + OCC + 1;
    const pass = new Uint8Array(cells);
    // neighbor offsets: 4 straight then 4 diagonal
    const ODX = [1, -1, 0, 0, 1, 1, -1, -1], ODY = [0, 0, 1, -1, 1, -1, 1, -1];
    const run = (field: Uint16Array, infected: boolean, swim: boolean) => {
      field.fill(65535);
      const tile = s.map.tile, zone = s.inZone, hp = s.wallHp, h = s.h, blk = s.fire.t;
      for (let n = 0; n < cells; n++) {
        const t = tile[n];
        if (!walkable(t) && !(swim && t === WATER)) { pass[n] = 0; continue; }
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
      for (let d = 0; pending > 0; d++) {
        const b = buckets[d % RING];
        while (b.length) {
          const c = b.pop()!; pending--;
          if (field[c] !== d) continue; // stale entry
          const cx = c % w, cy = (c / w) | 0;
          for (let j = 0; j < 8; j++) {
            const nx = cx + ODX[j], ny = cy + ODY[j];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const n = ny * w + nx;
            if (!pass[n]) continue;
            if (j >= 4 && (!pass[cy * w + nx] || !pass[ny * w + cx])) continue; // no corner cutting
            const nd = d + (j >= 4 ? DG : FS) + (occS[n] ? OCC : 0);
            if (nd < field[n] && nd < 65535) { field[n] = nd; buckets[nd % RING].push(n); pending++; }
          }
        }
      }
    };
    const hyp = (a: number, b: number) => Math.sqrt(a * a + b * b);
    const downhill = (field: Uint16Array, x: number, y: number): [number, number] | null => {
    const f0 = field[s.idx(x, y)];
    if (f0 === 65535 || f0 === 0) return null;
    let gx = 0, gy = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) continue;
      const f = field[s.idx(nx, ny)];
      if (f === 65535 || f >= f0) continue;
      if (dx && dy && (field[s.idx(x + dx, y)] === 65535 || field[s.idx(x, y + dy)] === 65535)) continue;
      const wgt = (f0 - f) / (dx && dy ? 1.414 : 1);
      gx += dx * wgt; gy += dy * wgt;
    }
    const l = hyp(gx, gy);
    return l < 1e-6 ? null : [gx / l, gy / l];
    };
    const dirs = (f: Uint16Array) => {
      const dir = new Float32Array(cells * 2);
      for (let i = 0; i < cells; i++) { if (f[i] === 65535 || f[i] === 0) continue; const d = downhill(f, i % s.w, (i / s.w) | 0); dir[2 * i] = d ? d[0] : 0; dir[2 * i + 1] = d ? d[1] : 0; }
      return dir;
    };
    const civ = new Uint16Array(cells), inf = new Uint16Array(cells), swim = new Uint16Array(cells);
    run(civ, false, false); run(inf, true, false); run(swim, true, true);
    return { civField: civ, infField: inf, swimField: swim, civDir: dirs(civ), infDir: dirs(inf), swimDir: dirs(swim) };
}
