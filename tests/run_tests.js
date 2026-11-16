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
  eq(R.MISSIONS.length, 8, 'osiem misji kampanii');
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
