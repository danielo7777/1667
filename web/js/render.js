/* RZ — renderowanie 3D (WebGL) bez zewnętrznych bibliotek.
 * Teren z wysokościami i kolorami, modele jednostek, budynków i zasobów złożone z prymitywów,
 * mgła wojny jako tekstura sprawdzana w shaderze. Nakładka 2D (druga warstwa canvas) rysuje
 * paski zdrowia, efekty, podgląd budowy i prostokąt zaznaczania.
 * Współrzędne świata: X = kolumna kafelka, Z = wiersz kafelka, Y = wysokość. */
(function (R) {
  'use strict';

  var T = R.TILE, M = R.M;
  var FOV = 0.7, PITCH = 0.95, NEAR = 0.6, FAR = 260;
  var MIN_DIST = 8, MAX_DIST = 34, DIST0 = 17;
  var CULL = 42;
  var LIGHT = [0.45, 0.85, 0.3];
  var CLEAR = [0.07, 0.05, 0.035];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  var C = {
    dark: M.rgb('#3b2a1c'), wood: M.rgb('#8c5e32'), woodL: M.rgb('#b08a52'), woodD: M.rgb('#6b4a2a'),
    steel: M.rgb('#a7b0b8'), steelD: M.rgb('#7d848c'), stone: M.rgb('#8d8577'), stoneD: M.rgb('#7d766c'),
    cream: M.rgb('#ebdcb8'), roofD: M.rgb('#5a4a3a'), roofDark: M.rgb('#4a4038'), skin: M.rgb('#e9c7a0'),
    gold: M.rgb('#e6c15a'), goldN: M.rgb('#f2c94c'), black: M.rgb('#2d2521'), door: M.rgb('#3d2e1f'),
    horse: M.rgb('#7b4f2b'), horseD: M.rgb('#3d2614'), white: M.rgb('#f5f5f0'), shadow: [0.17, 0.14, 0.1],
    ochre: M.rgb('#c99c42'), ochreD: M.rgb('#8a6a22'), chimney: M.rgb('#5b4330'), winDark: M.rgb('#2a2018'),
    wagon: M.rgb('#6b4a2a'), ember: M.rgb('#ff9a3c'), mineStone: M.rgb('#7a6e5c'), mineStoneD: M.rgb('#5d5345'),
    wheel: M.rgb('#3a2a1a'), bush: M.rgb('#3f7a35'), bushL: M.rgb('#55963f'), treeTrunk: M.rgb('#5a3d20'),
    cannonWood: M.rgb('#5b3a22'), gunMetal: M.rgb('#2c2c2c'), boulder: M.rgb('#7f7b78'), boulderL: M.rgb('#aaa6a0'),
    selOwn: M.rgb('#7CFC00'), selEnemy: M.rgb('#ff5050'), pole: M.rgb('#3b2a1c'), rope: M.rgb('#c8b58a')
  };
  var GRASS = ['#6d9b3d', '#72a343', '#668f36'].map(M.rgb);
  var DIRT = M.rgb('#a88a5a'), DIRT2 = M.rgb('#8e7244');
  var WATER = M.rgb('#2c6b99'), WATER2 = M.rgb('#3d82b3');
  var ROCKC = M.rgb('#7f7b78'), ROCKC2 = M.rgb('#6d6a66');
  var TREE_G = ['#2e6b2a', '#3a7d33', '#25591f'].map(M.rgb), TREE_L = M.rgb('#4c9a3f');
  var BLD_TOP = { hall: 2.9, house: 1.7, lumber: 1.6, farm: 1.3, barracks: 2.3, stable: 2.2, workshop: 2.3, forge: 2.7, tower: 3.6, tabor: 2.0 };

  // ---- przecięcia promieni ----
  function rayBox(o, d, mn, mx) {
    var tmin = -Infinity, tmax = Infinity, a, t1, t2, tmp;
    for (a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-9) {
        if (o[a] < mn[a] || o[a] > mx[a]) return null;
        continue;
      }
      t1 = (mn[a] - o[a]) / d[a]; t2 = (mx[a] - o[a]) / d[a];
      if (t1 > t2) { tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    if (tmax < 0) return null;
    return tmin >= 0 ? tmin : tmax;
  }
  function raySphere(o, d, c, r) {
    var ox = o[0] - c[0], oy = o[1] - c[1], oz = o[2] - c[2];
    var b = ox * d[0] + oy * d[1] + oz * d[2], cc = ox * ox + oy * oy + oz * oz - r * r;
    var disc = b * b - cc;
    if (disc < 0) return null;
    var s = Math.sqrt(disc), t = -b - s;
    if (t < 0) t = -b + s;
    return t >= 0 ? t : null;
  }

  // ---- renderer ----
  R.createRenderer = function (canvas, G) {
    var gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true, alpha: false });
    if (!gl) return null;
    var map = G.map, MW = map.w, MH = map.h, W1 = MW + 1;
    var prog = M.program(gl);
    gl.useProgram(prog);
    var uVP = gl.getUniformLocation(prog, 'uVP');
    gl.uniform3f(gl.getUniformLocation(prog, 'uLight'), LIGHT[0], LIGHT[1], LIGHT[2]);
    gl.uniform2f(gl.getUniformLocation(prog, 'uMap'), MW, MH);
    gl.uniform1i(gl.getUniformLocation(prog, 'uFog'), 0);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(CLEAR[0], CLEAR[1], CLEAR[2], 1);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    // Wysokości i kolory kafelków; wierzchołki siatki to rogi kafelków.
    var TH = new Float64Array(MW * MH), TC = new Float32Array(MW * MH * 3);
    var i, j, k, t, h;
    for (j = 0; j < MH; j++) {
      for (i = 0; i < MW; i++) {
        k = j * MW + i; t = map.terrain[k]; h = R.hash(i, j, MW);
        var col;
        if (t === R.TERRAIN.WATER) { TH[k] = -0.16; col = M.mix(WATER, WATER2, h); }
        else if (t === R.TERRAIN.DIRT) { TH[k] = 0.0; col = M.mix(DIRT, DIRT2, h * 0.6); }
        else if (t === R.TERRAIN.ROCK) { TH[k] = 0.34 + 0.06 * h; col = M.mix(ROCKC, ROCKC2, h); }
        else { TH[k] = 0.03 * Math.sin(i * 0.7 + j * 0.4) + 0.02 * h; col = GRASS[Math.floor(h * 3) % 3]; }
        TC[k * 3] = col[0]; TC[k * 3 + 1] = col[1]; TC[k * 3 + 2] = col[2];
      }
    }
    var HG = new Float64Array(W1 * (MH + 1));
    for (j = 0; j <= MH; j++) {
      for (i = 0; i <= MW; i++) {
        var s = 0, n = 0, a, b;
        for (a = i - 1; a <= i; a++) for (b = j - 1; b <= j; b++) {
          if (a < 0 || b < 0 || a >= MW || b >= MH) continue;
          s += TH[b * MW + a]; n++;
        }
        HG[j * W1 + i] = n ? s / n : 0;
      }
    }
    function cornerH(ci, cj) {
      return HG[clamp(cj, 0, MH) * W1 + clamp(ci, 0, MW)];
    }
    // Wysokość terenu w punkcie (x,z) w kafelkach (interpolacja dwuliniowa).
    function groundAt(x, z) {
      var ci = clamp(Math.floor(x), 0, MW - 1), cj = clamp(Math.floor(z), 0, MH - 1);
      var fx = clamp(x - ci, 0, 1), fz = clamp(z - cj, 0, 1);
      var h00 = HG[cj * W1 + ci], h10 = HG[cj * W1 + ci + 1];
      var h01 = HG[(cj + 1) * W1 + ci], h11 = HG[(cj + 1) * W1 + ci + 1];
      return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
    }
    function cornerN(ci, cj) {
      var dx = (cornerH(ci + 1, cj) - cornerH(ci - 1, cj)) / 2;
      var dz = (cornerH(ci, cj + 1) - cornerH(ci, cj - 1)) / 2;
      var l = Math.hypot(-dx, 1, -dz);
      return [-dx / l, 1 / l, -dz / l];
    }
    function cornerC(ci, cj) {
      var r = [0, 0, 0], n = 0, a, b, k2;
      for (a = ci - 1; a <= ci; a++) for (b = cj - 1; b <= cj; b++) {
        if (a < 0 || b < 0 || a >= MW || b >= MH) continue;
        k2 = (b * MW + a) * 3;
        r[0] += TC[k2]; r[1] += TC[k2 + 1]; r[2] += TC[k2 + 2]; n++;
      }
      return [r[0] / n, r[1] / n, r[2] / n];
    }

    // Statyczna siatka terenu, kamieni i krzaków: budowana raz.
    var stat = new M.MeshBuilder(MW * MH * 80);
    (function buildTerrain() {
      var jj, ii;
      for (jj = 0; jj < MH; jj++) {
        for (ii = 0; ii < MW; ii++) {
          var pa = [ii, HG[jj * W1 + ii], jj], pb = [ii + 1, HG[jj * W1 + ii + 1], jj];
          var pc = [ii + 1, HG[(jj + 1) * W1 + ii + 1], jj + 1], pd = [ii, HG[(jj + 1) * W1 + ii], jj + 1];
          var v = [[pa, ii, jj], [pb, ii + 1, jj], [pc, ii + 1, jj + 1], [pd, ii, jj + 1]];
          var vv = v.map(function (q) {
            return { p: q[0], n: cornerN(q[1], q[2]), c: cornerC(q[1], q[2]) };
          });
          var order = [0, 1, 2, 0, 2, 3];
          order.forEach(function (o) {
            var q = vv[o];
            stat.vert(q.p, q.n[0], q.n[1], q.n[2], q.c);
          });
        }
      }
      for (jj = 0; jj < MH; jj++) {
        for (ii = 0; ii < MW; ii++) {
          var tt = map.terrain[jj * MW + ii], hh = R.hash(ii, jj, MW), hb = R.hash(jj, ii, 17);
          if (tt === R.TERRAIN.ROCK) {
            stat.center(ii + 0.5, 0, jj + 0.5);
            stat.blob(ii + 0.36 + 0.2 * hh, groundAt(ii + 0.5, jj + 0.5) + 0.12, jj + 0.4 + 0.2 * hb, 0.27, 0.2, 0.24, 6, C.boulder);
            stat.blob(ii + 0.7 - 0.2 * hb, groundAt(ii + 0.5, jj + 0.5) + 0.08, jj + 0.62 - 0.2 * hh, 0.18, 0.13, 0.17, 6, C.boulderL);
          } else if (tt === R.TERRAIN.GRASS && hh > 0.8) {
            var bx = ii + 0.25 + 0.5 * hb, bz = jj + 0.25 + 0.5 * hh;
            stat.blob(bx, groundAt(bx, bz) + 0.1, bz, 0.15, 0.12, 0.15, 6, hh > 0.9 ? C.bushL : C.bush);
          }
        }
      }
    })();
    var vboStatic = gl.createBuffer(), vboDyn = gl.createBuffer();
    M.uploadArray(gl, vboStatic, stat, gl.STATIC_DRAW);
    var statCount = stat.n / 9;
    var dyn = new M.MeshBuilder(1 << 18);

    // Tekstura mgły: 0 = nieodkryte, 128 = odkryte, 255 = widoczne.
    var fogTex = gl.createTexture(), fogBytes = new Uint8Array(MW * MH);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fogTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Nakładka 2D: paski, efekty, podgląd budowy, prostokąt zaznaczania.
    var old = document.getElementById('rz-overlay');
    if (old) old.parentNode.removeChild(old);
    var ov = document.createElement('canvas');
    ov.id = 'rz-overlay';
    ov.style.cssText = 'position:fixed;left:0;top:0;width:100%;pointer-events:none;z-index:3;display:block';
    canvas.parentNode.insertBefore(ov, canvas.nextSibling);
    var octx = ov.getContext('2d');

    // Kamera: patrzy na punkt (fx,fz), obraca się o yaw, ma stałe pochylenie i odległość dist.
    var fx = 0, fz = 0, yaw = 0, dist = DIST0, W = canvas.width, Hc = canvas.height;
    var headings = new Map(), lastPos = new Map();

    function fwd() { return [-Math.sin(yaw), -Math.cos(yaw)]; }
    function rgt() { return [Math.cos(yaw), -Math.sin(yaw)]; }
    function clampFocus() { fx = clamp(fx, 0, MW); fz = clamp(fz, 0, MH); }
    function viewProj() {
      var f = fwd(), c = Math.cos(PITCH), s = Math.sin(PITCH), gy = groundAt(fx, fz);
      var eye = [fx - f[0] * dist * c, gy + dist * s, fz - f[1] * dist * c];
      var view = M.lookAt(eye, [fx, gy, fz], [0, 1, 0]);
      return M.mul(M.perspective(FOV, W / Hc, NEAR, FAR), view);
    }
    function project(VP, x, y, z) {
      var p = M.apply(VP, x, y, z);
      if (p[3] <= 0) return null;
      return { x: (p[0] / p[3] * 0.5 + 0.5) * W, y: (0.5 - p[1] / p[3] * 0.5) * Hc };
    }
    // Promień z punktu na ekranie (sx,sy) w świecie.
    function ray(sx, sy) {
      var inv = M.invert(viewProj());
      if (!inv) return null;
      var nx = sx / W * 2 - 1, ny = 1 - sy / Hc * 2;
      var a = M.apply(inv, nx, ny, -1), b = M.apply(inv, nx, ny, 1);
      var o = [a[0] / a[3], a[1] / a[3], a[2] / a[3]], q = [b[0] / b[3], b[1] / b[3], b[2] / b[3]];
      var d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], l = Math.hypot(d[0], d[1], d[2]) || 1;
      return { o: o, d: [d[0] / l, d[1] / l, d[2] / l] };
    }
    // Punkt na ziemi pod kursorem (współrzędne kafelków).
    function worldOf(sx, sy) {
      var r = ray(sx, sy);
      if (!r || r.d[1] > -1e-6) return { x: fx, y: fz };
      var gy = 0, p = null, it, t;
      for (it = 0; it < 4; it++) {
        t = (gy - r.o[1]) / r.d[1];
        p = [r.o[0] + r.d[0] * t, gy, r.o[2] + r.d[2] * t];
        gy = groundAt(p[0], p[2]);
      }
      return { x: p[0], y: p[2] };
    }
    // Najbliższy widoczny obiekt pod kursorem (test promień-bryła).
    function pick(sx, sy) {
      var r = ray(sx, sy);
      if (!r) return null;
      var o = r.o, d = r.d, best = null, bestT = Infinity;
      G.ents.forEach(function (e) {
        if (e.dead || !G.visible(e)) return;
        var tt = null, gy;
        if (e.kind === 'unit') {
          gy = groundAt(e.x, e.y);
          var rad = e.def.role === 'cavalry' ? 0.6 : (e.def.role === 'artillery' ? 0.6 : 0.42);
          tt = raySphere(o, d, [e.x, gy + 0.6, e.y], rad);
        } else if (e.kind === 'bld') {
          gy = groundAt(e.tx + e.size / 2, e.ty + e.size / 2);
          tt = rayBox(o, d, [e.tx, gy - 0.2, e.ty], [e.tx + e.size, gy + (BLD_TOP[e.type] || 2) + 0.4, e.ty + e.size]);
        } else if (e.kind === 'res') {
          gy = groundAt(e.tx + 0.5, e.ty + 0.5);
          if (e.sub === 'mine') tt = rayBox(o, d, [e.tx, gy - 0.2, e.ty], [e.tx + e.size, gy + 1.0, e.ty + e.size]);
          else tt = rayBox(o, d, [e.tx + 0.2, gy, e.ty + 0.2], [e.tx + 0.8, gy + 1.3, e.ty + 0.8]);
        }
        if (tt !== null && tt < bestT) { bestT = tt; best = e; }
      });
      return best;
    }
    function screenOf(tx, ty, h) {
      return project(viewProj(), tx, groundAt(tx, ty) + (h || 0), ty);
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

    function resize(w, h) {
      W = w; Hc = h;
      gl.viewport(0, 0, w, h);
      ov.width = w; ov.height = h;
      ov.style.height = canvas.style.height || (h + 'px');
    }
    function center(tx, ty) { fx = tx; fz = ty; clampFocus(); }
    function pan(right, forward) {
      var r = rgt(), f = fwd();
      fx += r[0] * right + f[0] * forward;
      fz += r[1] * right + f[1] * forward;
      clampFocus();
    }
    function zoom(deltaY) { dist = clamp(dist + deltaY * 0.02, MIN_DIST, MAX_DIST); }
    function zoomScale() { return dist / DIST0; }
    function rotate(dir) { yaw += dir * Math.PI / 12; }
    function pixelAt(sx, sy) {
      var buf = new Uint8Array(4);
      gl.readPixels(sx, Hc - sy - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      return Array.from(buf);
    }

    // ---- modele ----
    function unitHeading(u) {
      var prev = lastPos.get(u.id), h = headings.get(u.id) || 0;
      if (prev) {
        var dx = u.x - prev[0], dz = u.y - prev[1];
        if (dx * dx + dz * dz > 0.0004) { h = Math.atan2(dx, dz); headings.set(u.id, h); }
      }
      lastPos.set(u.id, [u.x, u.y]);
      return h;
    }

    function drawFoot(mb, u, d, f, tr, x, y0, z, hd, swing) {
      // Pieszy: tułów, głowa, ręce i broń zależne od roli. Wszystko w lokalnym układzie jednostki.
      var cs = Math.cos(hd), sn = Math.sin(hd);
      function P(lx, ly, lz) { return [x + lx * cs + lz * sn, y0 + ly, z - lx * sn + lz * cs]; }
      function B(lx, ly, lz, sx, sy, sz, col) { var p = P(lx, ly, lz); mb.box(p[0], p[1], p[2], sx, sy, sz, col, hd); }
      function L(lx, ly, lz, r, len, axis, seg, col) { var p = P(lx, ly, lz); mb.cylinder(p[0], p[1], p[2], r, len, axis, seg, col, hd); }
      function BL(lx, ly, lz, rx, ry, rz, seg, col) { var p = P(lx, ly, lz); mb.blob(p[0], p[1], p[2], rx, ry, rz, seg, col); }
      B(-0.075, 0.16, swing * 0.05, 0.1, 0.32, 0.12, C.dark);
      B(0.075, 0.16, -swing * 0.05, 0.1, 0.32, 0.12, C.dark);
      B(0, 0.52, 0, 0.32, 0.36, 0.22, f);
      B(0, 0.36, 0, 0.34, 0.06, 0.24, tr);
      B(-0.23, 0.52, -swing * 0.06, 0.1, 0.32, 0.12, f);
      B(0.23, 0.52, swing * 0.06, 0.1, 0.32, 0.12, f);
      BL(0, 0.86, 0, 0.12, 0.13, 0.12, 8, C.skin);
      if (d.role === 'worker') {
        L(0, 0.99, 0, 0.2, 0.05, 'y', 10, C.gold);
        B(0, 1.03, 0, 0.14, 0.1, 0.14, C.gold);
      } else if (d.role === 'infantry') {
        BL(0, 0.94, 0, 0.14, 0.1, 0.14, 8, C.steel);
      } else if (d.role === 'ranged') {
        B(0, 0.98, 0, 0.32, 0.04, 0.14, C.black);
        B(0, 1.03, 0, 0.14, 0.08, 0.14, C.black);
      }
      if (d.plume) B(0, 1.12, -0.04, 0.05, 0.28, 0.05, tr);
      if (d.role === 'worker') {
        var hy = u_working(swing) ? 0.98 : 0.9;
        B(0.27, 0.55, 0.05, 0.045, 0.66, 0.045, C.woodD);
        B(0.27, hy, 0.05, 0.2, 0.07, 0.06, C.steelD);
      } else if (d.role === 'infantry') {
        B(0.27, 0.82, 0.02, 0.045, 1.6, 0.045, C.wood);
        var tip = P(0.27, 1.62, 0.02);
        mb.cone(tip[0], tip[1], tip[2], 0.06, 0.22, 6, C.steel);
      } else if (d.role === 'ranged') {
        B(0.2, 0.52, 0.28, 0.06, 0.07, 0.95, C.woodD);
      }
    }
    function u_working(swing) { return Math.abs(swing) < 0.3; }

    function drawHorse(mb, u, d, f, tr, x, y0, z, hd, swing) {
      var cs = Math.cos(hd), sn = Math.sin(hd);
      function P(lx, ly, lz) { return [x + lx * cs + lz * sn, y0 + ly, z - lx * sn + lz * cs]; }
      function B(lx, ly, lz, sx, sy, sz, col) { var p = P(lx, ly, lz); mb.box(p[0], p[1], p[2], sx, sy, sz, col, hd); }
      function BL(lx, ly, lz, rx, ry, rz, seg, col) { var p = P(lx, ly, lz); mb.blob(p[0], p[1], p[2], rx, ry, rz, seg, col); }
      B(-0.12, 0.22, 0.26 + swing * 0.07, 0.08, 0.44, 0.08, C.horseD);
      B(0.12, 0.22, 0.26 - swing * 0.07, 0.08, 0.44, 0.08, C.horseD);
      B(-0.12, 0.22, -0.24 - swing * 0.07, 0.08, 0.44, 0.08, C.horseD);
      B(0.12, 0.22, -0.24 + swing * 0.07, 0.08, 0.44, 0.08, C.horseD);
      B(0, 0.62, 0, 0.36, 0.3, 0.7, C.horse);
      B(0, 0.9, 0.38, 0.14, 0.34, 0.16, C.horse);
      B(0, 1.0, 0.52, 0.14, 0.16, 0.26, C.horse);
      B(0, 0.66, -0.4, 0.06, 0.28, 0.06, C.horseD);
      B(0, 0.8, -0.02, 0.3, 0.06, 0.42, tr);
      if (d.wings) {
        B(-0.2, 0.95, -0.42, 0.04, 0.62, 0.3, C.white);
        B(0.2, 0.95, -0.42, 0.04, 0.62, 0.3, C.white);
      }
      if (d.elite) {
        B(0.24, 1.0, 0.3, 0.03, 0.03, 1.4, C.wood);
        B(0.24, 1.0, 1.04, 0.03, 0.14, 0.14, tr);
      }
      B(0, 1.04, -0.05, 0.26, 0.3, 0.18, f);
      B(0, 0.92, -0.05, 0.28, 0.05, 0.2, tr);
      BL(0, 1.28, -0.05, 0.11, 0.12, 0.11, 8, C.skin);
      B(0, 1.37, -0.05, 0.22, 0.04, 0.2, C.dark);
      if (d.plume) B(0, 1.42, -0.12, 0.04, 0.22, 0.04, tr);
    }

    function drawCannon(mb, u, pl, x, y0, z, hd) {
      var cs = Math.cos(hd), sn = Math.sin(hd);
      function P(lx, ly, lz) { return [x + lx * cs + lz * sn, y0 + ly, z - lx * sn + lz * cs]; }
      var f = M.rgb(pl.color), tr = M.rgb(pl.trim), p;
      p = P(0, 0.24, 0); mb.box(p[0], p[1], p[2], 0.6, 0.12, 0.5, C.cannonWood, hd);
      p = P(0, 0.3, 0); mb.box(p[0], p[1], p[2], 0.62, 0.04, 0.52, tr, hd);
      p = P(-0.34, 0.22, 0); mb.cylinder(p[0], p[1], p[2], 0.22, 0.08, 'x', 10, C.wheel, hd);
      p = P(0.34, 0.22, 0); mb.cylinder(p[0], p[1], p[2], 0.22, 0.08, 'x', 10, C.wheel, hd);
      p = P(0, 0.46, 0.12); mb.cylinder(p[0], p[1], p[2], 0.1, 0.9, 'z', 8, C.gunMetal, hd);
      p = P(-0.42, 0.5, -0.3); mb.box(p[0], p[1], p[2], 0.2, 0.3, 0.18, f, hd);
      p = P(-0.42, 0.78, -0.3); mb.blob(p[0], p[1], p[2], 0.1, 0.11, 0.1, 6, C.skin);
    }

    function drawUnit(mb, u, t, pl, sel, bars) {
      var d = u.def, x = u.x, z = u.y, y0 = groundAt(x, z), hd = unitHeading(u);
      var swing = u.moving ? Math.sin(t * 12 + u.id * 1.7) : 0;
      var f = M.rgb(pl.color), tr = M.rgb(pl.trim);
      var rad = d.role === 'cavalry' ? 0.42 : (d.role === 'artillery' ? 0.5 : 0.26);
      mb.disc(x, y0 + 0.02, z, rad, 10, C.shadow);
      if (sel) {
        var own = u.owner === G.me;
        var ringR = d.role === 'cavalry' ? 0.5 : (d.role === 'artillery' ? 0.6 : 0.36);
        mb.ring(x, y0 + 0.03, z, ringR, ringR + 0.09, 16, own ? C.selOwn : C.selEnemy);
      }
      if (d.role === 'cavalry') drawHorse(mb, u, d, f, tr, x, y0, z, hd, swing);
      else if (d.role === 'artillery') drawCannon(mb, u, pl, x, y0, z, hd);
      else drawFoot(mb, u, d, f, tr, x, y0, z, hd, swing);
      if (u.hp < u.maxHp || sel) {
        bars.push({ x: x, y: y0 + (d.role === 'cavalry' ? 1.85 : 1.25), z: z, kind: 'hp', frac: u.hp / u.maxHp, w: 24 });
      }
    }

    function drawFlag(mb, x, y, z, poleH, col, t, dirZ) {
      mb.box(x, y + poleH / 2, z, 0.05, poleH, 0.05, C.pole);
      var wave = Math.sin(t * 3) * 0.05;
      mb.triN([x, y + poleH, z], [x + 0.5, y + poleH - 0.12 + wave, z], [x, y + poleH - 0.32, z], [0, 0, 1], col);
      mb.triN([x, y + poleH, z], [x, y + poleH - 0.32, z], [x + 0.5, y + poleH - 0.12 + wave, z], [0, 0, -1], col);
    }

    function drawBuilding(mb, b, t, pl, sel, bars) {
      var S = b.size, x0 = b.tx, z0 = b.ty, cx = x0 + S / 2, cz = z0 + S / 2, y0 = groundAt(cx, cz);
      var f = M.rgb(pl.color), tr = M.rgb(pl.trim);
      mb.disc(cx, y0 + 0.02, cz, S * 0.52, 14, C.shadow);
      function Bx(lx, ly, lz, sx, sy, sz, col) { mb.box(cx + lx, y0 + ly, cz + lz, sx, sy, sz, col, 0); }
      function Gb(lx, ly, lz, w, dd, hh, ridgeZ, col) { mb.gable(cx + lx, y0 + ly, cz + lz, w, dd, hh, ridgeZ, col); }
      if (!b.complete) {
        var pr = Math.max(0.05, b.progress), wallH = 0.3 + pr * 1.2;
        Bx(0, wallH / 2, 0, S * 0.8, wallH, S * 0.8, C.woodL);
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
          Bx(c[0] * S * 0.42, 0.9, c[1] * S * 0.42, 0.07, 1.8, 0.07, C.wood);
        });
        Bx(0, wallH + 0.02, 0, S * 0.84, 0.08, S * 0.84, C.wood);
      } else {
        switch (b.type) {
          case 'hall':
            Bx(0, 0.1, 0, S * 0.92, 0.2, S * 0.92, C.stone);
            Bx(0, 0.8, 0, S * 0.78, 1.2, S * 0.78, C.cream);
            Gb(0, 1.4, 0, S * 0.86, S * 0.86, 1.1, false, f);
            [-0.9, 0.9].forEach(function (lx) { Bx(lx, 0.9, S * 0.39, 0.35, 0.35, 0.05, C.winDark); });
            Bx(0, 0.55, S * 0.39, 0.5, 0.8, 0.08, C.door);
            drawFlag(mb, cx, y0 + 2.5, cz, 1.3, tr, t, true);
            break;
          case 'house':
            Bx(0, 0.4, 0, 1.5, 0.8, 1.5, C.wood);
            Gb(0, 0.8, 0, 1.7, 1.7, 0.6, true, C.ochre);
            Bx(0.45, 1.05, -0.4, 0.22, 0.5, 0.22, C.chimney);
            Bx(0, 0.3, 0.76, 0.3, 0.55, 0.05, C.door);
            break;
          case 'lumber':
            Bx(0, 0.35, 0, 1.6, 0.7, 1.3, C.wood);
            Gb(0, 0.7, 0, 1.7, 1.4, 0.5, true, C.woodD);
            for (var k = 0; k < 3; k++) mb.cylinder(cx - 0.4 + 0.4 * k, y0 + 0.14, cz + 0.95, 0.13, 0.8, 'x', 6, C.woodD);
            drawFlag(mb, cx + 0.6, y0 + 0.7, cz - 0.5, 0.9, f, t, true);
            break;
          case 'farm':
            Bx(0, 0.03, 0, S * 0.94, 0.06, S * 0.94, M.rgb('#c9b04a'));
            for (var s2 = 0; s2 < 4; s2++) Bx(-0.7 + 0.46 * s2, 0.08, 0, 0.05, 0.04, S * 0.86, M.rgb('#8a7a2a'));
            Bx(-0.4, 0.45, -0.4, 0.8, 0.9, 0.8, C.wood);
            Gb(-0.4, 0.9, -0.4, 0.95, 0.95, 0.45, true, f);
            break;
          case 'barracks':
            Bx(0, 0.5, 0, 2.6, 1.0, 1.8, C.stone);
            Gb(0, 1.0, 0, 2.7, 1.9, 0.7, false, f);
            Bx(0, 0.4, 0.92, 0.6, 0.8, 0.05, C.door);
            drawFlag(mb, cx - 1.1, y0 + 1.1, cz + 0.85, 1.3, tr, t, true);
            drawFlag(mb, cx + 1.1, y0 + 1.1, cz + 0.85, 1.3, tr, t + 1, true);
            break;
          case 'stable':
            Bx(0, 0.45, 0, 2.6, 0.9, 1.8, C.wood);
            Gb(0, 0.9, 0, 2.7, 1.9, 0.6, false, f);
            [0.3, 0.6].forEach(function (ly) { Bx(0, ly, 1.3, 2.5, 0.06, 0.06, C.cream); });
            [-1.25, 1.25].forEach(function (lx) { Bx(lx, 0.4, 1.3, 0.08, 0.8, 0.08, C.wood); });
            break;
          case 'workshop':
            Bx(0, 0.5, 0, 2.6, 1.0, 1.8, C.stone);
            Gb(0, 1.0, 0, 2.7, 1.9, 0.6, false, C.roofD);
            Bx(0, 1.0, 0, 2.7, 0.08, 0.2, tr);
            mb.cylinder(cx + 0.8, y0 + 1.25, cz - 0.4, 0.14, 1.0, 'y', 6, C.chimney);
            mb.cylinder(cx - 0.6, y0 + 0.55, cz + 0.95, 0.3, 0.08, 'z', 10, C.wheel);
            break;
          case 'forge':
            Bx(0, 0.5, 0, 2.6, 1.0, 1.8, C.stoneD);
            Gb(0, 1.0, 0, 2.7, 1.9, 0.6, false, C.roofDark);
            mb.cylinder(cx + 0.7, y0 + 1.5, cz - 0.5, 0.2, 1.9, 'y', 6, C.stoneD);
            Bx(-0.5, 0.42, 0.93, 0.7, 0.26, 0.05, C.ember);
            break;
          case 'tower':
            Bx(0, 1.2, 0, 1.2, 2.4, 1.2, C.stone);
            [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]].forEach(function (c) {
              Bx(c[0], 2.55, c[1], 0.28, 0.3, 0.28, C.stone);
            });
            Bx(0, 0.5, 0.62, 0.35, 0.7, 0.05, C.black);
            drawFlag(mb, cx, y0 + 2.7, cz, 1.0, f, t, true);
            break;
          case 'tabor':
            [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]].forEach(function (c) {
              Bx(c[0], 0.5, c[1], 0.7, 0.5, 0.6, C.wagon);
              Bx(c[0], 0.85, c[1], 0.8, 0.08, 0.7, C.cream);
              mb.cylinder(cx + c[0], y0 + 0.22, cz + c[1] + 0.36, 0.2, 0.08, 'x', 8, C.wheel);
              mb.cylinder(cx + c[0], y0 + 0.22, cz + c[1] - 0.36, 0.2, 0.08, 'x', 8, C.wheel);
            });
            mb.cone(cx, y0 + 0.9, cz, 0.45, 1.0, 8, f);
            Bx(0, 1.4, 0, 0.06, 0.6, 0.06, tr);
            break;
          default:
            Bx(0, 0.5, 0, S * 0.8, 1, S * 0.8, C.stone);
        }
      }
      if (sel) {
        var col = b.owner === G.me ? C.selOwn : C.selEnemy;
        mb.box(cx, y0 + 0.05, z0 - 0.08, S + 0.2, 0.1, 0.12, col, 0);
        mb.box(cx, y0 + 0.05, z0 + S + 0.08, S + 0.2, 0.1, 0.12, col, 0);
        mb.box(x0 - 0.08, y0 + 0.05, cz, 0.12, 0.1, S + 0.2, col, 0);
        mb.box(x0 + S + 0.08, y0 + 0.05, cz, 0.12, 0.1, S + 0.2, col, 0);
      }
      var top = BLD_TOP[b.type] || 1.6;
      if (b.hp < b.maxHp || sel) bars.push({ x: cx, y: y0 + top + 0.3, z: cz, kind: 'hp', frac: b.hp / b.maxHp, w: 26 + (S - 2) * 12 });
      if (!b.complete) bars.push({ x: cx, y: y0 + top + 0.3, z: cz, kind: 'prog', frac: b.progress, w: 26 + (S - 2) * 12, dy: 12 });
      else if (b.queue && b.queue.length) {
        var q = b.queue[0];
        bars.push({ x: cx, y: y0 + top + 0.3, z: cz, kind: 'queue', frac: 1 - q.left / q.total, w: 26 + (S - 2) * 12, dy: 12 });
      }
    }

    function drawRes(mb, e, t, bars) {
      if (e.sub === 'mine') {
        var S = e.size, cx = e.tx + S / 2, cz = e.ty + S / 2, y0 = groundAt(cx, cz), fill = e.amount / e.maxAmount;
        mb.blob(cx, y0, cz, S * 0.48, 0.5, S * 0.42, 8, C.mineStone);
        mb.blob(cx + 0.3, y0, cz + 0.3, S * 0.2, 0.3, S * 0.2, 6, C.mineStoneD);
        var n = Math.floor(4 * fill) + 1, k2;
        for (k2 = 0; k2 < n; k2++) {
          var gx = cx + ((k2 % 3) - 1) * 0.35, gz = cz + (((k2 * 5) % 3) - 1) * 0.3;
          mb.box(gx, y0 + 0.5 + (k2 % 2) * 0.05, gz, 0.14, 0.14, 0.14, C.goldN, k2 * 0.7);
        }
        return;
      }
      var cx2 = e.tx + 0.5, cz2 = e.ty + 0.5, y02 = groundAt(cx2, cz2), h = R.hash(e.tx, e.ty, 3);
      var s = 0.6 + 0.4 * (e.amount / e.maxAmount);
      mb.disc(cx2, y02 + 0.02, cz2, 0.36 * s, 10, C.shadow);
      mb.cylinder(cx2, y02 + 0.22 * s, cz2, 0.07 * s, 0.44 * s, 'y', 6, C.treeTrunk);
      mb.cone(cx2, y02 + 0.36 * s, cz2, 0.42 * s, 0.72 * s, 7, TREE_G[Math.floor(h * 3) % 3]);
      mb.cone(cx2, y02 + 0.66 * s, cz2, 0.3 * s, 0.62 * s, 7, TREE_L);
    }

    function buildEntities(mb, v, t, bars) {
      var selSet = new Set(v.sel || []);
      G.ents.forEach(function (e) {
        if (e.dead || !G.visible(e)) return;
        var cxE = e.kind === 'unit' ? e.x : (e.kind === 'bld' ? e.tx + e.size / 2 : e.tx + 0.5);
        var czE = e.kind === 'unit' ? e.y : (e.kind === 'bld' ? e.ty + e.size / 2 : e.ty + 0.5);
        if (Math.hypot(cxE - fx, czE - fz) > CULL) return;
        var pl = G.players[e.owner] || { color: '#777777', trim: '#cccccc' };
        var sel = selSet.has(e.id);
        if (e.kind === 'res') drawRes(mb, e, t, bars);
        else if (e.kind === 'bld') drawBuilding(mb, e, t, pl, sel, bars);
        else drawUnit(mb, e, t, pl, sel, bars);
      });
    }

    // ---- rysowanie ----
    function bindLayout(vbo) {
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
    }

    function drawOverlay(VP, v, t, bars) {
      octx.clearRect(0, 0, W, Hc);
      var pxPer = (Hc / 2) / (Math.tan(FOV / 2) * dist);
      bars.forEach(function (bb) {
        var p = project(VP, bb.x, bb.y, bb.z);
        if (!p) return;
        var yy = p.y - (bb.dy || 0), w = bb.w, xx = p.x;
        if (bb.kind === 'hp') {
          octx.fillStyle = '#1b1410'; octx.fillRect(xx - w / 2 - 1, yy - 1, w + 2, 5);
          octx.fillStyle = bb.frac > 0.6 ? '#4caf50' : (bb.frac > 0.3 ? '#f2c94c' : '#e53935');
          octx.fillRect(xx - w / 2, yy, Math.max(0, w * bb.frac), 3);
        } else {
          octx.fillStyle = '#1b1410'; octx.fillRect(xx - w / 2 - 1, yy - 1, w + 2, 6);
          octx.fillStyle = bb.kind === 'prog' ? '#f2c94c' : '#7ec8ff';
          octx.fillRect(xx - w / 2, yy, Math.max(0, w * bb.frac), 4);
        }
      });
      (G.fx || []).forEach(function (f) {
        var a = Math.max(0, f.t / f.max);
        if (f.k === 'shot') {
          var p1 = project(VP, f.x1, groundAt(f.x1, f.y1) + 0.7, f.y1);
          var p2 = project(VP, f.x2, groundAt(f.x2, f.y2) + 0.7, f.y2);
          if (!p1 || !p2) return;
          octx.strokeStyle = 'rgba(245,235,200,' + (0.9 * a).toFixed(3) + ')';
          octx.lineWidth = f.ranged ? 1.2 : 2;
          octx.beginPath(); octx.moveTo(p1.x, p1.y); octx.lineTo(p2.x, p2.y); octx.stroke();
        } else if (f.k === 'boom') {
          var pb = project(VP, f.x, groundAt(f.x, f.y) + 0.4, f.y);
          if (!pb) return;
          var r = ((1 - a) * (f.big ? 1.1 : 0.6) + 0.15) * pxPer;
          octx.strokeStyle = 'rgba(255,140,60,' + a.toFixed(3) + ')'; octx.lineWidth = 3;
          octx.beginPath(); octx.arc(pb.x, pb.y, r, 0, Math.PI * 2); octx.stroke();
          octx.fillStyle = 'rgba(60,50,40,' + (a * 0.6).toFixed(3) + ')';
          for (var k = 0; k < 5; k++) {
            var ang = k * 1.3 + f.x;
            octx.beginPath(); octx.arc(pb.x + Math.cos(ang) * r, pb.y + Math.sin(ang) * r, 2.5, 0, Math.PI * 2); octx.fill();
          }
        } else if (f.k === 'done') {
          var pd = project(VP, f.x, groundAt(f.x, f.y) + 0.2, f.y);
          if (!pd) return;
          octx.strokeStyle = 'rgba(255,230,120,' + a.toFixed(3) + ')'; octx.lineWidth = 2;
          octx.beginPath(); octx.arc(pd.x, pd.y, ((1 - a) * 1.6 + 0.3) * pxPer, 0, Math.PI * 2); octx.stroke();
        }
      });
      if (v.ghost) {
        var gh = v.ghost, Sg = R.BUILDINGS[gh.type].size;
        var corners = [[gh.tx, gh.ty], [gh.tx + Sg, gh.ty], [gh.tx + Sg, gh.ty + Sg], [gh.tx, gh.ty + Sg]];
        var pts = corners.map(function (c) { return project(VP, c[0], groundAt(c[0], c[1]) + 0.05, c[1]); });
        if (pts.every(function (p) { return !!p; })) {
          octx.beginPath();
          pts.forEach(function (p, idx) { if (idx) octx.lineTo(p.x, p.y); else octx.moveTo(p.x, p.y); });
          octx.closePath();
          octx.fillStyle = gh.valid ? 'rgba(90,220,90,0.35)' : 'rgba(230,60,60,0.35)';
          octx.fill();
          octx.strokeStyle = gh.valid ? '#7CFC00' : '#ff5050'; octx.lineWidth = 2; octx.stroke();
        }
      }
      if (v.drag) {
        var d = v.drag;
        octx.strokeStyle = '#f2e27a'; octx.lineWidth = 1.5; octx.setLineDash([6, 4]);
        octx.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
        octx.setLineDash([]);
      }
    }

    function draw(v) {
      var t = v.t || 0, VP = viewProj();
      gl.viewport(0, 0, W, Hc);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(uVP, false, VP);
      var q;
      for (q = 0; q < MW * MH; q++) fogBytes[q] = map.fog[q] === 2 ? 255 : (map.fog[q] === 1 ? 128 : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fogTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, MW, MH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, fogBytes);
      bindLayout(vboStatic);
      gl.drawArrays(gl.TRIANGLES, 0, statCount);
      dyn.reset();
      var bars = [];
      buildEntities(dyn, v, t, bars);
      if (dyn.n) {
        gl.bindBuffer(gl.ARRAY_BUFFER, vboDyn);
        gl.bufferData(gl.ARRAY_BUFFER, dyn.buf.subarray(0, dyn.n), gl.DYNAMIC_DRAW);
        bindLayout(vboDyn);
        gl.drawArrays(gl.TRIANGLES, 0, dyn.n / 9);
      }
      drawOverlay(VP, v, t, bars);
    }

    function stats() { return { terrainTris: statCount / 3, dynamicTris: dyn.n / 27 }; }

    return {
      draw: draw, center: center, resize: resize, pan: pan, zoom: zoom, rotate: rotate, zoomScale: zoomScale,
      worldOf: worldOf, pick: pick, screenOf: screenOf, viewRect: viewRect, pixelAt: pixelAt,
      focus: function () { return { x: fx, y: fz, yaw: yaw, dist: dist }; },
      vw: function () { return W; }, vh: function () { return Hc; },
      groundAt: groundAt, stats: stats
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
