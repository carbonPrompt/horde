// 0.70: how fast a building fire left alone takes its block, and whether the road around it holds.
// Lights one whole building near the middle of the map, in still air and in light wind, with nothing else going on
// (a battle with no infected), and reports when 50% / 90% of its block (the buildings and parks joined to it, roads excluded) has
// caught, and whether anything across a road caught within the run.
// Usage: bun tools/firepace.ts [pike|midtown] [--secs 200]
import * as C from "../src/config";
import { Sim } from "../src/sim";
import { BUILDING, PARK } from "../src/map";
import { loadRealArea } from "../src/realcity/load";
import type { Wind } from "../src/fire";

const which = process.argv[2] ?? "pike", secs = Number(process.argv[process.argv.indexOf("--secs") + 1]) || 200;
for (let i = 2; i < process.argv.length; i++) if (process.argv[i] === "--set") { const [k, v] = process.argv[i + 1].split("="); C.TUNABLE[k][1](Number(v)); }
async function make(): Promise<Sim> {
  if (which === "midtown") {
    const area = C.REAL_CITIES.find(c => c.id === "manhattan")!.areas!.find(a => a.key.includes("midtown"))!;
    await loadRealArea(area.key);
    return new Sim(area.seed, { realArea: area.key, sites: area.sites, budget: area.budget } as any);
  }
  const c = C.CITIES.find(c => c.id === "pike-landing")!;
  return new Sim(c.seed, { recipe: c.recipe, budget: c.budget } as any);
}
for (const wind of [{ dir: 0, str: 0 }, { dir: 0, str: 1 }] as Wind[]) {
  for (const pick of [0, 1]) {
    const s = await make();
    (s as any).windNow = () => wind;
    s.startBattle(); s.dev.waves = false; s.dev.bites = false; // (time only runs in battle; no horde, nobody turns)
    for (let k = 0; k < s.n; k++) if (s.state[k] === 1) s.state[k] = 2; // no infected at all
    const tile = s.map.tile, ids = s.buildingId, w = s.w, h = s.h;
    // a building of 20+ cells near the middle (pick-th found going outward)
    const sizes = new Map<number, number>(); for (let i = 0; i < ids.length; i++) if (ids[i] >= 0 && tile[i] === BUILDING) sizes.set(ids[i], (sizes.get(ids[i]) ?? 0) + 1);
    let bid = -1, found = 0;
    for (let r = 0; r < Math.max(w, h) && bid < 0; r++) for (let dy = -r; dy <= r && bid < 0; dy++) for (const dx of [-r, r]) {
      const x = (w >> 1) + dx, y = (h >> 1) + dy, i = y * w + x;
      if (x < 0 || y < 0 || x >= w || y >= h || tile[i] !== BUILDING || (sizes.get(ids[i]) ?? 0) < 20) continue;
      if (found++ === pick * 40) { bid = ids[i]; break; }
    }
    const cells: number[] = []; for (let i = 0; i < ids.length; i++) if (ids[i] === bid && tile[i] === BUILDING) cells.push(i);
    // the block: buildings and parks 4-joined to it
    const inBlock = new Uint8Array(w * h), q = [...cells]; for (const c of cells) inBlock[c] = 1;
    while (q.length) { const c = q.pop()!, x = c % w, y = (c / w) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const n = ny * w + nx; if (!inBlock[n] && (tile[n] === BUILDING || tile[n] === PARK)) { inBlock[n] = 1; q.push(n); } } }
    let blockN = 0; for (let i = 0; i < inBlock.length; i++) blockN += inBlock[i];
    s.lightFire(Int32Array.from(cells), (c: number) => 120, "charge", -1);
    const caught = new Uint8Array(w * h); let inN = 0, outN = 0, t50 = -1, t90 = -1;
    const t0 = s.time;
    while (s.time < t0 + secs) {
      s.step();
      if (s.tick % 10) continue;
      const g = s.fire;
      for (let j = 0; j < g.n; j++) { const c = g.list[j]; if (!caught[c]) { caught[c] = 1; if (inBlock[c]) inN++; else outN++; } }
      if (t50 < 0 && inN >= blockN * 0.5) t50 = s.time - t0;
      if (t90 < 0 && inN >= blockN * 0.9) t90 = s.time - t0;
    }
    console.log(`${which} wind ${wind.str} pick ${pick}: block ${blockN} cells: 50% at ${t50 < 0 ? "-" : t50.toFixed(0) + " s"}, 90% at ${t90 < 0 ? "-" : t90.toFixed(0) + " s"}, ${inN} caught in block, ${outN} across a road`);
  }
}
