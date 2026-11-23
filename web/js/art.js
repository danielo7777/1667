/* RZ — zasoby graficzne gry: sprite'y wypalane z modeli 3D (RZ.Bake + RZ.Models) i malowany teren.
 *  - budynki, place budowy, drzewa, skały, złoża i krajobraz: pojedyncze sprite'y z pamięcią podręczną,
 *  - jednostki: klatki animacji w 8 kierunkach pakowane do atlasów, wypalane w tle z limitem czasu na klatkę,
 *  - teren: obraz liczony piksel po pikselu (trawa, pola, drogi, brzegi, las) plus detale wektorowe,
 *  - pas krajobrazu poza granicą mapy (las, kościół, zamek, wiatrak, chaty) — tylko tło, bez wpływu na grę.
 * Moduł dotyczy wyłącznie wyglądu. Silnik (game.js) go nie zna. */
(function (R) {
  'use strict';

  var B = R.Bake, X = R.Models;
  var A = R.Art = { HW: 32, HH: 16, ZPX: 39.19, Q: 1.5, MARG: 6 };
  var HW = 32, HH = 16;
  var clamp = B.clamp, sstep = B.sstep;

  // ---------- kolory graczy ----------
  // Domyślnie barwy frakcji; gdy dwóch graczy ma tę samą frakcję, kolejny dostaje barwę zastępczą (tylko wygląd).
  var ALT = [['#c9772a', '#f4e6bf'], ['#6a3a8a', '#e8d27a'], ['#2a8a86', '#f2efe6'], ['#8a8a2a', '#2a2420']];
  A.teams = function (G) {
    var used = {}, alt = 0;
    return G.players.map(function (P) {
      var c = P.color, t = P.trim;
      if (used[c]) { c = ALT[alt % ALT.length][0]; t = ALT[alt % ALT.length][1]; alt++; }
      used[c] = 1;
      return { color: c, trim: t, key: c + t };
    });
  };

  function sprite(res) { var c = B.toCanvas(res); return { c: c, x: 0, y: 0, w: res.w, h: res.h, ax: res.ax, ay: res.ay, q: res.q, anchors: res.anchors }; }

  // ---------- sprite'y statyczne ----------
  var cache = {};
  function memo(key, make) { return cache[key] || (cache[key] = make()); }
  A.building = function (type, fid, team) {
    return memo('b|' + type + '|' + fid + '|' + team.key, function () {
      var s = sprite(B.render(X.building(type, fid, team), { q: A.Q, ss: 2 }));
      s.top = s.ay / A.Q;                                   // wysokość nad punktem zaczepienia (px przy skali 1)
      return s;
    });
  };
  A.site = function (size, stage) { return memo('s|' + size + '|' + stage, function () { var s = sprite(B.render(X.site(size, stage), { q: A.Q, ss: 2 })); s.top = s.ay / A.Q; return s; }); };
  A.tree = function (sp, seed) { return memo('t|' + sp + '|' + seed, function () { return sprite(B.render(X.tree(sp, seed), { q: A.Q, ss: 2 })); }); };
  A.stump = function () { return memo('stump', function () { return sprite(B.render(X.stump(), { q: A.Q, ss: 2 })); }); };
  A.mine = function () { return memo('mine', function () { return sprite(B.render(X.mine(), { q: A.Q, ss: 2 })); }); };
  A.rock = function (v) { return memo('r|' + v, function () { return sprite(B.render(X.rock(v), { q: A.Q, ss: 2 })); }); };
  A.decor = function (kind, seed) { return memo('d|' + kind + '|' + seed, function () { return sprite(B.render(X.decor(kind, seed), { q: kind === 'castle' || kind === 'church' ? 1.25 : A.Q, ss: 2 })); }); };
  // Gatunek i wariant drzewa dla kafelka: bory iglaste i lasy liściaste układają się w płaty.
  A.treeFor = function (tx, ty) {
    var n = B.fbm2(tx / 9 + 3.1, ty / 9 + 7.7, 2), hh = R.hash(tx, ty, 3), sp;
    if (n > 0.56) sp = hh < 0.7 ? 1 : 3; else if (n < 0.4) sp = hh < 0.75 ? 0 : 2; else sp = hh < 0.4 ? 0 : (hh < 0.6 ? 2 : (hh < 0.85 ? 1 : 3));
    return { sp: sp, seed: Math.floor(R.hash(tx, ty, 9) * 3) };
  };

  // ---------- atlasy klatek jednostek ----------
  var PAGE = 1024, pages = [], shelf = null;
  function alloc(w, h) {
    w += 2; h += 2;
    if (!shelf || shelf.x + w > PAGE) {
      var py = shelf ? shelf.y + shelf.rowH : 0, page = shelf ? shelf.page : null;
      if (!page || py + h > PAGE) { var c = document.createElement('canvas'); c.width = PAGE; c.height = PAGE; page = { c: c, g: c.getContext('2d') }; pages.push(page); py = 0; }
      shelf = { page: page, x: 0, y: py, rowH: 0 };
    }
    if (shelf.y + h > PAGE) { shelf = null; return alloc(w - 2, h - 2); }
    var out = { page: shelf.page, x: shelf.x + 1, y: shelf.y + 1 };
    shelf.x += w; if (h > shelf.rowH) shelf.rowH = h;
    return out;
  }
  var ANIM = { idle: ['idle'], walk: ['walk'], walkW: ['walkW'], walkG: ['walkG'], attack: ['attack'], work: ['work', 'axe'], workP: ['work', 'pick'], workH: ['work', 'hammer'], die: ['die'] };
  var LOOP = { walk: 1, walkW: 1, walkG: 1 };
  A.frames = function (anim) { return X.FRAMES[ANIM[anim][0]]; };
  var tabs = {}, queue = [], baked = 0, bakeMs = 0;
  function bakeCell(tab, anim, dir, fr) {
    var n = A.frames(anim), f = LOOP[anim] ? fr / n : (n > 1 ? fr / (n - 1) : 0), t0 = performance.now();
    var mesh = X.unit(tab.def, tab.team, ANIM[anim][0], f, dir * Math.PI / 4, { tool: ANIM[anim][1] });
    var res = B.render(mesh, { q: A.Q, ss: 2, outline: 0.62, ao: false, pcf: false }), slot = alloc(res.w, res.h);
    slot.page.g.putImageData(res.img, slot.x, slot.y);
    tab.cells[anim][dir * n + fr] = { c: slot.page.c, x: slot.x, y: slot.y, w: res.w, h: res.h, ax: res.ax, ay: res.ay, q: A.Q };
    baked++; bakeMs += performance.now() - t0;
  }
  function tabOf(defId, team) {
    var key = defId + '|' + team.key, tab = tabs[key];
    if (!tab) { tab = tabs[key] = { def: R.UNIT[defId], team: team, cells: {}, state: {} }; Object.keys(ANIM).forEach(function (a) { tab.cells[a] = []; tab.state[a] = []; }); }
    return tab;
  }
  A.syncLeft = 0;                                            // ile klatek wolno wypalić natychmiast w tej klatce obrazu
  // Klatka animacji jednostki. Gdy jeszcze niegotowa, trafia do kolejki, a zwracana jest najbliższa gotowa.
  A.unitFrame = function (defId, team, anim, dir, fr) {
    var tab = tabOf(defId, team), n = A.frames(anim), i = dir * n + fr, cell = tab.cells[anim][i];
    if (cell) return cell;
    if (!tab.state[anim][i]) { tab.state[anim][i] = 1; queue.push([tab, anim, dir, fr]); }
    var k;
    for (k = 0; k < n; k++) { cell = tab.cells[anim][dir * n + k]; if (cell) return cell; }
    cell = tab.cells.idle[dir];
    if (cell) return cell;
    if (A.syncLeft > 0) { A.syncLeft--; tab.state.idle[dir] = 1; bakeCell(tab, 'idle', dir, 0); return tab.cells.idle[dir]; }
    for (k = 0; k < 8; k++) { cell = tab.cells.idle[k]; if (cell) return cell; }
    tab.state.idle[dir] = 1; bakeCell(tab, 'idle', dir, 0);
    return tab.cells.idle[dir];
  };
  // Natychmiastowe wypalenie klatki (ekran ładowania).
  A.bakeFrame = function (defId, team, anim, dir, fr) {
    var tab = tabOf(defId, team), i = dir * A.frames(anim) + fr;
    if (!tab.cells[anim][i]) { tab.state[anim][i] = 1; bakeCell(tab, anim, dir, fr); }
  };
  // Wypalanie w tle: do wyczerpania budżetu czasu (ms) w tej klatce.
  A.pump = function (budget) {
    var t0 = performance.now();
    while (queue.length && performance.now() - t0 < budget) {
      var j = queue.shift();
      if (!j[0].cells[j[1]][j[2] * A.frames(j[1]) + j[3]]) bakeCell(j[0], j[1], j[2], j[3]);
    }
  };
  A.stats = function () { return { pages: pages.length, baked: baked, queued: queue.length, avgBakeMs: baked ? +(bakeMs / baked).toFixed(2) : 0, sprites: Object.keys(cache).length }; };

  // Ikona do interfejsu (budynek lub jednostka w barwach gracza) jako adres danych PNG.
  var icons = {};
  A.icon = function (kind, id, fid, team, size) {
    size = size || 56;
    var key = kind + id + fid + team.key + size;
    if (icons[key]) return icons[key];
    var res;
    if (kind === 'bld') res = B.render(X.building(id, fid, team), { q: 1, ss: 2, shadow: false });
    else res = B.render(X.unit(R.UNIT[id], team, 'idle', 0, Math.PI / 4), { q: 2.2, ss: 2, shadow: false, outline: 0.6 });
    var src = B.toCanvas(res), c = document.createElement('canvas'); c.width = size; c.height = size;
    var g = c.getContext('2d'), k = Math.min((size - 4) / src.width, (size - 4) / src.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, (size - src.width * k) / 2, (size - src.height * k) / 2, src.width * k, src.height * k);
    return (icons[key] = c.toDataURL('image/png'));
  };

  // ---------- teren ----------
  // Kafelkowalna tekstura szumu (rozmiar n, okres bazowy per) jako Float32Array 0..1.
  function noiseTex(n, per, oct, seed) {
    var t = new Float32Array(n * n), o, amp = 0.5, tot = 0, i, j;
    for (o = 0; o < oct; o++) {
      var p = per << o, sc = p / n;
      for (j = 0; j < n; j++) {
        for (i = 0; i < n; i++) {
          var x = i * sc, y = j * sc, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
          fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
          var x1 = (xi + 1) % p, y1 = (yi + 1) % p;
          var a = B.h3(xi, yi, seed + o), b = B.h3(x1, yi, seed + o), c = B.h3(xi, y1, seed + o), d = B.h3(x1, y1, seed + o);
          t[j * n + i] += amp * ((a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy);
        }
      }
      tot += amp; amp *= 0.5;
    }
    for (i = 0; i < n * n; i++) t[i] /= tot;
    return t;
  }
  var NA = null, NBt = null, GR = null, SHt = null;
  function prepTex() {
    if (NA) return;
    NA = noiseTex(256, 4, 5, 11); NBt = noiseTex(256, 16, 4, 29);
    // relief: oświetlenie fałdek terenu z lewej-góry
    SHt = new Float32Array(65536);
    for (var j = 0; j < 256; j++) for (var i = 0; i < 256; i++) {
      var hx = NBt[j * 256 + ((i + 1) & 255)] - NBt[j * 256 + ((i + 255) & 255)], hy = NBt[((j + 1) & 255) * 256 + i] - NBt[((j + 255) & 255) * 256 + i];
      SHt[j * 256 + i] = clamp(1 + (hx * 0.6 - hy * 1.0) * 1.6, 0.8, 1.2);
    }
    // ziarno trawy: kreski w przestrzeni ekranu (źdźbła stoją pionowo)
    var c = document.createElement('canvas'); c.width = 128; c.height = 128;
    var g = c.getContext('2d'), rnd = R.rng(4242);
    g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, 128, 128);
    for (var k = 0; k < 1500; k++) {
      var x = rnd() * 128, y = rnd() * 128, l = 2 + rnd() * 4, dx = (rnd() - 0.5) * 2.4, v = rnd() < 0.5 ? 96 + rnd() * 20 : 142 + rnd() * 26;
      g.strokeStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.55)'; g.lineWidth = 1;
      for (var ox = -128; ox <= 128; ox += 128) for (var oy = -128; oy <= 128; oy += 128) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + dx, y + oy - l); g.stroke(); }
    }
    var d = g.getImageData(0, 0, 128, 128).data; GR = new Float32Array(16384);
    for (k = 0; k < 16384; k++) GR[k] = d[k * 4] / 128;
  }
  function smp(t, u, v) {
    var ui = Math.floor(u), vi = Math.floor(v), fu = u - ui, fv = v - vi, a = ui & 255, b = (ui + 1) & 255, c = (vi & 255) << 8, d = ((vi + 1) & 255) << 8;
    return (t[c + a] * (1 - fu) + t[c + b] * fu) * (1 - fv) + (t[d + a] * (1 - fu) + t[d + b] * fu) * fv;
  }

  /* Maluje teren mapy. Zwraca { cv, ox, oy, decor, fields } gdzie (ox, oy) to pozycja punktu świata (0,0) na płótnie,
   * a decor to lista statycznych ozdób {kind, v, x, y} sortowanych przez renderer razem z obiektami gry. */
  // Teren zależy tylko od mapy i misji (generator jest powtarzalny), więc ostatni wynik jest zapamiętany.
  var terrMemo = { key: null, val: null };
  function terrKey(G) { return G.mapDef.id + '|' + (G.scenario ? G.scenario.def.id : '') + '|' + G.players.length; }
  A.terrain = function (G) {
    var key = terrKey(G);
    if (terrMemo.key === key) return terrMemo.val;
    var job = paintTerrain(G);
    job.steps.forEach(function (f) { f(); });
    terrMemo.val = job.result(); terrMemo.key = key;
    return terrMemo.val;
  };
  // Te same kroki osobno (ekran ładowania wykonuje je po kawałku).
  A.terrainSteps = function (G) {
    var key = terrKey(G);
    if (terrMemo.key === key) return [];
    var job = null;
    var out = [function () { job = paintTerrain(G); }];
    for (var i = 0; i < 40; i++) (function (n) { out.push(function () { if (job && job.steps[n]) job.steps[n](); }); })(i);
    out.push(function () { if (!job) return; for (var n = 40; n < job.steps.length; n++) job.steps[n](); terrMemo.val = job.result(); terrMemo.key = key; });
    return out;
  };
  function paintTerrain(G) {
    prepTex();
    var map = G.map, w = map.w, h = map.h, Mg = A.MARG, T = R.TERRAIN;
    var FW = w + 2 * Mg, FH = h + 2 * Mg, NF = 5, F = new Float32Array(FW * FH * NF);   // dirt, water, rock, forest, crop
    function fi(i, j) { return ((clamp(j, -Mg, h + Mg - 1) + Mg) * FW + clamp(i, -Mg, w + Mg - 1) + Mg) * NF; }
    function iso(x, y) { return [ox + (x - y) * HW, oy + (x + y) * HH]; }
    var CW = (w + h + 4 * Mg) * HW, CH = (w + h + 4 * Mg) * HH, ox = (h + 2 * Mg) * HW, oy = Mg * 2 * HH;
    var i, j, k;
    // krajobraz poza mapą: miejsca na kościół, zamek, wiatrak i wioskę
    var marks = [
      { kind: 'church', x: w * 0.3, y: -3.3, r: 3.0 }, { kind: 'castle', x: w + 3.3, y: h * 0.42, r: 4.2 },
      { kind: 'windmill', x: -3.0, y: h * 0.3, r: 1.9, crop: 3.2 }, { kind: 'cottage', x: w * 0.62, y: h + 2.3, r: 1.5, crop: 3.4, seed: 0 },
      { kind: 'cottage', x: w * 0.62 + 2.6, y: h + 3.5, r: 1.5, seed: 1 }, { kind: 'cottage', x: w * 0.62 - 2.4, y: h + 3.7, r: 1.5, seed: 2 },
      { kind: 'haystacks', x: w * 0.62 + 0.4, y: h + 4.6, r: 1.0, seed: 1 }, { kind: 'shrine', x: w * 0.82, y: h + 1.5, r: 0.9 },
      { kind: 'cottage', x: w + 2.4, y: h * 0.85, r: 1.5, crop: 2.6, seed: 1 }, { kind: 'haystacks', x: -2.2, y: h * 0.72, r: 1.0, crop: 2.4, seed: 0 }
    ];
    for (j = -Mg; j < h + Mg; j++) {
      for (i = -Mg; i < w + Mg; i++) {
        var ci = clamp(i, 0, w - 1), cj = clamp(j, 0, h - 1), t = map.terrain[cj * w + ci], out = ci !== i || cj !== j, q = fi(i, j);
        F[q + 1] = t === T.WATER ? 1 : 0;
        F[q] = !out && t === T.DIRT ? 1 : 0;
        F[q + 2] = !out && t === T.ROCK ? 1 : 0;
        F[q + 3] = out && t !== T.WATER ? 1 : 0;
        if (!out && t === T.GRASS && B.fbm2(i / 7 + 11, j / 7 + 5, 2) > 0.67) F[q + 4] = 1;
      }
    }
    marks.forEach(function (mk) {
      if (F[fi(Math.floor(mk.x), Math.floor(mk.y)) + 1] > 0) { mk.x += mk.y < 0 || mk.y > h ? 6 : 0; mk.y += mk.x < 0 || mk.x > w ? 6 : 0; }
      var rr = Math.max(mk.r, mk.crop || 0);
      for (j = Math.floor(mk.y - rr); j <= Math.ceil(mk.y + rr); j++) for (i = Math.floor(mk.x - rr); i <= Math.ceil(mk.x + rr); i++) {
        if ((i >= 0 && j >= 0 && i < w && j < h) || i < -Mg || j < -Mg || i >= w + Mg || j >= h + Mg) continue;
        var dd = Math.hypot(i + 0.5 - mk.x, j + 0.5 - mk.y), q2 = fi(i, j);
        if (dd <= rr) F[q2 + 3] = 0;
        if (mk.crop && dd <= mk.crop && dd > mk.r * 0.8) F[q2 + 4] = 1;
      }
    });
    map.trees.forEach(function (tr) { F[fi(tr.x, tr.y) + 3] = 1; F[fi(tr.x, tr.y) + 4] = 0; });
    map.mines.forEach(function (mn) { for (j = mn.y - 1; j < mn.y + 3; j++) for (i = mn.x - 1; i < mn.x + 3; i++) F[fi(i, j) + 4] = 0; });
    map.starts.forEach(function (s) { for (j = s.y - 3; j < s.y + 7; j++) for (i = s.x - 3; i < s.x + 7; i++) if (i >= 0 && j >= 0 && i < w && j < h) F[fi(i, j) + 4] = 0; });
    // pole nie może leżeć pod drzewem ani na pojedynczym kafelku
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      var qq = fi(i, j);
      if (F[qq + 4] && F[fi(i + 1, j) + 4] + F[fi(i - 1, j) + 4] + F[fi(i, j + 1) + 4] + F[fi(i, j - 1) + 4] < 2) F[qq + 4] = 0;
    }
    // wydeptane trakty: między siedzibami i do złóż (tylko wygląd, po trasie znalezionej przez A*)
    var roads = [];
    function road(ax, ay, bx, by) {
      var p = R.findPath(map, clamp(Math.floor(ax), 0, w - 1), clamp(Math.floor(ay), 0, h - 1), function (ii, jj) { return Math.hypot(ii + 0.5 - bx, jj + 0.5 - by) <= 1.6; }, bx, by, 9000);
      if (!p || p.length < 2) return;
      p.unshift({ x: ax, y: ay });
      // wygładzenie łamanej
      for (var it = 0; it < 3; it++) for (var n = 1; n + 1 < p.length; n++) { p[n] = { x: (p[n - 1].x + 2 * p[n].x + p[n + 1].x) / 4, y: (p[n - 1].y + 2 * p[n].y + p[n + 1].y) / 4 }; }
      roads.push(p);
    }
    var doors = map.starts.map(function (s) { return { x: s.x + 2, y: s.y + 4.6 }; });
    if (doors.length > 1) road(doors[0].x, doors[0].y, doors[1].x, doors[1].y);
    doors.forEach(function (d0) {
      var best = null, bd = 1e9;
      map.mines.forEach(function (mn) { var d2 = Math.hypot(mn.x + 1 - d0.x, mn.y + 1 - d0.y); if (d2 < bd) { bd = d2; best = mn; } });
      if (best) road(d0.x, d0.y, best.x + 1, best.y + 1);
    });
    var RD = new Float32Array(FW * FH);
    roads.forEach(function (p) {
      for (var n = 0; n + 1 < p.length; n++) for (var s = 0; s <= 4; s++) {
        var rx = p[n].x + (p[n + 1].x - p[n].x) * s / 4, ry = p[n].y + (p[n + 1].y - p[n].y) * s / 4;
        for (var b = -1; b <= 1; b++) for (var a = -1; a <= 1; a++) {
          var ii = Math.floor(rx) + a, jj = Math.floor(ry) + b, d3 = Math.hypot(ii + 0.5 - rx, jj + 0.5 - ry), v = clamp(1.25 - d3 * 1.25, 0, 1), id = fi(ii, jj) / NF;
          if (v > RD[id]) RD[id] = v;
        }
      }
    });
    for (k = 0; k < FW * FH; k++) { if (RD[k] > 0) { F[k * NF] = Math.max(F[k * NF], RD[k] * 0.86); F[k * NF + 4] *= 1 - RD[k]; } }
    // rozmycie gęstości lasu
    var tmp = new Float32Array(FW * FH);
    for (var pass = 0; pass < 2; pass++) {
      for (j = -Mg; j < h + Mg; j++) for (i = -Mg; i < w + Mg; i++) { var s2 = 0; for (var b2 = -1; b2 <= 1; b2++) for (var a2 = -1; a2 <= 1; a2++) s2 += F[fi(i + a2, j + b2) + 3]; tmp[fi(i, j) / NF] = s2 / 9; }
      for (k = 0; k < FW * FH; k++) F[k * NF + 3] = tmp[k];
    }

    var cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
    var g = cv.getContext('2d'), STRIP = 96, f5 = [0, 0, 0, 0, 0], steps = [], result = null;
    for (var Ys = 0; Ys < CH; Ys += STRIP) steps.push((function (Y0) { return function () {
      var SHh = Math.min(STRIP, CH - Y0), img = g.createImageData(CW, SHh), D = img.data;
      for (var Yr = 0; Yr < SHh; Yr++) {
        var Y = Y0 + Yr, v = (Y + 0.5 - oy) / HH;
        // zakres X, w którym punkt leży w prostokącie mapy z marginesem
        var u0 = Math.max(-2 * Mg - v, v - 2 * (h + Mg)), u1 = Math.min(2 * (w + Mg) - v, v + 2 * Mg);
        var Xa = Math.max(0, Math.ceil(u0 * HW + ox)), Xb = Math.min(CW - 1, Math.floor(u1 * HW + ox - 1));
        for (var Xp = Xa; Xp <= Xb; Xp++) {
          var u = (Xp + 0.5 - ox) / HW, x = (u + v) / 2, y = (v - u) / 2;
          var n1 = smp(NA, x * 8, y * 8), n2 = NBt[((Math.floor(y * 32) & 255) << 8) + (Math.floor(x * 32) & 255)], n3 = smp(NA, x * 3 + 70, y * 3 + 20);
          var wx = x + (smp(NA, x * 20 + 40, y * 20 + 90) - 0.5) * 0.6 - 0.5, wy = y + (smp(NA, x * 20 + 140, y * 20 + 10) - 0.5) * 0.6 - 0.5;
          var xi = Math.floor(wx), yi = Math.floor(wy), fx = wx - xi, fy = wy - yi;
          var q00 = fi(xi, yi), q10 = fi(xi + 1, yi), q01 = fi(xi, yi + 1), q11 = fi(xi + 1, yi + 1);
          for (k = 0; k < NF; k++) f5[k] = (F[q00 + k] * (1 - fx) + F[q10 + k] * fx) * (1 - fy) + (F[q01 + k] * (1 - fx) + F[q11 + k] * fx) * fy;
          // trawa: trzy odcienie mieszane szumem, suchsze łaty
          var r = 0.335 + 0.085 * n1, gg = 0.5 + 0.09 * n1, b = 0.2 + 0.05 * n1, dry = sstep(0.52, 0.78, n3);
          r += dry * 0.11; gg += dry * 0.04; b -= dry * 0.015;
          var grain = GR[((Y & 127) << 7) + (Xp & 127)], lum = 0.86 + 0.28 * n2, gw = 1;
          // runo leśne
          var fo = clamp(f5[3] * 1.15, 0, 1);
          r = r + (0.2 - r) * fo * 0.72; gg = gg + (0.27 - gg) * fo * 0.72; b = b + (0.125 - b) * fo * 0.72;
          // pola uprawne: zagony w trzech rodzajach
          var cr = sstep(0.42, 0.58, f5[4] + (n2 - 0.5) * 0.2);
          if (cr > 0) {
            var kind = B.h3(Math.floor(x / 5 + 0.3), Math.floor(y / 5 + 0.7), 5), st = B.fract((kind < 0.5 ? x + y * 0.18 : y + x * 0.18) * 5.2), fr2 = st < 0.5 ? 1 : 0.84;
            var c0 = kind < 0.4 ? [0.74, 0.62, 0.3] : (kind < 0.72 ? [0.47, 0.36, 0.22] : [0.42, 0.56, 0.24]);
            r = r + (c0[0] * fr2 - r) * cr; gg = gg + (c0[1] * fr2 - gg) * cr; b = b + (c0[2] * fr2 - b) * cr; gw = 1 - cr * 0.6;
          }
          // droga i klepisko
          var dr = sstep(0.36, 0.6, f5[0] + (n2 - 0.5) * 0.3);
          if (dr > 0) { r = r + (0.55 - r) * dr; gg = gg + (0.44 - gg) * dr; b = b + (0.28 - b) * dr; gw *= 1 - dr * 0.75; }
          // żwir pod skałami
          var rk = sstep(0.3, 0.62, f5[2] + (n2 - 0.5) * 0.2);
          if (rk > 0) { r = r + (0.46 - r) * rk; gg = gg + (0.44 - gg) * rk; b = b + (0.39 - b) * rk; gw *= 1 - rk * 0.6; }
          // brzeg i woda
          var wv = f5[1] + (n2 - 0.5) * 0.14, al = 255;
          if (wv > 0.26) {
            var sand = sstep(0.26, 0.42, wv);
            r = r + (0.7 - r) * sand; gg = gg + (0.62 - gg) * sand; b = b + (0.42 - b) * sand; gw *= 1 - sand;
            var wet = sstep(0.42, 0.5, wv); r *= 1 - 0.28 * wet; gg *= 1 - 0.24 * wet; b *= 1 - 0.2 * wet;
            if (wv > 0.5) {
              var dp = sstep(0.5, 0.7, wv);
              r = r + (0.3 - r) * 0.75; gg = gg + (0.52 - gg) * 0.75; b = b + (0.5 - b) * 0.75;
              al = Math.round(255 * (1 - dp) * 0.9);
              if (wv < 0.535) { var fm = 1 - Math.abs(wv - 0.515) / 0.02; if (fm > 0) { r += fm * 0.5; gg += fm * 0.45; b += fm * 0.45; al = Math.max(al, 200); } }
              lum = 1; gw = 0;
            }
          }
          var sh = SHt[((Math.floor(y * 32) & 255) << 8) + (Math.floor(x * 32) & 255)];
          var kk = lum * (1 + (sh - 1) * 0.8) * (1 + (grain - 1) * gw * 0.85);
          // za granicą mapy obraz ciemnieje
          var dm = Math.max(-x, -y, x - w, y - h);
          if (dm > 0) { var e = clamp(dm / Mg, 0, 1); kk *= (1 - 0.34 * sstep(0, 0.5, dm)) * (1 - 0.5 * e * e); }
          var o4 = (Yr * CW + Xp) * 4;
          D[o4] = clamp(r * kk * 255, 0, 255); D[o4 + 1] = clamp(gg * kk * 255, 0, 255); D[o4 + 2] = clamp(b * kk * 255, 0, 255); D[o4 + 3] = al;
        }
      }
      g.putImageData(img, 0, Y0);
    }; })(Ys));

    steps.push(function () {
    // ---- detale wektorowe: kępy trawy, kwiaty, kamyki, koleiny, trzciny, snopki ----
    var rnd = R.rng((map.w * 7919 + map.h * 104729 + (map.trees.length | 0)) >>> 0);
    function fld(x, y, n) { return F[fi(Math.floor(x), Math.floor(y)) + n]; }
    var area = FW * FH;
    for (k = 0; k < area * 1.6; k++) {
      var tx = -Mg + rnd() * FW, ty = -Mg + rnd() * FH, rr2 = rnd();
      if (fld(tx, ty, 1) > 0 || fld(tx, ty, 2) > 0 || fld(tx, ty, 0) > 0.4 || fld(tx, ty, 4) > 0) continue;
      var p = iso(tx, ty), dim = Math.max(-tx, -ty, tx - w, ty - h) > 0 ? 0.6 : 1;
      if (rr2 < 0.55) {                                      // kępa trawy
        var dk = rnd() < 0.5;
        g.strokeStyle = dk ? 'rgba(52,84,34,' + 0.7 * dim + ')' : 'rgba(150,178,88,' + 0.7 * dim + ')'; g.lineWidth = 1;
        g.beginPath();
        for (var s3 = 0; s3 < 4; s3++) { var bx = p[0] + (rnd() - 0.5) * 6; g.moveTo(bx, p[1]); g.lineTo(bx + (rnd() - 0.5) * 4, p[1] - 3 - rnd() * 4); }
        g.stroke();
      } else if (rr2 < 0.7 && fld(tx, ty, 3) < 0.3) {         // kwiaty: maki, rumianki, jaskry
        var fc = ['rgba(214,60,48,', 'rgba(248,244,230,', 'rgba(240,206,70,', 'rgba(120,130,220,'][Math.floor(B.fbm2(tx / 4, ty / 4, 2) * 7.9) & 3];
        for (var s4 = 0; s4 < 5; s4++) { g.fillStyle = fc + 0.9 * dim + ')'; g.fillRect(Math.round(p[0] + (rnd() - 0.5) * 14), Math.round(p[1] + (rnd() - 0.5) * 7), 2, 2); }
      } else if (rr2 < 0.76) {                                // kamień polny
        g.fillStyle = 'rgba(40,36,28,0.3)'; g.beginPath(); g.ellipse(p[0] + 1.5, p[1] + 1, 4, 2, 0, 0, 6.3); g.fill();
        g.fillStyle = 'rgba(' + Math.round(150 * dim) + ',' + Math.round(146 * dim) + ',' + Math.round(136 * dim) + ',1)'; g.beginPath(); g.ellipse(p[0], p[1] - 1, 3.2, 2.2, 0, 0, 6.3); g.fill();
        g.fillStyle = 'rgba(205,200,188,' + 0.7 * dim + ')'; g.beginPath(); g.ellipse(p[0] - 0.8, p[1] - 1.8, 1.5, 0.9, 0, 0, 6.3); g.fill();
      } else if (rr2 < 0.8 && fld(tx, ty, 3) > 0.3) {         // paprocie i poszycie w lesie
        g.strokeStyle = 'rgba(70,110,50,' + 0.8 * dim + ')'; g.lineWidth = 1.2; g.beginPath();
        for (var s5 = 0; s5 < 5; s5++) { var an = -2.6 + s5 * 0.5; g.moveTo(p[0], p[1]); g.lineTo(p[0] + Math.cos(an) * 6, p[1] + Math.sin(an) * 4); }
        g.stroke();
      }
    }
    // koleiny na traktach
    g.lineCap = 'round';
    roads.forEach(function (pth) {
      [-0.16, 0.16].forEach(function (off) {
        g.strokeStyle = 'rgba(70,52,30,0.16)'; g.lineWidth = 2.2; g.beginPath();
        pth.forEach(function (pt, n) {
          var nx = n + 1 < pth.length ? pth[n + 1] : pt, pv = n > 0 ? pth[n - 1] : pt, dx = nx.x - pv.x, dy = nx.y - pv.y, l = Math.hypot(dx, dy) || 1;
          var jt = (R.hash(n, Math.round(off * 50), 61) - 0.5) * 0.1, q3 = iso(pt.x - dy / l * (off + jt), pt.y + dx / l * (off + jt)); if (n) g.lineTo(q3[0], q3[1]); else g.moveTo(q3[0], q3[1]);
        });
        g.stroke();
      });
    });
    // kamyki na drogach
    for (k = 0; k < area * 0.5; k++) {
      var px = -Mg + rnd() * FW, py = -Mg + rnd() * FH;
      if (fld(px, py, 0) < 0.6) continue;
      var pp = iso(px, py); g.fillStyle = rnd() < 0.5 ? 'rgba(84,66,44,0.7)' : 'rgba(196,178,140,0.75)'; g.fillRect(Math.round(pp[0]), Math.round(pp[1]), 2, 1);
    }
    // trzciny i pałki na brzegach
    for (j = -Mg; j < h + Mg; j++) for (i = -Mg; i < w + Mg; i++) {
      if (F[fi(i, j) + 1] > 0) continue;
      var nearW = F[fi(i + 1, j) + 1] + F[fi(i - 1, j) + 1] + F[fi(i, j + 1) + 1] + F[fi(i, j - 1) + 1];
      if (!nearW || F[fi(i, j)] > 0.5 || R.hash(i, j, 41) < 0.35) continue;
      var sx = F[fi(i + 1, j) + 1] ? 0.86 : (F[fi(i - 1, j) + 1] ? 0.14 : 0.5), sy = F[fi(i, j + 1) + 1] ? 0.86 : (F[fi(i, j - 1) + 1] ? 0.14 : 0.5);
      for (var s6 = 0; s6 < 9; s6++) {
        var rp = iso(i + sx + (rnd() - 0.5) * (sx === 0.5 ? 0.9 : 0.2), j + sy + (rnd() - 0.5) * (sy === 0.5 ? 0.9 : 0.2)), hh = 7 + rnd() * 8, lean = (rnd() - 0.5) * 4;
        g.strokeStyle = rnd() < 0.5 ? 'rgba(76,108,48,0.95)' : 'rgba(118,140,66,0.95)'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(rp[0], rp[1]); g.lineTo(rp[0] + lean, rp[1] - hh); g.stroke();
        if (rnd() < 0.3) { g.strokeStyle = 'rgba(92,58,30,1)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(rp[0] + lean, rp[1] - hh); g.lineTo(rp[0] + lean * 1.15, rp[1] - hh - 3.5); g.stroke(); }
      }
    }

    // ---- ozdoby sortowane z obiektami gry ----
    var decor = [];
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) if (map.terrain[j * w + i] === T.ROCK) decor.push({ kind: 'rock', v: Math.floor(R.hash(i, j, 5) * 5), x: i + 0.5, y: j + 0.5 });
    for (j = -Mg; j < h + Mg; j++) for (i = -Mg; i < w + Mg; i++) {
      if (i >= 0 && j >= 0 && i < w && j < h) continue;
      var q5 = fi(i, j);
      if (F[q5 + 1] > 0 || F[q5 + 3] < 0.62 || R.hash(i, j, 77) > 0.74) continue;
      var tf = A.treeFor(i, j);
      decor.push({ kind: 'tree', v: tf, x: i + 0.2 + R.hash(i, j, 78) * 0.6, y: j + 0.2 + R.hash(i, j, 79) * 0.6, s: 0.66 + R.hash(i, j, 80) * 0.26 });
    }
    marks.forEach(function (mk) { decor.push({ kind: 'mark', v: mk.kind, seed: mk.seed || 0, x: mk.x, y: mk.y, big: mk.r }); });
    result = { cv: cv, ox: ox, oy: oy, decor: decor, roads: roads };
    });
    return { steps: steps, result: function () { return result; } };
  }

  // Kafelkowalny wzór zmarszczek wody (rysowany pod terenem, przesuwany w czasie).
  A.waterPattern = function () {
    return memo('water', function () {
      var n = 128, c = document.createElement('canvas'); c.width = n; c.height = n;
      var g = c.getContext('2d'), img = g.createImageData(n, n), t1 = noiseTex(n, 8, 3, 71), t2 = noiseTex(n, 16, 2, 73);
      for (var i = 0; i < n * n; i++) {
        var a = t1[i], b = t2[i], rip = Math.max(0, 1 - Math.abs(a - 0.5) / 0.03), sp = b > 0.72 && a > 0.5 ? 1 : 0, v = rip * 0.22 + sp * 0.5;
        img.data[i * 4] = 190; img.data[i * 4 + 1] = 226; img.data[i * 4 + 2] = 236; img.data[i * 4 + 3] = clamp(v * 150, 0, 255);
      }
      g.putImageData(img, 0, 0);
      return c;
    });
  };
  // Miękka plama ubitej ziemi pod budynkiem (bok = size kafelków).
  A.yard = function (size) {
    return memo('yard|' + size, function () {
      prepTex();
      var Wd = Math.ceil((size + 1.2) * 2 * HW), Hd = Math.ceil((size + 1.2) * 2 * HH), c = document.createElement('canvas'); c.width = Wd; c.height = Hd;
      var g = c.getContext('2d'), img = g.createImageData(Wd, Hd), half = size / 2 + 0.6;
      for (var Y = 0; Y < Hd; Y++) for (var Xp = 0; Xp < Wd; Xp++) {
        var u = (Xp + 0.5 - Wd / 2) / HW, v = (Y + 0.5 - Hd / 2) / HH, x = (u + v) / 2, y = (v - u) / 2;
        var n = NBt[((Math.floor(y * 32 + 300) & 255) << 8) + (Math.floor(x * 32 + 300) & 255)], d = Math.max(Math.abs(x), Math.abs(y)) / half + (n - 0.5) * 0.3;
        var a = 1 - sstep(0.62, 1.0, d), k = 0.82 + 0.36 * n, o = (Y * Wd + Xp) * 4;
        img.data[o] = 134 * k; img.data[o + 1] = 108 * k; img.data[o + 2] = 70 * k; img.data[o + 3] = a * 215;
      }
      g.putImageData(img, 0, 0);
      return { c: c, w: Wd, h: Hd };
    });
  };
})(RZ);
