// 0.65: layout check in headless Chrome. At a few window sizes: every build menu is one line with no scrolling,
// and every unit's info card (selected and hovered) shows all of its lines (nothing clipped, nothing off screen).
// Writes a screenshot per size and per failure to the given folder (default: a temp dir). Exit 1 on any failure.
// Usage: bun tools/fitcheck.ts [outDir]   (builds dist first)
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { CdpClient } from "./shots/cdp";

const ROOT = resolve(import.meta.dir, "..");
const out = process.argv[2] ?? mkdtempSync(join(tmpdir(), "fitcheck-"));
mkdirSync(out, { recursive: true });
Bun.spawnSync(["bun", join(ROOT, "build.ts")], { cwd: ROOT, stdout: "ignore", stderr: "inherit" });
const SIZES: [number, number][] = [[1920, 1080], [1600, 900], [1366, 768], [1093, 614]]; // 1093: a 1366 laptop at 125%
// Fairhaven: a zone with a pad and supports (buffs), a mix of units inside and outside it
const SETUP = ["zone 165,82 217,130 165,130", "zone 165,82 217,82 217,130 165,130", "gate 217,98", "place evac 191,106", "place command 200,112", "place radio 182,112", "place supply 205,96",
  "place sniper 186,78", "place garrison 172,78", "place turret 178,72", "place mortar 195,90", "place apc 190,100", "place tank 176,118", "place howitzer 205,120", "place himars 170,95", "battle", "advance 25"];

