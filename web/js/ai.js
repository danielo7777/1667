/* RZ — przeciwnik komputerowy. Korzysta wyłącznie z publicznego API symulacji (G.cmd, G.place, G.trainUnit…),
 * dzięki czemu każdy błąd w rozkazach dotyka też gracza. Bez zaglądania w ukryte stany (mgła wojny nie dotyczy AI). */
(function (R) {
  'use strict';

  var LEVEL = {
    easy:   { think: 2.2, workers: 7,  attack: 10, hardMode: false, towers: 1 },
    normal: { think: 1.4, workers: 10, attack: 8,  hardMode: false, towers: 1 },
    hard:   { think: 0.9, workers: 13, attack: 6,  hardMode: true,  towers: 3 }
  };

  R.createAI = function (G, owner, level, opts) {
    opts = opts || {};
    var L = LEVEL[level] || LEVEL.normal;
    var P = G.players[owner];
    var F = R.FACTIONS[P.faction];
    var timer = 1.0 + G.rand() * 0.5;
    var attacking = false;
    // ---- duże mapy (opts.big): stan zwiadu, ekspansji, patroli i natarć ----
    var BIG = !!opts.big, think = 0;
    var known = new Map();                 // id -> {x, y, owner, type}: budynki wroga, które ktoś z naszych widział
    var explored = null, EC = 8, ECW = 0, ECH = 0;
    var scout = null, scoutGoal = null, patrol = [], attack = null, nAttacks = 0, lastExpand = -999, towersAt = {};
    var sizeF = Math.min(1.6, Math.max(1, Math.sqrt(G.map.w * G.map.h / (R.MAP_BASE_AREA || 2080)) / 2));
    var firstBig = ({ easy: 900, normal: 660, hard: 480 }[level] || 660) * sizeF, saving = false;
    if (BIG) {
      ECW = Math.ceil(G.map.w / EC); ECH = Math.ceil(G.map.h / EC); explored = new Uint8Array(ECW * ECH);
      timer += owner * 0.17;               // AI rozłożone w czasie, żeby nie myśleć w tej samej klatce
    }

    function slotDef(slot) { return R.UNIT[P.faction + '.' + slot]; }
    function hasSlot(slot) { return !!slotDef(slot); }
    function countType(blds, type) { return blds.filter(function (b) { return b.type === type; }).length; }
    function doneOf(blds, type) { return blds.some(function (b) { return b.type === type && b.complete; }); }

    // Plan budowy: pierwszy pasujący punkt wygrywa; kolejne decyzje rozwiązują kolejne braki.
    function planBuild(blds, workers) {
      var cap = G.supplyCap(owner), used = G.supplyUsed(owner);
      var nW = workers.length, t = G.t;
      var want = null;
      var maxHouse = BIG ? 45 : 12, maxFarm = BIG ? 9 : 4;
      if (nW >= 4 && countType(blds, 'lumber') < 1) want = 'lumber';
      else if (cap - used <= (BIG ? 6 : 4) && countType(blds, 'house') < maxHouse && (!P.popLimit || cap < P.popLimit)) want = 'house';
      else if (countType(blds, 'farm') < Math.min(maxFarm, 1 + Math.floor(nW / 4)) && (P.res.food < (BIG ? 10 : 6) || countType(blds, 'farm') < 1)) want = 'farm';
      else if (nW >= 6 && countType(blds, 'barracks') < 1) want = 'barracks';
      else if (doneOf(blds, 'barracks') && countType(blds, 'stable') < 1 && t > 150 && hasSlot('cavalry')) want = 'stable';
      else if (doneOf(blds, 'barracks') && countType(blds, 'forge') < 1 && t > 200) want = 'forge';
      else if (doneOf(blds, 'barracks') && countType(blds, 'workshop') < 1 && t > 260 && hasSlot('artillery')) want = 'workshop';
      else if (doneOf(blds, 'barracks') && L.hardMode && countType(blds, 'barracks') < 2 && t > 240) want = 'barracks';
      else if (doneOf(blds, 'barracks') && F.eliteBuilding === 'tabor' && countType(blds, 'tabor') < 1 && t > 300) want = 'tabor';
      else if (doneOf(blds, 'barracks') && F.eliteBuilding !== 'tabor' && countType(blds, 'tower') < L.towers && t > 330) want = 'tower';
      else if (BIG && doneOf(blds, 'barracks') && countType(blds, 'barracks') < (L.hardMode ? 4 : 3) && t > 420 && P.res.wood > 300) want = 'barracks';
      else if (BIG && doneOf(blds, 'stable') && countType(blds, 'stable') < 2 && t > 600 && P.res.gold > 300) want = 'stable';
      if (!want) return;
      if (saving && want !== 'house' && want !== 'farm') return;
      var hall = blds.find(function (b) { return b.type === 'hall'; });
      if (!hall) return;
      var spot = G.findSpot(want, hall.x, hall.y, 14);
      if (!spot) return;
      var builder = workers.find(function (u) { return u.order.type === 'idle'; }) || workers.find(function (u) { return u.order.type === 'gather'; });
      G.place(owner, want, spot.x, spot.y, builder ? [builder] : [], true);
    }

    // Porzucone budowy (budowniczy zginął, uciekł albo nie znalazł drogi): wysyłamy najbliższego pracownika.
    function resumeBuilds(blds, workers) {
      blds.forEach(function (b) {
        if (b.complete) return;
        var busy = workers.some(function (u) { return u.order.type === 'build' && u.order.bld === b.id; });
        if (busy) return;
        var free = workers.filter(function (u) { return u.order.type === 'idle' || u.order.type === 'gather'; });
        if (!free.length) return;
        var best = free.reduce(function (a, u) { return Math.hypot(u.x - b.x, u.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? u : a; });
        G.cmd.build([best], b);
      });
    }
    // Złoto jest potrzebne do wojska: gdy drewna jest dużo więcej, część drwali przechodzi do kopalni.
    function balanceGather(workers) {
      if (P.res.wood < 400 || P.res.wood < P.res.gold * 3) return;
      var lumberjacks = workers.filter(function (u) { return u.order.type === 'gather' && u.order.kind === 'wood' && u.carryAmt === 0; });
      var miners = workers.filter(function (u) { return u.order.type === 'gather' && u.order.kind === 'gold'; });
      if (lumberjacks.length <= 2 || miners.length >= lumberjacks.length * 2) return;
      var u = lumberjacks[0], r = G.nearestRes('gold', u.x, u.y, 60);
      if (r) G.cmd.gather([u], r);
    }

    function gatherIdle(workers) {
      var kind = P.res.gold <= P.res.wood ? 'gold' : 'wood';
      workers.forEach(function (u) {
        if (u.order.type !== 'idle' || u.hold) return;
        var r = G.nearestRes(kind, u.x, u.y, 60) || G.nearestRes(kind === 'gold' ? 'wood' : 'gold', u.x, u.y, 60);
        if (r) G.cmd.gather([u], r);
      });
    }

    function research(blds) {
      var forge = blds.find(function (b) { return b.type === 'forge' && b.complete; });
      if (!forge) return;
      var order = ['ostrza', 'proch', 'pancerz'];
      for (var i = 0; i < order.length; i++) {
        if (P.upgrades[order[i]]) continue;
        if (G.research(forge, order[i]) === null) return;
      }
    }

    function train(blds, army) {
      if (saving && (P.res.wood < R.BUILDINGS.hall.cost.wood + 60 || P.res.gold < R.BUILDINGS.hall.cost.gold + 20)) return;
      var nRanged = army.filter(function (u) { return u.def.role === 'ranged'; }).length;
      var nInf = army.filter(function (u) { return u.def.role === 'infantry'; }).length;
      blds.forEach(function (b) {
        if (!b.complete || b.queue.length >= 2) return;
        if (b.type === 'barracks') {
          var slot = (nRanged < nInf * 0.6 && hasSlot('ranged')) ? 'ranged' : 'infantry';
          if (L.hardMode && hasSlot('elite') && slotDef('elite').trainer === 'barracks' && army.length > 6 && G.rand() < 0.3) slot = 'elite';
          if (G.trainUnit(b, slot) === null) { if (slot === 'ranged') nRanged++; else nInf++; }
        } else if (b.type === 'stable') {
          var cav = (hasSlot('elite') && slotDef('elite').trainer === 'stable' && G.t > 300 && G.rand() < 0.4) ? 'elite' : 'cavalry';
          G.trainUnit(b, cav);
        } else if (b.type === 'workshop') {
          if (army.length >= 6 && army.filter(function (u) { return u.def.role === 'artillery'; }).length < 4) G.trainUnit(b, 'artillery');
        }
      });
    }

    // Wojsko: obrona bazy, zbiórka, a gdy armia jest dość liczna — natarcie na najbliższy budynek wroga.
    function command(blds, army, hall) {
      var hx = hall.x, hy = hall.y;
      var rally = { x: hx + (G.map.w / 2 - hx) * 0.12, y: hy + (G.map.h / 2 - hy) * 0.12 };
      var threat = G.nearestEnemyUnit(owner, hx, hy, 12);
      var idle = army.filter(function (u) { return u.order.type === 'idle' || u.order.type === 'amove'; });
      if (threat) {
        var onThreat = idle.filter(function (u) { return u.order.type === 'idle'; });
        if (onThreat.length) G.cmd.move(onThreat, threat.x, threat.y, true);
        return;
      }
      if (attacking && army.length < 3) attacking = false;
      if (!attacking && army.length >= (opts.attackSize || L.attack) && opts.stance !== 'defend' && G.t >= (opts.firstAttack || 0)) attacking = true;
      if (!attacking) {
        var far = idle.filter(function (u) { return Math.hypot(u.x - rally.x, u.y - rally.y) > 3; });
        if (far.length) G.cmd.move(far, rally.x, rally.y, false);
        return;
      }
      var enemy = G.enemyOf(owner);
      if (enemy < 0) return;
      var targets = G.bldsOf(enemy);
      if (!targets.length) return;
      var ref = army.length ? army[0] : hall;
      var tgt = targets.find(function (b) { return b.type === 'hall'; }) || targets.reduce(function (best, b) {
        return (!best || Math.hypot(b.x - ref.x, b.y - ref.y) < Math.hypot(best.x - ref.x, best.y - ref.y)) ? b : best;
      }, null);
      var ready = idle.filter(function (u) { return u.order.type === 'idle'; });
      if (ready.length) G.cmd.move(ready, tgt.x, tgt.y, true);
    }

    function decide() {
      if (G.over) return;
      var blds = G.bldsOf(owner);
      var units = G.unitsOf(owner);
      var hall = blds.find(function (b) { return b.type === 'hall'; });
      if (!hall) return;
      var workers = units.filter(function (u) { return u.def.role === 'worker'; });
      var army = units.filter(function (u) { return u.def.role !== 'worker' && !u.def.scripted && u.wave === undefined; });

      var halls = blds.filter(function (b) { return b.type === 'hall' && b.complete; });
      var wantW = BIG ? Math.round(L.workers * 1.6) + 7 * Math.max(0, halls.length - 1) : L.workers;
      if (workers.length < wantW) {
        var hq = BIG ? halls.filter(function (b) { return b.queue.length < 2; })[0] : (hall.complete && hall.queue.length < 2 ? hall : null);
        if (hq) G.trainUnit(hq, 'worker');
      }
      if (blds.filter(function (b) { return !b.complete; }).length < 2) planBuild(blds, workers);
      resumeBuilds(blds, workers);
      gatherIdle(workers);
      balanceGather(workers);
      research(blds);
      train(blds, army);
      if (BIG) {
        think++;
        senseEnemies(blds, units);
        saving = wantExpand(blds, halls);
        expand(blds, workers, halls);
        chokeTowers(blds, workers, hall);
        if (hall.complete && opts.army !== false) bigCommand(blds, army, hall, halls);
        return;
      }
      if (hall.complete && opts.army !== false) command(blds, army, hall);
    }

    // ===== duże mapy =====
    function enemies() {
      var out = [];
      for (var i = 0; i < G.players.length; i++) if (G.hostile(owner, i) && G.players[i].hadBase && !G.players[i].defeated) out.push(i);
      return out;
    }
    // Zwiad: komórki 8x8 kafelków odkryte przez nasze jednostki; budynki wroga zapamiętane, gdy ktoś je zobaczył.
    function senseEnemies(blds, units) {
      var mine = units.concat(blds), i;
      mine.forEach(function (e) {
        var r = (e.def.sight || 6) + 2, c0 = Math.max(0, Math.floor((e.x - r) / EC)), c1 = Math.min(ECW - 1, Math.floor((e.x + r) / EC));
        var r0 = Math.max(0, Math.floor((e.y - r) / EC)), r1 = Math.min(ECH - 1, Math.floor((e.y + r) / EC));
        for (var rr = r0; rr <= r1; rr++) for (var cc = c0; cc <= c1; cc++) explored[rr * ECW + cc] = 1;
      });
      if (think % 2 !== 0) return;
      var ens = enemies();
      known.forEach(function (k, id) { var b = G.ents.get(id); if (!b || b.dead) known.delete(id); });
      ens.forEach(function (en) {
        G.bldsOf(en).forEach(function (b) {
          if (known.has(b.id)) return;
          for (i = 0; i < mine.length; i++) {
            var e = mine[i], r = (e.def.sight || 6) + b.size / 2 + 1;
            if (Math.abs(e.x - b.x) < r && Math.abs(e.y - b.y) < r && Math.hypot(e.x - b.x, e.y - b.y) < r) { known.set(b.id, { x: b.x, y: b.y, owner: b.owner, type: b.type }); break; }
          }
        });
      });
    }
    function unexploredNear(x, y) {
      var best = null, bd = 1e9;
      for (var k = 0; k < explored.length; k++) {
        if (explored[k]) continue;
        var cx = Math.min(G.map.w - 1.5, (k % ECW + 0.5) * EC), cy = Math.min(G.map.h - 1.5, (Math.floor(k / ECW) + 0.5) * EC), d = Math.hypot(cx - x, cy - y) + G.rand() * 20;
        if (d < bd) { bd = d; best = { x: cx, y: cy }; }
      }
      return best;
    }
    // Czy pora na kolejną osadę (wtedy AI odkłada drewno i złoto zamiast szkolić wojsko).
    function wantExpand(blds, halls) {
      var t = G.t, maxHalls = 1 + Math.floor((t - 180) / (L.hardMode ? 300 : (level === 'easy' ? 600 : 420)));
      if (t < (L.hardMode ? 240 : 330) || t - lastExpand < 100 || halls.length >= Math.min(maxHalls, L.hardMode ? 6 : 5)) return false;
      if (blds.some(function (b) { return b.type === 'hall' && !b.complete; })) return false;
      return true;
    }
    // Kolejna osada: najbliższe nieużywane złoże z dala od wrogów.
    function expand(blds, workers, halls) {
      if (!saving) return;
      var t = G.t, cost = R.BUILDINGS.hall.cost;
      if (P.res.wood < cost.wood + 50 || P.res.gold < cost.gold) return;
      var main = halls[0] || blds[0], best = null, bd = 1e9, ens = enemies();
      G.map.mines.forEach(function (mn) {
        var cx = mn.x + 1, cy = mn.y + 1, r = G.nearestRes('gold', cx, cy, 2);
        if (!r || r.amount < 2500) return;
        if (blds.some(function (b) { return b.type === 'hall' && Math.hypot(b.x - cx, b.y - cy) < 16; })) return;
        var danger = false;
        known.forEach(function (k) { if (Math.hypot(k.x - cx, k.y - cy) < 24) danger = true; });
        ens.forEach(function (en) { var s = G.map.starts[en]; if (s && Math.hypot(s.x + 2 - cx, s.y + 2 - cy) < 26) danger = true; });
        if (danger) return;
        var d = Math.hypot(cx - main.x, cy - main.y);
        if (d > 18 && d < bd) { bd = d; best = { x: cx, y: cy }; }
      });
      if (!best) return;
      var spot = null;
      for (var a = 0; a < 8 && !spot; a++) { var ang = a * Math.PI / 4; spot = G.findSpot('hall', best.x + Math.cos(ang) * 5 - 2, best.y + Math.sin(ang) * 5 - 2, 5); }
      if (!spot) return;
      var crew = workers.filter(function (u) { return u.order.type === 'gather' && u.carryAmt === 0; }).sort(function (a2, b2) { return Math.hypot(a2.x - best.x, a2.y - best.y) - Math.hypot(b2.x - best.x, b2.y - best.y); }).slice(0, 3);
      var res = G.place(owner, 'hall', spot.x, spot.y, crew, true);
      if (res && res.bld) { lastExpand = t; res.bld.aiMine = best; }
    }
    // Wieże przy przeprawach i przełęczach bliższych naszej osadzie niż wrogom.
    function chokeTowers(blds, workers, hall) {
      if (think % 5 !== 0 || G.t < 480 || !G.map.chokes || !doneOf(blds, 'barracks')) return;
      var lim = L.hardMode ? 3 : (L.towers ? 1 : 0), have = Object.keys(towersAt).length;
      if (have >= lim || P.res.wood < 200 || P.res.gold < 120) return;
      var ens = enemies(), best = null, bd = 1e9;
      G.map.chokes.forEach(function (c, i) {
        if (towersAt[i]) return;
        var dMe = Math.hypot(c.x - hall.x, c.y - hall.y);
        if (dMe > 40) return;
        var closer = ens.every(function (en) { var s = G.map.starts[en]; return !s || Math.hypot(s.x + 2 - c.x, s.y + 2 - c.y) > dMe * 1.15; });
        if (closer && dMe < bd) { bd = dMe; best = i; }
      });
      if (best === null) return;
      var c = G.map.chokes[best], type = F.eliteBuilding === 'tabor' ? 'tabor' : 'tower', spot = G.findSpot(type, c.x - 1, c.y - 1, 6);
      if (!spot) { towersAt[best] = -1; return; }
      var bld = workers.filter(function (u) { return u.order.type === 'gather' && u.carryAmt === 0; })[0];
      var r = G.place(owner, type, spot.x, spot.y, bld ? [bld] : [], true);
      if (r && r.bld) towersAt[best] = r.bld.id; else towersAt[best] = -1;
    }
    function centroid(list) { var x = 0, y = 0; list.forEach(function (u) { x += u.x; y += u.y; }); return { x: x / list.length, y: y / list.length }; }
    // Wojsko na dużej mapie: obrona osad, zwiadowca, patrole przy przeprawach, zbiórka i natarcie z flanki.
    function bigCommand(blds, army, hall, halls) {
      var idleOf = function (list) { return list.filter(function (u) { return u.order.type === 'idle'; }); };
      // 0. smycz: poza natarciem nikt nie goni wroga dalej niż ~28 pól od własnych osad (pościg za zwiadowcami)
      var homes = halls.length ? halls : blds;
      function homeDist(u) { var d = 1e9; homes.forEach(function (b) { d = Math.min(d, Math.hypot(u.x - b.x, u.y - b.y)); }); return d; }
      var rp0 = { x: hall.x + (G.map.w / 2 - hall.x) * 0.08, y: hall.y + (G.map.h / 2 - hall.y) * 0.08 + 4 };
      army.forEach(function (u) {
        if (u === scout || (attack && attack.phase !== 'gather')) return;
        if ((u.order.type === 'attack' || u.order.type === 'amove') && homeDist(u) > 28) G.cmd.move([u], rp0.x, rp0.y, false);
      });
      // 1. obrona każdej osady (tylko wojsko w pobliżu tej osady)
      for (var h = 0; h < halls.length; h++) {
        var th = G.nearestEnemyUnit(owner, halls[h].x, halls[h].y, 14);
        if (th) {
          var hh0 = halls[h], near = army.filter(function (u) { return u !== scout && Math.hypot(u.x - hh0.x, u.y - hh0.y) < 30 && (u.order.type === 'idle' || u.order.type === 'amove' || u.order.type === 'move'); });
          if (near.length) G.cmd.move(near, th.x, th.y, true);
          if (attack && attack.phase === 'gather') attack = null;
          return;
        }
      }
      // 2. zwiadowca: najpierw miejsca startowe wrogów, potem nieodkryte rejony
      if (scout && (scout.dead || !G.ents.has(scout.id))) { scout = null; scoutGoal = null; }
      if (!scout && G.t > 60) {
        var cands = army.filter(function (u) { return u.def.role === 'cavalry'; });
        if (!cands.length && G.t > 120) cands = army.filter(function (u) { return u.def.role !== 'artillery'; });
        if (cands.length > (attack ? 0 : 1) || (cands.length && army.length > 3)) scout = cands[cands.length - 1];
      }
      if (scout && (scout.order.type === 'idle' || (scoutGoal && Math.hypot(scout.x - scoutGoal.x, scout.y - scoutGoal.y) < 4))) {
        var ens = enemies(), goal = null;
        for (var e = 0; e < ens.length && !goal; e++) { var st = G.map.starts[ens[e]]; if (st && !explored[Math.floor((st.y + 2) / EC) * ECW + Math.floor((st.x + 2) / EC)]) goal = { x: st.x + 2, y: st.y + 6 }; }
        if (!goal) goal = unexploredNear(scout.x, scout.y);
        if (goal) { scoutGoal = goal; G.cmd.move([scout], goal.x, goal.y, false); }
      }
      if (scout) { scout.hold = true; if (scout.order.type === 'attack') { var sg2 = scoutGoal || unexploredNear(scout.x, scout.y); if (sg2) G.cmd.move([scout], sg2.x, sg2.y, false); scout.hold = true; } }
      var force = army.filter(function (u) { return u !== scout; });
      // 3. patrole: 3 jednostki krążą między osadami i przeprawami (od 6. minuty, gdy armia jest liczna)
      patrol = patrol.filter(function (u) { return !u.dead && G.ents.has(u.id); });
      if (G.t > 360 && !patrol.length && force.length > 14) patrol = idleOf(force).slice(0, 3);
      if (patrol.length && patrol.every(function (u) { return u.order.type === 'idle'; })) {
        var pts = halls.map(function (b) { return { x: b.x, y: b.y + 3 }; });
        Object.keys(towersAt).forEach(function (i) { if (towersAt[i] > 0) pts.push(G.map.chokes[i]); });
        if (pts.length) { var pt = pts[(think + owner) % pts.length]; G.cmd.move(patrol, pt.x, pt.y, true); }
      }
      force = force.filter(function (u) { return patrol.indexOf(u) < 0; });
      // 4. natarcie: cel to znany budynek wroga (najbliższy), a bez wiedzy — nieodkryta baza wroga
      var need = (opts.attackSize || Math.round(L.attack * 2.5)) + Math.min(40, Math.floor(G.t / 60)) - (L.hardMode ? 4 : 0);
      if (P.popLimit) need = Math.min(need, Math.round(P.popLimit * 0.45));
      if (attack && (force.length < 4 || !attackTargetAlive())) attack = null;
      if (!attack) {
        if (force.length < need || opts.stance === 'defend' || G.t < (opts.firstAttack || 0) || G.t < firstBig) {
          var rp = { x: hall.x + (G.map.w / 2 - hall.x) * 0.08, y: hall.y + (G.map.h / 2 - hall.y) * 0.08 + 4 };
          var far = idleOf(force).filter(function (u) { return Math.hypot(u.x - rp.x, u.y - rp.y) > 6; });
          if (far.length) G.cmd.move(far, rp.x, rp.y, false);
          return;
        }
        var tgt = pickTarget(hall);
        if (!tgt) return;
        // punkt zbiórki w 1/3 drogi, z odchyleniem na flankę (co drugie natarcie z drugiej strony)
        var dx = tgt.x - hall.x, dy = tgt.y - hall.y, dl = Math.hypot(dx, dy) || 1, side = (nAttacks++ % 2 ? 1 : -1) * (0.25 + G.rand() * 0.2);
        var gx = hall.x + dx * 0.35 - dy / dl * dl * side * 0.5, gy = hall.y + dy * 0.35 + dx / dl * dl * side * 0.5;
        var wx = tgt.x - dx / dl * 14 - dy / dl * 18 * Math.sign(side), wy = tgt.y - dy / dl * 14 + dx / dl * 18 * Math.sign(side);
        attack = { tgt: tgt, phase: 'gather', g: clampPt(gx, gy), w: clampPt(wx, wy), t: G.t };
        G.cmd.move(force, attack.g.x, attack.g.y, false);
        return;
      }
      if (attack.phase === 'gather') {
        var at = force.filter(function (u) { return Math.hypot(u.x - attack.g.x, u.y - attack.g.y) < 12; }).length;
        idleOf(force).forEach(function (u) { if (Math.hypot(u.x - attack.g.x, u.y - attack.g.y) > 12) G.cmd.move([u], attack.g.x, attack.g.y, false); });
        if (at >= force.length * 0.75 || G.t - attack.t > 120) { attack.phase = 'flank'; attack.t = G.t; G.cmd.move(force, attack.w.x, attack.w.y, true); }
        return;
      }
      if (attack.phase === 'flank') {
        var atw = force.filter(function (u) { return Math.hypot(u.x - attack.w.x, u.y - attack.w.y) < 10; }).length;
        if (atw >= force.length * 0.6 || G.t - attack.t > 100) { attack.phase = 'strike'; G.cmd.move(force, attack.tgt.x, attack.tgt.y, true); }
        else idleOf(force).forEach(function (u) { G.cmd.move([u], attack.w.x, attack.w.y, true); });
        return;
      }
      // uderzenie: bezczynni idą na następny znany budynek
      var ready = idleOf(force);
      if (ready.length) { var nt = pickTarget(centroid(force)); if (nt) { attack.tgt = nt; G.cmd.move(ready, nt.x, nt.y, true); } }
    }
    function clampPt(x, y) { return { x: R.clamp(x, 2, G.map.w - 3), y: R.clamp(y, 2, G.map.h - 3) }; }
    function attackTargetAlive() {
      if (!attack) return false;
      if (attack.tgt.id) { var b = G.ents.get(attack.tgt.id); if (b && !b.dead) return true; return pickTarget(attack.tgt) !== null; }
      return true;
    }
    function pickTarget(from) {
      var best = null, bd = 1e9;
      known.forEach(function (k, id) {
        if (!G.hostile(owner, k.owner) || G.players[k.owner].defeated) return;
        var d = Math.hypot(k.x - from.x, k.y - from.y) + (k.type === 'hall' ? -10 : 0);
        if (d < bd) { bd = d; best = { x: k.x, y: k.y, id: id }; }
      });
      if (best) return best;
      // nic nie znamy: idziemy na najbliższe miejsce startowe wroga, którego jeszcze nie odkryto
      enemies().forEach(function (en) {
        var st = G.map.starts[en];
        if (!st) return;
        var d = Math.hypot(st.x + 2 - from.x, st.y + 2 - from.y);
        if (d < bd) { bd = d; best = { x: st.x + 2, y: st.y + 2, id: 0 }; }
      });
      return best;
    }

    return {
      level: level, known: known, big: BIG,
      state: function () { return { known: known.size, explored: explored ? explored.reduce(function (a, b) { return a + b; }, 0) / explored.length : 1, attack: attack ? attack.phase : null, scout: !!scout, patrol: patrol.length, towers: Object.keys(towersAt).length, attacks: nAttacks }; },
      update: function (dt) {
        timer -= dt;
        if (timer > 0) return;
        timer = L.think * (0.8 + G.rand() * 0.4);
        decide();
      }
    };
  };
})(RZ);
