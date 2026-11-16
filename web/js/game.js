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
    var mapDef = R.MAP_BY_ID[cfg.map] || R.MAPS[0];
    var map = R.createMap(mapDef);
    var G = {
      cfg: cfg, map: map, mapDef: mapDef, t: 0, nextId: 1, ents: new Map(),
      players: [], me: -1, log: [], fx: [], over: null, fogT: 0,
      scenario: cfg.mission ? { def: cfg.mission, raidSpawned: false, obj: [] } : null,
      rand: R.rng(cfg.seed || 1234), cmd: {}
    };

    function addEnt(e) { e.id = G.nextId++; G.ents.set(e.id, e); return e; }
    function inb(i, j) { return i >= 0 && j >= 0 && i < map.w && j < map.h; }
    function stamp(e, val) {
      for (var j = e.ty; j < e.ty + e.size; j++) {
        for (var i = e.tx; i < e.tx + e.size; i++) {
          if (inb(i, j)) map.occ[j * map.w + i] = val ? e.id : 0;
        }
      }
    }
    function passable(i, j) { return R.passable(map, i, j); }

    function createUnit(owner, defId, x, y) {
      var d = R.UNIT[defId];
      return addEnt({
        kind: 'unit', def: d, type: defId, owner: owner, x: x, y: y, hp: d.hp, maxHp: d.hp,
        cd: 0, order: { type: 'idle' }, path: null, pathT: 0, scanT: 0,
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
      if (e.kind !== 'unit') stamp(e, false);
    }

    // Liczba jednostek blisko punktu (do rozsuwania wyjść).
    function crowd(x, y) {
      var c = 0;
      G.ents.forEach(function (e) {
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
      G.ents.forEach(function (e) {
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
      G.ents.forEach(function (e) {
        if (!found && e.kind === 'bld' && e.owner === owner && e.type === type && e.complete && !e.dead) found = true;
      });
      return found;
    }

    function supplyCap(owner) {
      var c = 0;
      G.ents.forEach(function (e) {
        if (e.kind === 'bld' && e.owner === owner && e.complete && !e.dead) c += e.def.supply || 0;
      });
      return c;
    }
    function supplyUsed(owner) {
      var u = 0;
      G.ents.forEach(function (e) {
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
        idx: i, faction: pc.faction, name: pc.name || F.name, color: F.color, trim: F.trim,
        human: !!pc.human, level: pc.level || 'normal', hadBase: pc.base !== false,
        res: Object.assign({}, cfg.start || R.START_RES), upgrades: {},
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
    G.players.forEach(function (P, i) {
      var pc = cfg.players[i];
      if (P.hadBase && !pc.human && pc.ai !== false) P.ai = R.createAI(G, i, P.level);
    });

    // ---- ekonomia i produkcja ----
    function findDropsite(u) {
      var best = null, bd = Infinity, s = rectOf(u);
      G.ents.forEach(function (e) {
        if (e.kind !== 'bld' || e.dead || !e.complete || e.owner !== u.owner) return;
        if (!(e.def.drop || []).includes(u.carry)) return;
        var g = gap(s, rectOf(e));
        if (g < bd) { bd = g; best = e; }
      });
      return best;
    }
    G.nearestRes = function (kind, x, y, maxD) {
      var best = null, bd = maxD;
      G.ents.forEach(function (e) {
        if (e.kind !== 'res' || e.dead || e.res !== kind || e.amount <= 0) return;
        var d = Math.hypot(e.x - x, e.y - y);
        if (d < bd) { bd = d; best = e; }
      });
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
      G.ents.forEach(function (e) {
        if (e.dead || e.owner < 0 || e.owner === src.owner || (e.kind !== 'unit' && e.kind !== 'bld')) return;
        var g = gap(s, rectOf(e));
        if (g > range) return;
        var score = g + (e.kind === 'bld' ? 50 : 0);
        if (score < bestScore) { bestScore = score; best = e; }
      });
      return best;
    }

    // ---- ruch ----
    function followPath(u, dt) {
      var p = u.path;
      if (!p || !p.length) return;
      var sp = u.def.speed * dt;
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
    function approach(u, rect, thr, dt) {
      if (gap(bodyAt(u.x, u.y), rect) <= thr) { u.path = null; return 'in'; }
      if (!u.path || u.pathT <= 0) {
        var c = centerOf(rect);
        var p = R.findPath(map, Math.floor(u.x), Math.floor(u.y), function (i, j) {
          return passable(i, j) && gap(bodyAt(i + 0.5, j + 0.5), rect) <= thr;
        }, c.x, c.y, 4000);
        if (!p) { u.path = null; u.pathT = 1.0; return 'blocked'; }
        if (!p.length) p.push({ x: c.x, y: c.y });
        u.path = p;
        u.pathT = 0.5;
      }
      followPath(u, dt);
      return 'moving';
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
        var st = approach(u, rectOf(r), 1.1, dt);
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
        var st2 = approach(u, rectOf(dp), 1.1, dt);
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
        if (approach(u, rectOf(b), 1.1, dt) === 'blocked') u.order = { type: 'idle' };
      }
    }
    function updateUnit(u, dt) {
      var d = u.def;
      u.cd = Math.max(0, u.cd - dt);
      u.pathT = Math.max(0, u.pathT - dt);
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
            u.order = { type: 'attack', target: found.id, resume: o.type === 'amove' ? { x: o.x, y: o.y } : null };
            u.path = null;
            o = u.order;
          }
        }
      }
      if (o.type === 'move' || o.type === 'amove') {
        var st = approach(u, pointAt(o.x, o.y), 0.05, dt);
        if (st !== 'moving') u.order = { type: 'idle' };
      } else if (o.type === 'attack') {
        var t = G.ents.get(o.target);
        if (!t || t.dead) {
          u.order = o.resume ? { type: 'amove', x: o.resume.x, y: o.resume.y } : { type: 'idle' };
          u.path = null;
        } else {
          var rect = rectOf(t);
          if (gap(bodyAt(u.x, u.y), rect) <= d.range + 0.1) {
            u.path = null;
            if (u.cd <= 0) strike(u, t);
          } else if (approach(u, rect, d.range + 0.1, dt) === 'blocked') {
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
      G.ents.forEach(function (e) { if (e.dead) dead.push(e); });
      dead.forEach(removeEnt);
    }
    function updateFog() {
      if (G.me < 0) return;
      var fog = map.fog;
      for (var k = 0; k < fog.length; k++) if (fog[k] === 2) fog[k] = 1;
      G.ents.forEach(function (e) {
        if (e.owner !== G.me || e.dead || e.kind === 'res') return;
        var r = e.kind === 'bld' && !e.complete ? 3 : e.def.sight;
        var cx = e.x, cy = e.y;
        for (var j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++) {
          for (var i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
            if (!inb(i, j)) continue;
            var dx = i + 0.5 - cx, dy = j + 0.5 - cy;
            if (dx * dx + dy * dy <= r * r) fog[j * map.w + i] = 2;
          }
        }
      });
    }
    // Gracz przegrywa, gdy traci wszystkie budynki. Partia kończy się, gdy zostaje jeden żywy gracz z bazą.
    function checkVictory() {
      if (G.over) return;
      var counts = G.players.map(function () { return 0; });
      G.ents.forEach(function (e) { if (e.kind === 'bld' && !e.dead) counts[e.owner]++; });
      G.players.forEach(function (P, i) {
        if (!P.defeated && P.hadBase && counts[i] === 0) P.defeated = true;
      });
      var withBase = G.players.filter(function (P) { return P.hadBase; });
      var alive = withBase.filter(function (P) { return !P.defeated; });
      var humanLost = withBase.some(function (P) { return P.human && P.defeated; });
      if (humanLost) {
        G.over = { win: false, winner: alive.length ? alive[0].idx : -1, reason: 'Utracono wszystkie budynki.', t: G.t };
      } else if (alive.length <= 1 && withBase.length >= 2) {
        var w = alive[0] || null;
        G.over = { win: !!(w && w.human), winner: w ? w.idx : -1, reason: w ? (w.human ? 'Wróg pokonany.' : 'Zwycięstwo przeciwnika.') : 'Remis.', t: G.t };
      }
    }

    // Misja 1: scenariusz z napadem i listą celów.
    function spawnRaid() {
      var S = G.scenario, def = S.def;
      S.raidSpawned = true;
      var slots = ['infantry', 'ranged', 'cavalry'];
      var raidP = G.players[1];
      for (var k = 0; k < def.raidSize; k++) {
        var sp = spawnPoint(pointAt(G.map.w - 5, 4));
        createUnit(1, raidP.faction + '.' + slots[k % 3], sp.x, sp.y);
      }
      G.log.push({ t: G.t, owner: 0, text: 'Najemnicy zbliżają się do osady!' });
    }
    function countDone(owner, type) {
      var n = 0;
      G.ents.forEach(function (e) { if (e.kind === 'bld' && e.owner === owner && e.type === type && e.complete && !e.dead) n++; });
      return n;
    }
    function checkMission() {
      var S = G.scenario, def = S.def, P = G.players[0];
      if (G.over) return;
      if (!S.raidSpawned && G.t >= def.raidAt) spawnRaid();
      var raiders = [], myBlds = [];
      G.ents.forEach(function (e) {
        if (e.dead) return;
        if (e.kind === 'unit' && e.owner === 1) raiders.push(e);
        if (e.kind === 'bld' && e.owner === 0) myBlds.push(e);
      });
      // Najemnicy bez rozkazu ruszają na osadę.
      if (myBlds.length) {
        var target = myBlds.find(function (b) { return b.type === 'hall'; }) || myBlds[0];
        var idle = raiders.filter(function (u) { return u.order.type === 'idle'; });
        if (idle.length) G.cmd.move(idle, target.x, target.y, true);
      }
      S.obj = [
        { text: 'Odbuduj folwark', done: countDone(0, 'farm') > 0 },
        { text: 'Zbuduj koszary', done: countDone(0, 'barracks') > 0 },
        { text: 'Wyszkol ' + def.raidNeed + ' żołnierzy', done: P.stats.army >= def.raidNeed },
        { text: 'Odeprzyj napad najemników', done: S.raidSpawned && raiders.length === 0 }
      ];
      if (S.obj.every(function (o) { return o.done; })) {
        G.over = { win: true, reason: 'Napad odparty. Misja wykonana.', t: G.t };
      } else if (!myBlds.length) {
        G.over = { win: false, reason: 'Stracono wszystkie budynki.', t: G.t };
      }
    }

    G.step = function (dt) {
      if (G.over) { updateFx(dt); return; }
      G.t += dt;
      var list = [];
      G.ents.forEach(function (e) { list.push(e); });
      G.players.forEach(function (P) { if (P.ai) P.ai.update(dt); });
      list.forEach(function (e) { if (e.kind === 'bld' && !e.dead) updateBuilding(e, dt); });
      list.forEach(function (e) { if (e.kind === 'unit' && !e.dead) updateUnit(e, dt); });
      reap();
      G.fogT -= dt;
      if (G.fogT <= 0) { G.fogT = 0.2; updateFog(); }
      if (G.scenario) checkMission(); else checkVictory();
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
    function alive(list) { return list.filter(function (e) { return e && !e.dead; }); }

    G.cmd.move = function (units, x, y, amove) {
      units = alive(units).filter(function (u) { return u.kind === 'unit'; });
      var spots = spread(x, y, units.length);
      units.forEach(function (u, k) {
        giveOrder(u, amove ? { type: 'amove', x: spots[k].x, y: spots[k].y } : { type: 'move', x: spots[k].x, y: spots[k].y });
        u.hold = false;
      });
    };
    G.cmd.attack = function (units, target) {
      alive(units).forEach(function (u) {
        if (u.kind !== 'unit' || !u.def.dmg || target.owner === u.owner) return;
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
      G.ents.forEach(function (e) { if (e.kind === 'unit' && e.owner === owner && !e.dead) out.push(e); });
      return out;
    };
    G.bldsOf = function (owner) {
      var out = [];
      G.ents.forEach(function (e) { if (e.kind === 'bld' && e.owner === owner && !e.dead) out.push(e); });
      return out;
    };
    G.supplyCap = supplyCap;
    G.supplyUsed = supplyUsed;
    G.bname = bname;
    G.enemyOf = function (owner) {
      for (var i = 0; i < G.players.length; i++) {
        if (i !== owner && G.players[i].hadBase && !G.players[i].defeated) return i;
      }
      return -1;
    };
    G.nearestEnemyUnit = function (owner, x, y, r) {
      var best = null, bd = r;
      G.ents.forEach(function (e) {
        if (e.kind !== 'unit' || e.dead || e.owner === owner || e.owner < 0) return;
        var d = Math.hypot(e.x - x, e.y - y);
        if (d < bd) { bd = d; best = e; }
      });
      return best;
    };
    G.visible = function (e) {
      if (G.me < 0 || e.owner === G.me) return true;
      var i = R.clamp(Math.floor(e.x), 0, map.w - 1), j = R.clamp(Math.floor(e.y), 0, map.h - 1);
      var f = map.fog[j * map.w + i];
      return e.kind === 'unit' ? f === 2 : f >= 1;
    };
    G.applyDamage = applyDamage;     // publiczne: testy i skrypty misji
    G.spawn = function (owner, defId, x, y) { return createUnit(owner, defId, x, y); };
    G.objectives = function () { return G.scenario ? G.scenario.obj : []; };
    G.stamp = stamp;
    G.updateFog = updateFog;

    // Startowa mgła i pierwszy przebieg.
    updateFog();
    return G;
  };
})(RZ);
