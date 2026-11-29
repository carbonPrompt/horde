// 0.65: in-game dialogs; no native browser/Windows popups anywhere in the game.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { DialogQueue } from "../src/dialog";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") ? [p] : []; });
}

test("0.65: no native popups in src", () => {
  const hits: string[] = [];
  for (const f of files(join(import.meta.dir, "../src"))) {
    readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      if (/^\s*(\/\*|\*)/.test(line)) return; // a block comment line
      const code = line.replace(/\/\/.*$/, "").replace(/`[^`]*`|"[^"]*"|'[^']*'/g, '""');
      if (/(^|[^\w.])(confirm|alert|prompt)\s*\(/.test(code) || /window\.(confirm|alert|prompt)\b/.test(code)) hits.push(`${f}:${i + 1}`);
    });
  }
  expect(hits).toEqual([]);
});

test("0.65: dialogs queue: the second waits for the first", async () => {
  const q = new DialogQueue(), seen: string[] = [];
  q.onChange = cur => { if (cur) seen.push(cur.title); };
  const a = q.ask({ title: "A", html: "", ok: "Yes", cancel: "No" }), b = q.ask({ title: "B", html: "", ok: "OK" });
  expect(q.current?.title).toBe("A");
  q.answer(true);
  expect(await a).toBe(true);
  expect(q.current?.title).toBe("B");
  q.answer(false);
  expect(await b).toBe(false);
  expect(q.current).toBeNull();
  expect(seen).toEqual(["A", "B"]);
});

test("0.65: Esc cancels, Enter takes the default (cancel when defaultCancel)", async () => {
  const q = new DialogQueue();
  const a = q.ask({ title: "A", html: "", ok: "End", cancel: "Keep fighting", defaultCancel: true });
  expect(q.key("Enter")).toBe(true);
  expect(await a).toBe(false);
  const b = q.ask({ title: "B", html: "", ok: "Yes", cancel: "No" });
  expect(q.key("Escape")).toBe(true);
  expect(await b).toBe(false);
  const c = q.ask({ title: "C", html: "", ok: "Yes", cancel: "No" });
  expect(q.key("Enter")).toBe(true);
  expect(await c).toBe(true);
  expect(q.key("Enter")).toBe(false); // nothing open: the game gets the key
});

test("0.65: open and close hooks fire once per run of dialogs", async () => {
  const q = new DialogQueue(); let opens = 0, closes = 0;
  q.onOpen = () => opens++; q.onClose = () => closes++;
  const a = q.ask({ title: "A", html: "", ok: "OK" }), b = q.ask({ title: "B", html: "", ok: "OK" });
  q.answer(true); q.answer(true); await a; await b;
  expect([opens, closes]).toEqual([1, 1]);
});
