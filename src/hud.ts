// 0.51: the RTS bottom panel's rules: what the command card offers, what the selection panel lists, which build tab is
// open and what the info panel shows. Pure (no DOM, no Sim): main.ts draws it.
import * as C from "./config";
import { GRID_ORDER, keyFor, keyLabel } from "./keymap";

export interface CardButton { id: string; label: string; key: string; on?: boolean; off?: boolean; tool?: string }

const K = (id: string) => keyLabel(keyFor(id)); // 0.55: the live binding
const TOOLS = (): [string, string, string, boolean][] => [ // id, label, key, is a map tool (0.54: every one has a key, keymap.ts)
  ["zone", "Safe Zone", K("tool.zone"), true], ["gate", "Gate/Wall", K("tool.gate"), true], ["remove", "Sell/Evac", K("tool.remove"), true], ["order", "Order", K("tool.order"), true],
  ["pan", "Move/Aim", K("tool.pan"), true], ["heatmap", "Heatmap", K("view.heatmap"), false], ["recall", "Recall", K("tool.recall"), false], ["closegates", "Lock Gates", K("tool.closegates"), false],
];

/** 0.51.1: the one line under a command's name in its hover tooltip (the card shows pictures only). */
export const CMD_DESC: Record<string, string> = {
  zone: "Draw your safe zone: click the corners, Enter or the first corner closes it.",
  gate: "Click a wall to make it a gate, click a gate to close it again.",
  remove: "Sell a unit or building for a refund (in battle a helicopter pulls it out first).",
  order: "Send units: select them, then right-click where they should go.",
  pan: "Select and command: click or drag a box, right-click to send.",
  heatmap: "Show where your kills happen.",
  recall: "Pull every mobile unit back into the zone; press again to send them back out.",
  closegates: "Close every open gate in the zone.",
  clear: "Erase the safe zone and start it over (planning only).",
  move: "Right-click on the map. Shift queues the order.",
  amove: "Walk there and fight anything met on the way.",
  patrol: "Walk back and forth between here and a spot you click.",
  escort: "Follow and guard a person you click.",
  stop: "Drop all orders and stay put.",
  standby: "Hold fire and stay put until ordered again.",
  fortify: "{key:order.fortify}, then click a roof (or right-click a roof): the squad climbs up and digs in.",
  wet: `{key:order.wet}, then click within ${C.ENGINE_RANGE_M} m of the Fire Engine: it soaks the buildings there so a fire won't take them (fires in reach come first).`,
  fire: "{key:order.fire}, then click a spot: the selected units keep firing on it. Artillery shells it until its rounds run out; Tanks, APCs, Troops and boats move into range and hit infected within " + (C.SF_RADIUS * C.CELL_M) + " m of it.", // 0.74
  dismount: "Climb down from the roof onto the street.",
  topup: "Fly in replacements for the soldiers this squad lost.",
  target: "Change what this unit shoots first: nearest, closest to the walls, or chasers.",
  buytroops: "Fly a Troops squad into this zone.",
};

/** 0.71 review I1: a water drop's zone confirm, armed as [start x, start y, end x, end y], counts only for the same run
 *  (both ends within 4 cells). */
/** 0.75.1: a vehicle's ammo bar is its whole load (the belt in the gun plus the spare belts), with a notch where each
 *  belt ends, so a belt running out no longer reads as the vehicle running dry. k: the share left; notches: 0..1. */
export function ammoBar(ammo: number, reserve: number, mag: number, spares: number): { k: number; notches: number[] } {
  const full = Math.max(mag * (1 + spares), ammo + reserve), k = Math.max(0, Math.min(1, (ammo + reserve) / full)), notches: number[] = [];
  for (let b = mag; b < full - 1e-9; b += mag) notches.push(b / full);
  return { k, notches };
}

export function dropArmMatches(arm: number[] | null, sx: number, sy: number, ex: number, ey: number): boolean {
  return !!arm && Math.hypot(arm[0] - sx, arm[1] - sy) <= 4 && Math.hypot(arm[2] - ex, arm[3] - ey) <= 4;
}

