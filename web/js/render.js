/* RZ — renderowanie izometryczne 2.5D na Canvas 2D (rzut 2:1, kafelek 64x32 px).
 * Teren i mgła są rysowane w układzie świata (przekształcenie kamery), a obiekty to gotowe
 * sprite'y z modułu RZ.Art ustawiane według pozycji na ekranie i sortowane po głębokości.
 * Kolory frakcji są widoczne na podłożu (pierścień pod jednostką, obrys pod budynkiem).
 * Paski zdrowia, efekty i podgląd budowy rysowane są w przestrzeni ekranu.
 * Współrzędne świata: x = kolumna kafelka, y = wiersz kafelka. */
(function (R) {
  'use strict';

  var A = R.Art, HW = A.HW, HH = A.HH, ZPX = A.ZPX;
  var K_MIN = 0.55, K_MAX = 1.7, K0 = 1.0;
  var CLEAR = '#0c0905';
  var FOG_HIDDEN = 'rgba(8,6,4,0.94)', FOG_SEEN = 'rgba(8,6,4,0.5)';
  var SHADE = 'rgba(20,12,6,0.34)', PLATE = 'rgba(40,26,12,0.22)';
  var SEL_OWN = '#7CFC00', SEL_ENEMY = '#ff5050', LIGHT_EDGE = 'rgba(250,240,210,0.6)';
  var HP_BG = '#1b1410', HP_LOW = '#e53935', HP_MID = '#f2c94c', HP_HIGH = '#4caf50', BAR_BLUE = '#7ec8ff';
  var SQ2 = Math.SQRT2;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function hpColor(f) { return f > 0.6 ? HP_HIGH : (f > 0.3 ? HP_MID : HP_LOW); }
  function unitRadius(d) { return d.role === 'cavalry' ? 0.42 : (d.role === 'artillery' ? 0.5 : 0.28); }

  // Maska alfa sprite'a: pozwala trafiać w rysunek (a nie w prostokąt) przy wskazywaniu.
  var alphaCache = new WeakMap();
  function alphaOf(cv) {
    var a = alphaCache.get(cv);
    if (!a) {
      var d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      a = new Uint8Array(cv.width * cv.height);
      for (var i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
      alphaCache.set(cv, a);
    }
    return a;
  }

  R.createRenderer = function (canvas, G) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var map = G.map, MW = map.w, MH = map.h;
    var terr = A.terrain(map), ox = terr.ox;
    var W = canvas.width, Hc = canvas.height;
    var cx = MW / 2, cy = MH / 2, k = K0;     // ognisko kamery (w kafelkach) i powiększenie
    var animT = 0, shown = 0;
    var dirLeft = new Map(), lastX = new Map(); // kierunek poziomy jednostek (true = w lewo)

    // ---- rzut ----
    function iso(x, y) { return [ox + (x - y) * HW, (x + y) * HH]; }
    function unIso(X, Y) { var a = (X - ox) / HW, b = Y / HH; return { x: (a + b) / 2, y: (b - a) / 2 }; }
    function focusIso() { return iso(cx, cy); }
    // Ekran (px) dla punktu świata; hpx — wysokość nad ziemią w pikselach przy zoomie 1.
    function toScreen(x, y, hpx) {
      var p = iso(x, y), f = focusIso();
      return [(p[0] - f[0]) * k + W / 2, (p[1] - f[1]) * k + Hc / 2 - hpx * k];
    }
    function worldOf(sx, sy) {
      var f = focusIso();
      return unIso((sx - W / 2) / k + f[0], (sy - Hc / 2) / k + f[1]);
    }
    function clampFocus() { cx = clamp(cx, 0, MW); cy = clamp(cy, 0, MH); }
    function setWorld() {
      var f = focusIso();
      ctx.setTransform(k, 0, 0, k, W / 2 - f[0] * k, Hc / 2 - f[1] * k);
    }
    function setScreen() { ctx.setTransform(1, 0, 0, 1, 0, 0); }
    function ellipsePath(x, y, rx, ry) {
      ctx.beginPath();
      ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    }
    function footprintPath(e) {
      var s = e.size, pts = [toScreen(e.tx, e.ty, 0), toScreen(e.tx + s, e.ty, 0), toScreen(e.tx + s, e.ty + s, 0), toScreen(e.tx, e.ty + s, 0)];
      ctx.beginPath();
      pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
      ctx.closePath();
    }

    // ---- kierunek jednostek (do odbicia sprite'a) ----
    function updateDirs() {
      G.ents.forEach(function (e) {
        if (e.kind !== 'unit') return;
        if (e.dead) { dirLeft.delete(e.id); lastX.delete(e.id); return; }
        var px = lastX.get(e.id);
        if (px !== undefined) {
          var dx = e.x - px;
          if (dx > 0.02) dirLeft.set(e.id, false); else if (dx < -0.02) dirLeft.set(e.id, true);
        }
        lastX.set(e.id, e.x);
      });
    }

    // ---- lista widocznych obiektów z pozycją na ekranie, posortowana po głębokości ----
    function entries(t) {
      var out = [];
      G.ents.forEach(function (e) {
        if (e.dead || !G.visible(e)) return;
        var it = { e: e, kind: e.kind, spr: null, sx: 0, sy: 0, s: 1, flip: false, depth: 0, rank: 0 }, p;
        if (e.kind === 'unit') {
          it.spr = A.unit(e.type, e.moving ? (Math.floor(t * 6 + e.id) & 1) : 0);
          it.flip = !!dirLeft.get(e.id);
          p = toScreen(e.x, e.y, 0);
          it.depth = e.x + e.y; it.rank = 2;
        } else if (e.kind === 'bld') {
          var F = (G.players[e.owner] && G.players[e.owner].faction) || 'rz';
          it.spr = A.building(e.type, F);
          var bx = e.tx + e.size / 2, by = e.ty + e.size / 2;
          p = toScreen(bx, by, 0);
          it.depth = bx + by; it.rank = 1;
        } else if (e.sub === 'mine') {
          it.spr = A.mine();
          p = toScreen(e.tx + e.size / 2, e.ty + e.size / 2, 0);
          it.depth = e.tx + e.ty + e.size; it.rank = 0;
        } else {
          it.spr = A.tree(Math.floor(R.hash(e.tx, e.ty, 3) * 3));
          p = toScreen(e.tx + 0.5, e.ty + 0.5, 0);
          it.s = 0.7 + 0.3 * clamp(e.amount / e.maxAmount, 0, 1);
          it.depth = e.tx + e.ty + 1; it.rank = 0;
        }
        it.sx = p[0]; it.sy = p[1];
        // Odrzucenie poza ekranem: sprawdzamy prostokąt sprite'a.
        var sc = k * it.s, left = it.sx - it.spr.ax * sc, top = it.sy - it.spr.ay * sc;
        if (left + it.spr.c.width * sc < 0 || left > W || top + it.spr.c.height * sc < 0 || top > Hc) return;
        out.push(it);
      });
      out.sort(function (a, b) { return (a.depth - b.depth) || (a.rank - b.rank) || (a.e.id - b.e.id); });
      return out;
    }

    // ---- teren i mgła (w układzie świata) ----
    function drawTerrain() {
      var f = focusIso(), hw = W / (2 * k), hh = Hc / (2 * k), cw = terr.cv.width, ch = terr.cv.height;
      var x0 = clamp(Math.floor(f[0] - hw) - 2, 0, cw), y0 = clamp(Math.floor(f[1] - hh) - 2, 0, ch);
      var x1 = clamp(Math.ceil(f[0] + hw) + 2, 0, cw), y1 = clamp(Math.ceil(f[1] + hh) + 2, 0, ch);
      if (x1 > x0 && y1 > y0) ctx.drawImage(terr.cv, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
    function drawFog() {
      var a = worldOf(0, 0), b = worldOf(W, 0), c = worldOf(0, Hc), d = worldOf(W, Hc);
      var xs = [a.x, b.x, c.x, d.x], ys = [a.y, b.y, c.y, d.y];
      var i0 = clamp(Math.floor(Math.min.apply(null, xs)) - 1, 0, MW - 1), i1 = clamp(Math.ceil(Math.max.apply(null, xs)) + 1, 0, MW - 1);
      var j0 = clamp(Math.floor(Math.min.apply(null, ys)) - 1, 0, MH - 1), j1 = clamp(Math.ceil(Math.max.apply(null, ys)) + 1, 0, MH - 1);
      [[0, FOG_HIDDEN], [1, FOG_SEEN]].forEach(function (pair) {
        var any = false, i, j, p0, p1, p2, p3;
        ctx.beginPath();
        for (j = j0; j <= j1; j++) {
          for (i = i0; i <= i1; i++) {
            if (map.fog[j * MW + i] !== pair[0]) continue;
            p0 = iso(i, j); p1 = iso(i + 1, j); p2 = iso(i + 1, j + 1); p3 = iso(i, j + 1);
            ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]);
            ctx.closePath(); any = true;
          }
        }
        if (any) { ctx.fillStyle = pair[1]; ctx.fill(); }
      });
    }

    // ---- warstwa na ziemi: cienie, kolory frakcji, zaznaczenia, podgląd budowy ----
    function drawGround(list, sel, ghost) {
      list.forEach(function (it) {
        var e = it.e, pl = G.players[e.owner] || { color: '#777777', trim: '#cccccc' };
        var isSel = sel.has(e.id);
        if (e.kind === 'unit') {
          var r = unitRadius(e.def), rx = r * HW * SQ2 * k * 1.1, ry = r * HH * SQ2 * k * 1.1;
          ellipsePath(it.sx, it.sy, rx, ry); ctx.fillStyle = SHADE; ctx.fill();
          ellipsePath(it.sx, it.sy, rx, ry); ctx.lineWidth = 4; ctx.strokeStyle = LIGHT_EDGE; ctx.stroke();
          ellipsePath(it.sx, it.sy, rx, ry); ctx.lineWidth = 2.2; ctx.strokeStyle = pl.color; ctx.stroke();
          if (isSel) {
            var sr = r + 0.14;
            ellipsePath(it.sx, it.sy, sr * HW * SQ2 * k * 1.1, sr * HH * SQ2 * k * 1.1);
            ctx.lineWidth = 2.6; ctx.strokeStyle = e.owner === G.me ? SEL_OWN : SEL_ENEMY; ctx.stroke();
          }
        } else if (e.kind === 'bld') {
          footprintPath(e); ctx.fillStyle = PLATE; ctx.fill();
          footprintPath(e); ctx.lineWidth = 4; ctx.strokeStyle = LIGHT_EDGE; ctx.stroke();
          footprintPath(e); ctx.lineWidth = 2.4; ctx.strokeStyle = pl.color; ctx.stroke();
          if (isSel) { footprintPath(e); ctx.lineWidth = 3; ctx.strokeStyle = e.owner === G.me ? SEL_OWN : SEL_ENEMY; ctx.stroke(); }
        } else {
          var sz = e.sub === 'mine' ? 1.1 : 0.42;
          var px = it.sx, py = it.sy;
          ellipsePath(px, py, sz * HW * SQ2 * k, sz * HH * SQ2 * k);
          ctx.fillStyle = SHADE; ctx.fill();
        }
      });
      if (ghost) {
        var Sg = R.BUILDINGS[ghost.type].size, gx = ghost.tx, gy = ghost.ty;
        var pts = [toScreen(gx, gy, 0), toScreen(gx + Sg, gy, 0), toScreen(gx + Sg, gy + Sg, 0), toScreen(gx, gy + Sg, 0)];
        ctx.beginPath();
        pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
        ctx.closePath();
        ctx.fillStyle = ghost.valid ? 'rgba(90,220,90,0.32)' : 'rgba(230,60,60,0.32)';
        ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = ghost.valid ? SEL_OWN : SEL_ENEMY; ctx.stroke();
      }
    }

    // ---- sprite'y ----
    function drawSpr(spr, sx, sy, s, flip) {
      var sc = k * s, w = spr.c.width * sc, h = spr.c.height * sc;
      if (flip) {
        ctx.save(); ctx.translate(sx, 0); ctx.scale(-1, 1);
        ctx.drawImage(spr.c, -spr.ax * sc, Math.round(sy - spr.ay * sc), w, h);
        ctx.restore();
      } else {
        ctx.drawImage(spr.c, Math.round(sx - spr.ax * sc), Math.round(sy - spr.ay * sc), w, h);
      }
    }
    // Czy sprite obiektu o zasłania punkt (px,py) ekranu (połówka alfy, bez cienia na ziemi).
    function coveredAt(o, px, py) {
      var spr = o.spr, sc = k * o.s;
      var lx = Math.floor((px - (o.sx - spr.ax * sc)) / sc), ly = Math.floor((py - (o.sy - spr.ay * sc)) / sc);
      if (lx < 0 || ly < 0 || lx >= spr.c.width || ly >= spr.c.height) return false;
      return alphaOf(spr.c)[ly * spr.c.width + lx] > 128;
    }
    // Jednostka stojąca za budynkiem lub drzewem jest dorysowana na wierzchu, półprzezroczyście,
    // żeby gracz nie stracił jej z oczu. Nie zmienia to niczego w symulacji.
    function drawBehind(list) {
      list.forEach(function (it, idx) {
        if (it.kind !== 'unit') return;
        var px = it.sx, py = it.sy - it.spr.top * k * 0.5;
        for (var j = idx + 1; j < list.length; j++) {
          if (list[j].kind !== 'unit' && coveredAt(list[j], px, py)) {
            ctx.globalAlpha = 0.55;
            drawSpr(it.spr, it.sx, it.sy, 1, it.flip);
            ctx.globalAlpha = 1;
            return;
          }
        }
      });
    }
    function drawSprites(list) {
      list.forEach(function (it) {
        var e = it.e;
        if (it.kind === 'bld' && !e.complete) {
          // Budowa: budynek wyłania się od dołu, a na nim widać rusztowanie.
          var p = clamp(e.progress || 0, 0.04, 1), sc = k, w = it.spr.c.width * sc, h = it.spr.c.height * sc;
          var left = Math.round(it.sx - it.spr.ax * sc), top = Math.round(it.sy - it.spr.ay * sc);
          ctx.save();
          ctx.beginPath(); ctx.rect(left - 2, top + h * (1 - p), w + 4, h * p + 4); ctx.clip();
          drawSpr(it.spr, it.sx, it.sy, 1, false);
          ctx.restore();
          var scf = A.scaffold(e.type);
          ctx.globalAlpha = 0.92;
          drawSpr(scf, it.sx, it.sy, 1, false);
          ctx.globalAlpha = 1;
        } else {
          drawSpr(it.spr, it.sx, it.sy, it.s, it.flip);
        }
      });
    }

    // ---- nakładka ekranowa: paski, efekty, prostokąt zaznaczania ----
    function bar(x, y, w, frac, col) {
      ctx.fillStyle = HP_BG; ctx.fillRect(Math.round(x - w / 2) - 1, Math.round(y) - 1, w + 2, 6);
      ctx.fillStyle = col; ctx.fillRect(Math.round(x - w / 2), Math.round(y), Math.max(0, Math.round(w * clamp(frac, 0, 1))), 4);
    }
    function drawOverlay(list, sel, v) {
      setScreen();
      list.forEach(function (it) {
        var e = it.e, base = it.sy - it.spr.top * k;
        if (it.kind === 'unit') {
          if (e.hp < e.maxHp || sel.has(e.id)) bar(it.sx, base, 24, e.hp / e.maxHp, hpColor(e.hp / e.maxHp));
        } else if (it.kind === 'bld') {
          var bw = 26 + (e.size - 2) * 12;
          if (!e.complete) bar(it.sx, base - 8, bw, e.progress || 0, HP_MID);
          else if (e.queue && e.queue.length) bar(it.sx, base - 8, bw, 1 - e.queue[0].left / e.queue[0].total, BAR_BLUE);
          if (e.hp < e.maxHp || sel.has(e.id)) bar(it.sx, base, bw, e.hp / e.maxHp, hpColor(e.hp / e.maxHp));
        }
      });
      (G.fx || []).forEach(function (f) {
        var a = Math.max(0, f.t / f.max), p1, p2, pb, pd, r;
        if (f.k === 'shot') {
          p1 = toScreen(f.x1, f.y1, 28); p2 = toScreen(f.x2, f.y2, 28);
          ctx.strokeStyle = 'rgba(245,235,200,' + (0.9 * a).toFixed(3) + ')';
          ctx.lineWidth = f.ranged ? 1.2 : 2;
          ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
        } else if (f.k === 'boom') {
          pb = toScreen(f.x, f.y, 6);
          r = ((1 - a) * (f.big ? 1.1 : 0.6) + 0.15) * HW * k;
          ctx.strokeStyle = 'rgba(255,140,60,' + a.toFixed(3) + ')'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(pb[0], pb[1], r, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = 'rgba(60,50,40,' + (a * 0.6).toFixed(3) + ')';
          for (var q = 0; q < 5; q++) {
            var ang = q * 1.3 + f.x;
            ctx.beginPath(); ctx.arc(pb[0] + Math.cos(ang) * r, pb[1] + Math.sin(ang) * r, 2.5, 0, Math.PI * 2); ctx.fill();
          }
        } else if (f.k === 'done') {
          pd = toScreen(f.x, f.y, 4);
          r = ((1 - a) * 1.6 + 0.3) * HW * k;
          ctx.strokeStyle = 'rgba(255,230,120,' + a.toFixed(3) + ')'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(pd[0], pd[1], r, 0, Math.PI * 2); ctx.stroke();
        }
      });
      if (v.drag) {
        var d = v.drag;
        ctx.strokeStyle = '#f2e27a'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]);
        ctx.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
        ctx.setLineDash([]);
      }
    }

    // ---- kamera ----
    function center(tx, ty) { cx = tx; cy = ty; clampFocus(); }
    // Przesuwa obraz o (dx,dy) pikseli ekranu (dodatni dx: obraz w prawo, kamera w lewo).
    function panPx(dx, dy) {
      var f = focusIso();
      var w = unIso(f[0] - dx / k, f[1] - dy / k);
      cx = w.x; cy = w.y; clampFocus();
    }
    function zoom(deltaY) { k = clamp(k * Math.exp(-deltaY * 0.0012), K_MIN, K_MAX); }
    function resize(w, h) { W = w; Hc = h; }
    function focus() { return { x: cx, y: cy, zoom: k }; }

    // ---- wskazywanie ----
    function hitUnit(it, px, py) {
      var role = it.e.def.role, half = (role === 'cavalry' ? 24 : (role === 'artillery' ? 30 : 13)) * k;
      return Math.abs(px - it.sx) <= half && py <= it.sy + 4 * k && py >= it.sy - it.spr.top * k;
    }
    function hitStatic(it, px, py) {
      var spr = it.spr, sc = k * it.s, e = it.e;
      var lx = Math.floor((px - (it.sx - spr.ax * sc)) / sc), ly = Math.floor((py - (it.sy - spr.ay * sc)) / sc);
      if (lx >= 0 && ly >= 0 && lx < spr.c.width && ly < spr.c.height && alphaOf(spr.c)[ly * spr.c.width + lx] > 60) return true;
      var g = worldOf(px, py), sz = e.size || 1;
      return g.x >= e.tx && g.x < e.tx + sz && g.y >= e.ty && g.y < e.ty + sz;
    }
    function pick(sx, sy) {
      var list = entries(animT), i, it;
      for (i = list.length - 1; i >= 0; i--) { it = list[i]; if (it.kind === 'unit' && hitUnit(it, sx, sy)) return it.e; }
      for (i = list.length - 1; i >= 0; i--) { it = list[i]; if (it.kind !== 'unit' && hitStatic(it, sx, sy)) return it.e; }
      return null;
    }
    function screenOf(tx, ty, h) {
      var p = toScreen(tx, ty, (h || 0) * ZPX);
      return { x: p[0], y: p[1] };
    }
    function viewRect() {
      var pts = [worldOf(0, 0), worldOf(W, 0), worldOf(0, Hc), worldOf(W, Hc)];
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      pts.forEach(function (p) {
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
        y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      });
      return { x0: clamp(x0, 0, MW), y0: clamp(y0, 0, MH), x1: clamp(x1, 0, MW), y1: clamp(y1, 0, MH) };
    }
    function pixelAt(sx, sy) {
      setScreen();
      return Array.from(ctx.getImageData(sx, sy, 1, 1).data);
    }

    // ---- rysowanie klatki ----
    function draw(v) {
      v = v || {};
      var t = v.t || 0, sel = new Set(v.sel || []);
      animT = t;
      updateDirs();
      setScreen();
      ctx.fillStyle = CLEAR; ctx.fillRect(0, 0, W, Hc);
      setWorld();
      drawTerrain();
      drawFog();
      setScreen();
      var list = entries(t);
      drawGround(list, sel, v.ghost);
      drawSprites(list);
      drawBehind(list);
      if (v.ghost) {
        var gh = v.ghost, F = (G.players[G.me] && G.players[G.me].faction) || 'rz';
        var spr = A.building(gh.type, F), S = R.BUILDINGS[gh.type].size;
        var gp = toScreen(gh.tx + S / 2, gh.ty + S / 2, 0);
        ctx.globalAlpha = 0.6;
        drawSpr(spr, gp[0], gp[1], 1, false);
        ctx.globalAlpha = 1;
      }
      drawOverlay(list, sel, v);
      shown = list.length;
    }

    function stats() { return { mode: 'iso-2.5d', sprites: shown, terrainPx: terr.cv.width * terr.cv.height, zoom: k }; }

    return {
      draw: draw, center: center, resize: resize, panPx: panPx, zoom: zoom,
      worldOf: worldOf, pick: pick, screenOf: screenOf, viewRect: viewRect, pixelAt: pixelAt,
      focus: focus, vw: function () { return W; }, vh: function () { return Hc; }, stats: stats
    };
  };

  // Minimapa: teren, mgła, jednostki i zarys widoku. Kliknięcie przesuwa kamerę.
  R.createMinimap = function (canvas, G) {
    var c = canvas.getContext('2d');
    var map = G.map;
    var cols = [[77, 122, 44], [140, 112, 64], [31, 95, 139], [106, 106, 106]];
    var base = document.createElement('canvas');
    base.width = map.w; base.height = map.h;
    var bg = base.getContext('2d'), img = bg.createImageData(map.w, map.h);
    for (var k = 0; k < map.w * map.h; k++) {
      var cc = cols[map.terrain[k]];
      img.data[k * 4] = cc[0]; img.data[k * 4 + 1] = cc[1]; img.data[k * 4 + 2] = cc[2]; img.data[k * 4 + 3] = 255;
    }
    bg.putImageData(img, 0, 0);
    bg.fillStyle = '#245c1a';
    map.trees.forEach(function (tr) { bg.fillRect(tr.x, tr.y, 1, 1); });
    c.imageSmoothingEnabled = false;
    function draw(rd) {
      var sx = canvas.width / map.w, sy = canvas.height / map.h, vr = rd.viewRect();
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(base, 0, 0, canvas.width, canvas.height);
      for (var j = 0; j < map.h; j++) {
        for (var i = 0; i < map.w; i++) {
          var f = map.fog[j * map.w + i];
          if (f === 2) continue;
          c.fillStyle = f === 0 ? 'rgba(0,0,0,0.92)' : 'rgba(0,0,0,0.45)';
          c.fillRect(i * sx, j * sy, sx + 0.6, sy + 0.6);
        }
      }
      G.ents.forEach(function (e) {
        if (e.kind === 'res' && e.sub === 'tree') return;
        if (!G.visible(e)) return;
        var own = e.owner === G.me;
        c.fillStyle = e.kind === 'res' ? '#f2c94c' : (own ? '#9dff6b' : '#ff5050');
        var s = e.kind === 'bld' ? 3 : (e.kind === 'res' ? 3 : 2);
        var ex = e.kind === 'unit' ? e.x : (e.kind === 'bld' ? e.tx + e.size / 2 : e.tx + 0.5);
        var ey = e.kind === 'unit' ? e.y : (e.kind === 'bld' ? e.ty + e.size / 2 : e.ty + 0.5);
        c.fillRect(ex * sx - s / 2, ey * sy - s / 2, s, s);
      });
      c.strokeStyle = '#fff'; c.lineWidth = 1;
      c.strokeRect(vr.x0 * sx, vr.y0 * sy, (vr.x1 - vr.x0) * sx, (vr.y1 - vr.y0) * sy);
    }
    function toTile(px, py) { return { x: px / canvas.width * map.w, y: py / canvas.height * map.h }; }
    return { draw: draw, toTile: toTile };
  };
})(RZ);
