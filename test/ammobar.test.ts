// 0.75.1: a vehicle's ammo bar is its whole load, with a notch per belt (a spent belt read as the vehicle running dry)
import { test, expect } from "bun:test";
import { ammoBar } from "../src/hud";
import * as C from "../src/config";

test("a full APC load with one belt fired still reads two-thirds full, notches at each belt", () => {
  const mag = C.UNITS.apc.ammo, spares = C.BASIC_LOAD_VEHICLE;
  expect(ammoBar(mag, mag * spares, mag, spares).k).toBe(1);
  const b = ammoBar(0, mag * spares, mag, spares);
  expect(b.k).toBeCloseTo(spares / (1 + spares), 6);
  expect(b.notches.length).toBe(spares);
  expect(b.notches[0]).toBeCloseTo(1 / (1 + spares), 6);
});

test("crates beyond the basic load stretch the bar instead of overflowing it", () => {
  const b = ammoBar(300, 1200, 300, 2);
  expect(b.k).toBe(1);
  expect(b.notches.length).toBe(4);
  expect(ammoBar(0, 0, 300, 2).k).toBe(0);
});