/** The command card. Nothing selected: the map tools and zone commands. Units selected: their orders. A selection with
 *  nothing that takes orders (a building, an emplacement): targeting and remove/pull out. */
export function commandCard(ctx: { phase: "plan" | "battle" | "over"; orderable: { kind: string; fort?: string; standby?: boolean; damaged?: boolean }[]; anySelected: boolean; armed: string | null; tool: string; fire?: boolean; zone?: boolean }): CardButton[] {
  if (!ctx.anySelected && ctx.zone && ctx.phase === "battle") return [{ id: "buytroops", label: "Buy Troops here", key: "" }]; // a selected safe zone
  if (!ctx.anySelected) return TOOLS().map(([id, label, key, isTool]) => ({ id, label, key, ...(isTool ? { tool: id, on: ctx.tool === id } : {}) }));
  const out: CardButton[] = [];
  const us = ctx.orderable;
  if (us.length) {
    out.push({ id: "move", label: "Move", key: "RMB" }, { id: "amove", label: "Attack-move", key: K("order.amove"), on: ctx.armed === "amove" },
      { id: "patrol", label: "Patrol", key: K("order.patrol"), on: ctx.armed === "patrol" }, { id: "escort", label: "Escort", key: K("order.escort"), on: ctx.armed === "escort" },
      { id: "stop", label: "Stop", key: K("order.stop") }, { id: "standby", label: "Stand by", key: K("order.standby"), on: us.every(u => u.standby) });
    const troops = us.filter(u => u.kind === "garrison");
    if (troops.length) out.push({ id: "fortify", label: troops.every(u => u.fort === "up") ? "Dismount" : "Fortify", key: K("order.fortify"), on: ctx.armed === "fortify" });
    if (us.some(u => u.kind === "fireengine")) out.push({ id: "wet", label: "Wet", key: K("order.wet"), on: ctx.armed === "wet" }); // 0.71
    if (ctx.phase === "battle" && us.some(u => u.damaged)) out.push({ id: "topup", label: "Top up", key: K("order.topup") });
  } else if (ctx.fire) out.push({ id: "stop", label: "Stop", key: K("order.stop") }, { id: "standby", label: "Stand by", key: K("order.standby"), on: false }); // 0.74: artillery alone: Stop ends its Sustained Fire
  if (ctx.fire && ctx.phase !== "over") out.push({ id: "fire", label: "Sustained Fire", key: K("order.fire"), on: ctx.armed === "fire" }); // 0.74: artillery too
  out.push({ id: "target", label: "Target", key: K("order.target") });
  if (ctx.phase !== "over") out.push({ id: "remove", label: ctx.phase === "plan" ? "Remove" : "Pull out", key: K("order.remove") });
  return out;
}

type SelIn = { kind: string; hp: number; max: number; dry?: boolean; soldiers?: { name: string; hp: number; max: number; alive: boolean }[] };
export type SelGrid = { mode: "empty" } | { mode: "squad"; soldiers: { name: string; health: number; alive: boolean }[] } | { mode: "units"; items: { kind: string; health: number; index: number; dry: boolean }[] };
const share = (hp: number, max: number) => max > 0 ? Math.max(0, Math.min(1, hp / max)) : 1;

/** The selection panel: one squad lists its soldiers; anything else lists the selected units (index into the selection). */
export function selectionGrid(sel: SelIn[]): SelGrid {
  if (!sel.length) return { mode: "empty" };
  if (sel.length === 1 && sel[0].soldiers) return { mode: "squad", soldiers: sel[0].soldiers.map(s => ({ name: s.name, health: s.alive ? share(s.hp, s.max) : 0, alive: s.alive })) };
  return { mode: "units", items: sel.map((u, index) => ({ kind: u.kind, health: share(u.hp, u.max), index, dry: !!u.dry })) }; // 0.60.1: dry = out of ammo, drawn gray
}

/** The build panel's tabs (the old categories, in order) and which one is open. */
export function buildTabs(catTools: Record<string, string[]>, open: string | null): { cats: string[]; open: string } {
  const cats = Object.keys(catTools);
  return { cats, open: open && catTools[open] ? open : cats[0] };
}

