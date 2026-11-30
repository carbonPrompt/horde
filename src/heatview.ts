// 0.66: the after-action report's kill heatmap: a map view you can drag, zoom and point at. Pure parts (no DOM):
// the heat image, the pan/zoom view and the kills near a point. main.ts draws the canvas and wires the pointer.
import * as C from "./config";

/** Kills within this many cells of the pointer go in the readout (20 m). */
export const HEAT_NEAR_CELLS = Math.round(20 / C.CELL_M);
export const HEAT_ZOOM_MAX = 8;

/** RGBA pixels (one per map cell) of the smoothed kill density, log scaled: purple, then red, orange, white at the
 *  hottest. Transparent where nobody was killed. (The 0.57 in-game heatmap, moved here so both views share it.) */
export function heatPixels(grid: ArrayLike<number>, w: number, h: number): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  const blur = new Float32Array(w * h);
  let maxV = 1;
  // 3x3 smoothed kill density so single-cell shots form clear heat blobs
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const sum = grid[i] * 3 + grid[i - 1] + grid[i + 1] + grid[i - w] + grid[i + w] +
        (grid[i - w - 1] + grid[i - w + 1] + grid[i + w - 1] + grid[i + w + 1]) * 0.5;
      if (sum > 0) { blur[i] = sum; if (sum > maxV) maxV = sum; }
    }
  }
  const logMax = Math.log1p(maxV);
  for (let i = 0; i < w * h; i++) {
    if (blur[i] <= 0) continue;
    const k = Math.min(1, Math.log1p(blur[i]) / logMax);
    let r = 0, g = 0, b = 0;
    if (k < 0.45) { const u = k / 0.45; r = Math.round(140 + 115 * u); g = Math.round(20 + 60 * u); b = Math.round(180 * (1 - u * 0.6)); }
    else if (k < 0.8) { const u = (k - 0.45) / 0.35; r = 255; g = Math.round(80 + 140 * u); b = Math.round(70 * (1 - u)); }
    else { const u = (k - 0.8) / 0.2; r = 255; g = Math.round(220 + 35 * u); b = Math.round(220 * u); }
    d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = Math.round(55 + 175 * k);
  }
  return d;
}

/** The view: zoom (1 = the whole map fits the canvas) and the map cell at the canvas's top-left corner. */
export interface View { z: number; x: number; y: number }
export const fitView = (): View => ({ z: 1, x: 0, y: 0 });
/** Canvas pixels per map cell at zoom z. */
export const viewScale = (z: number, w: number, h: number, cw: number, ch: number) => Math.min(cw / w, ch / h) * z;
/** The view kept inside the map; along an axis where the whole map fits, the map is centered. */
export function clampView(v: View, w: number, h: number, cw: number, ch: number): View {
  const s = viewScale(v.z, w, h, cw, ch), vw = cw / s, vh = ch / s;
  const ax = (o: number, size: number, vis: number) => (vis >= size ? (size - vis) / 2 : Math.min(size - vis, Math.max(0, o)));
  return { z: v.z, x: ax(v.x, w, vw), y: ax(v.y, h, vh) };
}
/** Zoom by `factor` about canvas point (px, py): the map point under it stays put. Zoom stays in 1..HEAT_ZOOM_MAX. */
export function zoomAt(v: View, factor: number, px: number, py: number, w: number, h: number, cw: number, ch: number): View {
  const s = viewScale(v.z, w, h, cw, ch), mx = v.x + px / s, my = v.y + py / s;
  const z = Math.min(HEAT_ZOOM_MAX, Math.max(1, v.z * factor)), s2 = viewScale(z, w, h, cw, ch);
  return clampView({ z, x: mx - px / s2, y: my - py / s2 }, w, h, cw, ch);
}
/** Drag by (dx, dy) canvas pixels: the map follows the pointer. */
export function panBy(v: View, dx: number, dy: number, w: number, h: number, cw: number, ch: number): View {
  const s = viewScale(v.z, w, h, cw, ch);
  return clampView({ z: v.z, x: v.x - dx / s, y: v.y - dy / s }, w, h, cw, ch);
}

/** Kills in the disc of radius r cells around cell (x, y). */
export function killsNear(grid: ArrayLike<number>, w: number, h: number, x: number, y: number, r: number): number {
  let n = 0;
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(w - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(h - 1, Math.ceil(y + r));
  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) if ((xx - x) ** 2 + (yy - y) ** 2 <= r * r) n += grid[yy * w + xx];
  return n;
}
/** The unit kinds that killed in that disc, with their kills, most first (kinds with none left out). */
export function kindsNear(byKind: Partial<Record<string, ArrayLike<number>>>, w: number, h: number, x: number, y: number, r: number): [string, number][] {
  const out: [string, number][] = [];
  for (const [k, g] of Object.entries(byKind)) { if (!g) continue; const n = killsNear(g, w, h, x, y, r); if (n > 0) out.push([k, n]); }
  return out.sort((a, b) => b[1] - a[1]);
}
