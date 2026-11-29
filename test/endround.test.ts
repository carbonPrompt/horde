// 0.65: the End round summary (where you stand, who is left behind) and the ask when the zones are empty.
import { expect, test } from "bun:test";
import { Sim, SAFE_CIV, CIV, DEAD } from "../src/sim";
import type { Support } from "../src/sim";
import { BUILDING, WATER } from "../src/map";
import * as C from "../src/config";

function mkPad(): { s: Sim; pad: Support } {
  const s = new Sim(42, { budget: 80_000_000 });
  const cx = s.w >> 1, cy = s.h >> 1, h = 34;
  expect(s.setZone([[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]])).toBeNull();
  let pad: Support | undefined;
  for (let i = 0; i < s.inZone.length && !pad; i++) {
    if (s.inZone[i] !== 1 || s.map.tile[i] !== BUILDING) continue;
    if (!s.placeSupport("evac", i % s.w, (i / s.w) | 0)) pad = s.supports[s.supports.length - 1];
  }
  s.dev.bites = false; s.dev.waves = false;
  s.startBattle();
  return { s, pad: pad! };
}
const run = (s: Sim, sec: number, until?: () => boolean) => { const t0 = s.time; while (s.time < t0 + sec) { s.step(); if (until?.()) return true; } return false; };
const toOutbreak = (s: Sim) => run(s, 120, () => !!s.outbreak);

test("0.65: the summary matches the counts and the score as it stands", () => {
  const { s } = mkPad();
  toOutbreak(s); run(s, 20);
  const c = s.counts(), sum = s.endRoundSummary(), sc = s.scoreNow("", c.safe);
  expect(sum.flown).toBe(s.evacuated);
  expect(sum.inZone).toBe(c.safe);
  expect(sum.outside).toBe(c.civ - c.refusing);
  expect(sum.refusing).toBe(c.refusing);
  expect(sum.score).toBe(sc.score);
  expect(sum.medal).toBe(sc.medal);
  expect(sum.timeS).toBeCloseTo(s.time, 5);
  expect(s.roundDone).toBe(false); // asking does not end it
}, 120000);

test("0.65: split families: some in a zone, some still outside", () => {
  const { s } = mkPad();
  toOutbreak(s);
  let lead = -1;
  for (let k = 0; k < s.civN; k++) if (s.famLead[k] === k && s.famSize[k] >= 2) { lead = k; break; }
  expect(lead).toBeGreaterThanOrEqual(0);
  s.state[lead] = SAFE_CIV; s.state[lead + 1] = CIV; // the head is in, a member is outside
  for (let m = lead + 2; m < lead + s.famSize[lead]; m++) s.state[m] = SAFE_CIV;
  const split = s.endRoundSummary().splitFamilies;
  expect(split).toBeGreaterThanOrEqual(1);
  s.state[lead + 1] = SAFE_CIV; // now all in
  expect(s.endRoundSummary().splitFamilies).toBe(split - 1);
}, 120000);

test("0.65: named people are alive and outside, at most END_NAMED", () => {
  const { s } = mkPad();
  toOutbreak(s); run(s, 10);
  const named = s.endRoundSummary().named;
  expect(named.length).toBeGreaterThan(0);
  expect(named.length).toBeLessThanOrEqual(C.END_NAMED);
  for (const k of named) {
    expect(s.state[k]).toBe(CIV);
    expect(s.inZone[s.idx(s.ax[k] | 0, s.ay[k] | 0)]).not.toBe(1);
  }
}, 120000);

test("0.65: the game asks once when the zones are empty after evacuation, again only after a refill", () => {
  const { s, pad } = mkPad();
  expect(s.offerEnd()).toBe(false); // no lift yet
  toOutbreak(s);
  run(s, 120, () => s.liftsFlown > 0);
  expect(s.liftsFlown).toBeGreaterThan(0);
  // empty the zones; the people still outside are far off (they won't walk in during the test)
  let far = -1, fd = -1;
  for (let i = 0; i < s.inZone.length; i += 7) { if (s.map.tile[i] === BUILDING || s.map.tile[i] === WATER || s.inZone[i]) continue; const d = Math.hypot((i % s.w) - (s.w >> 1), ((i / s.w) | 0) - (s.h >> 1)); if (d > fd) { fd = d; far = i; } }
  let keep = 0;
  for (let k = 0; k < s.civN; k++) {
    if (s.state[k] === SAFE_CIV) s.state[k] = DEAD;
    else if (s.state[k] === CIV) { if (keep++ < 30) { s.ax[k] = (far % s.w) + 0.5; s.ay[k] = ((far / s.w) | 0) + 0.5; } else s.state[k] = DEAD; }
  }
  let asked = 0, at = -1;
  const t0 = s.time;
  for (let t = 0; t < C.ZONE_EMPTY_ASK_S + 4; t += C.DT) {
    for (let k = 0; k < s.civN; k++) if (s.state[k] === SAFE_CIV) s.state[k] = DEAD; // nobody gets in
    s.step(); if (s.offerEnd()) { asked++; at = s.time; }
  }
  expect(asked).toBe(1);
  expect(at - t0).toBeGreaterThanOrEqual(C.ZONE_EMPTY_ASK_S - 0.1);
  for (let t = 0; t < 5; t += C.DT) { for (let k = 0; k < s.civN; k++) if (s.state[k] === SAFE_CIV) s.state[k] = DEAD; s.step(); expect(s.offerEnd()).toBe(false); }
  // someone comes in, then the zone empties again
  let k0 = -1; for (let k = 0; k < s.civN; k++) if (s.state[k] === DEAD) { k0 = k; break; }
  let cell = -1; for (let i = 0; i < s.inZone.length && cell < 0; i++) if (s.inZone[i] === 1 && s.map.tile[i] !== BUILDING && s.map.tile[i] !== WATER) cell = i;
  s.state[k0] = SAFE_CIV; s.ax[k0] = (cell % s.w) + 0.5; s.ay[k0] = ((cell / s.w) | 0) + 0.5;
  expect(s.offerEnd()).toBe(false); // someone is in a zone
  void pad;
  s.state[k0] = DEAD;
  let again = 0;
  for (let t = 0; t < C.ZONE_EMPTY_ASK_S + 2; t += C.DT) { for (let k = 0; k < s.civN; k++) if (s.state[k] === SAFE_CIV) s.state[k] = DEAD; s.step(); if (s.offerEnd()) again++; }
  expect(again).toBe(1);
}, 240000);