/** What the info panel shows: a hovered build item, else a hovered map thing, else the selection, else round status. */
export function infoSource(hoverItem: string | null, hoverEntity: boolean, selected: boolean): "hover-item" | "hover-entity" | "selection" | "idle" {
  return hoverItem ? "hover-item" : hoverEntity ? "hover-entity" : selected ? "selection" : "idle";
}

/** 0.65: which info cards may grow up over the map when taller than the info cell: hovered items and map things
 *  (0.52.1) and now the selection too (shown through a probe at the selected thing; its lower lines were cut off). */
export function cardFloats(src: ReturnType<typeof infoSource>): boolean {
  return src !== "idle";
}

/** 0.65: the picture size (px) that puts n build tiles on one line in `avail` px (gap 4): 48 when they fit, else
 *  smaller, down to 28 (below that the bottom panel scrolls sideways, as it already does on narrow windows). */
export function buildTileSize(avail: number, n: number, gap = 4, max = 48, min = 28): number {
  if (n <= 0) return max;
  return Math.max(min, Math.min(max, Math.floor((avail - gap * (n - 1)) / n)));
}

/** 0.52: a squad's state in a word, for the roster: what a player scanning their army needs. */
export type SquadState = "fighting" | "moving" | "fortified" | "low ammo" | "out of ammo" | "idle";
export function squadState(q: { firedAgo: number; moving: boolean; fortified: boolean; ammo: number; maxAmmo: number }): SquadState {
  if (q.ammo < 1) return "out of ammo";
  if (q.firedAgo < 3) return "fighting";
  if (q.ammo !== Infinity && q.ammo < q.maxAmmo * 0.25) return "low ammo";
  if (q.moving) return "moving";
  return q.fortified ? "fortified" : "idle";
}
/** 0.52: Tab order: squads with nothing to do first (idle, low or out of ammo), then the busy ones; stable inside each. */
export function tabOrder(states: SquadState[]): number[] {
  const rank = (s: SquadState) => s === "idle" || s === "out of ammo" || s === "low ammo" ? 0 : 1;
  return states.map((s, i) => [rank(s), i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, i]) => i);
}
/** 0.52: the next squad for Tab (Shift+Tab: previous) after `current` (an index into the squads, -1 for none). */
export function nextInTab(order: number[], current: number, back: boolean): number {
  if (!order.length) return -1;
  const at = order.indexOf(current);
  if (at < 0) return back ? order[order.length - 1] : order[0];
  return order[(at + (back ? order.length - 1 : 1)) % order.length];
}

/** 0.63: the Grid card's 15 places (GRID_ORDER, row by row). An item whose key is a grid key takes that place (the
 *  first one wins it); the rest (keys off the grid, no key, or a place already taken) fill the free places in order. */
export function gridSlots<T>(items: { item: T; key: string | null }[]): (T | null)[] {
  const out: (T | null)[] = new Array(15).fill(null), rest: T[] = [];
  for (const { item, key } of items) { const i = key ? GRID_ORDER.indexOf(key) : -1; if (i >= 0 && key!.length === 1 && out[i] === null) out[i] = item; else rest.push(item); }
  for (const item of rest) { const i = out.indexOf(null); if (i < 0) break; out[i] = item; }
  return out;
}

/** 0.66: a build tile's or quick slot's look: locked (faded, XP price) wins, then used up (gray, USED band), then off. */
export function tileState(o: { locked: boolean; off: boolean; used: boolean }): "locked" | "used" | "off" | "" {
  return o.locked ? "locked" : o.used ? "used" : o.off ? "off" : "";
}

/** 0.66: the height of an info card that rises out of its cell: its content, at least the cell, at most maxH. */
export function cardRise(contentH: number, cellH: number, maxH: number): number {
  return Math.min(Math.max(contentH, cellH), maxH);
}

/** A strike tile's price line: the charges ready, else how many more can be bought this battle (just the price when
 *  the caps are off, after Keep fighting: never a negative count). */
export function strikeLabel(price: string, charges: number, max: number, bought: number, noLimits: boolean): string {
  return charges ? `${price} ×${charges}` : noLimits ? price : `${price} (${Math.max(0, max - bought)})`;
}
