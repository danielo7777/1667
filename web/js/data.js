/* RZECZPOSPOLITA 1667: OGIEŃ I STAL — dane gry.
 * Czysty JavaScript bez DOM: ten sam plik wczytuje przeglądarka i testy (Node.js).
 * Wszystkie liczby są parametrami balansu — łatwo je zmienić w jednym miejscu. */
var RZ = {};

(function (R) {
  'use strict';

  R.VERSION = '0.6.0';
  R.TILE = 32;                       // rozmiar kafelka w pikselach
  R.STEP = 0.05;                     // stały krok symulacji w sekundach
  R.CARRY = 10;                      // ile surowca pracownik niesie naraz
  R.MAX_QUEUE = 5;                   // maksymalna długość kolejki produkcji
  R.HARVEST_TIME = { wood: 1.6, gold: 2.2 };
  R.RESOURCES = ['gold', 'wood', 'food'];
  R.RES_NAMES = { gold: 'Złoto', wood: 'Drewno', food: 'Żywność' };
  R.START_RES = { gold: 500, wood: 300, food: 4 };

  // Teren: 0 trawa, 1 droga, 2 woda, 3 skała, 4 bagno, 5 most, 6 ruiny. Woda, skała i ruiny blokują ruch.
  // Bagno spowalnia (TERRAIN_SPEED), most przeprowadza przez wodę. Na bagnie, moście i ruinach nie wolno budować.
  R.TERRAIN = { GRASS: 0, DIRT: 1, WATER: 2, ROCK: 3, MARSH: 4, BRIDGE: 5, RUIN: 6 };
  R.TERRAIN_BLOCKS = [false, false, true, true, false, false, true];
  R.TERRAIN_BUILD = [true, true, false, false, false, false, false];
  R.TERRAIN_SPEED = [1, 1, 0, 0, 0.55, 1, 0];
  R.ROAD_SPEED = 1.25;               // premia szybkości na traktach handlowych (mapy 0.7.0)
  R.TERRAIN_CACHE_MB = 30;           // domyślny limit pamięci podręcznej sektorów terenu (zmienny w Opcjach)

  // Deterministyczny generator liczb (xorshift32).
  R.rng = function (seed) {
    var s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };

  // Stały szum dla pojedynczego kafelka (do wariacji wizualnych).
  R.hash = function (i, j, s) {
    var h = Math.imul(i + 1, 374761393) ^ Math.imul(j + 1, 668265263) ^ Math.imul((s | 0) + 7, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };

  R.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };

  // Role jednostek: wspólne statystyki. Frakcje tylko nadpisują nazwy i wybrane wartości.
  R.ROLES = {
    worker:    { name: 'Pracownik', hp: 40, armor: 0, dmg: 4, range: 1, cd: 1.2, speed: 2.2, sight: 6, acquire: 0, cost: { gold: 40, food: 1 }, time: 10, supply: 1, trainer: 'hall' },
    infantry:  { name: 'Piechota', hp: 80, armor: 1, dmg: 7, range: 1, cd: 1.3, speed: 2.0, sight: 7, acquire: 6, cost: { gold: 60, food: 1 }, time: 14, supply: 1, trainer: 'barracks' },
    ranged:    { name: 'Strzelcy', hp: 55, armor: 0, dmg: 9, range: 4.5, cd: 1.6, speed: 1.9, sight: 8, acquire: 7, cost: { gold: 70, wood: 10, food: 1 }, time: 18, supply: 1, trainer: 'barracks' },
    cavalry:   { name: 'Konnica', hp: 110, armor: 2, dmg: 11, range: 1, cd: 1.4, speed: 3.4, sight: 9, acquire: 7, cost: { gold: 110, wood: 20, food: 2 }, time: 24, supply: 2, trainer: 'stable', charge: 2 },
    artillery: { name: 'Artyleria', hp: 90, armor: 1, dmg: 28, range: 6, cd: 3.2, speed: 1.3, sight: 8, acquire: 8, cost: { gold: 150, wood: 100, food: 2 }, time: 35, supply: 2, trainer: 'workshop', siege: 2 }
  };

  // Frakcje. `units` mapuje sloty na specyfikacje; slot „elite” może mieć inną rolę.
  R.FACTION_ORDER = ['rz', 'kozacy', 'szwedzi', 'moskwa'];
  R.FACTIONS = {
    rz: {
      name: 'Rzeczpospolita Obojga Narodów', color: '#8e1b2b', trim: '#e2b84a', hall: 'Ratusz',
      desc: 'Mocna kawaleria, handel i gospodarka folwarczna. Elita: husaria z mechaniką szarży.',
      units: {
        worker: { name: 'Chłop' },
        infantry: { name: 'Piechur' },
        ranged: { name: 'Muszkieter' },
        cavalry: { name: 'Rajtar', charge: 1.5 },
        artillery: { name: 'Lekka armata' },
        elite: { name: 'Husarz', role: 'cavalry', hp: 170, armor: 4, dmg: 16, speed: 3.2, charge: 2.5, cost: { gold: 200, wood: 40, food: 2 }, time: 40, wings: true }
      }
    },
    kozacy: {
      name: 'Kozacy', color: '#2a5fa8', trim: '#e8c52b', hall: 'Obóz',
      desc: 'Szybkie wypady, tania piechota i obrona taborowa. Elita: kozacki tabor (stacjonarny budynek).',
      units: {
        worker: { name: 'Chłop' },
        infantry: { name: 'Kozak pieszy', hp: 90, dmg: 8, cost: { gold: 50, food: 1 } },
        ranged: { name: 'Kozak z samopałem', range: 5, dmg: 8 },
        cavalry: { name: 'Kozak konny', hp: 95, dmg: 9, speed: 3.6, charge: 1.5 },
        artillery: { name: 'Lekka armata' },
        elite: null
      },
      eliteBuilding: 'tabor'
    },
    szwedzi: {
      name: 'Szwedzi', color: '#1f3572', trim: '#f0c53c', hall: 'Dwór',
      desc: 'Znakomita piechota, muszkieterzy i artyleria. Elita: gwardia szwedzka.',
      units: {
        worker: { name: 'Robotnik' },
        infantry: { name: 'Piechur' },
        ranged: { name: 'Muszkieter' },
        cavalry: { name: 'Rajtar', charge: 1.5 },
        artillery: { name: 'Ciężka armata', hp: 110, dmg: 36, range: 6.5, cd: 3.6, cost: { gold: 200, wood: 130, food: 3 }, time: 45 },
        elite: { name: 'Gwardia szwedzka', role: 'infantry', hp: 130, armor: 4, dmg: 11, cost: { gold: 120, food: 1 }, time: 24, plume: true }
      }
    },
    moskwa: {
      name: 'Wojska moskiewskie', color: '#2c5e3a', trim: '#f2f0e6', hall: 'Gród',
      desc: 'Duże armie piechoty, strzelcy i obrona. Elita: strzelcy moskiewscy.',
      units: {
        worker: { name: 'Chłop' },
        infantry: { name: 'Milicjant', hp: 85, armor: 2 },
        ranged: { name: 'Strzelec', range: 5 },
        cavalry: { name: 'Jazda bojarska', hp: 120, armor: 3, charge: 1.5 },
        artillery: { name: 'Lekka armata' },
        elite: { name: 'Strzelcy moskiewscy', role: 'ranged', hp: 95, armor: 2, dmg: 12, range: 5, cost: { gold: 110, wood: 20, food: 1 }, time: 26, plume: true }
      }
    }
  };

  // Gotowe definicje jednostek: klucz „frakcja.slot”.
  R.UNIT = {};
  R.FACTION_ORDER.forEach(function (fid) {
    var F = R.FACTIONS[fid];
    Object.keys(F.units).forEach(function (slot) {
      var spec = F.units[slot];
      if (!spec) return;
      var role = spec.role || slot;
      var d = Object.assign({}, R.ROLES[role], spec);
      d.role = role;
      d.slot = slot;
      d.faction = fid;
      d.id = fid + '.' + slot;
      d.elite = slot === 'elite';
      R.UNIT[d.id] = d;
    });
  });

  // Budynki. `requires` — typy, które muszą być ukończone u właściciela.
  R.BUILDINGS = {
    hall:     { name: 'Ratusz', size: 4, hp: 1200, armor: 3, sight: 7, cost: { wood: 350, gold: 200 }, time: 75, supply: 6, drop: ['gold', 'wood', 'food'], requires: [] },
    house:    { name: 'Chata', size: 2, hp: 420, armor: 1, sight: 3, cost: { wood: 60 }, time: 25, supply: 4, requires: ['hall'] },
    lumber:   { name: 'Tartak', size: 2, hp: 500, armor: 1, sight: 4, cost: { wood: 90 }, time: 35, drop: ['wood'], requires: ['hall'] },
    farm:     { name: 'Folwark', size: 2, hp: 520, armor: 1, sight: 4, cost: { wood: 100 }, time: 35, produce: { food: 4, every: 8 }, requires: ['hall'] },
    barracks: { name: 'Koszary', size: 3, hp: 800, armor: 2, sight: 5, cost: { wood: 150 }, time: 50, requires: ['hall'] },
    stable:   { name: 'Stajnia', size: 3, hp: 820, armor: 2, sight: 5, cost: { wood: 150, gold: 50 }, time: 50, requires: ['barracks'] },
    workshop: { name: 'Warsztat', size: 3, hp: 900, armor: 2, sight: 5, cost: { wood: 180, gold: 90 }, time: 60, requires: ['barracks'] },
    forge:    { name: 'Kuźnia', size: 3, hp: 800, armor: 2, sight: 5, cost: { wood: 150, gold: 100 }, time: 50, requires: ['barracks'] },
    tower:    { name: 'Wieża strażnicza', size: 2, hp: 500, armor: 2, sight: 7, cost: { wood: 80, gold: 40 }, time: 40, attack: { dmg: 8, range: 6, cd: 2 }, requires: ['barracks'] },
    fort:     { name: 'Twierdza', size: 4, hp: 2400, armor: 5, sight: 9, cost: { wood: 400, gold: 350 }, time: 90, supply: 4, attack: { dmg: 14, range: 7, cd: 1.6 }, requires: ['forge'] },
    tabor:    { name: 'Kozacki tabor', size: 2, hp: 700, armor: 3, sight: 7, cost: { wood: 150, gold: 100 }, time: 50, attack: { dmg: 12, range: 6, cd: 1.6 }, requires: ['barracks'], only: 'kozacy' }
  };
  // Ratusz w menu to kolejna osada (punkt zbiórki surowców i ludność); Twierdza to umocnienie z działami.
  R.BUILD_MENU = ['house', 'lumber', 'farm', 'barracks', 'stable', 'workshop', 'forge', 'tower', 'tabor', 'hall', 'fort'];

  // Technologie: badane w kuźni, działają od razu (bonusy liczone w symulacji).
  R.TECHS = {
    ostrza:  { name: 'Lepsze ostrza', cost: { gold: 200 }, time: 40, desc: '+2 obrażeń piechoty i kawalerii' },
    proch:   { name: 'Lepszy proch', cost: { gold: 200, wood: 100 }, time: 45, desc: '+2 obrażeń strzelców i artylerii' },
    pancerz: { name: 'Stalowe zbroje', cost: { gold: 250 }, time: 50, desc: '+1 pancerza całej armii wojskowej' }
  };

  // Wóz kupiecki z misji eskortowych: jedzie sam (skrypt misji), nie walczy i nie przyjmuje rozkazów.
  R.UNIT.wagon = {
    id: 'wagon', name: 'Wóz kupiecki', role: 'wagon', slot: 'wagon', faction: 'rz', elite: false, scripted: true,
    hp: 340, armor: 3, dmg: 0, range: 0, cd: 1, speed: 0.9, sight: 6, acquire: 0, cost: {}, time: 1, supply: 0, trainer: 'hall'
  };

  // Poseł królewski z misji eskortowej: słaby w walce konny dyplomata, którym kieruje gracz.
  R.UNIT.envoy = Object.assign({}, R.UNIT['rz.cavalry'], {
    id: 'envoy', name: 'Poseł królewski', slot: 'envoy', elite: false, hp: 220, armor: 2, dmg: 4, speed: 2.0, charge: 1, sight: 9
  });

  // Mapy potyczek (generowane proceduralnie z ziarna — powtarzalne).
  R.MAPS = [
    { id: 'mazowsze', name: 'Mazowieckie pola', desc: 'Otwarte pola i rzadkie lasy.', seed: 1177, w: 48, h: 36, forest: 0.10, river: false, rocks: 0.004, mines: 3 },
    { id: 'bug', name: 'Przeprawa przez Bug', desc: 'Rzeka z jednym brodem pośrodku.', seed: 2302, w: 52, h: 38, forest: 0.14, river: true, rocks: 0.006, mines: 4 },
    { id: 'puszcza', name: 'Lasy Podlasia', desc: 'Gęste lasy i mało złota.', seed: 3719, w: 48, h: 40, forest: 0.26, river: false, rocks: 0.01, mines: 2 }
  ];
  // Mapy kampanii (nie ma ich na liście potyczek).
  R.MISSION_MAPS = [
    { id: 'trakt', name: 'Trakt przez puszczę', seed: 4127, w: 56, h: 40, forest: 0.30, river: false, rocks: 0.006, mines: 2,
      road: [[[9, -9], [18, -12], [27, -17], [36, -21], [46, -24], [55, -25]]] },
    { id: 'brod', name: 'Bród na Bugu', seed: 4410, w: 56, h: 40, forest: 0.12, river: true, rocks: 0.006, mines: 4, clear: [[33, 20, 6]] },
    { id: 'pola', name: 'Pola pod Zborowem', seed: 5521, w: 58, h: 40, forest: 0.07, river: false, rocks: 0.004, mines: 4 },
    { id: 'kresy5', name: 'Pogranicze', seed: 6630, w: 52, h: 40, forest: 0.18, river: false, rocks: 0.008, mines: 3 },
    { id: 'zalew', name: 'Rozlewisko', seed: 7741, w: 56, h: 42, forest: 0.12, river: true, rocks: 0.006, mines: 4, clear: [[-9, 12, 5]] },
    { id: 'twierdza', name: 'Twierdza nad rzeką', seed: 8852, w: 60, h: 44, forest: 0.10, river: true, rocks: 0.005, mines: 4, clear: [[-8, 8, 8.5]] },
    { id: 'kresy', name: 'Pole bitwy na kresach', seed: 9963, w: 64, h: 48, forest: 0.13, river: false, rocks: 0.005, mines: 6,
      starts: [[5, -10], [-9, 5], [-9, -10]] },
    // Kampania KRESY W OGNIU
    { id: 'jeziora', name: 'Pojezierze', seed: 10441, w: 60, h: 44, forest: 0.12, river: false, rocks: 0.004, mines: 4,
      lakes: [[21, 15, 5], [39, 29, 6], [14, 26, 3], [47, 11, 3.5], [30, 40, 3]] },
    { id: 'przelecz', name: 'Przełęcz Wilcza', seed: 11552, w: 60, h: 44, forest: 0.10, river: false, rocks: 0.003, mines: 4,
      walls: [[[16, 0], [26, 11], [33, 20], [42, 29], [50, 36], [60, 40]]], passes: [[26, 11, 2.6], [42, 29, 2.6]], hills: [[8, 8, 3], [52, 14, 3]] },
    { id: 'rozstaje', name: 'Rozstaje nad Słuczą', seed: 12663, w: 64, h: 44, forest: 0.16, river: false, rocks: 0.004, mines: 3,
      riverH: { y: 22, fords: [14, 46] }, clear: [[-6, 5, 3]] },
    { id: 'gory', name: 'Złote Wzgórza', seed: 13774, w: 60, h: 46, forest: 0.10, river: false, rocks: 0.004, mines: 9,
      hills: [[20, 12, 4], [34, 24, 5], [16, 34, 3.5], [46, 36, 4], [50, 18, 3.5], [30, 8, 3]], clear: [[-8, 8, 6]] },
    { id: 'stepy', name: 'Dzikie Pola', seed: 14885, w: 72, h: 52, forest: 0.05, river: false, rocks: 0.004, mines: 8,
      starts: [[5, -10], [5, 5], [-9, 5], [-9, -10]], lakes: [[36, 26, 4]], hills: [[24, 14, 3], [48, 38, 3]] }
  ];
  // ---- Światy potyczek (od 0.7.0) ----
  // Rozmiar to mnożnik powierzchni względem mapy standardowej (52x40 = 2080 pól); jednostki i budynki mają stałą skalę.
  R.MAP_BASE_AREA = 2080;
  R.MAP_SIZES = [
    { id: 'std', name: 'Standardowa', mul: 1 }, { id: 's', name: 'Mała', mul: 2 }, { id: 'm', name: 'Średnia', mul: 4 },
    { id: 'l', name: 'Duża', mul: 8 }, { id: 'xl', name: 'Ogromna', mul: 12 }, { id: 'epic', name: 'Epicka', mul: 20 }, { id: 'max', name: 'Kolosalna', mul: 25 }
  ];
  /* Szablony map: parametry jednego potoku generatora (map.js, R.createWorld).
   *  forest: ułamek lądu pod lasem (płaty z polanami), groves: zagajniki, rivers: liczba rzek, bigRiver: [min, max] szerokość
   *  pierwszej rzeki, fords: trakty przechodzą brodem zamiast mostem, lakes/marsh: ułamek jezior i bagien, mountains: ułamek gór
   *  (grzbiety z przełęczami na traktach), hills: wzgórza, villages/ruins: gęstość wsi i ruin, gold: mnożnik odległych złóż. */
  R.MAP_TEMPLATES = {
    mazowsze: { name: 'Mazowieckie równiny', desc: 'Pola, zagajniki, wsie i rzeczki z brodami. Gęsta sieć traktów.', aspect: 1.35,
      p: { forest: 0.12, forestScale: 9, groves: 0.7, rivers: 2, fords: true, fordEvery: 30, lakes: 0.008, marsh: 0.01, villages: 1.4, ruins: 0.3, gold: 1, roadLoops: 0.55 } },
    litwa: { name: 'Puszcze litewskie', desc: 'Ogromne puszcze z polanami i jeziorami. Trakty wiodą przez las.', aspect: 1.3,
      p: { forest: 0.55, forestScale: 13, groves: 0.3, rivers: 1, lakes: 0.05, marsh: 0.03, villages: 0.5, ruins: 0.3, gold: 0.8, goldClusters: 0.4, roadLoops: 0.3 } },
    wisla: { name: 'Dolina Wisły', desc: 'Szeroka rzeka z mostami i brodami, łęgi i nadrzeczne wsie.', aspect: 1.3,
      p: { forest: 0.15, groves: 0.5, rivers: 2, bigRiver: [4.5, 6], floodplain: 3.5, marsh: 0.05, lakes: 0.01, villages: 1.1, ruins: 0.4, gold: 1, fordEvery: 40, riverTrees: 0.25, roadLoops: 0.4 } },
    dzikie: { name: 'Dzikie Pola', desc: 'Bezkresny step, kurhany i mało drewna. Raj dla jazdy.', aspect: 1.45,
      p: { forest: 0.03, forestScale: 7, groves: 0.08, rivers: 1, fords: true, fordEvery: 26, lakes: 0.004, hills: 0.5, villages: 0.25, ruins: 0.25, gold: 0.9, goldClusters: 0.5, riverTrees: 0.35, steppeTrees: false, roadLoops: 0.2 } },
    karpaty: { name: 'Karpackie przełęcze', desc: 'Grzbiety górskie z przełęczami, doliny i bogate złoża.', aspect: 1.3,
      p: { mountains: 0.3, ridgeScale: 15, forest: 0.22, groves: 0.4, rivers: 1, fords: true, lakes: 0.004, villages: 0.5, ruins: 0.5, gold: 1.5, goldClusters: 0.5, roadLoops: 0.25 } },
    polesie: { name: 'Bagna Polesia', desc: 'Bagna spowalniają wojska. Groble, rozlewiska i wyspy suchego lądu.', aspect: 1.3,
      p: { marsh: 0.32, forest: 0.2, groves: 0.5, rivers: 2, lakes: 0.03, villages: 0.6, ruins: 0.3, gold: 1, riverTrees: 0.2, roadLoops: 0.3 } },
    baltyk: { name: 'Wybrzeże Bałtyku', desc: 'Morze na północy, ujścia rzek, nadmorskie bory i laguny.', aspect: 1.25, coast: 0.18,
      p: { forest: 0.22, forestScale: 10, groves: 0.4, rivers: 2, lakes: 0.015, marsh: 0.03, villages: 0.8, ruins: 0.3, gold: 1, roadLoops: 0.35 } },
    smolensk: { name: 'Smoleńskie pogranicze', desc: 'Lasy, rzeki i ruiny warowni na spornej granicy.', aspect: 1.3,
      p: { forest: 0.3, groves: 0.5, rivers: 2, lakes: 0.01, hills: 0.6, marsh: 0.02, villages: 0.6, ruins: 1.6, gold: 1.1, roadLoops: 0.4 } },
    step: { name: 'Step ukraiński', desc: 'Step przecięty wielką rzeką z brodami, chutory na brzegach.', aspect: 1.45,
      p: { forest: 0.05, groves: 0.12, rivers: 1, bigRiver: [3.5, 5], fords: true, fordEvery: 30, hills: 0.35, villages: 0.8, ruins: 0.3, gold: 0.9, riverTrees: 0.45, steppeTrees: false, roadLoops: 0.3 } },
    pogranicze: { name: 'Pogranicze Rzeczypospolitej', desc: 'Wszystkiego po trochu: wzgórza, rzeka, lasy, wsie i ruiny.', aspect: 1.3,
      p: { forest: 0.2, groves: 0.5, rivers: 1, lakes: 0.01, hills: 0.7, marsh: 0.02, villages: 0.8, ruins: 0.6, gold: 1, roadLoops: 0.4 } }
  };
  R.TEMPLATE_ORDER = ['mazowsze', 'litwa', 'wisla', 'dzikie', 'karpaty', 'polesie', 'baltyk', 'smolensk', 'step', 'pogranicze'];
  R.MAP_BY_ID = {};
  R.MAPS.concat(R.MISSION_MAPS).forEach(function (m) { R.MAP_BY_ID[m.id] = m; });

  // Kampania: POPIÓŁ I KORONA. Wszystkie wydarzenia i oddziały przeciwnika są fikcyjne.
  R.CAMPAIGN = {
    title: 'POPIÓŁ I KORONA',
    intro: 'Rok 1667. Po latach wojen fikcyjny rotmistrz Jan Żegocki dostaje zadanie odbudowy zniszczonych dóbr i zabezpieczenia szlaków. Każda misja ma etykietę mówiącą, jak blisko faktów się trzyma. Oddziały przeciwnika są zmyślone.'
  };
  /* Format misji (silnik scenariuszy w game.js):
   *  players: gracze (pierwszy to człowiek); base: false = bez Ratusza i bez AI; team: sojusze.
   *  setup: budynki i jednostki na starcie; at: [x, y] (ujemne od prawej/dolnej krawędzi) albo { base, dx, dy }.
   *  waves: fale wrogów o czasie (at) albo po wykonaniu celu (after, delay); target: 'hall' | 'convoy' | punkt.
   *  convoy: wozy kupieckie jadące same z punktu from do to; need = ile musi dojechać.
   *  objectives: kind = build | army | units | gather | survive | waves | destroy | defeat | hold | escort;
   *              after = cel pojawia się dopiero po wykonaniu innego. Wygrana: wszystkie cele bez optional.
   *  Porażka: utrata wszystkich budynków, rozbity konwój albo upływ czasu (limit). */
  R.MISSIONS = [
    {
      id: 1, name: 'Popioły Mazowsza', tag: 'fikcja', ready: true, map: 'mazowsze', seed: 77,
      desc: 'Samouczek. Odbuduj folwark, zbierz surowce, zbuduj koszary i odeprzyj napad niedobitków najemników.',
      brief: 'Wieś pod Liwem leży w zgliszczach. Odbuduj folwark, postaw koszary i wyszkol oddział, zanim wrócą najemnicy, którzy spalili osadę.',
      tips: ['Zaznacz chłopów i kliknij prawym przyciskiem drzewo lub złoże, żeby zbierali surowce.', 'Folwark daje żywność, a chaty miejsce na ludność.', 'Napad przyjdzie z północnego wschodu po 4 minutach.'],
      start: { gold: 300, wood: 250, food: 4 },
      players: [{ faction: 'rz', human: true }, { faction: 'szwedzi', base: false, name: 'Najemnicy (fikcja)' }],
      waves: [{ at: 240, owner: 1, units: ['infantry', 'ranged', 'cavalry', 'infantry', 'ranged', 'cavalry'], from: [-5, 4], target: 'hall', msg: 'Najemnicy zbliżają się do osady!' }],
      objectives: [
        { kind: 'build', type: 'farm', text: 'Odbuduj folwark' },
        { kind: 'build', type: 'barracks', text: 'Zbuduj koszary' },
        { kind: 'army', n: 4, text: 'Wyszkol żołnierzy' },
        { kind: 'waves', text: 'Odeprzyj napad najemników' }
      ],
      winText: 'Napad odparty. Misja wykonana.'
    },
    {
      id: 2, name: 'Droga przez puszczę', tag: 'fikcja', ready: true, map: 'trakt', seed: 202,
      desc: 'Przeprowadź kupców leśnym traktem i rozbij zasadzki maruderów.',
      brief: 'Kupcy z Lublina muszą przejechać przez puszczę na wschód. W lasach czają się maruderzy. Wozy ruszą same po dwóch i pół minuty: do tego czasu przygotuj eskortę i trzymaj się blisko konwoju.',
      tips: ['Wozami nie da się dowodzić: jadą traktem same.', 'Muszą dojechać co najmniej 2 wozy z 3. Masz dwie i pół minuty na zbudowanie koszar i wzmocnienie eskorty.', 'Zasadzki wyjdą z lasu po obu stronach drogi.'],
      start: { gold: 450, wood: 350, food: 6 },
      players: [{ faction: 'rz', human: true }, { faction: 'moskwa', base: false, name: 'Maruderzy (fikcja)' }],
      setup: [{ owner: 0, units: [{ u: 'infantry', n: 4, at: { base: 0, dx: 5, dy: -2 } }, { u: 'ranged', n: 3, at: { base: 0, dx: 5, dy: -2 } }, { u: 'cavalry', n: 2, at: { base: 0, dx: 6, dy: -3 } }] }],
      convoy: { owner: 0, n: 3, need: 2, from: [12, -10], to: [-2, -25], departAt: 150, msg: 'Kupcy ruszają w drogę. Eskortuj wozy!' },
      waves: [
        { convoyX: 16, owner: 1, units: [['infantry', 3], ['ranged', 1]], from: [27, -26], target: 'convoy', msg: 'Zasadzka w lesie!' },
        { convoyX: 31, owner: 1, units: [['infantry', 2], ['ranged', 2]], from: [38, -12], target: 'convoy', msg: 'Maruderzy atakują od południa!' },
        { convoyX: 43, owner: 1, units: [['cavalry', 2], ['infantry', 2]], from: [50, -33], target: 'convoy', msg: 'Konnica maruderów u wylotu puszczy!' }
      ],
      objectives: [
        { kind: 'escort', need: 2, text: 'Doprowadź wozy na wschodni skraj puszczy', at: [-2, -25] },
        { kind: 'waves', text: 'Rozbij zasadzki maruderów' }
      ],
      winText: 'Kupcy dotarli na miejsce, a trakt jest wolny.'
    },
    {
      id: 3, name: 'Nad Bugiem', tag: 'tło historyczne', ready: true, map: 'brod', seed: 303,
      desc: 'Zdobądź bród strzeżony przez wieże i utrzymaj go przed kontratakiem.',
      brief: 'Jedyny bród w okolicy obsadził obcy oddział strażniczy. Zburz wieże na wschodnim brzegu, zajmij przeprawę i utrzymaj ją, aż nadejdzie odsiecz. Wróg odpowie kontratakiem.',
      tips: ['Wieże strzelają na 6 pól: atakuj je większą grupą naraz.', 'Bród jest zajęty, gdy stoją przy nim twoje wojska, a nie ma tam wroga.', 'Kontratak przyjdzie po zajęciu brodu, dwiema falami.'],
      start: { gold: 500, wood: 350, food: 8 },
      players: [{ faction: 'rz', human: true }, { faction: 'moskwa', base: false, name: 'Oddział strażniczy (fikcja)' }],
      setup: [
        { owner: 0, blds: [{ type: 'barracks', at: { base: 0, dx: 6, dy: -1 } }], units: [{ u: 'infantry', n: 4, at: { base: 0, dx: 6, dy: -4 } }, { u: 'ranged', n: 3, at: { base: 0, dx: 6, dy: -4 } }] },
        { owner: 1, blds: [{ type: 'tower', at: [33, 16] }, { type: 'tower', at: [33, 24] }], units: [{ u: 'infantry', n: 3, at: [33, 20], hold: true }, { u: 'ranged', n: 2, at: [34, 20], hold: true }] }
      ],
      waves: [
        { after: 'ford', delay: 8, owner: 1, units: [['infantry', 4], ['ranged', 2], ['cavalry', 2]], from: [-3, 5], target: [29, 20], msg: 'Kontratak od północy!' },
        { after: 'ford', delay: 75, owner: 1, units: [['infantry', 3], ['ranged', 3], ['cavalry', 2], ['artillery', 1]], from: [-3, -5], target: [29, 20], msg: 'Druga fala z południa, z działem!' }
      ],
      objectives: [
        { id: 'towers', kind: 'destroy', owner: 1, type: 'tower', text: 'Zburz wieże strzegące brodu' },
        { id: 'ford', kind: 'hold', at: [28, 20], r: 3.5, t: 45, after: 'towers', text: 'Utrzymaj bród', doneMsg: 'Bród jest nasz. Szykuj się na kontratak!' },
        { kind: 'waves', after: 'ford', text: 'Odeprzyj kontratak' }
      ],
      winText: 'Przeprawa utrzymana.'
    },
    {
      id: 4, name: 'Chorągwie na horyzoncie', tag: 'tło historyczne', ready: true, map: 'pola', seed: 404,
      desc: 'Wystaw chorągiew husarii i rozbij obóz najemnego regimentu.',
      brief: 'Na polach stanął obóz najemnego regimentu, który łupi okolicę. Masz koszary i trochę złota. Zbuduj stajnię, wystaw husarię i uderz, zanim regiment urośnie w siłę.',
      tips: ['Husarz potrzebuje stajni i dużo złota: wyślij chłopów do kopalni.', 'Szarża po rozpędzie zadaje podwójne obrażenia.', 'Wróg broni się wieżami: piechota i armaty pomogą.'],
      start: { gold: 700, wood: 450, food: 10 },
      players: [{ faction: 'rz', human: true }, { faction: 'szwedzi', level: 'easy', name: 'Najemny regiment (fikcja)' }],
      setup: [{ owner: 0, blds: [{ type: 'barracks', at: { base: 0, dx: 6, dy: -1 } }, { type: 'house', at: { base: 0, dx: -1, dy: -5 } }],
        units: [{ u: 'worker', n: 2, at: { base: 0, dx: 3, dy: 3 } }, { u: 'infantry', n: 3, at: { base: 0, dx: 6, dy: -4 } }] }],
      objectives: [
        { kind: 'build', type: 'stable', text: 'Zbuduj stajnię' },
        { id: 'hus', kind: 'units', slot: 'elite', n: 4, text: 'Wystaw husarzy' },
        { kind: 'destroy', owner: 1, type: 'hall', after: 'hus', text: 'Zniszcz Dwór regimentu', doneMsg: 'Dwór regimentu płonie!' }
      ],
      winText: 'Chorągwie przełamały regiment.'
    },
    {
      id: 5, name: 'Dym nad kresami', tag: 'fikcja', ready: true, map: 'kresy5', seed: 505,
      desc: 'Przetrwaj najazdy zbuntowanego pułku, a potem spal jego obóz.',
      brief: 'Zbuntowany pułk pustoszy pogranicze. Twoja osada jest mała, a wróg silny. Wytrzymaj do nadejścia posiłków (8 minut), potem przejdź do natarcia i zniszcz obóz buntowników.',
      tips: ['Wieże i muszkieterzy dobrze bronią osady.', 'Wróg ma szybką konnicę: nie zostawiaj chłopów bez osłony.', 'Po 8 minutach dostaniesz posiłki.'],
      start: { gold: 550, wood: 450, food: 8 },
      players: [{ faction: 'rz', human: true }, { faction: 'kozacy', level: 'hard', firstAttack: 200, name: 'Zbuntowany pułk (fikcja)', start: { gold: 600, wood: 400, food: 8 } }],
      setup: [{ owner: 0, blds: [{ type: 'barracks', at: { base: 0, dx: 6, dy: -1 } }, { type: 'tower', at: { base: 0, dx: 6, dy: -5 } }, { type: 'tower', at: { base: 0, dx: 9, dy: 2 } }],
        units: [{ u: 'infantry', n: 3, at: { base: 0, dx: 5, dy: -3 } }, { u: 'ranged', n: 3, at: { base: 0, dx: 5, dy: -3 } }] }],
      waves: [
        { at: 170, owner: 1, units: [['cavalry', 2]], from: [-4, -6], target: 'hall', msg: 'Konny podjazd buntowników!' },
        { at: 330, owner: 1, units: [['cavalry', 2], ['infantry', 3]], from: [-4, -6], target: 'hall', msg: 'Większy najazd na osadę!' },
        { at: 480, owner: 0, units: [['infantry', 4], ['cavalry', 3], ['elite', 2]], from: { base: 0, dx: 3, dy: 5 }, target: { base: 0, dx: 6, dy: -4 }, msg: 'Nadciągnęły posiłki! Czas na natarcie.' }
      ],
      objectives: [
        { id: 'hold', kind: 'survive', t: 480, text: 'Utrzymaj osadę do przybycia posiłków' },
        { kind: 'destroy', owner: 1, type: 'hall', after: 'hold', text: 'Zniszcz Obóz buntowników' }
      ],
      winText: 'Bunt stłumiony, pogranicze odetchnęło.'
    },
    {
      id: 6, name: 'Szwedzki cień', tag: 'alternatywna historia', ready: true, map: 'zalew', seed: 606,
      desc: 'Wypędź z rozlewiska niedobitki szwedzkiej formacji najemnej.',
      brief: 'W alternatywnej wersji wydarzeń szwedzka formacja najemna nie opuściła kraju i umocniła się za rzeką. Masz rozbudowaną osadę. Zniszcz wszystkie budynki przeciwnika.',
      tips: ['Wróg ma wieże przy brodzie: nie wchodź na nie pojedynczo.', 'Szwedzka ciężka armata niszczy budynki: chroń osadę.', 'Kuźnia daje lepszą broń i zbroje.'],
      start: { gold: 800, wood: 600, food: 14 },
      players: [{ faction: 'rz', human: true }, { faction: 'szwedzi', level: 'easy', firstAttack: 480, name: 'Formacja najemna (fikcja)', start: { gold: 150, wood: 200, food: 6 } }],
      setup: [
        { owner: 0, blds: [{ type: 'barracks', at: { base: 0, dx: 6, dy: -1 } }, { type: 'farm', at: { base: 0, dx: -1, dy: -5 } }, { type: 'house', at: { base: 0, dx: 2, dy: -6 } }, { type: 'house', at: { base: 0, dx: 5, dy: 3 } }, { type: 'lumber', at: { base: 0, dx: -1, dy: 5 } }],
          units: [{ u: 'worker', n: 4, at: { base: 0, dx: 3, dy: 3 } }, { u: 'infantry', n: 4, at: { base: 0, dx: 7, dy: -4 } }, { u: 'ranged', n: 2, at: { base: 0, dx: 7, dy: -4 } }, { u: 'cavalry', n: 2, at: { base: 0, dx: 7, dy: -4 } }] },
        { owner: 1, blds: [{ type: 'barracks', at: { base: 1, dx: -6, dy: 3 } }, { type: 'tower', at: [-12, 18] }, { type: 'tower', at: [-7, 20] }, { type: 'tower', at: { base: 1, dx: -5, dy: -1 } },
            { type: 'farm', at: { base: 1, dx: 2, dy: 6 } }, { type: 'house', at: { base: 1, dx: 5, dy: 3 } }, { type: 'lumber', at: { base: 1, dx: -1, dy: 7 } }],
          units: [{ u: 'worker', n: 3, at: { base: 1, dx: -3, dy: 3 } }, { u: 'infantry', n: 4, at: { base: 1, dx: -4, dy: 8 } }, { u: 'ranged', n: 2, at: { base: 1, dx: -4, dy: 8 } }] }
      ],
      objectives: [{ kind: 'destroy', owner: 1, text: 'Zniszcz wszystkie budynki formacji najemnej' }],
      winText: 'Rozlewisko wolne od obcych wojsk.'
    },
    {
      id: 7, name: 'Twierdza nad rzeką', tag: 'fikcja', ready: true, map: 'twierdza', seed: 707,
      desc: 'Oblegaj silnie umocniony gród: odlej armaty i zburz pierścień wież.',
      brief: 'Za rzeką stoi gród otoczony pierścieniem wież. Piechotą go nie zdobędziesz. Zbuduj warsztat, odlej armaty i burz wieże z dystansu, a potem zdobądź gród.',
      tips: ['Armaty zadają budynkom podwójne obrażenia i strzelają na 6 pól, tak jak wieże.', 'Osłaniaj armaty piechotą: wróg wyjdzie z grodu.', 'Wieże stoją na przedpolu, z dala od siebie: burz je po kolei, zaczynając od najbliższej brodu.'],
      start: { gold: 900, wood: 700, food: 14 },
      players: [{ faction: 'rz', human: true }, { faction: 'moskwa', level: 'hard', stance: 'defend', name: 'Załoga grodu (fikcja)', start: { gold: 400, wood: 300, food: 10 } }],
      waves: [
        { at: 320, owner: 1, units: [['infantry', 3], ['ranged', 2]], from: { base: 1, dx: -7, dy: 8 }, target: 'hall', msg: 'Wypad z grodu!' },
        { at: 600, owner: 1, units: [['infantry', 3], ['ranged', 2], ['cavalry', 2]], from: { base: 1, dx: -7, dy: 8 }, target: 'hall', msg: 'Załoga grodu robi kolejny wypad!' }
      ],
      setup: [
        { owner: 0, blds: [{ type: 'barracks', at: { base: 0, dx: 6, dy: -1 } }, { type: 'forge', at: { base: 0, dx: 7, dy: 3 } }, { type: 'farm', at: { base: 0, dx: -1, dy: -5 } }, { type: 'house', at: { base: 0, dx: 2, dy: -6 } }],
          units: [{ u: 'worker', n: 3, at: { base: 0, dx: 3, dy: 3 } }, { u: 'infantry', n: 4, at: { base: 0, dx: 7, dy: -4 } }, { u: 'ranged', n: 2, at: { base: 0, dx: 7, dy: -4 } }] },
        { owner: 1, blds: [
            { type: 'tower', at: { base: 1, dx: -9, dy: 6 } }, { type: 'tower', at: { base: 1, dx: -14, dy: 11 } }, { type: 'tower', at: { base: 1, dx: -4, dy: 13 } },
            { type: 'barracks', at: { base: 1, dx: -3, dy: 3 } }, { type: 'forge', at: { base: 1, dx: 2, dy: 3 } }],
          units: [{ u: 'worker', n: 4, at: { base: 1, dx: 0, dy: 4 } }, { u: 'infantry', n: 6, at: { base: 1, dx: -3, dy: 0 } }, { u: 'ranged', n: 4, at: { base: 1, dx: -3, dy: 0 } }, { u: 'elite', n: 3, at: { base: 1, dx: -2, dy: 2 } }, { u: 'cavalry', n: 2, at: { base: 1, dx: -4, dy: 3 } }] }
      ],
      objectives: [
        { kind: 'build', type: 'workshop', optional: true, text: 'Zbuduj warsztat (zalecane)' },
        { kind: 'units', role: 'artillery', n: 3, optional: true, text: 'Odlej armaty (zalecane)' },
        { id: 'towers', kind: 'destroy', owner: 1, type: 'tower', text: 'Zburz wieże twierdzy' },
        { kind: 'destroy', owner: 1, type: 'hall', after: 'towers', text: 'Zdobądź gród' }
      ],
      winText: 'Twierdza padła.'
    },
    {
      id: 8, name: 'Ogień i stal', tag: 'fikcja', ready: true, map: 'kresy', seed: 808,
      desc: 'Finałowa bitwa z dwiema sprzymierzonymi armiami na wielkim polu.',
      brief: 'Dwie obce armie zawarły sojusz i ruszają na Rzeczpospolitą. Masz pełną osadę i wolną rękę. Pokonaj obu przeciwników: zniszcz wszystkie ich budynki.',
      tips: ['Wrogowie są sprzymierzeni i mogą uderzyć razem.', 'Rozbij najpierw bliższego przeciwnika.', 'Kuźnia, husaria i armaty to twoje najmocniejsze karty.'],
      start: { gold: 1200, wood: 900, food: 16 },
      players: [
        { faction: 'rz', human: true },
        { faction: 'szwedzi', level: 'easy', team: 1, firstAttack: 480, name: 'Armia północna (fikcja)', start: { gold: 200, wood: 250, food: 8 } },
        { faction: 'moskwa', level: 'easy', team: 1, firstAttack: 360, name: 'Armia wschodnia (fikcja)', start: { gold: 200, wood: 250, food: 8 } }
      ],
      setup: [{ owner: 0, blds: [{ type: 'barracks', at: { base: 0, dx: 6, dy: -1 } }, { type: 'stable', at: { base: 0, dx: 7, dy: 3 } }, { type: 'farm', at: { base: 0, dx: -1, dy: -5 } }, { type: 'house', at: { base: 0, dx: 2, dy: -6 } }, { type: 'house', at: { base: 0, dx: 4, dy: -6 } }, { type: 'tower', at: { base: 0, dx: 10, dy: -2 } }, { type: 'tower', at: { base: 0, dx: 4, dy: -9 } }, { type: 'forge', at: { base: 0, dx: -2, dy: 6 } }],
        units: [{ u: 'worker', n: 4, at: { base: 0, dx: 3, dy: 3 } }, { u: 'infantry', n: 4, at: { base: 0, dx: 8, dy: -4 } }, { u: 'ranged', n: 2, at: { base: 0, dx: 8, dy: -4 } }, { u: 'cavalry', n: 2, at: { base: 0, dx: 8, dy: -4 } }, { u: 'artillery', n: 2, at: { base: 0, dx: 6, dy: -6 } }] },
        { owner: 1, blds: [{ type: 'barracks', at: { base: 1, dx: -6, dy: 3 } }, { type: 'tower', at: { base: 1, dx: -5, dy: 7 } }, { type: 'farm', at: { base: 1, dx: 2, dy: 6 } }, { type: 'house', at: { base: 1, dx: 5, dy: 3 } }],
          units: [{ u: 'worker', n: 4, at: { base: 1, dx: -2, dy: 4 } }, { u: 'infantry', n: 3, at: { base: 1, dx: -5, dy: 9 } }, { u: 'ranged', n: 2, at: { base: 1, dx: -5, dy: 9 } }] },
        { owner: 2, blds: [{ type: 'barracks', at: { base: 2, dx: -6, dy: -3 } }, { type: 'tower', at: { base: 2, dx: -5, dy: -7 } }, { type: 'farm', at: { base: 2, dx: 2, dy: -6 } }, { type: 'house', at: { base: 2, dx: 5, dy: -3 } }],
          units: [{ u: 'worker', n: 4, at: { base: 2, dx: -2, dy: -4 } }, { u: 'infantry', n: 3, at: { base: 2, dx: -5, dy: -9 } }, { u: 'ranged', n: 2, at: { base: 2, dx: -5, dy: -9 } }] }],
      objectives: [
        { kind: 'destroy', owner: 1, text: 'Pokonaj armię północną' },
        { kind: 'destroy', owner: 2, text: 'Pokonaj armię wschodnią' }
      ],
      winText: 'Ogień i stal rozstrzygnęły wojnę. Kampania ukończona!'
    },

    // ---------------- Kampania 2: KRESY W OGNIU ----------------
    {
      id: 9, campaign: 'kresy', name: 'Jasyr', tag: 'fikcja', ready: true, map: 'jeziora', seed: 909,
      desc: 'Odbij uprowadzonych chłopów z trzech obozów łupieżców i doprowadź ich do osady.',
      brief: 'Łupieżcy napadli wsie nad jeziorami i uprowadzili dwunastu chłopów. Trzymają ich w trzech obozach. Rozbij straże, uwolnij jeńców i odprowadź ich do osady, zanim łupieżcy ruszą w pościg.',
      tips: ['Jeniec przechodzi pod twoją komendę, gdy dotrze do niego twój żołnierz, a w pobliżu nie ma strażników ani wieży.', 'Uwolnieni chłopi mogą też zbierać surowce.', 'Musi przeżyć co najmniej 10 jeńców, dopóki nie dotrą do osady. Po uwolnieniu ruszy pościg.'],
      start: { gold: 500, wood: 400, food: 10 },
      players: [{ faction: 'rz', human: true }, { faction: 'moskwa', base: false, name: 'Łupieżcy (fikcja)' },
        { faction: 'rz', base: false, neutral: true, name: 'Jeńcy', color: '#8f8a80', trim: '#d8d2c4' }],
      setup: [
        { owner: 0, blds: [{ type: 'barracks', at: { base: 0, dx: 6, dy: -1 } }, { type: 'stable', at: { base: 0, dx: 6, dy: 3 } }],
          units: [{ u: 'cavalry', n: 4, at: { base: 0, dx: 8, dy: -4 } }, { u: 'infantry', n: 3, at: { base: 0, dx: 8, dy: -4 } }, { u: 'ranged', n: 2, at: { base: 0, dx: 8, dy: -4 } }] },
        { owner: 1, blds: [{ type: 'tower', at: [48, 12] }, { type: 'tower', at: [33, 9] }, { type: 'tower', at: [45, 41] }],
          units: [{ u: 'infantry', n: 3, at: [30, 6], hold: true }, { u: 'ranged', n: 2, at: [31, 7], hold: true },
            { u: 'infantry', n: 3, at: [52, 9], hold: true }, { u: 'ranged', n: 2, at: [53, 10], hold: true },
            { u: 'infantry', n: 2, at: [48, 39], hold: true }, { u: 'ranged', n: 3, at: [49, 39], hold: true }, { u: 'cavalry', n: 2, at: [47, 38], hold: true }] },
        { owner: 2, units: [{ u: 'worker', n: 4, at: [29, 5], tag: 'captive' }, { u: 'worker', n: 4, at: [54, 7], tag: 'captive' }, { u: 'worker', n: 4, at: [50, 41], tag: 'captive' }] }
      ],
      rescue: { tag: 'captive', as: 'rescued' },
      protect: [{ tags: ['captive', 'rescued'], min: 10, until: 'home', text: 'Zginęło zbyt wielu jeńców.' }],
      waves: [
        { at: 200, owner: 1, units: [['infantry', 3]], from: [-3, 22], target: 'hall', msg: 'Łupieżcy zapuszczają się pod osadę!' },
        { after: 'free', delay: 6, owner: 1, units: [['cavalry', 3], ['infantry', 2]], from: [-3, -3], target: 'hall', msg: 'Pościg! Łupieżcy ruszyli za jeńcami.' }
      ],
      objectives: [
        { id: 'free', kind: 'rescue', tag: 'captive', need: 10, text: 'Uwolnij jeńców', doneMsg: 'Jeńcy wolni! Prowadź ich do osady.' },
        { id: 'home', kind: 'reach', tags: ['rescued'], at: { base: 0, dx: 0, dy: 0 }, r: 6, n: 10, after: 'free', text: 'Doprowadź uwolnionych do osady', doneMsg: 'Jeńcy są bezpieczni w osadzie.' },
        { kind: 'waves', after: 'free', text: 'Odeprzyj pościg' }
      ],
      winText: 'Jeńcy wrócili do domów.'
    },
    {
      id: 10, campaign: 'kresy', name: 'Przełęcz Wilcza', tag: 'tło historyczne', ready: true, map: 'przelecz', seed: 1010,
      desc: 'Broń dwóch przełęczy przed ośmioma falami regimentu zaciężnego.',
      brief: 'Grzbiet skalny przecina dolinę i da się go przejść tylko dwiema przełęczami. Zaciężny regiment będzie próbował przebić się do osady falami, coraz silniejszymi. Umocnij przejścia i wytrzymaj.',
      tips: ['Przełęcze to wąskie gardła: wieże i muszkieterzy stojący za nimi biją wroga, zanim dojdzie do osady.', 'Fale przychodzą na zmianę przez północną i południową przełęcz.', 'Ostatnie fale mają armaty i gwardię: kuźnia pomoże.'],
      start: { gold: 650, wood: 550, food: 10 },
      players: [{ faction: 'rz', human: true }, { faction: 'szwedzi', base: false, name: 'Regiment zaciężny (fikcja)' }],
      setup: [{ owner: 0, blds: [{ type: 'barracks', at: { base: 0, dx: 6, dy: -1 } }, { type: 'tower', at: [24, 15] }],
        units: [{ u: 'infantry', n: 4, at: { base: 0, dx: 8, dy: -4 } }, { u: 'ranged', n: 3, at: { base: 0, dx: 8, dy: -4 } }] }],
      waves: [
        { at: 100, owner: 1, units: [['infantry', 3], ['ranged', 1]], from: [-4, 4], target: 'hall', msg: 'Pierwsza fala idzie na północną przełęcz!' },
        { at: 170, owner: 1, units: [['infantry', 3], ['ranged', 2]], from: [-3, 24], target: 'hall', msg: 'Fala na południowej przełęczy!' },
        { at: 240, owner: 1, units: [['infantry', 4], ['ranged', 2], ['cavalry', 1]], from: [-4, 4], target: 'hall', msg: 'Trzecia fala!' },
        { at: 310, owner: 1, units: [['infantry', 4], ['ranged', 2], ['cavalry', 2]], from: [-3, 24], target: 'hall', msg: 'Czwarta fala, z konnicą!' },
        { at: 380, owner: 1, units: [['infantry', 5], ['ranged', 3], ['cavalry', 2]], from: [-4, 4], target: 'hall', msg: 'Piąta fala!' },
        { at: 450, owner: 1, units: [['infantry', 4], ['ranged', 3], ['cavalry', 2], ['artillery', 1]], from: [-3, 24], target: 'hall', msg: 'Szósta fala ciągnie działo!' },
        { at: 520, owner: 1, units: [['infantry', 6], ['ranged', 3], ['cavalry', 3]], from: [-4, 4], target: 'hall', msg: 'Siódma fala!' },
        { at: 590, owner: 1, units: [['infantry', 5], ['ranged', 4], ['cavalry', 3], ['elite', 2], ['artillery', 1]], from: [-3, 24], target: 'hall', msg: 'Ostatnia fala: gwardia i działa!' }
      ],
      objectives: [
        { kind: 'build', type: 'tower', n: 3, optional: true, text: 'Postaw wieże przy przełęczach (zalecane)' },
        { kind: 'survive', t: 600, text: 'Utrzymaj przełęcze do 10:00' },
        { kind: 'waves', text: 'Rozbij wszystkie fale regimentu' }
      ],
      winText: 'Przełęcze utrzymane, regiment zawrócił.'
    },
    {
      id: 11, campaign: 'kresy', name: 'Poselstwo', tag: 'fikcja', ready: true, map: 'rozstaje', seed: 1111,
      desc: 'Przeprowadź posła królewskiego przez rzekę i strażnice do zamku.',
      brief: 'Poseł królewski musi dotrzeć do zamku na północnym wschodzie. Nie masz osady, tylko eskortę. Rzekę można przejść dwoma brodami, oba strzeżone. Prowadź posła ostrożnie: jeśli zginie, misja przepadnie.',
      tips: ['Posłem kierujesz sam. Jest słaby w walce: trzymaj go za eskortą.', 'Brody pilnują wieże. Rozbij straż, zanim poprowadzisz tamtędy posła.', 'Nie możesz szkolić nowych żołnierzy: oszczędzaj ludzi.'],
      start: { gold: 0, wood: 0, food: 0 },
      noBaseOk: true,
      players: [{ faction: 'rz', human: true, base: false }, { faction: 'moskwa', base: false, name: 'Straż pograniczna (fikcja)' }],
      setup: [
        { owner: 0, units: [{ u: 'envoy', n: 1, at: [7, 38], tag: 'envoy' }, { u: 'cavalry', n: 3, at: [9, 36] }, { u: 'infantry', n: 5, at: [10, 38] }, { u: 'ranged', n: 4, at: [8, 35] }, { u: 'elite', n: 2, at: [11, 36] }] },
        { owner: 1, blds: [{ type: 'tower', at: [14, 17] }, { type: 'tower', at: [47, 17] }, { type: 'tower', at: [-9, 11] }],
          units: [{ u: 'infantry', n: 4, at: [14, 14] }, { u: 'ranged', n: 3, at: [15, 14] },
            { u: 'infantry', n: 3, at: [46, 14] }, { u: 'ranged', n: 3, at: [47, 14] },
            { u: 'cavalry', n: 3, at: [30, 8] },
            { u: 'infantry', n: 4, at: [-10, 7] }, { u: 'ranged', n: 3, at: [-11, 8] }, { u: 'elite', n: 2, at: [-8, 6] }] }
      ],
      protect: [{ tags: ['envoy'], min: 1, text: 'Poseł zginął.' }],
      waves: [
        { near: { tag: 'envoy', at: [14, 22], r: 4 }, owner: 1, units: [['cavalry', 3]], from: [30, -1], target: [14, 22], msg: 'Konny pościg z południa!' },
        { near: { tag: 'envoy', at: [-14, 14], r: 7 }, owner: 1, units: [['infantry', 3], ['ranged', 2]], from: [-2, 16], target: [-14, 12], msg: 'Zasadzka przed zamkiem!' }
      ],
      objectives: [
        { kind: 'reach', tags: ['envoy'], at: [-6, 5], r: 3, text: 'Doprowadź posła do zamku' }
      ],
      winText: 'Poseł dotarł do zamku. Listy królewskie doręczone.'
    },
    {
      id: 12, campaign: 'kresy', name: 'Złote Wzgórza', tag: 'fikcja', ready: true, map: 'gory', seed: 1212,
      desc: 'Wydobądź 5000 złota w 12 minut, choć zbójcy napadają na kopalnie.',
      brief: 'Skarb koronny jest pusty, a wzgórza kryją złoto. Masz 12 minut na wydobycie 5000 sztuk. Z kryjówek na północnym wschodzie co półtorej minuty wychodzą zbójcy. Możesz się bronić albo zniszczyć ich kryjówki i zakończyć napady.',
      tips: ['Licz się z czasem: każdy chłop w kopalni się liczy.', 'Zniszczenie obu kryjówek zatrzyma kolejne napady.', 'Złoża są rozrzucone między wzgórzami, tartak i ratusz są punktami zbiórki.'],
      start: { gold: 250, wood: 450, food: 8 },
      limit: 720,
      players: [{ faction: 'rz', human: true }, { faction: 'kozacy', base: false, name: 'Zbójcy górscy (fikcja)' }],
      setup: [
        { owner: 0, units: [{ u: 'worker', n: 3, at: { base: 0, dx: 3, dy: 3 } }, { u: 'infantry', n: 3, at: { base: 0, dx: 6, dy: -3 } }, { u: 'ranged', n: 2, at: { base: 0, dx: 6, dy: -3 } }] },
        { owner: 1, blds: [{ type: 'barracks', at: [-10, 7], tag: 'kryjowka' }, { type: 'barracks', at: [-5, 12], tag: 'kryjowka' }, { type: 'tower', at: [-13, 12] }],
          units: [{ u: 'infantry', n: 4, at: [-9, 11], hold: true }, { u: 'ranged', n: 3, at: [-8, 12], hold: true }] }
      ],
      waves: [120, 200, 280, 360, 440, 520, 600, 680].map(function (t, i) {
        return { at: t, owner: 1, unless: 'hide', units: i % 3 === 2 ? [['cavalry', 3 + (i >> 1)], ['infantry', 2]] : [['infantry', 3 + (i >> 1)], ['ranged', 2 + (i >> 2)]], from: [-4, 4], target: 'hall', msg: i === 0 ? 'Zbójcy schodzą ze wzgórz!' : 'Kolejny napad zbójców!' };
      }),
      objectives: [
        { kind: 'gather', res: 'gold', n: 5000, text: 'Wydobądź złoto' },
        { id: 'hide', kind: 'destroy', owner: 1, tag: 'kryjowka', optional: true, text: 'Zniszcz kryjówki zbójców (koniec napadów)', doneMsg: 'Kryjówki spalone. Napady ustały.' }
      ],
      winText: 'Skarbiec pełny.'
    },
    {
      id: 13, campaign: 'kresy', name: 'Ostatnia chorągiew', tag: 'fikcja', ready: true, map: 'stepy', seed: 1313,
      desc: 'Razem z sojuszniczym pułkiem kozackim rozbij dwa obce korpusy na Dzikich Polach.',
      brief: 'Na Dzikich Polach stoją dwa obce korpusy. Tym razem nie walczysz sam: w lewym górnym rogu obozuje sprzymierzony pułk kozacki, który ruszy na wroga razem z tobą. Pokonaj oba korpusy.',
      tips: ['Sojusznik ma własną osadę i sam prowadzi wojsko. Jego jednostek nie możesz zaznaczać.', 'Wspólne natarcie na jeden korpus jest skuteczniejsze niż dwa osobne.', 'Mapa jest duża: kopalnie są też w środku pola.'],
      start: { gold: 900, wood: 700, food: 14 },
      players: [
        { faction: 'rz', human: true },
        { faction: 'kozacy', level: 'normal', team: 0, name: 'Sprzymierzony pułk (fikcja)', start: { gold: 600, wood: 500, food: 10 } },
        { faction: 'szwedzi', level: 'normal', team: 1, firstAttack: 420, name: 'Korpus północny (fikcja)', start: { gold: 300, wood: 300, food: 8 } },
        { faction: 'moskwa', level: 'easy', team: 1, firstAttack: 600, name: 'Korpus wschodni (fikcja)', start: { gold: 300, wood: 300, food: 8 } }
      ],
      setup: [
        { owner: 0, blds: [{ type: 'barracks', at: { base: 0, dx: 6, dy: -1 } }, { type: 'stable', at: { base: 0, dx: 7, dy: 3 } }, { type: 'farm', at: { base: 0, dx: -1, dy: -5 } }, { type: 'tower', at: { base: 0, dx: 10, dy: -2 } }, { type: 'tower', at: { base: 0, dx: 4, dy: -9 } }],
          units: [{ u: 'worker', n: 3, at: { base: 0, dx: 3, dy: 3 } }, { u: 'infantry', n: 4, at: { base: 0, dx: 8, dy: -4 } }, { u: 'ranged', n: 2, at: { base: 0, dx: 8, dy: -4 } }, { u: 'cavalry', n: 2, at: { base: 0, dx: 8, dy: -4 } }] },
        { owner: 1, blds: [{ type: 'barracks', at: { base: 1, dx: 6, dy: 1 } }], units: [{ u: 'infantry', n: 4, at: { base: 1, dx: 7, dy: 5 } }, { u: 'ranged', n: 2, at: { base: 1, dx: 7, dy: 5 } }] },
        { owner: 2, blds: [{ type: 'barracks', at: { base: 2, dx: -6, dy: 3 } }, { type: 'tower', at: { base: 2, dx: -5, dy: 7 } }], units: [{ u: 'infantry', n: 3, at: { base: 2, dx: -5, dy: 9 } }, { u: 'ranged', n: 2, at: { base: 2, dx: -5, dy: 9 } }] },
        { owner: 3, blds: [{ type: 'barracks', at: { base: 3, dx: -6, dy: -3 } }, { type: 'tower', at: { base: 3, dx: -5, dy: -7 } }], units: [{ u: 'infantry', n: 3, at: { base: 3, dx: -5, dy: -9 } }, { u: 'ranged', n: 2, at: { base: 3, dx: -5, dy: -9 } }] }
      ],
      objectives: [
        { kind: 'destroy', owner: 2, text: 'Rozbij korpus północny' },
        { kind: 'destroy', owner: 3, text: 'Rozbij korpus wschodni' }
      ],
      winText: 'Ostatnia chorągiew zatknięta na Dzikich Polach. Kampania KRESY W OGNIU ukończona!'
    }
  ];
  R.MISSIONS.forEach(function (m) { m.campaign = m.campaign || 'popiol'; });
  R.CAMPAIGNS = [
    { id: 'popiol', title: R.CAMPAIGN.title, intro: R.CAMPAIGN.intro },
    { id: 'kresy', title: 'KRESY W OGNIU',
      intro: 'Rok 1668. Rotmistrz Żegocki zostaje na wschodnim pograniczu. Pięć misji na nowych mapach: odbijanie jeńców, obrona przełęczy, poselstwo bez osady, wyścig po złoto i bitwa u boku sojusznika. Wszystkie wydarzenia i oddziały przeciwnika są fikcyjne.' }
  ];
  R.CAMPAIGNS.forEach(function (c) { c.missions = R.MISSIONS.filter(function (m) { return m.campaign === c.id; }).map(function (m) { return m.id; }); });
})(RZ);
