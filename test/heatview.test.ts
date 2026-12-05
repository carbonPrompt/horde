// 0.66: the report's interactive kill heatmap (pure parts: heat image, pan/zoom, kills near a point).
import { expect, test } from "bun:test";
import { heatPixels, fitView, zoomAt, panBy, killsNear, kindsNear, clampView, HEAT_NEAR_CELLS } from "../src/heatview";
import * as C from "../src/config";

const W = 40, H = 30;
const grid = (pts: [number, number, number][]) => { const g = new Uint16Array(W * H); for (const [x, y, n] of pts) g[y * W + x] = n; return g; };

test("0.66: heatPixels: nothing where nobody was killed, color where they were", () => {
  const empty = heatPixels(new Uint16Array(W * H), W, H);
  expect(empty.length).toBe(W * H * 4);
  expect(empty.every((v, i) => i % 4 !== 3 || v === 0)).toBe(true);
  const hot = heatPixels(grid([[10, 10, 50]]), W, H);
  expect(hot[(10 * W + 10) * 4 + 3]).toBeGreaterThan(0);
  expect(hot[(20 * W + 30) * 4 + 3]).toBe(0);
});

test("0.66: the readout radius is 20 m", () => { expect(HEAT_NEAR_CELLS).toBe(Math.round(20 / C.CELL_M)); });

test("0.66: zoomAt keeps the map point under the pointer fixed and stays in 1x-8x and inside the map", () => {
  const cw = 400, ch = 300; // canvas px; at z 1 the whole 40x30 map fits: 10 px a cell
  let v = fitView();
  expect(v).toEqual({ z: 1, x: 0, y: 0 });
  const px = 120, py = 90; // map cell (12, 9)
  v = zoomAt(v, 2, px, py, W, H, cw, ch);
  expect(v.z).toBe(2);
  const sc = (cw / W) * v.z;
  expect(v.x + px / sc).toBeCloseTo(12, 6); expect(v.y + py / sc).toBeCloseTo(9, 6);
  for (let i = 0; i < 10; i++) v = zoomAt(v, 2, px, py, W, H, cw, ch);
  expect(v.z).toBe(8);
  for (let i = 0; i < 10; i++) v = zoomAt(v, 0.5, 399, 299, W, H, cw, ch);
  expect(v).toEqual({ z: 1, x: 0, y: 0 });
});

test("0.66: panBy moves by screen pixels and stops at the map's edges", () => {
  const cw = 400, ch = 300;
  let v = zoomAt(fitView(), 4, 200, 150, W, H, cw, ch);
  const x0 = v.x;
  v = panBy(v, -40, 0, W, H, cw, ch); // drag left 40 px = view moves right 1 cell at 40 px a cell
  expect(v.x).toBeCloseTo(x0 + 1, 6);
  v = panBy(v, 1e6, 1e6, W, H, cw, ch);
  expect(v.x).toBe(0); expect(v.y).toBe(0);
  v = panBy(v, -1e6, -1e6, W, H, cw, ch);
  expect(v.x).toBeCloseTo(W - W / 4, 6); expect(v.y).toBeCloseTo(H - H / 4, 6);
});

test("0.66: killsNear sums the kills in a disc", () => {
  const g = grid([[10, 10, 5], [12, 10, 3], [20, 10, 100]]);
  expect(killsNear(g, W, H, 10, 10, 2)).toBe(8);
  expect(killsNear(g, W, H, 10, 10, 1)).toBe(5);
  expect(killsNear(g, W, H, 0, 0, 3)).toBe(0);
  expect(killsNear(g, W, H, 39, 29, 5)).toBe(0); // at the corner, no out-of-range reads
});

test("0.66: kindsNear lists the kinds that killed there, most first", () => {
  const by = { tank: grid([[10, 10, 2]]), garrison: grid([[11, 10, 7]]), mortar: grid([[30, 20, 9]]) };
  expect(kindsNear(by, W, H, 10, 10, 2)).toEqual([["garrison", 7], ["tank", 2]]);
});

test("0.66: a map narrower than the view sits in the middle", () => {
  const v = clampView(fitView(), W, H, 800, 300); // 10 px a cell: the 40-cell map spans 400 of 800 px
  expect(v.x).toBe(-20); expect(v.y).toBe(0);
});
