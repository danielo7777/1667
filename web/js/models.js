/* RZ — modele 3D budynków, placów budowy, drzew, złóż, skał i krajobrazu (XVII wiek, Rzeczpospolita i sąsiedzi).
 * Każda funkcja buduje siatkę trójkątów (RZ.Bake.Mesh) w jednostkach kafelka: x i y po ziemi, z w górę.
 * Kamera widzi ściany +x (prawa, w cieniu) i +y (lewa, oświetlona), więc detale są po tych stronach.
 * Moduł dotyczy wyłącznie wyglądu i nie zna silnika gry. */
(function (R) {
  'use strict';

  var B = R.Bake, M = B.MAT, V = B.v, h3 = B.h3;
  var X = R.Models = {};

  // Style architektury frakcji: ściany, dachy, podmurówki, kolory stolarki.
  var ST = X.STYLES = {
    rz: {
      main: [M.HALFTIMBER, '#e6dcc0'], grand: [M.PLASTER, '#ebe3cb'], cot: [M.LOGS, '#8f673c'], gab: [M.PLANKS, '#7b5936'],
      roofA: [M.SHINGLE, '#6d5a48'], roofB: [M.THATCH, '#b29a62'], roofC: [M.TILE, '#a8553c'], base: [M.STONE, '#9d978b'],
      frame: '#3b2616', timber: '#4d321c', chim: [M.BRICK, '#a45a40']
    },
    kozacy: {
      main: [M.PLASTER, '#ede6d2'], grand: [M.LOGS, '#8a6239'], cot: [M.PLASTER, '#efe8d6'], gab: [M.PLANKS, '#6f5132'],
      roofA: [M.THATCH, '#a8925c'], roofB: [M.THATCH, '#b59e66'], roofC: [M.THATCH, '#9c8654'], base: [M.PLASTER, '#b08a58'],
      frame: '#2f4a6b', timber: '#5a3c21', chim: [M.PLASTER, '#e4dcc6']
    },
    szwedzi: {
      main: [M.PLANKS, '#8e3226'], grand: [M.PLANKS, '#93362a'], cot: [M.PLANKS, '#8a3025'], gab: [M.PLANKS, '#8e3226'],
      roofA: [M.SHINGLE, '#4b4a52'], roofB: [M.THATCH, '#7d8a4c'], roofC: [M.COPPER, '#5f9c88'], base: [M.STONE, '#8d8a86'],
      frame: '#efe9da', timber: '#efe9da', chim: [M.BRICK, '#8f8a84']
    },
    moskwa: {
      main: [M.LOGS, '#7c5833'], grand: [M.LOGS, '#80592f'], cot: [M.LOGS, '#75522f'], gab: [M.PLANKS, '#6a4c2c'],
      roofA: [M.ROOFPLANK, '#6b523a'], roofB: [M.THATCH, '#aa9058'], roofC: [M.ROOFPLANK, '#5e4a36'], base: [M.STONE, '#7f7a70'],
      frame: '#d9c9a0', timber: '#4a321c', chim: [M.BRICK, '#8d5a44']
    }
  };
  var WOODC = '#8a6a44', FRESH = '#c7a06a', DARKW = '#4a3220', IRON = '#55585c', STEEL = '#aeb4ba', BRONZE = '#b98a3c';

  function set(m, a) { return m.set(a[0], a[1], a[2]); }
  function dark(col, k) { var c = B.hex(col); return [c[0] * k, c[1] * k, c[2] * k]; }

  // ---------- klocki ----------
  // Dach dwuspadowy: kalenica wzdłuż osi 'x' lub 'y'. Szczyty dostają materiał gab.
  function gable(m, x0, y0, x1, y1, z0, rise, axis, ov, roof, gab, th) {
    th = th || 0.05;
    var ez, sl, rc = dark(roof[1], 0.62);
    if (axis === 'x') {
      var ym = (y0 + y1) / 2; sl = rise / ((y1 - y0) / 2); ez = z0 - sl * ov;
      set(m, roof);
      m.quad([x0 - ov, y1 + ov, ez], [x1 + ov, y1 + ov, ez], [x1 + ov, ym, z0 + rise], [x0 - ov, ym, z0 + rise]);
      m.quad([x0 - ov, y0 - ov, ez], [x1 + ov, y0 - ov, ez], [x1 + ov, ym, z0 + rise], [x0 - ov, ym, z0 + rise]);
      m.set(M.WOOD, rc);
      m.quad([x0 - ov, y1 + ov, ez], [x1 + ov, y1 + ov, ez], [x1 + ov, y1 + ov, ez - th], [x0 - ov, y1 + ov, ez - th]);
      m.quad([x1 + ov, y1 + ov, ez], [x1 + ov, ym, z0 + rise], [x1 + ov, ym, z0 + rise - th], [x1 + ov, y1 + ov, ez - th]);
      m.quad([x1 + ov, y0 - ov, ez], [x1 + ov, ym, z0 + rise], [x1 + ov, ym, z0 + rise - th], [x1 + ov, y0 - ov, ez - th]);
      if (gab) { set(m, gab); m.tri([x1, y0, z0], [x1, y1, z0], [x1, ym, z0 + rise]); m.tri([x0, y0, z0], [x0, y1, z0], [x0, ym, z0 + rise]); }
    } else {
      var xm = (x0 + x1) / 2; sl = rise / ((x1 - x0) / 2); ez = z0 - sl * ov;
      set(m, roof);
      m.quad([x1 + ov, y0 - ov, ez], [x1 + ov, y1 + ov, ez], [xm, y1 + ov, z0 + rise], [xm, y0 - ov, z0 + rise]);
      m.quad([x0 - ov, y0 - ov, ez], [x0 - ov, y1 + ov, ez], [xm, y1 + ov, z0 + rise], [xm, y0 - ov, z0 + rise]);
      m.set(M.WOOD, rc);
      m.quad([x1 + ov, y0 - ov, ez], [x1 + ov, y1 + ov, ez], [x1 + ov, y1 + ov, ez - th], [x1 + ov, y0 - ov, ez - th]);
      m.quad([x1 + ov, y1 + ov, ez], [xm, y1 + ov, z0 + rise], [xm, y1 + ov, z0 + rise - th], [x1 + ov, y1 + ov, ez - th]);
      m.quad([x0 - ov, y1 + ov, ez], [xm, y1 + ov, z0 + rise], [xm, y1 + ov, z0 + rise - th], [x0 - ov, y1 + ov, ez - th]);
      if (gab) { set(m, gab); m.tri([x0, y1, z0], [x1, y1, z0], [xm, y1, z0 + rise]); m.tri([x0, y0, z0], [x1, y0, z0], [xm, y0, z0 + rise]); }
    }
  }
  // Ścięty ostrosłup na prostokątach a i b = [x0,y0,x1,y1,z] (dachy czterospadowe, namiotowe, łamane).
  function frustum(m, a, b, roof) {
    set(m, roof);
    m.quad([a[0], a[3], a[4]], [a[2], a[3], a[4]], [b[2], b[3], b[4]], [b[0], b[3], b[4]]);   // +y
    m.quad([a[2], a[1], a[4]], [a[2], a[3], a[4]], [b[2], b[3], b[4]], [b[2], b[1], b[4]]);   // +x
    m.quad([a[0], a[1], a[4]], [a[2], a[1], a[4]], [b[2], b[1], b[4]], [b[0], b[1], b[4]]);   // -y
    m.quad([a[0], a[1], a[4]], [a[0], a[3], a[4]], [b[0], b[3], b[4]], [b[0], b[1], b[4]]);   // -x
  }
  // Dach czterospadowy z okapem.
  function hip(m, x0, y0, x1, y1, z0, rise, ov, roof, th) {
    var hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, s = Math.min(hx, hy), sl = rise / s, ez = z0 - sl * ov;
    var xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
    frustum(m, [x0 - ov, y0 - ov, x1 + ov, y1 + ov, ez], [xm - (hx - s), ym - (hy - s), xm + (hx - s), ym + (hy - s), z0 + rise], roof);
    th = th || 0.05;
    m.set(M.WOOD, dark(roof[1], 0.62));
    m.quad([x0 - ov, y1 + ov, ez], [x1 + ov, y1 + ov, ez], [x1 + ov, y1 + ov, ez - th], [x0 - ov, y1 + ov, ez - th]);
    m.quad([x1 + ov, y0 - ov, ez], [x1 + ov, y1 + ov, ez], [x1 + ov, y1 + ov, ez - th], [x1 + ov, y0 - ov, ez - th]);
  }
  // Okna i drzwi na ścianach +y i +x. sh = kolor okiennic (albo brak).
  function winY(m, x, y, z, w, h, frame, sh, extra) {
    var e = { frame: B.hex(frame) }; if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    m.panel(M.WINDOW, '#000000', [x - w / 2, y + 0.012, z], [1, 0, 0], [0, 0, 1], w, h, e);
    if (sh) { m.set(M.PLANKS_H, sh); m.box(x - w / 2 - w * 0.42, y, z, x - w / 2 - 0.01, y + 0.025, z + h); m.box(x + w / 2 + 0.01, y, z, x + w / 2 + w * 0.42, y + 0.025, z + h); }
  }
  function winX(m, x, y, z, w, h, frame, sh, extra) {
    var e = { frame: B.hex(frame) }; if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    m.panel(M.WINDOW, '#000000', [x + 0.012, y - w / 2, z], [0, 1, 0], [0, 0, 1], w, h, e);
    if (sh) { m.set(M.PLANKS_H, sh); m.box(x, y - w / 2 - w * 0.42, z, x + 0.025, y - w / 2 - 0.01, z + h); m.box(x, y + w / 2 + 0.01, z, x + 0.025, y + w / 2 + w * 0.42, z + h); }
  }
  function doorY(m, x, y, z, w, h, col, extra) { m.panel(M.DOOR, col, [x - w / 2, y + 0.014, z], [1, 0, 0], [0, 0, 1], w, h, extra); }
  function doorX(m, x, y, z, w, h, col, extra) { m.panel(M.DOOR, col, [x + 0.014, y - w / 2, z], [0, 1, 0], [0, 0, 1], w, h, extra); }
  function chimney(m, x, y, z0, z1, w, mat) {
    set(m, mat); m.box(x - w / 2, y - w / 2, z0, x + w / 2, y + w / 2, z1);
    m.set(M.STONE, '#6f6a62'); m.box(x - w / 2 - 0.02, y - w / 2 - 0.02, z1, x + w / 2 + 0.02, y + w / 2 + 0.02, z1 + 0.04);
    m.set(M.FLAT, '#1a1410'); m.box(x - w / 4, y - w / 4, z1 + 0.04, x + w / 4, y + w / 4, z1 + 0.045);
    m.anchor('smoke', [x, y, z1 + 0.1]);
  }
  function pole(m, x, y, z0, z1, r, col) { m.set(M.WOOD, col || DARKW); m.cyl([x, y, z0], [x, y, z1], r || 0.02, (r || 0.02) * 0.8, 6); }
  // Maszt z kotwicą dla powiewającej chorągwi (rysuje ją renderer w kolorze gracza).
  function flagpole(m, x, y, z0, z1) {
    pole(m, x, y, z0, z1, 0.018, '#3a2616');
    m.set(M.GOLD, '#e0b648'); m.ell([x, y, z1 + 0.02], 0.03, 0.03, 0.03, 6, 4);
    m.anchor('flag', [x, y, z1 - 0.02]);
  }
  // Wisząca chorągiew w barwach gracza (statyczna, na ścianie +y lub +x).
  function banner(m, x, y, z, w, h, T, face) {
    var c1 = T.c, c2 = T.t;
    if (face === 'x') {
      m.set(M.WOOD, DARKW); m.box(x, y - w / 2 - 0.03, z + h, x + 0.05, y + w / 2 + 0.03, z + h + 0.025);
      m.set(M.CLOTH, c1); m.quad([x + 0.03, y - w / 2, z + h], [x + 0.03, y + w / 2, z + h], [x + 0.03, y + w / 2, z + 0.08], [x + 0.03, y - w / 2, z + 0.08]);
      m.tri([x + 0.03, y - w / 2, z + 0.08], [x + 0.03, y + w / 2, z + 0.08], [x + 0.03, y, z]);
      m.set(M.CLOTH, c2); m.quad([x + 0.034, y - w / 2, z + h * 0.62], [x + 0.034, y + w / 2, z + h * 0.62], [x + 0.034, y + w / 2, z + h * 0.48], [x + 0.034, y - w / 2, z + h * 0.48]);
    } else {
      m.set(M.WOOD, DARKW); m.box(x - w / 2 - 0.03, y, z + h, x + w / 2 + 0.03, y + 0.05, z + h + 0.025);
      m.set(M.CLOTH, c1); m.quad([x - w / 2, y + 0.03, z + h], [x + w / 2, y + 0.03, z + h], [x + w / 2, y + 0.03, z + 0.08], [x - w / 2, y + 0.03, z + 0.08]);
      m.tri([x - w / 2, y + 0.03, z + 0.08], [x + w / 2, y + 0.03, z + 0.08], [x, y + 0.03, z]);
      m.set(M.CLOTH, c2); m.quad([x - w / 2, y + 0.034, z + h * 0.62], [x + w / 2, y + 0.034, z + h * 0.62], [x + w / 2, y + 0.034, z + h * 0.48], [x - w / 2, y + 0.034, z + h * 0.48]);
    }
  }
  function barrel(m, x, y, z, s) {
    s = s || 1;
    m.set(M.PLANKS, '#7e5a34'); m.lathe([[0.075 * s, z], [0.1 * s, z + 0.07 * s], [0.1 * s, z + 0.17 * s], [0.075 * s, z + 0.24 * s], [0, z + 0.24 * s]], 8, x, y);
    m.set(M.METAL, IRON); m.lathe([[0.102 * s, z + 0.06 * s], [0.102 * s, z + 0.08 * s]], 8, x, y); m.lathe([[0.102 * s, z + 0.16 * s], [0.102 * s, z + 0.18 * s]], 8, x, y);
  }
  function crate(m, x, y, z, s) { m.set(M.PLANKS_H, '#8b6a42'); m.box(x - s / 2, y - s / 2, z, x + s / 2, y + s / 2, z + s * 0.8); }
  function haystack(m, x, y, r, h) {
    m.set(M.HAY, '#d2b05c'); m.lathe([[r, 0], [r * 1.05, h * 0.35], [r * 0.8, h * 0.7], [r * 0.3, h * 0.95], [0, h]], 10, x, y);
  }
  // Stos kłód (końce widoczne od strony +y lub +x).
  function logPile(m, x, y, len, axis, n) {
    n = n || 3; var r = 0.055, row, i;
    for (row = 0; row < n; row++) {
      for (i = 0; i < n - row; i++) {
        var off = (i - (n - row - 1) / 2) * r * 2.05, z = r + row * r * 1.8;
        var a = axis === 'x' ? [x - len / 2, y + off, z] : [x + off, y - len / 2, z], b = axis === 'x' ? [x + len / 2, y + off, z] : [x + off, y + len / 2, z];
        m.set(M.BARK, '#6d4d2e'); m.cyl(a, b, r, r, 7, false);
        m.set(M.WOOD, '#d2a86c'); m.cyl(b, V.add(b, axis === 'x' ? [0.004, 0, 0] : [0, 0.004, 0]), r * 0.92, r * 0.92, 7);
      }
    }
  }
  function plankStack(m, x, y, w, l, n) {
    for (var i = 0; i < n; i++) { m.set(M.WOOD, i & 1 ? '#c9a26b' : '#d8b47c'); m.box(x - w / 2, y - l / 2, i * 0.035, x + w / 2, y + l / 2, i * 0.035 + 0.03); }
  }
  // Płot z żerdzi między dwoma punktami.
  function fence(m, x0, y0, x1, y1, h, n) {
    h = h || 0.22; n = n || Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.3));
    for (var i = 0; i <= n; i++) { var t = i / n; pole(m, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0, h + 0.03, 0.02, '#6b4d2e'); }
    m.set(M.WOOD, '#7d5c38');
    m.cyl([x0, y0, h], [x1, y1, h], 0.014, 0.014, 5, false); m.cyl([x0, y0, h * 0.55], [x1, y1, h * 0.55], 0.014, 0.014, 5, false);
  }
  // Palisada z zaostrzonych bali.
  function palisade(m, x0, y0, x1, y1, h, col) {
    var n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.11));
    for (var i = 0; i <= n; i++) {
      var t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, hh = h * (0.92 + 0.14 * h3(i, Math.round(x0 * 7), Math.round(y0 * 7)));
      m.set(M.BARK, col || '#73522f'); m.cyl([x, y, 0], [x, y, hh], 0.055, 0.05, 6, false);
      m.set(M.WOOD, '#b89366'); m.cyl([x, y, hh], [x, y, hh + 0.09], 0.05, 0.004, 6, false);
    }
  }
  // Koło z drewna: środek c, promień r, oś 'x' lub 'y'.
  function wheel(m, c, r, axis, col) {
    m.push().translate(c[0], c[1], c[2]);
    if (axis === 'x') m.rotY(Math.PI / 2); else m.rotX(Math.PI / 2);
    m.set(M.WOOD, col || '#5d4026');
    m.lathe([[r * 0.82, -0.025], [r, -0.025], [r, 0.025], [r * 0.82, 0.025], [r * 0.82, -0.025]], 12);
    m.lathe([[0, -0.04], [r * 0.2, -0.04], [r * 0.2, 0.04], [0, 0.04]], 6);
    for (var i = 0; i < 4; i++) { var a = i * Math.PI / 4; m.cyl([Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85, 0], [-Math.cos(a) * r * 0.85, -Math.sin(a) * r * 0.85, 0], r * 0.07, r * 0.07, 4, false); }
    m.pop();
  }
  // Wóz drabiniasty lub skrzyniowy (oś wzdłuż x).
  function wagon(m, x, y, rot, cover, T) {
    m.push().translate(x, y, 0).rotZ(rot);
    m.set(M.PLANKS_H, '#80603a'); m.box(-0.36, -0.15, 0.2, 0.36, 0.15, 0.26);
    m.box(-0.36, -0.16, 0.26, 0.36, -0.14, 0.42); m.box(-0.36, 0.14, 0.26, 0.36, 0.16, 0.42); m.box(-0.37, -0.15, 0.26, -0.35, 0.15, 0.42); m.box(0.35, -0.15, 0.26, 0.37, 0.15, 0.42);
    wheel(m, [-0.24, -0.19, 0.15], 0.15, 'y'); wheel(m, [0.24, -0.19, 0.15], 0.15, 'y'); wheel(m, [-0.24, 0.19, 0.15], 0.15, 'y'); wheel(m, [0.24, 0.19, 0.15], 0.15, 'y');
    m.set(M.WOOD, '#6a4a2a'); m.cyl([0.36, 0, 0.22], [0.75, 0, 0.12], 0.018, 0.018, 5);
    if (cover === 'canvas') {
      m.set(M.CLOTH, '#d9cfb4');
      var rows = [];
      for (var i = 0; i <= 6; i++) { var a = Math.PI * i / 6; rows.push([[-0.36, Math.cos(a) * 0.17, 0.42 + Math.sin(a) * 0.24], [0.36, Math.cos(a) * 0.17, 0.42 + Math.sin(a) * 0.24]]); }
      m.grid(rows, false);
    } else if (cover === 'shield') {
      m.set(M.PLANKS, '#6f5030'); m.box(-0.38, 0.16, 0.3, 0.38, 0.185, 0.66);
      if (T) { m.set(M.CLOTH, T.c); m.box(-0.2, 0.186, 0.4, 0.2, 0.19, 0.6); }
    } else if (cover === 'hay') {
      m.set(M.HAY, '#cfae5a'); m.ell([0, 0, 0.46], 0.33, 0.15, 0.14, 8, 5);
    }
    m.pop();
  }
  function stoneBase(m, S, x0, y0, x1, y1, h) { set(m, S.base); m.box(x0 - 0.03, y0 - 0.03, 0, x1 + 0.03, y1 + 0.03, h); }
  function well(m, x, y) {
    m.set(M.STONE, '#8f8a80'); m.lathe([[0.17, 0], [0.17, 0.2], [0.12, 0.2], [0.12, 0.05]], 10, x, y);
    m.set(M.FLAT, '#1b2a36'); m.lathe([[0.12, 0.08], [0, 0.08]], 10, x, y);
    pole(m, x - 0.16, y, 0, 0.52, 0.02); pole(m, x + 0.16, y, 0, 0.52, 0.02);
    gable(m, x - 0.22, y - 0.12, x + 0.22, y + 0.12, 0.5, 0.12, 'x', 0.03, [M.SHINGLE, '#6d5a48'], null, 0.02);
  }

  // ---------- ratusze / siedziby frakcji (4x4) ----------
  var HALL = {};
  // Rzeczpospolita: murowany dwór z alkierzami, łamanym dachem polskim, gankiem i wieżyczką z hełmem.
  HALL.rz = function (m, S, T) {
    stoneBase(m, S, -1.5, -1.05, 1.5, 1.0, 0.2);
    set(m, S.grand); m.box(-1.46, -1.02, 0.2, 1.46, 0.96, 1.12);
    // gzyms
    m.set(M.PLASTER, '#d8cdb0'); m.box(-1.5, -1.06, 1.06, 1.5, 1.0, 1.13);
    var sh = dark(T.c, 0.95), x;
    [-1.0, -0.55, 0.55, 1.0].forEach(function (wx) { winY(m, wx, 0.96, 0.5, 0.2, 0.34, S.frame, sh); });
    [-0.55, 0.0, 0.5].forEach(function (wy) { winX(m, 1.46, wy, 0.5, 0.2, 0.34, S.frame, sh); });
    // alkierze na narożnikach frontu
    [[-1.72, 1.2], [1.72, 1.2]].forEach(function (c) {
      stoneBase(m, S, c[0] - 0.3, c[1] - 0.3, c[0] + 0.3, c[1] + 0.3, 0.2);
      set(m, S.grand); m.box(c[0] - 0.28, c[1] - 0.28, 0.2, c[0] + 0.28, c[1] + 0.28, 1.0);
      winY(m, c[0], c[1] + 0.28, 0.5, 0.16, 0.28, S.frame, sh);
      if (c[0] > 0) winX(m, c[0] + 0.28, c[1], 0.5, 0.16, 0.28, S.frame, sh);
      frustum(m, [c[0] - 0.36, c[1] - 0.36, c[0] + 0.36, c[1] + 0.36, 0.96], [c[0] - 0.12, c[1] - 0.12, c[0] + 0.12, c[1] + 0.12, 1.3], S.roofA);
      frustum(m, [c[0] - 0.12, c[1] - 0.12, c[0] + 0.12, c[1] + 0.12, 1.3], [c[0], c[1], c[0], c[1], 1.7], S.roofA);
      m.set(M.GOLD, '#e0b648'); m.ell([c[0], c[1], 1.73], 0.035, 0.035, 0.035, 6, 4);
    });
    // łamany dach polski: dolna połać, pionowy pas, górna połać
    frustum(m, [-1.6, -1.16, 1.6, 1.1, 1.08], [-1.02, -0.58, 1.02, 0.52, 1.62], S.roofA);
    m.set(M.PLANKS, '#5a4632'); m.box(-1.0, -0.56, 1.62, 1.0, 0.5, 1.74);
    hip(m, -1.0, -0.56, 1.0, 0.5, 1.76, 0.5, 0.06, S.roofA);
    m.set(M.WOOD, dark(S.roofA[1], 0.62)); m.box(-1.6, 1.08, 1.03, 1.6, 1.1, 1.08); m.box(1.58, -1.16, 1.03, 1.6, 1.1, 1.08);
    // lukarny
    [-0.5, 0.5].forEach(function (dx) {
      set(m, S.grand); m.box(dx - 0.14, 0.62, 1.2, dx + 0.14, 0.86, 1.44);
      winY(m, dx, 0.86, 1.25, 0.14, 0.16, S.frame);
      gable(m, dx - 0.14, 0.5, dx + 0.14, 0.86, 1.44, 0.12, 'y', 0.03, S.roofA, S.grand, 0.02);
    });
    // kominy
    chimney(m, -0.62, -0.1, 1.9, 2.45, 0.16, S.chim); chimney(m, 0.62, -0.1, 1.9, 2.45, 0.16, S.chim);
    // wieżyczka z barokowym hełmem i chorągwią
    m.set(M.PLASTER, '#e9e0c8'); m.lathe([[0.2, 2.1], [0.2, 2.62], [0.24, 2.64], [0.24, 2.68]], 8, 0, -0.03);
    m.set(M.FLAT, '#241a12');
    for (x = 0; x < 4; x++) { var a = x * Math.PI / 2 + Math.PI / 4; m.box(Math.cos(a) * 0.2 - 0.04, Math.sin(a) * 0.2 - 0.03 - 0.04, 2.3, Math.cos(a) * 0.2 + 0.04, Math.sin(a) * 0.2 - 0.03 + 0.04, 2.5); }
    m.set(M.COPPER, '#5f9c88');
    m.lathe([[0.26, 2.68], [0.28, 2.76], [0.22, 2.9], [0.12, 2.98], [0.09, 3.06], [0.15, 3.14], [0.13, 3.24], [0.04, 3.42], [0.012, 3.6]], 10, 0, -0.03);
    m.set(M.GOLD, '#e0b648'); m.ell([0, -0.03, 3.62], 0.04, 0.04, 0.04, 6, 4);
    flagpole(m, 0, -0.03, 3.6, 4.05);
    // ganek z kolumnami i trójkątnym szczytem
    m.set(M.STONE, '#a39d91'); m.box(-0.42, 0.96, 0, 0.42, 1.5, 0.14); m.box(-0.3, 1.5, 0, 0.3, 1.62, 0.07);
    [-0.34, 0.34].forEach(function (px) { m.set(M.PLASTER, '#efe8d2'); m.cyl([px, 1.42, 0.14], [px, 1.42, 0.86], 0.05, 0.042, 8); });
    gable(m, -0.42, 0.96, 0.42, 1.48, 0.86, 0.26, 'y', 0.05, S.roofA, [M.PLASTER, '#ebe3cb'], 0.03);
    doorY(m, 0, 0.96, 0.2, 0.34, 0.56, dark(T.c, 0.8), { arch: 1, wall: B.hex(S.grand[1]), planks: 4 });
    m.set(M.CLOTH, T.c); m.tri([-0.12, 1.5, 0.93], [0.12, 1.5, 0.93], [0, 1.5, 1.07]);
    banner(m, -0.78, 0.96, 0.42, 0.14, 0.5, T); banner(m, 0.78, 0.96, 0.42, 0.14, 0.5, T);
    // podwórze: studnia, beczki, wóz
    well(m, 1.3, 1.62);
    barrel(m, -1.2, 1.25, 0); barrel(m, -1.02, 1.3, 0); crate(m, -1.1, 1.52, 0, 0.16);
    wagon(m, 1.72, 0.2, Math.PI / 2, 'hay');
  };
  // Kozacy: obóz za palisadą — kureń pod strzechą, wieża strażnicza, buńczuk.
  HALL.kozacy = function (m, S, T) {
    palisade(m, -1.85, 1.8, -0.45, 1.8, 0.72); palisade(m, 0.45, 1.8, 1.85, 1.8, 0.72);
    palisade(m, 1.85, 1.8, 1.85, -0.4, 0.72); palisade(m, -1.85, -1.8, -1.85, 1.8, 0.72); palisade(m, -1.85, -1.8, 1.85, -1.8, 0.72); palisade(m, 1.85, -1.8, 1.85, -1.0, 0.72);
    // brama z daszkiem
    pole(m, -0.45, 1.8, 0, 1.05, 0.06, '#6b4b2a'); pole(m, 0.45, 1.8, 0, 1.05, 0.06, '#6b4b2a');
    gable(m, -0.55, 1.62, 0.55, 1.98, 1.0, 0.2, 'x', 0.05, S.roofA, null, 0.04);
    banner(m, 0, 1.84, 0.62, 0.3, 0.36, T);
    // kureń: długa chata bielona, strzecha czterospadowa
    set(m, S.base); m.box(-1.3, -1.25, 0, 0.75, 0.15, 0.14);
    set(m, S.main); m.box(-1.27, -1.22, 0.14, 0.72, 0.12, 0.72);
    [-0.95, -0.25, 0.4].forEach(function (wx, i) { if (i === 1) doorY(m, wx, 0.12, 0.14, 0.26, 0.46, dark(T.c, 0.85), { planks: 3 }); else winY(m, wx, 0.12, 0.36, 0.17, 0.2, S.frame, dark(T.c, 0.9)); });
    winX(m, 0.72, -0.55, 0.36, 0.17, 0.2, S.frame, dark(T.c, 0.9));
    hip(m, -1.27, -1.22, 0.72, 0.12, 0.7, 0.72, 0.16, S.roofA, 0.09);
    chimney(m, -0.3, -0.55, 1.2, 1.62, 0.16, S.chim);
    // wieża strażnicza z platformą
    [[1.05, -1.5], [1.6, -1.5], [1.05, -0.95], [1.6, -0.95]].forEach(function (p) { pole(m, p[0], p[1], 0, 1.75, 0.04, '#6b4b2a'); });
    m.set(M.WOOD, '#7a5a36'); m.cyl([1.05, -0.95, 0.2], [1.6, -0.95, 0.9], 0.02, 0.02, 5); m.cyl([1.6, -0.95, 0.2], [1.6, -1.5, 0.9], 0.02, 0.02, 5); m.cyl([1.6, -0.95, 0.2], [1.05, -0.95, 0.9], 0.02, 0.02, 5);
    m.set(M.PLANKS_H, '#7d5c38'); m.box(0.96, -1.59, 1.25, 1.69, -0.86, 1.3);
    m.box(0.96, -0.88, 1.3, 1.69, -0.86, 1.52); m.box(1.67, -1.59, 1.3, 1.69, -0.86, 1.52);
    frustum(m, [0.9, -1.65, 1.75, -0.8, 1.74], [1.325, -1.225, 1.325, -1.225, 2.2], S.roofA);
    flagpole(m, 1.325, -1.225, 2.18, 2.75);
    // buńczuk, ognisko, namiot, wozy
    pole(m, -0.9, 0.9, 0, 1.5, 0.022, '#3a2616');
    m.set(M.GOLD, '#e0b648'); m.ell([-0.9, 0.9, 1.53], 0.045, 0.045, 0.045, 6, 4);
    m.set(M.FUR, '#2a2420'); m.cyl([-0.9, 0.9, 1.48], [-0.9, 0.9, 1.1], 0.05, 0.02, 6);
    m.set(M.CLOTH, T.c); m.cyl([-0.9, 0.9, 1.46], [-0.9, 0.9, 1.36], 0.055, 0.05, 6, false);
    m.set(M.STONE, '#77726a'); m.lathe([[0.16, 0], [0.16, 0.05], [0.1, 0.05]], 8, 0.25, 0.95);
    m.set(M.EMIT, '#ff9a3a'); m.cyl([0.25, 0.95, 0.03], [0.25, 0.95, 0.2], 0.07, 0.0, 6); m.anchor('fire', [0.25, 0.95, 0.12]); m.anchor('smoke', [0.25, 0.95, 0.3]);
    m.set(M.CLOTH, '#d7ccb0'); frustum(m, [0.85, 0.35, 1.55, 1.05, 0], [1.2, 0.7, 1.2, 0.7, 0.62], [M.CLOTH, '#d7ccb0']);
    m.set(M.FLAT, '#2b2118'); m.tri([1.05, 1.052, 0], [1.35, 1.052, 0], [1.2, 0.88, 0.32]);
    wagon(m, -1.2, 1.2, 0.2, 'canvas'); barrel(m, 0.95, -0.35, 0); barrel(m, 1.12, -0.3, 0);
  };
  // Szwedzi: czerwony dwór z białymi narożami, dach säteri kryty miedzią, dwa kominy.
  HALL.szwedzi = function (m, S, T) {
    stoneBase(m, S, -1.45, -1.0, 1.45, 1.0, 0.24);
    set(m, S.grand); m.box(-1.42, -0.97, 0.24, 1.42, 0.97, 1.3);
    m.set(M.PLASTER, '#efe9da');
    [[-1.42, 0.97], [1.42, 0.97], [1.42, -0.97]].forEach(function (c) { m.box(c[0] - 0.05, c[1] - 0.05, 0.24, c[0] + 0.05, c[1] + 0.05, 1.3); });
    m.box(-1.44, 0.95, 1.24, 1.44, 0.99, 1.32); m.box(1.4, -0.99, 1.24, 1.44, 0.99, 1.32);
    [-1.05, -0.6, 0.6, 1.05].forEach(function (wx) { winY(m, wx, 0.97, 0.36, 0.19, 0.3, S.frame); winY(m, wx, 0.97, 0.86, 0.19, 0.28, S.frame); });
    [-0.5, 0.0, 0.5].forEach(function (wy) { winX(m, 1.42, wy, 0.36, 0.19, 0.3, S.frame); winX(m, 1.42, wy, 0.86, 0.19, 0.28, S.frame); });
    // ryzalit środkowy z frontonem
    set(m, S.grand); m.box(-0.36, 0.97, 0.24, 0.36, 1.16, 1.42);
    m.set(M.PLASTER, '#efe9da'); m.box(-0.38, 1.14, 0.24, -0.32, 1.18, 1.42); m.box(0.32, 1.14, 0.24, 0.38, 1.18, 1.42);
    gable(m, -0.38, 0.9, 0.38, 1.16, 1.42, 0.3, 'y', 0.04, S.roofC, [M.PLASTER, '#efe9da'], 0.03);
    doorY(m, 0, 1.16, 0.24, 0.3, 0.52, dark(T.c, 0.9), { arch: 1, wall: B.hex(S.grand[1]), planks: 4 });
    winY(m, 0, 1.16, 0.9, 0.2, 0.3, S.frame, null, { arch: 1, wall: B.hex(S.grand[1]) });
    m.set(M.STONE, '#9a968f'); m.box(-0.3, 1.16, 0, 0.3, 1.36, 0.12); m.box(-0.22, 1.36, 0, 0.22, 1.5, 0.06);
    // dach säteri: połać, pas okienny, górna połać
    frustum(m, [-1.52, -1.07, 1.52, 1.07, 1.28], [-0.95, -0.5, 0.95, 0.5, 1.78], S.roofC);
    m.set(M.PLANKS, '#8e3226'); m.box(-0.93, -0.48, 1.78, 0.93, 0.48, 1.94);
    m.set(M.FLAT, '#20262c'); [-0.6, -0.2, 0.2, 0.6].forEach(function (wx) { m.box(wx - 0.07, 0.48, 1.81, wx + 0.07, 0.485, 1.91); });
    hip(m, -0.93, -0.48, 0.93, 0.48, 1.96, 0.42, 0.07, S.roofC);
    chimney(m, -0.55, 0, 2.1, 2.62, 0.18, S.chim); chimney(m, 0.55, 0, 2.1, 2.62, 0.18, S.chim);
    flagpole(m, 0, 0.0, 2.36, 3.25);
    banner(m, -0.82, 0.97, 0.32, 0.13, 0.42, T); banner(m, 0.82, 0.97, 0.32, 0.13, 0.42, T);
    // ogród: żywopłoty, beczki, armata paradna
    m.set(M.FOLIAGE, '#3e6b2f', { cut: 14 }, 2);
    m.ell([-1.3, 1.55, 0.1], 0.5, 0.12, 0.13, 10, 5); m.ell([1.3, 1.55, 0.1], 0.5, 0.12, 0.13, 10, 5);
    barrel(m, 1.7, -0.3, 0); barrel(m, 1.7, -0.08, 0); crate(m, 1.72, 0.25, 0, 0.18);
    fence(m, -1.85, 1.85, -0.45, 1.85, 0.2); fence(m, 0.45, 1.85, 1.85, 1.85, 0.2);
  };
  // Moskwa: drewniany gród — ostróg z basztą bramną pod dachem namiotowym i teremem z kopułką.
  HALL.moskwa = function (m, S, T) {
    palisade(m, -1.85, 1.8, -0.5, 1.8, 0.8, '#6a4a2a'); palisade(m, 0.5, 1.8, 1.85, 1.8, 0.8, '#6a4a2a');
    palisade(m, 1.85, 1.8, 1.85, -1.8, 0.8, '#6a4a2a'); palisade(m, -1.85, -1.8, -1.85, 1.8, 0.8, '#6a4a2a'); palisade(m, -1.85, -1.8, 1.85, -1.8, 0.8, '#6a4a2a');
    // baszta bramna
    set(m, S.grand); m.box(-0.5, 1.4, 0, 0.5, 2.0, 1.25);
    m.set(M.FLAT, '#17110c'); m.box(-0.24, 2.0, 0, 0.24, 2.005, 0.62);
    m.set(M.PLANKS, '#5f4428'); m.box(-0.58, 1.32, 1.25, 0.58, 2.08, 1.52);
    m.set(M.FLAT, '#17110c'); [-0.3, 0, 0.3].forEach(function (wx) { m.box(wx - 0.05, 2.08, 1.33, wx + 0.05, 2.085, 1.45); });
    frustum(m, [-0.66, 1.24, 0.66, 2.16, 1.5], [0, 1.7, 0, 1.7, 2.5], S.roofA);
    m.set(M.GOLD, '#e0b648'); m.ell([0, 1.7, 2.53], 0.04, 0.04, 0.04, 6, 4);
    flagpole(m, 0, 1.7, 2.5, 3.0);
    banner(m, 0, 2.0, 0.7, 0.26, 0.4, T);
    // terem: piętrowy dom z bali, ganek, kopułka cebulasta
    set(m, S.base); m.box(-1.3, -1.3, 0, 0.5, 0.2, 0.16);
    set(m, S.grand); m.box(-1.27, -1.27, 0.16, 0.47, 0.17, 1.15);
    [-0.95, -0.4, 0.15].forEach(function (wx) { winY(m, wx, 0.17, 0.72, 0.16, 0.24, S.frame, dark(T.c, 0.95), { arch: 1, wall: B.hex(S.grand[1]) }); });
    winY(m, -0.95, 0.17, 0.3, 0.16, 0.2, S.frame); doorY(m, -0.2, 0.17, 0.16, 0.26, 0.44, dark(T.c, 0.8), { arch: 1, wall: B.hex(S.grand[1]), planks: 3 });
    [-0.8, -0.2].forEach(function (wy) { winX(m, 0.47, wy, 0.72, 0.16, 0.24, S.frame, dark(T.c, 0.95), { arch: 1, wall: B.hex(S.grand[1]) }); });
    gable(m, -1.27, -1.27, 0.47, 0.17, 1.15, 0.85, 'x', 0.12, S.roofA, S.gab, 0.05);
    m.set(M.WOOD, '#5a4028'); m.lathe([[0.13, 1.85], [0.13, 2.15]], 8, -0.4, -0.55);
    m.set(M.GOLD, '#d9aa3c'); m.lathe([[0.14, 2.15], [0.21, 2.26], [0.2, 2.38], [0.1, 2.5], [0.03, 2.62], [0.008, 2.74]], 10, -0.4, -0.55);
    // krzyż prawosławny uproszczony do iglicy z kulą (bez symboli religijnych na obiekcie gracza)
    m.set(M.GOLD, '#e0b648'); m.ell([-0.4, -0.55, 2.76], 0.03, 0.03, 0.03, 6, 4);
    chimney(m, 0.1, -0.9, 1.5, 1.95, 0.15, S.chim);
    // dziedziniec
    well(m, 1.2, 0.6); logPile(m, 1.25, -0.9, 0.7, 'y', 3); barrel(m, 0.85, -0.25, 0); barrel(m, 1.02, -0.2, 0);
    wagon(m, -1.1, 1.0, 0.1, 'hay');
  };

  // ---------- budynki wspólne (materiały zależą od stylu frakcji) ----------
  var BLD = {};
  BLD.hall = function (m, S, T, fid) { (HALL[fid] || HALL.rz)(m, S, T); };
  // Chata 2x2.
  BLD.house = function (m, S, T, fid) {
    stoneBase(m, S, -0.6, -0.48, 0.6, 0.42, 0.08);
    set(m, S.cot); m.box(-0.58, -0.46, 0.08, 0.58, 0.4, 0.5);
    doorY(m, -0.12, 0.4, 0.08, 0.2, 0.36, dark(T.c, 0.85), { planks: 3 });
    winY(m, 0.3, 0.4, 0.24, 0.15, 0.16, S.frame, dark(T.c, 0.95));
    winX(m, 0.58, -0.05, 0.24, 0.15, 0.16, S.frame, dark(T.c, 0.95));
    if (fid === 'moskwa' || fid === 'szwedzi') gable(m, -0.58, -0.46, 0.58, 0.4, 0.5, 0.5, 'x', 0.1, S.roofB, S.gab, 0.05);
    else {                                            // dach naczółkowy pod strzechą
      gable(m, -0.58, -0.46, 0.58, 0.4, 0.5, 0.56, 'x', 0.12, S.roofB, S.gab, 0.08);
    }
    chimney(m, -0.25, -0.1, 0.7, 1.2, 0.13, S.chim);
    fence(m, -0.92, 0.92, 0.2, 0.92, 0.2); fence(m, -0.92, 0.92, -0.92, 0.1, 0.2);
    logPile(m, 0.86, 0.3, 0.34, 'y', 3);
    m.set(M.FOLIAGE, '#4a7a34', { cut: 16 }, 2); m.ell([-0.6, 0.66, 0.08], 0.16, 0.12, 0.1, 8, 4);
    m.set(M.FLAT, '#e8c84a'); m.ell([-0.62, 0.7, 0.2], 0.03, 0.03, 0.03, 5, 3); m.ell([-0.52, 0.62, 0.18], 0.025, 0.025, 0.025, 5, 3);
    barrel(m, 0.34, 0.6, 0, 0.8);
  };
  // Tartak 2x2: otwarta wiata z trakiem, stosy kłód i desek.
  BLD.lumber = function (m, S, T) {
    [[-0.7, -0.5], [0.45, -0.5], [-0.7, 0.3], [0.45, 0.3]].forEach(function (p) { pole(m, p[0], p[1], 0, 0.62, 0.04, '#6b4b2a'); });
    m.set(M.PLANKS, '#7d5c38'); m.box(-0.72, -0.52, 0, -0.68, 0.32, 0.6); m.box(-0.72, -0.52, 0, 0.47, -0.48, 0.6);
    gable(m, -0.72, -0.52, 0.47, 0.32, 0.6, 0.42, 'x', 0.12, S.roofA, [M.PLANKS, '#7d5c38'], 0.04);
    // trak: kłoda na kozłach i piła ramowa
    m.set(M.WOOD, '#6a4a2a'); m.box(-0.5, -0.16, 0, -0.44, 0.1, 0.2); m.box(0.14, -0.16, 0, 0.2, 0.1, 0.2);
    m.set(M.BARK, '#6d4d2e'); m.cyl([-0.6, -0.03, 0.27], [0.32, -0.03, 0.27], 0.07, 0.07, 8, false);
    m.set(M.WOOD, '#d2a86c'); m.cyl([0.32, -0.03, 0.27], [0.324, -0.03, 0.27], 0.065, 0.065, 8);
    m.set(M.WOOD, '#5a3f24'); m.box(-0.14, -0.2, 0, -0.1, -0.16, 0.56); m.box(-0.14, 0.12, 0, -0.1, 0.16, 0.56); m.box(-0.14, -0.2, 0.52, -0.1, 0.16, 0.56);
    m.set(M.METAL, STEEL); m.box(-0.125, -0.04, 0.12, -0.115, -0.02, 0.52);
    logPile(m, 0.05, 0.72, 0.9, 'x', 4);
    plankStack(m, 0.78, -0.15, 0.2, 0.62, 6);
    banner(m, 0.47, 0.0, 0.3, 0.16, 0.26, T, 'x');
    m.set(M.WOOD, '#7b5936'); m.box(0.72, 0.5, 0, 0.9, 0.56, 0.14);       // pieniek z siekierą
    m.set(M.METAL, STEEL); m.box(0.8, 0.52, 0.14, 0.83, 0.54, 0.22);
  };
  // Folwark 2x2: stodoła, bróg z sianem, wóz, grządka.
  BLD.farm = function (m, S, T) {
    set(m, S.base); m.box(-0.75, -0.62, 0, 0.42, 0.3, 0.06);
    set(m, S.gab); m.box(-0.73, -0.6, 0.06, 0.4, 0.28, 0.56);
    doorY(m, -0.16, 0.28, 0.06, 0.4, 0.44, dark(T.c, 0.85), { planks: 5 });
    gable(m, -0.73, -0.6, 0.4, 0.28, 0.56, 0.62, 'x', 0.11, S.roofB, S.gab, 0.07);
    m.set(M.FLAT, '#1c140d'); m.box(0.4, -0.2, 0.72, 0.405, -0.06, 0.9);
    // bróg: cztery słupy, siano i daszek
    [[0.58, 0.42], [0.92, 0.42], [0.58, 0.82], [0.92, 0.82]].forEach(function (p) { pole(m, p[0], p[1], 0, 0.62, 0.022, '#6b4b2a'); });
    m.set(M.HAY, '#d4b25e'); m.box(0.6, 0.44, 0, 0.9, 0.8, 0.4);
    frustum(m, [0.52, 0.36, 0.98, 0.88, 0.55], [0.75, 0.62, 0.75, 0.62, 0.8], S.roofB);
    wagon(m, -0.3, 0.74, 0.12, 'hay');
    // grządka i snopki
    m.set(M.DIRT, '#6b4c2e'); m.box(0.5, -0.6, 0, 0.95, 0.2, 0.025);
    for (var i = 0; i < 5; i++) { m.set(M.FOLIAGE, i & 1 ? '#5c8f3a' : '#7da03e'); m.box(0.54 + i * 0.085, -0.56, 0.025, 0.58 + i * 0.085, 0.16, 0.07); }
    m.set(M.HAY, '#d8b85e'); m.cyl([-0.86, 0.3, 0], [-0.86, 0.3, 0.26], 0.07, 0.03, 6); m.cyl([-0.82, 0.48, 0], [-0.82, 0.48, 0.26], 0.07, 0.03, 6);
  };
  // Koszary 3x3: długi budynek, stojaki z bronią, kukła ćwiczebna, chorągwie.
  BLD.barracks = function (m, S, T, fid) {
    stoneBase(m, S, -1.2, -0.85, 1.2, 0.55, 0.14);
    set(m, S.main); m.box(-1.17, -0.82, 0.14, 1.17, 0.52, 0.92);
    [-0.85, -0.45, 0.45, 0.85].forEach(function (wx) { winY(m, wx, 0.52, 0.42, 0.16, 0.24, S.frame); });
    [-0.45, 0.1].forEach(function (wy) { winX(m, 1.17, wy, 0.42, 0.16, 0.24, S.frame); });
    doorY(m, 0, 0.52, 0.14, 0.36, 0.52, dark(T.c, 0.82), { arch: 1, wall: B.hex(S.main[1]), planks: 5 });
    gable(m, -1.17, -0.82, 1.17, 0.52, 0.92, 0.66, 'x', 0.1, S.roofC, S.main, 0.05);
    [-0.6, 0.6].forEach(function (dx) {                       // lukarny
      set(m, S.gab); m.box(dx - 0.12, 0.2, 1.1, dx + 0.12, 0.42, 1.3);
      gable(m, dx - 0.12, 0.1, dx + 0.12, 0.42, 1.3, 0.1, 'y', 0.03, S.roofC, S.gab, 0.02);
      m.set(M.FLAT, '#1c140d'); m.box(dx - 0.06, 0.42, 1.14, dx + 0.06, 0.425, 1.26);
    });
    chimney(m, -0.7, -0.3, 1.2, 1.78, 0.15, S.chim);
    flagpole(m, 1.1, -0.15, 1.55, 2.2);
    banner(m, -0.24, 0.52, 0.5, 0.11, 0.36, T); banner(m, 0.24, 0.52, 0.5, 0.11, 0.36, T);
    // stojak z pikami
    m.set(M.WOOD, '#6a4a2a'); m.box(0.5, 0.82, 0.3, 1.1, 0.85, 0.33); pole(m, 0.5, 0.835, 0, 0.34, 0.02); pole(m, 1.1, 0.835, 0, 0.34, 0.02);
    for (var i = 0; i < 5; i++) {
      m.set(M.WOOD, '#8a6a44'); m.cyl([0.58 + i * 0.11, 0.95, 0], [0.58 + i * 0.11, 0.8, 0.95], 0.011, 0.011, 4, false);
      m.set(M.METAL, STEEL); m.cyl([0.58 + i * 0.11, 0.8, 0.95], [0.58 + i * 0.11, 0.785, 1.05], 0.016, 0.0, 4, false);
    }
    // kukła ćwiczebna i tarcza
    pole(m, -0.85, 1.1, 0, 0.6, 0.025); m.set(M.WOOD, '#6a4a2a'); m.cyl([-1.03, 1.1, 0.46], [-0.67, 1.1, 0.46], 0.018, 0.018, 5);
    m.set(M.HAY, '#cdaa58'); m.ell([-0.85, 1.1, 0.4], 0.09, 0.07, 0.14, 8, 5); m.ell([-0.85, 1.1, 0.62], 0.06, 0.06, 0.07, 8, 4);
    m.set(M.PLANKS, '#8b6a42'); m.lathe([[0.16, 0], [0.16, 0.03], [0, 0.03]], 10, 0, 0);
    m.push().translate(-0.35, 1.15, 0.2).rotX(-1.2); m.set(M.CLOTH, T.c); m.lathe([[0.15, 0], [0.15, 0.02], [0, 0.025]], 10); m.set(M.CLOTH, T.t); m.lathe([[0.06, 0.02], [0.06, 0.03], [0, 0.032]], 8); m.pop();
    barrel(m, 1.32, 0.3, 0); crate(m, 1.3, 0.02, 0, 0.17);
  };
  // Stajnia 3x3: boksy pod okapem, wybieg z koniem, siano, koryto.
  BLD.stable = function (m, S, T) {
    set(m, S.base); m.box(-1.2, -0.95, 0, 0.75, 0.3, 0.07);
    set(m, S.gab); m.box(-1.18, -0.93, 0.07, 0.73, 0.28, 0.78);
    gable(m, -1.18, -0.93, 0.73, 0.28, 0.78, 0.6, 'x', 0.1, S.roofB, S.gab, 0.07);
    // podcień z boksami
    [-1.1, -0.48, 0.14, 0.7].forEach(function (px) { pole(m, px, 0.72, 0, 0.6, 0.035, '#6b4b2a'); });
    set(m, S.roofB); m.quad([-1.26, 0.28, 0.8], [0.81, 0.28, 0.8], [0.81, 0.84, 0.56], [-1.26, 0.84, 0.56]);
    m.set(M.WOOD, dark(S.roofB[1], 0.6)); m.quad([-1.26, 0.84, 0.56], [0.81, 0.84, 0.56], [0.81, 0.84, 0.5], [-1.26, 0.84, 0.5]);
    [-0.79, -0.17, 0.42].forEach(function (dx) {
      m.set(M.FLAT, '#1a120b'); m.box(dx - 0.22, 0.28, 0.07, dx + 0.22, 0.285, 0.58);
      m.set(M.PLANKS, dark(T.c, 0.85)); m.box(dx - 0.22, 0.285, 0.07, dx + 0.22, 0.3, 0.3);
    });
    m.set(M.FLAT, '#1a120b'); m.box(0.73, -0.45, 0.9, 0.735, -0.25, 1.1);
    // wybieg z ogrodzeniem, koń, koryto, siano
    fence(m, 0.9, -1.2, 0.9, 1.3, 0.26); fence(m, 0.9, 1.3, 1.42, 1.3, 0.26); fence(m, 1.42, 1.3, 1.42, -1.2, 0.26);
    if (X.horse) { m.push().translate(1.16, 0.25, 0).rotZ(Math.PI / 2 + 0.2).scale(0.42); X.horse(m, { coat: '#6b4426', mane: '#2a1b10' }, { ph: 0.1, idle: true }); m.pop(); }
    m.set(M.PLANKS_H, '#7b5936'); m.box(1.02, -0.7, 0, 1.3, -0.5, 0.12); m.set(M.FLAT, '#3a6a8a'); m.box(1.04, -0.68, 0.12, 1.28, -0.52, 0.125);
    haystack(m, -0.9, 1.12, 0.2, 0.3); m.set(M.HAY, '#d2b05c'); m.box(-0.55, 1.0, 0, -0.25, 1.2, 0.16); m.box(-0.5, 1.02, 0.16, -0.3, 1.18, 0.3);
    banner(m, 0.73, 0.0, 0.3, 0.16, 0.3, T, 'x');
    flagpole(m, -1.1, -0.3, 1.36, 1.95);
  };
  // Warsztat 3x3 (ludwisarnia): murowana hala, komin, lufa na kozłach, kule, koła, żuraw.
  BLD.workshop = function (m, S, T, fid) {
    var wall = fid === 'rz' || fid === 'szwedzi' ? [M.BRICK, '#a35a40'] : S.main;
    stoneBase(m, S, -1.15, -0.95, 0.6, 0.45, 0.16);
    set(m, wall); m.box(-1.12, -0.92, 0.16, 0.57, 0.42, 1.0);
    [-0.8, 0.2].forEach(function (wx) { winY(m, wx, 0.42, 0.44, 0.18, 0.3, S.frame, null, { arch: 1, wall: B.hex(wall[1]) }); });
    doorY(m, -0.3, 0.42, 0.16, 0.4, 0.56, dark(T.c, 0.8), { arch: 1, wall: B.hex(wall[1]), planks: 5 });
    winX(m, 0.57, -0.5, 0.44, 0.18, 0.3, S.frame, null, { arch: 1, wall: B.hex(wall[1]) });
    gable(m, -1.12, -0.92, 0.57, 0.42, 1.0, 0.6, 'x', 0.09, S.roofC, wall, 0.05);
    set(m, [M.BRICK, '#8f5440']); m.box(-0.85, -0.75, 1.0, -0.5, -0.4, 2.2); m.set(M.STONE, '#6f6a62'); m.box(-0.88, -0.78, 2.2, -0.47, -0.37, 2.26);
    m.anchor('smoke', [-0.675, -0.575, 2.35]);
    // wiata z kuźnią odlewniczą
    [[0.75, -0.6], [1.3, -0.6], [0.75, 0.2], [1.3, 0.2]].forEach(function (p) { pole(m, p[0], p[1], 0, 0.7, 0.035, '#6b4b2a'); });
    set(m, S.roofA); m.quad([0.57, -0.68, 0.92], [0.57, 0.28, 0.92], [1.38, 0.28, 0.66], [1.38, -0.68, 0.66]);
    // lufa na kozłach
    m.set(M.WOOD, '#6a4a2a'); m.box(-0.1, 0.92, 0, -0.04, 1.2, 0.18); m.box(0.5, 0.92, 0, 0.56, 1.2, 0.18);
    m.push().translate(-0.25, 1.06, 0.27).rotY(Math.PI / 2); m.set(M.GOLD, BRONZE);
    m.lathe([[0, 0], [0.09, 0], [0.1, 0.05], [0.085, 0.08], [0.08, 0.5], [0.09, 0.52], [0.07, 0.56], [0.065, 0.9], [0.085, 0.93], [0.085, 0.98], [0.04, 0.98]], 10); m.pop();
    // kule, koła, skrzynie
    m.set(M.METAL, '#3f4246');
    [[0, 0, 0], [0.09, 0, 0], [0.045, 0.08, 0], [0.045, 0.03, 0.07]].forEach(function (p) { m.ell([1.0 + p[0], 0.95 + p[1], 0.045 + p[2]], 0.045, 0.045, 0.045, 7, 5); });
    m.push().translate(0.62, 0.52, 0.2).rotX(0.25); wheel(m, [0, 0, 0], 0.2, 'y'); m.pop();
    m.push().translate(0.2, 0.5, 0.2).rotX(0.3); wheel(m, [0, 0, 0], 0.2, 'y'); m.pop();
    crate(m, -1.0, 0.75, 0, 0.2); barrel(m, -0.72, 0.72, 0);
    // żuraw
    pole(m, 1.15, 1.0, 0, 0.95, 0.035, '#6b4b2a'); m.set(M.WOOD, '#6b4b2a'); m.cyl([1.15, 1.0, 0.9], [0.7, 1.25, 1.1], 0.025, 0.02, 5); m.cyl([1.15, 1.0, 0.5], [0.95, 1.1, 0.98], 0.018, 0.018, 5);
    m.set(M.FLAT, '#2a2420'); m.cyl([0.7, 1.25, 1.1], [0.7, 1.25, 0.6], 0.006, 0.006, 4, false);
    banner(m, 0.57, 0.05, 0.4, 0.14, 0.34, T, 'x');
    flagpole(m, 0.5, 0.35, 1.0, 1.75);
  };
  // Kuźnia 3x3: kamienna, z otwartym paleniskiem, wielkim kominem, kowadłem i kamieniem szlifierskim.
  BLD.forge = function (m, S, T) {
    set(m, [M.STONE, '#8f8a80']); m.box(-1.05, -1.0, 0, 0.75, 0.35, 0.86);
    // łuk paleniska z żarem
    m.panel(M.DOOR, '#18110c', [-0.62, 0.364, 0], [1, 0, 0], [0, 0, 1], 0.62, 0.62, { arch: 1, wall: B.hex('#8f8a80'), planks: 1 });
    m.set(M.EMIT, '#ff8a2a'); m.box(-0.5, 0.366, 0.05, -0.12, 0.37, 0.2); m.set(M.EMIT, '#ffd27a'); m.box(-0.42, 0.371, 0.06, -0.2, 0.374, 0.14);
    m.anchor('fire', [-0.31, 0.45, 0.16]);
    winY(m, 0.38, 0.35, 0.36, 0.17, 0.24, S.frame, dark(T.c, 0.95)); winX(m, 0.75, -0.3, 0.36, 0.17, 0.24, S.frame, dark(T.c, 0.95));
    hip(m, -1.05, -1.0, 0.75, 0.35, 0.84, 0.6, 0.1, S.roofA, 0.05);
    set(m, [M.STONE, '#7d786f']); m.box(-0.75, -0.55, 0.86, -0.3, -0.1, 1.95); m.set(M.STONE, '#6a655d'); m.box(-0.79, -0.59, 1.95, -0.26, -0.06, 2.02);
    m.set(M.FLAT, '#15100c'); m.box(-0.65, -0.45, 2.02, -0.4, -0.2, 2.03);
    m.anchor('smoke', [-0.525, -0.325, 2.12]);
    // kowadło na pniu, beczka z wodą, kamień szlifierski, węgiel
    m.set(M.BARK, '#6d4d2e'); m.cyl([0.2, 0.85, 0], [0.2, 0.85, 0.16], 0.09, 0.085, 8);
    m.set(M.METAL, '#4a4d52'); m.box(0.1, 0.8, 0.16, 0.3, 0.9, 0.2); m.box(0.14, 0.82, 0.2, 0.26, 0.88, 0.24); m.box(0.06, 0.82, 0.21, 0.36, 0.88, 0.27);
    barrel(m, -0.85, 0.72, 0, 1.1); m.set(M.FLAT, '#3a6a8a'); m.lathe([[0.09, 0.262], [0, 0.262]], 8, -0.85, 0.72);
    pole(m, 0.82, 0.78, 0, 0.26, 0.02); pole(m, 0.82, 1.02, 0, 0.26, 0.02);
    m.push().translate(0.82, 0.9, 0.26).rotY(Math.PI / 2); m.set(M.ROCK, '#9a968c'); m.lathe([[0, -0.03], [0.15, -0.03], [0.15, 0.03], [0, 0.03]], 12); m.pop();
    m.set(M.ROCK, '#2a2826'); m.ell([-0.3, 1.02, 0.03], 0.2, 0.15, 0.09, 8, 4);
    m.set(M.WOOD, '#6a4a2a'); m.box(1.0, -0.6, 0.3, 1.03, 0.2, 0.33); pole(m, 1.015, -0.6, 0, 0.34, 0.018); pole(m, 1.015, 0.2, 0, 0.34, 0.018);
    m.set(M.METAL, STEEL); for (var i = 0; i < 4; i++) m.box(1.03, -0.5 + i * 0.2, 0.06, 1.04, -0.46 + i * 0.2, 0.3);
    banner(m, 0.75, 0.1, 0.36, 0.14, 0.34, T, 'x');
    flagpole(m, 0.6, 0.2, 1.0, 1.7);
  };
  // Wieże strażnicze 2x2: każda frakcja buduje inaczej.
  BLD.tower = function (m, S, T, fid) {
    if (fid === 'kozacy') {                                    // drewniana wieża na palach
      [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].forEach(function (p) { m.set(M.BARK, '#6b4b2a'); m.cyl([p[0], p[1], 0], [p[0] * 0.75, p[1] * 0.75, 1.5], 0.05, 0.04, 6); });
      m.set(M.WOOD, '#7a5a36');
      m.cyl([-0.4, 0.4, 0.1], [0.34, 0.34, 0.85], 0.02, 0.02, 5); m.cyl([0.4, 0.4, 0.1], [-0.34, 0.34, 0.85], 0.02, 0.02, 5);
      m.cyl([0.4, -0.4, 0.1], [0.34, 0.34, 0.85], 0.02, 0.02, 5); m.cyl([0.4, 0.4, 0.1], [0.34, -0.34, 0.85], 0.02, 0.02, 5);
      m.set(M.PLANKS_H, '#7d5c38'); m.box(-0.46, -0.46, 1.5, 0.46, 0.46, 1.56);
      m.set(M.PLANKS, '#7d5c38'); m.box(-0.46, 0.43, 1.56, 0.46, 0.46, 1.84); m.box(0.43, -0.46, 1.56, 0.46, 0.46, 1.84); m.box(-0.46, -0.46, 1.56, -0.43, 0.46, 1.84); m.box(-0.46, -0.46, 1.56, 0.46, -0.43, 1.84);
      [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]].forEach(function (p) { pole(m, p[0], p[1], 1.56, 2.2, 0.025); });
      frustum(m, [-0.6, -0.6, 0.6, 0.6, 2.15], [0, 0, 0, 0, 2.75], S.roofA);
      m.set(M.WOOD, '#6a4a2a'); for (var i = 0; i < 7; i++) m.box(0.5, -0.12, 0.2 * i, 0.53, 0.12, 0.2 * i + 0.025);
      pole(m, 0.515, -0.12, 0, 1.5, 0.015); pole(m, 0.515, 0.12, 0, 1.5, 0.015);
      banner(m, 0, 0.46, 1.5, 0.3, 0.34, T);
      flagpole(m, 0, 0, 2.72, 3.25);
    } else if (fid === 'moskwa') {                             // baszta z bali pod dachem namiotowym
      set(m, S.grand); m.box(-0.5, -0.5, 0, 0.5, 0.5, 1.5);
      m.set(M.PLANKS, '#5f4428'); m.box(-0.6, -0.6, 1.5, 0.6, 0.6, 1.85);
      m.set(M.FLAT, '#17110c');
      [-0.3, 0, 0.3].forEach(function (w) { m.box(w - 0.05, 0.6, 1.6, w + 0.05, 0.605, 1.76); m.box(0.6, w - 0.05, 1.6, 0.605, w + 0.05, 1.76); });
      m.box(-0.06, 0.5, 0.7, 0.06, 0.505, 0.95); m.box(0.5, -0.06, 0.7, 0.505, 0.06, 0.95);
      doorY(m, 0, 0.5, 0, 0.26, 0.42, dark(T.c, 0.8), { arch: 1, wall: B.hex(S.grand[1]), planks: 3 });
      frustum(m, [-0.7, -0.7, 0.7, 0.7, 1.82], [-0.12, -0.12, 0.12, 0.12, 2.75], S.roofA);
      m.set(M.PLANKS, '#5f4428'); m.box(-0.12, -0.12, 2.75, 0.12, 0.12, 2.9);
      frustum(m, [-0.17, -0.17, 0.17, 0.17, 2.9], [0, 0, 0, 0, 3.25], S.roofA);
      banner(m, 0.5, 0, 0.95, 0.26, 0.4, T, 'x');
      flagpole(m, 0, 0, 3.22, 3.75);
    } else if (fid === 'szwedzi') {                            // kamienna wieża czworoboczna z miedzianym hełmem
      set(m, [M.STONE, '#96928b']); m.box(-0.5, -0.5, 0, 0.5, 0.5, 1.7);
      m.set(M.PLASTER, '#efe9da'); m.box(-0.54, -0.54, 1.62, 0.54, 0.54, 1.74);
      m.set(M.FLAT, '#17110c');
      [0.6, 1.2].forEach(function (z) { m.box(-0.05, 0.5, z, 0.05, 0.505, z + 0.24); m.box(0.5, -0.05, z, 0.505, 0.05, z + 0.24); });
      doorY(m, 0, 0.5, 0, 0.26, 0.42, dark(T.c, 0.8), { arch: 1, wall: B.hex('#96928b'), planks: 3 });
      frustum(m, [-0.58, -0.58, 0.58, 0.58, 1.74], [-0.2, -0.2, 0.2, 0.2, 2.2], S.roofC);
      m.set(M.PLANKS, '#8e3226'); m.box(-0.2, -0.2, 2.2, 0.2, 0.2, 2.42);
      frustum(m, [-0.26, -0.26, 0.26, 0.26, 2.42], [0, 0, 0, 0, 3.0], S.roofC);
      banner(m, 0.5, 0, 0.9, 0.26, 0.42, T, 'x');
      flagpole(m, 0, 0, 2.98, 3.55);
    } else {                                                   // rz: okrągła baszta murowana z hurdycją i gontowym stożkiem
      m.set(M.STONE, '#9d978b', { cyl: 1, cx: 0, cy: 0, r: 0.52 });
      m.lathe([[0.6, 0], [0.56, 0.12], [0.52, 0.25], [0.5, 1.5], [0.54, 1.56]], 16);
      m.set(M.PLANKS, '#6f5334', { cyl: 1, cx: 0, cy: 0, r: 0.64 }); m.lathe([[0.54, 1.5], [0.66, 1.56], [0.66, 1.92], [0.5, 1.92]], 16);
      m.set(M.FLAT, '#17110c');
      for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4 + 0.2; m.push().rotZ(a); m.box(0.661, -0.05, 1.66, 0.665, 0.05, 1.82); m.pop(); }
      [0.3, 1.25].forEach(function (a2) { m.push().rotZ(a2); m.box(0.5, -0.03, 0.7, 0.512, 0.03, 0.95); m.pop(); });
      m.push().rotZ(Math.PI / 2); m.panel(M.DOOR, dark(T.c, 0.8), [0.535, -0.13, 0], [0, 1, 0], [0, 0, 1], 0.26, 0.44, { arch: 1, wall: B.hex('#9d978b'), planks: 3 }); m.pop();
      m.set(M.SHINGLE, S.roofA[1], { cyl: 1, cx: 0, cy: 0, r: 0.5 }); m.lathe([[0.76, 1.86], [0.4, 2.4], [0.14, 2.9], [0.0, 3.2]], 16);
      m.set(M.GOLD, '#e0b648'); m.ell([0, 0, 3.22], 0.04, 0.04, 0.04, 6, 4);
      m.push().rotZ(0.75); banner(m, 0.52, 0, 0.95, 0.24, 0.42, T, 'x'); m.pop();
      flagpole(m, 0, 0, 3.2, 3.75);
    }
  };
  // Kozacki tabor 2x2: wozy spięte w szaniec, hakownica, chorągiew.
  // Twierdza: murowany zamek (mury, baszty, wieża bramna) z chorągwiami w barwach gracza.
  BLD.fort = function (m, S, T) {
    DEC.castle(m);
    pole(m, -2.0, -2.0, 3.7, 4.5, 0.015, '#3a2616');
    m.set(M.CLOTH, T.c); m.quad([-2.0, -2.0, 4.45], [-1.45, -2.0, 4.38], [-1.45, -2.0, 4.08], [-2.0, -2.0, 4.12]);
    m.set(M.CLOTH, T.t); m.quad([-2.0, -1.99, 4.2], [-1.45, -1.99, 4.15], [-1.45, -1.99, 4.08], [-2.0, -1.99, 4.12]);
    m.set(M.CLOTH, T.c); m.quad([-0.35, 2.43, 1.95], [0.35, 2.43, 1.95], [0.3, 2.43, 1.3], [-0.3, 2.43, 1.3]);
  };
  BLD.tabor = function (m, S, T) {
    wagon(m, -0.05, 0.62, 0.0, 'shield', T);
    m.push().translate(0.62, -0.05, 0).rotZ(-Math.PI / 2); wagon(m, 0, 0, 0, 'shield', T); m.pop();
    wagon(m, -0.5, -0.45, 0.6, 'canvas');
    m.set(M.METAL, IRON); m.cyl([0.3, 0.3, 0.02], [0.52, 0.52, 0.02], 0.012, 0.012, 4, false);
    // hakownica na wozie
    m.set(M.METAL, '#3c3f43'); m.cyl([-0.2, 0.62, 0.72], [0.15, 0.95, 0.76], 0.028, 0.022, 6);
    pole(m, -0.05, 0.75, 0.42, 0.72, 0.02);
    m.set(M.STONE, '#77726a'); m.lathe([[0.13, 0], [0.13, 0.05], [0.08, 0.05]], 8, -0.05, -0.05);
    m.set(M.EMIT, '#ff9a3a'); m.cyl([-0.05, -0.05, 0.03], [-0.05, -0.05, 0.17], 0.06, 0, 6); m.anchor('fire', [-0.05, -0.05, 0.1]);
    barrel(m, 0.25, -0.55, 0); crate(m, 0.05, 0.25, 0, 0.16);
    flagpole(m, -0.42, 0.1, 0, 1.5);
  };

  X.building = function (type, fid, team) {
    var m = new B.Mesh(), S = ST[fid] || ST.rz, T = { c: B.hex(team.color), t: B.hex(team.trim) };
    (BLD[type] || BLD.house)(m, S, T, fid);
    return m;
  };

  // Plac budowy: fundament, potem szkielet, potem krokwie i rusztowanie. size = bok w kafelkach, stage 0..2.
  X.site = function (size, stage) {
    var m = new B.Mesh(), h = size / 2 - 0.35, top = 0.5 + size * 0.14, i;
    m.set(M.STONE, '#8f8a80');
    m.box(-h, -h, 0, h, -h + 0.1, 0.1); m.box(-h, h - 0.1, 0, h, h, 0.1); m.box(-h, -h, 0, -h + 0.1, h, 0.1); m.box(h - 0.1, -h, 0, h, h, 0.1);
    plankStack(m, h + 0.16, -h * 0.4, 0.16, 0.5, 5);
    logPile(m, -h * 0.3, h + 0.2, 0.5, 'x', 3);
    m.set(M.DIRT, '#7a5c3a'); m.ell([h * 0.2, h + 0.22, 0.02], 0.18, 0.13, 0.08, 8, 4);
    var n = Math.max(2, Math.round(size * 1.2)), posts = [];
    for (i = 0; i <= n; i++) { var t = -h + 2 * h * i / n; posts.push([t, h - 0.05], [h - 0.05, t], [t, -h + 0.05], [-h + 0.05, t]); }
    var ph = stage === 0 ? 0.22 : (stage === 1 ? top * 0.6 : top);
    posts.forEach(function (p) { m.set(M.WOOD, FRESH); m.box(p[0] - 0.03, p[1] - 0.03, 0.1, p[0] + 0.03, p[1] + 0.03, ph); });
    if (stage >= 1) {
      m.set(M.WOOD, FRESH);
      [ph, ph * 0.5].forEach(function (z) {
        m.box(-h, h - 0.08, z - 0.05, h, h - 0.02, z); m.box(h - 0.08, -h, z - 0.05, h - 0.02, h, z);
        m.box(-h, -h + 0.02, z - 0.05, h, -h + 0.08, z); m.box(-h + 0.02, -h, z - 0.05, -h + 0.08, h, z);
      });
      m.set(M.WOOD, '#b8905c');
      m.cyl([-h, h - 0.05, 0.1], [-h + 2 * h / n, h - 0.05, ph], 0.02, 0.02, 4, false); m.cyl([h - 0.05, -h, 0.1], [h - 0.05, -h + 2 * h / n, ph], 0.02, 0.02, 4, false);
    }
    if (stage >= 2) {
      m.set(M.WOOD, FRESH);
      var rise = size * 0.22;
      for (i = 0; i <= n; i++) {
        var x = -h + 2 * h * i / n;
        m.cyl([x, h, top], [x, 0, top + rise], 0.022, 0.022, 4, false); m.cyl([x, -h, top], [x, 0, top + rise], 0.022, 0.022, 4, false);
      }
      m.cyl([-h, 0, top + rise], [h, 0, top + rise], 0.028, 0.028, 5, false);
      m.set(M.PLANKS, '#b8925e'); m.box(-h * 0.5, h - 0.04, 0.1, h * 0.2, h - 0.02, top * 0.8); m.box(h - 0.04, -h * 0.6, 0.1, h - 0.02, h * 0.1, top * 0.8);
    }
    if (stage >= 1) {                                        // rusztowanie
      var sx = h + 0.14;
      [[-h * 0.6, sx], [h * 0.5, sx], [sx, -h * 0.5], [sx, h * 0.5]].forEach(function (p) { pole(m, p[0], p[1], 0, ph + 0.15, 0.018, '#a07c4c'); });
      m.set(M.WOOD, '#a07c4c');
      m.box(-h * 0.6, sx - 0.06, ph * 0.55, h * 0.5, sx + 0.04, ph * 0.55 + 0.02); m.box(sx - 0.06, -h * 0.5, ph * 0.55, sx + 0.04, h * 0.5, ph * 0.55 + 0.02);
      m.cyl([-h * 0.6, sx, 0.05], [h * 0.5, sx, ph * 0.5], 0.012, 0.012, 4, false);
      m.cyl([h * 0.1, sx + 0.1, 0], [h * 0.1, sx - 0.02, ph * 0.55], 0.012, 0.012, 4, false); m.cyl([h * 0.2, sx + 0.1, 0], [h * 0.2, sx - 0.02, ph * 0.55], 0.012, 0.012, 4, false);
    }
    return m;
  };

  // ---------- przyroda ----------
  // Bryła o nierównej powierzchni (skały, korony drzew). rough = siła zniekształcenia, facet = płaskie ścianki.
  function blob(m, c, rx, ry, rz, seed, rough, facet, nu, nv) {
    nu = nu || 9; nv = nv || 6;
    var rows = [], i, j;
    for (i = 0; i <= nv; i++) {
      var ph = -Math.PI / 2 + Math.PI * i / nv, cp = Math.cos(ph), sp = Math.sin(ph), row = [];
      for (j = 0; j < nu; j++) {
        var th = 2 * Math.PI * j / nu, k = 1 + rough * (h3(i * 7 + seed, j * 3 + seed, seed) - 0.5) * (i === 0 || i === nv ? 0 : 2);
        row.push([c[0] + rx * cp * Math.cos(th) * k, c[1] + ry * cp * Math.sin(th) * k, c[2] + rz * sp * k]);
      }
      rows.push(row);
    }
    if (!facet) return m.grid(rows, true);
    for (i = 0; i < nv; i++) {
      for (j = 0; j < nu; j++) { var j2 = (j + 1) % nu; m.tri(rows[i][j], rows[i][j2], rows[i + 1][j2]); m.tri(rows[i][j], rows[i + 1][j2], rows[i + 1][j]); }
    }
    return m;
  }
  X.blob = blob;
  // Drzewa: 0 dąb/lipa, 1 świerk, 2 brzoza, 3 sosna.
  X.tree = function (species, seed) {
    var m = new B.Mesh(), r = function (k) { return h3(seed * 13 + k, species * 7 + 3, 91); }, i;
    var lean = (r(1) - 0.5) * 0.12, lean2 = (r(2) - 0.5) * 0.12;
    if (species === 1) {
      var H = 1.9 + r(3) * 0.6;
      m.set(M.BARK, '#5a4028'); m.cyl([0, 0, 0], [lean, lean2, H * 0.5], 0.07, 0.04, 7);
      for (i = 0; i < 6; i++) {
        var t = i / 5, z0 = 0.3 + t * (H - 0.75), rr = 0.5 * (1 - t * 0.78) + 0.05;
        m.set(M.NEEDLES, i & 1 ? '#2c5a34' : '#25502e', { cut: 13 }, 2);
        m.lathe([[rr, z0], [rr * 0.82, z0 + 0.1], [rr * 0.3, z0 + 0.38], [0.0, z0 + 0.55]], 10, lean * t * 2, lean2 * t * 2);
      }
    } else if (species === 3) {
      var Hp = 2.0 + r(3) * 0.5;
      m.set(M.BARK, '#8a5a38'); m.cyl([0, 0, 0], [lean * 2, lean2 * 2, Hp * 0.75], 0.065, 0.04, 7);
      for (i = 0; i < 5; i++) {
        m.set(M.NEEDLES, i & 1 ? '#3a6a3a' : '#2f5c34', { cut: 11 }, 2);
        blob(m, [lean * 2 + (r(10 + i) - 0.5) * 0.5, lean2 * 2 + (r(20 + i) - 0.5) * 0.5, Hp * 0.72 + (r(30 + i) - 0.3) * 0.4], 0.3 + r(40 + i) * 0.14, 0.3 + r(50 + i) * 0.14, 0.17, seed + i, 0.25, false, 9, 5);
      }
    } else if (species === 2) {
      var Hb = 1.7 + r(3) * 0.5;
      m.set(M.BARK, '#e4ddcc'); m.cyl([0, 0, 0], [lean, lean2, Hb * 0.85], 0.045, 0.02, 7);
      m.set(M.FLAT, '#2a2420'); for (i = 0; i < 5; i++) m.box(-0.046, -0.02 + (r(60 + i) - 0.5) * 0.04, 0.15 + i * 0.2, 0.046, 0.02 + (r(60 + i) - 0.5) * 0.04, 0.17 + i * 0.2);
      for (i = 0; i < 8; i++) {
        m.set(M.FOLIAGE, i % 3 ? '#6f9f45' : '#86b050', { cut: 15 }, 2);
        blob(m, [lean + (r(10 + i) - 0.5) * 0.55, lean2 + (r(20 + i) - 0.5) * 0.55, Hb * 0.55 + r(30 + i) * Hb * 0.4], 0.2 + r(40 + i) * 0.1, 0.2 + r(50 + i) * 0.1, 0.22 + r(70 + i) * 0.08, seed + i, 0.3, false, 8, 5);
      }
    } else {
      var Ho = 1.25 + r(3) * 0.4, cx = lean * 3, cy = lean2 * 3;
      m.set(M.BARK, '#59402a'); m.cyl([0, 0, 0], [cx * 0.5, cy * 0.5, Ho * 0.6], 0.1, 0.07, 8);
      m.cyl([cx * 0.5, cy * 0.5, Ho * 0.55], [cx + 0.25, cy + 0.1, Ho], 0.05, 0.03, 6); m.cyl([cx * 0.5, cy * 0.5, Ho * 0.55], [cx - 0.2, cy - 0.15, Ho], 0.05, 0.03, 6);
      var cols = ['#3f6f2d', '#4a7d33', '#366327', '#568a38'];
      for (i = 0; i < 9; i++) {
        var a = i * 2.4 + r(5) * 6, rad = i === 0 ? 0 : 0.28 + r(10 + i) * 0.2;
        m.set(M.FOLIAGE, cols[i % 4], { cut: 12 }, 2);
        blob(m, [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, Ho + 0.15 + r(30 + i) * 0.45 - rad * 0.3], 0.32 + r(40 + i) * 0.14, 0.32 + r(50 + i) * 0.14, 0.27 + r(70 + i) * 0.1, seed + i, 0.3, false, 9, 6);
      }
    }
    return m;
  };
  X.stump = function () {
    var m = new B.Mesh();
    m.set(M.BARK, '#5b422b'); m.cyl([0, 0, 0], [0, 0, 0.13], 0.1, 0.085, 8, false);
    m.set(M.WOOD, '#caa26c'); m.lathe([[0.085, 0.13], [0, 0.135]], 8);
    return m;
  };
  // Złoże złota 2x2: skalne wychodnie z żyłami kruszcu i wejściem do sztolni.
  X.mine = function () {
    var m = new B.Mesh();
    m.set(M.ORE, '#7f7a70');
    blob(m, [-0.25, -0.2, 0.2], 0.62, 0.55, 0.75, 3, 0.3, true, 9, 6);
    blob(m, [0.38, -0.1, 0.1], 0.45, 0.5, 0.5, 9, 0.32, true, 8, 5);
    blob(m, [-0.5, 0.42, 0.05], 0.36, 0.33, 0.36, 5, 0.3, true, 8, 5);
    blob(m, [0.3, 0.52, 0.0], 0.3, 0.26, 0.24, 14, 0.3, true, 7, 4);
    m.set(M.ROCK, '#8a857a'); blob(m, [0.72, 0.4, 0], 0.18, 0.16, 0.14, 21, 0.3, true, 6, 4); blob(m, [-0.8, -0.1, 0], 0.2, 0.2, 0.16, 25, 0.3, true, 6, 4);
    // sztolnia
    pole(m, -0.16, 0.42, 0, 0.42, 0.035, '#6b4b2a'); pole(m, 0.16, 0.46, 0, 0.42, 0.035, '#6b4b2a');
    m.set(M.WOOD, '#6b4b2a'); m.cyl([-0.2, 0.42, 0.42], [0.2, 0.47, 0.42], 0.04, 0.04, 6);
    m.set(M.FLAT, '#0d0a08'); m.quad([-0.14, 0.43, 0], [0.14, 0.47, 0], [0.14, 0.47, 0.4], [-0.14, 0.43, 0.4]);
    m.set(M.GOLD, '#e8be3c'); [[0.1, 0.78, 0.03], [0.2, 0.84, 0.03], [0.02, 0.86, 0.03], [0.12, 0.84, 0.08]].forEach(function (p) { blob(m, p, 0.05, 0.05, 0.04, Math.round(p[0] * 90), 0.3, true, 5, 3); });
    return m;
  };
  // Skały na kafelkach nie do przejścia.
  X.rock = function (seed) {
    var m = new B.Mesh(), r = function (k) { return h3(seed * 11 + k, 5, 17); }, n = 2 + Math.floor(r(1) * 3), i;
    for (i = 0; i < n; i++) {
      var s = i === 0 ? 1 : 0.45 + r(10 + i) * 0.35, a = r(20 + i) * 6.28, d = i === 0 ? 0 : 0.28 + r(30 + i) * 0.1;
      m.set(M.ROCK, ['#8b867b', '#7d786e', '#97928a'][i % 3]);
      blob(m, [Math.cos(a) * d, Math.sin(a) * d, 0.02], 0.36 * s, 0.33 * s, (0.3 + r(40 + i) * 0.32) * s, seed * 3 + i, 0.34, true, 8, 5);
    }
    return m;
  };

  // ---------- krajobraz poza granicą mapy (bez wpływu na rozgrywkę) ----------
  var DEC = {};
  // Drewniany kościół z wieżą, barokowym hełmem i sygnaturką.
  DEC.church = function (m) {
    var wall = [M.PLANKS, '#6f4f30'], roof = [M.SHINGLE, '#5c4a3a'];
    stoneBase(m, ST.rz, -1.2, -0.55, 1.0, 0.55, 0.14);
    set(m, wall); m.box(-1.2, -0.55, 0.14, 0.6, 0.55, 1.1);
    [-0.85, -0.4, 0.05].forEach(function (wx) { winY(m, wx, 0.55, 0.5, 0.14, 0.4, '#e6dcc0', null, { arch: 1, wall: B.hex(wall[1]) }); });
    gable(m, -1.2, -0.55, 0.6, 0.55, 1.1, 0.85, 'x', 0.1, roof, wall, 0.05);
    // prezbiterium
    set(m, wall); m.box(-1.75, -0.38, 0.14, -1.2, 0.38, 0.9);
    gable(m, -1.75, -0.38, -1.2, 0.38, 0.9, 0.6, 'x', 0.08, roof, wall, 0.05);
    // sygnaturka
    m.set(M.PLANKS, '#6f4f30'); m.lathe([[0.08, 1.9], [0.08, 2.15]], 6, -0.5, 0);
    m.set(M.COPPER, '#5f9c88'); m.lathe([[0.11, 2.15], [0.12, 2.22], [0.05, 2.34], [0.01, 2.6]], 8, -0.5, 0);
    // wieża
    set(m, wall); m.box(0.5, -0.42, 0.14, 1.3, 0.42, 1.9);
    m.set(M.PLANKS, '#5d4127'); m.box(0.42, -0.5, 1.9, 1.38, 0.5, 2.3);
    m.set(M.FLAT, '#17110c'); [-0.25, 0, 0.25].forEach(function (w) { m.box(1.38, w - 0.05, 2.0, 1.385, w + 0.05, 2.2); m.box(0.9 + w - 0.05, 0.5, 2.0, 0.9 + w + 0.05, 0.505, 2.2); });
    doorX(m, 1.3, 0, 0.14, 0.3, 0.55, '#4a321c', { arch: 1, wall: B.hex(wall[1]), planks: 4 });
    winX(m, 1.3, 0, 1.1, 0.16, 0.36, '#e6dcc0', null, { arch: 1, wall: B.hex(wall[1]) });
    frustum(m, [0.36, -0.56, 1.44, 0.56, 2.28], [0.72, -0.18, 1.08, 0.18, 2.7], roof);
    m.set(M.COPPER, '#5f9c88'); m.lathe([[0.2, 2.7], [0.27, 2.82], [0.24, 2.98], [0.12, 3.08], [0.1, 3.16], [0.15, 3.24], [0.12, 3.36], [0.03, 3.6], [0.01, 3.85]], 10, 0.9, 0);
    m.set(M.GOLD, '#e0b648'); m.ell([0.9, 0, 3.88], 0.04, 0.04, 0.04, 6, 4);
    m.box(0.89, -0.01, 3.9, 0.91, 0.01, 4.2); m.box(0.89, -0.09, 4.06, 0.91, 0.09, 4.09);
    fence(m, -1.9, 1.0, 1.6, 1.0, 0.2); fence(m, 1.6, 1.0, 1.6, -0.9, 0.2);
  };
  // Murowany zamek: mury z blankami, baszty narożne, wieża bramna i dom mieszkalny.
  DEC.castle = function (m) {
    var st = '#9a958a', roof = [M.TILE, '#a5523a'];
    function tower(x, y, r, h) {
      m.set(M.STONE, st, { cyl: 1, cx: x, cy: y, r: r }); m.lathe([[r * 1.12, 0], [r, 0.25], [r, h], [r * 1.1, h + 0.06], [r * 1.1, h + 0.2]], 14, x, y);
      m.set(M.TILE, roof[1], { cyl: 1, cx: x, cy: y, r: r }); m.lathe([[r * 1.2, h + 0.18], [r * 0.5, h + 0.7], [0, h + 1.15]], 14, x, y);
      m.set(M.FLAT, '#17110c'); for (var k = 0; k < 3; k++) { m.push().translate(x, y, 0).rotZ(0.3 + k * 0.6); m.box(r, -0.03, h * 0.55, r + 0.008, 0.03, h * 0.55 + 0.22); m.pop(); }
    }
    function wall(x0, y0, x1, y1, h) {
      m.set(M.STONE, st); m.box(Math.min(x0, x1) - 0.12, Math.min(y0, y1) - 0.12, 0, Math.max(x0, x1) + 0.12, Math.max(y0, y1) + 0.12, h);
      var n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.26);
      for (var i = 0; i < n; i += 1) { var t = (i + 0.25) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; m.box(x - 0.07, y - 0.07, h, x + 0.07, y + 0.07, h + 0.14); if (x0 === x1) m.box(x + 0.05, y - 0.07, h, x + 0.12, y + 0.07, h + 0.14); }
    }
    wall(-2.0, 2.0, 2.0, 2.0, 1.3); wall(2.0, 2.0, 2.0, -2.0, 1.3); wall(-2.0, -2.0, 2.0, -2.0, 1.3); wall(-2.0, -2.0, -2.0, 2.0, 1.3);
    // dom zamkowy
    m.set(M.PLASTER, '#e2d8c0'); m.box(-1.6, -1.6, 0, 0.6, -0.4, 2.1);
    [-1.2, -0.6, 0.0].forEach(function (wx) { winY(m, wx, -0.4, 1.5, 0.16, 0.3, '#3b2616'); });
    gable(m, -1.6, -1.6, 0.6, -0.4, 2.1, 0.8, 'x', 0.08, roof, [M.PLASTER, '#e2d8c0'], 0.05);
    chimney(m, -0.9, -1.0, 2.5, 3.1, 0.16, [M.BRICK, '#a45a40']);
    tower(-2.0, 2.0, 0.5, 1.9); tower(2.0, 2.0, 0.5, 1.9); tower(2.0, -2.0, 0.5, 1.9); tower(-2.0, -2.0, 0.55, 2.6);
    // wieża bramna
    m.set(M.STONE, st); m.box(-0.5, 1.7, 0, 0.5, 2.4, 2.2);
    m.panel(M.DOOR, '#3a2616', [-0.24, 2.412, 0], [1, 0, 0], [0, 0, 1], 0.48, 0.8, { arch: 1, wall: B.hex(st), planks: 5 });
    winY(m, 0, 2.4, 1.4, 0.16, 0.3, '#3b2616', null, { arch: 1, wall: B.hex(st) });
    frustum(m, [-0.6, 1.6, 0.6, 2.5, 2.2], [-0.1, 2.0, 0.1, 2.1, 3.1], roof);
    pole(m, 0, 2.05, 3.1, 3.7, 0.015, '#3a2616');
    m.set(M.CLOTH, '#b02a2a'); m.quad([0, 2.05, 3.68], [0.4, 2.05, 3.62], [0.4, 2.05, 3.42], [0, 2.05, 3.44]);
    m.set(M.CLOTH, '#f2efe6'); m.quad([0, 2.06, 3.56], [0.4, 2.06, 3.52], [0.4, 2.06, 3.62], [0, 2.06, 3.68]);
  };
  // Wiatrak koźlak.
  DEC.windmill = function (m, seed) {
    m.set(M.WOOD, '#5a4028');
    [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].forEach(function (p) { m.cyl([p[0] * 1.6, p[1] * 1.6, 0], [0, 0, 0.7], 0.035, 0.035, 5); });
    m.cyl([0, 0, 0], [0, 0, 0.8], 0.07, 0.07, 6);
    m.set(M.PLANKS, '#7a5a38'); m.box(-0.42, -0.36, 0.6, 0.42, 0.36, 1.75);
    gable(m, -0.42, -0.36, 0.42, 0.36, 1.75, 0.42, 'y', 0.06, [M.SHINGLE, '#5c4a3a'], [M.PLANKS, '#7a5a38'], 0.04);
    winX(m, 0.42, 0, 1.0, 0.13, 0.18, '#3b2616');
    m.set(M.WOOD, '#4a3220'); m.cyl([0, 0.36, 1.7], [0, 0.62, 1.74], 0.04, 0.03, 6);
    var a0 = 0.5 + (seed % 5) * 0.2;
    for (var i = 0; i < 4; i++) {
      var a = a0 + i * Math.PI / 2, dx = Math.cos(a), dz = Math.sin(a);
      m.set(M.WOOD, '#5a4028'); m.cyl([0, 0.6, 1.74], [dx * 1.25, 0.6, 1.74 + dz * 1.25], 0.02, 0.014, 4, false);
      m.set(M.CLOTH, '#d9cfb4');
      m.quad([dx * 0.3, 0.61, 1.74 + dz * 0.3], [dx * 1.2, 0.61, 1.74 + dz * 1.2], [dx * 1.2 - dz * 0.24, 0.61, 1.74 + dz * 1.2 + dx * 0.24], [dx * 0.3 - dz * 0.24, 0.61, 1.74 + dz * 0.3 + dx * 0.24]);
    }
    m.set(M.WOOD, '#5a4028'); m.cyl([0, -0.36, 0.9], [0, -1.3, 0.1], 0.03, 0.03, 5);
  };
  DEC.cottage = function (m, seed) {
    m.rotZ((seed % 4) * Math.PI / 2 * 0);
    BLD.house(m, ST.rz, { c: B.hex(['#7a4a2c', '#5a6a3a', '#6a5a48'][seed % 3]), t: B.hex('#d8c9a0') }, 'rz');
  };
  DEC.haystacks = function (m, seed) {
    haystack(m, -0.3, 0.1, 0.24, 0.42); haystack(m, 0.3, -0.2, 0.2, 0.34); if (seed & 1) haystack(m, 0.2, 0.4, 0.18, 0.3);
  };
  // Przydrożna kapliczka słupowa.
  DEC.shrine = function (m) {
    m.set(M.PLASTER, '#e6dcc4'); m.box(-0.09, -0.09, 0, 0.09, 0.09, 0.6); m.box(-0.13, -0.13, 0.6, 0.13, 0.13, 0.86);
    m.set(M.FLAT, '#2a2018'); m.box(-0.06, 0.13, 0.64, 0.06, 0.135, 0.8); m.box(0.13, -0.06, 0.64, 0.135, 0.06, 0.8);
    frustum(m, [-0.18, -0.18, 0.18, 0.18, 0.86], [0, 0, 0, 0, 1.1], [M.SHINGLE, '#5c4a3a']);
    m.set(M.METAL, '#3a3a3a'); m.box(-0.008, -0.008, 1.1, 0.008, 0.008, 1.3); m.box(-0.008, -0.06, 1.2, 0.008, 0.06, 1.215);
  };
  X.decor = function (kind, seed) {
    var m = new B.Mesh();
    DEC[kind](m, seed || 0);
    return m;
  };
  X.gable = gable; X.frustum = frustum; X.pole = pole; X.wheel = wheel; X.wagon = wagon; X.barrel = barrel; X.crate = crate;
})(RZ);
