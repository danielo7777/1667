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
        return out.reverse();
      }
      if (++expanded > maxNodes) return null;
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
        var nk = nj * w + ni, nd = dc + (d < 4 ? 1 : SQ2) * (cost ? cost[cur] : 1);
        if (nd < dist[nk]) { dist[nk] = nd; heap.push(nd, nk); }
      }
    }
    return dist;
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
})(RZ);
