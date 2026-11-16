/* RZ — grafika 2.5D w rzucie izometrycznym 2:1. Wszystko powstaje w przeglądarce z kodu malującego
 * na Canvas 2D: teren, budynki, rusztowania, jednostki, drzewa i złoża. Bez plików graficznych.
 * Światło pada z lewej-górnej strony: lewe ściany są jaśniejsze od prawych.
 * Moduł dotyczy wyłącznie wyglądu. Silnik (game.js) go nie zna. */
(function (R) {
  'use strict';

  var HW = 32, HH = 16;      // połowa szerokości i wysokości rombu kafelka (kafelek 64x32 px)
  var ZPX = 40;              // piksele odpowiadające wysokości 1 (np. środek postaci)
  var A = R.Art = { HW: HW, HH: HH, ZPX: ZPX };
  var cache = { bld: {}, scaf: {}, unit: {}, tree: {}, mine: null };

  var OUT = '#2a1b0e', SKIN = '#e7bf96', STEEL = '#b8c0c8', WOOD = '#7b5530', WOOD_D = '#4a2e17';
  var STONE = '#8f887b', STONE_D = '#6e675c', PLASTER = '#e4d6b0', STRAW = '#c9a64c', SHADE = 'rgba(20,12,6,0.34)';

  // Kolory frakcji: płaszcz (coat), lamówka (trim), konie i nakrycia głowy.
  var PAL = {
    rz:      { coat: '#8e1b2b', trim: '#e2b84a', hat: '#2b2118', horse: '#6b4226', horseD: '#3d2614' },
    kozacy:  { coat: '#2a5fa8', trim: '#e8c52b', hat: '#2b2420', horse: '#9c9a92', horseD: '#5e5c57' },
    szwedzi: { coat: '#1f3572', trim: '#f0c53c', hat: '#1c1c1c', horse: '#5b3a24', horseD: '#322014' },
    moskwa:  { coat: '#2c5e3a', trim: '#f2f0e6', hat: '#e7e0cf', horse: '#2e2420', horseD: '#161010' }
  };
  var TPAL = {
    grass: ['#5f8f3a', '#6b9a41', '#557f33', '#74a64c'],
    dirt: ['#9a7a4b', '#a58555', '#8c6d42'],
    water: ['#2b72a3', '#2a6c9b'],
    rock: ['#7c776d', '#8a8478', '#6f6a62']
  };

  // ---------- narzędzia kolorów, losowości i kształtów ----------
  function mk(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  A.mk = mk;
  function hex(c) {
    if (typeof c !== 'string') return c;
    var n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function cl(v) { return v < 0 ? 0 : (v > 255 ? 255 : Math.round(v)); }
  // Kolor jako tekst CSS: k mnoży jasność, a to przezroczystość.
  function C(c, k, a) {
    var v = hex(c), f = k === undefined ? 1 : k;
    return 'rgba(' + cl(v[0] * f) + ',' + cl(v[1] * f) + ',' + cl(v[2] * f) + ',' + (a === undefined ? 1 : a) + ')';
  }
  function rnd(seed) {
    var s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lp(p, q, t) { return [lerp(p[0], q[0], t), lerp(p[1], q[1], t)]; }
  function mid(p, q) { return lp(p, q, 0.5); }
  function poly(g, pts) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
  }
  function fillP(g, pts, fill) { poly(g, pts); g.fillStyle = fill; g.fill(); }
  function strokeP(g, pts, col, w) { poly(g, pts); g.strokeStyle = col; g.lineWidth = w || 1; g.lineJoin = 'round'; g.stroke(); }
  function seg(g, a, b, col, w) {
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
    g.strokeStyle = col; g.lineWidth = w || 1; g.lineCap = 'round'; g.stroke();
  }
  function ell(g, x, y, rx, ry, fill, rot) {
    g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill();
  }
  function ellS(g, x, y, rx, ry, col, w) {
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.strokeStyle = col; g.lineWidth = w || 1; g.stroke();
  }
  function vgrad(g, y0, y1, c0, c1) {
    var gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, c0); gr.addColorStop(1, c1);
    return gr;
  }
  // Punkt na czworokącie q = [p00, p10, p11, p01]: s biegnie wzdłuż dolnej krawędzi, t w górę.
  function qp(q, s, t) { return lp(lp(q[0], q[1], s), lp(q[3], q[2], s), t); }
  function rectQ(g, q, s0, s1, t0, t1, col) { fillP(g, [qp(q, s0, t0), qp(q, s1, t0), qp(q, s1, t1), qp(q, s0, t1)], col); }
  function courses(g, q, n, col, w) {
    for (var k = 1; k < n; k++) { var t = k / n; seg(g, qp(q, 0, t), qp(q, 1, t), col, w || 1); }
  }
  function posts(g, q, n, col, w) {
    for (var k = 1; k < n; k++) { var s = k / n; seg(g, qp(q, s, 0), qp(q, s, 1), col, w || 1); }
  }
  function windowQ(g, q, s, t, w, h, glow) {
    var s0 = s - w / 2, s1 = s + w / 2, t0 = t - h / 2, t1 = t + h / 2;
    rectQ(g, q, s0, s1, t0, t1, '#3a2716');
    rectQ(g, q, s0 + 0.03, s1 - 0.03, t0 + 0.04, t1 - 0.04, glow || '#f3c667');
    seg(g, qp(q, s, t0 + 0.04), qp(q, s, t1 - 0.04), '#3a2716', 1);
  }
  function doorQ(g, q, s, w, h) {
    rectQ(g, q, s - w / 2, s + w / 2, 0, h, '#2b1a0c');
    var top = qp(q, s, h);
    ell(g, top[0], top[1], 4.5, 2.8, '#2b1a0c');
  }
  function chimney(g, x, y, w, h) {
    fillP(g, [[x - w / 2, y - h], [x + w / 2, y - h], [x + w / 2, y], [x - w / 2, y]], vgrad(g, y - h, y, '#8a7e6e', STONE_D));
    strokeP(g, [[x - w / 2, y - h], [x + w / 2, y - h], [x + w / 2, y], [x - w / 2, y]], OUT, 1);
    ell(g, x, y - h, w / 2, 2.4, '#4f463b');
  }
  function flag(g, x, y, h, col, trim, t) {
    seg(g, [x, y], [x, y - h], '#3b2a1b', 1.6);
    var wv = Math.sin(t || 0) * 1.5, top = y - h, w = 15;
    fillP(g, [[x, top], [x + w, top + 4 + wv], [x + w - 2, top + 7 + wv], [x, top + 12]], col);
    fillP(g, [[x, top + 1], [x + w * 0.5, top + 3 + wv * 0.5], [x + w * 0.5, top + 5 + wv * 0.5], [x, top + 4]], trim);
  }

  // Geometria bryły: podstawa (dolna, prawa, górna, lewa) w punkcie (gx,gy) i wysokość Hh.
  function geo(gx, gy, fw, fh, Hh) {
    var G = { Lb: [gx - fw, gy], Bb: [gx, gy + fh], Rb: [gx + fw, gy], Tb: [gx, gy - fh] };
    G.Lt = [G.Lb[0], G.Lb[1] - Hh]; G.Bt = [G.Bb[0], G.Bb[1] - Hh];
    G.Rt = [G.Rb[0], G.Rb[1] - Hh]; G.Tt = [G.Tb[0], G.Tb[1] - Hh];
    G.L = [G.Lb, G.Bb, G.Bt, G.Lt];   // ściana widoczna z lewej-dolnej strony (jaśniejsza)
    G.R = [G.Bb, G.Rb, G.Rt, G.Bt];   // ściana widoczna z prawej-dolnej strony (ciemniejsza)
    return G;
  }
  function walls(g, G, col) {
    fillP(g, G.L, vgrad(g, G.Lt[1], G.Lb[1], C(col, 1.1), C(col, 0.86)));
    fillP(g, G.R, vgrad(g, G.Rt[1], G.Rb[1], C(col, 0.9), C(col, 0.66)));
    strokeP(g, G.L, OUT, 1.1); strokeP(g, G.R, OUT, 1.1);
  }
  // Dach czterospadowy (namiotowy) nad górną krawędzią bryły. Zwraca szczyt.
  function roofHip(g, gx, yT, fw, fh, rise, col, trim) {
    var Lt = [gx - fw, yT], Rt = [gx + fw, yT], Tt = [gx, yT - fh], Bt = [gx, yT + fh], ap = [gx, yT - rise];
    fillP(g, [Lt, Tt, ap], C(col, 0.8)); strokeP(g, [Lt, Tt, ap], OUT, 1);
    fillP(g, [Tt, Rt, ap], C(col, 0.64)); strokeP(g, [Tt, Rt, ap], OUT, 1);
    fillP(g, [Rt, Bt, ap], C(col, 0.86)); strokeP(g, [Rt, Bt, ap], OUT, 1);
    fillP(g, [Bt, Lt, ap], C(col, 1.1)); strokeP(g, [Bt, Lt, ap], OUT, 1);
    for (var k = 1; k < 4; k++) {
      var t = k / 4;
      seg(g, lp(Lt, ap, t), lp(Bt, ap, t), C(col, 0.6, 0.45), 1);
      seg(g, lp(Rt, ap, t), lp(Bt, ap, t), C(col, 0.6, 0.45), 1);
    }
    seg(g, Lt, Bt, trim, 3); seg(g, Bt, Rt, trim, 3);
    return ap;
  }
  // Dach dwuspadowy z kalenicą. Jego przednia połać jest jaśniejsza.
  function roofGable(g, gx, yT, fw, fh, rise, col, trim) {
    var Lt = [gx - fw, yT], Rt = [gx + fw, yT], Tt = [gx, yT - fh], Bt = [gx, yT + fh];
    var A1 = [(Lt[0] + Tt[0]) / 2, (Lt[1] + Tt[1]) / 2 - rise];
    var B1 = [(Bt[0] + Rt[0]) / 2, (Bt[1] + Rt[1]) / 2 - rise];
    fillP(g, [A1, Tt, Rt, B1], C(col, 0.74)); strokeP(g, [A1, Tt, Rt, B1], OUT, 1);
    fillP(g, [A1, Lt, Bt, B1], C(col, 1.08)); strokeP(g, [A1, Lt, Bt, B1], OUT, 1);
    for (var k = 1; k < 5; k++) {
      var t = k / 5;
      seg(g, lp(Lt, A1, t), lp(Bt, B1, t), C(col, 0.6, 0.4), 1);
      seg(g, lp(Tt, A1, t), lp(Rt, B1, t), C(col, 0.6, 0.4), 1);
    }
    seg(g, A1, B1, trim, 2.4);
    seg(g, Lt, Bt, trim, 3);
  }
  function openQ(g, q, s, w, h) {
    rectQ(g, q, s - w / 2, s + w / 2, 0, h, '#2a1a0c');
    ell(g, qp(q, s, h * 0.3)[0], qp(q, s, h * 0.3)[1], w * 14, 3.2, '#e0c060');
  }
  // Punkt na ziemi w rombie footprintu: u,v od 0 do 1 (0,0 = tylne naroże).
  function gpt(X, u, v) { return [X.gx + X.fw * (u - v), X.gy + X.fh * (u + v - 1)]; }
  function wagon(g, x, y, sc) {
    var w = 22 * sc, h = 12 * sc;
    fillP(g, [[x - w / 2, y - h], [x + w / 2, y - h], [x + w / 2, y], [x - w / 2, y]], vgrad(g, y - h, y, '#8a6236', '#5a3c20'));
    strokeP(g, [[x - w / 2, y - h], [x + w / 2, y - h], [x + w / 2, y], [x - w / 2, y]], OUT, 1);
    ell(g, x, y - h, w / 2 + 2, 6 * sc, '#ece0bf'); ellS(g, x, y - h, w / 2 + 2, 6 * sc, OUT, 1);
    ell(g, x - w / 2 + 2, y + 1, 5 * sc, 3.2 * sc, '#2a1d12');
    ell(g, x + w / 2 - 2, y + 1, 5 * sc, 3.2 * sc, '#2a1d12');
  }

  // ---------- budynki ----------
  var SPEC = {
    hall: { Hh: 84, rise: 40 }, house: { Hh: 40, rise: 24 }, lumber: { Hh: 42, rise: 24 },
    farm: { Hh: 44, rise: 26 }, barracks: { Hh: 64, rise: 30 }, stable: { Hh: 52, rise: 26 },
    workshop: { Hh: 60, rise: 30 }, forge: { Hh: 62, rise: 28 }, tower: { Hh: 112, rise: 26 }, tabor: { Hh: 46, rise: 4 }
  };
  function dims(type) {
    var s = R.BUILDINGS[type].size, fw = s * HW, fh = s * HH, sp = SPEC[type];
    var W = Math.ceil(2 * fw + 40), H = Math.ceil(sp.Hh + sp.rise + 2 * fh + 40);
    var gx = W / 2, gy = H - fh - 6;
    return { s: s, fw: fw, fh: fh, Hh: sp.Hh, rise: sp.rise, W: W, H: H, gx: gx, gy: gy, top: sp.Hh + sp.rise + 10 };
  }

  var PAINT = {};
  PAINT.hall = function (X) {
    var g = X.g, yT = X.gy - X.Hh;
    var base = geo(X.gx, X.gy, X.fw, X.fh, 12);
    walls(g, base, STONE);
    var Wl = geo(X.gx, X.gy - 12, X.fw * 0.9, X.fh * 0.9, X.Hh - 12);
    walls(g, Wl, PLASTER);
    posts(g, Wl.L, 4, WOOD_D, 2.6); posts(g, Wl.R, 3, WOOD_D, 2.6);
    courses(g, Wl.L, 3, WOOD_D, 1.6); courses(g, Wl.R, 3, WOOD_D, 1.6);
    windowQ(g, Wl.L, 0.2, 0.62, 0.12, 0.22); windowQ(g, Wl.L, 0.8, 0.62, 0.12, 0.22);
    windowQ(g, Wl.R, 0.25, 0.62, 0.12, 0.22); windowQ(g, Wl.R, 0.75, 0.62, 0.12, 0.22);
    doorQ(g, Wl.L, 0.5, 0.2, 0.42);
    var ap = roofHip(g, X.gx, yT, X.fw * 1.08, X.fh * 1.08, X.rise, X.pc, X.tc);
    flag(g, ap[0], ap[1] + 4, 34, X.pc, X.tc, 0.6);
  };
  PAINT.house = function (X) {
    var g = X.g, yT = X.gy - X.Hh, W = geo(X.gx, X.gy, X.fw, X.fh, X.Hh);
    chimney(g, X.gx + X.fw * 0.45, yT - X.fh * 0.5, 9, 22);
    walls(g, W, '#8c6038');
    courses(g, W.L, 8, '#5a3b20', 1); courses(g, W.R, 8, '#5a3b20', 1);
    posts(g, W.L, 2, WOOD_D, 2); posts(g, W.R, 2, WOOD_D, 2);
    doorQ(g, W.L, 0.5, 0.26, 0.5);
    windowQ(g, W.R, 0.6, 0.55, 0.22, 0.26);
    roofGable(g, X.gx, yT, X.fw * 1.1, X.fh * 1.1, X.rise, STRAW, X.tc);
  };
  PAINT.lumber = function (X) {
    var g = X.g, yT = X.gy - X.Hh, W = geo(X.gx, X.gy, X.fw, X.fh, X.Hh);
    walls(g, W, '#7b5530');
    courses(g, W.L, 5, '#4e3218', 1.2); courses(g, W.R, 5, '#4e3218', 1.2);
    // piła tarczowa na prawej ścianie
    var sp = qp(W.R, 0.5, 0.55);
    ell(g, sp[0], sp[1], 9, 9, '#b8c0c8'); ellS(g, sp[0], sp[1], 9, 9, '#5a5a5a', 2);
    ell(g, sp[0], sp[1], 2, 2, WOOD_D);
    // stos kłód przed budynkiem
    var lp0 = gpt(X, 0.9, 0.9);
    for (var k = 0; k < 3; k++) {
      ell(g, lp0[0] + k * 7 - 7, lp0[1] - 4 - k * 4, 6.5, 4.2, '#9a6c3e');
      ell(g, lp0[0] + k * 7 - 7 + 1.4, lp0[1] - 4 - k * 4, 2.6, 2.4, '#d8b07a');
    }
    roofGable(g, X.gx, yT, X.fw * 1.06, X.fh * 1.06, X.rise, '#5b4330', X.tc);
  };
  PAINT.farm = function (X) {
    var g = X.g, yT = X.gy - X.Hh, W = geo(X.gx, X.gy, X.fw, X.fh, X.Hh);
    walls(g, W, '#a86a3c');
    courses(g, W.L, 6, '#7a4a26', 1); courses(g, W.R, 6, '#7a4a26', 1);
    doorQ(g, W.L, 0.5, 0.3, 0.5);
    roofGable(g, X.gx, yT, X.fw * 1.08, X.fh * 1.08, X.rise, '#8f5a34', X.tc);
    // stóg siana z boku
    var hp = gpt(X, 0.95, 0.35);
    ell(g, hp[0], hp[1] - 6, 12, 9, '#d9b45a'); ellS(g, hp[0], hp[1] - 6, 12, 9, '#8a6a2a', 1);
    seg(g, [hp[0] - 6, hp[1] - 9], [hp[0] + 6, hp[1] - 3], '#9c7a32', 1);
  };
  PAINT.barracks = function (X) {
    var g = X.g, yT = X.gy - X.Hh, W = geo(X.gx, X.gy, X.fw, X.fh, X.Hh);
    walls(g, W, '#d9cfb2');
    posts(g, W.L, 4, WOOD_D, 2.2); posts(g, W.R, 3, WOOD_D, 2.2);
    courses(g, W.L, 3, WOOD_D, 1.2); courses(g, W.R, 3, WOOD_D, 1.2);
    windowQ(g, W.L, 0.2, 0.6, 0.14, 0.2); windowQ(g, W.L, 0.8, 0.6, 0.14, 0.2);
    windowQ(g, W.R, 0.35, 0.6, 0.14, 0.2); windowQ(g, W.R, 0.7, 0.6, 0.14, 0.2);
    doorQ(g, W.L, 0.5, 0.22, 0.46);
    roofGable(g, X.gx, yT, X.fw * 1.06, X.fh * 1.06, X.rise, X.pc, X.tc);
    flag(g, W.Bt[0] - 4, W.Bt[1] - X.rise * 0.2, 30, X.pc, X.tc, 0.4);
  };
  PAINT.stable = function (X) {
    var g = X.g, yT = X.gy - X.Hh, W = geo(X.gx, X.gy, X.fw, X.fh, X.Hh);
    walls(g, W, '#7a5232');
    courses(g, W.L, 6, '#4b2f18', 1); courses(g, W.R, 6, '#4b2f18', 1);
    posts(g, W.L, 3, '#4b2f18', 2); posts(g, W.R, 3, '#4b2f18', 2);
    openQ(g, W.L, 0.28, 0.22, 0.46);
    openQ(g, W.L, 0.72, 0.22, 0.46);
    roofGable(g, X.gx, yT, X.fw * 1.06, X.fh * 1.06, X.rise, '#b89a4c', X.tc);
    var b1 = gpt(X, 1.05, 0.5), b2 = gpt(X, 0.5, 1.05);
    ell(g, b1[0], b1[1] + 2, 6, 4, '#e0c060'); ellS(g, b1[0], b1[1] + 2, 6, 4, '#8a6a2a', 1);
    ell(g, b2[0], b2[1] + 2, 6, 4, '#e0c060'); ellS(g, b2[0], b2[1] + 2, 6, 4, '#8a6a2a', 1);
  };
  PAINT.workshop = function (X) {
    var g = X.g, yT = X.gy - X.Hh, W = geo(X.gx, X.gy, X.fw, X.fh, X.Hh);
    chimney(g, X.gx + X.fw * 0.4, yT - X.fh * 0.4, 10, 26);
    walls(g, W, STONE);
    courses(g, W.L, 4, '#5e5950', 1); courses(g, W.R, 4, '#5e5950', 1);
    posts(g, W.L, 3, '#5e5950', 1); posts(g, W.R, 3, '#5e5950', 1);
    windowQ(g, W.L, 0.25, 0.6, 0.16, 0.22, '#ffb860'); windowQ(g, W.L, 0.75, 0.6, 0.16, 0.22, '#ffb860');
    // koło wodne na prawej ścianie
    var wc = qp(W.R, 0.5, 0.42);
    ellS(g, wc[0], wc[1], 11, 11, '#5a3a1d', 3);
    for (var k = 0; k < 4; k++) {
      var an = k * Math.PI / 4;
      seg(g, [wc[0] - Math.cos(an) * 10, wc[1] - Math.sin(an) * 10], [wc[0] + Math.cos(an) * 10, wc[1] + Math.sin(an) * 10], '#5a3a1d', 1.4);
    }
    roofGable(g, X.gx, yT, X.fw * 1.06, X.fh * 1.06, X.rise, '#4f4a44', X.tc);
  };
  PAINT.forge = function (X) {
    var g = X.g, yT = X.gy - X.Hh, W = geo(X.gx, X.gy, X.fw, X.fh, X.Hh);
    var cx = X.gx + X.fw * 0.42, cy = yT - X.fh * 0.45;
    chimney(g, cx, cy, 12, 52);
    walls(g, W, '#5f5a52');
    courses(g, W.L, 3, '#3d3a36', 1.2); courses(g, W.R, 3, '#3d3a36', 1.2);
    // palenisko z poświatą
    rectQ(g, W.L, 0.36, 0.64, 0.12, 0.44, '#2b1a0c');
    var fc = qp(W.L, 0.5, 0.28);
    ell(g, fc[0], fc[1], 14, 9, 'rgba(255,140,50,0.55)');
    ell(g, fc[0], fc[1], 8, 5, '#ffb050');
    ell(g, fc[0], fc[1] + 1, 4, 2.5, '#ffe49a');
    // dym znad komina
    ell(g, cx + 2, cy - 60, 9, 7, 'rgba(200,200,200,0.4)');
    ell(g, cx + 9, cy - 74, 12, 9, 'rgba(200,200,200,0.24)');
    roofHip(g, X.gx, yT, X.fw * 1.06, X.fh * 1.06, X.rise, '#3d3a36', X.tc);
  };
  PAINT.tower = function (X) {
    var g = X.g, yT = X.gy - X.Hh, W = geo(X.gx, X.gy, X.fw * 0.85, X.fh * 0.85, X.Hh);
    walls(g, W, STONE);
    courses(g, W.L, 5, '#6e675c', 1); courses(g, W.R, 5, '#6e675c', 1);
    posts(g, W.L, 2, '#6e675c', 1.2); posts(g, W.R, 2, '#6e675c', 1.2);
    rectQ(g, W.L, 0.46, 0.54, 0.56, 0.7, '#1f1812');
    rectQ(g, W.R, 0.46, 0.54, 0.56, 0.7, '#1f1812');
    // blanki na szczycie
    for (var k = 0; k < 5; k += 2) {
      rectQ(g, W.L, k / 5, (k + 1) / 5, 1, 1.14, STONE);
      rectQ(g, W.R, k / 5, (k + 1) / 5, 1, 1.14, STONE);
    }
    fillP(g, [W.Lt, W.Tt, W.Rt, W.Bt], '#6c655a');
    strokeP(g, [W.Lt, W.Tt, W.Rt, W.Bt], OUT, 1);
    flag(g, X.gx, yT - X.fh * 0.4, 40, X.pc, X.tc, 0.9);
  };
  PAINT.tabor = function (X) {
    var g = X.g;
    wagon(g, gpt(X, 0.22, 0.42)[0], gpt(X, 0.22, 0.42)[1], 0.9);
    wagon(g, gpt(X, 0.72, 0.28)[0], gpt(X, 0.72, 0.28)[1], 1.0);
    wagon(g, gpt(X, 0.5, 0.78)[0], gpt(X, 0.5, 0.78)[1], 0.95);
    flag(g, X.gx, X.gy - 52, 46, X.pc, X.tc, 0.2);
  };

  A.building = function (type, fid) {
    var key = type + '|' + fid;
    if (cache.bld[key]) return cache.bld[key];
    var D = dims(type), cv = mk(D.W, D.H), g = cv.getContext('2d');
    var F = R.FACTIONS[fid] || R.FACTIONS.rz;
    var X = { g: g, gx: D.gx, gy: D.gy, fw: D.fw, fh: D.fh, Hh: D.Hh, rise: D.rise, pc: F.color, tc: F.trim };
    ell(g, D.gx + 4, D.gy + 3, D.fw * 1.02, D.fh * 1.02, SHADE);
    PAINT[type](X);
    cache.bld[key] = { c: cv, ax: D.gx, ay: D.gy, top: D.top, w: D.W, h: D.H };
    return cache.bld[key];
  };
  // Rusztowanie w tym samym wymiarze co budynek (widoczne podczas budowy).
  A.scaffold = function (type) {
    if (cache.scaf[type]) return cache.scaf[type];
    var D = dims(type), cv = mk(D.W, D.H), g = cv.getContext('2d');
    var W = geo(D.gx, D.gy, D.fw, D.fh, D.Hh);
    fillP(g, W.L, 'rgba(150,112,64,0.3)'); fillP(g, W.R, 'rgba(110,80,44,0.34)');
    courses(g, W.L, 5, WOOD, 2); courses(g, W.R, 5, WOOD, 2);
    seg(g, W.Lb, W.Lt, WOOD, 3); seg(g, W.Bb, W.Bt, WOOD, 3); seg(g, W.Rb, W.Rt, WOOD, 3);
    seg(g, W.Lt, W.Bt, WOOD_D, 1.4); seg(g, W.Bt, W.Rt, WOOD_D, 1.4);
    cache.scaf[type] = { c: cv, ax: D.gx, ay: D.gy, top: D.top, w: D.W, h: D.H };
    return cache.scaf[type];
  };

  // ---------- jednostki ----------
  function headgear(g, d, pal, cx) {
    if (d.plume) {                           // gwardia szwedzka: pióro na hełmie
      fillP(g, [[cx - 6, 16], [cx + 6, 16], [cx + 5, 12], [cx - 5, 12]], STEEL);
      fillP(g, [[cx - 1, 13], [cx + 4, 0], [cx + 8, 2], [cx + 3, 13]], pal.trim);
      return;
    }
    if (d.role === 'worker') {               // słomiany kapelusz z opaską w kolorze frakcji
      ell(g, cx, 15, 9, 2.6, '#d8b75c');
      ell(g, cx, 13.4, 5, 3.2, '#c9a24a');
      seg(g, [cx - 5, 14.8], [cx + 5, 14.8], pal.coat, 1.6);
      return;
    }
    if (d.role === 'ranged') {               // szerokie rondo muszkietera
      ell(g, cx, 16, 9.5, 2.4, pal.hat);
      fillP(g, [[cx - 4.5, 16], [cx + 4.5, 16], [cx + 3.5, 10], [cx - 3.5, 10]], pal.hat);
      return;
    }
    if (d.faction === 'kozacy') {            // wysoka czapka kozacka
      fillP(g, [[cx - 6, 18], [cx + 6, 18], [cx + 5, 11], [cx - 5, 11]], '#2b2420');
      ell(g, cx, 11, 6, 2, '#3b312a');
      return;
    }
    if (d.faction === 'moskwa') {            // futrzana czapka
      ell(g, cx, 14, 7.5, 6, '#e7e0cf');
      seg(g, [cx - 7, 16], [cx + 7, 16], '#b8ae98', 1.6);
      return;
    }
    ell(g, cx, 16.5, 6.4, 3.8, STEEL);       // hełm
    seg(g, [cx - 6, 16.5], [cx + 6, 16.5], pal.coat, 1.6);
  }
  function weapon(g, d, pal, cx) {
    if (d.role === 'worker') {               // siekiera
      seg(g, [cx + 11, 42], [cx + 18, 18], WOOD, 2);
      fillP(g, [[cx + 16, 20], [cx + 23, 16], [cx + 24, 23], [cx + 18, 26]], STEEL);
      return;
    }
    if (d.role === 'ranged') {               // muszkiet z pasem nabojów
      seg(g, [cx - 6, 42], [cx + 18, 32], WOOD_D, 3);
      seg(g, [cx + 2, 39], [cx + 22, 31], '#2a2a2a', 1.6);
      seg(g, [cx - 8, 27], [cx + 7, 44], pal.trim, 1.6);
      return;
    }
    if (d.role === 'infantry') {
      if (d.faction === 'kozacy' && !d.elite) { seg(g, [cx + 10, 38], [cx + 19, 25], STEEL, 2); return; }   // szabla
      if (d.elite) {                         // halabarda gwardii
        seg(g, [cx + 11, 60], [cx + 15, 4], WOOD, 2);
        fillP(g, [[cx + 15, 6], [cx + 22, 8], [cx + 19, 16], [cx + 15, 14]], STEEL);
        return;
      }
      seg(g, [cx + 11, 60], [cx + 19, 4], WOOD, 2);     // pika
      fillP(g, [[cx + 17, 7], [cx + 19, 0], [cx + 21, 7]], STEEL);
    }
  }
  function paintFoot(g, d, pal, frame) {
    var cx = 32, sw = frame ? 3.2 : -3.2;
    ell(g, cx, 60.5, 8.5, 2.6, SHADE);
    seg(g, [cx - 3, 46], [cx - 3 - sw, 59], '#2b2118', 3.6);
    seg(g, [cx + 3, 46], [cx + 3 + sw, 59], '#2b2118', 3.6);
    ell(g, cx - 3 - sw, 60, 2.8, 1.6, '#1a130c');
    ell(g, cx + 3 + sw, 60, 2.8, 1.6, '#1a130c');
    var torso = [[cx - 8.5, 27], [cx + 8.5, 27], [cx + 10.5, 47], [cx - 10.5, 47]];
    fillP(g, torso, vgrad(g, 27, 47, C(pal.coat, 1.12), C(pal.coat, 0.8)));
    strokeP(g, torso, OUT, 1);
    fillP(g, [[cx - 10.4, 38], [cx + 10.4, 38], [cx + 10.4, 41], [cx - 10.4, 41]], pal.trim);
    seg(g, [cx - 7, 30], [cx - 12, 41], C(pal.coat, 0.92), 3.8);
    ell(g, cx, 20, 5, 5.6, SKIN);
    headgear(g, d, pal, cx);
    weapon(g, d, pal, cx);
    seg(g, [cx + 7, 30], [cx + 12, 40], C(pal.coat, 0.92), 3.8);
  }
  function paintHorse(g, d, pal, frame) {
    var sw = frame ? 4 : -4, hc = pal.horse, hd = pal.horseD;
    ell(g, 46, 73, 27, 3.8, SHADE);
    seg(g, [33, 60], [33 + sw, 73], hd, 4); seg(g, [42, 60], [42 - sw, 73], hd, 4);
    seg(g, [55, 60], [55 - sw, 73], hd, 4); seg(g, [63, 60], [63 + sw, 73], hd, 4);
    seg(g, [22, 50], [11, 62], hd, 3.2);                       // ogon
    ell(g, 46, 55, 24, 10.5, hc);
    fillP(g, [[60, 50], [70, 30], [77, 31], [67, 56]], hc);
    ell(g, 78, 30, 6.5, 4.6, hc, -0.3);
    seg(g, [61, 46], [72, 24], hd, 3);                         // grzywa
    fillP(g, [[38, 44], [54, 44], [54, 50], [38, 50]], '#3a2a1a');   // siodło
    if (d.wings) {                                             // skrzydła husarii: wachlarz za jeźdźcem
      for (var i = 0; i < 5; i++) {
        var th = -2.75 + i * 0.3, wx = 40 + Math.cos(th) * 10, wy = 32 + Math.sin(th) * 10;
        ell(g, wx, wy, 11, 3.4, '#f1ede2', th);
        ellS(g, wx, wy, 11, 3.4, '#b8b09a', 0.8);
      }
    }
    fillP(g, [[41, 27], [52, 27], [53, 44], [40, 44]], pal.coat);   // jeździec
    strokeP(g, [[41, 27], [52, 27], [53, 44], [40, 44]], OUT, 1);
    fillP(g, [[40, 40], [53, 40], [53, 43], [40, 43]], pal.trim);
    ell(g, 47, 18, 4.8, 5.2, SKIN);
    if (d.faction === 'rz') {                                 // kołpak z futrzanym rondem
      fillP(g, [[41, 14], [53, 14], [50, 6], [44, 6]], pal.coat);
      ell(g, 47, 14, 6, 2.2, '#2b2118');
    } else if (d.faction === 'kozacy') {
      ell(g, 47, 13, 6, 4, '#2b2420');
    } else if (d.faction === 'szwedzi') {
      fillP(g, [[40, 13], [54, 13], [47, 4]], '#1c1c1c');
    } else {
      ell(g, 47, 13, 6.5, 4.5, '#e7e0cf');
    }
    if (d.elite && d.faction === 'rz') {                      // husarska lanca z proporcem
      seg(g, [52, 36], [84, 4], WOOD, 2);
      fillP(g, [[84, 4], [93, 6], [84, 10]], pal.trim);
    } else {
      seg(g, [51, 33], [63, 19], STEEL, 2);                   // szabla
    }
  }
  function paintArt(g, pal, frame) {
    var wv = frame ? 1 : -1;
    ell(g, 48, 66, 32, 5, SHADE);
    fillP(g, [[24, 46], [72, 46], [68, 52], [28, 52]], '#5b3a22');   // lafeta
    strokeP(g, [[24, 46], [72, 46], [68, 52], [28, 52]], OUT, 1);
    g.save(); g.translate(52, 40); g.rotate(-0.35);
    fillP(g, [[-22, -5], [22, -5], [22, 5], [-22, 5]], '#3c3c40');   // lufa
    fillP(g, [[-22, -5], [22, -5], [22, -2], [-22, -2]], '#6a6a70');
    ell(g, 22, 0, 3, 5.4, '#2a2a2a');
    g.restore();
    [30, 66].forEach(function (x) {                            // koła
      ell(g, x, 56, 11, 11, '#3a2a1a');
      ell(g, x, 56, 7, 7, '#6b4a2a');
      ellS(g, x, 56, 11, 11, OUT, 1.2);
      seg(g, [x - 7, 56], [x + 7, 56], '#3a2a1a', 1.5);
      seg(g, [x, 49], [x, 63], '#3a2a1a', 1.5);
    });
    // obsługa: dwóch strzelców w płaszczach frakcji
    [16, 80].forEach(function (x) {
      ell(g, x, 40, 3.8, 4.4, SKIN);
      fillP(g, [[x - 4.5, 45], [x + 4.5, 45], [x + 5, 58], [x - 5, 58]], pal.coat);
      seg(g, [x - 3, 58], [x - 3 + wv, 64], '#2b2118', 3);
      seg(g, [x + 3, 58], [x + 3 - wv, 64], '#2b2118', 3);
    });
  }

  A.unit = function (defId, frame) {
    var key = defId + '|' + (frame ? 1 : 0);
    if (cache.unit[key]) return cache.unit[key];
    var d = R.UNIT[defId], pal = PAL[d.faction] || PAL.rz, cv, g, out;
    if (d.role === 'cavalry') {
      cv = mk(96, 80); g = cv.getContext('2d'); paintHorse(g, d, pal, frame);
      out = { c: cv, ax: 46, ay: 74, top: 70, w: 96, h: 80 };
    } else if (d.role === 'artillery') {
      cv = mk(96, 72); g = cv.getContext('2d'); paintArt(g, pal, frame);
      out = { c: cv, ax: 48, ay: 64, top: 40, w: 96, h: 72 };
    } else {
      cv = mk(64, 64); g = cv.getContext('2d'); paintFoot(g, d, pal, frame);
      out = { c: cv, ax: 32, ay: 60, top: 52, w: 64, h: 64 };
    }
    cache.unit[key] = out;
    return out;
  };

  // ---------- drzewa i złoża ----------
  A.tree = function (v) {
    if (cache.tree[v]) return cache.tree[v];
    var cv = mk(72, 96), g = cv.getContext('2d');
    ell(g, 36, 92, 18, 5, 'rgba(15,20,8,0.35)');
    fillP(g, [[33, 62], [39, 62], [40, 92], [32, 92]], vgrad(g, 62, 92, '#7a5230', '#4a2e17'));
    if (v === 1) {                           // świerk
      [[4, 44, 20, '#25591f'], [20, 62, 26, '#2f6b2a'], [38, 78, 30, '#3a7d33']].forEach(function (t) {
        fillP(g, [[36, t[0]], [36 + t[2], t[1]], [36 - t[2], t[1]]], t[3]);
        fillP(g, [[36, t[0]], [36 - t[2], t[1]], [36 - t[2] * 0.2, t[1]]], C(t[3], 1.25, 0.6));
        strokeP(g, [[36, t[0]], [36 + t[2], t[1]], [36 - t[2], t[1]]], OUT, 1);
      });
    } else if (v === 2) {                    // brzoza
      fillP(g, [[33, 60], [39, 60], [40, 92], [32, 92]], '#e8e0cc');
      seg(g, [35, 70], [36, 74], '#3a3024', 1.2); seg(g, [37, 84], [38, 88], '#3a3024', 1.2);
      [[36, 36, 18], [24, 48, 13], [48, 48, 13], [36, 22, 13]].forEach(function (b) { ell(g, b[0], b[1], b[2], b[2] * 0.9, '#5c9a3a'); });
      [[32, 30, 9], [44, 44, 8]].forEach(function (b) { ell(g, b[0], b[1], b[2], b[2] * 0.8, '#7aac4c', 0); });
    } else {                                 // liściasty
      [[36, 38, 20], [22, 50, 14], [50, 50, 14], [36, 26, 15], [30, 64, 10], [44, 64, 10]].forEach(function (b) {
        ell(g, b[0], b[1], b[2], b[2] * 0.92, '#245a22');
      });
      [[33, 34, 15], [20, 46, 10], [47, 46, 10], [33, 22, 10], [28, 60, 7], [41, 60, 7]].forEach(function (b) {
        ell(g, b[0], b[1], b[2], b[2] * 0.9, '#3f8a36');
      });
      ell(g, 28, 22, 6, 4.5, 'rgba(120,190,90,0.7)');
      ell(g, 16, 42, 4, 3, 'rgba(120,190,90,0.6)');
    }
    cache.tree[v] = { c: cv, ax: 36, ay: 92, top: 88, w: 72, h: 96 };
    return cache.tree[v];
  };
  A.mine = function () {
    if (cache.mine) return cache.mine;
    var cv = mk(110, 86), g = cv.getContext('2d');
    ell(g, 55, 80, 44, 9, SHADE);
    ell(g, 36, 60, 20, 15, '#6e6356'); ell(g, 62, 58, 22, 17, '#5d5345'); ell(g, 48, 46, 16, 12, '#7d7266');
    ell(g, 40, 52, 8, 4, '#9a8f7e'); ell(g, 64, 50, 9, 4, '#8c8172');
    var rng = rnd(991), i;
    for (i = 0; i < 9; i++) {
      var nx = 30 + rng() * 52, ny = 52 + rng() * 22;
      ell(g, nx, ny, 3 + rng() * 1.4, 2 + rng() * 0.9, '#f2c94c');
      ell(g, nx - 0.8, ny - 0.8, 1.2, 0.8, '#fff3b0');
    }
    seg(g, [24, 74], [30, 46], WOOD_D, 3);                   // podpora
    seg(g, [30, 46], [40, 44], WOOD_D, 3);
    cache.mine = { c: cv, ax: 55, ay: 80, top: 50, w: 110, h: 86 };
    return cache.mine;
  };

  // ---------- teren ----------
  function vnoise(x, y, seed) {
    var x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    var a = R.hash(x0, y0, seed), b = R.hash(x0 + 1, y0, seed), c = R.hash(x0, y0 + 1, seed), d = R.hash(x0 + 1, y0 + 1, seed);
    var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
  }
  function prioOf(t) { return t === R.TERRAIN.WATER ? 3 : (t === R.TERRAIN.ROCK ? 2 : (t === R.TERRAIN.DIRT ? 1 : 0)); }
  function pick(list, r) { return list[Math.floor(r() * list.length)]; }

  A.terrain = function (map) {
    var w = map.w, h = map.h, Wc = (w + h) * HW, Hc = (w + h) * HH + HH;
    var cv = mk(Wc, Hc), g = cv.getContext('2d');
    var ox = h * HW;                          // kanwa x dla izometrii (0,0)
    function tAt(i, j) { return (i < 0 || j < 0 || i >= w || j >= h) ? -1 : map.terrain[j * w + i]; }

    function paintCell(i, j) {
      var t = tAt(i, j), ax = ox + (i - j) * HW, ay = (i + j) * HH;
      var P = function (u, v) { return [ax + HW * (u - v), ay + HH * (u + v)]; };
      var E = function (e, s, d) { return e === 0 ? P(s, d) : (e === 1 ? P(1 - d, s) : (e === 2 ? P(s, 1 - d) : P(d, s))); };
      var r = rnd(((i + 7) * 2654435761) ^ ((j + 3) * 40503) ^ 0x9e3779b9);
      var field = t === R.TERRAIN.GRASS && vnoise(i / 6, j / 6, 77) > 0.74;
      g.save();
      poly(g, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)]); g.clip();
      if (t === R.TERRAIN.WATER) waterCell(g, P, r, ax, ay);
      else if (t === R.TERRAIN.ROCK) rockCell(g, P, r, ax, ay);
      else if (t === R.TERRAIN.DIRT) dirtCell(g, P, r, ax, ay);
      else grassCell(g, P, r, ax, ay, field);
      // Przejścia między rodzajami terenu: niższy priorytet dostaje pas z sąsiada, a woda pianę.
      var nb = [tAt(i, j - 1), tAt(i + 1, j), tAt(i, j + 1), tAt(i - 1, j)];
      for (var e = 0; e < 4; e++) {
        var n = nb[e];
        if (n < 0 || t < 0) continue;
        if (prioOf(n) > prioOf(t)) edgeBand(g, E, e, r, pick(TPAL[n === R.TERRAIN.WATER ? 'water' : (n === R.TERRAIN.ROCK ? 'rock' : (n === R.TERRAIN.DIRT ? 'dirt' : 'grass'))], r));
        else if (t === R.TERRAIN.WATER && n !== R.TERRAIN.WATER) foam(g, E, e);
      }
      g.restore();
    }

    for (var sum = 0; sum <= w + h - 2; sum++) {
      for (var i = Math.max(0, sum - (h - 1)); i <= Math.min(w - 1, sum); i++) paintCell(i, sum - i);
    }
    return { cv: cv, ox: ox, oy: 0 };
  };
  function grassCell(g, P, r, ax, ay, field) {
    var base = pick(TPAL.grass, r);
    g.fillStyle = base; g.fillRect(ax - HW, ay, HW * 2, HH * 2);
    g.fillStyle = vgrad(g, ay, ay + HH * 2, 'rgba(255,255,220,0.12)', 'rgba(0,10,20,0.14)');
    g.fillRect(ax - HW, ay, HW * 2, HH * 2);
    if (field) {                              // pole uprawne (wizualne)
      g.fillStyle = 'rgba(139,107,63,0.42)'; g.fillRect(ax - HW, ay, HW * 2, HH * 2);
      for (var k = 1; k < 6; k++) {
        var v = k / 6;
        seg(g, P(0, v), P(1, v), C('#4e361c', 1, 0.45), 1.6);
        seg(g, P(0, v + 0.04), P(1, v + 0.04), C('#c2a06a', 1, 0.35), 1);
      }
    }
    for (var n = 0; n < 20; n++) {            // źdźbła trawy
      var p = P(r(), r()), dx = (r() - 0.5) * 3, dy = -2 - r() * 3;
      seg(g, p, [p[0] + dx, p[1] + dy], r() < 0.5 ? C(base, 0.72, 0.55) : C(base, 1.32, 0.5), 1);
    }
    for (var q = 0; q < 2; q++) { var tp = P(r(), r()); ell(g, tp[0], tp[1], 2.2, 1.1, C(base, 0.6, 0.5)); }
    if (r() < 0.1) {
      var fp = P(r(), r());
      ell(g, fp[0], fp[1], 1.3, 1, pick(['#f5e6a0', '#ffffff', '#e8a0c0', '#f0d060'], r));
    }
  }
  function dirtCell(g, P, r, ax, ay) {
    g.fillStyle = pick(TPAL.dirt, r); g.fillRect(ax - HW, ay, HW * 2, HH * 2);
    g.fillStyle = vgrad(g, ay, ay + HH * 2, 'rgba(255,240,200,0.12)', 'rgba(40,20,0,0.14)');
    g.fillRect(ax - HW, ay, HW * 2, HH * 2);
    for (var k = 0; k < 9; k++) {
      var p = P(r(), r());
      ell(g, p[0], p[1], 1 + r() * 1.3, 0.7 + r() * 0.6, r() < 0.5 ? '#675033' : '#cdb284');
    }
    if (r() < 0.6) { seg(g, P(0, 0.3), P(1, 0.3), 'rgba(122,91,53,0.5)', 1.4); seg(g, P(0, 0.7), P(1, 0.7), 'rgba(122,91,53,0.5)', 1.4); }
    else { seg(g, P(0.3, 0), P(0.3, 1), 'rgba(122,91,53,0.5)', 1.4); seg(g, P(0.7, 0), P(0.7, 1), 'rgba(122,91,53,0.5)', 1.4); }
  }
  function waterCell(g, P, r, ax, ay) {
    g.fillStyle = pick(TPAL.water, r); g.fillRect(ax - HW, ay, HW * 2, HH * 2);
    g.fillStyle = vgrad(g, ay, ay + HH * 2, 'rgba(180,230,255,0.22)', 'rgba(0,30,60,0.2)');
    g.fillRect(ax - HW, ay, HW * 2, HH * 2);
    for (var k = 0; k < 3; k++) {
      var p = P(r() * 0.7, r() * 0.8);
      seg(g, p, [p[0] + 8, p[1] + 1], 'rgba(169,220,242,0.28)', 1);
    }
    if (r() < 0.25) { var s = P(r(), r()); ell(g, s[0], s[1], 1.2, 0.8, 'rgba(232,248,255,0.6)'); }
  }
  function rockCell(g, P, r, ax, ay) {
    var base = pick(TPAL.rock, r);
    g.fillStyle = base; g.fillRect(ax - HW, ay, HW * 2, HH * 2);
    g.fillStyle = vgrad(g, ay, ay + HH * 2, 'rgba(255,255,240,0.1)', 'rgba(10,10,10,0.16)');
    g.fillRect(ax - HW, ay, HW * 2, HH * 2);
    seg(g, P(r(), r()), P(r(), r()), 'rgba(63,59,53,0.55)', 1);
    var m = P(r(), r());
    ell(g, m[0], m[1], 2.5, 1.4, 'rgba(93,125,68,0.6)');
    var c = P(0.5 + (r() - 0.5) * 0.2, 0.5 + (r() - 0.5) * 0.2);
    ell(g, c[0] + 4, c[1] + 3, 14, 6, 'rgba(30,25,20,0.35)');
    ell(g, c[0], c[1] - 3, 13, 9, C(base, 1.1));
    ell(g, c[0] - 3, c[1] - 6, 6, 3.5, C(base, 1.45, 0.6));
    ellS(g, c[0], c[1] - 3, 13, 9, 'rgba(30,25,20,0.5)', 1);
  }
  function edgeBand(g, E, e, r, col) {
    for (var k = 0; k < 6; k++) {
      var s = (k + 0.2 + r() * 0.6) / 6;
      seg(g, E(e, s, 0), E(e, s, 0.14 + r() * 0.1), C(col, 1, 0.55), 2.5 + r() * 2);
    }
  }
  function foam(g, E, e) {
    seg(g, E(e, 0, 0.05), E(e, 1, 0.05), 'rgba(230,246,255,0.55)', 1.6);
    seg(g, E(e, 0, 0.12), E(e, 1, 0.12), 'rgba(230,246,255,0.22)', 1);
  }

  // Dodatkowe wartości dla warstwy renderera.
  A.dims = dims;
})(RZ);
