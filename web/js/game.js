/* RZ — symulacja rozgrywki: jednostki, budynki, zasoby, walka, produkcja, mgła wojny, misje.
 * Bez DOM. Rozkazy wydaje się przez G.cmd.* (gracz i AI korzystają z tego samego API). */
(function (R) {
  'use strict';

  var SQ2 = Math.SQRT2;

  // ---- geometria prostokątów (współrzędne w kafelkach, x1/y1 wyłączne) ----
  function rectOf(e) {
    if (e.kind === 'unit') return { x0: e.x - 0.35, y0: e.y - 0.35, x1: e.x + 0.35, y1: e.y + 0.35 };
    return { x0: e.tx, y0: e.ty, x1: e.tx + e.size, y1: e.ty + e.size };
  }
  function bodyAt(x, y) { return { x0: x - 0.35, y0: y - 0.35, x1: x + 0.35, y1: y + 0.35 }; }
  function pointAt(x, y) { return { x0: x, y0: y, x1: x, y1: y }; }
  function gap(a, b) {
    var dx = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0);
    var dy = Math.max(a.y0 - b.y1, b.y0 - a.y1, 0);
    return Math.sqrt(dx * dx + dy * dy);
  }
  function centerOf(r) { return { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }; }
  function canAfford(P, cost) {
    for (var k in cost) if ((P.res[k] || 0) < cost[k]) return false;
    return true;
  }
  // sign = -1 płaci koszt, +1 zwraca go.
  function moneyMove(P, cost, sign) {
    for (var k in cost) P.res[k] += sign * cost[k];
  }

  R.createGame = function (cfg) {
    var mapDef = cfg.mapDef || R.MAP_BY_ID[cfg.map] || R.MAPS[0];
    var map = R.createMap(mapDef);
    var G = {
      cfg: cfg, map: map, mapDef: mapDef, t: 0, nextId: 1, ents: new Map(),
      players: [], me: -1, log: [], fx: [], over: null, fogT: 0, vanished: new Set(),
      scenario: cfg.mission ? { def: cfg.mission, raidSpawned: false, obj: [] } : null,
      rand: R.rng(cfg.seed || 1234), cmd: {}, dyn: new Map()
    };
    // Duże mapy (od 0.7.0): rzadsze przeliczanie długich tras i pola odległości dla dalekich marszów.
    // Mapy kampanii i klasyczne potyczki są mniejsze niż próg, więc zachowują się dokładnie jak wcześniej.
    var LONG = map.w * map.h > 5000;
    G.fogOff = cfg.fog === false;

    // Siatki przestrzenne (komórka 8x8 kafelków): jednostki i budynki (przebudowa co krok), zasoby (stałe położenia).
    var GC = 8, GCW = Math.ceil(map.w / GC) + 1, GCH = Math.ceil(map.h / GC) + 1, ugrid = [], rgrid = [];
    for (var gi0 = 0; gi0 < GCW * GCH; gi0++) { ugrid.push([]); rgrid.push([]); }
    function gcell(x, y) { return R.clamp(Math.floor(y / GC), 0, GCH - 1) * GCW + R.clamp(Math.floor(x / GC), 0, GCW - 1); }
    function gridAddUnit(e) { ugrid[gcell(e.x, e.y)].push(e); }
    function gridAddRect(grid, e) {
      var c0 = R.clamp(Math.floor(e.tx / GC), 0, GCW - 1), c1 = R.clamp(Math.floor((e.tx + e.size - 0.01) / GC), 0, GCW - 1);
      var r0 = R.clamp(Math.floor(e.ty / GC), 0, GCH - 1), r1 = R.clamp(Math.floor((e.ty + e.size - 0.01) / GC), 0, GCH - 1);
      for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) grid[r * GCW + c].push(e);
    }
    function rebuildGrid() {
      for (var i = 0; i < ugrid.length; i++) ugrid[i].length = 0;
      G.dyn.forEach(function (e) { if (e.dead) return; if (e.kind === 'unit') gridAddUnit(e); else gridAddRect(ugrid, e); });
    }
    // Obiekty dynamiczne w prostokącie (z zapasem), bez powtórzeń.
    function nearDyn(x0, y0, x1, y1, fn) {
      var c0 = R.clamp(Math.floor(x0 / GC), 0, GCW - 1), c1 = R.clamp(Math.floor(x1 / GC), 0, GCW - 1);
      var r0 = R.clamp(Math.floor(y0 / GC), 0, GCH - 1), r1 = R.clamp(Math.floor(y1 / GC), 0, GCH - 1), multi = c1 > c0 || r1 > r0, seenB = multi ? new Set() : null;
      for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) {
        var cell = ugrid[r * GCW + c];
        for (var i = 0; i < cell.length; i++) {
          var e = cell[i];
          if (e.kind === 'bld' && multi) { if (seenB.has(e)) continue; seenB.add(e); }
          fn(e);
        }
      }
    }

    function addEnt(e) {
      e.id = G.nextId++; G.ents.set(e.id, e);
      if (e.kind !== 'res') G.dyn.set(e.id, e);
      if (e.kind === 'unit') gridAddUnit(e); else if (e.kind === 'bld') gridAddRect(ugrid, e); else gridAddRect(rgrid, e);
      return e;
    }
    function inb(i, j) { return i >= 0 && j >= 0 && i < map.w && j < map.h; }
    function stamp(e, val) {
      for (var j = e.ty; j < e.ty + e.size; j++) {
        for (var i = e.tx; i < e.tx + e.size; i++) {
          if (inb(i, j)) map.occ[j * map.w + i] = val ? e.id : 0;
        }
      }
      map.occVersion = (map.occVersion || 0) + 1;
    }
    function passable(i, j) { return R.passable(map, i, j); }

    function createUnit(owner, defId, x, y) {
      var d = R.UNIT[defId];
      return addEnt({
        kind: 'unit', def: d, type: defId, owner: owner, x: x, y: y, hp: d.hp, maxHp: d.hp,
        cd: 0, order: { type: 'idle' }, path: null, pathT: 0, scanT: LONG ? (G.nextId % 8) * R.STEP : 0,
        carry: null, carryAmt: 0, hold: false, moving: false, moveDist: 0, chargeReady: false,
        building: false, dead: false, lastHit: -99
      });
    }
    function createBuilding(owner, type, tx, ty, complete) {
      var d = R.BUILDINGS[type], s = d.size;
      var e = addEnt({
        kind: 'bld', def: d, type: type, owner: owner, tx: tx, ty: ty, size: s, x: tx + s / 2, y: ty + s / 2,
        hp: complete ? d.hp : Math.max(1, Math.round(d.hp * 0.1)), maxHp: d.hp,
        complete: !!complete, progress: complete ? 1 : 0, queue: [], foodT: 0, cd: 0, rally: null,
        dead: false, lastHit: -99
      });
      stamp(e, true);
      return e;
    }
    function createRes(res, sub, tx, ty, size, amount) {
      var e = addEnt({
        kind: 'res', res: res, sub: sub, tx: tx, ty: ty, size: size, x: tx + size / 2, y: ty + size / 2,
        amount: amount, maxAmount: amount, owner: -1, dead: false
      });
      stamp(e, true);
      return e;
    }
    function removeEnt(e) {
      G.ents.delete(e.id);
      G.dyn.delete(e.id);
      if (e.kind === 'res') {
        var c0 = R.clamp(Math.floor(e.tx / GC), 0, GCW - 1), c1 = R.clamp(Math.floor((e.tx + e.size - 0.01) / GC), 0, GCW - 1);
        var r0 = R.clamp(Math.floor(e.ty / GC), 0, GCH - 1), r1 = R.clamp(Math.floor((e.ty + e.size - 0.01) / GC), 0, GCH - 1);
        for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) { var cl = rgrid[r * GCW + c], ix = cl.indexOf(e); if (ix >= 0) cl.splice(ix, 1); }
      }
      if (e.kind !== 'unit') stamp(e, false);
    }

    // Liczba jednostek blisko punktu (do rozsuwania wyjść).
    function crowd(x, y) {
      var c = 0;
      nearDyn(x - 1.5, y - 1.5, x + 1.5, y + 1.5, function (e) {
        if (e.kind === 'unit' && !e.dead && Math.abs(e.x - x) < 0.5 && Math.abs(e.y - y) < 0.5) c++;
      });
      return c;
    }
    // Najmniej zatłoczony wolny kafelek przy prostokącie (miejsce dla nowej jednostki).
    function spawnPoint(rect) {
      var x0 = Math.floor(rect.x0), y0 = Math.floor(rect.y0), x1 = Math.ceil(rect.x1), y1 = Math.ceil(rect.y1);
      for (var r = 1; r <= 3; r++) {
        var best = null, bestN = Infinity;
        for (var j = y0 - r; j <= y1 + r - 1; j++) {
          for (var i = x0 - r; i <= x1 + r - 1; i++) {
            if (!(i === x0 - r || i === x1 + r - 1 || j === y0 - r || j === y1 + r - 1)) continue;
            if (!passable(i, j)) continue;
            var c = crowd(i + 0.5, j + 0.5);
            if (c < bestN) { bestN = c; best = { x: i + 0.5, y: j + 0.5 }; }
          }
        }
        if (best) return best;
      }
      return centerOf(rect);
    }

    // Czy budynek można postawić; strict = wymagany jest wolny pas wokół (dla AI).
    function canPlace(type, tx, ty, strict) {
      var s = R.BUILDINGS[type].size;
      for (var j = ty; j < ty + s; j++) {
        for (var i = tx; i < tx + s; i++) {
          if (!inb(i, j)) return false;
          var k = j * map.w + i;
          if (!R.TERRAIN_BUILD[map.terrain[k]] || map.occ[k] !== 0) return false;
        }
      }
      var blocked = false;
      nearDyn(tx - 1.5, ty - 1.5, tx + s + 1.5, ty + s + 1.5, function (e) {
        if (e.kind === 'unit' && !e.dead && e.x > tx && e.x < tx + s && e.y > ty && e.y < ty + s) blocked = true;
      });
      if (blocked) return false;
      if (strict) {
        for (var rj = ty - 1; rj <= ty + s; rj++) {
          for (var ri = tx - 1; ri <= tx + s; ri++) {
            var inside = ri >= tx && ri < tx + s && rj >= ty && rj < ty + s;
            if (inside || !inb(ri, rj)) continue;
            var oid = map.occ[rj * map.w + ri];
            if (oid && G.ents.get(oid) && G.ents.get(oid).kind === 'bld') return false;
          }
        }
      }
      return true;
    }

    // Nazwa budynku zależna od frakcji (Ratusz/Obóz/Dwór/Gród).
    function bname(owner, type) {
      if (type === 'hall' && G.players[owner]) return R.FACTIONS[G.players[owner].faction].hall;
      return R.BUILDINGS[type].name;
    }
    function hasDone(owner, type) {
      var found = false;
      G.dyn.forEach(function (e) {
        if (!found && e.kind === 'bld' && e.owner === owner && e.type === type && e.complete && !e.dead) found = true;
      });
      return found;
    }

    // Limit ludności z budynków; potyczka może go ograniczyć z góry (100/200/300/500 na gracza).
    function supplyCap(owner) {
      var c = 0;
      G.dyn.forEach(function (e) {
        if (e.kind === 'bld' && e.owner === owner && e.complete && !e.dead) c += e.def.supply || 0;
      });
      var P = G.players[owner];
      return P && P.popLimit ? Math.min(c, P.popLimit) : c;
    }
    function supplyUsed(owner) {
      var u = 0;
      G.dyn.forEach(function (e) {
        if (e.owner !== owner || e.dead) return;
        if (e.kind === 'unit') u += e.def.supply;
        if (e.kind === 'bld') e.queue.forEach(function (q) { if (q.supply) u += q.supply; });
      });
      return u;
    }

    // ---- gracze ----
    G.players = cfg.players.map(function (pc, i) {
      var F = R.FACTIONS[pc.faction];
      if (pc.human && G.me < 0) G.me = i;
      return {
        idx: i, faction: pc.faction, name: pc.name || F.name, color: pc.color || F.color, trim: pc.trim || F.trim, neutral: !!pc.neutral,
        human: !!pc.human, level: pc.level || 'normal', hadBase: pc.base !== false, team: pc.team === undefined ? i : pc.team,
        res: Object.assign({}, pc.start || cfg.start || R.START_RES), upgrades: {}, popLimit: pc.popLimit || cfg.popLimit || 0,
        stats: { killed: 0, lost: 0, trained: 0, army: 0, built: 0, gathered: { gold: 0, wood: 0 } },
        defeated: false, lastAlert: -99, ai: null
      };
    });

    // ---- świat startowy ----
    map.trees.forEach(function (tr) { createRes('wood', 'tree', tr.x, tr.y, 1, 100); });
    map.mines.forEach(function (m) { createRes('gold', 'mine', m.x, m.y, m.size, 5000); });
    G.players.forEach(function (P, i) {
      if (!P.hadBase) return;
      var s = map.starts[i];
      var hall = createBuilding(i, 'hall', s.x, s.y, true);
      for (var k = 0; k < 3; k++) {
        var sp = spawnPoint(rectOf(hall));
        createUnit(i, P.faction + '.worker', sp.x, sp.y);
      }
    });
    // Wrogość: różne drużyny (domyślnie każdy gracz jest osobną drużyną).
    function hostile(a, b) { var A = G.players[a], B = G.players[b]; return a >= 0 && b >= 0 && a !== b && !!A && !!B && !A.neutral && !B.neutral && A.team !== B.team; }
    G.hostile = hostile;


    // ---- ekonomia i produkcja ----
    function findDropsite(u) {
      var best = null, bd = Infinity, s = rectOf(u);
      G.dyn.forEach(function (e) {
        if (e.kind !== 'bld' || e.dead || !e.complete || e.owner !== u.owner) return;
        if (!(e.def.drop || []).includes(u.carry)) return;
        var g = gap(s, rectOf(e));
        if (g < bd) { bd = g; best = e; }
      });
      return best;
    }
    // Najbliższy zasób danego rodzaju w promieniu maxD (siatka zasobów; remis wygrywa niższy id, jak w pełnym przeglądzie).
    G.nearestRes = function (kind, x, y, maxD) {
      var best = null, bd = maxD, R2 = Math.min(maxD, Math.max(map.w, map.h)) + 2;
      var c0 = R.clamp(Math.floor((x - R2) / GC), 0, GCW - 1), c1 = R.clamp(Math.floor((x + R2) / GC), 0, GCW - 1);
      var r0 = R.clamp(Math.floor((y - R2) / GC), 0, GCH - 1), r1 = R.clamp(Math.floor((y + R2) / GC), 0, GCH - 1);
      for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) {
        var cell = rgrid[r * GCW + c];
        for (var i = 0; i < cell.length; i++) {
          var e = cell[i];
          if (e.dead || e.res !== kind || e.amount <= 0) continue;
          var d = Math.hypot(e.x - x, e.y - y);
          if (d < bd || (d === bd && best && e.id < best.id)) { bd = d; best = e; }
        }
      }
      return best;
    };

    function dmgBonus(P, d) {
      var b = 0;
      if (P.upgrades.ostrza && (d.role === 'infantry' || d.role === 'cavalry')) b += 2;
      if (P.upgrades.proch && (d.role === 'ranged' || d.role === 'artillery')) b += 2;
      return b;
    }
    function armorOf(e) {
      if (e.kind === 'bld') return e.def.armor;
      var P = G.players[e.owner];
      return e.def.armor + (P.upgrades.pancerz && e.def.role !== 'worker' ? 1 : 0);
    }

    // ---- walka ----
    function kill(t, src) {
      t.dead = true;
      t.hp = 0;
      var SP = G.players[src.owner], TP = G.players[t.owner];
      if (SP) SP.stats.killed++;
      TP.stats.lost++;
      G.fx.push({ k: 'boom', x: t.x, y: t.y, big: t.kind === 'bld', t: 0.9, max: 0.9, color: TP.color });
      if (t.kind === 'bld') {
        G.log.push({ t: G.t, owner: t.owner, text: 'Stracono: ' + bname(t.owner, t.type) + '.' });
        if (SP && SP.human) G.log.push({ t: G.t, owner: src.owner, text: 'Zniszczono: ' + bname(t.owner, t.type) + ' (' + TP.name + ').' });
      }
    }
    function applyDamage(t, dmg, src) {
      if (t.dead) return;
      t.hp -= dmg;
      t.lastHit = G.t;
      var TP = G.players[t.owner];
      if (TP && TP.human && G.t - TP.lastAlert > 8) {
        TP.lastAlert = G.t;
        G.log.push({ t: G.t, owner: t.owner, text: (t.kind === 'bld' ? bname(t.owner, t.type) : t.def.name) + ' jest atakowany!' });
      }
      if (t.hp <= 0) kill(t, src);
    }
    function hit(src, t, base) {
      var dmg = Math.max(1, base - armorOf(t));
      applyDamage(t, dmg, src);
      G.fx.push({ k: 'shot', x1: src.x, y1: src.y, x2: t.x, y2: t.y, t: 0.16, max: 0.16, color: G.players[src.owner].trim, ranged: src.kind === 'bld' || src.def.range > 2 });
    }
    function strike(u, t) {
      var d = u.def, P = G.players[u.owner];
      var base = d.dmg + dmgBonus(P, d);
      if (d.charge && u.chargeReady) { base *= d.charge; u.chargeReady = false; }
      if (t.kind === 'bld' && d.siege) base *= d.siege;
      hit(u, t, base);
      u.cd = d.cd;
    }
    // Najbliższy wróg w zasięgu; jednostki mają pierwszeństwo przed budynkami.
    function findTarget(src, range) {
      var s = rectOf(src), best = null, bestScore = Infinity;
      var sx = (s.x0 + s.x1) / 2, sy = (s.y0 + s.y1) / 2, sh = (s.x1 - s.x0) / 2 + range;
      nearDyn(s.x0 - range - 1.5, s.y0 - range - 1.5, s.x1 + range + 1.5, s.y1 + range + 1.5, function (e) {
        if (e.dead || !hostile(e.owner, src.owner) || (e.kind !== 'unit' && e.kind !== 'bld')) return;
        var eh = e.kind === 'bld' ? e.size / 2 : 0.35;                 // szybkie odrzucenie: odstęp nie może być mniejszy
        if (Math.abs(e.x - sx) - eh > sh || Math.abs(e.y - sy) - eh > sh) return;
        var g = gap(s, rectOf(e));
        if (g > range) return;
        var score = g + (e.kind === 'bld' ? 50 : 0);
        if (score < bestScore || (score === bestScore && best && e.id < best.id)) { bestScore = score; best = e; }
      });
      return best;
    }

    // ---- ruch ----
    function followPath(u, dt) {
      var p = u.path;
      if (!p || !p.length) return;
      var sp = u.def.speed * dt;
      if (map.speed) sp *= map.speed[R.clamp(Math.floor(u.y), 0, map.h - 1) * map.w + R.clamp(Math.floor(u.x), 0, map.w - 1)] || 1;
      u.moving = true;
      while (sp > 0 && p.length) {
        var w = p[0], dx = w.x - u.x, dy = w.y - u.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d <= sp) {
          u.x = w.x; u.y = w.y; p.shift(); sp -= d; u.moveDist += d;
        } else {
          u.x += dx / d * sp; u.y += dy / d * sp; u.moveDist += sp; sp = 0;
        }
      }
      if (u.moveDist >= 3) u.chargeReady = true;
      if (!p.length) u.pathT = 0;
    }
    // Zbliża się do prostokąta rect, aż odległość ciała do niego <= thr.
    // Zwraca 'in' (jest w zasięgu), 'moving' albo 'blocked' (brak drogi).
    function approach(u, rect, thr, dt, still) {
      if (gap(bodyAt(u.x, u.y), rect) <= thr) { u.path = null; return 'in'; }
      if (LONG && u.path && u.pathGoal && u.pathT > 0 && u.pathAge > 0.5) {
        var cg = centerOf(rect);
        if (Math.abs(cg.x - u.pathGoal.x) + Math.abs(cg.y - u.pathGoal.y) > 1.5) u.pathT = 0;    // cel się przesunął
      }
      // duże mapy: budżet węzłów A* na krok; ponad limit jednostka idzie dotychczasową drogą i liczy trasę za chwilę
      if (LONG && (!u.path || u.pathT <= 0) && R.pathNodes - stepNodes0 > 45000 && u.pathTries < 6) { u.pathTries = (u.pathTries || 0) + 1; u.pathT = 0.1; followPath(u, dt); return 'moving'; }
      if (!u.path || u.pathT <= 0) {
        u.pathTries = 0;
        var c = centerOf(rect), p = null, far = LONG && Math.abs(c.x - u.x) + Math.abs(c.y - u.y) > 24;
        var goalFn = function (i, j) { return passable(i, j) && gap(bodyAt(i + 0.5, j + 0.5), rect) <= thr; };
        if (far && still) p = fieldPath(u, rect, thr, goalFn);
        if (p === 'wait') { u.pathT = 0.15; followPath(u, dt); return 'moving'; }
        if (!p) {
          if (LONG && !regionReachable(u, rect, thr)) p = null;
          else p = R.findPath(map, Math.floor(u.x), Math.floor(u.y), goalFn, c.x, c.y, LONG ? Math.min(map.w * map.h, 4000 + 80 * Math.round(Math.abs(c.x - u.x) + Math.abs(c.y - u.y))) : 4000);
        }
        if (!p) { u.path = null; u.pathT = 1.0; return 'blocked'; }
        if (!p.length) p.push({ x: c.x, y: c.y });
        u.path = p;
        u.pathT = LONG && p.length > 16 ? Math.min(4, 0.5 + p.length * 0.04) : 0.5;
        u.pathGoal = c; u.pathAge = 0;
      }
      followPath(u, dt);
      return 'moving';
    }
    // ---- pola odległości (duże mapy): wspólne dla jednostek idących do tego samego nieruchomego celu ----
    var fields = new Map(), regions = null, regionsVer = -1, stepNodes0 = 0;
    function goalTiles(rect, thr) {
      var out = [], x0 = Math.max(0, Math.floor(rect.x0 - thr - 1)), x1 = Math.min(map.w - 1, Math.ceil(rect.x1 + thr + 1));
      var y0 = Math.max(0, Math.floor(rect.y0 - thr - 1)), y1 = Math.min(map.h - 1, Math.ceil(rect.y1 + thr + 1));
      for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) if (passable(i, j) && gap(bodyAt(i + 0.5, j + 0.5), rect) <= thr) out.push(j * map.w + i);
      return out;
    }
    // Pole do prostokąta celu (próg podejścia najwyżej 1,5: strzelcy i działa kończą podejście sami, gdy cel jest
    // w zasięgu). Pole liczy się porcjami w kolejnych krokach; jednostka czeka na nie najwyżej ułamek sekundy.
    function fieldPath(u, rect, thr) {
      var t2 = Math.min(thr, 1.5), key = rect.x0.toFixed(2) + ',' + rect.y0.toFixed(2) + ',' + rect.x1.toFixed(2) + ',' + rect.y1.toFixed(2) + ',' + t2.toFixed(2), f = fields.get(key);
      var c = centerOf(rect), needC = (Math.abs(c.x - u.x) + Math.abs(c.y - u.y)) * 1.35 + 30;
      if (!f || (f.ver !== map.occVersion && G.t - f.t > 20) || (f.job.done() && f.job.maxCost < needC)) {
        if (fieldQueue.length >= 4) return f && f.job.done() ? R.pathFromField(map, f.job.dist, Math.floor(u.x), Math.floor(u.y), 6000) : null;
        var goals = goalTiles(rect, t2);
        if (!goals.length) return null;
        var mc = Math.max(needC, f ? f.job.maxCost * 1.5 : 0);
        if (f) { var qi = fieldQueue.indexOf(f); if (qi >= 0) fieldQueue.splice(qi, 1); }
        f = { job: R.fieldJob(map, goals, mc >= map.w + map.h ? Infinity : mc), ver: map.occVersion, t: G.t };
        fields.delete(key); fields.set(key, f); fieldQueue.push(f);
        while (fields.size > 24) {
          var oldKey = fields.keys().next().value, old = fields.get(oldKey), oi = fieldQueue.indexOf(old);
          if (oi >= 0) fieldQueue.splice(oi, 1);
          fields.delete(oldKey);
        }
      }
      f.used = G.t;
      if (!f.job.done()) return 'wait';
      var p = R.pathFromField(map, f.job.dist, Math.floor(u.x), Math.floor(u.y), 6000);
      if (!p || !p.length) return null;
      return p;
    }
    var fieldQueue = [];
    function runFields() {
      if (fieldQueue[0].job.run(5000)) fieldQueue.shift();
    }
    function regionReachable(u, rect, thr) {
      if (regionsVer !== map.occVersion && (!regions || G.t - (regions.t || 0) > 2)) { regions = R.labelRegions(map, regions); regions.t = G.t; regionsVer = map.occVersion; }
      var a = regions[Math.floor(u.y) * map.w + Math.floor(u.x)];
      if (!a) return true;
      var goals = goalTiles(rect, thr);
      for (var i = 0; i < goals.length; i++) if (regions[goals[i]] === a || !regions[goals[i]]) return true;
      return !goals.length;
    }

    // ---- aktualizacja budynków ----
    function completeBuilding(b) {
      b.complete = true; b.progress = 1; b.hp = b.maxHp; b.foodT = 0;
      var P = G.players[b.owner];
      P.stats.built++;
      G.log.push({ t: G.t, owner: b.owner, text: bname(b.owner, b.type) + ' ukończony.' });
      G.fx.push({ k: 'done', x: b.x, y: b.y, t: 0.6, max: 0.6, color: P.trim });
    }
    function updateBuilding(b, dt) {
      if (!b.complete) return;
      var d = b.def, P = G.players[b.owner];
      b.cd = Math.max(0, b.cd - dt);
      if (d.produce) {
        b.foodT += dt;
        if (b.foodT >= d.produce.every) { b.foodT -= d.produce.every; P.res.food += d.produce.food; }
      }
      if (d.attack && b.cd <= 0) {
        var t = findTarget(b, d.attack.range);
        if (t) { hit(b, t, d.attack.dmg); b.cd = d.attack.cd; }
      }
      if (b.queue.length) {
        var q = b.queue[0];
        q.left -= dt;
        if (q.left <= 0) {
          b.queue.shift();
          if (q.tech) {
            P.upgrades[q.tech] = true;
            G.log.push({ t: G.t, owner: b.owner, text: 'Zbadano: ' + R.TECHS[q.tech].name + '.' });
          } else {
            var def = R.UNIT[q.unit];
            var sp = spawnPoint(rectOf(b));
            var nu = createUnit(b.owner, def.id, sp.x, sp.y);
            P.stats.trained++;
            if (def.role !== 'worker') P.stats.army++;
            if (b.rally) G.cmd.move([nu], b.rally.x, b.rally.y, false);
          }
        }
      }
    }

    // ---- aktualizacja jednostek ----
    function updateGather(u, dt, o) {
      var P = G.players[u.owner];
      if (o.phase === 'toRes') {
        var r = o.res != null ? G.ents.get(o.res) : null;
        if (!r || r.dead || r.amount <= 0) {
          var nr = G.nearestRes(o.kind, u.x, u.y, 14);
          if (!nr) {
            if (u.carryAmt > 0) o.phase = 'toDrop';
            else u.order = { type: 'idle' };
            return;
          }
          o.res = nr.id;
          r = nr;
        }
        var st = approach(u, rectOf(r), 1.1, dt, true);
        if (st === 'in') { o.phase = 'harvest'; o.t = R.HARVEST_TIME[r.res]; }
        else if (st === 'blocked') u.order = { type: 'idle' };
        return;
      }
      if (o.phase === 'harvest') {
        var h = o.res != null ? G.ents.get(o.res) : null;
        if (!h || h.dead || gap(bodyAt(u.x, u.y), rectOf(h)) > 1.3) { o.phase = 'toRes'; return; }
        o.t -= dt;
        if (o.t > 0) return;
        var take = Math.min(R.CARRY, h.amount);
        h.amount -= take;
        u.carry = h.res;
        u.carryAmt = take;
        o.kind = h.res;
        if (h.amount <= 0) removeEnt(h);
        o.phase = 'toDrop';
        return;
      }
      if (o.phase === 'toDrop') {
        var dp = findDropsite(u);
        if (!dp) { u.order = { type: 'idle' }; return; }
        var st2 = approach(u, rectOf(dp), 1.1, dt, true);
        if (st2 === 'in') {
          P.res[u.carry] += u.carryAmt;
          P.stats.gathered[u.carry] += u.carryAmt;
          u.carry = null;
          u.carryAmt = 0;
          o.phase = 'toRes';
        } else if (st2 === 'blocked') {
          u.order = { type: 'idle' };
        }
        return;
      }
      u.order = { type: 'idle' };
    }
    function updateBuild(u, dt, o) {
      var b = G.ents.get(o.bld);
      if (!b || b.dead || b.complete) { u.order = { type: 'idle' }; u.building = false; return; }
      if (gap(bodyAt(u.x, u.y), rectOf(b)) <= 1.25) {
        u.path = null;
        u.building = true;
        b.progress = Math.min(1, b.progress + dt / b.def.time);
        b.hp = Math.max(b.hp, b.maxHp * (0.1 + 0.9 * b.progress));
        if (b.progress >= 1) completeBuilding(b);
      } else {
        u.building = false;
        if (approach(u, rectOf(b), 1.1, dt, true) === 'blocked') u.order = { type: 'idle' };
      }
    }
    function updateUnit(u, dt) {
      var d = u.def;
      u.cd = Math.max(0, u.cd - dt);
      u.pathT = Math.max(0, u.pathT - dt);
      u.pathAge = (u.pathAge || 0) + dt;
      u.scanT = Math.max(0, u.scanT - dt);
      u.moving = false;
      var o = u.order;
      // Automatyczne wykrywanie wrogów podczas bezczynności i marszu z atakiem.
      if ((o.type === 'idle' || o.type === 'amove') && d.dmg > 0 && u.scanT <= 0) {
        u.scanT = 0.4;
        var rg = o.type === 'amove' ? Math.max(d.acquire, 4) : (u.hold ? d.range : d.acquire);
        if (rg > 0) {
          var found = findTarget(u, rg);
          if (found) {
            u.order = { type: 'attack', target: found.id, resume: o.type === 'amove' ? { x: o.x, y: o.y, gx: o.gx, gy: o.gy } : null };
            u.path = null;
            o = u.order;
          }
        }
      }
      if (o.type === 'move' || o.type === 'amove') {
        // daleki marsz grupy: wspólne pole odległości do kotwicy, ostatni odcinek do własnego miejsca
        if (o.gx !== undefined && Math.abs(o.gx - u.x) + Math.abs(o.gy - u.y) > 12) {
          var sg = approach(u, pointAt(o.gx, o.gy), 6, dt, true);
          if (sg === 'blocked') { o.gx = undefined; u.path = null; }
          else if (sg === 'in') { o.gx = undefined; u.path = null; }
        } else {
          if (o.gx !== undefined) { o.gx = undefined; u.path = null; }
          var st = approach(u, pointAt(o.x, o.y), 0.05, dt, true);
          if (st !== 'moving') u.order = { type: 'idle' };
        }
      } else if (o.type === 'attack') {
        var t = G.ents.get(o.target);
        if (!t || t.dead) {
          u.order = o.resume ? { type: 'amove', x: o.resume.x, y: o.resume.y, gx: o.resume.gx, gy: o.resume.gy } : { type: 'idle' };
          u.path = null;
        } else {
          var rect = rectOf(t);
          if (gap(bodyAt(u.x, u.y), rect) <= d.range + 0.1) {
            u.path = null;
            if (u.cd <= 0) strike(u, t);
          } else if (approach(u, rect, d.range + 0.1, dt, t.kind === 'bld') === 'blocked') {
            u.order = o.resume ? { type: 'amove', x: o.resume.x, y: o.resume.y } : { type: 'idle' };
          }
        }
      } else if (o.type === 'gather') {
        updateGather(u, dt, o);
      } else if (o.type === 'build') {
        updateBuild(u, dt, o);
      }
      if (!u.moving) u.moveDist = 0;
    }

    // ---- główna pętla kroku ----
    function reap() {
      var dead = [];
      G.dyn.forEach(function (e) { if (e.dead) dead.push(e); });
      dead.forEach(removeEnt);
    }
    function updateFog() {
      if (G.me < 0) return;
      var fog = map.fog;
      if (G.fogOff) { fog.fill(2); return; }
      for (var k = 0; k < fog.length; k++) if (fog[k] === 2) fog[k] = 1;
      // widzenie liczone od środka kafelka z gotowej tablicy przesunięć koła; ten sam kafelek i zasięg liczymy raz
      var done = new Set();
      G.dyn.forEach(function (e) {
        if (e.owner !== G.me || e.dead || e.kind === 'res') return;
        var r = e.kind === 'bld' && !e.complete ? 3 : e.def.sight, ti = Math.floor(e.x), tj = Math.floor(e.y), key = (tj * map.w + ti) * 32 + r;
        if (done.has(key)) return;
        done.add(key);
        var offs = circleOffsets(r);
        for (var q = 0; q < offs.length; q += 2) {
          var i = ti + offs[q], j = tj + offs[q + 1];
          if (i >= 0 && j >= 0 && i < map.w && j < map.h) fog[j * map.w + i] = 2;
        }
      });
    }
    var circles = {};
    function circleOffsets(r) {
      if (circles[r]) return circles[r];
      var out = [], R0 = Math.ceil(r) + 1;
      for (var dj = -R0; dj <= R0; dj++) for (var di = -R0; di <= R0; di++) if (di * di + dj * dj <= r * r) out.push(di, dj);
      return (circles[r] = out);
    }
    // Gracz przegrywa, gdy traci wszystkie budynki. Partia kończy się, gdy zostaje jeden żywy gracz z bazą.
    function checkVictory() {
      if (G.over) return;
      var counts = G.players.map(function () { return 0; });
      G.dyn.forEach(function (e) { if (e.kind === 'bld' && !e.dead) counts[e.owner]++; });
      G.players.forEach(function (P, i) {
        if (!P.defeated && P.hadBase && counts[i] === 0) P.defeated = true;
      });
      var withBase = G.players.filter(function (P) { return P.hadBase; });
      var alive = withBase.filter(function (P) { return !P.defeated; });
      var humanLost = withBase.some(function (P) { return P.human && P.defeated; });
      var teams = {};
      alive.forEach(function (P) { teams[P.team] = 1; });
      if (humanLost) {
        G.over = { win: false, winner: alive.length ? alive[0].idx : -1, reason: 'Utracono wszystkie budynki.', t: G.t };
      } else if (Object.keys(teams).length <= 1 && withBase.length >= 2) {
        var w = alive[0] || null;
        G.over = { win: !!(w && w.human), winner: w ? w.idx : -1, reason: w ? (w.human ? 'Wróg pokonany.' : 'Zwycięstwo przeciwnika.') : 'Remis.', t: G.t };
      }
    }

    // ---- scenariusze misji ----
    // Współrzędne w definicjach misji: [x, y] (ujemne liczone od prawej lub dolnej krawędzi)
    // albo { base: i, dx, dy } — względem środka bazy startowej gracza i.
    function W(v, size) { return v < 0 ? size + v : v; }
    function spot(at) {
      if (Array.isArray(at)) return { x: W(at[0], map.w), y: W(at[1], map.h) };
      var s0 = map.starts[at.base] || map.starts[0];
      return { x: s0.x + 2 + (at.dx || 0), y: s0.y + 2 + (at.dy || 0) };
    }
    function unitId(owner, u) { return R.UNIT[u] ? u : G.players[owner].faction + '.' + u; }
    // Plac pod budynek z misji: usuwa drzewa i złoża z obrysu, wodę i skały zamienia w trawę.
    function clearArea(tx, ty, sz) {
      G.ents.forEach(function (e) {
        if (e.kind !== 'res' || e.dead) return;
        if (e.tx < tx + sz && e.tx + e.size > tx && e.ty < ty + sz && e.ty + e.size > ty) removeEnt(e);
      });
      for (var j = ty; j < ty + sz; j++) for (var i = tx; i < tx + sz; i++) {
        if (inb(i, j) && R.TERRAIN_BLOCKS[map.terrain[j * map.w + i]]) map.terrain[j * map.w + i] = R.TERRAIN.GRASS;
      }
    }
    function setupScenario(def) {
      var S = G.scenario;
      S.waves = (def.waves || []).map(function () { return { spawned: false, at: -1 }; });
      S.done = {}; S.hold = {}; S.raidSpawned = false; S.convoy = null; S.msgs = {}; S.rescued = 0;
      (def.setup || []).forEach(function (st) {
        var owner = st.owner, P = G.players[owner];
        if (!P) return;
        (st.blds || []).forEach(function (b) {
          var p = spot(b.at), sz = R.BUILDINGS[b.type].size, tx = Math.round(p.x - sz / 2), ty = Math.round(p.y - sz / 2);
          clearArea(tx, ty, sz);
          var e = createBuilding(owner, b.type, tx, ty, b.done !== false);
          if (b.hp) e.hp = Math.round(e.maxHp * b.hp);
          if (b.tag) e.tag = b.tag;
          if (b.type === 'hall') P.hadBase = P.hadBase || !!st.base;
        });
        (st.units || []).forEach(function (g) {
          var p = spot(g.at);
          for (var k = 0; k < (g.n || 1); k++) {
            var sp = spawnPoint(pointAt(p.x, p.y)), e = createUnit(owner, unitId(owner, g.u), sp.x, sp.y);
            if (g.tag) e.tag = g.tag;
            if (g.hold) e.hold = true;
          }
        });
      });
      // Wojsko startowe ponad limit ludności: dostawiamy chaty przy siedzibie, żeby gracz mógł od razu szkolić.
      [def.player === undefined ? 0 : def.player].forEach(function (owner) {
        var hall = G.bldsOf(owner).find(function (b) { return b.type === 'hall'; });
        for (var guard = 0; hall && guard < 6 && supplyUsed(owner) + 2 > supplyCap(owner); guard++) {
          var sp2 = G.findSpot('house', hall.x, hall.y, 12);
          if (!sp2) break;
          createBuilding(owner, 'house', sp2.x, sp2.y, true);
        }
      });
      if (def.convoy) {
        var c = def.convoy, from = spot(c.from);
        S.convoy = { arrived: 0, lost: 0, n: c.n, departed: false };
        for (var k = 0; k < c.n; k++) {
          var sp = spawnPoint(pointAt(from.x, from.y)), e = createUnit(c.owner || 0, 'wagon', sp.x, sp.y);
          e.tag = 'convoy'; e.convoyIdx = k;
        }
      }
    }
    function say(text, key) {
      if (key) { if (G.scenario.msgs[key]) return; G.scenario.msgs[key] = 1; }
      G.log.push({ t: G.t, owner: -1, text: text });
    }
    function spawnWave(idx) {
      var S = G.scenario, w = S.def.waves[idx], owner = w.owner === undefined ? 1 : w.owner;
      S.waves[idx].spawned = true; S.waves[idx].at = G.t;
      if (idx === 0) S.raidSpawned = true;
      var from = spot(w.from), list = [];
      (w.units || []).forEach(function (u) {
        if (Array.isArray(u)) for (var k = 0; k < u[1]; k++) list.push(u[0]); else list.push(u);
      });
      var me = S.def.player === undefined ? 0 : S.def.player, mine = [];
      list.forEach(function (u) {
        var sp = spawnPoint(pointAt(from.x, from.y)), e = createUnit(owner, unitId(owner, u), sp.x, sp.y);
        if (owner === me) { mine.push(e); P0stats(e); } else e.wave = idx;
      });
      // posiłki gracza dostają jeden rozkaz marszu i od tej pory słuchają tylko gracza
      if (mine.length) { var t = waveTarget(w); if (t) G.cmd.move(mine, t.x, t.y, false); }
      if (w.msg) say(w.msg);
    }
    function P0stats(e) { if (e.def.role !== 'worker') G.players[e.owner].stats.army++; }
    function countDone(owner, type) {
      var n = 0;
      G.ents.forEach(function (e) { if (e.kind === 'bld' && e.owner === owner && e.type === type && e.complete && !e.dead) n++; });
      return n;
    }
    function convoyUnits() {
      var out = [];
      G.ents.forEach(function (e) { if (e.kind === 'unit' && !e.dead && e.tag === 'convoy') out.push(e); });
      return out;
    }
    // Cel wroga dla fali: Ratusz gracza (albo jego pierwszy budynek), konwój albo punkt na mapie.
    function waveTarget(w) {
      if (w.target === 'convoy') {
        var cv = convoyUnits();
        if (cv.length) return { x: cv[0].x, y: cv[0].y };
      } else if (w.target && w.target !== 'hall') return spot(w.target);
      var mine = G.bldsOf(G.scenario.def.player === undefined ? 0 : G.scenario.def.player);
      var t = mine.find(function (b) { return b.type === 'hall'; }) || mine[0];
      return t ? { x: t.x, y: t.y } : null;
    }
    // Stan jednego celu: { done, text, at } (at — miejsce na mapie do znacznika, opcjonalnie).
    function evalObjective(o, S, P, me) {
      var r = { done: false, text: o.text, at: o.at ? spot(o.at) : null }, n, k;
      switch (o.kind) {
        case 'build':
          n = o.n || 1; k = countDone(me, o.type); r.done = k >= n;
          if (n > 1) r.text += ' (' + Math.min(k, n) + '/' + n + ')';
          break;
        case 'army':
          r.done = P.stats.army >= o.n;
          r.text += ' (' + Math.min(P.stats.army, o.n) + '/' + o.n + ')';
          break;
        case 'units':
          k = G.unitsOf(me).filter(function (u) { return u.def.slot === o.slot || u.def.role === o.role; }).length;
          r.done = k >= o.n; r.text += ' (' + Math.min(k, o.n) + '/' + o.n + ')';
          break;
        case 'gather':
          k = P.stats.gathered[o.res] || 0; r.done = k >= o.n; r.text += ' (' + Math.min(k, o.n) + '/' + o.n + ')';
          break;
        case 'survive':
          r.done = G.t >= o.t;
          if (!r.done) r.text += ' (zostało ' + mmss(o.t - G.t) + ')';
          break;
        case 'waves': {
          var ids = o.waves || S.def.waves.map(function (_, i) { return i; }), left = 0, spawned = true;
          ids.forEach(function (i) { if (!S.waves[i].spawned) spawned = false; });
          G.ents.forEach(function (e) { if (e.kind === 'unit' && !e.dead && e.wave !== undefined && ids.indexOf(e.wave) >= 0) left++; });
          r.done = spawned && left === 0;
          if (spawned && left) {
            r.text += ' (wrogów: ' + left + ')';
            G.ents.forEach(function (e) { if (!r.at && e.kind === 'unit' && !e.dead && e.wave !== undefined && ids.indexOf(e.wave) >= 0) r.at = { x: e.x, y: e.y }; });
          }
          break;
        }
        case 'destroy': {
          var bl = G.bldsOf(o.owner).filter(function (b) { return (!o.type || b.type === o.type) && (!o.tag || b.tag === o.tag); });
          r.done = bl.length === 0;
          if (bl.length) { r.at = r.at || { x: bl[0].x, y: bl[0].y }; if (bl.length > 1) r.text += ' (zostało ' + bl.length + ')'; }
          break;
        }
        case 'defeat':
          r.done = G.bldsOf(o.owner).length === 0 && G.unitsOf(o.owner).length === 0;
          if (!r.done) { var any = G.bldsOf(o.owner)[0] || G.unitsOf(o.owner)[0]; if (any) r.at = { x: any.x, y: any.y }; }
          break;
        case 'hold': {
          var c = spot(o.at), rr = o.r || 3, mineN = 0, foe = 0;
          G.ents.forEach(function (e) {
            if (e.kind !== 'unit' || e.dead || Math.hypot(e.x - c.x, e.y - c.y) > rr) return;
            if (e.owner === me) mineN++; else if (hostile(e.owner, me)) foe++;
          });
          var ht = S.hold[o.id] || 0;
          if (mineN && !foe) ht += S.dt;
          S.hold[o.id] = ht;
          r.done = ht >= o.t;
          r.text += ' (' + Math.floor(Math.min(ht, o.t)) + '/' + o.t + ' s' + (foe ? ', wróg na miejscu' : (mineN ? '' : ', brak twoich wojsk')) + ')';
          break;
        }
        case 'rescue':
          r.done = S.rescued >= o.need;
          r.text += ' (' + Math.min(S.rescued, o.need) + '/' + o.need + ')';
          if (!r.done) G.ents.forEach(function (e) {
            if (r.at || e.kind !== 'unit' || e.dead || e.tag !== (o.tag || 'captive') || !G.players[e.owner].neutral) return;
            r.at = { x: e.x, y: e.y };
          });
          break;
        case 'reach': {
          var dst = spot(o.at), rad = o.r || 3, inside = 0, tags = o.tags || [o.tag];
          G.ents.forEach(function (e) {
            if (e.kind === 'unit' && !e.dead && e.owner === me && tags.indexOf(e.tag) >= 0 && Math.hypot(e.x - dst.x, e.y - dst.y) <= rad) inside++;
          });
          r.done = inside >= (o.n || 1);
          if ((o.n || 1) > 1) r.text += ' (' + Math.min(inside, o.n) + '/' + o.n + ')';
          r.at = dst;
          break;
        }
        case 'escort': {
          var cv = S.convoy;
          r.done = cv.arrived >= o.need;
          r.text += ' (dotarło ' + cv.arrived + '/' + o.need + ')';
          var lead = convoyUnits()[0];
          r.dest = spot(S.def.convoy.to);
          r.at = lead ? { x: lead.x, y: lead.y } : r.at;
          break;
        }
        default: break;
      }
      return r;
    }
    function updateConvoy(S) {
      var c = S.def.convoy, cv = S.convoy, dest = spot(c.to);
      if (!cv.departed && G.t >= c.departAt) { cv.departed = true; say(c.msg || 'Kupcy ruszają w drogę.'); }
      var list = convoyUnits();
      list.forEach(function (u) {
        if (Math.hypot(u.x - dest.x, u.y - dest.y) <= 2.2) {
          u.dead = true; u.vanished = true; G.vanished.add(u.id); cv.arrived++;
          say('Wóz kupiecki dotarł bezpiecznie (' + cv.arrived + '/' + c.n + ').');
          return;
        }
        if (!cv.departed) return;
        // wóz bez rozkazu (dojechał do punktu albo nie znalazł drogi) dostaje go ponownie, najwyżej co 2 s
        u.reT = (u.reT || 0) - S.dt;
        if (u.order.type === 'idle' && u.reT <= 0) { u.reT = 2; giveOrder(u, { type: 'move', x: Math.floor(dest.x) + 0.5, y: Math.floor(dest.y) + 0.5 }); }
      });
      cv.lost = c.n - cv.arrived - list.filter(function (u) { return !u.dead; }).length;
    }
    // Jeńcy (jednostki stronnictwa neutralnego z tagiem) przechodzą do gracza, gdy dotrze do nich
    // jego oddział, a w pobliżu nie ma już strażników.
    function updateRescue(S, me) {
      var tag = S.def.rescue.tag || 'captive', freed = 0;
      G.ents.forEach(function (e) {
        if (e.kind !== 'unit' || e.dead || e.tag !== tag || !G.players[e.owner].neutral) return;
        var mineNear = false, guard = false;
        G.ents.forEach(function (o) {
          if (o.dead) return;
          var d = Math.hypot(o.x - e.x, o.y - e.y);
          if (o.kind === 'unit' && o.owner === me && d <= 2.6) mineNear = true;
          else if (o.kind === 'unit' && hostile(o.owner, me) && d <= 4) guard = true;
          else if (o.kind === 'bld' && o.def.attack && hostile(o.owner, me) && d <= o.def.attack.range + 2) guard = true;
        });
        if (mineNear && !guard) { e.owner = me; e.tag = S.def.rescue.as || 'rescued'; e.order = { type: 'idle' }; e.path = null; S.rescued++; freed++; }
      });
      if (freed) say('Uwolniono jeńców: ' + S.rescued + '.');
    }
    function tagCount(tags) {
      var n = 0;
      G.ents.forEach(function (e) { if (e.kind === 'unit' && !e.dead && tags.indexOf(e.tag) >= 0) n++; });
      return n;
    }
    function checkMission(dt) {
      var S = G.scenario, def = S.def, me = def.player === undefined ? 0 : def.player, P = G.players[me];
      if (G.over) return;
      S.dt = dt || 0;
      if (def.msgs) def.msgs.forEach(function (m, i) { if (G.t >= m.t) say(m.text, 'm' + i); });
      // fale: o czasie albo po wykonaniu wskazanego celu
      (def.waves || []).forEach(function (w, i) {
        if (S.waves[i].spawned) return;
        if (w.unless !== undefined && S.done[w.unless] !== undefined) { S.waves[i].spawned = true; S.waves[i].skipped = true; return; }
        if (w.near) {
          var c0 = spot(w.near.at), hit2 = false;
          G.ents.forEach(function (e) { if (!hit2 && e.kind === 'unit' && !e.dead && e.owner === me && (!w.near.tag || e.tag === w.near.tag) && Math.hypot(e.x - c0.x, e.y - c0.y) <= (w.near.r || 5)) hit2 = true; });
          if (hit2) spawnWave(i);
          return;
        }
        if (w.convoyX !== undefined) {
          var lead = convoyUnits().reduce(function (b, u) { return Math.max(b, u.x); }, -1);
          if (lead >= w.convoyX) spawnWave(i);
        } else if (w.after !== undefined) {
          if (S.done[w.after] !== undefined && G.t >= S.done[w.after] + (w.delay || 0)) spawnWave(i);
        } else if (G.t >= w.at) spawnWave(i);
      });
      if (S.convoy) updateConvoy(S);
      if (def.rescue) updateRescue(S, me);
      // wrogowie z fal bez rozkazu ruszają na cel
      var myBlds = G.bldsOf(me);
      var idleBy = {};
      G.ents.forEach(function (e) {
        if (e.kind !== 'unit' || e.dead || e.wave === undefined || e.order.type !== 'idle' || e.hold) return;
        (idleBy[e.wave] = idleBy[e.wave] || []).push(e);
      });
      Object.keys(idleBy).forEach(function (wi) {
        var t = waveTarget(def.waves[wi]);
        if (t) G.cmd.move(idleBy[wi], t.x, t.y, true);
      });
      // cele: kolejne pojawiają się po wykonaniu poprzednich (after); wykonany cel zostaje wykonany
      var obj = [];
      def.objectives.forEach(function (o, i) {
        var id = o.id || ('o' + i);
        o.id = id;
        if (o.after !== undefined && S.done[o.after] === undefined) return;
        var r = S.done[id] !== undefined ? { done: true, text: o.text, at: null } : evalObjective(o, S, P, me);
        if (r.done && S.done[id] === undefined) { S.done[id] = G.t; if (o.doneMsg) say(o.doneMsg); }
        r.id = id; r.optional = !!o.optional;
        obj.push(r);
      });
      if (def.limit) {
        var left = Math.max(0, Math.ceil(def.limit - G.t));
        obj.push({ id: 'limit', done: false, info: true, at: null,
          text: 'Czas na wykonanie: ' + Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2) });
      }
      S.obj = obj;
      var pending = def.objectives.some(function (o) { return !o.optional && S.done[o.id] === undefined; });
      if (!pending) {
        G.over = { win: true, reason: def.winText || 'Misja wykonana.', t: G.t };
      } else if (!myBlds.length && !def.noBaseOk) {
        G.over = { win: false, reason: 'Stracono wszystkie budynki.', t: G.t };
      } else if (def.noBaseOk && !myBlds.length && !G.unitsOf(me).length) {
        G.over = { win: false, reason: 'Oddział został rozbity.', t: G.t };
      } else if ((def.protect || []).some(function (pr) { return (pr.until === undefined || S.done[pr.until] === undefined) && tagCount(pr.tags) < pr.min; })) {
        G.over = { win: false, reason: def.protect.find(function (pr) { return (pr.until === undefined || S.done[pr.until] === undefined) && tagCount(pr.tags) < pr.min; }).text, t: G.t };
      } else if (S.convoy && def.convoy && S.convoy.n - S.convoy.lost < (def.convoy.need || 1)) {
        G.over = { win: false, reason: 'Konwój został rozbity.', t: G.t };
      } else if (def.limit && G.t >= def.limit) {
        G.over = { win: false, reason: 'Czas minął.', t: G.t };
      }
    }
    function mmss(t) { t = Math.max(0, Math.ceil(t)); var m = Math.floor(t / 60), s2 = t % 60; return m + ':' + (s2 < 10 ? '0' : '') + s2; }

    // Bezczynne jednostki stojące jedna na drugiej rozchodzą się powoli na boki (tylko na przejezdne pola).
    var sepT = 0;
    function separate() {
      var cells = new Map(), list = [];
      G.dyn.forEach(function (e) {
        if (e.kind !== 'unit' || e.dead) return;
        list.push(e);
        var k = Math.floor(e.x * 2) * 4096 + Math.floor(e.y * 2);
        var c = cells.get(k); if (c) c.push(e); else cells.set(k, [e]);
      });
      list.forEach(function (u) {
        if (u.order.type !== 'idle' || u.moving || u.building) return;
        var cx = Math.floor(u.x * 2), cy = Math.floor(u.y * 2), px = 0, py = 0, n = 0;
        for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) {
          var c = cells.get((cx + a) * 4096 + cy + b);
          if (!c) continue;
          for (var i = 0; i < c.length; i++) {
            var o = c[i]; if (o === u) continue;
            var dx = u.x - o.x, dy = u.y - o.y, d = Math.sqrt(dx * dx + dy * dy), min = 0.42;
            if (d >= min) continue;
            if (d < 1e-4) { dx = (u.id % 7) - 3 || 1; dy = (u.id % 5) - 2 || 1; d = Math.sqrt(dx * dx + dy * dy); }
            px += dx / d * (min - d); py += dy / d * (min - d); n++;
          }
        }
        if (!n) return;
        var nx = u.x + R.clamp(px * 0.5, -0.12, 0.12), ny = u.y + R.clamp(py * 0.5, -0.12, 0.12);
        if (passable(Math.floor(nx), Math.floor(ny))) { u.x = nx; u.y = ny; }
      });
    }

    G.step = function (dt) {
      if (G.over) { updateFx(dt); return; }
      G.t += dt;
      rebuildGrid();
      if (fieldQueue.length) runFields();
      stepNodes0 = R.pathNodes;
      var list = [];
      G.dyn.forEach(function (e) { list.push(e); });
      G.players.forEach(function (P) { if (P.ai) P.ai.update(dt); });
      list.forEach(function (e) { if (e.kind === 'bld' && !e.dead) updateBuilding(e, dt); });
      list.forEach(function (e) { if (e.kind === 'unit' && !e.dead) updateUnit(e, dt); });
      reap();
      sepT -= dt;
      if (sepT <= 0) { sepT = 0.25; separate(); }
      G.fogT -= dt;
      if (G.fogT <= 0) { G.fogT = 0.2; updateFog(); }
      if (G.scenario) checkMission(dt); else checkVictory();
      updateFx(dt);
    };
    function updateFx(dt) {
      for (var i = G.fx.length - 1; i >= 0; i--) {
        G.fx[i].t -= dt;
        if (G.fx[i].t <= 0) G.fx.splice(i, 1);
      }
    }

    // ---- rozkazy (wspólne dla gracza i AI) ----
    function giveOrder(u, o) { u.order = o; u.path = null; u.pathT = 0; }
    // Rozkłada jednostki na sąsiednie przejezdne kafelki wokół celu.
    function spread(x, y, n) {
      var si = Math.floor(x), sj = Math.floor(y);
      var seen = new Uint8Array(map.w * map.h), q = [], out = [];
      if (inb(si, sj)) { q.push(sj * map.w + si); seen[sj * map.w + si] = 1; }
      for (var h = 0; h < q.length && out.length < n; h++) {
        var c = q[h], ci = c % map.w, cj = (c - ci) / map.w;
        if (passable(ci, cj)) out.push({ x: ci + 0.5, y: cj + 0.5 });
        for (var d = 0; d < 8; d++) {
          var ni = ci + [1, -1, 0, 0, 1, 1, -1, -1][d], nj = cj + [0, 0, 1, -1, 1, -1, 1, -1][d];
          if (!inb(ni, nj)) continue;
          var nk = nj * map.w + ni;
          if (seen[nk] || R.TERRAIN_BLOCKS[map.terrain[nk]]) continue;
          seen[nk] = 1;
          q.push(nk);
        }
      }
      if (!out.length) out.push({ x: si + 0.5, y: sj + 0.5 });
      while (out.length < n) out.push(out[out.length - 1]);
      return out;
    }
    function alive(list) { return list.filter(function (e) { return e && !e.dead && !(e.def && e.def.scripted); }); }

    G.cmd.move = function (units, x, y, amove) {
      units = alive(units).filter(function (u) { return u.kind === 'unit'; });
      if (LONG) { x = R.clamp(x, 0.5, map.w - 0.5); y = R.clamp(y, 0.5, map.h - 0.5); }
      var spots = spread(x, y, units.length);
      units.forEach(function (u, k) {
        var o = amove ? { type: 'amove', x: spots[k].x, y: spots[k].y } : { type: 'move', x: spots[k].x, y: spots[k].y };
        if (LONG && Math.abs(x - u.x) + Math.abs(y - u.y) > 24) { o.gx = Math.floor(x) + 0.5; o.gy = Math.floor(y) + 0.5; }
        giveOrder(u, o);
        u.hold = false;
      });
    };
    G.cmd.attack = function (units, target) {
      alive(units).forEach(function (u) {
        if (u.kind !== 'unit' || !u.def.dmg || !hostile(target.owner, u.owner)) return;
        giveOrder(u, { type: 'attack', target: target.id, resume: null });
        u.hold = false;
      });
    };
    G.cmd.gather = function (units, res) {
      alive(units).forEach(function (u) {
        if (u.kind !== 'unit') return;
        if (u.def.role !== 'worker') { G.cmd.move([u], res.x, res.y, false); return; }
        giveOrder(u, { type: 'gather', phase: u.carryAmt > 0 ? 'toDrop' : 'toRes', res: res.id, kind: res.res, t: 0 });
        u.hold = false;
      });
    };
    G.cmd.returnCargo = function (units) {
      alive(units).forEach(function (u) {
        if (u.kind === 'unit' && u.carryAmt > 0) giveOrder(u, { type: 'gather', phase: 'toDrop', res: null, kind: u.carry, t: 0 });
      });
    };
    G.cmd.build = function (units, b) {
      alive(units).forEach(function (u) {
        if (u.kind !== 'unit' || u.def.role !== 'worker' || b.complete) return;
        giveOrder(u, { type: 'build', bld: b.id });
        u.hold = false;
      });
    };
    G.cmd.stop = function (units) {
      alive(units).forEach(function (u) { if (u.kind === 'unit') { giveOrder(u, { type: 'idle' }); u.hold = false; } });
    };
    G.cmd.hold = function (units) {
      alive(units).forEach(function (u) { if (u.kind === 'unit') { giveOrder(u, { type: 'idle' }); u.hold = true; } });
    };
    G.cmd.rally = function (buildings, x, y) {
      alive(buildings).forEach(function (b) { if (b.kind === 'bld') b.rally = { x: x, y: y }; });
    };

    // ---- budowa i produkcja (zwracają komunikat błędu albo null) ----
    // Sprawdza, czy budynek można zacząć (bez zmian w stanie). Zwraca komunikat błędu albo null.
    G.checkBuild = function (owner, type, tx, ty, strict) {
      var P = G.players[owner], d = R.BUILDINGS[type];
      if (d.only && d.only !== P.faction) return 'Ten budynek jest dostępny tylko dla Kozaków.';
      for (var r = 0; r < d.requires.length; r++) {
        if (!hasDone(owner, d.requires[r])) return 'Wymaga: ' + bname(owner, d.requires[r]) + '.';
      }
      if (!canPlace(type, tx, ty, !!strict)) return 'Nie można tu postawić budynku.';
      if (!canAfford(P, d.cost)) return 'Brak surowców.';
      return null;
    };
    G.place = function (owner, type, tx, ty, workers, strict) {
      var err = G.checkBuild(owner, type, tx, ty, strict);
      if (err) return { err: err };
      var d = R.BUILDINGS[type];
      moneyMove(G.players[owner], d.cost, -1);
      var b = createBuilding(owner, type, tx, ty, false);
      G.cmd.build(workers || [], b);
      return { bld: b };
    };
    G.canPlace = canPlace;
    G.findSpot = function (type, cx, cy, maxR) {
      for (var r = 2; r <= maxR; r++) {
        for (var dy = -r; dy <= r; dy++) {
          for (var dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            var tx = Math.floor(cx) + dx, ty = Math.floor(cy) + dy;
            if (canPlace(type, tx, ty, true)) return { x: tx, y: ty };
          }
        }
      }
      return null;
    };
    G.trainUnit = function (b, slot) {
      if (!b || b.dead || !b.complete) return 'Budynek nie jest gotowy.';
      var P = G.players[b.owner];
      var def = R.UNIT[P.faction + '.' + slot];
      if (!def) return 'Ta frakcja nie ma takiej jednostki.';
      if (def.trainer !== b.type) return 'Ten budynek nie szkoli tej jednostki.';
      if (b.queue.length >= R.MAX_QUEUE) return 'Kolejka jest pełna.';
      if (!canAfford(P, def.cost)) return 'Brak surowców.';
      if (supplyUsed(b.owner) + def.supply > supplyCap(b.owner)) return 'Brak miejsca na ludność. Zbuduj chatę.';
      moneyMove(P, def.cost, -1);
      b.queue.push({ unit: def.id, left: def.time, total: def.time, cost: def.cost, supply: def.supply });
      return null;
    };
    G.research = function (b, techId) {
      if (!b || b.dead || !b.complete || b.type !== 'forge') return 'Potrzebna ukończona kuźnia.';
      var P = G.players[b.owner], tech = R.TECHS[techId];
      if (!tech) return 'Nieznana technologia.';
      if (P.upgrades[techId]) return 'Już zbadane.';
      var queued = false;
      G.ents.forEach(function (e) {
        if (e.kind === 'bld' && e.owner === b.owner) e.queue.forEach(function (q) { if (q.tech === techId) queued = true; });
      });
      if (queued) return 'Już w toku.';
      if (b.queue.length >= R.MAX_QUEUE) return 'Kolejka jest pełna.';
      if (!canAfford(P, tech.cost)) return 'Brak surowców.';
      moneyMove(P, tech.cost, -1);
      b.queue.push({ tech: techId, left: tech.time, total: tech.time, cost: tech.cost });
      return null;
    };
    G.cancelLast = function (b) {
      if (!b || !b.queue.length) return null;
      var q = b.queue.pop();
      moneyMove(G.players[b.owner], q.cost, 1);
      return q;
    };

    // ---- zapytania ----
    G.unitsOf = function (owner) {
      var out = [];
      G.dyn.forEach(function (e) { if (e.kind === 'unit' && e.owner === owner && !e.dead) out.push(e); });
      return out;
    };
    G.bldsOf = function (owner) {
      var out = [];
      G.dyn.forEach(function (e) { if (e.kind === 'bld' && e.owner === owner && !e.dead) out.push(e); });
      return out;
    };
    G.supplyCap = supplyCap;
    G.supplyUsed = supplyUsed;
    G.bname = bname;
    G.enemyOf = function (owner) {
      for (var i = 0; i < G.players.length; i++) {
        if (hostile(i, owner) && G.players[i].hadBase && !G.players[i].defeated) return i;
      }
      return -1;
    };
    G.nearestEnemyUnit = function (owner, x, y, r) {
      var best = null, bd = r;
      function test(e) {
        if (e.kind !== 'unit' || e.dead || !hostile(e.owner, owner)) return;
        var d = Math.hypot(e.x - x, e.y - y);
        if (d < bd || (d === bd && best && e.id < best.id)) { bd = d; best = e; }
      }
      if (r < 40) nearDyn(x - r - 1, y - r - 1, x + r + 1, y + r + 1, test); else G.dyn.forEach(test);
      return best;
    };
    G.visible = function (e) {
      if (G.me < 0 || e.owner === G.me || G.fogOff) return true;
      var i = R.clamp(Math.floor(e.x), 0, map.w - 1), j = R.clamp(Math.floor(e.y), 0, map.h - 1);
      var f = map.fog[j * map.w + i];
      return e.kind === 'unit' ? f === 2 : f >= 1;
    };
    G.applyDamage = applyDamage;     // publiczne: testy i skrypty misji
    G.spawn = function (owner, defId, x, y) { return createUnit(owner, defId, x, y); };
    G.objectives = function () { return G.scenario ? G.scenario.obj : []; };
    G.stamp = stamp;
    G.updateFog = updateFog;

    // Misja (budynki, wojska, konwój) i przeciwnicy komputerowi — po zdefiniowaniu całego API symulacji.
    if (G.scenario) setupScenario(G.scenario.def);
    G.players.forEach(function (P, i) {
      var pc = cfg.players[i];
      if (P.hadBase && !pc.human && pc.ai !== false) P.ai = R.createAI(G, i, P.level, { stance: pc.stance, firstAttack: pc.firstAttack, big: LONG && !G.scenario });
    });

    // Startowa mgła i pierwszy przebieg.
    updateFog();
    return G;
  };
})(RZ);
