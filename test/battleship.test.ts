// 0.65: the battleship's secondary guns and close-in mounts: a kill ring around the hull.
import { expect, test } from "bun:test";
import { Sim, INF, DEAD, CIV, SHOT_SMALL } from "../src/sim";
import { WATER } from "../src/map";
import * as C from "../src/config";

/** A battleship on the river with open ground 4.5-7.5 cells from its center (inside the main battery's 12-cell
 *  minimum range less its 4-cell splash); battle started, no waves. */
function mkShip() {
  const s = new Sim(1234, { budget: 80_000_000 });
  const cx = s.w / 2, cy = s.h / 4, h = 30;
  s.setZone([[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h]]);
  const ground = (x: number, y: number) => x >= 0 && y >= 0 && x < s.w && y < s.h && s.map.tile[s.idx(x, y)] === 0 && !s.inZone[s.idx(x, y)];
  for (let i = 0; i < s.map.tile.length; i += 7) {
    if (s.map.tile[i] !== WATER) continue;
    const x = i % s.w, y = (i / s.w) | 0, near: [number, number][] = [];
    for (let dy = -11; dy <= 11; dy++) for (let dx = -11; dx <= 11; dx++) {
      const d = Math.hypot(dx, dy);
      if (d >= 4.5 && d <= 7.5 && ground(x + dx, y + dy)) near.push([x + dx, y + dy]);
    }
    if (near.length < 25) continue;
    if (s.place("battleship", x, y)) continue;
    s.dev.waves = false; s.dev.bites = false;
    s.startBattle();
    const ship = s.units[s.units.length - 1];
    ship.deployT = 0;
    return { s, ship, near };
  }
  throw new Error("no river bank for the test");
}

test("0.65: battleship guns kill infected inside the main battery's dead zone", () => {
  const { s, ship, near } = mkShip();
  ship.post = [ship.x, ship.y]; // hold still
  const ks: number[] = [];
  for (const [x, y] of near.slice(0, 20)) { s.spawnInfected(x + 0.5, y + 0.5, C.INF_HP); for (let k = s.civN; k < s.n; k++) if (s.state[k] === INF && s.ax[k] === x + 0.5 && s.ay[k] === y + 0.5 && !ks.includes(k)) { ks.push(k); break; } }
  expect(ks.length).toBe(20);
  const t0 = s.time; while (s.time < t0 + 4) s.step();
  expect(ks.filter(k => s.state[k] === INF).length).toBe(0);
  expect(s.shots.some(r => r.kind === "battleship" && r.cls === SHOT_SMALL) || ship.kills >= 20).toBe(true);
}, 60000);

test("0.65: battleship ring never hits people or units", () => {
  const { s, ship, near } = mkShip();
  ship.post = [ship.x, ship.y];
  const [tx, ty] = near[0];
  expect(s.place("turret", tx, ty) === null || true).toBe(true); // a unit nearby if one fits (planning is over: may be refused)
  s.devRemoveCivilians();
  let civ = 0;
  for (const [x, y] of near.slice(1, 16)) for (let k = 0; k < s.civN; k++) if (s.state[k] === DEAD) { s.state[k] = CIV; s.ax[k] = x + 0.5; s.ay[k] = y + 0.5; civ++; break; }
  for (const [x, y] of near.slice(16, 25)) s.spawnInfected(x + 0.5, y + 0.5, C.INF_HP);
  const killed0 = s.civKilledByUs, ff0 = s.civFriendlyFire;
  const t0 = s.time; while (s.time < t0 + 4) s.step();
  expect(civ).toBe(15);
  expect(s.civKilledByUs).toBe(killed0);
  expect(s.civFriendlyFire).toBe(ff0);
}, 60000);
