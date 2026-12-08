/* Test E2E w prawdziwym headless Chrome, sterowany przez Chrome DevTools Protocol.
 *
 * - Kliknięcia i klawisze idą przez Input.dispatchMouseEvent / Input.dispatchKeyEvent,
 *   czyli przez prawdziwe zdarzenia wejścia, a nie przez wywołania w kodzie.
 * - Pętla klatek działa na prawdziwym requestAnimationFrame (bez podmiany).
 * - Wyjątki JS i console.error z przeglądarki są zbierane i raportowane jako błędy.
 * - Kamera jest ustawiana przez API renderera (RZ.App.state().renderer.center), bo to nie jest
 *   część testowanego wejścia; symulację w krótkich testach AI przyspiesza RZ.App.debugRun.
 *
 * Użycie:  node tests/browser/e2e_cdp.mjs
 * Wymaga:  Node 22+ (globalny WebSocket), Google Chrome (CHROME=..., domyślnie /usr/bin/google-chrome).
 * Zrzuty i raport JSON trafiają do RZ_E2E_OUT (domyślnie katalog tymczasowy).
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const PORT = 9300 + Math.floor(Math.random() * 500);
const OUT = process.env.RZ_E2E_OUT || mkdtempSync(path.join(tmpdir(), 'rz_e2e_'));
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: !!ok, detail: String(detail) });
  console.log((ok ? 'OK   ' : 'FAIL ') + name + (!ok && detail ? '   [' + detail + ']' : ''));
}

// ---------- Chrome i CDP ----------
async function launchChrome() {
  const profile = mkdtempSync(path.join(tmpdir(), 'rz_prof_'));
  const proc = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--no-first-run',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--window-size=1280,800', 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { await fetch(`http://127.0.0.1:${PORT}/json/version`); return proc; } catch { await sleep(100); }
  }
  proc.kill();
  throw new Error('Chrome nie uruchomił się na porcie ' + PORT);
}

class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        this.errors.push('wyjątek: ' + (d.exception?.description || d.text) + ' (linia ' + d.lineNumber + ')');
      } else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(m.params.type)) {
        this.errors.push('console.' + m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
      } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
        this.errors.push('log: ' + m.params.entry.text);
      }
    };
  }
  send(method, params = {}) {
    const i = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(i, (m) => (m.error ? rej(new Error(m.error.message)) : res(m.result)));
      this.ws.send(JSON.stringify({ id: i, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
}

// ---------- Pomocnicze akcje ----------
async function waitFor(c, expr, timeout = 6000) {
  const t0 = Date.now();
  for (;;) {
    let v = false;
    try { v = await c.eval(expr); } catch { v = false; }
    if (v) return true;
    if (Date.now() - t0 > timeout) return false;
    await sleep(100);
  }
}
// Środek pierwszego widocznego elementu pasującego do selektora.
async function pos(c, sel) {
  return c.eval(`(() => {
    const el = Array.from(document.querySelectorAll(${JSON.stringify(sel)})).find(e => e.getClientRects().length > 0);
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
}
async function clickSel(c, sel) {
  const p = await pos(c, sel);
  if (!p) throw new Error('brak widocznego elementu: ' + sel);
  await click(c, p.x, p.y);
}
const visible = (c, id) => c.eval(`(() => { const e = document.getElementById(${JSON.stringify(id)}); return !!e && !e.classList.contains('hidden'); })()`);

async function mouseMove(c, x, y, buttons = 0) {
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons });
}
async function click(c, x, y, button = 'left') {
  const b = button === 'right' ? 2 : 1;
  await mouseMove(c, x, y);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: b, clickCount: 1 });
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 });
}
async function drag(c, x0, y0, x1, y1) {
  await mouseMove(c, x0, y0);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
  await mouseMove(c, Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2), 1);
  await mouseMove(c, x1, y1, 1);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', buttons: 0, clickCount: 1 });
}
async function tapKey(c, key, code, vk, modifiers = 0, holdMs = 0) {
  const text = modifiers === 0 && key.length === 1 ? key : undefined;
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, modifiers, text });
  if (holdMs) await sleep(holdMs);
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers });
}
// Ekran (piksele canvasu) dla punktu świata w kafelkach, na wysokości h (np. środek jednostki ~0.6).
// Zwraca null, gdy punkt jest za kamerą lub poza ekranem.
async function scr(c, x, y, h = 0.5) {
  const p = await c.eval(`RZ.App.screenOf(${x}, ${y}, ${h})`);
  if (!p) throw new Error(`punkt (${x},${y}) poza kamerą`);
  return p;
}
const center = (c, x, y) => c.eval(`RZ.App.state().renderer.center(${x}, ${y})`);
// Punkt ekranu bez żadnego obiektu pod kursorem (pusty teren).
async function emptySpot(c) {
  const p = await c.eval(`(() => {
    for (let sy = 120; sy < 560; sy += 16) for (let sx = 80; sx < 1200; sx += 16) {
      if (!RZ.App.pickScreen({ x: sx, y: sy })) return { x: sx, y: sy };
    }
    return null;
  })()`);
  if (!p) throw new Error('brak pustego punktu na ekranie');
  return p;
}
const snap = async (c, name) => {
  const r = await c.send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(OUT, name);
  writeFileSync(file, Buffer.from(r.data, 'base64'));
  return file;
};
const selIds = (c) => c.eval('RZ.App.state().S.sel.slice()');
const engine = (c) => c.eval('(() => { const s = RZ.App.state(); return { t: s.G.t, me: s.G.me, screen: s.screen }; })()');

// ---------- Scenariusz ----------
async function run(c) {
  // Menu
  check('menu visible at start', await visible(c, 'screen-menu'));
  check('Polish menu text rendered', await c.eval(`document.body.innerText.includes('Nowa kampania') && document.body.innerText.includes('Potyczka')`));

  await clickSel(c, '[data-act="go"][data-arg="setup"]');
  check('setup screen opens (real click)', await waitFor(c, `!document.getElementById('screen-setup').classList.contains('hidden')`));

  check('setup lists 10 world types, 7 sizes and the classic maps', await c.eval(`document.querySelectorAll('[data-act="setup-tpl"]').length === 11 && document.querySelectorAll('[data-act="setup-size"]').length === 7 && document.querySelectorAll('[data-act="setup-map"]').length === 3`));
  await clickSel(c, '[data-act="setup-map"][data-arg="mazowsze"]');
  await clickSel(c, '[data-act="start-skirmish"]');
  check('skirmish starts (screen=game)', await waitFor(c, `RZ.App.state().screen === 'game' && !!RZ.App.state().G`));
  check('HUD visible in game', await visible(c, 'hud'));
  check('HUD shows own faction name and colour', await c.eval(`document.getElementById('r-fname').textContent.includes('Rzeczpospolita') && document.getElementById('r-fcolor').style.background !== ''`));

  // Pętla klatek na prawdziwym rAF
  const fa = await c.eval('RZ.App.frames()');
  await sleep(700);
  const fb = await c.eval('RZ.App.frames()');
  // Próg 20 klatek w 0,7 s (≈28 fps) — renderer 2D na Canvas nie wymaga programowego GPU.
  check('real requestAnimationFrame loop runs', fb - fa >= 20, fa + ' -> ' + fb + ' in 0.7 s');

  const s0 = await c.eval(`(() => {
    const G = RZ.App.state().G;
    const hall = G.bldsOf(G.me).find(b => b.type === 'hall');
    const ws = G.unitsOf(G.me).filter(u => u.def.role === 'worker');
    return { hall: hall.id, hx: hall.x, hy: hall.y, workers: ws.map(u => u.id) };
  })()`);
  check('start: one hall and >=3 workers', !!s0.hall && s0.workers.length >= 3, 'workers=' + s0.workers.length);
  check('HUD gold matches engine', await c.eval(`document.getElementById('r-gold').textContent === String(Math.floor(RZ.App.state().G.players[RZ.App.state().G.me].res.gold))`));

  // Zaznaczanie budynku i rysowanie terenu pod nim
  await center(c, s0.hx, s0.hy);
  await sleep(150);
  let p = await scr(c, s0.hx, s0.hy);
  await click(c, p.x, p.y);
  await sleep(350);
  check('left click selects hall', (await selIds(c)).includes(s0.hall));
  check('command panel offers train for hall', await c.eval(`!!document.querySelector('#cmds [data-arg="train"][data-x="worker"]')`));
  // Widok izometryczny 2.5D: Canvas 2D rysuje teren, sprite'y i nakładki.
  check('Canvas 2D renderer is active', await c.eval('!!RZ.App.state().renderer && RZ.App.renderStats() !== null'));
  const st = await c.eval('RZ.App.renderStats()');
  check('scene has terrain canvas and drawn sprites', st.terrainPx > 100000 && st.sprites > 0, JSON.stringify(st));
  const hp3 = await scr(c, s0.hx, s0.hy, 0.9);
  const px = await c.eval(`RZ.App.pixelAt(${hp3.x}, ${hp3.y})`);
  check('canvas paints the hall (not the clear colour)', px[3] === 255 && !(px[0] === 12 && px[1] === 9 && px[2] === 5), JSON.stringify(px));
  await snap(c, '01_game_start.png');

  // Kółko myszy przybliża kamerę (w górę = bliżej).
  const zoom0 = await c.eval('RZ.App.focus().zoom');
  const under0 = await c.eval('RZ.App.state().renderer.worldOf(400, 200)');
  await c.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 400, y: 200, deltaX: 0, deltaY: -300 });
  await sleep(150);
  const zoom1 = await c.eval('RZ.App.focus().zoom');
  check('mouse wheel zooms the camera', zoom1 > zoom0, zoom0.toFixed(3) + ' -> ' + zoom1.toFixed(3));
  const under1 = await c.eval('RZ.App.state().renderer.worldOf(400, 200)');
  check('zoom keeps the point under the cursor', Math.hypot(under1.x - under0.x, under1.y - under0.y) < 0.05, JSON.stringify([under0, under1]));
  check('loading screen is hidden during play', await c.eval(`document.getElementById('loading').classList.contains('hidden')`));
  const art = await c.eval('RZ.App.renderStats()');
  check('unit animation frames are baked into atlases', art.baked > 0 && art.atlasPages >= 1, JSON.stringify(art));
  check('command icons are baked images', await c.eval(`(() => { const im = document.querySelector('#cmds [data-arg="train"] img'); return !!im && im.src.indexOf('data:image/png') === 0; })()`));
  await center(c, s0.hx, s0.hy);
  await sleep(120);

  // Szkolenie pracownika (prawdziwy klik w przycisk)
  const goldBefore = await c.eval('RZ.App.state().G.players[RZ.App.state().G.me].res.gold');
  await clickSel(c, '#cmds [data-arg="train"][data-x="worker"]');
  await sleep(150);
  const queued = await c.eval(`RZ.App.state().G.ents.get(${s0.hall}).queue.length`);
  check('train queues a worker (real click)', queued === 1, 'queue=' + queued);
  check('train spends gold', (await c.eval('RZ.App.state().G.players[RZ.App.state().G.me].res.gold')) < goldBefore);

  // Zaznaczanie pracownika
  const wid = s0.workers[0];
  const wpos = await c.eval(`(() => { const u = RZ.App.state().G.ents.get(${wid}); return { x: u.x, y: u.y }; })()`);
  await center(c, wpos.x, wpos.y);
  await sleep(120);
  p = await scr(c, wpos.x, wpos.y);
  await click(c, p.x, p.y);
  await sleep(300);
  let sel = await selIds(c);
  check('left click selects one worker', sel.length === 1 && s0.workers.includes(sel[0]), JSON.stringify(sel));

  // Prawy klik na drzewie -> zbieranie drewna
  const tree = await c.eval(`(() => { const G = RZ.App.state().G; const u = G.ents.get(${wid}); const t = G.nearestRes('wood', u.x, u.y, 40); return t ? { x: t.x, y: t.y } : null; })()`);
  check('a tree exists near the base', !!tree);
  if (tree) {
    await center(c, tree.x, tree.y);
    await sleep(120);
    p = await scr(c, tree.x, tree.y);
    await click(c, p.x, p.y, 'right');
    await sleep(120);
    const order = await c.eval(`RZ.App.state().G.ents.get(${sel[0]}).order.type`);
    check('right click on tree sends gather order', order === 'gather', order);
    const wood0 = await c.eval('RZ.App.state().G.players[RZ.App.state().G.me].stats.gathered.wood');
    await sleep(8000);
    const wood1 = await c.eval('RZ.App.state().G.players[RZ.App.state().G.me].stats.gathered.wood');
    check('gathering yields wood over time', wood1 > wood0, wood0 + ' -> ' + wood1);
    await snap(c, '02_game_gathering.png');
  }

  // Zaznaczanie prostokątem i grupy (Ctrl+1 / 1)
  await center(c, s0.hx, s0.hy);
  await sleep(150);
  await drag(c, 2, 60, 1270, 630);
  await sleep(300);
  sel = await selIds(c);
  const ownUnits = await c.eval(`RZ.App.state().S.sel.every(id => { const e = RZ.App.state().G.ents.get(id); return e && e.kind === 'unit' && e.owner === RZ.App.state().G.me; })`);
  check('box select picks several own units', sel.length >= 2 && ownUnits, sel.length + ' units');
  const groupSize = sel.length;
  await tapKey(c, '1', 'Digit1', 49, 2);
  const empty = await emptySpot(c);
  await click(c, empty.x, empty.y);
  await sleep(200);
  check('click on empty ground clears selection', (await selIds(c)).length === 0);
  await tapKey(c, '1', 'Digit1', 49, 0);
  await sleep(200);
  check('Ctrl+1 group recalled with key 1', (await selIds(c)).length === groupSize, (await selIds(c)).length + ' vs ' + groupSize);

  // Budowa domu: wybór w panelu, ruch kursora (podgląd), klik na mapie
  const housesBefore = await c.eval(`RZ.App.state().G.bldsOf(RZ.App.state().G.me).filter(b => b.type === 'house').length`);
  let placed = false;
  for (let attempt = 0; attempt < 3 && !placed; attempt++) {
    await clickSel(c, '#cmds [data-arg="build"][data-x="house"]');
    await sleep(200);
    const spot = await c.eval(`(() => {
      const s = RZ.App.state(), G = s.G, me = G.me;
      const hall = G.bldsOf(me).find(b => b.type === 'hall');
      const units = G.unitsOf(me);
      let best = null;
      for (let r = 4; r < 12 && !best; r++) for (let dx = -r; dx <= r && !best; dx++) for (let dy = -r; dy <= r && !best; dy++) {
        const tx = Math.round(hall.x) + dx, ty = Math.round(hall.y) + dy;
        if (G.checkBuild(me, 'house', tx, ty, false)) continue;
        if (units.some(u => u.x > tx - 1.5 && u.x < tx + 3.5 && u.y > ty - 1.5 && u.y < ty + 3.5)) continue;
        best = { tx, ty };
      }
      if (!best) return null;
      s.renderer.center(best.tx, best.ty);
      const p3 = s.renderer.screenOf(best.tx + 1, best.ty + 1, 0);
      return p3 ? { px: p3.x, py: p3.y } : null;
    })()`);
    if (!spot) break;
    await mouseMove(c, spot.px, spot.py);
    await sleep(120);
    await click(c, spot.px, spot.py);
    await sleep(150);
    placed = await c.eval(`RZ.App.state().G.bldsOf(RZ.App.state().G.me).filter(b => b.type === 'house').length`) === housesBefore + 1;
  }
  check('house placed by real click in build mode', placed);
  check('log reports construction start', await c.eval(`RZ.App.state().G.log.some(m => /Rozpoczęto budowę/.test(m.text))`));
  await snap(c, '03_game_build.png');

  // Klawiatura: strzałka przesuwa kamerę, Escape czyści zaznaczenie
  const camX0 = await c.eval('RZ.App.focus().x');
  await tapKey(c, 'ArrowRight', 'ArrowRight', 39, 0, 400);
  await sleep(50);
  const camX1 = await c.eval('RZ.App.focus().x');
  check('arrow key scrolls camera', Math.abs(camX1 - camX0) > 0.5, camX0.toFixed(2) + ' -> ' + camX1.toFixed(2));
  await tapKey(c, 'Escape', 'Escape', 27);
  await sleep(120);
  check('Escape clears selection and mode', (await selIds(c)).length === 0 && (await c.eval('RZ.App.state().S.mode')) === null);

  // Zegar i HUD odświeżają się w czasie rzeczywistym
  const clock0 = await c.eval('document.getElementById("clock").textContent');
  const t0 = await engine(c);
  await sleep(1500);
  const t1 = await engine(c);
  check('clock and simulation advance in real time', t1.t > t0.t + 1 && (await c.eval('document.getElementById("clock").textContent')) !== '' , clock0 + ' t ' + t0.t.toFixed(1) + ' -> ' + t1.t.toFixed(1));

  // Kampania: misja 1
  await clickSel(c, '#topbar [data-act="to-menu"]');
  check('to-menu returns to menu', await visible(c, 'screen-menu'));
  await clickSel(c, '[data-act="go"][data-arg="campaign"]');
  check('campaign list opens', await visible(c, 'screen-campaign'));
  check('mission 1 has a Graj button', await c.eval(`!!document.querySelector('[data-act="start-mission"][data-arg="1"]')`));
  await clickSel(c, '[data-act="start-mission"][data-arg="1"]');
  check('mission briefing shown', await waitFor(c, `!document.getElementById('screen-brief').classList.contains('hidden') && document.getElementById('brief-title').textContent.length > 0`));
  check('all thirteen missions in two campaigns are playable', await c.eval(`RZ.MISSIONS.every((m) => m.ready) && document.querySelectorAll('[data-act="start-mission"]').length === 13 && /KRESY W OGNIU/.test(document.body.textContent)`));
  await clickSel(c, '#brief-go');
  check('mission 1 starts', await waitFor(c, `RZ.App.state().screen === 'game' && !!RZ.App.state().G.scenario && RZ.App.state().G.scenario.def.id === 1`));
  await sleep(400);
  check('objectives panel filled', (await c.eval(`document.getElementById('objectives').textContent.length`)) > 0);
  await snap(c, '04_mission_start.png');

  // Przyspieszona symulacja przez raid (240 s) i koniec gry
  const mt0 = await c.eval('RZ.App.state().G.t');
  await c.eval('RZ.App.debugRun(300)');
  await sleep(400);
  const mt1 = await c.eval('RZ.App.state().G.t');
  check('mission simulation advances 300 s', mt1 - mt0 >= 299, (mt1 - mt0).toFixed(1));
  const over = await c.eval('!!RZ.App.state().G.over');
  if (over) {
    check('game-over screen shown when the game ends', await visible(c, 'screen-over'), await c.eval(`document.getElementById('over-title').textContent`));
    check('game-over text filled', (await c.eval(`document.getElementById('over-text').textContent.length`)) > 0);
    await clickSel(c, '#screen-over [data-act="again"]');
    check('again restarts the round', await waitFor(c, `RZ.App.state().screen === 'game' && RZ.App.state().G.t < 5`));
  } else {
    check('mission still running after 300 s (no false end)', !(await visible(c, 'screen-over')));
  }
  await snap(c, '05_mission_later.png');

  // Opcje
  await clickSel(c, '#topbar [data-act="to-menu"]');
  await clickSel(c, '[data-act="go"][data-arg="options"]');
  check('options screen opens', await visible(c, 'screen-options'));
  await clickSel(c, '[data-act="scroll"][data-arg="820"]');
  check('scroll speed option applied', (await c.eval('RZ.App.state().S.scroll')) === 820);

  // ---------- Światy 0.7.0: mapa Epicka z generatora, sektory terenu, kamera, minimapa ----------
  await clickSel(c, '#screen-options [data-act="go"][data-arg="menu"]');
  await clickSel(c, '[data-act="go"][data-arg="setup"]');
  await clickSel(c, '[data-act="setup-tpl"][data-arg="wisla"]');
  await clickSel(c, '[data-act="setup-size"][data-arg="epic"]');
  await clickSel(c, '[data-act="setup-add"][data-arg="enemy"]');
  await clickSel(c, '[data-act="setup-add"][data-arg="ally"]');
  check('setup: 4 players in the table after adding an enemy and an ally', await c.eval(`document.querySelectorAll('table.players tr').length === 4`));
  const tw0 = Date.now();
  await clickSel(c, '[data-act="start-skirmish"]');
  const wOk = await waitFor(c, `RZ.App.state().screen === 'game' && !!RZ.App.state().G && RZ.App.state().G.map.w > 200`, 60000);
  const wl = Date.now() - tw0;
  check('Epic world (x20) starts from the setup screen', wOk, 'loading ' + wl + ' ms');
  const wi = await c.eval(`(() => { const G = RZ.App.state().G, m = G.map; let road = 0; for (let k = 0; k < m.road.length; k++) road += m.road[k];
    return { w: m.w, h: m.h, players: G.players.length, starts: m.starts.length, chokes: m.chokes.length, road, props: m.props.length, mines: m.mines.length, trees: m.trees.length, pop: G.players[G.me].popLimit, teams: G.players.map(p => p.team) }; })()`);
  check('world: 4 players with own bases, teams set', wi.players === 4 && wi.starts === 4 && wi.teams[0] === wi.teams[3] && wi.teams[1] !== wi.teams[0], JSON.stringify(wi));
  check('world: rivers with crossings, trade roads, villages and ruins, gold', wi.chokes >= 3 && wi.road > 500 && wi.props >= 10 && wi.mines >= 40, JSON.stringify(wi));
  check('world: population limit 200 applied', wi.pop === 200 && (await c.eval('RZ.App.state().G.supplyCap(RZ.App.state().G.me)')) <= 200);
  check('fog of war hides a far enemy base at start', await c.eval(`(() => { const G = RZ.App.state().G; const en = G.players.find(p => G.hostile(G.me, p.idx)); const b = G.bldsOf(en.idx)[0]; return !G.visible(b) && G.map.fog[Math.floor(b.y) * G.map.w + Math.floor(b.x)] === 0; })()`));
  // przelot kamery nad mapą: sektory malowane na żądanie, pamięć podręczna w limicie
  const fly = await c.eval(`(async () => { const r = RZ.App.state().renderer, G = RZ.App.state().G, out = [];
    for (let i = 0; i < 14; i++) { r.center(G.map.w * (((i * 7) % 13) + 0.5) / 13, G.map.h * (((i * 5) % 13) + 0.5) / 13); await new Promise((res) => setTimeout(res, 260)); out.push(r.stats()); }
    return out; })()`);
  const last = fly[fly.length - 1];
  check('terrain sectors painted on demand while flying over the map', last.chunkPaints > 60 && fly.some((s) => s.chunksPaintedNow > 0 || s.chunksFallback > 0), JSON.stringify(last));
  check('terrain cache stays within its limit (LRU eviction)', last.chunksEvicted > 0 && last.cacheMB <= last.cacheLimitMB + 1, 'cache ' + last.cacheMB + '/' + last.cacheLimitMB + ' MB, evicted ' + last.chunksEvicted);
  check('average sector paint time below 60 ms', last.avgChunkMs < 60, last.avgChunkMs + ' ms');
  // klawisz Home wraca do głównej siedziby
  await c.eval('RZ.App.state().renderer.center(5, 5)');
  await tapKey(c, 'Home', 'Home', 36);
  await sleep(120);
  const home = await c.eval(`(() => { const s = RZ.App.state(), h = s.G.bldsOf(s.G.me).find(b => b.type === 'hall'), f = s.renderer.focus(); return Math.hypot(f.x - h.x, f.y - h.y); })()`);
  check('Home key centres the camera on the main hall', home < 0.5, 'distance ' + home.toFixed(2));
  // dwukrotne naciśnięcie numeru grupy: kamera na oddział
  await c.eval(`(() => { const s = RZ.App.state(); s.S.sel = s.G.unitsOf(s.G.me).map(u => u.id); })()`);
  await tapKey(c, '1', 'Digit1', 49, 2);
  await c.eval('RZ.App.state().renderer.center(5, 5)');
  await tapKey(c, '1', 'Digit1', 49); await sleep(60); await tapKey(c, '1', 'Digit1', 49);
  await sleep(100);
  const grp = await c.eval(`(() => { const s = RZ.App.state(), us = s.S.sel.map(id => s.G.ents.get(id)), f = s.renderer.focus(); const cx = us.reduce((a, u) => a + u.x, 0) / us.length, cy = us.reduce((a, u) => a + u.y, 0) / us.length; return { d: Math.hypot(f.x - cx, f.y - cy), n: us.length }; })()`);
  check('double-tapping a group number centres the camera on the group', grp.n >= 3 && grp.d < 0.5, JSON.stringify(grp));
  // minimapa: klik przenosi kamerę w odpowiednie miejsce świata
  const mm = await pos(c, '#minimap');
  await click(c, mm.x - 100 + 200 * 0.25, mm.y - 70 + 140 * 0.75);
  await sleep(120);
  const mf = await c.eval(`(() => { const s = RZ.App.state(), f = s.renderer.focus(); return { fx: f.x / s.G.map.w, fy: f.y / s.G.map.h }; })()`);
  check('minimap click jumps the camera to that part of the world', Math.abs(mf.fx - 0.25) < 0.06 && Math.abs(mf.fy - 0.75) < 0.06, JSON.stringify(mf));
  // płynny zoom: cel ustawiony od razu, widok dochodzi do niego w kolejnych klatkach
  const zc = await c.eval(`(async () => { const r = RZ.App.state().renderer; r.zoom(-600, 400, 300); const a = r.focus(); await new Promise((res) => setTimeout(res, 600)); const b = r.focus(); return { a: a.zoom, target: a.zoomTarget, b: b.zoom, min: b.zoomMin }; })()`);
  check('smooth zoom reaches its target over a few frames', zc.a < zc.target && Math.abs(zc.b - zc.target) < 0.01 && zc.min <= 0.5, JSON.stringify(zc));
  const fr0 = await c.eval('RZ.App.frames()'); await sleep(2000); const fr1 = await c.eval('RZ.App.frames()');
  const wst = await c.eval('RZ.App.renderStats()');
  check('Epic world renders frames continuously (software rendering in headless Chrome)', fr1 - fr0 >= 20, (fr1 - fr0) / 2 + ' fps, frame ' + wst.frameMs + ' ms, ' + wst.sprites + ' sprites');
  await snap(c, '07_world_epic.png');
  const wsim = await c.eval('(() => { const t0 = performance.now(); RZ.App.debugRun(240); return { ms: Math.round(performance.now() - t0), t: RZ.App.state().G.t }; })()');
  check('Epic world with 3 AI players: 240 s simulated without errors', wsim.t >= 239, JSON.stringify(wsim));
  await clickSel(c, '#topbar [data-act="to-menu"]');

  // Smoke: frakcje i mapy (krótkie symulacje AI, bez błędów)
  const combos = [['kozacy', 'bug'], ['szwedzi', 'puszcza'], ['moskwa', 'mazowsze'], ['rz', 'bug']];
  for (const [fac, map] of combos) {
    await clickSel(c, '[data-act="go"][data-arg="setup"]');
    await clickSel(c, `[data-act="setup-faction"][data-arg="${fac}"]`);
    await clickSel(c, `[data-act="setup-map"][data-arg="${map}"]`);
    await clickSel(c, '[data-act="start-skirmish"]');
    await waitFor(c, `RZ.App.state().screen === 'game'`);
    const r = await c.eval('(() => { const t0 = performance.now(); RZ.App.debugRun(90); return { ms: Math.round(performance.now() - t0), t: RZ.App.state().G.t }; })()');
    check(`smoke ${fac} on ${map}: 90 s simulated without errors`, r.t >= 89, JSON.stringify(r));
    await clickSel(c, '#topbar [data-act="to-menu"]');
  }

  // AI (trudny): budowa i szkolenie w 400 s symulacji
  await clickSel(c, '[data-act="go"][data-arg="setup"]');
  await clickSel(c, '[data-act="setup-map"][data-arg="mazowsze"]');
  await clickSel(c, '[data-act="setup-level"][data-arg="hard"]');
  await clickSel(c, '[data-act="start-skirmish"]');
  await waitFor(c, `RZ.App.state().screen === 'game'`);
  const ai = await c.eval(`(() => {
    const G = RZ.App.state().G;
    const t0 = performance.now();
    RZ.App.debugRun(400);
    const ms = performance.now() - t0;
    const en = G.players.filter(p => p.idx !== G.me);
    return { ms: Math.round(ms), blds: en.map(p => G.bldsOf(p.idx).length), trained: en.map(p => p.stats.trained) };
  })()`);
  check('AI builds structures (hard, 400 s)', ai.blds.some((n) => n >= 4), 'buildings=' + ai.blds.join(','));
  check('AI trains units (hard, 400 s)', ai.trained.some((n) => n >= 6), 'trained=' + ai.trained.join(','));
  check('400 s of simulation runs in < 20 s', ai.ms < 20000, ai.ms + ' ms');
  await snap(c, '06_ai_skirmish.png');
  return ai;
}

async function main() {
  execFileSync('python3', [path.join(ROOT, 'tools', 'build_web.py')], { stdio: 'inherit' });
  const url = pathToFileURL(path.join(ROOT, 'dist', 'index.html')).href;
  const proc = await launchChrome();
  let ws, c;
  let fatal = null;
  try {
    const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    c = new Cdp(ws);
    await c.send('Page.enable');
    await c.send('Runtime.enable');
    await c.send('Log.enable');
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await c.send('Page.navigate', { url });
    if (!(await waitFor(c, `document.readyState === 'complete' && !!window.RZ && !!RZ.App && !!RZ.App.state`, 10000))) {
      throw new Error('strona się nie załadowała (brak RZ.App)');
    }
    await run(c);
  } catch (e) {
    fatal = e;
    check('scenario ran without exception', false, e && (e.stack || e.message) || String(e));
  } finally {
    if (c) {
      check('no JavaScript errors or console.error during the run', c.errors.length === 0, c.errors.slice(0, 5).join(' | '));
    }
    ws?.close();
    proc.kill();
  }
  const failed = checks.filter((x) => !x.ok);
  const report = { checks, errors: c ? c.errors : [], out: OUT, fatal: fatal ? String(fatal.stack || fatal) : null };
  writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1), 'utf8');
  console.log('---');
  console.log(`sprawdzeń: ${checks.length}, nieudanych: ${failed.length}`);
  console.log('zrzuty i raport:', OUT);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
