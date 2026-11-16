/* RZ — przeciwnik komputerowy. Korzysta wyłącznie z publicznego API symulacji (G.cmd, G.place, G.trainUnit…),
 * dzięki czemu każdy błąd w rozkazach dotyka też gracza. Bez zaglądania w ukryte stany (mgła wojny nie dotyczy AI). */
(function (R) {
  'use strict';

  var LEVEL = {
    easy:   { think: 2.2, workers: 7,  attack: 10, hardMode: false, towers: 1 },
    normal: { think: 1.4, workers: 10, attack: 8,  hardMode: false, towers: 1 },
    hard:   { think: 0.9, workers: 13, attack: 6,  hardMode: true,  towers: 3 }
  };

  R.createAI = function (G, owner, level) {
    var L = LEVEL[level] || LEVEL.normal;
    var P = G.players[owner];
    var F = R.FACTIONS[P.faction];
    var timer = 1.0 + G.rand() * 0.5;
    var attacking = false;

    function slotDef(slot) { return R.UNIT[P.faction + '.' + slot]; }
    function hasSlot(slot) { return !!slotDef(slot); }
    function countType(blds, type) { return blds.filter(function (b) { return b.type === type; }).length; }
    function doneOf(blds, type) { return blds.some(function (b) { return b.type === type && b.complete; }); }

    // Plan budowy: pierwszy pasujący punkt wygrywa; kolejne decyzje rozwiązują kolejne braki.
    function planBuild(blds, workers) {
      var cap = G.supplyCap(owner), used = G.supplyUsed(owner);
      var nW = workers.length, t = G.t;
      var want = null;
      if (nW >= 4 && countType(blds, 'lumber') < 1) want = 'lumber';
      else if (cap - used <= 4 && countType(blds, 'house') < 12) want = 'house';
      else if (countType(blds, 'farm') < Math.min(4, 1 + Math.floor(nW / 4)) && (P.res.food < 6 || countType(blds, 'farm') < 1)) want = 'farm';
      else if (nW >= 6 && countType(blds, 'barracks') < 1) want = 'barracks';
      else if (doneOf(blds, 'barracks') && countType(blds, 'stable') < 1 && t > 150 && hasSlot('cavalry')) want = 'stable';
      else if (doneOf(blds, 'barracks') && countType(blds, 'forge') < 1 && t > 200) want = 'forge';
      else if (doneOf(blds, 'barracks') && countType(blds, 'workshop') < 1 && t > 260 && hasSlot('artillery')) want = 'workshop';
      else if (doneOf(blds, 'barracks') && L.hardMode && countType(blds, 'barracks') < 2 && t > 240) want = 'barracks';
      else if (doneOf(blds, 'barracks') && F.eliteBuilding === 'tabor' && countType(blds, 'tabor') < 1 && t > 300) want = 'tabor';
      else if (doneOf(blds, 'barracks') && F.eliteBuilding !== 'tabor' && countType(blds, 'tower') < L.towers && t > 330) want = 'tower';
      if (!want) return;
      var hall = blds.find(function (b) { return b.type === 'hall'; });
      if (!hall) return;
      var spot = G.findSpot(want, hall.x, hall.y, 14);
      if (!spot) return;
      var builder = workers.find(function (u) { return u.order.type === 'idle'; }) || workers.find(function (u) { return u.order.type === 'gather'; });
      G.place(owner, want, spot.x, spot.y, builder ? [builder] : [], true);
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
      if (!attacking && army.length >= L.attack) attacking = true;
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
      var army = units.filter(function (u) { return u.def.role !== 'worker'; });

      if (workers.length < L.workers && hall.complete && hall.queue.length < 2) G.trainUnit(hall, 'worker');
      if (blds.filter(function (b) { return !b.complete; }).length < 2) planBuild(blds, workers);
      gatherIdle(workers);
      research(blds);
      train(blds, army);
      if (hall.complete) command(blds, army, hall);
    }

    return {
      level: level,
      update: function (dt) {
        timer -= dt;
        if (timer > 0) return;
        timer = L.think * (0.8 + G.rand() * 0.4);
        decide();
      }
    };
  };
})(RZ);
