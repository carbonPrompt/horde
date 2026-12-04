// 0.71.2: the faster field rebuild gives exactly what the 0.71.1 one did (bit for bit), on maps with water, breaches,
// fire and standing units.
import { expect, test } from "bun:test";
import { Sim, FIELD_STEP, FIELD_DIAG, FIELD_OCC } from "../src/sim";
import { rng, WATER, ROAD, BUILDING, PARK } from "../src/map";
import { oracleFields } from "./fieldsOracle";

const KEYS = ["civField", "infField", "swimField", "civDir", "infDir", "swimDir"] as const;
for (const seed of [1, 7, 42, 99, 1234, 5]) test(`fields match the oracle (seed ${seed})`, () => {
  const s = new Sim(seed) as any, r = rng(seed * 31 + 7), cx = s.w >> 1, cy = s.h >> 1;
  s.setZone([[cx - 22, cy - 18], [cx + 22, cy - 18], [cx + 22, cy + 18], [cx - 22, cy + 18]]);
  s.startBattle();
  let differs = 0;
  for (let round = 0; round < 4; round++) {
    // lakes and channels (some through the zone and at the map edge), rubble, open ground, fire, breaches, units
    for (let k = 0; k < 14; k++) {
      const x0 = (r() * s.w) | 0, y0 = (r() * s.h) | 0, bw = 1 + ((r() * 40) | 0), bh = 1 + ((r() * 12) | 0), t = [WATER, WATER, ROAD, BUILDING, PARK][(r() * 5) | 0];
      for (let y = y0; y < Math.min(s.h, y0 + bh); y++) for (let x = x0; x < Math.min(s.w, x0 + bw); x++) s.map.tile[y * s.w + x] = t;
    }
    for (let n = 0; n < s.w * s.h; n++) {
      if (s.inZone[n] >= 2 && r() < 0.15) s.wallHp[n] = r() < 0.5 ? 0 : 50;
      s.fire.t[n] = r() < 0.02 ? 9 : 0; s.occStatic[n] = r() < 0.01 ? 1 : 0;
    }
    s.buildFields();
    const o = oracleFields(s, FIELD_STEP, FIELD_DIAG, FIELD_OCC) as any;
    for (const k of KEYS) expect(Buffer.compare(Buffer.from(s[k].buffer), Buffer.from(o[k].buffer)), `${k} round ${round}`).toBe(0);
    for (let n = 0; n < s.w * s.h; n++) if (s.swimField[n] !== s.infField[n]) differs++;
  }
  expect(differs).toBeGreaterThan(0); // (the maps exercise the swim part)
}, 120000);
