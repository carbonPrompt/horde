// 0.69: what a fire event costs the route fields on Manhattan (Midtown) after ~2 minutes of battle: the civilian
// field rebuild (whole map) and, for people walking home, the nav fields dropped and rebuilt lazily.
// Usage: bun tools/firenavperf.ts [--nuke [--engines N]]
// 0.71 --engines N (with --nuke): a 40-cell safe zone just outside the blast, east of it, and N Fire Engines on
// streets at its west edge facing the fire (N = 0 gives the same zone with no engines: the baseline for them).
import * as C from "../src/config";
import { Sim } from "../src/sim";
import { loadRealArea } from "../src/realcity/load";
import { disc } from "../src/fire";
import { navOf } from "../src/nav";

const area = C.REAL_CITIES.find(c => c.id === "manhattan")!.areas!.find(a => a.key.includes("midtown"))!;
await loadRealArea(area.key);
// 0.70 --nuke: a nuke on Midtown at the horde peak, then 180 s of spreading fire. Worst and p99 step, burning cells
// over time, gutted cells. Runs on older versions too (missing 0.70 fields print as 0), for the baseline.
for (let i = 2; i < process.argv.length; i++) if (process.argv[i] === "--set") { const [k, v] = process.argv[i + 1].split("="); C.TUNABLE[k][1](Number(v)); } // e.g. --set FIRE_SPREAD_TRIES=1
if (process.argv.includes("--nuke")) {
  const n = new Sim(area.seed, { realArea: area.key, sites: area.sites, budget: area.budget } as any);
  n.setStartTime(600);
  const engI = process.argv.indexOf("--engines"), engines = engI > 0 ? Number(process.argv[engI + 1]) : -1;
  if (engines >= 0) {
    const zx = Math.round(n.w / 2 + C.NUKE_RADIUS + 25), zy = Math.round(n.h / 2), h = 20;
    const ze = n.setZone([[zx - h, zy - h], [zx + h, zy - h], [zx + h, zy + h], [zx - h, zy + h]]); if (ze) throw new Error(ze);
    (n.dev as any).unlimitedMoney = true;
    let placed = 0;
    for (let dy = -h; dy <= h && placed < engines; dy += 3) for (let dx = -h - 8; dx <= -h + 4 && placed < engines; dx++)
      if (!n.place("fireengine" as any, zx + dx, zy + dy)) { placed++; dy += 9; break; }
    console.log(`zone at ${zx},${zy}; engines placed ${placed}/${engines}`);
  }
  n.startBattle();
  if (process.argv.includes("--warm")) { // (diagnostic: let the JIT see fire early, on people, before the timed part)
    while (n.time < 60) n.step();
    for (let k = 0, lit = 0; k < n.civN && lit < 40; k++) if (n.state[k] === 0 && !n.inZone[n.idx(n.ax[k] | 0, n.ay[k] | 0)]) { n.lightFire(disc(n, n.ax[k] + 3, n.ay[k], 1.5), 30, "napalm", -1); lit++; k += 200; }
  }
  for (const mode of ["--warmheat", "--warmt"]) if (process.argv.includes(mode)) { // (diagnostic: exercise one fire path early)
    while (n.time < 60) n.step();
    const g = n.fire as any, set: number[] = [];
    for (let k = 0; k < n.civN && set.length < 4000; k += 97) if (n.state[k] === 0) { const cx = n.ax[k] | 0, cy = n.ay[k] | 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const c = (cy + dy) * n.w + cx + dx; if (mode === "--warmheat") g.heat[c] = 3; else if (dx * dx + dy * dy > 4) { g.t[c] = 9; } set.push(c); } }
    if (mode === "--warmt") g.n = 1; // (so the fire.n > 0 checks see it)
    const end = n.time + 10; while (n.time < end) n.step();
    for (const c of set) { g.heat[c] = 255; g.t[c] = 0; } g.n = 0;
  }
  while (n.time < 300) n.step();
  const time = (f: () => void) => { const t0 = performance.now(); f(); return performance.now() - t0; };
  const pre: number[] = []; for (let i = 0; i < 400; i++) pre.push(time(() => n.step()));
  (n.charges as any).nuke = 1;
  if (process.argv.includes("--nospread")) (n.dev as any).fireSpread = false;
  const err = n.useAbility("nuke" as any, n.w / 2, n.h / 2);
  if (err) throw new Error(err);
  const steps: number[] = [], t0 = n.time; let lastLog = -1;
  const secs = Number(process.argv[process.argv.indexOf("--secs") + 1]) || 190;
  const clearAt = process.argv.includes("--clear") ? Number(process.argv[process.argv.indexOf("--clear") + 1]) : -1;
  while (n.time < t0 + secs) {
    if (clearAt >= 0 && n.time >= t0 + clearAt && n.fire.n) { const g = n.fire as any; for (let j = 0; j < g.n; j++) g.t[g.list[j]] = 0; g.n = 0; g.heat.fill(255); console.log("cleared"); } // (diagnostic: put every fire out)
    steps.push(time(() => n.step()));
    const sec = Math.floor(n.time - t0);
    if (sec % 15 === 0 && sec !== lastLog) { lastLog = sec; let ch = 0, co = 0; for (let k = n.civN; k < n.n; k++) if (n.state[k] === 1) { if ((n as any).chase[k]) ch++; if ((n as any).zMul[k] > 0) co++; }
      console.log(`t+${sec}s burning ${n.fire.n} gutted ${(n as any).fireGutted ?? 0} inf ${n.counts().inf} civ ${n.counts().civ} chasing ${ch} canCoast ${co} infLod ${(n as any).infLod} step ${steps[steps.length - 1].toFixed(1)} ms`); }
  }
  const q = (a: number[], p: number) => { const s2 = [...a].sort((x, y) => x - y); return s2[Math.min(s2.length - 1, Math.floor(s2.length * p))]; };
  const top = [...steps].map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([v, i]) => `${v.toFixed(1)}@${(i * C.DT).toFixed(1)}s`);
  const win = (a: number, b: number) => { const v = steps.slice(Math.round(a / C.DT), Math.round(b / C.DT)); return (v.reduce((x, y) => x + y, 0) / Math.max(1, v.length)).toFixed(1); };
  console.log(`mean step: 15-20 s ${win(15, 20)}, 20-30 s ${win(20, 30)}, 30-45 s ${win(30, 45)} ms`);
  console.log(`before nuke: median ${q(pre, 0.5).toFixed(1)} p99 ${q(pre, 0.99).toFixed(1)} max ${Math.max(...pre).toFixed(1)} ms`);
  console.log(`after nuke (${secs} s): median ${q(steps, 0.5).toFixed(1)} p99 ${q(steps, 0.99).toFixed(1)} max ${Math.max(...steps).toFixed(1)} ms; worst 5 ${top.join(" ")}; steps > 60 ms: ${steps.filter(v => v > 60).length}`);
  process.exit(0);
}

