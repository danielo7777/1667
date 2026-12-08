/* RZ — mapa kafelkowa, generator proceduralny i wyszukiwanie ścieżek (A*). */
(function (R) {
  'use strict';

  var BLOCKS = R.TERRAIN_BLOCKS;
  var SQ2 = Math.SQRT2;
  var DX = [1, -1, 0, 0, 1, 1, -1, -1];
  var DY = [0, 0, 1, -1, 1, -1, 1, -1];

  // Czy kafelek (i,j) jest przejezdny (bez uwzględniania jednostek).
  R.passable = function (m, i, j) {
    if (i < 0 || j < 0 || i >= m.w || j >= m.h) return false;
    var k = j * m.w + i;
    return !BLOCKS[m.terrain[k]] && m.occ[k] === 0;
  };

  // Generator mapy: rzeka z brodem, lasy (jako drzewa-encje), skały, złoto i dwie bazy startowe.
  R.createMap = function (def) {
    if (def.template) return R.createWorld(def);
    var rnd = R.rng(def.seed);
    var w = def.w, h = def.h, n = w * h, T = R.TERRAIN;
    var m = {
      id: def.id, name: def.name, w: w, h: h,
      terrain: new Uint8Array(n), occ: new Int32Array(n), fog: new Uint8Array(n),
      starts: [], mines: [], trees: []
    };
    var reserved = new Uint8Array(n), treeMask = new Uint8Array(n), mineMask = new Uint8Array(n);

    function inb(i, j) { return i >= 0 && j >= 0 && i < w && j < h; }
    function K(i, j) { return j * w + i; }
    function randInt(a, b) { return Math.floor(a + rnd() * (b - a + 1)); }
    function reserve(cx, cy, r) {
      for (var j = Math.floor(cy - r); j <= Math.ceil(cy + r); j++) {
        for (var i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
          var dx = i + 0.5 - cx, dy = j + 0.5 - cy;
          if (inb(i, j) && dx * dx + dy * dy <= r * r) reserved[K(i, j)] = 1;
        }
      }
    }
    function placeTree(i, j) {
      if (!inb(i, j)) return;
      var k = K(i, j);
      if (reserved[k] || mineMask[k] || m.terrain[k] !== T.GRASS) return;
      treeMask[k] = 1;
    }

    // Bazy: lewy dolny róg (gracz) i prawy górny (przeciwnik). Pozycje to lewy górny róg Ratusza 4x4.
    // Mapy misji mogą podać własne pozycje (ujemne liczone od prawej lub dolnej krawędzi).
    function W(v, size) { return v < 0 ? size + v : v; }
    m.starts = def.starts ? def.starts.map(function (p) { return { x: W(p[0], w), y: W(p[1], h) }; }) : [{ x: 5, y: h - 10 }, { x: w - 9, y: 5 }];
    var hubs = m.starts.map(function (s) { return { x: s.x + 2, y: s.y + 2 }; });
    hubs.forEach(function (c) { reserve(c.x, c.y, 5.5); });

    // Rzeka pionowa z brodem na środku (mapy typu „Przeprawa przez Bug”).
    if (def.river) {
      var mid = Math.floor(h / 2), cols = [];
      for (var j = 0; j < h; j++) {
        var cx = Math.round(w / 2 + 2.5 * Math.sin(j * 0.33));
        cols[j] = cx;
        for (var i = cx - 1; i <= cx + 1; i++) if (inb(i, j)) m.terrain[K(i, j)] = T.WATER;
      }
      for (var jj = mid - 2; jj <= mid + 2; jj++) {
        for (var ii = cols[jj] - 1; ii <= cols[jj] + 1; ii++) m.terrain[K(ii, jj)] = T.DIRT;
      }
    }

    // Rzeka pozioma z brodami w podanych kolumnach (mapy misji).
    if (def.riverH) {
      var rows = [];
      for (var ci3 = 0; ci3 < w; ci3++) {
        var ry3 = Math.round(W(def.riverH.y, h) + 2.2 * Math.sin(ci3 * 0.27 + 1.3));
        rows[ci3] = ry3;
        for (var rj3 = ry3 - 1; rj3 <= ry3 + 1; rj3++) if (inb(ci3, rj3)) m.terrain[K(ci3, rj3)] = T.WATER;
      }
      (def.riverH.fords || []).forEach(function (fx) {
        fx = W(fx, w);
        for (var ii3 = fx - 2; ii3 <= fx + 2; ii3++) for (var jj3 = rows[R.clamp(ii3, 0, w - 1)] - 1; jj3 <= rows[R.clamp(ii3, 0, w - 1)] + 1; jj3++) if (inb(ii3, jj3)) m.terrain[K(ii3, jj3)] = T.DIRT;
      });
    }
    // Jeziora: nieregularne plamy wody.
    (def.lakes || []).forEach(function (lk) {
      var lx = W(lk[0], w), ly = W(lk[1], h), lr = lk[2];
      for (var j4 = Math.floor(ly - lr - 2); j4 <= Math.ceil(ly + lr + 2); j4++) for (var i4 = Math.floor(lx - lr - 2); i4 <= Math.ceil(lx + lr + 2); i4++) {
        if (!inb(i4, j4)) continue;
        var ang = Math.atan2(j4 + 0.5 - ly, i4 + 0.5 - lx), wob = 1 + 0.22 * Math.sin(ang * 3 + lr) + 0.12 * Math.sin(ang * 5 + lx);
        if (Math.hypot(i4 + 0.5 - lx, (j4 + 0.5 - ly) * 1.15) <= lr * wob) m.terrain[K(i4, j4)] = T.WATER;
      }
    });
    // Grzbiety skalne (linie łamane) i wzgórza (skupiska skał).
    (def.walls || []).forEach(function (line) {
      for (var sg = 0; sg + 1 < line.length; sg++) {
        var ax2 = W(line[sg][0], w), ay2 = W(line[sg][1], h), bx2 = W(line[sg + 1][0], w), by2 = W(line[sg + 1][1], h);
        var n2 = Math.ceil(Math.hypot(bx2 - ax2, by2 - ay2) * 3);
        for (var st2 = 0; st2 <= n2; st2++) {
          var px2 = ax2 + (bx2 - ax2) * st2 / n2, py2 = ay2 + (by2 - ay2) * st2 / n2, wd = 1.1 + 0.6 * rnd();
          for (var oj2 = -2; oj2 <= 2; oj2++) for (var oi2 = -2; oi2 <= 2; oi2++) {
            var qi2 = Math.floor(px2) + oi2, qj2 = Math.floor(py2) + oj2;
            if (inb(qi2, qj2) && Math.hypot(qi2 + 0.5 - px2, qj2 + 0.5 - py2) <= wd && m.terrain[K(qi2, qj2)] !== T.WATER) m.terrain[K(qi2, qj2)] = T.ROCK;
          }
        }
      }
    });
    (def.hills || []).forEach(function (hl) {
      var hx = W(hl[0], w), hy = W(hl[1], h), hr = hl[2];
      for (var j5 = Math.floor(hy - hr); j5 <= Math.ceil(hy + hr); j5++) for (var i5 = Math.floor(hx - hr); i5 <= Math.ceil(hx + hr); i5++) {
        if (!inb(i5, j5) || m.terrain[K(i5, j5)] === T.WATER) continue;
        var d5 = Math.hypot(i5 + 0.5 - hx, j5 + 0.5 - hy) / hr;
        if (d5 <= 1 && rnd() < 1.15 - d5 * 0.75) m.terrain[K(i5, j5)] = T.ROCK;
      }
    });
    // Przełęcze: przejścia przez grzbiety i wzgórza (bez skał i drzew).
    (def.passes || []).forEach(function (ps) {
      var px3 = W(ps[0], w), py3 = W(ps[1], h);
      for (var j6 = Math.floor(py3 - ps[2]); j6 <= Math.ceil(py3 + ps[2]); j6++) for (var i6 = Math.floor(px3 - ps[2]); i6 <= Math.ceil(px3 + ps[2]); i6++) {
        if (inb(i6, j6) && Math.hypot(i6 + 0.5 - px3, j6 + 0.5 - py3) <= ps[2] && m.terrain[K(i6, j6)] === T.ROCK) m.terrain[K(i6, j6)] = T.DIRT;
      }
      reserve(px3, py3, ps[2] + 1);
    });
    // Bazy nie mogą stać na wodzie ani skałach.
    hubs.forEach(function (c) {
      for (var j7 = Math.floor(c.y - 5); j7 <= Math.ceil(c.y + 5); j7++) for (var i7 = Math.floor(c.x - 5); i7 <= Math.ceil(c.x + 5); i7++) {
        if (inb(i7, j7) && Math.hypot(i7 + 0.5 - c.x, j7 + 0.5 - c.y) <= 5 && (def.lakes || def.walls || def.hills || def.riverH) && m.terrain[K(i7, j7)] !== T.GRASS) m.terrain[K(i7, j7)] = T.GRASS;
      }
    });

    // Trakty (mapy misji): pas ubitej ziemi wolny od drzew; przez rzekę tworzy bród.
    (def.road || []).forEach(function (line) {
      for (var sgi = 0; sgi + 1 < line.length; sgi++) {
        var ax = W(line[sgi][0], w), ay = W(line[sgi][1], h), bx = W(line[sgi + 1][0], w), by = W(line[sgi + 1][1], h);
        var steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 3);
        for (var st = 0; st <= steps; st++) {
          var rx = ax + (bx - ax) * st / steps, ry = ay + (by - ay) * st / steps;
          for (var oj = -1; oj <= 1; oj++) for (var oi = -1; oi <= 1; oi++) {
            var qi = Math.floor(rx) + oi, qj = Math.floor(ry) + oj;
            if (!inb(qi, qj) || Math.hypot(qi + 0.5 - rx, qj + 0.5 - ry) > 1.05) continue;
            m.terrain[K(qi, qj)] = T.DIRT;
          }
          reserve(rx, ry, 2.2);
        }
      }
    });
    // Place pod umocnienia z misji: bez drzew i skał.
    (def.clear || []).forEach(function (c) {
      var cx = W(c[0], w), cy = W(c[1], h);
      reserve(cx, cy, c[2]);
      for (var j = Math.floor(cy - c[2]); j <= Math.ceil(cy + c[2]); j++) for (var i = Math.floor(cx - c[2]); i <= Math.ceil(cx + c[2]); i++) {
        if (inb(i, j) && Math.hypot(i + 0.5 - cx, j + 0.5 - cy) <= c[2] && m.terrain[K(i, j)] === T.WATER && c[3]) m.terrain[K(i, j)] = T.GRASS;
      }
    });

    // Złoże w pobliżu każdej bazy, a potem neutralne złoża.
    var mineSpots = [];
    function setMine(x, y) {
      mineSpots.push({ x: x, y: y, size: 2 });
      for (var j = y; j < y + 2; j++) {
        for (var i = x; i < x + 2; i++) {
          m.terrain[K(i, j)] = T.GRASS;
          mineMask[K(i, j)] = 1;
        }
      }
      reserve(x + 1, y + 1, 2.6);
    }
    hubs.forEach(function (c, idx) {
      if (idx === 0 || (idx === 1 && c.x > w / 2)) setMine(idx === 0 ? Math.round(c.x + 7) : Math.round(c.x - 9), idx === 0 ? Math.round(c.y - 5) : Math.round(c.y + 5));
      else setMine(Math.round(c.x + (c.x < w / 2 ? 7 : -9)), Math.round(c.y + (c.y < h / 2 ? 5 : -7)));
    });
    for (var t = 0, placed = 0; placed < def.mines && t < 3000; t++) {
      var mx = randInt(4, w - 6), my = randInt(4, h - 6);
      var k0 = K(mx, my);
      if (reserved[k0] || m.terrain[k0] !== T.GRASS) continue;
      var far = hubs.every(function (c) { return Math.hypot(c.x - mx, c.y - my) >= 14; });
      if (!far) continue;
      setMine(mx, my);
      placed++;
    }

    // Lasy: skupiska drzew o losowym promieniu.
    var blobs = Math.round(n * def.forest / 20);
    for (var b = 0; b < blobs; b++) {
      var bx = randInt(2, w - 3), by = randInt(2, h - 3), rad = 1.5 + rnd() * 2.5;
      for (var bj = Math.floor(by - rad); bj <= Math.ceil(by + rad); bj++) {
        for (var bi = Math.floor(bx - rad); bi <= Math.ceil(bx + rad); bi++) {
          var ddx = bi + 0.5 - bx, ddy = bj + 0.5 - by;
          if (ddx * ddx + ddy * ddy <= rad * rad && rnd() < 0.75) placeTree(bi, bj);
        }
      }
    }
    // Drzewa przy każdej bazie (drewno w zasięgu startu).
    hubs.forEach(function (c) {
      for (var a = 0; a < 26; a++) {
        var ang = rnd() * Math.PI * 2, rr = 7 + rnd() * 3;
        placeTree(Math.round(c.x + Math.cos(ang) * rr), Math.round(c.y + Math.sin(ang) * rr));
      }
    });

    // Skały (pojedyncze i małe grupy).
    var nRocks = Math.round(n * def.rocks);
    for (var r = 0; r < nRocks; r++) {
      var ri = randInt(1, w - 2), rj = randInt(1, h - 2), rk = K(ri, rj);
      if (reserved[rk] || m.terrain[rk] !== T.GRASS || treeMask[rk] || mineMask[rk]) continue;
      m.terrain[rk] = T.ROCK;
      if (rnd() < 0.4) {
        var nb = [[1, 0], [0, 1], [-1, 0], [0, -1]][randInt(0, 3)];
        var nk = K(ri + nb[0], rj + nb[1]);
        if (inb(ri + nb[0], rj + nb[1]) && !reserved[nk] && m.terrain[nk] === T.GRASS && !mineMask[nk]) m.terrain[nk] = T.ROCK;
      }
    }

    // Połączenie baz: jeśli lasy zamknęły przejście, wycinamy korytarz wzdłuż linii między bazami.
    function connected(target) {
      var seen = new Uint8Array(n), q = [], s = hubs[0];
      var si = Math.floor(s.x), sj = Math.floor(s.y), gi = Math.floor(target.x), gj = Math.floor(target.y);
      q.push(K(si, sj)); seen[K(si, sj)] = 1;
      for (var qh = 0; qh < q.length; qh++) {
        var c = q[qh], ci = c % w, cj = (c - ci) / w;
        if (ci === gi && cj === gj) return true;
        for (var d = 0; d < 4; d++) {
          var ni = ci + DX[d], nj = cj + DY[d];
          if (!inb(ni, nj)) continue;
          var nk2 = K(ni, nj);
          if (seen[nk2] || BLOCKS[m.terrain[nk2]] || treeMask[nk2] || mineMask[nk2]) continue;
          seen[nk2] = 1;
          q.push(nk2);
        }
      }
      return false;
    }
    for (var hb = 1; hb < hubs.length; hb++) if (!connected(hubs[hb])) {
      var a0 = hubs[0], a1 = hubs[hb], vx = a1.x - a0.x, vy = a1.y - a0.y, len2 = vx * vx + vy * vy;
      for (var cj2 = 0; cj2 < h; cj2++) {
        for (var ci2 = 0; ci2 < w; ci2++) {
          var px = ci2 + 0.5 - a0.x, py = cj2 + 0.5 - a0.y;
          var tt = R.clamp((px * vx + py * vy) / len2, 0, 1);
          var ex = px - tt * vx, ey = py - tt * vy;
          if (ex * ex + ey * ey <= 2.5 * 2.5) {
            var ck = K(ci2, cj2);
            treeMask[ck] = 0;
            if (m.terrain[ck] === T.ROCK) m.terrain[ck] = T.GRASS;
          }
        }
      }
    }

    for (var tj = 0; tj < h; tj++) {
      for (var ti = 0; ti < w; ti++) {
        if (treeMask[K(ti, tj)]) m.trees.push({ x: ti, y: tj });
      }
    }
    m.mines = mineSpots;
    return m;
  };

  // Czy baza gracza 0 i baza gracza 1 są połączone lądem (do testów i kontroli generatora).
  R.mapConnected = function (m, sx, sy, gx, gy) {
    var seen = new Uint8Array(m.w * m.h), q = [sy * m.w + sx], qh = 0;
    seen[q[0]] = 1;
    while (qh < q.length) {
      var c = q[qh++], ci = c % m.w, cj = (c - ci) / m.w;
      if (ci === gx && cj === gy) return true;
      for (var d = 0; d < 4; d++) {
        var ni = ci + [1, -1, 0, 0][d], nj = cj + [0, 0, 1, -1][d];
        if (!R.passable(m, ni, nj)) continue;
        var nk = nj * m.w + ni;
        if (!seen[nk]) { seen[nk] = 1; q.push(nk); }
      }
    }
    return false;
  };

  // Binarny kopiec dla A* (pary: priorytet, indeks węzła).
  function Heap() { this.f = []; this.v = []; }
  Heap.prototype.push = function (f, v) {
    var k = this.f.length;
    this.f.push(f); this.v.push(v);
    while (k > 0) {
      var p = (k - 1) >> 1;
      if (this.f[p] <= f) break;
      this.f[k] = this.f[p]; this.v[k] = this.v[p];
      k = p;
    }
    this.f[k] = f; this.v[k] = v;
  };
  Heap.prototype.pop = function () {
    var top = this.v[0];
    var lf = this.f.pop(), lv = this.v.pop(), L = this.f.length;
    if (L > 0) {
      var k = 0;
      for (;;) {
        var c = 2 * k + 1;
        if (c >= L) break;
        if (c + 1 < L && this.f[c + 1] < this.f[c]) c++;
        if (this.f[c] >= lf) break;
        this.f[k] = this.f[c]; this.v[k] = this.v[c];
        k = c;
      }
      this.f[k] = lf; this.v[k] = lv;
    }
    return top;
  };

  // A* po siatce 8-kierunkowej. `goal(i,j)` decyduje o celu, (hx,hy) to punkt heurystyki.
  // Zwraca tablicę punktów {x,y} (środki kafelków) bez punktu startowego, [] gdy start jest celem, lub null.
  // Bufory A* są współdzielone między wywołaniami (znacznik pokolenia zamiast zerowania tablic), więc
  // wyszukiwanie na mapie 50 000 pól nie alokuje setek kilobajtów przy każdym zapytaniu.
  var PB = { n: 0, gen: 0, g: null, came: null, seen: null, done: null };
  function pbuf(N) {
    if (PB.n < N) { PB.n = N; PB.g = new Float32Array(N); PB.came = new Int32Array(N); PB.seen = new Uint32Array(N); PB.done = new Uint32Array(N); PB.gen = 0; }
    if (++PB.gen >= 4294967295) { PB.seen.fill(0); PB.done.fill(0); PB.gen = 1; }
    return PB;
  }
  R.pathNodes = 0;                     // licznik rozwiniętych węzłów A* (budżet na krok w game.js)
  R.findPath = function (m, sx, sy, goal, hx, hy, maxNodes) {
    var w = m.w, h = m.h, N = w * h, occ = m.occ, ter = m.terrain, cost = m.cost;
    if (goal(sx, sy)) return [];
    var B = pbuf(N), gen = B.gen, gArr = B.g, cameArr = B.came, seen = B.seen, done = B.done, hs = m.costMin || 1;
    var heap = new Heap();
    var s = sy * w + sx;
    function pass(i, j) {
      if (i < 0 || j < 0 || i >= w || j >= h) return false;
      var k = j * w + i;
      return !BLOCKS[ter[k]] && occ[k] === 0;
    }
    function hh(i, j) {
      var dx = Math.abs(i + 0.5 - hx), dy = Math.abs(j + 0.5 - hy);
      return (Math.max(dx, dy) + (SQ2 - 1) * Math.min(dx, dy)) * hs;
    }
    gArr[s] = 0; seen[s] = gen; cameArr[s] = -1;
    heap.push(hh(sx, sy), s);
    var expanded = 0;
    while (heap.f.length) {
      var cur = heap.pop();
      if (done[cur] === gen) continue;
      done[cur] = gen;
      var ci = cur % w, cj = (cur - ci) / w;
      if (cur !== s && goal(ci, cj)) {
        var out = [], c = cur;
        while (c !== s) {
          out.push({ x: (c % w) + 0.5, y: Math.floor(c / w) + 0.5 });
          c = cameArr[c];
        }
        R.pathNodes += expanded;
        return out.reverse();
      }
      if (++expanded > maxNodes) { R.pathNodes += expanded; return null; }
      for (var d = 0; d < 8; d++) {
        var ni = ci + DX[d], nj = cj + DY[d];
        if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
        var nk = nj * w + ni;
        if (done[nk] === gen || !pass(ni, nj)) continue;
        if (d >= 4 && (!pass(ci + DX[d], cj) || !pass(ci, cj + DY[d]))) continue;
        var ng = gArr[cur] + (d < 4 ? 1 : SQ2) * (cost ? cost[nk] : 1);
        if (seen[nk] !== gen || ng < gArr[nk]) {
          gArr[nk] = ng; seen[nk] = gen;
          cameArr[nk] = cur;
          heap.push(ng + hh(ni, nj), nk);
        }
      }
    }
    R.pathNodes += expanded;
    return null;
  };

  // Pole odległości (Dijkstra od zbioru celów) dla wielu jednostek idących w to samo miejsce: armia na drugim
  // końcu mapy liczy trasę raz, a każda jednostka schodzi po spadku odległości. dist[k] = Infinity: brak drogi.
  R.distanceField = function (m, goals, maxCost) {
    var w = m.w, h = m.h, N = w * h, occ = m.occ, ter = m.terrain, cost = m.cost;
    var dist = new Float32Array(N).fill(Infinity), heap = new Heap();
    function pass(i, j) { if (i < 0 || j < 0 || i >= w || j >= h) return false; var k = j * w + i; return !BLOCKS[ter[k]] && occ[k] === 0; }
    goals.forEach(function (k) { if (dist[k] !== 0) { dist[k] = 0; heap.push(0, k); } });
    var lim = maxCost || Infinity;
    while (heap.f.length) {
      var dc = heap.f[0], cur = heap.pop();
      if (dc > dist[cur]) continue;
      if (dc > lim) break;
      var ci = cur % w, cj = (cur - ci) / w;
      for (var d = 0; d < 8; d++) {
        var ni = ci + DX[d], nj = cj + DY[d];
        if (!pass(ni, nj)) continue;
        if (d >= 4 && (!pass(ci + DX[d], cj) || !pass(ci, cj + DY[d]))) continue;
        var nk = nj * w + ni, nd = Math.fround(dc + (d < 4 ? 1 : SQ2) * (cost ? cost[cur] : 1));
        if (nd < dist[nk]) { dist[nk] = nd; heap.push(nd, nk); }
      }
    }
    return dist;
  };
  // To samo pole liczone porcjami: job.run(n) rozwija najwyżej n węzłów i zwraca true, gdy pole jest gotowe.
  // Dzięki temu długi marsz armii na mapie 50 000 pól nie zatrzymuje klatki.
  R.fieldJob = function (m, goals, maxCost) {
    var w = m.w, h = m.h, N = w * h, occ = m.occ, ter = m.terrain, cost = m.cost;
    var dist = new Float32Array(N).fill(Infinity), heap = new Heap(), lim = maxCost || Infinity, done = false;
    function pass(i, j) { if (i < 0 || j < 0 || i >= w || j >= h) return false; var k = j * w + i; return !BLOCKS[ter[k]] && occ[k] === 0; }
    goals.forEach(function (k) { if (dist[k] !== 0) { dist[k] = 0; heap.push(0, k); } });
    return {
      dist: dist, maxCost: lim,
      done: function () { return done; },
      run: function (budget) {
        while (heap.f.length && budget-- > 0) {
          var dc = heap.f[0], cur = heap.pop();
          if (dc > dist[cur]) continue;
          if (dc > lim) { heap.f.length = 0; heap.v.length = 0; break; }
          var ci = cur % w, cj = (cur - ci) / w;
          for (var d = 0; d < 8; d++) {
            var ni = ci + DX[d], nj = cj + DY[d];
            if (!pass(ni, nj)) continue;
            if (d >= 4 && (!pass(ci + DX[d], cj) || !pass(ci, cj + DY[d]))) continue;
            var nk = nj * w + ni, nd = Math.fround(dc + (d < 4 ? 1 : SQ2) * (cost ? cost[cur] : 1));
            if (nd < dist[nk]) { dist[nk] = nd; heap.push(nd, nk); }
          }
        }
        if (!heap.f.length) done = true;
        return done;
      }
    };
  };
  // Trasa z pola odległości: z kafelka (sx, sy) w dół spadku aż do celu. null, gdy start nie ma drogi.
  R.pathFromField = function (m, dist, sx, sy, maxLen) {
    var w = m.w, h = m.h, occ = m.occ, ter = m.terrain, k = sy * w + sx, out = [];
    function pass(i, j) { if (i < 0 || j < 0 || i >= w || j >= h) return false; var q = j * w + i; return !BLOCKS[ter[q]] && occ[q] === 0; }
    if (!(dist[k] < Infinity)) return null;
    var ci = sx, cj = sy;
    for (var n = 0; n < (maxLen || 4000) && dist[k] > 0; n++) {
      var best = -1, bd = dist[k];
      for (var d = 0; d < 8; d++) {
        var ni = ci + DX[d], nj = cj + DY[d];
        if (!pass(ni, nj)) continue;
        if (d >= 4 && (!pass(ci + DX[d], cj) || !pass(ci, cj + DY[d]))) continue;
        var nk = nj * w + ni;
        if (dist[nk] < bd) { bd = dist[nk]; best = nk; }
      }
      if (best < 0) return out.length ? out : null;
      k = best; ci = k % w; cj = (k - ci) / w;
      out.push({ x: ci + 0.5, y: cj + 0.5 });
    }
    return out;
  };
  // Spójne obszary lądu (z budynkami i drzewami): szybka odpowiedź „nie ma drogi” bez przeszukiwania mapy.
  R.labelRegions = function (m, out) {
    var w = m.w, h = m.h, N = w * h, lab = out && out.length === N ? out : new Int32Array(N), occ = m.occ, ter = m.terrain, q = new Int32Array(N), id = 0;
    lab.fill(0);
    for (var s = 0; s < N; s++) {
      if (lab[s] || BLOCKS[ter[s]] || occ[s] !== 0) continue;
      id++; var qh = 0, qt = 0; q[qt++] = s; lab[s] = id;
      while (qh < qt) {
        var c = q[qh++], ci = c % w, cj = (c - ci) / w;
        for (var d = 0; d < 8; d++) {
          var ni = ci + DX[d], nj = cj + DY[d];
          if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
          var nk = nj * w + ni;
          if (lab[nk] || BLOCKS[ter[nk]] || occ[nk] !== 0) continue;
          if (d >= 4) { var a = cj * w + ni, b = nj * w + ci; if (BLOCKS[ter[a]] || occ[a] !== 0 || BLOCKS[ter[b]] || occ[b] !== 0) continue; }
          lab[nk] = id; q[qt++] = nk;
        }
      }
    }
    return lab;
  };

  // =====================================================================================================
  // Generator światów (od 0.7.0): mapy potyczek w pięciu i więcej rozmiarach, z 2–8 bazami.
  // Ten sam potok dla wszystkich typów map, sterowany parametrami szablonu (R.MAP_TEMPLATES w data.js):
  // wybrzeże, góry z przełęczami, jeziora, bagna, rzeki, wioski i ruiny, trakty handlowe z mostami i brodami,
  // lasy z polanami, złoża (przy bazach, w miejscach pod osady i odległe), połączenie wszystkich baz.
  // Wynik ma ten sam kształt co R.createMap, plus: road, crop, props, speed, cost, chokes, sites.
  // =====================================================================================================
  function noise2(seed) {
    return function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      var a = R.hash(xi, yi, seed), b = R.hash(xi + 1, yi, seed), c = R.hash(xi, yi + 1, seed), d = R.hash(xi + 1, yi + 1, seed);
      return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
    };
  }
  function fbm(nz, x, y, oct) {
    var s = 0, a = 0.5, t = 0, f = 1;
    for (var o = 0; o < oct; o++) { s += a * nz(x * f + o * 17.31, y * f + o * 9.17); t += a; a *= 0.5; f *= 2; }
    return s / t;
  }
  // Próg, powyżej którego leży zadany ułamek wartości pola (kwantyl z próbki).
  function quantile(field, frac, mask) {
    var smp = [];
    for (var k = 0; k < field.length; k += 3) if (!mask || mask[k]) smp.push(field[k]);
    if (!smp.length || frac <= 0) return Infinity;
    smp.sort(function (a, b) { return a - b; });
    return smp[R.clamp(Math.floor(smp.length * (1 - frac)), 0, smp.length - 1)];
  }

  // Definicja świata z ustawień potyczki: wymiary z mnożnika powierzchni i proporcji szablonu.
  R.worldDef = function (o) {
    var tpl = R.MAP_TEMPLATES[o.template] || R.MAP_TEMPLATES.pogranicze;
    var mul = o.mul || 1, area = R.MAP_BASE_AREA * mul, asp = tpl.aspect || 1.3;
    var h = Math.round(Math.sqrt(area / asp)), w = Math.round(area / h);
    var n = o.players || 2, seed = (o.seed >>> 0) || 1;
    return {
      id: ['w', o.template, mul, seed, n, (o.teams || []).join('.'), o.baseDist || 'mid', o.forest || 1, o.gold || 1].join(':'),
      name: tpl.name, template: o.template, seed: seed, w: w, h: h, players: n, teams: o.teams || null,
      baseDist: o.baseDist || 'mid', forestMul: o.forest || 1, goldMul: o.gold || 1, mul: mul
    };
  };

  // Ostatni wygenerowany świat jest zapamiętany (ekran ładowania i właściwa gra tworzą tę samą mapę);
  // każda gra dostaje własne kopie tablic zmiennych w trakcie partii (teren, zajętość, mgła).
  var worldMemo = { key: null, m: null };
  R.createWorld = function (def) {
    if (worldMemo.key !== def.id) { worldMemo.m = genWorld(def); worldMemo.key = def.id; }
    var src = worldMemo.m, out = Object.assign({}, src);
    out.terrain = new Uint8Array(src.terrain); out.occ = new Int32Array(src.w * src.h); out.fog = new Uint8Array(src.w * src.h);
    out.trees = src.trees.slice(); out.mines = src.mines.map(function (mn) { return { x: mn.x, y: mn.y, size: mn.size }; }); out.starts = src.starts.map(function (st) { return { x: st.x, y: st.y }; });
    return out;
  };
  function genWorld(def) {
    var tpl = R.MAP_TEMPLATES[def.template] || R.MAP_TEMPLATES.pogranicze, P = tpl.p;
    var rnd = R.rng(def.seed * 2654435761 >>> 0), w = def.w, h = def.h, N = w * h, T = R.TERRAIN, i, j, k;
    var S = Math.sqrt(N / R.MAP_BASE_AREA);                 // skala liniowa względem mapy standardowej
    var m = {
      id: def.id, name: def.name, w: w, h: h, template: def.template,
      terrain: new Uint8Array(N), occ: new Int32Array(N), fog: new Uint8Array(N),
      starts: [], mines: [], trees: [], road: new Uint8Array(N), crop: new Uint8Array(N), props: [], chokes: [], sites: []
    };
    var reserved = new Uint8Array(N), treeMask = new Uint8Array(N), mineMask = new Uint8Array(N), river = new Uint8Array(N), sea = new Uint8Array(N), noTree = new Uint8Array(N);
    function inb(a, b) { return a >= 0 && b >= 0 && a < w && b < h; }
    function K(a, b) { return b * w + a; }
    function ri(a, b) { return Math.floor(a + rnd() * (b - a + 1)); }
    function disc(cx, cy, r, fn) {
      for (var b = Math.floor(cy - r); b <= Math.ceil(cy + r); b++) for (var a = Math.floor(cx - r); a <= Math.ceil(cx + r); a++) {
        if (!inb(a, b)) continue;
        var d = Math.hypot(a + 0.5 - cx, b + 0.5 - cy);
        if (d <= r) fn(a, b, K(a, b), d);
      }
    }
    var nzA = noise2(def.seed + 11), nzB = noise2(def.seed + 23), nzC = noise2(def.seed + 37), nzD = noise2(def.seed + 51), nzE = noise2(def.seed + 67);

    // ---- 1. bazy na elipsie; drużyny obok siebie ----
    var n = Math.max(2, Math.min(8, def.players || 2)), rf = { near: 0.5, mid: 0.74, far: 0.92 }[def.baseDist] || 0.74;
    var order = [];
    for (i = 0; i < n; i++) order.push(i);
    if (def.teams) order.sort(function (a, b) { return (def.teams[a] - def.teams[b]) || (a - b); });
    var cx0 = w / 2, cy0 = h / 2, rx = Math.max(6, (w / 2 - 9) * rf), ry = Math.max(6, (h / 2 - 9) * rf);
    var a0 = n === 2 ? Math.PI * 0.75 + (rnd() - 0.5) * 0.4 : rnd() * Math.PI * 2;
    if (tpl.coast && n === 2) a0 = (rnd() - 0.5) * 0.4;                         // wybrzeże: bazy na wschodzie i zachodzie
    var hubs = new Array(n);
    order.forEach(function (pi, slot) {
      var an = a0 + slot * Math.PI * 2 / n, x = cx0 + Math.cos(an) * rx, y = cy0 + Math.sin(an) * ry;
      if (tpl.coast) y = Math.max(y, h * (tpl.coast + 0.12) + 6);             // nie w morzu
      hubs[pi] = { x: R.clamp(Math.round(x), 8, w - 9), y: R.clamp(Math.round(y), 8, h - 9) };
    });
    for (var it0 = 0; it0 < 20; it0++) for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {          // rozsunięcie zbyt bliskich
      var dxh = hubs[j].x - hubs[i].x, dyh = hubs[j].y - hubs[i].y, dh = Math.hypot(dxh, dyh) || 1;
      if (dh >= 15) continue;
      var push = (15 - dh) / 2 + 0.5;
      hubs[i].x = R.clamp(Math.round(hubs[i].x - dxh / dh * push), 8, w - 9); hubs[i].y = R.clamp(Math.round(hubs[i].y - dyh / dh * push), 8, h - 9);
      hubs[j].x = R.clamp(Math.round(hubs[j].x + dxh / dh * push), 8, w - 9); hubs[j].y = R.clamp(Math.round(hubs[j].y + dyh / dh * push), 8, h - 9);
    }
    hubs.forEach(function (c) { m.starts.push({ x: c.x - 2, y: c.y - 2 }); });
    function nearBase(x, y, r) { for (var q = 0; q < n; q++) if (Math.hypot(hubs[q].x - x, hubs[q].y - y) < r) return true; return false; }
    function minBaseDist(x, y) { var d = 1e9; for (var q = 0; q < n; q++) d = Math.min(d, Math.hypot(hubs[q].x - x, hubs[q].y - y)); return d; }
    hubs.forEach(function (c) { disc(c.x, c.y, 8.5, function (a, b, q) { reserved[q] = 1; noTree[q] = 1; }); });

    // ---- 2. wybrzeże (morze wzdłuż górnej krawędzi) ----
    if (tpl.coast) {
      for (i = 0; i < w; i++) {
        var coastY = h * tpl.coast + (fbm(nzA, i / (14 * S + 6), 3.3, 3) - 0.5) * h * 0.16;
        for (j = 0; j < h; j++) if (j < coastY) { k = K(i, j); m.terrain[k] = T.WATER; sea[k] = 1; }
      }
    }
    // ---- 3. góry: grzbiety (szum grzbietowy) i masywy ----
    var elev = new Float32Array(N);
    if (P.mountains) {
      var ridge = new Float32Array(N), sc = (P.ridgeScale || 16) * Math.max(1, S * 0.8);
      for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
        k = K(i, j);
        var e = fbm(nzB, i / sc, j / sc, 4);
        elev[k] = e;
        ridge[k] = 1 - Math.abs(2 * fbm(nzC, i / sc + 40, j / sc + 40, 3) - 1);
      }
      var land = new Uint8Array(N); for (k = 0; k < N; k++) land[k] = sea[k] ? 0 : 1;
      var thrR = quantile(ridge, P.mountains * 0.55, land), thrE = quantile(elev, P.mountains * 0.45, land);
      for (k = 0; k < N; k++) if (!sea[k] && !reserved[k] && (ridge[k] >= thrR || elev[k] >= thrE)) m.terrain[k] = T.ROCK;
    }
    if (P.hills) {
      var nh = Math.round(N / 900 * P.hills);
      for (var hh = 0; hh < nh; hh++) {
        var hx = ri(4, w - 5), hy = ri(4, h - 5), hr = 2 + rnd() * 2.5;
        if (nearBase(hx, hy, 13)) continue;
        disc(hx, hy, hr, function (a, b, q, d) { if (m.terrain[q] === T.GRASS && rnd() < 1.15 - d / hr * 0.75) m.terrain[q] = T.ROCK; });
      }
    }
    // ---- 4. jeziora i bagna (kwantyle szumu) ----
    var fL = new Float32Array(N), fM = new Float32Array(N), free = new Uint8Array(N);
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      k = K(i, j);
      fL[k] = fbm(nzD, i / (9 + 3 * S), j / (9 + 3 * S), 3);
      fM[k] = fbm(nzE, i / (12 + 4 * S), j / (12 + 4 * S), 4);
      free[k] = m.terrain[k] === T.GRASS && !reserved[k] ? 1 : 0;
    }
    if (P.lakes) { var tl = quantile(fL, P.lakes, free); for (k = 0; k < N; k++) if (free[k] && fL[k] >= tl && minBaseDist(k % w, (k - k % w) / w) > 11) m.terrain[k] = T.WATER; }
    if (P.marsh) {
      var tm = quantile(fM, P.marsh, free), tp = quantile(fM, P.marsh * 0.18, free);
      for (k = 0; k < N; k++) {
        if (m.terrain[k] !== T.GRASS || reserved[k]) continue;
        if (fM[k] >= tp && minBaseDist(k % w, (k - k % w) / w) > 12) m.terrain[k] = T.WATER;            // oczka w środku bagien
        else if (fM[k] >= tm) m.terrain[k] = T.MARSH;
      }
    }

    // ---- 5. rzeki: kilka kandydatów, wybór najdalszego od baz ----
    var rivers = [];
    function riverLine(sx, sy, ang, wid, maxLen) {
      var pts = [], x = sx, y = sy, a = ang, st = 0.5;
      for (var s = 0; s < maxLen / st; s++) {
        pts.push({ x: x, y: y, wd: wid[0] + (wid[1] - wid[0]) * fbm(nzA, s * 0.02 + 100, 7, 2) });
        a += (fbm(nzB, s * 0.035 + 50, sx * 0.1, 2) - 0.5) * 0.18 + (ang - a) * 0.02;
        x += Math.cos(a) * st; y += Math.sin(a) * st;
        if (!inb(Math.floor(x), Math.floor(y))) { pts.push({ x: x, y: y, wd: pts[pts.length - 1].wd }); break; }
        if (sea[K(Math.floor(x), Math.floor(y))] && s > 10) break;
      }
      return pts;
    }
    function scoreLine(pts) { var d = 1e9; for (var q = 0; q < pts.length; q += 3) d = Math.min(d, minBaseDist(pts[q].x, pts[q].y) - pts[q].wd); return d; }
    function edgePoint(side) {
      if (side === 0) return { x: 0.5, y: h * (0.15 + rnd() * 0.7), a: 0 };
      if (side === 1) return { x: w - 0.5, y: h * (0.15 + rnd() * 0.7), a: Math.PI };
      if (side === 2) return { x: w * (0.15 + rnd() * 0.7), y: 0.5, a: Math.PI / 2 };
      return { x: w * (0.15 + rnd() * 0.7), y: h - 0.5, a: -Math.PI / 2 };
    }
    for (var rv = 0; rv < (P.rivers || 0); rv++) {
      var best = null, bs = -1e9, wid = rv === 0 && P.bigRiver ? [P.bigRiver[0], P.bigRiver[1]] : [1.6, 2.6];
      for (var cand = 0; cand < 10; cand++) {
        var side = tpl.coast ? 3 : ri(0, 3), e0 = edgePoint(side);
        var pts = riverLine(e0.x, e0.y, e0.a + (rnd() - 0.5) * 0.5, wid, (w + h) * 1.4);
        var sco = scoreLine(pts) + (pts.length > (w + h) * 0.5 ? 0 : -50);
        if (rivers.length) { var md = 1e9; rivers[0].forEach(function (p, q) { if (q % 4) return; for (var z = 0; z < pts.length; z += 4) md = Math.min(md, Math.hypot(p.x - pts[z].x, p.y - pts[z].y)); }); sco += Math.min(md, 20) * 0.5; }
        if (sco > bs) { bs = sco; best = pts; }
      }
      if (best && bs > 2) rivers.push(best);
    }
    rivers.forEach(function (pts) {
      pts.forEach(function (p) {
        disc(p.x, p.y, p.wd / 2 + 0.35, function (a, b, q) { if (!reserved[q] || sea[q]) { m.terrain[q] = T.WATER; river[q] = 1; } });
        if (P.floodplain) disc(p.x, p.y, p.wd / 2 + P.floodplain, function (a, b, q) { if (m.terrain[q] === T.GRASS && !reserved[q] && fM[q] > 0.45) m.terrain[q] = T.MARSH; });
      });
    });

    // ---- 6. wioski i ruiny (węzły sieci traktów) ----
    var nodes = hubs.map(function (c) { return { x: c.x, y: c.y + 3, kind: 'base' }; });
    function goodSpot(x, y, r, minB) {
      if (!inb(x, y) || nearBase(x, y, minB)) return false;
      var ok = true;
      disc(x, y, r, function (a, b, q) { if (m.terrain[q] !== T.GRASS || reserved[q]) ok = false; });
      return ok;
    }
    var nVil = Math.max(1, Math.round(N / 1700 * (P.villages || 0.6)));
    for (var t = 0, placed = 0; placed < nVil && t < nVil * 40; t++) {
      var vx = ri(6, w - 7), vy = ri(6, h - 7);
      if (!goodSpot(vx, vy, 4.5, 15) || nodes.some(function (nd) { return Math.hypot(nd.x - vx, nd.y - vy) < 16; })) continue;
      placed++;
      var huts = 3 + ri(0, 2), a1 = rnd() * 6.3;
      for (var hu = 0; hu < huts; hu++) {
        var ha = a1 + hu * 6.283 / huts + (rnd() - 0.5) * 0.5, hr2 = 2.4 + rnd() * 1.2, px = vx + Math.cos(ha) * hr2, py = vy + Math.sin(ha) * hr2 * 0.85;
        var bx = Math.floor(px - 0.5), by = Math.floor(py - 0.5);
        for (var yy = by; yy < by + 2; yy++) for (var xx = bx; xx < bx + 2; xx++) if (inb(xx, yy)) m.terrain[K(xx, yy)] = T.RUIN;
        m.props.push({ kind: 'cottage', x: bx + 1, y: by + 1, r: 1.3, seed: ri(0, 2), ruin: true });
      }
      if (rnd() < 0.5) { var sx2 = Math.floor(vx), sy2 = Math.floor(vy); m.terrain[K(sx2, sy2)] = T.RUIN; m.props.push({ kind: rnd() < 0.5 ? 'shrine' : 'haystacks', x: sx2 + 0.5, y: sy2 + 0.5, r: 0.8, seed: ri(0, 1) }); }
      disc(vx, vy, 5.5, function (a, b, q) { reserved[q] = 1; noTree[q] = 1; });
      disc(vx, vy, 9, function (a, b, q, d) { if (d > 5.5 && m.terrain[q] === T.GRASS && fbm(nzC, a / 3, b / 3, 2) > 0.42) { m.crop[q] = 1; noTree[q] = 1; } });
      nodes.push({ x: vx, y: vy, kind: 'village' });
    }
    var nRuin = Math.round(N / 5200 * (P.ruins || 0.5) + (P.ruins ? 0.4 : 0));
    for (t = 0, placed = 0; placed < nRuin && t < nRuin * 60 + 20; t++) {
      var rx2 = ri(8, w - 9), ry2 = ri(8, h - 9);
      if (!goodSpot(rx2, ry2, 5, 18) || nodes.some(function (nd) { return Math.hypot(nd.x - rx2, nd.y - ry2) < 14; })) continue;
      placed++;
      var church = rnd() < 0.3, core = church ? 2 : 3, cx1 = Math.floor(rx2 - core / 2), cy1 = Math.floor(ry2 - core / 2);
      for (yy = cy1; yy < cy1 + core; yy++) for (xx = cx1; xx < cx1 + core; xx++) m.terrain[K(xx, yy)] = T.RUIN;
      m.props.push({ kind: church ? 'church' : 'castle', x: cx1 + core / 2, y: cy1 + core / 2, r: core, seed: 0, ruin: true, s: church ? 0.8 : 0.9 });
      disc(rx2, ry2, 4.6, function (a, b, q, d) { if (d > core * 0.75 && m.terrain[q] === T.GRASS && rnd() < 0.16) m.terrain[q] = T.ROCK; });
      disc(rx2, ry2, 6, function (a, b, q) { reserved[q] = 1; noTree[q] = 1; });
      nodes.push({ x: rx2, y: ry2 + core, kind: 'ruin' });
      m.sites.push({ x: rx2, y: ry2, kind: 'ruin' });
    }

    // ---- 7. miejsca pod dodatkowe osady (polana z dwoma złożami) ----
    var mineSpots = [];
    function canMine(x, y) {
      for (var b = y - 1; b < y + 3; b++) for (var a = x - 1; a < x + 3; a++) { if (!inb(a, b)) return false; var q = K(a, b); if (m.terrain[q] !== T.GRASS || mineMask[q]) return false; }
      return true;
    }
    function setMine(x, y) {
      mineSpots.push({ x: x, y: y, size: 2 });
      for (var b = y; b < y + 2; b++) for (var a = x; a < x + 2; a++) { m.terrain[K(a, b)] = T.GRASS; mineMask[K(a, b)] = 1; }
      disc(x + 1, y + 1, 2.6, function (a, b, q) { reserved[q] = 1; noTree[q] = 1; });
    }
    var nSites = def.mul >= 2 ? Math.round(n * (0.7 + def.mul * 0.12) + N / 9000) : 0;
    for (t = 0, placed = 0; placed < nSites && t < nSites * 80; t++) {
      var qx = ri(8, w - 9), qy = ri(8, h - 9);
      if (!goodSpot(qx, qy, 6, 22) || nodes.some(function (nd) { return Math.hypot(nd.x - qx, nd.y - qy) < 12; }) || m.sites.some(function (sp) { return Math.hypot(sp.x - qx, sp.y - qy) < 20; })) continue;
      if (!canMine(qx + 4, qy - 1) || !canMine(qx - 5, qy + 2)) continue;
      placed++;
      setMine(qx + 4, qy - 1); setMine(qx - 5, qy + 2);
      disc(qx, qy, 6.5, function (a, b, q) { reserved[q] = 1; noTree[q] = 1; });
      m.sites.push({ x: qx, y: qy, kind: 'site' });
      nodes.push({ x: qx, y: qy + 3, kind: 'site' });
    }

    // ---- 8. trakty handlowe: drzewo rozpinające węzłów + kilka pętli, trasy ważonym A* ----
    var cost = new Float32Array(N), forestF = new Float32Array(N), fsc = (P.forestScale || 11) * Math.max(1, Math.sqrt(S));
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) forestF[K(i, j)] = fbm(nzA, i / fsc + 300, j / fsc + 300, 4);
    var forestThr = quantile(forestF, Math.min(0.85, (P.forest || 0.2) * (def.forestMul || 1)), free);
    function baseCost(q) {
      var t2 = m.terrain[q];
      if (sea[q]) return Infinity;
      if (t2 === T.WATER) return river[q] ? 26 : Infinity;
      if (t2 === T.ROCK) return P.mountains ? 9 : 14;
      if (t2 === T.RUIN) return Infinity;
      if (t2 === T.MARSH) return 3.2;
      return 1 + (forestF[q] >= forestThr ? 1.6 : 0);
    }
    for (k = 0; k < N; k++) cost[k] = baseCost(k);
    function route(a, b) {
      var s0 = K(R.clamp(Math.round(a.x), 0, w - 1), R.clamp(Math.round(a.y), 0, h - 1)), g0 = K(R.clamp(Math.round(b.x), 0, w - 1), R.clamp(Math.round(b.y), 0, h - 1));
      var gx = g0 % w, gy = (g0 - gx) / w, dist = new Float64Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), heap = new Heap(), closed = new Uint8Array(N);
      dist[s0] = 0; heap.push(0, s0);
      while (heap.f.length) {
        var cur = heap.pop();
        if (closed[cur]) continue;
        closed[cur] = 1;
        if (cur === g0) break;
        var ci = cur % w, cj = (cur - ci) / w;
        for (var d = 0; d < 8; d++) {
          var ni = ci + DX[d], nj = cj + DY[d];
          if (!inb(ni, nj)) continue;
          var nk = K(ni, nj), c = cost[nk];
          if (c === Infinity) continue;
          var nd = dist[cur] + c * (d < 4 ? 1 : SQ2);
          if (nd < dist[nk]) { dist[nk] = nd; came[nk] = cur; var hx2 = Math.abs(ni - gx), hy2 = Math.abs(nj - gy); heap.push(nd + (Math.max(hx2, hy2) + 0.41 * Math.min(hx2, hy2)) * 0.45, nk); }
        }
      }
      if (came[g0] < 0 && g0 !== s0) return null;
      var out = [], c2 = g0;
      while (c2 !== s0 && c2 >= 0) { out.push(c2); c2 = came[c2]; }
      out.push(s0);
      return out.reverse();
    }
    var edges = [], inTree = [0], used = {};
    while (inTree.length < nodes.length) {
      var be = null, bd2 = 1e9;
      for (var ia = 0; ia < inTree.length; ia++) for (var ib = 0; ib < nodes.length; ib++) {
        if (inTree.indexOf(ib) >= 0) continue;
        var dd = Math.hypot(nodes[inTree[ia]].x - nodes[ib].x, nodes[inTree[ia]].y - nodes[ib].y);
        if (dd < bd2) { bd2 = dd; be = [inTree[ia], ib]; }
      }
      edges.push(be); used[be[0] + '-' + be[1]] = used[be[1] + '-' + be[0]] = 1; inTree.push(be[1]);
    }
    nodes.forEach(function (nd, q) {                                              // pętle: druga najbliższa para
      if (rnd() > (P.roadLoops || 0.35)) return;
      var near = nodes.map(function (o2, z) { return [Math.hypot(o2.x - nd.x, o2.y - nd.y), z]; }).filter(function (p2) { return p2[1] !== q && !used[q + '-' + p2[1]]; }).sort(function (x1, x2) { return x1[0] - x2[0]; })[0];
      if (near && near[0] < 60 * Math.max(1, S * 0.5)) { edges.push([q, near[1]]); used[q + '-' + near[1]] = used[near[1] + '-' + q] = 1; }
    });
    var roadTiles = [];
    edges.forEach(function (ed) {
      var p = route(nodes[ed[0]], nodes[ed[1]]);
      if (!p) return;
      p.forEach(function (q) { roadTiles.push(q); cost[q] = Math.min(cost[q], 0.55); });
    });
    var crossings = {};
    roadTiles.forEach(function (q) {
      var a = q % w, b = (q - a) / w;
      disc(a + 0.5, b + 0.5, 1.05, function (x3, y3, q3) {
        var t3 = m.terrain[q3];
        if (t3 === T.RUIN || sea[q3]) return;
        if (t3 === T.WATER) {
          if (!river[q3]) return;
          m.terrain[q3] = P.fords ? T.DIRT : T.BRIDGE;
          crossings[Math.floor(x3 / 6) + ',' + Math.floor(y3 / 6)] = { x: x3 + 0.5, y: y3 + 0.5, kind: P.fords ? 'ford' : 'bridge' };
        } else if (t3 === T.ROCK) { m.terrain[q3] = T.DIRT; crossings['p' + Math.floor(x3 / 8) + ',' + Math.floor(y3 / 8)] = { x: x3 + 0.5, y: y3 + 0.5, kind: 'pass' }; }
        else if (t3 !== T.BRIDGE) m.terrain[q3] = T.DIRT;
        m.road[q3] = 1; noTree[q3] = 1; m.crop[q3] = 0;
      });
      disc(a + 0.5, b + 0.5, 2.2, function (x3, y3, q3) { noTree[q3] = 1; });
    });
    // przełęcze w grzbietach: szersze przejście
    Object.keys(crossings).forEach(function (key) { var c = crossings[key]; if (c.kind === 'pass') disc(c.x, c.y, 2.2, function (a, b, q) { if (m.terrain[q] === T.ROCK) m.terrain[q] = T.DIRT; }); m.chokes.push(c); });
    // dodatkowe brody na rzekach, z dala od traktów
    rivers.forEach(function (pts) {
      var every = Math.round((P.fordEvery || 34) * Math.max(1, S * 0.6)), last = -every / 2;
      for (var q = 0; q < pts.length; q++) {
        var p = pts[q];
        if (q - last < every * 2 || !inb(Math.floor(p.x), Math.floor(p.y))) continue;
        if (m.chokes.some(function (c) { return Math.hypot(c.x - p.x, c.y - p.y) < every * 0.4; })) continue;
        last = q;
        disc(p.x, p.y, p.wd / 2 + 1.4, function (a, b, q4) { if (river[q4] && m.terrain[q4] === T.WATER) m.terrain[q4] = T.DIRT; });
        m.chokes.push({ x: p.x, y: p.y, kind: 'ford' });
      }
    });

    // ---- 9. złoża: przy każdej bazie, drugie dalej (duże mapy), odległe ----
    hubs.forEach(function (c) {
      var placedM = 0;
      for (var tt = 0; tt < 60 && placedM < 1; tt++) {
        var an = rnd() * 6.283, rr = 7 + rnd() * 2, mx = Math.round(c.x + Math.cos(an) * rr) - 1, my = Math.round(c.y + Math.sin(an) * rr) - 1;
        if (canMine(mx, my)) { setMine(mx, my); placedM++; }
      }
      if (!placedM) { var fx = R.clamp(c.x + (c.x < w / 2 ? 6 : -8), 1, w - 3), fy = R.clamp(c.y + (c.y < h / 2 ? 4 : -6), 1, h - 3); disc(fx + 1, fy + 1, 2, function (a, b, q) { if (m.terrain[q] !== T.GRASS) m.terrain[q] = T.GRASS; }); setMine(fx, fy); }
      if (def.mul >= 4) for (tt = 0; tt < 80; tt++) {
        var an2 = rnd() * 6.283, rr2 = 14 + rnd() * 6, mx2 = Math.round(c.x + Math.cos(an2) * rr2), my2 = Math.round(c.y + Math.sin(an2) * rr2);
        if (canMine(mx2, my2) && !reserved[K(mx2, my2)]) { setMine(mx2, my2); break; }
      }
    });
    var nFar = Math.round(N / 650 * (P.gold || 1) * (def.goldMul || 1));
    for (t = 0, placed = 0; placed < nFar && t < nFar * 60; t++) {
      var gx2 = ri(4, w - 6), gy2 = ri(4, h - 6);
      if (reserved[K(gx2, gy2)] || !canMine(gx2, gy2) || nearBase(gx2, gy2, 18)) continue;
      if (mineSpots.some(function (ms) { return Math.hypot(ms.x - gx2, ms.y - gy2) < 9; })) continue;
      setMine(gx2, gy2); placed++;
      if (P.goldClusters && rnd() < P.goldClusters && canMine(gx2 + 3, gy2 + 1)) setMine(gx2 + 3, gy2 + 1);
    }
    // złoża przy ruinach (skarby)
    m.sites.forEach(function (sp) { if (sp.kind === 'ruin' && rnd() < 0.6) { for (var tt = 0; tt < 20; tt++) { var mx3 = Math.round(sp.x + (rnd() - 0.5) * 12), my3 = Math.round(sp.y + (rnd() - 0.5) * 12); if (canMine(mx3, my3) && Math.hypot(mx3 - sp.x, my3 - sp.y) > 4) { setMine(mx3, my3); break; } } } });

    // ---- 10. lasy: płaty z polanami (kwantyl szumu) + zagajniki; wokół baz drewno na start ----
    for (k = 0; k < N; k++) {
      if (m.terrain[k] !== T.GRASS || noTree[k] || reserved[k] || mineMask[k]) continue;
      var fv = forestF[k], x4 = k % w, y4 = (k - x4) / w;
      if (fv >= forestThr && R.hash(x4, y4, def.seed + 3) < 0.88) treeMask[k] = 1;
      else if (P.riverTrees && river[K(R.clamp(x4 + 2, 0, w - 1), y4)] + river[K(R.clamp(x4 - 2, 0, w - 1), y4)] + river[K(x4, R.clamp(y4 + 2, 0, h - 1))] + river[K(x4, R.clamp(y4 - 2, 0, h - 1))] > 0 && R.hash(x4, y4, 77) < P.riverTrees) treeMask[k] = 1;
    }
    var groves = Math.round(N / 260 * (P.groves || 0.4) * (def.forestMul || 1));
    for (var gv = 0; gv < groves; gv++) {
      var gx3 = ri(2, w - 3), gy3 = ri(2, h - 3), gr = 1.2 + rnd() * 2;
      disc(gx3, gy3, gr, function (a, b, q) { if (m.terrain[q] === T.GRASS && !noTree[q] && !mineMask[q] && rnd() < 0.7) treeMask[q] = 1; });
    }
    if (P.steppeTrees === false) for (k = 0; k < N; k++) if (treeMask[k] && !river[k] && forestF[k] < forestThr) treeMask[k] = 0;
    hubs.forEach(function (c) {
      for (var a = 0; a < 30; a++) {
        var an = rnd() * Math.PI * 2, rr = 7.5 + rnd() * 3.5, tx = Math.round(c.x + Math.cos(an) * rr), ty = Math.round(c.y + Math.sin(an) * rr);
        if (inb(tx, ty) && m.terrain[K(tx, ty)] === T.GRASS && !mineMask[K(tx, ty)] && !m.road[K(tx, ty)]) treeMask[K(tx, ty)] = 1;
      }
      disc(c.x, c.y, 5.6, function (a, b, q) { treeMask[q] = 0; if (R.TERRAIN_BLOCKS[m.terrain[q]] || m.terrain[q] === T.MARSH) m.terrain[q] = T.GRASS; });
    });

    // ---- 11. spójność: każda baza i każde złoże osiągalne z bazy 0 (drzewa liczone jako przeszkoda) ----
    function blockedTile(q) { return R.TERRAIN_BLOCKS[m.terrain[q]] || treeMask[q] || mineMask[q]; }
    function labels() {
      var lab = new Int32Array(N), qq = new Int32Array(N), id = 0;
      for (var s = 0; s < N; s++) {
        if (lab[s] || blockedTile(s)) continue;
        id++; var qh = 0, qt = 0; qq[qt++] = s; lab[s] = id;
        while (qh < qt) { var c = qq[qh++], ci = c % w, cj = (c - ci) / w; for (var d = 0; d < 4; d++) { var ni = ci + DX[d], nj = cj + DY[d]; if (!inb(ni, nj)) continue; var nk = K(ni, nj); if (lab[nk] || blockedTile(nk)) continue; lab[nk] = id; qq[qt++] = nk; } }
      }
      return lab;
    }
    function carve(a, b) {
      for (k = 0; k < N; k++) {
        var t5 = m.terrain[k];
        cost[k] = sea[k] ? Infinity : (mineMask[k] ? Infinity : (t5 === T.WATER ? 12 : (t5 === T.ROCK || t5 === T.RUIN ? 10 : (treeMask[k] ? 4 : 1))));
      }
      var p = route(a, b);
      if (!p) return;
      p.forEach(function (q) {
        var x5 = q % w, y5 = (q - x5) / w;
        disc(x5 + 0.5, y5 + 0.5, 1.2, function (x6, y6, q6) {
          if (mineMask[q6] || sea[q6]) return;
          treeMask[q6] = 0;
          if (m.terrain[q6] === T.WATER) m.terrain[q6] = river[q6] ? T.BRIDGE : T.DIRT;
          else if (m.terrain[q6] === T.ROCK || m.terrain[q6] === T.RUIN) m.terrain[q6] = T.DIRT;
        });
      });
    }
    var lab = labels(), h0 = K(hubs[0].x, hubs[0].y + 3);
    for (i = 1; i < n; i++) if (lab[K(hubs[i].x, hubs[i].y + 3)] !== lab[h0]) { carve({ x: hubs[i].x, y: hubs[i].y + 3 }, { x: hubs[0].x, y: hubs[0].y + 3 }); lab = labels(); }
    function mineReach(ms) {
      for (var b = ms.y - 1; b <= ms.y + 2; b++) for (var a = ms.x - 1; a <= ms.x + 2; a++) if (inb(a, b) && lab[K(a, b)] === lab[h0]) return true;
      return false;
    }
    mineSpots.forEach(function (ms) {
      if (mineReach(ms)) return;
      var tgt = hubs.reduce(function (bst, c) { return Math.hypot(c.x - ms.x, c.y - ms.y) < Math.hypot(bst.x - ms.x, bst.y - ms.y) ? c : bst; }, hubs[0]);
      carve({ x: ms.x - 1, y: ms.y + 1 }, { x: tgt.x, y: tgt.y + 3 }); lab = labels();
    });

    // ---- wynik ----
    for (k = 0; k < N; k++) if (treeMask[k] && m.terrain[k] === T.GRASS && !mineMask[k]) m.trees.push({ x: k % w, y: (k - k % w) / w });
    m.mines = mineSpots;
    m.speed = new Float32Array(N); m.cost = new Float32Array(N);
    for (k = 0; k < N; k++) {
      var sp = R.TERRAIN_SPEED[m.terrain[k]] || 1;
      if (m.road[k] && !R.TERRAIN_BLOCKS[m.terrain[k]]) sp *= R.ROAD_SPEED;
      m.speed[k] = sp; m.cost[k] = 1 / sp;
    }
    m.costMin = 1 / R.ROAD_SPEED;
    m.rivers = rivers.length;
    return m;
  }
})(RZ);
