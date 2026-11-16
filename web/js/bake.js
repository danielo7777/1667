/* RZ — wypalanie sprite'ów z modeli 3D (w przeglądarce, bez plików graficznych).
 * Tak jak w klasycznych RTS-ach grafika powstaje z modeli trójwymiarowych renderowanych
 * do płaskich obrazków: tu robi to mały programowy renderer z buforem głębi.
 *  - rzut dimetryczny 2:1 (ten sam co mapa), kamera patrzy z góry pod kątem 30 stopni,
 *  - światło słoneczne z lewej, cienie rzucane (mapa cieni), okluzja otoczenia,
 *  - proceduralne materiały: tynk, mur pruski, bale, deski, kamień, strzecha, gont, dachówka,
 *  - nadpróbkowanie i zmniejszanie (wygładzone krawędzie), opcjonalny ciemny kontur.
 * Moduł dotyczy wyłącznie wyglądu i nie zna silnika gry. */
(function (R) {
  'use strict';

  var B = R.Bake = {};
  var MAT = B.MAT = {
    FLAT: 0, PLASTER: 1, HALFTIMBER: 2, LOGS: 3, PLANKS: 4, PLANKS_H: 5, STONE: 6, BRICK: 7, THATCH: 8,
    SHINGLE: 9, TILE: 10, COPPER: 11, CLOTH: 12, SKIN: 13, METAL: 14, FOLIAGE: 15, BARK: 16, WOOD: 17,
    EMIT: 18, WINDOW: 19, DOOR: 20, DIRT: 21, HAY: 22, ROCK: 23, ORE: 24, FUR: 25, FEATHER: 26, ROOFPLANK: 27,
    NEEDLES: 28, GOLD: 29, HORSE: 30
  };

  // Kierunki: do słońca (L), do kamery (CAM), światło wypełniające (FILL).
  var L = norm([-0.45, 0.62, 0.72]);
  var CAM = [0.61237, 0.61237, 0.5];
  var FILL = norm([0.9, -0.24, 0.36]);
  var ZK = 1.2247;                   // piksele wysokości na połowę szerokości kafelka (cos 30° * sqrt 2)
  B.L = L;

  // ---------- wektory ----------
  function norm(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function mix3(a, b, t) { return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function fract(x) { return x - Math.floor(x); }
  B.v = { norm: norm, sub: sub, add: add, mul: mul, dot: dot, cross: cross, mix3: mix3 };
  B.clamp = clamp; B.sstep = sstep; B.mix = mix; B.fract = fract;

  // ---------- szum ----------
  function h3(i, j, k) {
    var h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vn3(x, y, z) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    var fx = x - xi, fy = y - yi, fz = z - zi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    var a = mix(mix(h3(xi, yi, zi), h3(xi + 1, yi, zi), fx), mix(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), fx), fy);
    var b = mix(mix(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), fx), mix(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), fx), fy);
    return mix(a, b, fz);
  }
  function vn2(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    return mix(mix(h3(xi, yi, 7), h3(xi + 1, yi, 7), fx), mix(h3(xi, yi + 1, 7), h3(xi + 1, yi + 1, 7), fx), fy);
  }
  function fbm3(x, y, z, oct) {
    var s = 0, a = 0.5, t = 0;
    for (var o = 0; o < oct; o++) { s += a * vn3(x, y, z); t += a; x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
    return s / t;
  }
  function fbm2(x, y, oct) {
    var s = 0, a = 0.5, t = 0;
    for (var o = 0; o < oct; o++) { s += a * vn2(x, y); t += a; x *= 2.03; y *= 2.03; a *= 0.5; }
    return s / t;
  }
  B.h3 = h3; B.vn2 = vn2; B.vn3 = vn3; B.fbm2 = fbm2; B.fbm3 = fbm3;

  function hex(c) {
    if (typeof c !== 'string') return c;
    var n = parseInt(c.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  B.hex = hex;

  // ---------- siatka trójkątów z macierzą przekształceń ----------
  function Mesh() {
    this.P = []; this.N = []; this.M = []; this.C = []; this.Q = []; this.F = [];
    this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.st = [];
    this.mat = 0; this.col = [1, 1, 1]; this.par = null; this.flag = 0; this.anch = {};
  }
  B.Mesh = Mesh;
  var MP = Mesh.prototype;
  MP.tf = function (p) {
    var m = this.m;
    return [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
  };
  MP.push = function () { this.st.push(this.m.slice()); return this; };
  MP.pop = function () { this.m = this.st.pop(); return this; };
  MP.mulM = function (n) {
    var a = this.m, o = new Array(12);
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 4; c++) {
        o[r * 4 + c] = a[r * 4] * n[c] + a[r * 4 + 1] * n[4 + c] + a[r * 4 + 2] * n[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
      }
    }
    this.m = o; return this;
  };
  MP.translate = function (x, y, z) { return this.mulM([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); };
  MP.scale = function (x, y, z) { return this.mulM([x, 0, 0, 0, 0, y === undefined ? x : y, 0, 0, 0, 0, z === undefined ? x : z, 0]); };
  MP.rotZ = function (a) { var c = Math.cos(a), s = Math.sin(a); return this.mulM([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); };
  MP.rotX = function (a) { var c = Math.cos(a), s = Math.sin(a); return this.mulM([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); };
  MP.rotY = function (a) { var c = Math.cos(a), s = Math.sin(a); return this.mulM([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); };
  // Ustawia bieżący materiał: identyfikator, kolor (#rrggbb lub [r,g,b] 0..1), parametry, flagi (2 = wycinanie liści).
  MP.set = function (mat, col, par, flag) { this.mat = mat; this.col = hex(col || '#ffffff'); this.par = par || null; this.flag = flag || 0; return this; };
  MP.anchor = function (name, p) { (this.anch[name] = this.anch[name] || []).push(this.tf(p)); return this; };
  MP._emit = function (a, b, c, na, nb, nc) {
    this.P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    if (na) { this.N.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]); this.F.push(this.flag | 1); }
    else { this.N.push(0, 0, 0, 0, 0, 0, 0, 0, 0); this.F.push(this.flag & ~1); }
    this.M.push(this.mat); this.C.push(this.col[0], this.col[1], this.col[2]); this.Q.push(this.par);
  };
  MP.tri = function (a, b, c) { this._emit(this.tf(a), this.tf(b), this.tf(c)); return this; };
  MP.quad = function (a, b, c, d) {
    var A = this.tf(a), Bq = this.tf(b), Cq = this.tf(c), D = this.tf(d);
    this._emit(A, Bq, Cq); this._emit(A, Cq, D); return this;
  };
  MP.poly = function (pts) {
    var T = pts.map(this.tf, this);
    for (var i = 1; i + 1 < T.length; i++) this._emit(T[0], T[i], T[i + 1]);
    return this;
  };
  MP.box = function (x0, y0, z0, x1, y1, z1) {
    var p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    this.quad(p[4], p[5], p[6], p[7]);       // góra
    this.quad(p[3], p[2], p[6], p[7]);       // +y
    this.quad(p[1], p[2], p[6], p[5]);       // +x
    this.quad(p[0], p[1], p[5], p[4]);       // -y
    this.quad(p[0], p[3], p[7], p[4]);       // -x
    return this;
  };
  // Siatka punktów (wiersze x kolumny) z wygładzonymi normalnymi. closeU zamyka kolumny w pierścień.
  MP.grid = function (rows, closeU) {
    var nr = rows.length, nc = rows[0].length, T = [], Nn = [], i, j, self = this;
    for (i = 0; i < nr; i++) T.push(rows[i].map(self.tf, self));
    var ctr = [0, 0, 0], cnt = 0;
    for (i = 0; i < nr; i++) for (j = 0; j < nc; j++) { ctr = add(ctr, T[i][j]); cnt++; }
    ctr = mul(ctr, 1 / cnt);
    for (i = 0; i < nr; i++) {
      Nn.push([]);
      for (j = 0; j < nc; j++) {
        var jl = closeU ? (j + nc - 1) % nc : Math.max(0, j - 1), jr = closeU ? (j + 1) % nc : Math.min(nc - 1, j + 1);
        var du = sub(T[i][jr], T[i][jl]), dv = sub(T[Math.min(nr - 1, i + 1)][j], T[Math.max(0, i - 1)][j]);
        var n = cross(du, dv), l = Math.sqrt(dot(n, n));
        if (l < 1e-9) n = null;
        else { n = mul(n, 1 / l); if (dot(n, sub(T[i][j], ctr)) < 0) n = mul(n, -1); }
        Nn[i].push(n);
      }
    }
    for (i = 0; i < nr; i++) {
      for (j = 0; j < nc; j++) {
        if (!Nn[i][j]) Nn[i][j] = (i > 0 && Nn[i - 1][j]) || (i + 1 < nr && Nn[i + 1][j]) || norm(sub(T[i][j], ctr));
      }
    }
    var ncj = closeU ? nc : nc - 1;
    for (i = 0; i + 1 < nr; i++) {
      for (j = 0; j < ncj; j++) {
        var j2 = (j + 1) % nc;
        this._emit(T[i][j], T[i][j2], T[i + 1][j2], Nn[i][j], Nn[i][j2], Nn[i + 1][j2]);
        this._emit(T[i][j], T[i + 1][j2], T[i + 1][j], Nn[i][j], Nn[i + 1][j2], Nn[i + 1][j]);
      }
    }
    return this;
  };
  // Elipsoida o środku c i promieniach (rx, ry, rz).
  MP.ell = function (c, rx, ry, rz, nu, nv) {
    nu = nu || 10; nv = nv || 6;
    if (ry === undefined) ry = rx; if (rz === undefined) rz = rx;
    var rows = [];
    for (var i = 0; i <= nv; i++) {
      var ph = -Math.PI / 2 + Math.PI * i / nv, cp = Math.cos(ph), sp = Math.sin(ph), row = [];
      for (var j = 0; j < nu; j++) { var th = 2 * Math.PI * j / nu; row.push([c[0] + rx * cp * Math.cos(th), c[1] + ry * cp * Math.sin(th), c[2] + rz * sp]); }
      rows.push(row);
    }
    return this.grid(rows, true);
  };
  // Walec lub stożek ścięty między punktami p0 i p1 (dowolna oś).
  MP.cyl = function (p0, p1, r0, r1, n, caps) {
    n = n || 8; if (r1 === undefined) r1 = r0;
    var ax = norm(sub(p1, p0)), e1 = norm(cross(ax, Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), e2 = cross(ax, e1);
    var a = [], b = [];
    for (var j = 0; j < n; j++) {
      var th = 2 * Math.PI * j / n, c = Math.cos(th), s = Math.sin(th);
      var d = [e1[0] * c + e2[0] * s, e1[1] * c + e2[1] * s, e1[2] * c + e2[2] * s];
      a.push(add(p0, mul(d, r0))); b.push(add(p1, mul(d, r1)));
    }
    this.grid([a, b], true);
    if (caps !== false) { if (r0 > 1e-6) this.poly(a); if (r1 > 1e-6) this.poly(b); }
    return this;
  };
  // Bryła obrotowa wokół osi z w punkcie (cx, cy): profile = [[promień, wysokość], ...].
  MP.lathe = function (profile, n, cx, cy) {
    n = n || 12; cx = cx || 0; cy = cy || 0;
    var rows = profile.map(function (pr) {
      var row = [];
      for (var j = 0; j < n; j++) { var th = 2 * Math.PI * j / n; row.push([cx + pr[0] * Math.cos(th), cy + pr[0] * Math.sin(th), pr[1]]); }
      return row;
    });
    return this.grid(rows, true);
  };
  // Prostokątny panel (okno, drzwi) z własnym układem uv: o = lewy dolny róg, tu i tv = osie, w i h = wymiary.
  MP.panel = function (mat, col, o, tu, tv, w, h, extra) {
    var keep = [this.mat, this.col, this.par, this.flag];
    var To = this.tf(o), Tu = norm(sub(this.tf(add(o, tu)), To)), Tv = norm(sub(this.tf(add(o, tv)), To));
    var par = { o: To, tu: Tu, tv: Tv, w: w, h: h };
    if (extra) Object.keys(extra).forEach(function (k) { par[k] = extra[k]; });
    this.set(mat, col, par);
    this.quad(o, add(o, mul(tu, w)), add(add(o, mul(tu, w)), mul(tv, h)), add(o, mul(tv, h)));
    this.mat = keep[0]; this.col = keep[1]; this.par = keep[2]; this.flag = keep[3];
    return this;
  };

  // ---------- materiały: kolor powierzchni w punkcie p o normalnej N ----------
  // Zwraca przez obiekt o: r,g,b (albedo), em (świecenie 0..1), sp (połysk 0..1).
  var o = { r: 0, g: 0, b: 0, em: 0, sp: 0 };
  function shadeMat(mat, cr, cg, cb, p, N, par) {
    var x = p[0], y = p[1], z = p[2], k = 1, n, hl = Math.sqrt(N[0] * N[0] + N[1] * N[1]), t, h, f, row, col, e;
    o.em = 0; o.sp = 0;
    if (par && par.cyl) t = Math.atan2(y - par.cy, x - par.cx) * par.r;
    else if (hl > 0.25) t = (-N[1] * x + N[0] * y) / hl;
    else t = x;
    h = hl > 0.25 ? (hl > 0.985 ? z : z / hl) : y;
    switch (mat) {
      case MAT.PLASTER:
        k = 0.9 + 0.16 * fbm3(x * 4, y * 4, z * 4, 3);
        k *= mix(0.8, 1, sstep(0, 0.3, z)) * (0.93 + 0.07 * vn2(t * 9, z * 1.3));
        break;
      case MAT.HALFTIMBER: {
        var ft = fract(t / 0.5 + 0.25), fz = fract(z / 0.42), cell = h3(Math.floor(t / 0.5 + 0.25), Math.floor(z / 0.42), 3);
        var beam = ft < 0.11 || fz < 0.13 || (cell < 0.45 && Math.abs((cell < 0.22 ? ft : 1 - ft) - fz) < 0.085);
        if (beam) { cr = 0.24; cg = 0.15; cb = 0.09; k = 0.8 + 0.4 * vn2(t * 30, z * 30); }
        else { k = 0.92 + 0.12 * fbm3(x * 5, y * 5, z * 5, 2); k *= mix(0.84, 1, sstep(0, 0.25, z)); }
        break;
      }
      case MAT.LOGS: {
        f = fract(z / 0.13); row = Math.floor(z / 0.13);
        k = (0.5 + 0.62 * Math.sin(f * Math.PI)) * (0.82 + 0.3 * vn2(t * 5 + row * 3.7, row * 9.1)) * (0.9 + 0.2 * vn2(t * 60, row));
        if (f < 0.1) k *= 0.5;
        break;
      }
      case MAT.PLANKS: {
        f = fract(t / 0.1); col = Math.floor(t / 0.1);
        k = (0.8 + 0.3 * h3(col, 5, 1)) * (0.88 + 0.2 * vn2(col * 3.1, z * 9)) * (f < 0.09 ? 0.5 : 1);
        k *= mix(0.82, 1, sstep(0, 0.2, z));
        break;
      }
      case MAT.PLANKS_H: {
        f = fract(z / 0.085); row = Math.floor(z / 0.085);
        k = (0.8 + 0.3 * h3(row, 9, 2)) * (0.88 + 0.2 * vn2(t * 9, row * 3.3)) * (f < 0.12 ? 0.55 : 1);
        break;
      }
      case MAT.STONE: {
        row = Math.floor(z / 0.15); f = fract(z / 0.15);
        var bt = t / 0.27 + (row & 1) * 0.5 + h3(row, 1, 4) * 0.3; col = Math.floor(bt); e = fract(bt);
        n = h3(col, row, 11);
        k = (0.74 + 0.42 * n) * (0.9 + 0.2 * fbm3(x * 9, y * 9, z * 9, 2));
        if (f < 0.1 || e < 0.07) k *= 0.56;
        else if (f > 0.86 || e > 0.93) k *= 1.1;
        cr *= 0.96 + 0.1 * h3(col, row, 12); cb *= 0.94 + 0.12 * h3(col, row, 13);
        k *= mix(0.86, 1, sstep(0, 0.25, z));
        break;
      }
      case MAT.BRICK: {
        row = Math.floor(z / 0.075); f = fract(z / 0.075);
        var bb = t / 0.17 + (row & 1) * 0.5; col = Math.floor(bb); e = fract(bb);
        k = (0.78 + 0.36 * h3(col, row, 21)) * (0.92 + 0.14 * vn3(x * 20, y * 20, z * 20));
        if (f < 0.14 || e < 0.08) { cr = 0.62; cg = 0.58; cb = 0.52; k *= 0.8; }
        break;
      }
      case MAT.THATCH: {
        row = h / 0.2; f = fract(row + 0.12 * vn2(t * 14, Math.floor(row)));
        k = (0.72 + 0.4 * vn2(t * 55, h * 4)) * (0.86 + 0.22 * fbm2(t * 4, h * 4, 2));
        k *= f > 0.84 ? 0.62 : (0.9 + 0.2 * f);
        break;
      }
      case MAT.HAY:
        k = (0.72 + 0.42 * vn3(x * 45, y * 45, z * 12)) * (0.86 + 0.24 * fbm3(x * 5, y * 5, z * 5, 2));
        break;
      case MAT.SHINGLE: case MAT.TILE: case MAT.ROOFPLANK: {
        var rh = mat === MAT.TILE ? 0.1 : (mat === MAT.ROOFPLANK ? 0.5 : 0.085), cw = mat === MAT.TILE ? 0.075 : (mat === MAT.ROOFPLANK ? 0.09 : 0.065);
        row = Math.floor(h / rh); f = fract(h / rh);
        var st = t / cw + (mat === MAT.ROOFPLANK ? 0 : (row & 1) * 0.5 + h3(row, 3, 5) * 0.4); col = Math.floor(st); e = fract(st);
        n = h3(col, row, 31);
        k = (0.76 + 0.38 * n) * (0.9 + 0.16 * vn3(x * 25, y * 25, z * 25));
        if (mat === MAT.TILE) k *= 0.72 + 0.36 * Math.sin(e * Math.PI);
        else if (e < 0.1) k *= 0.6;
        if (f < 0.16) k *= 0.6; else if (f > 0.8) k *= 1.08;
        if (mat !== MAT.TILE) {                       // porosty i mech na starym drewnie
          var moss = sstep(0.56, 0.72, fbm3(x * 2.2, y * 2.2, z * 2.2, 3));
          cr = mix(cr, 0.36, moss * 0.5); cg = mix(cg, 0.42, moss * 0.5); cb = mix(cb, 0.24, moss * 0.5);
        }
        break;
      }
      case MAT.COPPER: {
        e = fract(t / 0.16);
        k = (0.86 + 0.2 * fbm3(x * 6, y * 6, z * 6, 3)) * (e < 0.08 ? 0.72 : 1) * (0.9 + 0.12 * vn2(t * 3, h * 14));
        break;
      }
      case MAT.CLOTH: k = 0.92 + 0.14 * fbm3(x * 14, y * 14, z * 14, 2); break;
      case MAT.FUR: k = 0.75 + 0.45 * vn3(x * 70, y * 70, z * 70); break;
      case MAT.HORSE: k = 0.92 + 0.12 * fbm3(x * 9, y * 9, z * 9, 2); o.sp = 0.12; break;
      case MAT.FEATHER: k = 0.84 + 0.22 * vn3(x * 60, y * 60, z * 18); break;
      case MAT.SKIN: k = 1; break;
      case MAT.METAL: k = 0.82 + 0.22 * vn3(x * 30, y * 30, z * 30); o.sp = 0.55; break;
      case MAT.GOLD: k = 0.9 + 0.2 * vn3(x * 30, y * 30, z * 30); o.sp = 0.7; break;
      case MAT.FOLIAGE: {
        n = fbm3(x * 7, y * 7, z * 7, 3); var n2 = vn3(x * 26, y * 26, z * 26);
        k = 0.5 + 0.75 * n + 0.3 * (n2 - 0.5);
        cr *= 0.9 + 0.5 * n; cb *= 0.8;
        break;
      }
      case MAT.NEEDLES: {
        n = vn3(x * 30, y * 30, z * 9); k = 0.55 + 0.7 * n * (0.7 + 0.5 * fbm3(x * 5, y * 5, z * 5, 2));
        break;
      }
      case MAT.BARK: k = (0.7 + 0.5 * vn2(t * 40, z * 5)) * (0.85 + 0.25 * vn3(x * 9, y * 9, z * 9)); break;
      case MAT.WOOD: k = 0.82 + 0.3 * vn3(x * 12, y * 12, z * 40) * vn3(x * 40, y * 40, z * 9) * 2; break;
      case MAT.DIRT: k = 0.8 + 0.35 * fbm3(x * 9, y * 9, z * 9, 3); break;
      case MAT.ROCK: {
        n = fbm3(x * 5, y * 5, z * 5, 4); k = 0.66 + 0.6 * n;
        var crack = Math.abs(fbm3(x * 3.1 + 9, y * 3.1, z * 3.1, 3) - 0.5);
        if (crack < 0.018) k *= 0.6;
        var ms = sstep(0.55, 0.75, fbm3(x * 3 + 5, y * 3, z * 3, 2)) * sstep(0.3, 0.9, N[2]);
        cr = mix(cr, 0.36, ms * 0.6); cg = mix(cg, 0.44, ms * 0.6); cb = mix(cb, 0.22, ms * 0.6);
        break;
      }
      case MAT.ORE: {
        n = fbm3(x * 5, y * 5, z * 5, 4); k = 0.66 + 0.6 * n;
        var vein = vn3(x * 16, y * 16, z * 16) * (0.6 + 0.8 * vn3(x * 3, y * 3, z * 3));
        if (vein > 0.6) { cr = 1.0; cg = 0.78; cb = 0.2; k = 0.85 + 0.6 * (vein - 0.6); o.sp = 0.8; }
        break;
      }
      case MAT.EMIT: o.em = 1; break;
      case MAT.WINDOW: case MAT.DOOR: {
        var d = sub(p, par.o), u = dot(d, par.tu) / par.w, v = dot(d, par.tv) / par.h;
        var bw = (par.fw || 0.035) / par.w, bh = (par.fw || 0.035) / par.h;
        if (mat === MAT.WINDOW) {
          var arch = par.arch && v > 0.72 && Math.pow((u - 0.5) * 2, 2) + Math.pow((v - 0.72) / 0.28, 2) > 1;
          if (arch) { cr = par.wall[0]; cg = par.wall[1]; cb = par.wall[2]; k = 0.95; }
          else if (u < bw || u > 1 - bw || v < bh || v > 1 - bh || Math.abs(u - 0.5) < bw * 0.45 || Math.abs(v - (par.arch ? 0.5 : 0.55)) < bh * 0.4) {
            cr = par.frame ? par.frame[0] : 0.2; cg = par.frame ? par.frame[1] : 0.13; cb = par.frame ? par.frame[2] : 0.08; k = 0.9;
          } else if (par.lit) {
            cr = 1.0; cg = 0.74 + 0.1 * v; cb = 0.3; o.em = 0.78 + 0.2 * vn2(u * 3 + par.o[0] * 7, v * 3);
          } else {
            cr = 0.1 + 0.16 * v; cg = 0.14 + 0.2 * v; cb = 0.2 + 0.26 * v; k = 1; o.sp = 0.5;
            if (Math.abs(u - v * 0.6 - 0.1) < 0.07) { cr += 0.14; cg += 0.16; cb += 0.18; }
          }
        } else {
          var pl = fract(u * (par.planks || 4));
          k = (0.8 + 0.3 * h3(Math.floor(u * (par.planks || 4)), 3, 8)) * (pl < 0.1 ? 0.55 : 1);
          if (Math.abs(v - 0.25) < 0.035 || Math.abs(v - 0.75) < 0.035) { cr = 0.16; cg = 0.15; cb = 0.15; k = 1; o.sp = 0.3; }
          if (par.arch && v > 0.7 && Math.pow((u - 0.5) * 2, 2) + Math.pow((v - 0.7) / 0.3, 2) > 1) { cr = par.wall[0]; cg = par.wall[1]; cb = par.wall[2]; k = 0.95; }
        }
        break;
      }
      default: k = 1;
    }
    o.r = cr * k; o.g = cg * k; o.b = cb * k;
  }

  // ---------- rasteryzacja ----------
  // Bufor głębi dla trójkątów rzutowanych funkcją (sx, sy, d). Większe d = bliżej.
  function rasterDepth(SV, nT, W, H, depth, skip) {
    for (var t = 0; t < nT; t++) {
      if (skip && skip[t]) continue;
      var k = t * 9, ax = SV[k], ay = SV[k + 1], ad = SV[k + 2], bx = SV[k + 3], by = SV[k + 4], bd = SV[k + 5], cx = SV[k + 6], cy = SV[k + 7], cd = SV[k + 8];
      var area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-7) continue;
      var inv = 1 / area;
      var x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      var y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (var y = y0; y <= y1; y++) {
        var py = y + 0.5;
        for (var x = x0; x <= x1; x++) {
          var px = x + 0.5;
          var w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * inv;
          var w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * inv;
          var w2 = 1 - w0 - w1;
          if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
          var d = w0 * ad + w1 * bd + w2 * cd, idx = y * W + x;
          if (d > depth[idx]) depth[idx] = d;
        }
      }
    }
  }

  /* Renderuje siatkę do obrazu RGBA.
   * opt: q (skala: 1 = kafelek 64x32 px), ss (nadpróbkowanie), cell {w,h,ax,ay} (stała ramka w pikselach wyjścia),
   *      outline (ciemny kontur), shadow (cień na ziemi, domyślnie tak), pad (margines).
   * Zwraca { img: ImageData, w, h, ax, ay, anchors: {nazwa: [[x,y],...]} }; (ax, ay) to punkt (0,0,0) modelu. */
  B.render = function (mesh, opt) {
    opt = opt || {};
    var q = opt.q || 1.5, ss = opt.ss || 2, HWs = 32 * q * ss, HHs = HWs / 2, ZSs = HWs * ZK;
    var P = mesh.P, Nn = mesh.N, nT = mesh.M.length, i, k, t;
    var groundShadow = opt.shadow !== false;
    // Zakres na ekranie (z cieniem na ziemi).
    var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    for (i = 0; i < nT * 3; i++) {
      var X = P[i * 3], Y = P[i * 3 + 1], Z = P[i * 3 + 2];
      var sx = (X - Y) * HWs, sy = (X + Y) * HHs - Z * ZSs;
      if (sx < minx) minx = sx; if (sx > maxx) maxx = sx; if (sy < miny) miny = sy; if (sy > maxy) maxy = sy;
      if (groundShadow && Z > 0) {
        var gx = X - L[0] * Z / L[2], gy = Y - L[1] * Z / L[2];
        sx = (gx - gy) * HWs; sy = (gx + gy) * HHs;
        if (sx < minx) minx = sx; if (sx > maxx) maxx = sx; if (sy < miny) miny = sy; if (sy > maxy) maxy = sy;
      }
    }
    var W, H, OX, OY, pad = (opt.pad === undefined ? 3 : opt.pad) * ss;
    if (opt.cell) { W = opt.cell.w * ss; H = opt.cell.h * ss; OX = opt.cell.ax * ss; OY = opt.cell.ay * ss; }
    else {
      OX = Math.ceil((-minx + pad) / ss) * ss; OY = Math.ceil((-miny + pad) / ss) * ss;
      W = Math.ceil((maxx + OX + pad) / ss) * ss; H = Math.ceil((maxy + OY + pad) / ss) * ss;
    }
    var Wo = W / ss, Ho = H / ss;
    // Wierzchołki na ekranie.
    var SV = new Float32Array(nT * 9);
    for (i = 0; i < nT * 3; i++) {
      var x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      SV[i * 3] = (x - y) * HWs + OX; SV[i * 3 + 1] = (x + y) * HHs - z * ZSs + OY; SV[i * 3 + 2] = (x + y) * CAM[0] + z * CAM[2];
    }
    // Bufor G: głębia, normalna, indeks trójkąta.
    var depth = new Float32Array(W * H).fill(-1e9), NB = new Float32Array(W * H * 3), TI = new Int32Array(W * H).fill(-1);
    for (t = 0; t < nT; t++) {
      k = t * 9;
      var ax = SV[k], ay = SV[k + 1], ad = SV[k + 2], bx = SV[k + 3], by = SV[k + 4], bd = SV[k + 5], cx = SV[k + 6], cy = SV[k + 7], cd = SV[k + 8];
      var area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-7) continue;
      var inv = 1 / area, fl = mesh.F[t], smooth = fl & 1, cut = fl & 2;
      var fnx = 0, fny = 0, fnz = 0;
      if (!smooth) {
        var e1x = P[k + 3] - P[k], e1y = P[k + 4] - P[k + 1], e1z = P[k + 5] - P[k + 2], e2x = P[k + 6] - P[k], e2y = P[k + 7] - P[k + 1], e2z = P[k + 8] - P[k + 2];
        fnx = e1y * e2z - e1z * e2y; fny = e1z * e2x - e1x * e2z; fnz = e1x * e2y - e1y * e2x;
        var fl2 = Math.sqrt(fnx * fnx + fny * fny + fnz * fnz) || 1; fnx /= fl2; fny /= fl2; fnz /= fl2;
      }
      var x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      var y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (var yy = y0; yy <= y1; yy++) {
        var py = yy + 0.5;
        for (var xx = x0; xx <= x1; xx++) {
          var px = xx + 0.5;
          var w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * inv;
          var w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * inv;
          var w2 = 1 - w0 - w1;
          if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
          var d = w0 * ad + w1 * bd + w2 * cd, idx = yy * W + xx;
          if (d <= depth[idx]) continue;
          var nx = fnx, ny = fny, nz = fnz;
          if (smooth) { nx = w0 * Nn[k] + w1 * Nn[k + 3] + w2 * Nn[k + 6]; ny = w0 * Nn[k + 1] + w1 * Nn[k + 4] + w2 * Nn[k + 7]; nz = w0 * Nn[k + 2] + w1 * Nn[k + 5] + w2 * Nn[k + 8]; }
          if (cut) {
            var wx = w0 * P[k] + w1 * P[k + 3] + w2 * P[k + 6], wy = w0 * P[k + 1] + w1 * P[k + 4] + w2 * P[k + 7], wz = w0 * P[k + 2] + w1 * P[k + 5] + w2 * P[k + 8];
            var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, facing = Math.abs(nx * CAM[0] + ny * CAM[1] + nz * CAM[2]) / nl;
            var cs = (mesh.Q[t] && mesh.Q[t].cut) || 9;
            if (fbm3(wx * cs, wy * cs, wz * cs, 2) < 0.16 + (1 - facing) * 0.56) continue;
          }
          depth[idx] = d; TI[idx] = t; NB[idx * 3] = nx; NB[idx * 3 + 1] = ny; NB[idx * 3 + 2] = nz;
        }
      }
    }
    // Mapa cieni: rzut wzdłuż kierunku światła.
    var U = norm(cross(L, [0, 0, 1])), V = cross(L, U), rS = Math.min(HWs * 0.85, 110);
    var lminu = 1e9, lminv = 1e9, lmaxu = -1e9, lmaxv = -1e9;
    for (i = 0; i < nT * 3; i++) {
      var lu = P[i * 3] * U[0] + P[i * 3 + 1] * U[1] + P[i * 3 + 2] * U[2], lv = P[i * 3] * V[0] + P[i * 3 + 1] * V[1] + P[i * 3 + 2] * V[2];
      if (lu < lminu) lminu = lu; if (lu > lmaxu) lmaxu = lu; if (lv < lminv) lminv = lv; if (lv > lmaxv) lmaxv = lv;
    }
    var SW = Math.max(2, Math.ceil((lmaxu - lminu) * rS) + 4), SH = Math.max(2, Math.ceil((lmaxv - lminv) * rS) + 4);
    var LV = new Float32Array(nT * 9), sdepth = new Float32Array(SW * SH).fill(-1e9);
    for (i = 0; i < nT * 3; i++) {
      var qx = P[i * 3], qy = P[i * 3 + 1], qz = P[i * 3 + 2];
      LV[i * 3] = (qx * U[0] + qy * U[1] + qz * U[2] - lminu) * rS + 2;
      LV[i * 3 + 1] = (qx * V[0] + qy * V[1] + qz * V[2] - lminv) * rS + 2;
      LV[i * 3 + 2] = qx * L[0] + qy * L[1] + qz * L[2];
    }
    var noCast = null;
    for (t = 0; t < nT; t++) if (mesh.F[t] & 4) { noCast = noCast || new Uint8Array(nT); noCast[t] = 1; }
    rasterDepth(LV, nT, SW, SH, sdepth, noCast);
    var fast = opt.pcf === false;
    function lit(wx, wy, wz, bias) {
      var u = (wx * U[0] + wy * U[1] + wz * U[2] - lminu) * rS + 2, v = (wx * V[0] + wy * V[1] + wz * V[2] - lminv) * rS + 2;
      var dl = wx * L[0] + wy * L[1] + wz * L[2] + bias, s = 0;
      if (fast) { var fu = Math.floor(u), fv = Math.floor(v); return (fu < 0 || fv < 0 || fu >= SW || fv >= SH || sdepth[fv * SW + fu] <= dl) ? 1 : 0; }
      for (var a = -1; a <= 1; a++) {
        for (var b = -1; b <= 1; b++) {
          var iu = Math.floor(u + a * 0.9), iv = Math.floor(v + b * 0.9);
          if (iu < 0 || iv < 0 || iu >= SW || iv >= SH || sdepth[iv * SW + iu] <= dl) s++;
        }
      }
      return s / 9;
    }
    // Odtworzenie punktu świata z piksela i głębi.
    var zden = CAM[0] * ZSs / HHs + CAM[2];
    // Cieniowanie i zmniejszanie.
    var acc = new Float32Array(Wo * Ho * 4), solid = new Float32Array(Wo * Ho), pos = [0, 0, 0], Nv = [0, 0, 1];
    var nAO = opt.ao === false ? 0 : 8, aoR = HWs * 0.16, AOS = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]];
    for (var Y2 = 0; Y2 < H; Y2++) {
      for (var X2 = 0; X2 < W; X2++) {
        var id = Y2 * W + X2, ti = TI[id], oi = (Math.floor(Y2 / ss) * Wo + Math.floor(X2 / ss)) * 4;
        var u2 = (X2 + 0.5 - OX) / HWs, sy2 = Y2 + 0.5 - OY;
        if (ti < 0) {
          if (!groundShadow) continue;
          var v2 = sy2 / HHs, gx2 = (u2 + v2) / 2, gy2 = (v2 - u2) / 2;
          var sh = 1 - lit(gx2, gy2, 0, 0.02);
          if (sh > 0) acc[oi + 3] += sh * 0.4;
          continue;
        }
        var dd = depth[id], zz = (dd - CAM[0] * sy2 / HHs) / zden, vv = (sy2 + zz * ZSs) / HHs;
        pos[0] = (u2 + vv) / 2; pos[1] = (vv - u2) / 2; pos[2] = zz;
        var nx2 = NB[id * 3], ny2 = NB[id * 3 + 1], nz2 = NB[id * 3 + 2], nl2 = Math.sqrt(nx2 * nx2 + ny2 * ny2 + nz2 * nz2) || 1;
        nx2 /= nl2; ny2 /= nl2; nz2 /= nl2;
        if (nx2 * CAM[0] + ny2 * CAM[1] + nz2 * CAM[2] < 0) { nx2 = -nx2; ny2 = -ny2; nz2 = -nz2; }
        Nv[0] = nx2; Nv[1] = ny2; Nv[2] = nz2;
        shadeMat(mesh.M[ti], mesh.C[ti * 3], mesh.C[ti * 3 + 1], mesh.C[ti * 3 + 2], pos, Nv, mesh.Q[ti]);
        var r = o.r, g = o.g, b = o.b;
        if (o.em < 1) {
          var ndl = nx2 * L[0] + ny2 * L[1] + nz2 * L[2];
          var soft = mesh.M[ti] === MAT.FOLIAGE || mesh.M[ti] === MAT.NEEDLES;
          if (soft) ndl = ndl * 0.6 + 0.4;                 // liście przepuszczają światło
          var s2 = ndl > 0 ? lit(pos[0], pos[1], pos[2], 0.035 + 0.08 * (1 - ndl)) : 0;
          if (ndl < 0) ndl = 0;
          // Okluzja otoczenia z bufora głębi (próbki wokół piksela, ziemia też zasłania).
          var occ = 0;
          for (var sI = 0; sI < nAO; sI++) {
            var rr = aoR * (sI & 1 ? 1 : 0.5), sxp = Math.round(X2 + AOS[sI][0] * rr), syp = Math.round(Y2 + AOS[sI][1] * rr * 0.5);
            var px2, py2, pz2, su = (sxp + 0.5 - OX) / HWs, ssy = syp + 0.5 - OY;
            if (sxp < 0 || syp < 0 || sxp >= W || syp >= H || TI[syp * W + sxp] < 0) { var gv = ssy / HHs; px2 = (su + gv) / 2; py2 = (gv - su) / 2; pz2 = 0; }
            else { var d3 = depth[syp * W + sxp]; pz2 = (d3 - CAM[0] * ssy / HHs) / zden; var v3 = (ssy + pz2 * ZSs) / HHs; px2 = (su + v3) / 2; py2 = (v3 - su) / 2; }
            var vx = px2 - pos[0], vy = py2 - pos[1], vz = pz2 - pos[2], vl = Math.sqrt(vx * vx + vy * vy + vz * vz);
            if (vl < 1e-4 || vl > 0.6) continue;
            var cosv = (vx * nx2 + vy * ny2 + vz * nz2) / vl;
            if (cosv > 0.15) occ += (cosv - 0.15) * (1 - vl / 0.6);
          }
          var ao = 1 - Math.min(0.62, occ * 0.24);
          var sky = 0.5 + 0.5 * nz2, fill = Math.max(0, nx2 * FILL[0] + ny2 * FILL[1] + nz2 * FILL[2]);
          var sun = ndl * s2 * 1.02, amb = sky * 0.44 * ao, bnc = (1 - sky) * 0.2 * ao, fi = fill * 0.2 * ao;
          var lr = sun * 1.06 + amb * 0.8 + bnc * 0.95 + fi, lg = sun * 1.0 + amb * 0.88 + bnc * 0.82 + fi * 0.96, lb = sun * 0.86 + amb * 1.04 + bnc * 0.6 + fi * 0.9;
          var em = o.em;
          r = r * (lr * (1 - em) + em * 1.1); g = g * (lg * (1 - em) + em * 1.1); b = b * (lb * (1 - em) + em * 1.1);
          if (o.sp > 0) {                                  // połysk: odbicie słońca w stronę kamery
            var hx = L[0] + CAM[0], hy = L[1] + CAM[1], hz = L[2] + CAM[2], hl2 = Math.sqrt(hx * hx + hy * hy + hz * hz);
            var nh = Math.max(0, (nx2 * hx + ny2 * hy + nz2 * hz) / hl2), sp = Math.pow(nh, 18) * o.sp * (0.3 + 0.7 * s2) * 1.1;
            r += sp; g += sp; b += sp * 0.9;
          }
        }
        acc[oi] += r; acc[oi + 1] += g; acc[oi + 2] += b; acc[oi + 3] += 1; solid[oi >> 2] += 1;
      }
    }
    // Zapis: uśrednianie próbek, lekka krzywa kontrastu, kontur.
    var img = new ImageData(Wo, Ho), D = img.data, n2 = ss * ss;
    for (i = 0; i < Wo * Ho; i++) {
      var sc = solid[i], a = acc[i * 4 + 3] / n2;
      if (a <= 0.002) continue;
      if (sc > 0) {
        var cr = clamp(acc[i * 4] / sc, 0, 1), cg = clamp(acc[i * 4 + 1] / sc, 0, 1), cb = clamp(acc[i * 4 + 2] / sc, 0, 1), cover = sc / n2;
        cr = cr * cr * (3 - 2 * cr) * 0.35 + cr * 0.65; cg = cg * cg * (3 - 2 * cg) * 0.35 + cg * 0.65; cb = cb * cb * (3 - 2 * cb) * 0.35 + cb * 0.65;
        // Piksel częściowo pokryty: reszta to cień na ziemi (czerń), więc kolor ściemniamy proporcjonalnie.
        var mixc = cover / a;
        D[i * 4] = clamp(cr * 255 * mixc, 0, 255); D[i * 4 + 1] = clamp(cg * 255 * mixc, 0, 255); D[i * 4 + 2] = clamp(cb * 255 * mixc, 0, 255);
        D[i * 4 + 3] = clamp(a * 255, 0, 255);
      } else {
        D[i * 4] = 8; D[i * 4 + 1] = 10; D[i * 4 + 2] = 18; D[i * 4 + 3] = clamp(a * 255, 0, 255);
      }
    }
    if (opt.outline) {
      var oa = opt.outline === true ? 0.72 : opt.outline, src = new Float32Array(Wo * Ho);
      for (i = 0; i < Wo * Ho; i++) src[i] = solid[i] / n2;
      for (var oy = 0; oy < Ho; oy++) {
        for (var oxx = 0; oxx < Wo; oxx++) {
          i = oy * Wo + oxx;
          if (src[i] > 0.6) continue;
          var mx = Math.max(oxx > 0 ? src[i - 1] : 0, oxx < Wo - 1 ? src[i + 1] : 0, oy > 0 ? src[i - Wo] : 0, oy < Ho - 1 ? src[i + Wo] : 0);
          if (mx < 0.6) continue;
          var al = oa * (1 - src[i]), ea = D[i * 4 + 3] / 255, na = al + ea * (1 - al);
          D[i * 4] = (22 * al + D[i * 4] * ea * (1 - al)) / na; D[i * 4 + 1] = (15 * al + D[i * 4 + 1] * ea * (1 - al)) / na; D[i * 4 + 2] = (12 * al + D[i * 4 + 2] * ea * (1 - al)) / na;
          D[i * 4 + 3] = na * 255;
        }
      }
    }
    var anchors = {};
    Object.keys(mesh.anch).forEach(function (name) {
      anchors[name] = mesh.anch[name].map(function (p) {
        return [((p[0] - p[1]) * HWs + OX) / ss, ((p[0] + p[1]) * HHs - p[2] * ZSs + OY) / ss];
      });
    });
    return { img: img, w: Wo, h: Ho, ax: OX / ss, ay: OY / ss, anchors: anchors, q: q };
  };

  // Wynik jako płótno (dla pojedynczych sprite'ów).
  B.toCanvas = function (res) {
    var c = document.createElement('canvas');
    c.width = res.w; c.height = res.h;
    c.getContext('2d').putImageData(res.img, 0, 0);
    return c;
  };
})(RZ);
