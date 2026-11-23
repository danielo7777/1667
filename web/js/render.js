/* RZ — renderowanie izometryczne 2.5D na Canvas 2D (rzut 2:1, kafelek 64x32 px przy skali 1).
 * Warstwy od dołu: falująca woda, malowany teren, plamy ziemi pod budynkami i zaznaczenia,
 * sprite'y posortowane po głębokości (budynki, jednostki, drzewa, skały, krajobraz), sylwetki
 * zasłoniętych jednostek, dym i ogień, chorągwie, miękka mgła wojny, paski i efekty walki.
 * Animacje jednostek (marsz, atak, praca, śmierć) wynikają ze stanu symulacji, ale jej nie zmieniają.
 * Współrzędne świata: x = kolumna kafelka, y = wiersz kafelka. */
(function (R) {
  'use strict';

  var A = R.Art, HW = A.HW, HH = A.HH, ZPX = A.ZPX;
  var K_MIN = 0.6, K_MAX = 1.5, K0 = 1.0;
  var VOID = '#090b08', DEEP = '#234f63';
  var SEL_OWN = '#f4f7e8', SEL_ENEMY = '#ff5a4a';
  var SQ2 = Math.SQRT2, TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function fract(x) { return x - Math.floor(x); }
  function unitRadius(d) { return d.role === 'cavalry' ? 0.42 : (d.role === 'artillery' || d.role === 'wagon' ? 0.55 : 0.26); }
  function unitTop(d) { return d.role === 'cavalry' ? (d.wings ? 74 : 62) : (d.role === 'artillery' ? 46 : (d.role === 'wagon' ? 52 : 42)); }
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function lighten(hex, f) { var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return 'rgb(' + Math.round(r + (255 - r) * f) + ',' + Math.round(g + (255 - g) * f) + ',' + Math.round(b + (255 - b) * f) + ')'; }

  // Maska alfa fragmentu płótna (do wskazywania i zasłaniania), liczona raz na sprite.
  var alphaCache = new WeakMap();
  function alphaOf(spr) {
    var a = alphaCache.get(spr);
    if (!a) {
      var d = spr.c.getContext('2d').getImageData(spr.x, spr.y, spr.w, spr.h).data;
      a = new Uint8Array(spr.w * spr.h);
      for (var i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
      alphaCache.set(spr, a);
    }
    return a;
  }
  // Sylwetka jednostki w barwie gracza (widoczna przez budynek lub drzewo).
  var silCache = new WeakMap();
  function silhouette(spr, color) {
    var s = silCache.get(spr);
    if (!s) {
      var c = document.createElement('canvas'); c.width = spr.w; c.height = spr.h;
      var g = c.getContext('2d'), src = spr.c.getContext('2d').getImageData(spr.x, spr.y, spr.w, spr.h), D = src.data, n = parseInt(color.slice(1), 16);
      var r = (n >> 16) & 255, gr = (n >> 8) & 255, b = n & 255;
      for (var i = 0; i < D.length; i += 4) {
        if (D[i + 3] > 150) { var l = (D[i] + D[i + 1] + D[i + 2]) / 765; D[i] = r * 0.7 + 255 * 0.3 * l + 50; D[i + 1] = gr * 0.7 + 255 * 0.3 * l + 50; D[i + 2] = b * 0.7 + 255 * 0.3 * l + 50; D[i + 3] = 235; }
        else D[i + 3] = 0;
      }
      g.putImageData(src, 0, 0);
      s = { c: c, x: 0, y: 0, w: spr.w, h: spr.h, ax: spr.ax, ay: spr.ay, q: spr.q };
      silCache.set(spr, s);
    }
    return s;
  }
  // Przyciemniona kopia sprite'a: krajobraz za granicą mapy jest wyraźnie ciemniejszy od pola gry.
  var dimCache = new WeakMap();
  function dimmed(spr) {
    var s = dimCache.get(spr);
    if (!s) {
      var c = document.createElement('canvas'); c.width = spr.w; c.height = spr.h;
      var g = c.getContext('2d');
      g.drawImage(spr.c, spr.x, spr.y, spr.w, spr.h, 0, 0, spr.w, spr.h);
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(10,14,16,0.42)'; g.fillRect(0, 0, spr.w, spr.h);
      s = { c: c, x: 0, y: 0, w: spr.w, h: spr.h, ax: spr.ax, ay: spr.ay, q: spr.q };
      dimCache.set(spr, s);
    }
    return s;
  }
  // Miękki kłąb (dym, kurz, błysk) jako gotowy obrazek.
  var puffs = {};
  function puff(col) {
    if (puffs[col]) return puffs[col];
    var c = document.createElement('canvas'); c.width = 32; c.height = 32;
    var g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 1, 16, 16, 16);
    gr.addColorStop(0, rgba(col, 0.9)); gr.addColorStop(0.5, rgba(col, 0.45)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return (puffs[col] = c);
  }

  // Wypala z góry wszystko, co na pewno będzie widać, żeby rozgrywka nie przycinała.
  // Lista zadań przygotowania grafiki (każde trwa do kilkuset ms), żeby ekran ładowania mógł je
  // wykonywać po kawałku, pokazywać postęp i nie blokować strony.
  R.artJobs = function (G) {
    var teams = A.teams(G), jobs = [], s, v;
    A.terrainSteps(G).forEach(function (f) { jobs.push(f); });
    for (s = 0; s < 4; s++) for (v = 0; v < 3; v++) (function (s2, v2) { jobs.push(function () { A.tree(s2, v2); }); })(s, v);
    jobs.push(function () { for (var k = 0; k < 5; k++) A.rock(k); A.mine(); A.stump(); A.waterPattern(); });
    [2, 3, 4].forEach(function (sz) { jobs.push(function () { A.yard(sz); for (var st = 0; st < 3; st++) A.site(sz, st); }); });
    G.players.forEach(function (P, i) {
      Object.keys(R.BUILDINGS).forEach(function (t) {
        if (!R.BUILDINGS[t].only || R.BUILDINGS[t].only === P.faction) jobs.push(function () { A.building(t, P.faction, teams[i]); });
      });
    });
    var me = G.players[G.me];
    if (me) {
      jobs.push(function () {
        R.BUILD_MENU.forEach(function (t) { if (!R.BUILDINGS[t].only || R.BUILDINGS[t].only === me.faction) A.icon('bld', t, me.faction, teams[G.me], 56); });
      });
      Object.keys(R.UNIT).forEach(function (id) { if (R.UNIT[id].faction === me.faction && R.UNIT[id].role !== 'wagon') jobs.push(function () { A.icon('unit', id, me.faction, teams[G.me], 56); }); });
      // pierwsze klatki jednostek startowych, żeby nie dopiekały się w trakcie gry
      var seen = {};
      G.ents.forEach(function (e) {
        if (e.kind !== 'unit' || seen[e.type + e.owner]) return;
        seen[e.type + e.owner] = 1;
        jobs.push(function () { for (var d = 0; d < 8; d++) A.bakeFrame(e.type, teams[e.owner], 'idle', d, 0); });
      });
    }
    return jobs;
  };
  R.prepareArt = function (G) { R.artJobs(G).forEach(function (j) { j(); }); };

  R.createRenderer = function (canvas, G) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    R.prepareArt(G);
    var map = G.map, MW = map.w, MH = map.h, Mg = A.MARG;
    var terr = A.terrain(G), ox = terr.ox, oy = terr.oy, teams = A.teams(G);
    var dpr = 1, W = canvas.width, Hc = canvas.height;
    var cx = MW / 2, cy = MH / 2, k = K0;
    var animT = 0, lastT = 0, shown = 0, frameMs = 0;
    var ust = new Map(), corpses = [], parts = [], pings = [], scorch = [], stumps = [], seenFx = new WeakSet(), knownTrees = new Map();
    var prng = R.rng(987654321);                          // losowość efektów (poza symulacją)
    function rnd() { return prng(); }
    // mgła: wartości wygładzane w czasie, rysowane z rozmyciem
    var FW = MW + 2 * Mg, FH = MH + 2 * Mg, fogA = new Float32Array(MW * MH).fill(1), fogC = document.createElement('canvas');
    fogC.width = FW; fogC.height = FH;
    var fogG = fogC.getContext('2d'), fogImg = fogG.createImageData(FW, FH);
    var water = A.waterPattern(), wpat = null;
    var vig = null;

    // ---- rzut ----
    function iso(x, y) { return [ox + (x - y) * HW, oy + (x + y) * HH]; }
    function unIso(X, Y) { var a = (X - ox) / HW, b = (Y - oy) / HH; return { x: (a + b) / 2, y: (b - a) / 2 }; }
    function focusIso() { return iso(cx, cy); }
    function toScreen(x, y, hpx) { var p = iso(x, y), f = focusIso(); return [(p[0] - f[0]) * k + W / 2, (p[1] - f[1]) * k + Hc / 2 - (hpx || 0) * k]; }
    function worldOf(sx, sy) { var f = focusIso(); return unIso((sx - W / 2) / k + f[0], (sy - Hc / 2) / k + f[1]); }
    function clampFocus() { cx = clamp(cx, 0, MW); cy = clamp(cy, 0, MH); }
    function setWorld() { var f = focusIso(); ctx.setTransform(k * dpr, 0, 0, k * dpr, (W / 2 - f[0] * k) * dpr, (Hc / 2 - f[1] * k) * dpr); }
    function setScreen() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function ellipsePath(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, TAU); }
    function footprintPath(tx, ty, s, grow) {
      grow = grow || 0;
      var pts = [toScreen(tx - grow, ty - grow, 0), toScreen(tx + s + grow, ty - grow, 0), toScreen(tx + s + grow, ty + s + grow, 0), toScreen(tx - grow, ty + s + grow, 0)];
      ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath();
    }
    function drawSpr(spr, sx, sy, s) {
      var f = k * (s || 1) / spr.q;
      ctx.drawImage(spr.c, spr.x, spr.y, spr.w, spr.h, sx - spr.ax * f, sy - spr.ay * f, spr.w * f, spr.h * f);
    }

    // ---- stan animacji jednostek ----
    function dirOf(dx, dy) { return Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) & 7; }
    function animate(e, t) {
      var st = ust.get(e.id);
      if (!st) { st = { dir: (e.id * 3) & 7, lx: e.x, ly: e.y, x: e.x, y: e.y, type: e.type, owner: e.owner, role: e.def.role }; ust.set(e.id, st); }
      var dx = e.x - st.lx, dy = e.y - st.ly, o = e.order || {}, d = e.def, anim = 'idle', fr = 0, n, tg = null;
      if (dx * dx + dy * dy > 0.0004) { st.dir = dirOf(dx, dy); st.lx = e.x; st.ly = e.y; }
      st.x = e.x; st.y = e.y; st.seen = t;
      if (e.moving) {
        anim = d.role === 'worker' && e.carryAmt > 0 ? (e.carry === 'gold' ? 'walkG' : 'walkW') : 'walk';
        n = A.frames(anim); fr = Math.floor(fract(t * d.speed * (d.role === 'cavalry' ? 0.42 : 0.62) + e.id * 0.137) * n) % n;
      } else if (o.type === 'attack' && (tg = G.ents.get(o.target)) && !tg.dead) {
        st.dir = dirOf(tg.x - e.x, tg.y - e.y);
        anim = 'attack'; n = A.frames(anim);
        fr = Math.min(n - 1, Math.floor(fract((d.cd - e.cd) / d.cd + 0.55) * n));
      } else if (o.type === 'gather' && o.phase === 'harvest' && (tg = G.ents.get(o.res))) {
        st.dir = dirOf(tg.x - e.x, tg.y - e.y);
        anim = tg.res === 'gold' ? 'workP' : 'work'; n = A.frames(anim); fr = Math.floor(fract(t * 1.25 + e.id * 0.37) * n) % n;
      } else if (e.building && o.type === 'build' && (tg = G.ents.get(o.bld))) {
        st.dir = dirOf(tg.x - e.x, tg.y - e.y);
        anim = 'workH'; n = A.frames(anim); fr = Math.floor(fract(t * 1.5 + e.id * 0.37) * n) % n;
      }
      return A.unitFrame(e.type, teams[e.owner], anim, st.dir, fr);
    }

    // ---- cząstki: dym, ogień, kurz, iskry, pociski ----
    // Cząstka trzyma pozycję w świecie (wx, wy) i przesunięcie w pikselach przy skali 1 (px, py).
    function emit(o) { if (parts.length < 420) parts.push(o); }
    function smokeAt(wx, wy, px, py, col, size, life, rise) {
      emit({ wx: wx, wy: wy, px: px + (rnd() - 0.5) * 3, py: py, vx: 4 + rnd() * 5, vy: -(rise || 14) - rnd() * 6, t: 0, max: life || 2.2, s0: size * 0.5, s1: size * 2.2, col: col || '#b8b4ac', a: 0.5 });
    }
    function burst(wx, wy, h, n, col, speed, life, add, size) {
      for (var i = 0; i < n; i++) {
        var an = rnd() * TAU, sp = speed * (0.4 + rnd() * 0.8);
        emit({ wx: wx, wy: wy, px: 0, py: -h, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp * 0.6 - speed * 0.5, g: speed * 1.6, t: 0, max: life * (0.6 + rnd() * 0.6), s0: size || 3, s1: (size || 3) * 0.6, col: col, a: 0.95, add: add });
      }
    }
    function handleFx(t) {
      (G.fx || []).forEach(function (f) {
        if (seenFx.has(f)) return;
        seenFx.add(f);
        if (f.k === 'shot') {
          var dist = Math.hypot(f.x2 - f.x1, f.y2 - f.y1), big = f.ranged && dist > 5.3, dx = (f.x2 - f.x1) / (dist || 1), dy = (f.y2 - f.y1) / (dist || 1);
          if (f.ranged) {
            var mx = f.x1 + dx * 0.45, my = f.y1 + dy * 0.45, hgt = big ? 30 : 26;
            emit({ wx: mx, wy: my, px: 0, py: -hgt, vx: 0, vy: 0, t: 0, max: 0.1, s0: big ? 16 : 8, s1: big ? 22 : 10, col: '#ffe9a8', a: 1, add: true });
            for (var i = 0; i < (big ? 7 : 3); i++) smokeAt(mx + dx * 0.2 * i / 3, my + dy * 0.2 * i / 3, 0, -hgt, '#d8d4cc', big ? 9 : 5, big ? 2.6 : 1.5, 6);
            emit({ shot: true, x1: mx, y1: my, x2: f.x2, y2: f.y2, h: hgt, t: 0, max: clamp(dist * 0.022, 0.07, 0.2), big: big });
            if (big) { burst(f.x2, f.y2, 4, 9, '#6a5a44', 46, 0.7, false, 3); smokeAt(f.x2, f.y2, 0, -6, '#8a7a62', 10, 1.4, 8); }
            else burst(f.x2, f.y2, 16, 2, '#d8c8a0', 20, 0.25, false, 2);
          } else {
            burst(f.x2, f.y2, 20, 3, '#fff2c0', 30, 0.2, true, 2);
          }
        } else if (f.k === 'boom') {
          if (f.big) {
            for (var b = 0; b < 16; b++) smokeAt(f.x + (rnd() - 0.5) * 1.6, f.y + (rnd() - 0.5) * 1.6, 0, -8 - rnd() * 30, b & 1 ? '#3a3632' : '#8a8278', 16, 2.6 + rnd(), 16);
            burst(f.x, f.y, 14, 26, '#5a4630', 90, 1.0, false, 4); burst(f.x, f.y, 20, 14, '#ffb050', 70, 0.5, true, 5);
            scorch.push({ x: f.x, y: f.y, r: 1.2, t: t });
          } else burst(f.x, f.y, 4, 5, '#8a7a5a', 22, 0.5, false, 3);
        } else if (f.k === 'done') {
          burst(f.x, f.y, 30, 18, '#ffe28a', 60, 0.9, true, 3);
          pings.push({ x: f.x, y: f.y, t: t, col: '#ffe28a', r: 1.6 });
        }
      });
    }
    function ambient(list, dt, t) {
      list.forEach(function (it) {
        if (it.kind !== 'bld') return;
        var e = it.e, an = it.spr.anchors || {}, f = 1 / it.spr.q, hpf = e.hp / e.maxHp;
        if (e.complete && an.smoke) an.smoke.forEach(function (p, i) {
          var rate = e.type === 'forge' || e.type === 'workshop' ? 5 : 1.6;
          if (rnd() < rate * dt) smokeAt(e.x, e.y, (p[0] - it.spr.ax) * f, (p[1] - it.spr.ay) * f, e.type === 'forge' ? '#6e6a66' : '#c2beb6', 5, 2.6, 13);
        });
        if (e.complete && an.fire) an.fire.forEach(function (p) {
          if (rnd() < 9 * dt) emit({ wx: e.x, wy: e.y, px: (p[0] - it.spr.ax) * f + (rnd() - 0.5) * 4, py: (p[1] - it.spr.ay) * f, vx: (rnd() - 0.5) * 4, vy: -16 - rnd() * 10, t: 0, max: 0.5, s0: 5, s1: 1.5, col: rnd() < 0.5 ? '#ffb040' : '#ff7a20', a: 0.9, add: true });
        });
        if (e.complete && hpf < 0.6) {                          // uszkodzony budynek dymi, a mocno uszkodzony płonie
          var top = it.spr.ay * f, wdt = e.size * 22;
          if (rnd() < (hpf < 0.3 ? 9 : 4) * dt) smokeAt(e.x, e.y, (rnd() - 0.5) * wdt, -top * (0.35 + rnd() * 0.4), '#3e3a36', 8, 2.8, 18);
          if (hpf < 0.35 && rnd() < 14 * dt) emit({ wx: e.x, wy: e.y, px: (rnd() - 0.5) * wdt, py: -top * (0.2 + rnd() * 0.45), vx: (rnd() - 0.5) * 6, vy: -22 - rnd() * 12, t: 0, max: 0.55, s0: 8, s1: 2, col: rnd() < 0.5 ? '#ffb040' : '#ff6a1a', a: 0.95, add: true });
        }
        if (!e.complete && rnd() < 1.2 * dt) burst(e.x + (rnd() - 0.5) * e.size * 0.6, e.y + (rnd() - 0.5) * e.size * 0.6, 6, 2, '#c9b48a', 12, 0.5, false, 2);
      });
    }
    function drawParts(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i]; p.t += dt;
        if (p.t >= p.max) { parts.splice(i, 1); continue; }
        var u = p.t / p.max;
        if (p.shot) {
          var a = toScreen(p.x1 + (p.x2 - p.x1) * u, p.y1 + (p.y2 - p.y1) * u, p.h * (1 - u) + 14 * u + Math.sin(u * Math.PI) * (p.big ? 18 : 2));
          var b = toScreen(p.x1 + (p.x2 - p.x1) * Math.max(0, u - 0.25), p.y1 + (p.y2 - p.y1) * Math.max(0, u - 0.25), p.h * (1 - u) + 14 * u + Math.sin(Math.max(0, u - 0.25) * Math.PI) * (p.big ? 18 : 2));
          if (p.big) { ctx.fillStyle = '#1c1a18'; ctx.beginPath(); ctx.arc(a[0], a[1], 2.6 * k, 0, TAU); ctx.fill(); }
          else { ctx.strokeStyle = 'rgba(255,244,200,0.85)'; ctx.lineWidth = 1.3 * k; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(a[0], a[1]); ctx.stroke(); }
          continue;
        }
        p.px += p.vx * dt; p.py += p.vy * dt; if (p.g) p.vy += p.g * dt;
        var s = toScreen(p.wx, p.wy, 0), sz = (p.s0 + (p.s1 - p.s0) * u) * k, al = p.a * (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85);
        ctx.globalAlpha = clamp(al, 0, 1);
        if (p.add) ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(puff(p.col), s[0] + p.px * k - sz, s[1] + p.py * k - sz, sz * 2, sz * 2);
        if (p.add) ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    }
    // Powiewająca chorągiew w barwach gracza.
    function drawFlag(x, y, team, t, seed) {
      var L = 21 * k, Hf = 12 * k, n = 6, top = [], bot = [], i;
      for (i = 0; i <= n; i++) {
        var u = i / n, wv = Math.sin(t * 5.2 - u * 4.6 + seed) * 2.3 * k * u, dr = u * u * 2.5 * k;
        top.push([x + u * L, y + wv + dr]); bot.push([x + u * L * 0.97, y + Hf + wv * 1.15 + dr]);
      }
      function band(a, b, col) {
        ctx.beginPath();
        for (i = 0; i <= n; i++) { var p = top[i], q = bot[i]; ctx[i ? 'lineTo' : 'moveTo'](p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a); }
        for (i = n; i >= 0; i--) { var p2 = top[i], q2 = bot[i]; ctx.lineTo(p2[0] + (q2[0] - p2[0]) * b, p2[1] + (q2[1] - p2[1]) * b); }
        ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      }
      band(0, 1, team.color); band(0.36, 0.64, team.trim);
      ctx.beginPath();
      for (i = 0; i <= n; i++) ctx[i ? 'lineTo' : 'moveTo'](top[i][0], top[i][1]);
      for (i = n; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
      ctx.closePath(); ctx.strokeStyle = 'rgba(20,12,8,0.55)'; ctx.lineWidth = 1; ctx.stroke();
      // cieniowanie fałd
      for (i = 0; i < n; i++) { var sh = Math.cos(t * 5.2 - (i + 0.5) / n * 4.6 + seed); ctx.fillStyle = sh > 0 ? 'rgba(255,255,255,' + 0.14 * sh + ')' : 'rgba(0,0,0,' + -0.2 * sh + ')'; ctx.beginPath(); ctx.moveTo(top[i][0], top[i][1]); ctx.lineTo(top[i + 1][0], top[i + 1][1]); ctx.lineTo(bot[i + 1][0], bot[i + 1][1]); ctx.lineTo(bot[i][0], bot[i][1]); ctx.fill(); }
    }

    // ---- lista widocznych obiektów z pozycją na ekranie, posortowana po głębokości ----
    function push(out, it) {
      var f = k * it.s / it.spr.q, left = it.sx - it.spr.ax * f, top = it.sy - it.spr.ay * f;
      if (left + it.spr.w * f < 0 || left > W || top + it.spr.h * f < 0 || top > Hc) return;
      out.push(it);
    }
    function entries(t) {
      var out = [], p, alive = new Set(), trees = new Set();
      G.ents.forEach(function (e) {
        if (e.kind === 'res' && e.sub === 'tree' && !e.dead) { trees.add(e.id); if (!knownTrees.has(e.id)) knownTrees.set(e.id, [e.tx, e.ty]); }
        if (e.dead || !G.visible(e)) return;
        var it = { e: e, kind: e.kind, spr: null, sx: 0, sy: 0, s: 1, depth: 0, rank: 0 };
        if (e.kind === 'unit') {
          alive.add(e.id);
          it.spr = animate(e, t); p = toScreen(e.x, e.y, 0); it.depth = e.x + e.y; it.rank = 2;
        } else if (e.kind === 'bld') {
          var P = G.players[e.owner];
          it.spr = e.complete ? A.building(e.type, (P && P.faction) || 'rz', teams[e.owner] || teams[0]) : A.site(e.size, e.progress < 0.34 ? 0 : (e.progress < 0.67 ? 1 : 2));
          p = toScreen(e.x, e.y, 0); it.depth = e.x + e.y; it.rank = 1;
        } else if (e.sub === 'mine') {
          it.spr = A.mine(); p = toScreen(e.tx + e.size / 2, e.ty + e.size / 2, 0); it.depth = e.tx + e.ty + e.size; it.rank = 0;
        } else {
          var tf = A.treeFor(e.tx, e.ty);
          it.spr = A.tree(tf.sp, tf.seed);
          p = toScreen(e.tx + 0.3 + R.hash(e.tx, e.ty, 21) * 0.4, e.ty + 0.3 + R.hash(e.tx, e.ty, 22) * 0.4, 0);
          it.s = (0.62 + 0.2 * R.hash(e.tx, e.ty, 23)) * (0.82 + 0.18 * clamp(e.amount / e.maxAmount, 0, 1));
          it.depth = e.tx + e.ty + 1; it.rank = 0;
        }
        it.sx = p[0]; it.sy = p[1];
        push(out, it);
      });
      // zniknięcia: poległe jednostki zostawiają ciało, ścięte drzewa pień
      ust.forEach(function (st, id) {
        if (alive.has(id)) return;
        var e = G.ents.get(id);
        if ((!e || e.dead) && t - st.seen < 0.5 && !(G.vanished && G.vanished.has(id))) corpses.push({ type: st.type, owner: st.owner, dir: st.dir, x: st.x, y: st.y, t: t });
        if (!e || e.dead || t - st.seen > 1) ust.delete(id);
      });
      knownTrees.forEach(function (pos, id) { if (!trees.has(id)) { stumps.push({ x: pos[0] + 0.5, y: pos[1] + 0.5 }); knownTrees.delete(id); } });
      for (var c = corpses.length - 1; c >= 0; c--) {
        var cp = corpses[c], age = t - cp.t;
        if (age > 14) { corpses.splice(c, 1); continue; }
        var n = A.frames('die'), spr = A.unitFrame(cp.type, teams[cp.owner], 'die', cp.dir, Math.min(n - 1, Math.floor(age / 0.55 * n)));
        p = toScreen(cp.x, cp.y, 0);
        push(out, { kind: 'corpse', spr: spr, sx: p[0], sy: p[1], s: 1, depth: cp.x + cp.y - 0.3, rank: 0, alpha: age > 11 ? 1 - (age - 11) / 3 : 1 });
      }
      stumps.forEach(function (s) { p = toScreen(s.x, s.y, 0); push(out, { kind: 'decor', spr: A.stump(), sx: p[0], sy: p[1], s: 1, depth: s.x + s.y, rank: 0 }); });
      terr.decor.forEach(function (d) {
        p = toScreen(d.x, d.y, 0);
        if (p[0] < -360 * k || p[0] > W + 360 * k || p[1] < -80 * k || p[1] > Hc + 380 * k) return;
        var spr = d.kind === 'rock' ? A.rock(d.v) : (d.kind === 'tree' ? A.tree(d.v.sp, d.v.seed) : A.decor(d.v, d.seed));
        if (d.kind !== 'rock') spr = dimmed(spr);
        push(out, { kind: 'decor', spr: spr, sx: p[0], sy: p[1], s: d.s || 1, depth: d.x + d.y, rank: 0, mark: d.kind === 'mark' });
      });
      out.sort(function (a, b) { return (a.depth - b.depth) || (a.rank - b.rank); });
      return out;
    }

    // ---- woda, teren, mgła ----
    function drawWater(t) {
      var c = [iso(-Mg, -Mg), iso(MW + Mg, -Mg), iso(MW + Mg, MH + Mg), iso(-Mg, MH + Mg)];
      ctx.beginPath(); c.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath();
      ctx.fillStyle = DEEP; ctx.fill();
      if (!wpat) wpat = ctx.createPattern(water, 'repeat');
      var f = focusIso(), vx = f[0] - W / (2 * k), vy = f[1] - Hc / (2 * k), vw = W / k, vh = Hc / k;
      ctx.save(); ctx.clip();
      [[9, 4, 1], [-6, 7, 0.6]].forEach(function (L) {
        var dx = (t * L[0]) % 128, dy = (t * L[1]) % 128;
        ctx.save(); ctx.translate(dx, dy); ctx.globalAlpha = L[2]; ctx.fillStyle = wpat; ctx.fillRect(vx - dx - 2, vy - dy - 2, vw + 4, vh + 4); ctx.restore();
      });
      ctx.restore(); ctx.globalAlpha = 1;
    }
    // Woda jest rysowana tylko wtedy, gdy w kadrze (z zapasem) leży choć jeden kafelek wody.
    var wbox = null;
    (function () {
      for (var j = 0; j < MH; j++) for (var i = 0; i < MW; i++) if (map.terrain[j * MW + i] === R.TERRAIN.WATER) {
        if (!wbox) wbox = { x0: i, y0: j, x1: i, y1: j };
        wbox.x0 = Math.min(wbox.x0, i); wbox.x1 = Math.max(wbox.x1, i); wbox.y0 = Math.min(wbox.y0, j); wbox.y1 = Math.max(wbox.y1, j);
      }
      if (wbox) { if (wbox.x0 === 0) wbox.x0 = -Mg; if (wbox.y0 === 0) wbox.y0 = -Mg; if (wbox.x1 === MW - 1) wbox.x1 = MW + Mg; if (wbox.y1 === MH - 1) wbox.y1 = MH + Mg; }
    })();
    function waterNear() {
      if (!wbox) return false;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      [worldOf(0, 0), worldOf(W, 0), worldOf(W, Hc), worldOf(0, Hc)].forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
      return x1 >= wbox.x0 - 1 && x0 <= wbox.x1 + 2 && y1 >= wbox.y0 - 1 && y0 <= wbox.y1 + 2;
    }
    function drawTerrain() {
      var f = focusIso(), hw = W / (2 * k), hh = Hc / (2 * k), cw = terr.cv.width, ch = terr.cv.height;
      var x0 = clamp(Math.floor(f[0] - hw) - 2, 0, cw), y0 = clamp(Math.floor(f[1] - hh) - 2, 0, ch);
      var x1 = clamp(Math.ceil(f[0] + hw) + 2, 0, cw), y1 = clamp(Math.ceil(f[1] + hh) + 2, 0, ch);
      if (x1 > x0 && y1 > y0) ctx.drawImage(terr.cv, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
    function drawFog(dt) {
      var D = fogImg.data, i, j, kf = Math.min(1, dt * 5);
      for (i = 0; i < MW * MH; i++) { var f = map.fog[i], tg = f === 2 ? 0 : (f === 1 ? 0.46 : 1); fogA[i] += (tg - fogA[i]) * kf; }
      for (j = 0; j < FH; j++) {
        var cj = clamp(j - Mg, 0, MH - 1);
        for (i = 0; i < FW; i++) { var o = (j * FW + i) * 4; D[o] = 6; D[o + 1] = 8; D[o + 2] = 10; D[o + 3] = fogA[cj * MW + clamp(i - Mg, 0, MW - 1)] * 255; }
      }
      fogG.putImageData(fogImg, 0, 0);
      var fo = focusIso(), e = (W / 2 - fo[0] * k + ox * k) * dpr, f2 = (Hc / 2 - fo[1] * k + oy * k) * dpr, s = k * dpr;
      ctx.setTransform(HW * s, HH * s, -HW * s, HH * s, e, f2);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
      ctx.drawImage(fogC, -Mg, -Mg);
      setScreen();
    }

    // ---- warstwa na ziemi ----
    function drawGround(list, sel, ghost, t) {
      scorch.forEach(function (s) { var p = toScreen(s.x, s.y, 0), a = clamp(1 - (t - s.t) / 40, 0, 1) * 0.5; ellipsePath(p[0], p[1], s.r * HW * SQ2 * k, s.r * HH * SQ2 * k); ctx.fillStyle = 'rgba(18,14,10,' + a + ')'; ctx.fill(); });
      list.forEach(function (it) {
        var e = it.e;
        if (it.kind === 'bld') { var y = A.yard(e.size), f = k; ctx.drawImage(y.c, it.sx - y.w / 2 * f, it.sy - y.h / 2 * f, y.w * f, y.h * f); }
      });
      list.forEach(function (it) {
        var e = it.e;
        if (!e || !sel.has(e.id)) return;
        var col = e.owner === G.me ? SEL_OWN : SEL_ENEMY, team = teams[e.owner];
        if (it.kind === 'unit') {
          var r = unitRadius(e.def) + 0.1, rx = r * HW * SQ2 * k, ry = r * HH * SQ2 * k;
          ellipsePath(it.sx, it.sy, rx, ry); ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(10,8,6,0.55)'; ctx.stroke();
          ellipsePath(it.sx, it.sy, rx, ry); ctx.lineWidth = 1.8; ctx.strokeStyle = col; ctx.stroke();
          if (team) { ellipsePath(it.sx, it.sy, rx - 2.4, ry - 1.4); ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(team.color, 0.9); ctx.stroke(); }
        } else if (it.kind === 'bld') {
          footprintPath(e.tx, e.ty, e.size, 0.12); ctx.lineWidth = 3.6; ctx.strokeStyle = 'rgba(10,8,6,0.55)'; ctx.stroke();
          footprintPath(e.tx, e.ty, e.size, 0.12); ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
          if (e.rally && e.owner === G.me) {
            var a = toScreen(e.x, e.y, 0), b = toScreen(e.rally.x, e.rally.y, 0);
            ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(244,247,232,0.6)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
            ctx.strokeStyle = '#2a1c10'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0], b[1] - 26 * k); ctx.stroke();
            drawFlag(b[0], b[1] - 26 * k, team, t, 1.3);
          }
        } else if (e.kind === 'res') {
          var rr = e.sub === 'mine' ? 1.15 : 0.45; ellipsePath(it.sx, it.sy, rr * HW * SQ2 * k, rr * HH * SQ2 * k); ctx.lineWidth = 1.6; ctx.strokeStyle = '#f2d878'; ctx.stroke();
        }
      });
      // znaczniki celów misji: pulsujący pierścień i złota chorągiewka
      if (G.scenario && G.scenario.obj) G.scenario.obj.forEach(function (o, oi) {
        if (o.done || o.optional) return;
        [o.at, o.dest].forEach(function (pt, pi) {
          if (!pt) return;
          var p = toScreen(pt.x, pt.y, 0), ph = (t * 1.6 + oi * 0.3 + pi * 0.5) % 1, base = pi ? 1.4 : 1.1;
          for (var rr = 0; rr < 2; rr++) {
            var u = (ph + rr * 0.5) % 1, r = base * (0.6 + u * 0.8);
            ellipsePath(p[0], p[1], r * HW * SQ2 * k, r * HH * SQ2 * k);
            ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(255,214,90,' + (0.85 * (1 - u)).toFixed(3) + ')'; ctx.stroke();
          }
          if (pi || !o.text.match(/wozy/)) {
            ctx.strokeStyle = '#2a1c10'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], p[1] - 34 * k); ctx.stroke();
            drawFlag(p[0], p[1] - 34 * k, { color: '#e8b830', trim: '#7a1a20' }, t, oi * 2 + pi);
          }
        });
      });
      pings = pings.filter(function (pg) {
        var u = (t - pg.t) / 0.6; if (u >= 1) return false;
        var p = toScreen(pg.x, pg.y, 0), r = (pg.r || 0.55) * (1 - u * 0.7);
        ellipsePath(p[0], p[1], r * HW * SQ2 * k, r * HH * SQ2 * k); ctx.lineWidth = 2.2; ctx.strokeStyle = rgba(pg.col, 1 - u); ctx.stroke();
        return true;
      });
      if (ghost) {
        var Sg = R.BUILDINGS[ghost.type].size;
        footprintPath(ghost.tx, ghost.ty, Sg, 0);
        ctx.fillStyle = ghost.valid ? 'rgba(110,230,110,0.3)' : 'rgba(235,70,60,0.36)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = ghost.valid ? '#b9ffad' : '#ff8a7a'; ctx.stroke();
      }
    }

    // ---- sprite'y, sylwetki, chorągwie ----
    function coveredAt(o, px, py) {
      var spr = o.spr, f = k * o.s / spr.q, lx = Math.floor((px - (o.sx - spr.ax * f)) / f), ly = Math.floor((py - (o.sy - spr.ay * f)) / f);
      if (lx < 0 || ly < 0 || lx >= spr.w || ly >= spr.h) return false;
      return alphaOf(spr)[ly * spr.w + lx] > 170;
    }
    function drawSprites(list, t) {
      var i, it;
      for (i = 0; i < list.length; i++) {
        it = list[i];
        if (it.alpha !== undefined) ctx.globalAlpha = clamp(it.alpha, 0, 1);
        drawSpr(it.spr, it.sx, it.sy, it.s);
        if (it.alpha !== undefined) ctx.globalAlpha = 1;
        if (it.kind === 'bld' && it.e.complete && it.spr.anchors && it.spr.anchors.flag) {
          var f = k / it.spr.q, team = teams[it.e.owner] || teams[0];
          for (var a = 0; a < it.spr.anchors.flag.length; a++) { var p = it.spr.anchors.flag[a]; drawFlag(it.sx + (p[0] - it.spr.ax) * f, it.sy + (p[1] - it.spr.ay) * f, team, t, it.e.id + a); }
        }
      }
      // jednostki zasłonięte przez coś bliższego kamerze: sylwetka w barwie gracza
      for (i = 0; i < list.length; i++) {
        it = list[i];
        if (it.kind !== 'unit') continue;
        var px = it.sx, py = it.sy - unitTop(it.e.def) * 0.45 * k;
        for (var j = i + 1; j < list.length; j++) {
          var o = list[j];
          if (o.kind === 'unit' || o.kind === 'corpse' || !coveredAt(o, px, py)) continue;
          ctx.globalAlpha = 0.62; drawSpr(silhouette(it.spr, (teams[it.e.owner] || teams[0]).color), it.sx, it.sy, 1); ctx.globalAlpha = 1;
          break;
        }
      }
    }

    // ---- nakładka ekranowa ----
    function bar(x, y, w, frac, c1, c2) {
      x = Math.round(x - w / 2); y = Math.round(y);
      ctx.fillStyle = 'rgba(12,9,6,0.85)'; ctx.fillRect(x - 1, y - 1, w + 2, 6);
      var fw = Math.max(0, Math.round(w * clamp(frac, 0, 1)));
      ctx.fillStyle = c1; ctx.fillRect(x, y, fw, 4);
      ctx.fillStyle = c2; ctx.fillRect(x, y, fw, 1.5);
    }
    function hpBar(x, y, w, f) {
      if (f > 0.6) bar(x, y, w, f, '#3fa53a', '#8be07a'); else if (f > 0.3) bar(x, y, w, f, '#d9a521', '#ffe07a'); else bar(x, y, w, f, '#c8322a', '#ff8a7a');
    }
    function drawOverlay(list, sel, v) {
      list.forEach(function (it) {
        var e = it.e; if (!e) return;
        if (it.kind === 'unit') {
          if (e.hp < e.maxHp || sel.has(e.id) || e.tag === 'convoy') hpBar(it.sx, it.sy - (unitTop(e.def) + 8) * k, e.def.role === 'cavalry' || e.def.role === 'artillery' || e.def.role === 'wagon' ? 30 : 22, e.hp / e.maxHp);
        } else if (it.kind === 'bld') {
          var bw = 30 + (e.size - 2) * 14, top = it.sy - Math.min(it.spr.top || 60, 60 + e.size * 34) * k - 8;
          if (!e.complete) bar(it.sx, top - 8, bw, e.progress || 0, '#c9a03a', '#ffe59a');
          else if (e.queue && e.queue.length) bar(it.sx, top - 8, bw, 1 - e.queue[0].left / e.queue[0].total, '#3f8fd0', '#a8d8ff');
          if (e.hp < e.maxHp || sel.has(e.id)) hpBar(it.sx, top, bw, e.hp / e.maxHp);
        }
      });
      if (v.drag) {
        var d = v.drag, x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
        ctx.fillStyle = 'rgba(244,247,232,0.08)'; ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(10,8,6,0.6)'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
        ctx.strokeStyle = SEL_OWN; ctx.lineWidth = 1.2; ctx.strokeRect(x, y, w, h);
      }
      if (!vig || vig.width !== Math.ceil(W) || vig.height !== Math.ceil(Hc)) {
        vig = document.createElement('canvas'); vig.width = Math.ceil(W); vig.height = Math.ceil(Hc);
        var vg = vig.getContext('2d'), gr = vg.createRadialGradient(vig.width / 2, vig.height / 2, Math.min(vig.width, vig.height) * 0.35, vig.width / 2, vig.height / 2, Math.hypot(vig.width, vig.height) / 2);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(8,5,2,0.42)'); vg.fillStyle = gr; vg.fillRect(0, 0, vig.width, vig.height);
      }
      ctx.drawImage(vig, 0, 0, W, Hc);
    }

    // ---- kamera ----
    function center(tx, ty) { cx = tx; cy = ty; clampFocus(); }
    function panPx(dx, dy) { var f = focusIso(), w = unIso(f[0] - dx / k, f[1] - dy / k); cx = w.x; cy = w.y; clampFocus(); }
    // Zoom wokół punktu ekranu (sx, sy): to, co pod kursorem, zostaje pod kursorem.
    function zoom(deltaY, sx, sy) {
      var before = sx === undefined ? null : worldOf(sx, sy);
      k = clamp(k * Math.exp(-deltaY * 0.0012), K_MIN, K_MAX);
      if (before) { var after = worldOf(sx, sy); cx += before.x - after.x; cy += before.y - after.y; clampFocus(); }
    }
    function resize(w, h, ratio) { W = w; Hc = h; dpr = ratio || 1; wpat = null; }
    function focus() { return { x: cx, y: cy, zoom: k }; }

    // ---- wskazywanie ----
    function hitUnit(it, px, py) {
      var role = it.e.def.role, half = (role === 'cavalry' ? 22 : (role === 'artillery' || role === 'wagon' ? 30 : 12)) * k;
      return Math.abs(px - it.sx) <= half && py <= it.sy + 5 * k && py >= it.sy - unitTop(it.e.def) * k;
    }
    function hitStatic(it, px, py) {
      var e = it.e, g = worldOf(px, py), sz = e.size || 1;
      if (g.x >= e.tx && g.x < e.tx + sz && g.y >= e.ty && g.y < e.ty + sz) return true;
      return coveredAt(it, px, py);
    }
    function pick(sx, sy) {
      var list = entries(animT), i, it;
      for (i = list.length - 1; i >= 0; i--) { it = list[i]; if (it.kind === 'unit' && hitUnit(it, sx, sy)) return it.e; }
      for (i = list.length - 1; i >= 0; i--) { it = list[i]; if ((it.kind === 'bld' || it.kind === 'res') && hitStatic(it, sx, sy)) return it.e; }
      return null;
    }
    function screenOf(tx, ty, h) { var p = toScreen(tx, ty, (h || 0) * ZPX); return { x: p[0], y: p[1] }; }
    function viewPoly() { return [worldOf(0, 0), worldOf(W, 0), worldOf(W, Hc), worldOf(0, Hc)]; }
    function viewRect() {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      viewPoly().forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
      return { x0: clamp(x0, 0, MW), y0: clamp(y0, 0, MH), x1: clamp(x1, 0, MW), y1: clamp(y1, 0, MH) };
    }
    function pixelAt(sx, sy) { return Array.from(ctx.getImageData(Math.round(sx * dpr), Math.round(sy * dpr), 1, 1).data); }
    function ping(x, y, col) { pings.push({ x: x, y: y, t: animT, col: col || '#b9ffad' }); }

    // ---- rysowanie klatki ----
    function draw(v) {
      v = v || {};
      var t0 = performance.now(), t = v.t || 0, sel = new Set(v.sel || []), dt = clamp(t - lastT, 0, 0.1);
      animT = t; lastT = t;
      A.syncLeft = 1;
      setScreen();
      ctx.fillStyle = VOID; ctx.fillRect(0, 0, W, Hc);
      setWorld();
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = k < 0.95 ? 'medium' : 'low';
      if (waterNear()) drawWater(t);
      drawTerrain();
      setScreen();
      handleFx(t);
      var list = entries(t);
      drawGround(list, sel, v.ghost, t);
      drawSprites(list, t);
      if (v.ghost) {
        var gh = v.ghost, P = G.players[G.me], spr = A.building(gh.type, (P && P.faction) || 'rz', teams[G.me] || teams[0]), S = R.BUILDINGS[gh.type].size;
        var gp = toScreen(gh.tx + S / 2, gh.ty + S / 2, 0);
        ctx.globalAlpha = gh.valid ? 0.72 : 0.45; drawSpr(spr, gp[0], gp[1], 1); ctx.globalAlpha = 1;
      }
      ambient(list, dt, t);
      drawParts(dt);
      drawFog(dt);
      drawOverlay(list, sel, v);
      shown = list.length;
      if (A.syncLeft > 0) A.pump(Math.max(0.5, 5 - (performance.now() - t0)));   // najwyżej jedno cięższe wypalanie na klatkę
      frameMs = performance.now() - t0;
    }

    function stats() {
      var s = A.stats();
      return { mode: 'iso-2.5d', sprites: shown, terrainPx: terr.cv.width * terr.cv.height, zoom: k, frameMs: +frameMs.toFixed(2), particles: parts.length, atlasPages: s.pages, baked: s.baked, queued: s.queued, avgBakeMs: s.avgBakeMs };
    }

    return {
      draw: draw, center: center, resize: resize, panPx: panPx, zoom: zoom, ping: ping,
      worldOf: worldOf, pick: pick, screenOf: screenOf, viewRect: viewRect, viewPoly: viewPoly, pixelAt: pixelAt,
      focus: focus, vw: function () { return W; }, vh: function () { return Hc; }, stats: stats, teams: teams
    };
  };

  // Minimapa: teren, mgła, obiekty w barwach graczy i zarys widoku. Kliknięcie przesuwa kamerę.
  R.createMinimap = function (canvas, G) {
    var c = canvas.getContext('2d'), map = G.map, teams = A.teams(G);
    var cols = [[88, 128, 58], [150, 122, 78], [44, 96, 120], [118, 114, 106]];
    var base = document.createElement('canvas');
    base.width = map.w; base.height = map.h;
    var bg = base.getContext('2d'), img = bg.createImageData(map.w, map.h);
    for (var k = 0; k < map.w * map.h; k++) {
      var cc = cols[map.terrain[k]], n = 0.9 + 0.2 * R.hash(k % map.w, Math.floor(k / map.w), 3);
      img.data[k * 4] = cc[0] * n; img.data[k * 4 + 1] = cc[1] * n; img.data[k * 4 + 2] = cc[2] * n; img.data[k * 4 + 3] = 255;
    }
    bg.putImageData(img, 0, 0);
    function draw(rd) {
      var sx = canvas.width / map.w, sy = canvas.height / map.h;
      c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(base, 0, 0, canvas.width, canvas.height);
      G.ents.forEach(function (e) {
        if (e.dead || e.kind !== 'res' || e.sub !== 'tree') return;
        if (map.fog[e.ty * map.w + e.tx] === 0) return;
        c.fillStyle = '#2f5a26'; c.fillRect(e.tx * sx, e.ty * sy, sx + 0.5, sy + 0.5);
      });
      for (var j = 0; j < map.h; j++) {
        for (var i = 0; i < map.w; i++) {
          var f = map.fog[j * map.w + i];
          if (f === 2) continue;
          c.fillStyle = f === 0 ? 'rgba(6,8,10,0.96)' : 'rgba(6,8,10,0.45)';
          c.fillRect(i * sx, j * sy, sx + 0.6, sy + 0.6);
        }
      }
      G.ents.forEach(function (e) {
        if (e.dead || (e.kind === 'res' && e.sub === 'tree') || !G.visible(e)) return;
        var s = e.kind === 'bld' ? Math.max(4, e.size * sx) : (e.kind === 'res' ? 4 : 3);
        var ex = e.kind === 'res' ? e.tx + e.size / 2 : e.x, ey = e.kind === 'res' ? e.ty + e.size / 2 : e.y;
        c.fillStyle = '#0a0806'; c.fillRect(ex * sx - s / 2 - 1, ey * sy - s / 2 - 1, s + 2, s + 2);
        c.fillStyle = e.kind === 'res' ? '#f2c94c' : lighten((teams[e.owner] || teams[0]).color, e.owner === G.me ? 0.25 : 0.12);
        c.fillRect(ex * sx - s / 2, ey * sy - s / 2, s, s);
      });
      if (G.scenario && G.scenario.obj && Math.floor(performance.now() / 450) % 2 === 0) G.scenario.obj.forEach(function (o) {
        if (o.done || o.optional) return;
        [o.at, o.dest].forEach(function (pt) {
          if (!pt) return;
          c.strokeStyle = '#000'; c.lineWidth = 3; c.beginPath(); c.arc(pt.x * sx, pt.y * sy, 5, 0, Math.PI * 2); c.stroke();
          c.strokeStyle = '#ffd65a'; c.lineWidth = 2; c.beginPath(); c.arc(pt.x * sx, pt.y * sy, 5, 0, Math.PI * 2); c.stroke();
        });
      });
      var vp = rd.viewPoly ? rd.viewPoly() : null;
      if (vp) {
        c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.beginPath();
        vp.forEach(function (p, i2) { c[i2 ? 'lineTo' : 'moveTo'](p.x * sx, p.y * sy); });
        c.closePath(); c.stroke();
      }
    }
    function toTile(px, py) { return { x: px / canvas.width * map.w, y: py / canvas.height * map.h }; }
    return { draw: draw, toTile: toTile };
  };
})(RZ);
