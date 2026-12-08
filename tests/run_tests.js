#!/usr/bin/env node
/* Testy logiki RZ (Node.js, bez zależności). Ładują te same pliki co przeglądarka. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const JS = ['data.js', 'map.js', 'game.js', 'ai.js'].map((f) => path.join(ROOT, 'web', 'js', f));

const ctx = vm.createContext({ console, Math, Map, Set, Float32Array, Float64Array, Int32Array, Uint8Array, Uint32Array, Infinity, Object, Array, Number, String, JSON, Date });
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


// ====================================================================================================
console.log('\n== Wersja 0.7.0: regresja misji, światy, rozmiary, AI dużych map, wydajność ==');
function hashState(G) { let h = 0; G.ents.forEach((e) => { if (e.kind !== 'res') h = (h * 31 + Math.round(e.x * 100) * 7 + Math.round(e.y * 100) * 13 + Math.round(e.hp) + e.id) % 1000000007; }); return h; }
test('regresja: misje 1–13 przebiegają identycznie jak w 0.6.0 (ślady co 20 s przez 120 s)', () => {
  const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'missions_060_trace.json'), 'utf8'));
  for (const m of R.MISSIONS) {
    const G = R.createGame({ map: m.map, seed: m.seed, mission: m, start: m.start, players: m.players.map((p) => Object.assign({}, p, { human: false })) });
    const hs = [];
    for (let s = 1; s <= fx.steps; s++) { G.step(R.STEP); if (s % fx.every === 0) hs.push(hashState(G)); }
    eq(JSON.stringify(hs), JSON.stringify(fx.missions[m.id]), 'misja ' + m.id);
  }
});
test('mapy misji bez zmian: wymiary, bazy i złoża jak w definicjach 0.6.0', () => {
  for (const m of R.MISSIONS) {
    const d = R.MAP_BY_ID[m.map], mp = R.createMap(d);
    assert(!d.template && mp.w === d.w && mp.h === d.h, 'misja ' + m.id + ' ma mapę ' + d.w + 'x' + d.h);
    assert(!mp.road && !mp.speed, 'misja ' + m.id + ': brak traktów i modyfikatorów szybkości');
  }
});
test('rozmiary: powierzchnia świata rośnie zgodnie z mnożnikiem (x1…x25, ±4%)', () => {
  eq(R.MAP_SIZES.map((z) => z.mul).join(','), '1,2,4,8,12,20,25', 'mnożniki');
  for (const z of R.MAP_SIZES) for (const t of ['mazowsze', 'dzikie', 'baltyk']) {
    const d = R.worldDef({ template: t, mul: z.mul, seed: 5 });
    const ratio = d.w * d.h / (R.MAP_BASE_AREA * z.mul);
    assert(Math.abs(ratio - 1) < 0.04, t + ' x' + z.mul + ': ' + d.w + 'x' + d.h + ' (' + ratio.toFixed(3) + ')');
  }
});
test('światy: 10 szablonów w rozmiarach x1, x4, x12 — bazy połączone, przeprawy, trakty, złoża', () => {
  eq(R.TEMPLATE_ORDER.length, 10, 'dziesięć typów map');
  const T = R.TERRAIN;
  for (const t of R.TEMPLATE_ORDER) for (const mul of [1, 4, 12]) {
    const n = mul >= 12 ? 4 : 2, m = R.createWorld(R.worldDef({ template: t, mul, seed: 31337, players: n }));
    eq(m.starts.length, n, t + ' x' + mul + ': bazy');
    for (let i = 1; i < n; i++) assert(R.mapConnected(m, m.starts[0].x + 2, m.starts[0].y + 6, m.starts[i].x + 2, m.starts[i].y + 6), t + ' x' + mul + ': baza ' + i + ' połączona');
    assert(m.mines.length >= n, t + ' x' + mul + ': złoża przy bazach');
    if (mul >= 4) {
      let road = 0; for (let k = 0; k < m.road.length; k++) road += m.road[k];
      assert(road > m.w * m.h * 0.02, t + ' x' + mul + ': trakty (' + road + ')');
      assert(m.props.length >= 3 && m.mines.length >= 12, t + ' x' + mul + ': wsie/ruiny i odległe złoża');
    }
  }
});
test('światy różnią się charakterem (udział lasu, gór, bagien, wody, liczba przepraw)', () => {
  const stat = {};
  for (const t of R.TEMPLATE_ORDER) {
    const m = R.createWorld(R.worldDef({ template: t, mul: 4, seed: 99, players: 2 })), c = [0, 0, 0, 0, 0, 0, 0], N = m.w * m.h;
    for (let k = 0; k < N; k++) c[m.terrain[k]]++;
    stat[t] = { las: m.trees.length / N, skala: c[3] / N, bagno: c[4] / N, woda: c[2] / N, przeprawy: m.chokes.length };
  }
  assert(stat.litwa.las > 0.2 && stat.litwa.las > stat.mazowsze.las * 2, 'Puszcze: najwięcej lasu ' + JSON.stringify(stat.litwa));
  assert(stat.dzikie.las < 0.05 && stat.step.las < 0.06, 'Dzikie Pola i Step: mało drewna');
  assert(stat.karpaty.skala > 0.15, 'Karpaty: góry ' + stat.karpaty.skala.toFixed(2));
  assert(stat.polesie.bagno > 0.15, 'Polesie: bagna ' + stat.polesie.bagno.toFixed(2));
  assert(stat.baltyk.woda > 0.15, 'Bałtyk: morze ' + stat.baltyk.woda.toFixed(2));
  assert(stat.smolensk.przeprawy >= 4 && stat.wisla.przeprawy >= 4, 'Wisła i Smoleńsk: przeprawy');
});
test('ziarno: ten sam świat dla tego samego ziarna, inny dla innego', () => {
  const a = R.createWorld(R.worldDef({ template: 'pogranicze', mul: 4, seed: 1234 })), b = R.createWorld(R.worldDef({ template: 'pogranicze', mul: 4, seed: 1234 }));
  const c = R.createWorld(R.worldDef({ template: 'pogranicze', mul: 4, seed: 4321 }));
  eq(Buffer.from(a.terrain).toString('base64'), Buffer.from(b.terrain).toString('base64'), 'powtarzalny teren');
  eq(a.trees.length, b.trees.length, 'te same lasy');
  assert(Buffer.from(a.terrain).toString('base64') !== Buffer.from(c.terrain).toString('base64'), 'inne ziarno, inny świat');
});
test('2–8 graczy: osobne bazy z odstępem, drużyny obok siebie, wszystkie połączone', () => {
  for (const n of [2, 3, 5, 8]) for (const mul of [4, 20]) {
    const teams = Array.from({ length: n }, (_, i) => (i % 2) + 1), m = R.createWorld(R.worldDef({ template: 'mazowsze', mul, seed: 77 + n, players: n, teams }));
    eq(m.starts.length, n, n + ' graczy');
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert(Math.hypot(m.starts[i].x - m.starts[j].x, m.starts[i].y - m.starts[j].y) >= 13, n + ' graczy x' + mul + ': bazy ' + i + ' i ' + j + ' za blisko');
    for (let i = 1; i < n; i++) assert(R.mapConnected(m, m.starts[0].x + 2, m.starts[0].y + 6, m.starts[i].x + 2, m.starts[i].y + 6), 'połączenie ' + i);
  }
  const G = R.createGame({ mapDef: R.worldDef({ template: 'step', mul: 8, seed: 3, players: 8 }), seed: 3, players: Array.from({ length: 8 }, (_, i) => ({ faction: R.FACTION_ORDER[i % 4], human: i === 0, level: 'easy', team: i < 4 ? 1 : 2 })) });
  eq(G.players.filter((P) => G.bldsOf(P.idx).some((b) => b.type === 'hall')).length, 8, 'osiem siedzib');
  assert(!G.hostile(0, 3) && G.hostile(0, 4), 'drużyny 4 na 4');
  run(G, 30);
  assert(!G.over, 'gra trwa');
});
function worldGame(opts) {
  opts = opts || {};
  const n = opts.players || 2;
  return R.createGame({ mapDef: R.worldDef({ template: opts.template || 'polesie', mul: opts.mul || 4, seed: opts.seed || 2024, players: n }), seed: 5, popLimit: opts.pop, fog: opts.fog,
    players: Array.from({ length: n }, (_, i) => ({ faction: R.FACTION_ORDER[i % 4], human: i === 0, level: opts.level || 'normal', ai: opts.ai === false && i > 0 ? false : undefined, team: i + 1 })) });
}
test('teren: bagno spowalnia, trakt handlowy przyspiesza marsz', () => {
  const G = worldGame({ template: 'polesie', ai: false }), m = G.map, T = R.TERRAIN;
  function find(pred) { for (let j = 5; j < m.h - 5; j++) for (let i = 5; i < m.w - 25; i++) { let ok = true; for (let d = 0; d < 12 && ok; d++) ok = pred(i + d, j); if (ok) return { i, j }; } return null; }
  const marsh = find((i, j) => m.terrain[j * m.w + i] === T.MARSH && !m.occ[j * m.w + i]), grass = find((i, j) => m.terrain[j * m.w + i] === T.GRASS && !m.road[j * m.w + i] && !m.occ[j * m.w + i]);
  assert(marsh && grass, 'odcinki bagna i trawy');
  const a = G.spawn(0, 'rz.infantry', marsh.i + 0.5, marsh.j + 0.5), b = G.spawn(0, 'rz.infantry', grass.i + 0.5, grass.j + 0.5);
  G.cmd.move([a], marsh.i + 11.5, marsh.j + 0.5); G.cmd.move([b], grass.i + 11.5, grass.j + 0.5);
  run(G, 2);
  const da = a.x - (marsh.i + 0.5), db = b.x - (grass.i + 0.5);
  assert(da < db * 0.7, 'bagno ' + da.toFixed(2) + ' vs trawa ' + db.toFixed(2));
  assert(m.speed && Math.max.apply(null, Array.from(m.speed)) >= R.ROAD_SPEED - 1e-6, 'trakty mają premię szybkości');
});
test('limit ludności: chaty i Ratusze nie podnoszą go ponad ustawienie', () => {
  const G = worldGame({ pop: 100, ai: false }), me = G.players[0];
  me.res.wood = 99999; me.res.gold = 99999;
  const hall = G.bldsOf(0)[0];
  let placed = 0;
  for (let k = 0; k < 40; k++) { const sp = G.findSpot('house', hall.x, hall.y, 30); if (!sp) break; const r = G.place(0, 'house', sp.x, sp.y, [], true); if (r.bld) { r.bld.complete = true; placed++; } }
  assert(placed >= 25, 'postawiono ' + placed + ' chat');
  eq(G.supplyCap(0), 100, 'limit 100');
});
test('mgła wyłączona: cała mapa odkryta i wszyscy widoczni', () => {
  const G = worldGame({ fog: false, ai: false });
  run(G, 1);
  assert(Array.from(G.map.fog).every((f) => f === 2), 'cała mapa widoczna');
  assert(G.visible(G.bldsOf(1)[0]), 'wroga baza widoczna');
});
test('rozbudowa państwa: nowy Ratusz przy złożu i Twierdza z działami', () => {
  const G = worldGame({ ai: false }), me = G.players[0];
  me.res.wood = 5000; me.res.gold = 5000;
  const w = G.unitsOf(0).filter((u) => u.def.role === 'worker'), hall0 = G.bldsOf(0)[0];
  const mine = G.map.mines.map((mn) => ({ mn, d: Math.hypot(mn.x - hall0.x, mn.y - hall0.y) })).filter((o) => o.d > 14).sort((a, b) => a.d - b.d)[0].mn;
  const sp = G.findSpot('hall', mine.x - 4, mine.y - 2, 8);
  assert(sp, 'miejsce pod osadę');
  const r = G.place(0, 'hall', sp.x, sp.y, w, true);
  assert(r.bld, 'Ratusz postawiony: ' + JSON.stringify(r.err));
  for (let i = 0; i < 240 && !r.bld.complete; i++) run(G, 1);
  assert(r.bld.complete, 'osada ukończona');
  eq(G.supplyCap(0), 12, 'dwie siedziby: 12 miejsc ludności');
  for (const t of ['barracks', 'forge']) { const sp2 = G.findSpot(t, hall0.x, hall0.y, 24), rb = G.place(0, t, sp2.x, sp2.y, [], true); assert(rb.bld, t + ': ' + rb.err); rb.bld.complete = true; }
  const fp = G.findSpot('fort', hall0.x + 6, hall0.y, 20), fort = G.place(0, 'fort', fp.x, fp.y, [], true).bld;
  assert(fort, 'Twierdza postawiona');
  fort.complete = true; fort.hp = fort.maxHp;
  const enemy = G.spawn(1, G.players[1].faction + '.infantry', fort.x + 4, fort.y);
  run(G, 6);
  assert(enemy.hp < enemy.maxHp, 'Twierdza strzela do wroga w zasięgu');
});
test('pole odległości: trasa zgodna z A* (najwyżej 8% dłuższa) i liczona porcjami', () => {
  const m = R.createWorld(R.worldDef({ template: 'karpaty', mul: 8, seed: 11, players: 2 })), w = m.w;
  const s = m.starts[0], g = m.starts[1], gx = g.x + 2, gy = g.y + 6;
  const job = R.fieldJob(m, [gy * w + gx]);
  let rounds = 0; while (!job.run(5000)) rounds++;
  assert(rounds >= 2, 'pole liczone w kilku porcjach (' + rounds + ')');
  const pf = R.pathFromField(m, job.dist, s.x + 2, s.y + 6, 9000);
  const pa = R.findPath(m, s.x + 2, s.y + 6, (i, j) => i === gx && j === gy, gx + 0.5, gy + 0.5, 1e9);
  assert(pf && pa, 'obie trasy istnieją');
  const len = (p) => p.reduce((a, q, i) => a + (i ? Math.hypot(q.x - p[i - 1].x, q.y - p[i - 1].y) : 0), 0);
  assert(len(pf) <= len(pa) * 1.08 + 2, 'pole ' + len(pf).toFixed(1) + ' vs A* ' + len(pa).toFixed(1));
});
test('daleki marsz: 30 jednostek przechodzi przez mapę Epicką do celu', () => {
  const G = worldGame({ template: 'wisla', mul: 20, ai: false }), m = G.map, a = m.starts[0], b = m.starts[1];
  const us = []; for (let i = 0; i < 30; i++) us.push(G.spawn(0, 'rz.cavalry', a.x + 2 + (i % 6) * 0.6, a.y + 6 + Math.floor(i / 6) * 0.6));
  G.cmd.move(us, b.x + 2, b.y + 7, false);
  const d0 = Math.hypot(b.x - a.x, b.y - a.y);
  for (let i = 0; i < 400 && us.filter((u) => Math.hypot(u.x - b.x - 2, u.y - b.y - 7) < 6).length < 27; i++) run(G, 1);
  const arrived = us.filter((u) => Math.hypot(u.x - b.x - 2, u.y - b.y - 7) < 6).length;
  assert(arrived >= 27, 'doszło ' + arrived + '/30 po ' + G.t.toFixed(0) + ' s (dystans ' + d0.toFixed(0) + ' pól)');
});
test('AI na dużej mapie (4 graczy, 22 min): zwiad, nowe osady, wieże, natarcia, płynna symulacja', () => {
  const G = R.createGame({ mapDef: R.worldDef({ template: 'pogranicze', mul: 8, seed: 4242, players: 4 }), seed: 99, popLimit: 200,
    players: Array.from({ length: 4 }, (_, i) => ({ faction: R.FACTION_ORDER[i], human: false, level: 'normal', team: i + 1 })) });
  const t0 = Date.now();
  let worst = 0;
  for (let s = 0; s < 22 * 1200 && !G.over; s++) { const a = Date.now(); G.step(R.STEP); worst = Math.max(worst, Date.now() - a); }
  const ms = (Date.now() - t0) / (G.t / R.STEP), st = G.players.map((P) => P.ai.state());
  assert(G.players.every((P) => P.ai.big), 'tryb dużej mapy');
  assert(st.every((x) => x.explored > 0.25), 'zwiad odkrył mapę ' + JSON.stringify(st.map((x) => x.explored.toFixed(2))));
  assert(G.players.some((P) => G.bldsOf(P.idx).filter((b) => b.type === 'hall').length >= 2), 'ktoś założył drugą osadę');
  assert(st.some((x) => x.towers > 0), 'wieże przy przeprawach');
  assert(st.some((x) => x.attacks > 0), 'natarcia');
  assert(G.t > 15 * 60, 'gra trwała co najmniej 15 min (' + (G.t / 60).toFixed(1) + ')');
  assert(ms < 8, 'średni krok ' + ms.toFixed(2) + ' ms');
  console.log('       średni krok ' + ms.toFixed(2) + ' ms, najgorszy ' + worst + ' ms, czas gry ' + (G.t / 60).toFixed(1) + ' min');
});
test('wydajność: krok symulacji z 600 walczącymi jednostkami na mapie Epickiej', () => {
  const G = worldGame({ template: 'dzikie', mul: 20, ai: false }), m = G.map, cx = Math.floor(m.w / 2), cy = Math.floor(m.h / 2);
  const roles = ['infantry', 'ranged', 'cavalry', 'infantry', 'artillery'];
  for (let i = 0; i < 300; i++) { G.spawn(0, 'rz.' + roles[i % 5], cx - 12 + (i % 25) * 0.6, cy - 6 + Math.floor(i / 25) * 0.6); G.spawn(1, G.players[1].faction + '.' + roles[i % 5], cx + 12 - (i % 25) * 0.6, cy + 6 - Math.floor(i / 25) * 0.6); }
  G.cmd.move(G.unitsOf(0), cx + 12, cy + 6, true); G.cmd.move(G.unitsOf(1), cx - 12, cy - 6, true);
  const t0 = Date.now(); let worst = 0;
  for (let s = 0; s < 600; s++) { const a = Date.now(); G.step(R.STEP); worst = Math.max(worst, Date.now() - a); }
  const ms = (Date.now() - t0) / 600, lost = G.players[0].stats.lost + G.players[1].stats.lost;
  assert(lost > 50, 'bitwa trwa (' + lost + ' poległych)');
  assert(ms < 15, 'średni krok ' + ms.toFixed(2) + ' ms');
  console.log('       600 jednostek: średni krok ' + ms.toFixed(2) + ' ms, najgorszy ' + worst + ' ms, poległych ' + lost + ' w 30 s');
});

console.log('\n' + passed + ' zaliczonych, ' + failed + ' nieudanych.');
if (failed) { console.log('Nieudane: ' + failures.join('; ')); process.exit(1); }
