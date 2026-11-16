/* RZECZPOSPOLITA 1667: OGIEŃ I STAL — dane gry.
 * Czysty JavaScript bez DOM: ten sam plik wczytuje przeglądarka i testy (Node.js).
 * Wszystkie liczby są parametrami balansu — łatwo je zmienić w jednym miejscu. */
var RZ = {};

(function (R) {
  'use strict';

  R.VERSION = '0.2.0';
  R.TILE = 32;                       // rozmiar kafelka w pikselach
  R.STEP = 0.05;                     // stały krok symulacji w sekundach
  R.CARRY = 10;                      // ile surowca pracownik niesie naraz
  R.MAX_QUEUE = 5;                   // maksymalna długość kolejki produkcji
  R.HARVEST_TIME = { wood: 1.6, gold: 2.2 };
  R.RESOURCES = ['gold', 'wood', 'food'];
  R.RES_NAMES = { gold: 'Złoto', wood: 'Drewno', food: 'Żywność' };
  R.START_RES = { gold: 500, wood: 300, food: 4 };

  // Teren: 0 trawa, 1 droga, 2 woda, 3 skała. Woda i skała blokują ruch.
  R.TERRAIN = { GRASS: 0, DIRT: 1, WATER: 2, ROCK: 3 };
  R.TERRAIN_BLOCKS = [false, false, true, true];
  R.TERRAIN_BUILD = [true, true, false, false];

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
    hall:     { name: 'Ratusz', size: 4, hp: 1200, armor: 3, sight: 7, cost: {}, time: 60, supply: 6, drop: ['gold', 'wood', 'food'], requires: [] },
    house:    { name: 'Chata', size: 2, hp: 420, armor: 1, sight: 3, cost: { wood: 60 }, time: 25, supply: 4, requires: ['hall'] },
    lumber:   { name: 'Tartak', size: 2, hp: 500, armor: 1, sight: 4, cost: { wood: 90 }, time: 35, drop: ['wood'], requires: ['hall'] },
    farm:     { name: 'Folwark', size: 2, hp: 520, armor: 1, sight: 4, cost: { wood: 100 }, time: 35, produce: { food: 4, every: 8 }, requires: ['hall'] },
    barracks: { name: 'Koszary', size: 3, hp: 800, armor: 2, sight: 5, cost: { wood: 150 }, time: 50, requires: ['hall'] },
    stable:   { name: 'Stajnia', size: 3, hp: 820, armor: 2, sight: 5, cost: { wood: 150, gold: 50 }, time: 50, requires: ['barracks'] },
    workshop: { name: 'Warsztat', size: 3, hp: 900, armor: 2, sight: 5, cost: { wood: 180, gold: 90 }, time: 60, requires: ['barracks'] },
    forge:    { name: 'Kuźnia', size: 3, hp: 800, armor: 2, sight: 5, cost: { wood: 150, gold: 100 }, time: 50, requires: ['barracks'] },
    tower:    { name: 'Wieża strażnicza', size: 2, hp: 500, armor: 2, sight: 7, cost: { wood: 80, gold: 40 }, time: 40, attack: { dmg: 8, range: 6, cd: 2 }, requires: ['barracks'] },
    tabor:    { name: 'Kozacki tabor', size: 2, hp: 700, armor: 3, sight: 7, cost: { wood: 150, gold: 100 }, time: 50, attack: { dmg: 12, range: 6, cd: 1.6 }, requires: ['barracks'], only: 'kozacy' }
  };
  R.BUILD_MENU = ['house', 'lumber', 'farm', 'barracks', 'stable', 'workshop', 'forge', 'tower', 'tabor'];

  // Technologie: badane w kuźni, działają od razu (bonusy liczone w symulacji).
  R.TECHS = {
    ostrza:  { name: 'Lepsze ostrza', cost: { gold: 200 }, time: 40, desc: '+2 obrażeń piechoty i kawalerii' },
    proch:   { name: 'Lepszy proch', cost: { gold: 200, wood: 100 }, time: 45, desc: '+2 obrażeń strzelców i artylerii' },
    pancerz: { name: 'Stalowe zbroje', cost: { gold: 250 }, time: 50, desc: '+1 pancerza całej armii wojskowej' }
  };

  // Mapy potyczek (generowane proceduralnie z ziarna — powtarzalne).
  R.MAPS = [
    { id: 'mazowsze', name: 'Mazowieckie pola', desc: 'Otwarte pola i rzadkie lasy.', seed: 1177, w: 48, h: 36, forest: 0.10, river: false, rocks: 0.004, mines: 3 },
    { id: 'bug', name: 'Przeprawa przez Bug', desc: 'Rzeka z jednym brodem pośrodku.', seed: 2302, w: 52, h: 38, forest: 0.14, river: true, rocks: 0.006, mines: 4 },
    { id: 'puszcza', name: 'Lasy Podlasia', desc: 'Gęste lasy i mało złota.', seed: 3719, w: 48, h: 40, forest: 0.26, river: false, rocks: 0.01, mines: 2 }
  ];
  R.MAP_BY_ID = {};
  R.MAPS.forEach(function (m) { R.MAP_BY_ID[m.id] = m; });

  // Kampania: POPIÓŁ I KORONA. Tylko misja 1 jest w pełni grywalna.
  R.CAMPAIGN = {
    title: 'POPIÓŁ I KORONA',
    intro: 'Główny bohater to fikcyjny rotmistrz Jan Żegocki. Po latach wojny otrzymuje zadanie odbudowy zniszczonych dóbr i zabezpieczenia szlaków handlowych.'
  };
  R.MISSIONS = [
    { id: 1, name: 'Popioły Mazowsza', tag: 'fikcja', ready: true, map: 'mazowsze', desc: 'Samouczek. Odbuduj folwark, zbierz surowce, zbuduj koszary i odeprzyj napad niedobitków najemników.', raidAt: 240, raidSize: 6, raidNeed: 4, start: { gold: 300, wood: 250, food: 4 } },
    { id: 2, name: 'Droga przez puszczę', tag: 'fikcja', ready: false, desc: 'Ochrona kupców i zabezpieczenie leśnego traktu.' },
    { id: 3, name: 'Nad Bugiem', tag: 'tło historyczne', ready: false, desc: 'Zdobądź przeprawę i broń mostu przed kolejnymi atakami.' },
    { id: 4, name: 'Chorągwie na horyzoncie', tag: 'tło historyczne', ready: false, desc: 'Rozbuduj stajnie i wykorzystaj szarżę polskiej jazdy.' },
    { id: 5, name: 'Dym nad kresami', tag: 'fikcja', ready: false, desc: 'Starcie z fikcyjnymi oddziałami kozackimi w konfliktach pogranicznych.' },
    { id: 6, name: 'Szwedzki cień', tag: 'alternatywna historia', ready: false, desc: 'Alternatywnohistoryczne starcie z niedobitkami szwedzkiej formacji najemnej.' },
    { id: 7, name: 'Twierdza nad rzeką', tag: 'fikcja', ready: false, desc: 'Oblężenie silnie umocnionej pozycji.' },
    { id: 8, name: 'Ogień i stal', tag: 'fikcja', ready: false, desc: 'Duża finałowa bitwa z kilkoma bazami i pełnym drzewkiem technologicznym.' }
  ];
})(RZ);