const port = 9800 + Math.floor(Math.random() * 150), prof = mkdtempSync(join(tmpdir(), "fit-chrome-"));
const chrome = Bun.spawn(["google-chrome", "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--no-first-run", "--mute-audio", "--hide-scrollbars", "--window-size=1920,1080", "about:blank"], { stdout: "ignore", stderr: "ignore" });
const fails: string[] = [];
try {
  let ws = "";
  for (let i = 0; i < 100 && !ws; i++) { try { const t = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as any[]; ws = t.find(x => x.type === "page")?.webSocketDebuggerUrl ?? ""; } catch { /* starting */ } if (!ws) await Bun.sleep(100); }
  if (!ws) throw new Error("headless Chrome did not start");
  const cdp = await CdpClient.connect(ws);
  await cdp.send("Page.enable");
  const shot = async (name: string) => { const r = await cdp.send("Page.captureScreenshot", { format: "png" }) as { data: string }; writeFileSync(join(out, `${name}.png`), Buffer.from(r.data, "base64")); };
  for (const [w, h] of SIZES) {
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await cdp.send("Page.navigate", { url: "file://" + join(ROOT, "dist/horde.html") + "?shots=1" });
    for (let i = 0; i < 100 && !(await cdp.eval("!!(window.hordeShot && document.readyState === 'complete')")); i++) await Bun.sleep(100);
    await cdp.eval(`hordeShot.load("fairhaven", 101, 600, []); hordeShot.run(["camera 191,106 4"]); try { hordeShot.run(${JSON.stringify(SETUP.slice(1))}); } catch (e) { console.warn(String(e)); }`, 300000);
    // build menus: one line, no scroll, on every tab
    const tabs = await cdp.eval(`[...document.querySelectorAll('#btabs button')].map(b => b.dataset.cat)`) as string[];
    for (const t of tabs) {
      const r = await cdp.eval(`(() => { document.querySelector('#btabs button[data-cat="${t}"]').click(); const g = document.getElementById('bgrid'), tiles = [...g.querySelectorAll('.btile')];
        const tops = new Set(tiles.map(e => e.offsetTop)); const last = tiles[tiles.length - 1]?.getBoundingClientRect(), gr = g.getBoundingClientRect();
        return { n: tiles.length, rows: tops.size, scrollX: g.scrollWidth > g.clientWidth + 1, scrollY: g.scrollHeight > g.clientHeight + 1, cut: last ? last.right > gr.right + 0.5 : false, size: tiles[0]?.offsetWidth }; })()`) as any;
      const bad = r.rows !== 1 || r.scrollX || r.scrollY || r.cut;
      console.log(`${w}x${h} build ${t}: ${r.n} tiles, ${r.rows} row(s), ${r.size} px${bad ? "  FAIL" : ""}`);
      if (bad) { fails.push(`${w}x${h} build ${t} ${JSON.stringify(r)}`); await shot(`fail-${w}-build-${t}`); }
    }
    // 0.66: folder tabs on one line joined to the box of pictures; custom slots as big as the build pictures; nothing cut off
    const ft = await cdp.eval(`(() => { const bs = [...document.querySelectorAll('#btabs button')], on = document.querySelector('#btabs button.on'), g = document.getElementById('bgrid'), hb = document.getElementById('hud-build');
      const tile = g.querySelector('.btile'), slots = [...document.querySelectorAll('#quickbar .qslot')];
      return { rows: new Set(bs.map(b => Math.round(b.getBoundingClientRect().top))).size, gap: on ? Math.round(Math.abs(on.getBoundingClientRect().bottom - g.getBoundingClientRect().top)) : 99,
        tile: tile ? [tile.offsetWidth, tile.offsetHeight] : [0, 0], slots: slots.map(q => [q.offsetWidth, q.offsetHeight]), clip: hb.scrollHeight > hb.clientHeight + 1, sh: hb.scrollHeight, ch: hb.clientHeight }; })()`) as any;
    const slotBad = ft.slots.some(([sw, sh]: [number, number]) => Math.abs(sw - ft.tile[0]) > 1 || Math.abs(sh - ft.tile[1]) > 1);
    const ftBad = ft.rows !== 1 || ft.gap > 1 || slotBad || ft.clip;
    console.log(`${w}x${h} tabs: ${ft.rows} row, tab-box gap ${ft.gap}, tile ${ft.tile}, slots ${ft.slots[0]}${ft.clip ? ` clipped ${ft.sh}>${ft.ch}` : ""}${ftBad ? "  FAIL" : ""}`);
    if (ftBad) { fails.push(`${w}x${h} folder tabs/slots ${JSON.stringify(ft)}`); await shot(`fail-${w}-tabs`); }
    const hs = await cdp.eval(`(() => { const e = document.getElementById('hud'); return { sw: e.scrollWidth, cw: e.clientWidth }; })()`) as { sw: number; cw: number };
    if (hs.sw > hs.cw + 1) { fails.push(`${w}x${h} bottom panel scrolls sideways (${hs.sw} > ${hs.cw})`); await shot(`fail-${w}-panel`); }
    await shot(`panel-${w}x${h}`);
    // 0.66.1: every build picture's card (hovered tile): no stat value runs past the card's right edge
    let tileCards = 0;
    for (const t of tabs) {
      await cdp.eval(`document.querySelector('#btabs button[data-cat="${t}"]').click()`);
      const n = await cdp.eval(`document.querySelectorAll('#bgrid .btile').length`) as number;
      for (let j = 0; j < n; j++) {
        const c = await cdp.eval(`(() => { const r = document.querySelectorAll('#bgrid .btile')[${j}].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`) as [number, number];
        await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: c[0], y: c[1] });
        await cdp.eval(`hordeShot.step(0.1)`);
        const r = await cdp.eval(`(() => { const b = document.getElementById('infocard'); if (!b || b.hidden) return null; b.getAnimations().forEach(a => a.finish()); const rc = b.getBoundingClientRect(), right = rc.right - parseFloat(getComputedStyle(b).paddingRight) - parseFloat(getComputedStyle(b).borderRightWidth);
          const over = [...b.querySelectorAll('.ip-grid b, .ip-grid span, .ip-desc, .ip-tags div')].filter(e => e.getBoundingClientRect().right > right + 1 || e.scrollWidth > e.clientWidth + 1).map(e => (e.textContent || '').trim().slice(0, 40));
          return { title: b.querySelector('.ip-title')?.textContent ?? '', over }; })()`) as { title: string; over: string[] } | null;
        if (!r) continue;
        tileCards++;
        if (process.env.TILESHOTS && new RegExp(process.env.TILESHOTS, 'i').test(r.title)) await shot(`tile-${w}-${r.title.replace(/\W+/g, '')}`);
        if (r.over.length) { fails.push(`${w}x${h} tile card ${t}/${r.title}: runs off the card: ${JSON.stringify(r.over)}`); await shot(`fail-${w}-tile-${t}-${j}`); }
      }
    }
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 400, y: 300 });
    console.log(`${w}x${h} tile cards: ${tileCards} checked`);
    // info cards: select each unit, then hover it
    const units = await cdp.eval(`horde.sim.units.map((u, i) => [i, u.kind, Math.floor(u.x), Math.floor(u.y)])`) as [number, string, number, number][];
    for (const [i, kind] of units) {
      for (const how of ["select", "hover"] as const) {
        const [x, y] = await cdp.eval(`(() => { const u = horde.sim.units[${i}]; return [Math.floor(u.x), Math.floor(u.y)]; })()`) as [number, number]; // mobile units move
        // selected: then the pointer goes to an empty corner, so the card shown is the selection's, not a hover card
        await cdp.eval(`hordeShot.run(["select 2,2", "${how} ${x},${y}"${how === "select" ? ', "hover 2,2"' : ""}]); hordeShot.step(0.2);`);
        const r = await cdp.eval(`(() => { const b = document.getElementById('infocard'); if (!b || b.hidden) return null; b.getAnimations().forEach(a => a.finish()); const rc = b.getBoundingClientRect();
          const cell = document.getElementById('hud-info'), cr = cell.getBoundingClientRect(), fl = b.classList.contains('float');
          const wide = [...b.querySelectorAll('*')].filter(e => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1).map(e => (e.textContent || '').trim().slice(0, 30));
          return { float: fl, wide, clip: wide.length > 0 || b.scrollHeight > b.clientHeight + 1 || (!fl && (rc.bottom > cr.bottom + 0.5 || cell.scrollHeight > cell.clientHeight + 1)), off: rc.top < 0 || rc.bottom > innerHeight + 0.5, anchor: fl && (rc.width > cr.right - 4 ? Math.abs(rc.bottom - (document.getElementById('hud').getBoundingClientRect().top - 4)) > 2 : Math.abs(rc.bottom - cr.bottom) > 2 || rc.right > cr.right + 1), h: Math.round(rc.height), cellH: Math.round(cr.height), cellSH: cell.scrollHeight }; })()`) as any;
        if (!r) { fails.push(`${w}x${h} card ${how} ${kind}#${i}: no card shown`); continue; }
        if (process.env.FITDBG) console.log(w, how, kind, JSON.stringify(r));
        const bad = r.clip || r.off || r.anchor; // 0.66: a rising card keeps its bottom on the info cell's bottom
        if (bad) { fails.push(`${w}x${h} card ${how} ${kind}#${i} ${JSON.stringify(r)}`); await shot(`fail-${w}-card-${how}-${kind}-${i}`); }
      }
    }
    console.log(`${w}x${h} cards: ${units.length} units checked selected + hovered`);
    // 0.65: the card stays after the pointer leaves (nothing selected); pointing at its box slides it up over the map
    const gg = units.find(u => u[1] === "garrison");
    if (gg) {
      const card = `(() => { const b = document.getElementById('infocard'); return b.hidden ? null : { title: b.querySelector('.ip-title')?.textContent ?? '', float: b.classList.contains('float') }; })()`;
      await cdp.eval(`hordeShot.run(["select 2,2", "hover ${gg[2]},${gg[3]}"]); hordeShot.step(0.2);`);
      const t0 = (await cdp.eval(card))?.title;
      await cdp.eval(`hordeShot.run(["hover 3,3"]); hordeShot.step(0.2);`);
      const kept = await cdp.eval(card);
      if (!kept || kept.title !== t0 || kept.float) fails.push(`${w}x${h} sticky: card after leaving ${JSON.stringify(kept)} (was ${t0})`);
      const c = await cdp.eval(`(() => { const r = document.getElementById('hud-info').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`) as [number, number];
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: c[0], y: c[1] });
      await cdp.eval(`hordeShot.step(0.2)`);
      const up = await cdp.eval(card);
      const dur = await cdp.eval(`(() => { const a = document.getElementById('infocard').getAnimations()[0]; return a ? Number(a.effect.getTiming().duration) : 0; })()`) as number;
      if (dur < 400) fails.push(`${w}x${h} sticky: the card should slide up slowly (animation ${dur} ms)`); // 0.66: like a file out of a folder
      if (!up || up.title !== t0 || !up.float) fails.push(`${w}x${h} sticky: pointing at the box should slide it up ${JSON.stringify(up)}`);
      await shot(`sticky-up-${w}x${h}`);
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 400, y: 300 });
      await cdp.eval(`hordeShot.run(["hover 3,3"]); hordeShot.step(0.2)`);
      const down = await cdp.eval(card);
      if (!down || down.title !== t0 || down.float) fails.push(`${w}x${h} sticky: back in its box after leaving ${JSON.stringify(down)}`);
      console.log(`${w}x${h} sticky card: kept "${kept?.title}", slides up ${!!up?.float}`);
    }
    const g = units.find(u => u[1] === "garrison"); // a selected squad's card, for the eye
    if (g) { await cdp.eval(`hordeShot.run(["select 2,2", "select ${g[2]},${g[3]}", "hover 2,2"]); hordeShot.step(0.2);`); await shot(`card-select-${w}x${h}`); }
  }
  cdp.close();
} finally { chrome.kill(); rmSync(prof, { recursive: true, force: true }); }
console.log(`shots in ${out}`);
if (fails.length) { console.error(fails.join("\n")); process.exit(1); }
console.log("fitcheck: all pass");