const s = new Sim(area.seed, { realArea: area.key, sites: area.sites, budget: area.budget } as any);
s.setStartTime(600); s.startBattle(); // a real start time: people are on errands and use nav
for (let i = 0; i < 2400; i++) s.step();
const time = (f: () => void) => { const t0 = performance.now(); f(); return performance.now() - t0; };
const base: number[] = []; for (let i = 0; i < 20; i++) base.push(time(() => s.step()));
let road = -1; for (let i = (s.h >> 1) * s.w; i < s.tiles?.length || i < s.map.tile.length; i++) if (s.map.tile[i] === 0 && !s.inZone[i] && s.civField[i] !== 65535) { road = i; break; }
s.lightFire(disc(s, (road % s.w) + 0.5, ((road / s.w) | 0) + 0.5, 6), 30, "napalm", -1);
const nav = navOf(s), b0 = nav.builds, st0 = nav.stats();
const after: number[] = [], builds: number[] = []; for (let i = 0; i < 20; i++) { const b = nav.builds; after.push(time(() => s.step())); builds.push(nav.builds - b); }
console.log("after steps", after.map(x => x.toFixed(1)).join(","));
console.log("cached before", JSON.stringify(st0), "nav builds per step after fire", builds.join(","));
const civRuns = [0, 1, 2, 3, 4].map(() => time(() => (s as any).buildFields(true))); const civOnly = civRuns[0];
const t0 = performance.now(); s.lightFire(disc(s, (road % s.w) + 0.5, ((road / s.w) | 0) + 0.5 + 20, 6), 30, "napalm", -1); const lt = performance.now() - t0;
console.log("civ field runs", civRuns.map(x => x.toFixed(2)).join(","), "lightFire", lt.toFixed(2));
const st = [0,1,2,3,4,5].map(() => time(() => s.step())); console.log("steps after 2nd fire", st.map(x => x.toFixed(2)).join(","));
const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
console.log(`agents ${s.counts().inf} inf / ${s.counts().civ} civ  step median ${med(base).toFixed(2)} ms  after fire: first two ${after[0].toFixed(2)}, ${after[1].toFixed(2)} ms, max ${Math.max(...after).toFixed(2)}, median ${med(after).toFixed(2)} ms  civ field alone ${civOnly.toFixed(2)} ms`);

