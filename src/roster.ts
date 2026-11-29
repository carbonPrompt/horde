// 0.65: the squads roster, folded: one line per kind with counts by state, and the squads in trouble on top.
import * as C from "./config";

/** What the roster needs of a squad (a Sim Unit fits). */
export interface RosterSquad { kind: C.UnitKind; ammo: number; reserve?: number; hitT?: number; lossT?: number; soldiers?: { alive: boolean }[] }
export type Trouble = "ammo" | "losses" | "attack";
export const TROUBLE_WORDS: Record<Trouble, string> = { ammo: "low ammo", losses: "lost soldiers", attack: "under attack" };
/** Seconds a bite or a claw keeps a squad marked "under attack". */
export const ATTACK_S = 5;
/** 0.65 review: seconds a lost soldier keeps a squad flagged (after that it is just a smaller squad). */
export const LOSS_S = 30;

/** Low ammo (spares count, below AMMO_RTB), soldiers lost, or bitten at in the last ATTACK_S seconds; worst first. */
export function troubleOf(u: RosterSquad, now: number): Trouble | null {
  const max = C.UNITS[u.kind].ammo;
  if (max !== Infinity && u.ammo + (u.reserve ?? 0) < max * C.AMMO_RTB) return "ammo";
  if (u.soldiers && u.soldiers.some(so => !so.alive) && (u.lossT === undefined || now - u.lossT < LOSS_S)) return "losses";
  if (u.hitT !== undefined && now - u.hitT < ATTACK_S) return "attack";
  return null;
}

export interface RosterGroup<U> { kind: C.UnitKind; total: number; states: [string, number][]; squads: U[] }
const ORDER: C.UnitKind[] = [...C.BUILDABLE, "para", "police", "militia"];
const RANK: Record<Trouble, number> = { ammo: 0, losses: 1, attack: 2 };

/** Living squads grouped by kind (build-menu order, then the others), each group's states by count (most first);
 *  the squads in trouble listed separately, worst first, and still counted in their group. */
export function rosterGroups<U extends RosterSquad>(squads: U[], stateOf: (u: U) => string, now: number): { trouble: { u: U; why: Trouble }[]; groups: RosterGroup<U>[] } {
  const live = squads.filter(u => !u.soldiers || u.soldiers.some(so => so.alive));
  const trouble = live.map(u => ({ u, why: troubleOf(u, now) })).filter((t): t is { u: U; why: Trouble } => t.why !== null)
    .sort((a, b) => RANK[a.why] - RANK[b.why]);
  const groups: RosterGroup<U>[] = [];
  for (const kind of ORDER) {
    const mine = live.filter(u => u.kind === kind);
    if (!mine.length) continue;
    const n = new Map<string, number>();
    for (const u of mine) { const st = stateOf(u); n.set(st, (n.get(st) ?? 0) + 1); }
    groups.push({ kind, total: mine.length, states: [...n].sort((a, b) => b[1] - a[1]), squads: mine });
  }
  return { trouble, groups };
}

/** "Troops 8: 5 fortified, 2 moving, 1 idle". */
export function rosterLine(g: RosterGroup<unknown>): string {
  return `${C.UNITS[g.kind].name} ${g.total}: ${g.states.map(([s, n]) => `${n} ${s}`).join(", ")}`;
}
