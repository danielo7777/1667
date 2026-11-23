#!/usr/bin/env node
/* Testy logiki RZ (Node.js, bez zależności). Ładują te same pliki co przeglądarka. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const JS = ['data.js', 'map.js', 'game.js', 'ai.js'].map((f) => path.join(ROOT, 'web', 'js', f));

const ctx = vm.createContext({ console, Math, Map, Set, Float32Array, Int32Array, Uint8Array, Infinity, Object, Array, Number, String, JSON });
for (const f of JS) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
const R = ctx.RZ;

let passed = 0, failed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok   ' + name);
  } catch (e) {
    failed++;
    failures.push(name);
    console.log('  FAIL ' + name + '\n       ' + (e && e.message ? e.message : e));
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'eq') + ': oczekiwano ' + JSON.stringify(b) + ', otrzymano ' + JSON.stringify(a)); }

function mkGame(overrides) {
  const cfg = Object.assign({
    map: 'mazowsze', seed: 42,
    players: [
      { faction: 'rz', human: true },
      { faction: 'kozacy', human: false, level: 'normal' }
    ]
  }, overrides || {});
  return R.createGame(cfg);
}
function run(G, seconds) {
  const n = Math.round(seconds / R.STEP);
  for (let i = 0; i < n; i++) G.step(R.STEP);
}
function unitsOf(G, owner, role) { return G.unitsOf(owner).filter((u) => !role || u.def.role === role); }
function bldOf(G, owner, type) { return G.bldsOf(owner).find((b) => b.type === type); }
function nearestTree(G, u) { return G.nearestRes('wood', u.x, u.y, 999); }

console.log('\n== Dane gry ==');
test('każda frakcja ma pracownika, piechotę, strzelców, kawalerię i artylerię', () => {
  for (const fid of R.FACTION_ORDER) {
    for (const slot of ['worker', 'infantry', 'ranged', 'cavalry', 'artillery']) {
      assert(R.UNIT[fid + '.' + slot], fid + ' brak ' + slot);
    }
  }
});
test('elita: jednostka (husarz, gwardia, strzelcy) lub budynek (kozacki tabor)', () => {
  assert(R.UNIT['rz.elite'] && R.UNIT['rz.elite'].name === 'Husarz', 'husarz');
  assert(R.UNIT['szwedzi.elite'] && R.UNIT['moskwa.elite'], 'elita szwedzka/moskiewska');
  eq(R.FACTIONS.kozacy.units.elite, null, 'kozacy nie mają elity-jednostki');
  eq(R.FACTIONS.kozacy.eliteBuilding, 'tabor', 'tabor');
});
test('każda jednostka ma szkoleniowy budynek istniejący w danych', () => {
  for (const d of Object.values(R.UNIT)) {
    assert(R.BUILDINGS[d.trainer], d.id + ' trainer ' + d.trainer);
    assert(d.cost && d.time > 0 && d.hp > 0, d.id + ' statystyki');
  }
});
test('wymagania budynków i technologii wskazują istniejące typy', () => {
  for (const b of Object.values(R.BUILDINGS)) for (const r of b.requires) assert(R.BUILDINGS[r], b.name + ' -> ' + r);
  for (const t of Object.values(R.TECHS)) assert(t.cost && t.time > 0, t.name);
  for (const b of R.BUILD_MENU) assert(R.BUILDINGS[b], 'menu ' + b);
});
test('każda mapa i misja ma poprawne identyfikatory', () => {
  const ids = new Set(R.MAPS.map((m) => m.id));
  eq(ids.size, R.MAPS.length, 'unikalne id map');
  assert(R.MISSIONS[0].ready && R.MAP_BY_ID[R.MISSIONS[0].map], 'misja 1 działa na istniejącej mapie');
  eq(R.CAMPAIGNS.length, 2, 'dwie kampanie');
  eq(R.CAMPAIGNS[0].missions.length, 8, 'osiem misji pierwszej kampanii');
  eq(R.CAMPAIGNS[1].missions.length, 5, 'pięć misji drugiej kampanii');
  eq(new Set(R.MISSIONS.map((m) => m.id)).size, R.MISSIONS.length, 'unikalne id misji');
});
test('pliki danych zapisane w UTF-8 zawierają polskie znaki', () => {
  const txt = fs.readFileSync(path.join(ROOT, 'web', 'js', 'data.js'), 'utf8');
  assert(/[ąćęłńóśźż]/.test(txt) && txt.includes('Żywność') && txt.includes('Kuźnia'), 'polskie litery w danych');
});

console.log('\n== Mapa i ścieżki ==');
test('wszystkie mapy: bazy połączone lądem (z drzewami i złożami)', () => {
  for (const def of R.MAPS) {
    const G = mkGame({ map: def.id });
    const m = G.map;
    const a = { x: 9, y: m.h - 8 }, b = { x: m.w - 5, y: 7 };
    assert(R.mapConnected(m, a.x, a.y, b.x, b.y), def.id + ': bazy nierozłączne');
  }
});
test('mapa ma złoża i drzewa (drewno w zasięgu bazy)', () => {
  for (const def of R.MAPS) {
    const G = mkGame({ map: def.id });
    const mines = [...G.ents.values()].filter((e) => e.kind === 'res' && e.res === 'gold');
    const trees = [...G.ents.values()].filter((e) => e.kind === 'res' && e.res === 'wood');
    assert(mines.length >= 2, def.id + ' złoża bazowe ' + mines.length);
    assert(trees.length > 30, def.id + ' drzewa ' + trees.length);
  }
});
test('A* znajduje drogę na pustym polu i omija ścianę', () => {
  const m = { w: 6, h: 6, terrain: new Uint8Array(36), occ: new Int32Array(36), fog: new Uint8Array(36), starts: [], mines: [], trees: [] };
  const p = R.findPath(m, 0, 0, (i, j) => i === 5 && j === 5, 5.5, 5.5, 1000);
  assert(p && p.length === 5 && p[p.length - 1].x === 5.5, 'prosta ścieżka');
  for (let j = 0; j < 6; j++) m.terrain[j * 6 + 3] = R.TERRAIN.ROCK;
  m.terrain[2 * 6 + 3] = R.TERRAIN.GRASS;
  const p2 = R.findPath(m, 0, 0, (i, j) => i === 5 && j === 5, 5.5, 5.5, 1000);
  assert(p2 && p2.length > 5, 'objazd przez przejście');
  for (let j = 0; j < 6; j++) m.terrain[j * 6 + 3] = R.TERRAIN.ROCK;
  eq(R.findPath(m, 0, 0, (i, j) => i === 5 && j === 5, 5.5, 5.5, 1000), null, 'brak drogi');
});

console.log('\n== Start gry ==');
test('start: dwie bazy, po 3 pracowników, cel startowy ustawiony', () => {
  const G = mkGame();
  eq(G.players.length, 2, 'gracze');
  eq(G.me, 0, 'ja = gracz 0');
  eq(unitsOf(G, 0, 'worker').length, 3, 'pracownicy gracza');
  eq(unitsOf(G, 1, 'worker').length, 3, 'pracownicy AI');
  assert(bldOf(G, 0, 'hall') && bldOf(G, 1, 'hall'), 'ratusze');
  eq(G.supplyCap(0), 6, 'podaż startowa');
  assert(G.map.fog.some((v) => v === 2), 'mgła wojny odkrywa teren');
});
test('nazwy budynków zależą od frakcji (Ratusz/Obóz/Dwór/Gród)', () => {
  const G = mkGame({ players: [{ faction: 'kozacy', human: true }, { faction: 'moskwa', human: false }] });
  eq(G.bname(0, 'hall'), 'Obóz');
  eq(G.bname(1, 'hall'), 'Gród');
  eq(G.bname(0, 'farm'), 'Folwark');
});

console.log('\n== Ekonomia i budowa ==');
test('pracownik ścina drzewo i dostarcza drewno do ratusza', () => {
  const G = mkGame();
  const w = unitsOf(G, 0, 'worker')[0];
  const tree = nearestTree(G, w);
  G.cmd.gather([w], tree);
  run(G, 45);
  assert(G.players[0].stats.gathered.wood >= 10, 'zebrano drewno: ' + G.players[0].stats.gathered.wood);
});
test('pracownik zbiera złoto z kopalni', () => {
  const G = mkGame();
  const w = unitsOf(G, 0, 'worker')[0];
  const mine = G.nearestRes('gold', w.x, w.y, 999);
  G.cmd.gather([w], mine);
  run(G, 60);
  assert(G.players[0].stats.gathered.gold >= 10, 'złoto: ' + G.players[0].stats.gathered.gold);
});
test('postawiony folwark powstaje i produkuje żywność', () => {
  const G = mkGame();
  const hall = bldOf(G, 0, 'hall'), w = unitsOf(G, 0, 'worker')[0];
  const spot = G.findSpot('farm', hall.x, hall.y, 10);
  assert(spot, 'miejsce pod folwark');
  const r = G.place(0, 'farm', spot.x, spot.y, [w], false);
  assert(r.bld, 'budowa: ' + (r.err || ''));
  run(G, 120);
  const farm = bldOf(G, 0, 'farm');
  assert(farm && farm.complete, 'folwark ukończony');
  const f0 = G.players[0].res.food;
  run(G, 16);
  assert(G.players[0].res.food >= f0 + 8, 'żywność rośnie');
});
test('chata zwiększa podaż ludności po ukończeniu', () => {
  const G = mkGame();
  const hall = bldOf(G, 0, 'hall'), w = unitsOf(G, 0, 'worker')[0];
  const spot = G.findSpot('house', hall.x, hall.y, 10);
  const r = G.place(0, 'house', spot.x, spot.y, [w], false);
  assert(r.bld, r.err);
  eq(G.supplyCap(0), 6, 'przed ukończeniem');
  run(G, 60);
  eq(G.supplyCap(0), 10, 'po ukończeniu');
});
test('budynek bez wymaganego poprzednika jest odrzucany', () => {
  const G = mkGame();
  const hall = bldOf(G, 0, 'hall');
  const spot = G.findSpot('barracks', hall.x, hall.y, 10);
  const r = G.place(0, 'stable', spot.x, spot.y, [], false);
  assert(r.err && r.err.includes('Wymaga'), 'stajnia bez koszar: ' + r.err);
});
test('koszty są pobierane i brak surowców blokuje budowę', () => {
  const G = mkGame({ start: { gold: 0, wood: 10, food: 0 } });
  const hall = bldOf(G, 0, 'hall');
  const spot = G.findSpot('house', hall.x, hall.y, 10);
  const r = G.place(0, 'house', spot.x, spot.y, [], false);
  eq(r.err, 'Brak surowców.', 'komunikat');
});

console.log('\n== Produkcja i walka ==');
test('ratusz szkoli pracownika, koszary piechotę (po ukończeniu)', () => {
  const G = mkGame();
  eq(G.trainUnit(bldOf(G, 0, 'hall'), 'worker'), null, 'szkolenie');
  run(G, 12);
  eq(unitsOf(G, 0, 'worker').length, 4, 'nowy pracownik');
  const hall = bldOf(G, 0, 'hall');
  const spot = G.findSpot('barracks', hall.x, hall.y, 10);
  const r = G.place(0, 'barracks', spot.x, spot.y, [unitsOf(G, 0, 'worker')[0]], false);
  assert(r.bld, r.err);
  run(G, 120);
  const barr = bldOf(G, 0, 'barracks');
  assert(barr && barr.complete, 'koszary gotowe');
  eq(G.trainUnit(barr, 'infantry'), null, 'szkolenie piechoty');
  eq(G.trainUnit(hall, 'infantry'), 'Ten budynek nie szkoli tej jednostki.', 'zły budynek');
  run(G, 20);
  eq(unitsOf(G, 0, 'infantry').length, 1, 'piechur gotowy');
});
test('piechota atakuje wroga i zadaje obrażenia', () => {
  const G = mkGame();
  const mine = G.spawn(0, 'rz.infantry', 20.5, 20.5);
  const foe = G.spawn(1, 'kozacy.infantry', 22.5, 20.5);
  G.cmd.attack([mine], foe);
  run(G, 6);
  assert(foe.dead || foe.hp < foe.maxHp, 'trafienie piechoty');
});
test('szarża husarska: pierwsze uderzenie po rozpędzeniu zadaje więcej obrażeń', () => {
  const G = mkGame();
  const kid = G.spawn(0, 'rz.elite', 20.5, 20.5);
  const foe = G.spawn(1, 'kozacy.infantry', 26.5, 20.5);
  G.cmd.attack([kid], foe);
  let first = null;
  for (let i = 0; i < 400 && first === null; i++) {
    const before = foe.hp;
    G.step(R.STEP);
    if (foe.hp < before) first = before - foe.hp;
  }
  assert(first !== null, 'brak trafienia');
  assert(first > 12, 'szarża powinna zadać > 12, było ' + first);
});

console.log('\n== Sztuczna inteligencja ==');
test('AI zbiera surowce, buduje i szkoli wojsko (3 minuty gry)', () => {
  const G = mkGame({ players: [{ faction: 'rz', human: false, level: 'normal' }, { faction: 'szwedzi', human: false, level: 'normal' }] });
  run(G, 180);
  for (let p = 0; p < 2; p++) {
    const st = G.players[p].stats;
    assert(st.gathered.wood + st.gathered.gold > 60, 'gracz ' + p + ' zbiera');
    assert(G.bldsOf(p).length >= 3, 'gracz ' + p + ' buduje: ' + G.bldsOf(p).length);
    assert(G.players[p].stats.trained >= 4, 'gracz ' + p + ' szkoli');
  }
});
test('AI-kozacy (poziom trudny) buduje koszary i kuźnię w ciągu 7 minut', () => {
  const G = mkGame({ players: [{ faction: 'kozacy', human: false, level: 'hard' }, { faction: 'moskwa', human: false, level: 'easy' }] });
  run(G, 420);
  const types = G.bldsOf(0).map((b) => b.type);
  assert(types.includes('barracks') && types.includes('forge'), 'koszary + kuźnia: ' + types.join(','));
});

console.log('\n== Misja 1 ==');
test('misja 1: napad najemników o czasie i liczba celów', () => {
  const G = mkGame({ map: 'mazowsze', mission: R.MISSIONS[0], players: [{ faction: 'rz', human: true }, { faction: 'szwedzi', human: false, base: false }] });
  run(G, 30);
  eq(G.scenario.raidSpawned, false, 'napad jeszcze nie');
  eq(G.scenario.obj.length, 4, 'cztery cele');
  run(G, 215);
  assert(G.scenario.raidSpawned, 'napad o 240 s');
  eq(G.unitsOf(1).length, 6, 'sześciu najemników');
});
test('misja 1: po zniszczeniu najemników i spełnieniu celów — zwycięstwo', () => {
  const G = mkGame({ map: 'mazowsze', mission: R.MISSIONS[0], players: [{ faction: 'rz', human: true }, { faction: 'szwedzi', human: false, base: false }] });
  run(G, 250);
  for (const u of G.unitsOf(1)) G.applyDamage(u, 99999, G.unitsOf(0)[0]);
  run(G, 0.1);
  assert(G.scenario.obj[3].done, 'cel 4 spełniony');
  assert(!G.over, 'bez zwycięstwa, cele 1–3 niespełnione');
});
test('misja 1 wygrywalna przez gracza sterowanego AI (samouczek działa)', () => {
  const G = mkGame({
    map: 'mazowsze', mission: R.MISSIONS[0],
    players: [{ faction: 'rz', human: false, level: 'normal' }, { faction: 'szwedzi', human: false, base: false }]
  });
  for (let i = 0; i < 900 && !G.over; i++) run(G, 1);
  assert(G.over && G.over.win, 'brak zwycięstwa po 15 min: ' + JSON.stringify(G.over) + ' cele=' + JSON.stringify(G.scenario.obj.map((o) => o.done)));
});

console.log('\n== Misje 2–8 i silnik scenariuszy ==');
function missionGame(m, level) {
  return R.createGame({ map: m.map, seed: m.seed, mission: m, start: m.start,
    players: m.players.map((p, i) => Object.assign({}, p, { human: false }, i === 0 ? { level: level || 'normal' } : {})) });
}
test('każda misja startuje, ma cele i mapę z dojściem do baz wroga', () => {
  for (const m of R.MISSIONS) {
    assert(m.ready && R.MAP_BY_ID[m.map], 'misja ' + m.id + ' gotowa i ma mapę');
    const G = missionGame(m);
    run(G, 1);
    assert(G.scenario.obj.length >= 1, 'misja ' + m.id + ': cele');
    assert(!G.over, 'misja ' + m.id + ': nie kończy się od razu');
    for (let i = 1; i < G.map.starts.length; i++) {
      const a = G.map.starts[0], b = G.map.starts[i];
      assert(R.findPath(G.map, a.x + 2, a.y + 5, (x, y) => Math.abs(x - (b.x + 2)) <= 3 && Math.abs(y - (b.y + 5)) <= 3, b.x + 2, b.y + 5, 20000), 'misja ' + m.id + ': droga do bazy ' + i);
    }
  }
});
test('sojusznicy się nie atakują, wrogowie tak', () => {
  const m = R.MISSIONS.find((x) => x.id === 8), G = missionGame(m);
  assert(!G.hostile(1, 2) && G.hostile(0, 1) && G.hostile(0, 2) && G.hostile(2, 0), 'drużyny');
  eq(G.enemyOf(1), 0, 'AI armii północnej celuje w gracza');
  const a = G.spawn(1, 'szwedzi.infantry', 30, 24), b = G.spawn(2, 'moskwa.infantry', 30.6, 24);
  run(G, 3);
  eq(a.hp, a.maxHp, 'sojusznik nie bije sojusznika');
  eq(b.hp, b.maxHp, 'i odwrotnie');
});
test('wozy kupieckie nie słuchają rozkazów, a konwój dojeżdża traktem', () => {
  const m = R.MISSIONS.find((x) => x.id === 2), G = missionGame(m);
  const w = G.unitsOf(0).filter((u) => u.tag === 'convoy');
  eq(w.length, 3, 'trzy wozy');
  const x0 = w[0].x;
  G.cmd.move(w, 5, 5, false);
  eq(w[0].order.type, 'idle', 'rozkaz zignorowany');
  for (const u of G.unitsOf(1)) G.applyDamage(u, 99999, w[0]);
  for (let i = 0; i < 300 && !G.over; i++) { run(G, 1); for (const u of G.unitsOf(1)) G.applyDamage(u, 99999, G.unitsOf(0)[0]); }
  assert(w[0].x !== x0 || w[0].dead, 'wozy ruszyły');
  assert(G.scenario.convoy.arrived >= 2 && G.scenario.convoy.lost === 0, 'dojechały wozy: ' + JSON.stringify(G.scenario.convoy));
  assert(G.over && G.over.win, 'misja wygrana po dojeździe konwoju');
});
test('jeńcy: neutralni dla wszystkich, uwolnieni przechodzą do gracza dopiero bez straży i wież', () => {
  const m = R.MISSIONS.find((x) => x.id === 9), G = missionGame(m);
  assert(!G.hostile(1, 2) && !G.hostile(0, 2), 'neutralni nie są wrogami');
  const cap = G.unitsOf(2).filter((u) => u.tag === 'captive');
  eq(cap.length, 12, 'dwunastu jeńców');
  const c0 = cap[0], sol = G.spawn(0, 'rz.infantry', c0.x + 1, c0.y);
  run(G, 1);
  eq(c0.owner, 2, 'strażnicy obok: jeniec zostaje');
  G.ents.forEach((e) => { if ((e.owner === 1) && !e.dead && Math.hypot(e.x - c0.x, e.y - c0.y) < 12) G.applyDamage(e, 99999, sol); });
  run(G, 1);
  eq(c0.owner, 0, 'po rozbiciu straży jeniec przechodzi do gracza');
  eq(c0.tag, 'rescued', 'oznaczony jako uwolniony');
});
test('poseł: jego śmierć kończy misję porażką', () => {
  const m = R.MISSIONS.find((x) => x.id === 11), G = missionGame(m);
  const env = G.unitsOf(0).find((u) => u.tag === 'envoy');
  assert(env && env.def.name === 'Poseł królewski', 'poseł jest w oddziale');
  G.applyDamage(env, 99999, G.unitsOf(1)[0]);
  run(G, 0.2);
  assert(G.over && !G.over.win && /Poseł/.test(G.over.reason), 'porażka: ' + JSON.stringify(G.over));
});
test('napady pomijane po wykonaniu celu (kryjówki w misji 12)', () => {
  const m = R.MISSIONS.find((x) => x.id === 12), G = missionGame(m);
  G.bldsOf(1).filter((b) => b.tag === 'kryjowka').forEach((b) => G.applyDamage(b, 99999, G.unitsOf(0)[0]));
  run(G, 300);
  assert(G.scenario.waves.every((w) => w.skipped), 'wszystkie napady pominięte');
  eq(G.unitsOf(1).filter((u) => u.wave !== undefined).length, 0, 'brak zbójców z napadów');
});
test('AI wraca do porzuconej budowy', () => {
  const G = mkGame({ players: [{ faction: 'rz', human: true }, { faction: 'kozacy', human: false, level: 'normal' }] });
  run(G, 90);
  const site = G.bldsOf(1).find((b) => !b.complete) || (() => { const h = G.bldsOf(1)[0]; const s2 = G.findSpot('barracks', h.x, h.y, 14); G.players[1].res.wood += 200; G.place(1, 'barracks', s2.x, s2.y, [], true); return G.bldsOf(1).find((b) => !b.complete); })();
  for (const u of G.unitsOf(1)) if (u.order.type === 'build') G.cmd.stop([u]);
  const p0 = site.progress;
  run(G, 40);
  assert(site.complete || site.progress > p0 + 0.05, 'budowa ruszyła dalej: ' + p0.toFixed(2) + ' -> ' + site.progress.toFixed(2));
});
test('bezczynne jednostki nie stoją jedna na drugiej', () => {
  const G = mkGame({ players: [{ faction: 'rz', human: true }, { faction: 'kozacy', human: false, ai: false }] });
  const us = [];
  for (let i = 0; i < 6; i++) us.push(G.spawn(0, 'rz.infantry', 20.5, 18.5));
  run(G, 4);
  let minD = 9;
  for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) minD = Math.min(minD, Math.hypot(us[i].x - us[j].x, us[i].y - us[j].y));
  assert(minD > 0.3, 'najmniejszy odstęp ' + minD.toFixed(2));
});
// Bot sprawdzający wygrywalność: AI prowadzi ekonomię i obronę strony gracza, a gdy jest cel z miejscem
// na mapie i dość wojska, armia rusza tam marszem z atakiem (armaty strzelają w budynek z celu).
function missionBot(m, level, maxT) {
  const G = R.createGame({ map: m.map, seed: m.seed, mission: m, start: m.start,
    players: m.players.map((p) => Object.assign({}, p, { human: false })) });
  const opts = { army: true, attackSize: 18 };
  G.players[0].ai = R.createAI(G, 0, level, opts);
  let botT = 0;
  while (!G.over && G.t < maxT) {
    G.step(R.STEP);
    if ((botT -= R.STEP) > 0) continue;
    botT = 3;
    const first = G.scenario.obj.find((o) => !o.done && !o.optional);
    const obj = first && first.at ? first : null, def = first && m.objectives.find((o) => o.id === first.id);
    const army = G.unitsOf(0).filter((u) => u.def.role !== 'worker' && !u.def.scripted && u.tag !== 'envoy');
    if (def && def.kind === 'units') G.bldsOf(0).forEach((b) => { if (b.complete && b.queue.length < 2) G.trainUnit(b, def.slot || def.role); });
    const hall = G.bldsOf(0).find((b) => b.type === 'hall'), threat = hall && G.nearestEnemyUnit(0, hall.x, hall.y, 13);
    const go = army.filter((u) => u.order.type !== 'attack');
    const light = def && ['escort', 'rescue', 'reach'].indexOf(def.kind) >= 0;
    const pursue = !threat && obj && army.length >= (light ? 1 : 14);
    // jednostki z tagiem (uwolnieni jeńcy, poseł) idą do celu; poseł trzyma się kilka pól za eskortą
    if (def && def.kind === 'reach') {
      const tagged = G.unitsOf(0).filter((u) => def.tags.indexOf(u.tag) >= 0), fighters = army.filter((u) => def.tags.indexOf(u.tag) < 0);
      const cx = fighters.reduce((a, u) => a + u.x, 0) / (fighters.length || 1), cy = fighters.reduce((a, u) => a + u.y, 0) / (fighters.length || 1);
      const nearDest = !fighters.length || Math.hypot(cx - obj.at.x, cy - obj.at.y) < 6 || def.tags[0] !== 'envoy', dl = Math.hypot(obj.at.x - cx, obj.at.y - cy) || 1;
      if (tagged.length) G.cmd.move(tagged, nearDest ? obj.at.x : cx - (obj.at.x - cx) / dl * 6, nearDest ? obj.at.y : cy - (obj.at.y - cy) / dl * 6, false);
    }
    opts.army = !pursue && !(def && def.kind === 'units');
    if (pursue && go.length) {
      G.cmd.move(go, obj.at.x, obj.at.y, true);
      if (def.kind === 'destroy') {
        const tg = G.bldsOf(def.owner).filter((b) => !def.type || b.type === def.type).sort((a, b) => Math.hypot(a.x - obj.at.x, a.y - obj.at.y) - Math.hypot(b.x - obj.at.x, b.y - obj.at.y))[0];
        const art = army.filter((u) => u.def.role === 'artillery');
        if (tg && art.length) G.cmd.attack(art, tg);
      }
    }
  }
  return G;
}
for (const [id, level] of [[2, 'normal'], [3, 'normal'], [4, 'normal'], [5, 'normal'], [6, 'normal'], [7, 'normal'], [8, 'normal'], [9, 'normal'], [10, 'normal'], [11, 'normal'], [12, 'normal'], [13, 'normal']]) {
  test('misja ' + id + ' wygrywalna przez bota (' + level + ')', () => {
    const m = R.MISSIONS.find((x) => x.id === id), G = missionBot(m, level, 1800);
    assert(G.over && G.over.win, 'misja ' + id + ': ' + JSON.stringify(G.over) + ' t=' + G.t.toFixed(0) + ' cele=' + G.scenario.obj.map((o) => (o.done ? '+' : '-') + o.text).join(' | '));
  });
}

console.log('\n== Symulacja AI kontra AI (stabilność) ==');
test('partia AI kontra AI kończy się zwycięzcą (kilka ustawień, do 25 min gry)', () => {
  const setups = [
    [{ faction: 'rz', level: 'normal' }, { faction: 'kozacy', level: 'normal' }, 'bug', 99],
    [{ faction: 'szwedzi', level: 'normal' }, { faction: 'moskwa', level: 'hard' }, 'puszcza', 7]
  ];
  for (const [a, b, map, seed] of setups) {
    const G = mkGame({ map, seed, players: [Object.assign({ human: false }, a), Object.assign({ human: false }, b)] });
    for (let i = 0; i < 1500 && !G.over; i++) run(G, 1);
    assert(G.over && G.over.winner >= 0, map + ': brak zwycięzcy po ' + G.t.toFixed(0) + ' s');
    assert(G.players[0].stats.killed + G.players[1].stats.killed > 10, map + ': zbyt mało walk');
  }
});

console.log('\n' + passed + ' zaliczonych, ' + failed + ' nieudanych.');
if (failed) { console.log('Nieudane: ' + failures.join('; ')); process.exit(1); }
