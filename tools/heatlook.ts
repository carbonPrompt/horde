// 0.71.3: how close do people and infected get to fire? Midtown with a safe zone east of the blast, a nuke at
// t=300 s, then every 0.5 s for --secs it counts living people outside zones and infected by cells to the nearest
// burning cell (0 = in it, 1-3 = beside it). Usage: bun tools/heatlook.ts [--secs N] [--seed S]
import * as C from "../src/config";
import { Sim } from "../src/sim";
import { loadRealArea } from "../src/realcity/load";

const area = C.REAL_CITIES.find(c => c.id === "manhattan")!.areas!.find(a => a.key.includes("midtown"))!;
await loadRealArea(area.key);
for (let i = 2; i < process.argv.length; i++) if (process.argv[i] === "--set") { const [k, v] = process.argv[i + 1].split("="); C.TUNABLE[k][1](Number(v)); } // e.g. --set HEAT_CLOSE=1
const arg = (k: string, d: number) => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) : d; };
// --why: what the people killed by fire were doing (plan, tile, how close the flames were, inside a building)
const why = new Map<string, number>();
if (process.argv.includes("--why")) {
  const P = Sim.prototype as any, orig = P.burnCiv;
  P.burnCiv = function (this: any, k: number, c: number, from?: number) {
    const key = `plan ${this.plan[k]} tile ${this.map.tile[c]} ${this.fire.t[c] ? "in fire" : "heat " + this.fire.heat[c]} mark ${this.bevMark?.[k] ?? "-"} fear ${this.fear[k] > 0.9 ? "high" : "low"}`;
    why.set(key, (why.get(key) ?? 0) + 1);
    return orig.call(this, k, c, from ?? this.fire.src[c]);
  };
}
const n = new Sim(arg("--seed", area.seed), { realArea: area.key, sites: area.sites, budget: area.budget } as any);
n.setStartTime(600);
const zx = Math.round(n.w / 2 + C.NUKE_RADIUS + 25), zy = Math.round(n.h / 2), h = 20;
const ze = n.setZone([[zx - h, zy - h], [zx + h, zy - h], [zx + h, zy + h], [zx - h, zy + h]]); if (ze) throw new Error(ze);
n.startBattle();
while (n.time < 300) n.step();
(n.charges as any).nuke = 1;
const err = n.useAbility("nuke" as any, n.w / 2, n.h / 2); if (err) throw new Error(err);
const t0 = n.time, secs = arg("--secs", 120);
const band = (c: number) => { const v = n.fire.heat[c]; return n.fire.t[c] ? 0 : v <= 3 ? v : v < 255 ? 4 : 5; }; // 4: feels it (4-8), 5: no fire near
const civ = [0, 0, 0, 0, 0, 0], inf = [0, 0, 0, 0, 0, 0]; let samples = 0, nextS = t0;
const d0 = n.counts();
while (n.time < t0 + secs) {
  n.step();
  if (n.time < nextS) continue;
  nextS += 0.5; samples++;
  for (let k = 0; k < n.n; k++) {
    const s = n.state[k]; if (s !== 0 && s !== 1) continue;
    const c = n.idx(n.ax[k] | 0, n.ay[k] | 0);
    if (s === 0 && n.inZone[c]) continue;
    (s === 0 ? civ : inf)[band(c)]++;
  }
}
const row = (name: string, a: number[]) => console.log(`${name}: in fire ${(a[0] / samples).toFixed(1)}, 1 cell ${(a[1] / samples).toFixed(1)}, 2 cells ${(a[2] / samples).toFixed(1)}, 3 cells ${(a[3] / samples).toFixed(1)}, 4-8 cells ${(a[4] / samples).toFixed(1)}, none near ${(a[5] / samples).toFixed(0)} (mean count per sample)`);
console.log(`${samples} samples over ${secs} s after the nuke; burning cells at end ${n.fire.n}; counts at nuke ${JSON.stringify(d0)} end ${JSON.stringify(n.counts())}`);
row("people outside zones", civ); row("infected", inf);
console.log(`people killed by fire ${(n.stats.c.fireCivLit ?? 0) + (n.stats.c.fireCivShoved ?? 0)} (shoved ${n.stats.c.fireCivShoved ?? 0})`);
for (const [k2, v] of [...why].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`  ${v} ${k2}`);
process.exit(0);
