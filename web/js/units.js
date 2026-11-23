/* RZ — modele 3D jednostek: ludzie, konie i armaty, z pozami do animacji (marsz, atak, praca, śmierć).
 * Model jest w metrach (x do przodu, y w lewo, z w górę), a na końcu skalowany do kafelków.
 * Ubiór odpowiada XVII wiekowi: żupany i magierki, husarskie skrzydła, kozackie szarawary,
 * szwedzkie moriony i kirysy, moskiewskie kaftany strzelców.
 * Moduł dotyczy wyłącznie wyglądu i nie zna silnika gry. */
(function (R) {
  'use strict';

  var B = R.Bake, M = B.MAT, V = B.v, X = R.Models;
  var SCALE = 0.46;                       // metr -> kafelek
  var SKIN = '#e0b48c', STEEL = '#b4bac0', DSTEEL = '#7d848c', LEATHER = '#5a3a20', BLACK = '#26211d', LINEN = '#d8cfb4', GOLD = '#dcb040';
  var TAU = Math.PI * 2;

  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t * t * (3 - 2 * t); }
  function seg(t, a, b) { return B.clamp((t - a) / (b - a), 0, 1); }

  // ---------- broń i narzędzia: H = dłoń, w = kierunek drzewca ----------
  function weapon(m, kind, H, w, T) {
    var side = V.norm(V.cross(w, [0, 1, 0])), P = function (a, s) { return V.add(H, V.add(V.mul(w, a), V.mul(side, s || 0))); };
    switch (kind) {
      case 'axe': case 'hammer': case 'pick':
        m.set(M.WOOD, '#8a6a44'); m.cyl(P(-0.18), P(0.52), 0.022, 0.02, 5);
        if (kind === 'axe') { m.set(M.METAL, STEEL); m.poly([P(0.4, 0), P(0.56, 0), P(0.6, 0.2), P(0.36, 0.2)]); m.poly([P(0.4, 0.01), P(0.56, 0.01), P(0.6, 0.2), P(0.36, 0.2)]); }
        else if (kind === 'hammer') { m.set(M.METAL, DSTEEL); m.cyl(P(0.5, -0.1), P(0.5, 0.1), 0.05, 0.05, 6); }
        else { m.set(M.METAL, DSTEEL); m.cyl(P(0.5, -0.26), P(0.52, 0), 0.012, 0.03, 5); m.cyl(P(0.52, 0), P(0.5, 0.26), 0.03, 0.012, 5); }
        break;
      case 'pike': case 'spear': case 'spis': {
        var len = kind === 'pike' ? 2.5 : (kind === 'spis' ? 2.5 : 1.9), back = kind === 'spis' ? 0.9 : 0.75;
        m.set(M.WOOD, '#9a7a50'); m.cyl(P(-back), P(len - back), 0.02, 0.017, 5);
        m.set(M.METAL, STEEL); m.cyl(P(len - back), P(len - back + 0.26), 0.035, 0.0, 5);
        if (kind === 'spis' && T) { m.set(M.CLOTH, T.c); m.tri(P(len - back - 0.02), P(len - back - 0.3), P(len - back - 0.16, -0.34)); }
        break;
      }
      case 'bardiche': case 'halberd':
        m.set(M.WOOD, '#7a5a38'); m.cyl(P(-0.7), P(1.15), 0.022, 0.02, 5);
        m.set(M.METAL, STEEL);
        if (kind === 'bardiche') { m.poly([P(0.55, 0.02), P(0.9, 0.2), P(1.3, 0.14), P(1.42, 0.0), P(1.1, 0.03)]); m.poly([P(0.55, 0.03), P(0.9, 0.21), P(1.3, 0.15), P(1.42, 0.01), P(1.1, 0.04)]); }
        else { m.cyl(P(1.15), P(1.5), 0.028, 0, 5); m.poly([P(0.92, 0.02), P(1.0, 0.24), P(1.14, 0.24), P(1.2, 0.02)]); m.poly([P(1.0, -0.02), P(1.06, -0.16), P(1.12, -0.02)]); }
        break;
      case 'sabre': case 'sword': {
        m.set(M.GOLD, GOLD); m.cyl(P(-0.08), P(0.06), 0.022, 0.022, 5); m.cyl(P(0.06, -0.09), P(0.06, 0.09), 0.014, 0.014, 4);
        m.set(M.METAL, '#d4dade');
        var curve = kind === 'sabre' ? 0.1 : 0;
        m.cyl(P(0.06), P(0.5, curve * 0.4), 0.022, 0.018, 4, false); m.cyl(P(0.5, curve * 0.4), P(0.92, curve * 1.6), 0.018, 0.004, 4, false);
        break;
      }
      case 'musket':
        m.set(M.WOOD, '#5f3f22'); m.cyl(P(-0.42), P(-0.1), 0.05, 0.035, 6); m.cyl(P(-0.1), P(0.6), 0.03, 0.024, 5);
        m.set(M.METAL, '#3d4044'); m.cyl(P(0.0, 0.03), P(1.02, 0.03), 0.016, 0.014, 5);
        break;
      case 'lance': {                                       // husarska kopia z długim proporcem
        m.set(M.WOOD, T ? T.c : '#8a3030'); m.cyl(P(-1.1), P(3.1), 0.03, 0.018, 6);
        m.set(M.GOLD, GOLD); m.ell(P(-0.25), 0.06, 0.06, 0.06, 6, 4);
        m.set(M.METAL, STEEL); m.cyl(P(3.1), P(3.4), 0.03, 0.0, 5);
        var fl = [-1, 0, -0.25], b0 = P(3.05), b1 = P(2.75), mid = V.add(P(2.9), V.mul(fl, 0.8)), end = V.add(P(2.9), V.mul(fl, 1.7));
        m.set(M.CLOTH, T ? T.c : '#a02020'); m.tri(b0, V.add(mid, [0, 0, 0.1]), V.add(mid, [0, 0, -0.02])); m.tri(b0, P(2.9), V.add(mid, [0, 0, -0.02])); m.tri(V.add(mid, [0, 0, 0.1]), V.add(mid, [0, 0, -0.02]), V.add(end, [0, 0, 0.06]));
        m.set(M.CLOTH, T ? T.t : '#f0ede4'); m.tri(P(2.9), b1, V.add(mid, [0, 0, -0.12])); m.tri(P(2.9), V.add(mid, [0, 0, -0.02]), V.add(mid, [0, 0, -0.12])); m.tri(V.add(mid, [0, 0, -0.02]), V.add(mid, [0, 0, -0.12]), V.add(end, [0, 0, -0.06]));
        break;
      }
      case 'linstock':
        m.set(M.WOOD, '#6a4a2a'); m.cyl(P(-0.5), P(0.9), 0.018, 0.016, 5);
        m.set(M.EMIT, '#ff8a2a'); m.ell(P(0.92), 0.03, 0.03, 0.03, 5, 3);
        break;
      case 'rammer':
        m.set(M.WOOD, '#7a5a38'); m.cyl(P(-0.6), P(1.1), 0.018, 0.018, 5); m.set(M.CLOTH, '#cfc6ac'); m.cyl(P(1.1), P(1.3), 0.045, 0.045, 6);
        break;
      default: break;
    }
  }

  // ---------- nakrycia głowy: c = środek głowy ----------
  function hat(m, U, c, T) {
    var z = c[2], x = c[0];
    switch (U.hat) {
      case 'straw':
        m.set(M.HAY, '#d3b468'); m.lathe([[0.25, z + 0.05], [0.24, z + 0.07], [0.1, z + 0.09], [0.09, z + 0.17], [0, z + 0.19]], 10, x, 0);
        m.set(M.CLOTH, T.c); m.lathe([[0.1, z + 0.09], [0.1, z + 0.12]], 8, x, 0);
        break;
      case 'magierka':
        m.set(M.CLOTH, U.hatCol || '#2b2420'); m.lathe([[0.125, z + 0.03], [0.13, z + 0.1], [0.09, z + 0.16], [0, z + 0.17]], 8, x, 0);
        m.set(M.FEATHER, B.hex('#f0ece0')); m.ell([x - 0.02, 0.1, z + 0.22], 0.025, 0.02, 0.1, 5, 4);
        break;
      case 'fur':
        m.set(M.FUR, U.hatCol || '#3a2c22'); m.lathe([[0.13, z + 0.01], [0.14, z + 0.09], [0.12, z + 0.11]], 8, x, 0);
        m.set(M.CLOTH, T.c); m.lathe([[0.12, z + 0.1], [0.1, z + 0.19], [0, z + 0.2]], 8, x, 0);
        break;
      case 'cossack':
        m.set(M.FUR, '#2e2622'); m.lathe([[0.13, z + 0.01], [0.135, z + 0.12]], 8, x, 0);
        m.set(M.CLOTH, T.c); m.lathe([[0.125, z + 0.11], [0.08, z + 0.2], [0, z + 0.21]], 8, x, 0); m.cyl([x - 0.05, -0.05, z + 0.2], [x - 0.16, -0.12, z + 0.04], 0.05, 0.02, 5);
        break;
      case 'cavalier':
        m.set(M.CLOTH, U.hatCol || '#2a2420'); m.lathe([[0.29, z + 0.07], [0.27, z + 0.1], [0.11, z + 0.1], [0.1, z + 0.2], [0, z + 0.21]], 10, x, 0);
        m.set(M.FEATHER, T.t); m.ell([x - 0.12, 0.1, z + 0.17], 0.16, 0.05, 0.05, 6, 4);
        break;
      case 'morion':
        m.set(M.METAL, STEEL); m.lathe([[0.2, z + 0.03], [0.14, z + 0.06], [0.125, z + 0.12], [0.07, z + 0.19], [0, z + 0.2]], 10, x, 0);
        m.poly([[x - 0.12, 0.0, z + 0.14], [x, 0, z + 0.24], [x + 0.12, 0, z + 0.14]]); m.poly([[x - 0.12, 0.01, z + 0.14], [x, 0.01, z + 0.24], [x + 0.12, 0.01, z + 0.14]]);
        if (U.plume) { m.set(M.FEATHER, T.t); m.ell([x - 0.08, 0, z + 0.33], 0.1, 0.05, 0.14, 6, 5); m.set(M.FEATHER, T.c); m.ell([x - 0.14, 0, z + 0.27], 0.08, 0.045, 0.1, 6, 4); }
        break;
      case 'szyszak':
        m.set(M.METAL, STEEL); m.lathe([[0.13, z + 0.0], [0.13, z + 0.08], [0.09, z + 0.16], [0.02, z + 0.2], [0.012, z + 0.26]], 10, x, 0);
        m.box(x + 0.1, -0.012, z - 0.08, x + 0.125, 0.012, z + 0.06);                   // nosal
        m.poly([[x - 0.1, -0.12, z + 0.02], [x - 0.22, -0.12, z - 0.1], [x - 0.22, 0.12, z - 0.1], [x - 0.1, 0.12, z + 0.02]]);   // nakarczek
        m.poly([[x + 0.08, 0.1, z + 0.03], [x + 0.2, 0.08, z + 0.02], [x + 0.2, -0.08, z + 0.02], [x + 0.08, -0.1, z + 0.03]]);   // daszek
        break;
      case 'shishak':
        m.set(M.METAL, STEEL); m.lathe([[0.13, z + 0.0], [0.125, z + 0.08], [0.06, z + 0.2], [0.01, z + 0.32]], 10, x, 0);
        m.set(M.FUR, '#3a2c22'); m.lathe([[0.135, z - 0.01], [0.14, z + 0.04]], 8, x, 0);
        break;
      case 'pointed':
        m.set(M.CLOTH, U.hatCol || T.c); m.lathe([[0.125, z + 0.04], [0.1, z + 0.14], [0.04, z + 0.26], [0.0, z + 0.3]], 8, x, 0);
        m.set(M.FUR, '#4a3a2c'); m.lathe([[0.135, z + 0.0], [0.14, z + 0.06], [0.12, z + 0.07]], 8, x, 0);
        if (U.plume) { m.set(M.FEATHER, T.t); m.ell([x, 0, z + 0.34], 0.03, 0.03, 0.09, 5, 4); }
        break;
      case 'knit':
        m.set(M.CLOTH, T.c); m.lathe([[0.12, z + 0.02], [0.12, z + 0.1], [0.07, z + 0.17], [0, z + 0.18]], 8, x, 0);
        break;
      default: break;
    }
  }

  /* Człowiek. U = ubiór i wyposażenie, P = poza:
   *  lt, rt (kąty ud, + do przodu), lk, rk (zgięcie kolan), la, ra (ramiona), le, re (łokcie), lean (pochylenie tułowia),
   *  bob, wa (kąt broni od pionu ku przodowi), sit (jeździec), fall (0..1 upadek), carry ('wood' | 'gold'). */
  function human(m, U, P, T) {
    var bob = P.bob || 0, hipZ = (P.sit ? 0 : 0.93) + bob, sh = hipZ + 0.5, s, side;
    m.push();
    if (P.fall) m.translate(-0.25 * P.fall, 0, 0.12 * P.fall).rotY(-P.fall * 1.48);
    m.scale(1.24, 1.24, 1);                 // krępa sylwetka: czytelna w małej skali
    // nogi
    for (side = 0; side < 2; side++) {
      s = side ? -1 : 1;
      var a = s > 0 ? (P.lt || 0) : (P.rt || 0), k = s > 0 ? (P.lk || 0) : (P.rk || 0), hip, knee, foot;
      if (P.sit) {
        hip = [0, s * 0.14, hipZ + 0.05]; knee = [0.3, s * 0.34, hipZ - 0.22]; foot = [0.22 + (P.stir || 0), s * 0.38, hipZ - 0.68];
      } else {
        hip = [0, s * 0.09, hipZ];
        knee = [hip[0] + 0.45 * Math.sin(a), hip[1], hip[2] - 0.45 * Math.cos(a)];
        foot = [knee[0] + 0.44 * Math.sin(a - k), knee[1], knee[2] - 0.44 * Math.cos(a - k)];
      }
      m.set(M.CLOTH, U.pants || '#6e5f4a'); m.cyl(hip, knee, U.wide ? 0.12 : 0.085, U.wide ? 0.11 : 0.065, 6);
      if (U.boots) { m.set(M.CLOTH, U.boots); m.cyl(knee, foot, 0.066, 0.05, 6); }
      else { m.set(M.CLOTH, U.wide ? (U.pants || '#6e5f4a') : '#b8ad92'); m.cyl(knee, foot, U.wide ? 0.1 : 0.055, 0.045, 6); }
      m.set(M.CLOTH, U.boots || '#4a3420'); m.ell([foot[0] + 0.05, foot[1], foot[2] + 0.01], 0.11, 0.055, 0.05, 6, 4);
    }
    // tułów (z pochyleniem wokół bioder)
    m.push().translate(0, 0, hipZ).rotY(P.lean || 0).translate(0, 0, -hipZ);
    var coat = U.coat || LINEN;
    m.set(M.CLOTH, U.long ? coat : (U.pants || '#6e5f4a')); m.ell([0, 0, hipZ + 0.04], 0.15, 0.19, 0.13, 8, 5);
    if (U.armor) m.set(M.METAL, U.armor === 'mail' ? DSTEEL : STEEL); else m.set(M.CLOTH, coat);
    m.ell([0.005, 0, hipZ + 0.3], 0.165, 0.215, 0.26, 8, 6);
    if (U.long && !P.sit) { m.set(M.CLOTH, coat); m.lathe([[0.19, hipZ + 0.1], [0.23, hipZ - 0.2], [0.26, hipZ - 0.44]], 8); m.set(M.CLOTH, T.t); m.lathe([[0.262, hipZ - 0.44], [0.262, hipZ - 0.39]], 8); }
    else if (U.long) { m.set(M.CLOTH, coat); m.ell([0.05, 0, hipZ - 0.05], 0.22, 0.26, 0.16, 8, 4); }
    if (U.sash) { m.set(M.CLOTH, U.sash); m.lathe([[0.185, hipZ + 0.09], [0.195, hipZ + 0.13], [0.185, hipZ + 0.18]], 8); }
    if (U.frogs) { m.set(M.CLOTH, T.t); for (var fi = 0; fi < 3; fi++) m.box(0.15, -0.09, hipZ + 0.24 + fi * 0.09, 0.17, 0.09, hipZ + 0.265 + fi * 0.09); }
    if (U.bandolier) { m.set(M.CLOTH, LEATHER); m.cyl([0.14, 0.17, sh - 0.02], [0.14, -0.15, hipZ + 0.12], 0.025, 0.025, 4, false); m.cyl([-0.14, 0.17, sh - 0.02], [-0.14, -0.15, hipZ + 0.12], 0.025, 0.025, 4, false); }
    if (U.pelt) { m.set(M.FUR, '#c79a4a'); m.ell([-0.08, 0.1, sh - 0.08], 0.14, 0.2, 0.2, 7, 5); m.set(M.FUR, '#3a2a1a'); m.ell([-0.2, 0.16, sh - 0.2], 0.03, 0.03, 0.03, 4, 3); m.ell([-0.2, 0.02, sh - 0.05], 0.03, 0.03, 0.03, 4, 3); }
    if (U.cloak) { m.set(M.CLOTH, U.cloak); m.poly([[-0.14, -0.2, sh + 0.02], [-0.14, 0.2, sh + 0.02], [-0.3, 0.26, hipZ - 0.3], [-0.3, -0.26, hipZ - 0.3]]); }
    // głowa
    var hc = [0.015, 0, sh + 0.21];
    m.set(M.SKIN, U.skin || SKIN); m.ell(hc, 0.105, 0.1, 0.125, 8, 6); m.cyl([0, 0, sh + 0.02], [0.01, 0, sh + 0.12], 0.05, 0.05, 5, false);
    if (U.hair) { m.set(M.FUR, U.hair); m.ell([hc[0] - 0.03, 0, hc[2] + 0.015], 0.095, 0.1, 0.11, 7, 5); }
    if (U.beard) { m.set(M.FUR, U.beard); m.ell([hc[0] + 0.06, 0, hc[2] - 0.085], 0.06, 0.07, 0.075, 6, 4); }
    if (U.mustache) { m.set(M.FUR, U.mustache); m.cyl([hc[0] + 0.09, -0.07, hc[2] - 0.05], [hc[0] + 0.09, 0.07, hc[2] - 0.05], 0.018, 0.018, 4); }
    if (U.lock) { m.set(M.FUR, '#2a2018'); m.cyl([hc[0], 0, hc[2] + 0.11], [hc[0] - 0.1, 0.06, hc[2] + 0.02], 0.022, 0.01, 4); }
    hat(m, U, hc, T);
    // ramiona
    var hands = [];
    for (side = 0; side < 2; side++) {
      s = side ? -1 : 1;
      var b = s > 0 ? (P.la || 0) : (P.ra || 0), e = s > 0 ? (P.le || 0) : (P.re || 0), out = s > 0 ? (P.lo || 0.06) : (P.ro || 0.06);
      var shd = [0, s * 0.23, sh], elb = [shd[0] + 0.29 * Math.sin(b), shd[1] + s * out, shd[2] - 0.29 * Math.cos(b)];
      var hand = [elb[0] + 0.27 * Math.sin(b + e), elb[1] - s * (s > 0 ? (P.lin || 0) : (P.rin || 0)), elb[2] - 0.27 * Math.cos(b + e)];
      m.set(M.CLOTH, U.sleeve || coat); m.cyl(shd, elb, 0.062, 0.05, 6); m.cyl(elb, hand, 0.05, 0.042, 6);
      if (U.armor === 'plate') { m.set(M.METAL, STEEL); m.ell(shd, 0.085, 0.085, 0.075, 6, 4); }
      m.set(M.SKIN, U.skin || SKIN); m.ell(hand, 0.045, 0.045, 0.045, 5, 4);
      hands.push(hand);
    }
    var wa = P.wa || 0, w = [Math.sin(wa), 0, Math.cos(wa)];
    if (U.weapon && !P.noWeapon) weapon(m, P.tool || U.weapon, hands[1], w, T);
    if (P.carry === 'wood') { m.set(M.BARK, '#6d4d2e'); m.cyl([-0.35, 0.2, sh + 0.12], [0.45, 0.2, sh + 0.12], 0.08, 0.08, 7); m.set(M.WOOD, '#d2a86c'); m.cyl([0.45, 0.2, sh + 0.12], [0.455, 0.2, sh + 0.12], 0.075, 0.075, 7); }
    if (P.carry === 'gold') { m.set(M.CLOTH, '#a8946a'); m.ell([-0.2, 0, sh - 0.1], 0.17, 0.2, 0.24, 7, 5); m.set(M.GOLD, '#e8be3c'); m.ell([-0.2, 0, sh + 0.13], 0.08, 0.1, 0.05, 6, 3); }
    if (U.back === 'musket') { m.set(M.WOOD, '#5f3f22'); m.cyl([-0.17, 0.15, hipZ - 0.1], [-0.17, -0.12, sh + 0.35], 0.025, 0.02, 5); }
    if (U.back === 'bardiche') weapon(m, 'bardiche', [-0.18, 0.1, hipZ + 0.2], V.norm([0, -0.25, 1]), T);
    if (U.wings) {                                           // husarskie skrzydła: dwie łukowate ramy z piórami
      for (side = 0; side < 2; side++) {
        var wy = side ? -0.13 : 0.13, prev = null;
        for (var i = 0; i <= 12; i++) {
          var t = i / 12, p = [-0.24 + 0.55 * t * t * t, wy, sh - 0.1 + 1.55 * t - 0.2 * t * t];
          if (prev) { m.set(M.WOOD, T.c); m.cyl(prev, p, 0.022, 0.022, 4, false); }
          if (i > 1) { m.set(M.FEATHER, i & 1 ? '#f4f1e8' : '#e2ddd0'); m.ell([p[0] - 0.19, wy, p[2] + 0.05], 0.2, 0.014, 0.055, 6, 3); }
          prev = p;
        }
      }
    }
    m.pop();
    m.pop();
  }
  X.human = human;

  /* Koń. C: coat, mane, cloth (czaprak w barwie gracza), armor. P: ph (faza galopu), idle, rear, fall. */
  function horse(m, C, P, T) {
    var ph = (P.ph || 0) * TAU, go = P.idle ? 0 : 1, A = 0.72 * go;
    m.push();
    if (P.fall) m.translate(0, 0.3 * P.fall, 0).rotX(P.fall * 1.4);
    if (P.rear) m.translate(-0.55, 0, 0.9).rotY(-P.rear).translate(0.55, 0, -0.9);
    var pitch = 0.05 * Math.sin(ph) * go, bobz = 0.05 * Math.cos(ph * 2) * go;
    m.translate(0, 0, bobz).rotY(pitch).scale(1, 1.18, 1);
    // nogi: przednie sięgają w przód, tylne odbijają się w tył
    var legs = [[0.5, 0.17, ph, 1], [0.5, -0.17, ph - 0.7, 1], [-0.55, 0.17, ph + 2.6, -1], [-0.55, -0.17, ph + 3.3, -1]];
    legs.forEach(function (L) {
      var a = A * Math.sin(L[2]) * (L[3] > 0 ? 1 : 0.9), bend = go * 0.95 * Math.max(0, Math.cos(L[2])) + (P.idle ? 0.04 : 0);
      var hip = [L[0], L[1], 1.0], knee = [hip[0] + 0.5 * Math.sin(a + (L[3] < 0 ? 0.15 : 0)), hip[1], hip[2] - 0.5 * Math.cos(a)];
      var la = L[3] > 0 ? a - bend : a - bend * 0.9 - 0.12, hoof = [knee[0] + 0.5 * Math.sin(la), knee[1], Math.max(0.05, knee[2] - 0.5 * Math.cos(la))];
      m.set(M.HORSE, C.coat); m.cyl(hip, knee, L[3] > 0 ? 0.12 : 0.15, 0.075, 6); m.cyl(knee, hoof, 0.068, 0.055, 6);
      m.set(M.FLAT, '#241c16'); m.cyl([hoof[0], hoof[1], hoof[2] - 0.05], hoof, 0.075, 0.06, 6);
    });
    m.set(M.HORSE, C.coat);
    m.ell([0, 0, 1.2], 0.72, 0.29, 0.33, 10, 7);                       // tułów
    m.ell([0.5, 0, 1.24], 0.3, 0.27, 0.34, 8, 6); m.ell([-0.52, 0, 1.24], 0.32, 0.29, 0.34, 8, 6);
    var nb = [0.62, 0, 1.38], nt = [1.0 + (P.idle ? 0 : 0.06), 0, 1.92 - (P.idle ? 0 : 0.1)];
    m.cyl(nb, nt, 0.23, 0.13, 8);                                       // szyja
    var hd = [nt[0] + 0.34, 0, nt[2] - 0.2];
    m.cyl([nt[0] - 0.05, 0, nt[2] + 0.03], hd, 0.125, 0.075, 7); m.ell(hd, 0.085, 0.075, 0.075, 6, 4);   // łeb
    m.cyl([nt[0] - 0.03, 0.07, nt[2] + 0.1], [nt[0] - 0.06, 0.08, nt[2] + 0.24], 0.035, 0.008, 4); m.cyl([nt[0] - 0.03, -0.07, nt[2] + 0.1], [nt[0] - 0.06, -0.08, nt[2] + 0.24], 0.035, 0.008, 4);
    m.set(M.FUR, C.mane);
    for (var i = 0; i < 5; i++) { var t = i / 4; m.ell([nb[0] + (nt[0] - nb[0]) * t - 0.12, 0, nb[2] + (nt[2] - nb[2]) * t + 0.12], 0.09, 0.035, 0.12, 5, 4); }
    var sw = 0.2 * Math.sin(ph) * go;
    m.cyl([-0.8, 0, 1.32], [-1.05 - sw * 0.5, 0, 0.95 + sw * 0.3], 0.08, 0.06, 6); m.cyl([-1.05 - sw * 0.5, 0, 0.95 + sw * 0.3], [-1.18 - sw, 0, 0.45 + sw * 0.4], 0.07, 0.02, 6);
    if (C.cloth) {                                                      // czaprak i siodło
      m.set(M.CLOTH, C.cloth); m.ell([-0.08, 0, 1.3], 0.4, 0.31, 0.27, 9, 6);
      m.set(M.CLOTH, C.trim || '#e0c060'); m.ell([-0.08, 0, 1.19], 0.41, 0.315, 0.05, 9, 3);
    }
    if (C.saddle !== false) { m.set(M.CLOTH, LEATHER); m.ell([-0.05, 0, 1.5], 0.24, 0.17, 0.09, 8, 4); m.ell([-0.26, 0, 1.56], 0.06, 0.15, 0.08, 6, 3); }
    if (C.bridle !== false) { m.set(M.CLOTH, '#2a1e16'); m.cyl([hd[0] - 0.08, 0.085, hd[2] + 0.03], [hd[0] - 0.08, -0.085, hd[2] + 0.03], 0.012, 0.012, 4); }
    m.pop();
  }
  X.horse = horse;

  /* Armata polowa z obsługą. C: bronze (kolor lufy), big (ciężka). P: ph, idle, recoil, fall. */
  function cannon(m, C, P, T, crewU) {
    var k = C.big ? 1.15 : 1, rec = (P.recoil || 0) * 0.4, roll = (P.ph || 0) * TAU;
    m.push().translate(-rec, 0, 0).scale(k);
    if (P.fall) m.translate(0, 0, -0.2 * P.fall).rotX(0.5 * P.fall);
    [0.52, -0.52].forEach(function (y) {
      m.push().translate(0, y, 0.55).rotY(roll * (P.idle ? 0 : 1)); X.wheel(m, [0, 0, 0], 0.55, 'y', '#5a3f26'); m.pop();
      m.set(M.METAL, '#3c3f43'); m.push().translate(0, y, 0.55).rotX(Math.PI / 2); m.lathe([[0.555, -0.03], [0.555, 0.03]], 12); m.pop();
    });
    m.set(M.WOOD, '#5f4329'); m.cyl([0, -0.5, 0.55], [0, 0.5, 0.55], 0.05, 0.05, 6);
    m.set(M.PLANKS_H, '#6d4d2e');
    [0.17, -0.17].forEach(function (y) { m.poly([[0.45, y, 0.52], [0.5, y, 0.78], [-0.3, y, 0.72], [-1.55, y * 0.6, 0.1], [-1.5, y * 0.6, 0.02], [-0.2, y, 0.48]]); m.poly([[0.45, y * 0.8, 0.52], [0.5, y * 0.8, 0.78], [-0.3, y * 0.8, 0.72], [-1.55, y * 0.5, 0.1], [-1.5, y * 0.5, 0.02], [-0.2, y * 0.8, 0.48]]); });
    m.set(M.PLANKS_H, '#6d4d2e'); m.box(-1.3, -0.1, 0.1, -0.2, 0.1, 0.5);
    m.push().translate(0.05, 0, 0.84).rotY(Math.PI / 2 - 0.1);
    m.set(C.bronze ? M.GOLD : M.METAL, C.bronze ? '#b98a3c' : '#3f4347');
    m.lathe([[0, -0.72], [0.07, -0.72], [0.09, -0.66], [0.16, -0.6], [0.17, -0.5], [0.15, -0.45], [0.145, 0.2], [0.16, 0.22], [0.13, 0.27], [0.115, 1.05], [0.14, 1.08], [0.14, 1.16], [0.07, 1.16]], 10);
    m.set(M.FLAT, '#0d0b0a'); m.lathe([[0.07, 1.161], [0, 1.161]], 8);
    m.pop();
    m.pop();
    // obsługa: działonowy z lontownicą i ładowniczy z wyciorem
    var wph = (P.ph || 0), sW = Math.sin(wph * TAU) * (P.idle ? 0 : 1), cW = Math.cos(wph * TAU) * (P.idle ? 0 : 1);
    var poseA = { lt: 0.5 * sW, rt: -0.5 * sW, lk: 0.1 + 0.6 * Math.max(0, cW), rk: 0.1 + 0.6 * Math.max(0, -cW), la: -0.3 * sW, le: 0.3, ra: P.fire ? 1.1 : 0.3, re: P.fire ? 0.3 : 0.8, wa: P.fire ? 1.2 : 0.15, fall: P.fall || 0 };
    m.push().translate(-0.75 - rec * 0.3, 0.95, 0).rotZ(P.fire ? -0.5 : 0); human(m, Object.assign({}, crewU, { weapon: 'linstock' }), poseA, T); m.pop();
    var poseB = { lt: -0.5 * sW, rt: 0.5 * sW, lk: 0.1 + 0.6 * Math.max(0, -cW), rk: 0.1 + 0.6 * Math.max(0, cW), la: 0.3 * sW, le: 0.3, ra: 0.3, re: 0.9, wa: 0.1, fall: P.fall || 0 };
    m.push().translate(0.5, -1.0, 0).rotZ(0.3); human(m, Object.assign({}, crewU, { weapon: 'rammer' }), poseB, T); m.pop();
  }

  // ---------- wygląd jednostek ----------
  function spec(d, T) {
    var f = d.faction, r = d.role, c = T.c, t = T.t, U;
    if (d.id === 'envoy') return { coat: '#5a1424', long: true, sleeve: '#5a1424', sash: GOLD, pants: '#3e3a36', boots: '#b8902c', hat: 'cavalier', hatCol: '#1e1a16', weapon: 'sword', mustache: '#d8d2c4', pelt: true };
    if (r === 'worker') {
      U = { coat: LINEN, sleeve: LINEN, pants: '#7b6a50', weapon: 'axe', sash: c };
      if (f === 'rz') { U.hat = 'straw'; U.coat = c; U.sleeve = LINEN; U.mustache = '#4a3524'; }
      else if (f === 'kozacy') { U.hat = 'straw'; U.pants = c; U.wide = true; U.sash = t; U.mustache = '#3a2a1c'; }
      else if (f === 'szwedzi') { U.hat = 'knit'; U.coat = '#8a6a48'; U.sleeve = LINEN; U.pants = '#5a5248'; U.boots = '#3a2c20'; }
      else { U.hat = 'fur'; U.hatCol = '#5a4636'; U.coat = '#8d8672'; U.long = true; U.beard = '#5a4634'; U.boots = '#4a3624'; }
      return U;
    }
    if (f === 'rz') {
      if (d.wings) return { coat: c, sleeve: c, armor: 'plate', pants: c, boots: '#b8902c', hat: 'szyszak', wings: true, pelt: true, weapon: 'lance', sash: t, mustache: '#3a2a1c' };
      if (r === 'infantry') return { coat: c, long: true, sash: t, boots: '#b8902c', hat: 'magierka', weapon: 'bardiche', mustache: '#3a2a1c' };
      if (r === 'ranged') return { coat: c, sleeve: c, pants: '#3e3a36', boots: BLACK, hat: 'cavalier', bandolier: true, weapon: 'musket', mustache: '#3a2a1c' };
      if (r === 'cavalry') return { coat: c, sleeve: c, armor: 'plate', pants: '#3e3a36', boots: BLACK, hat: 'szyszak', weapon: 'sabre', sash: t };
      return { coat: c, long: true, sash: t, boots: BLACK, hat: 'magierka' };
    }
    if (f === 'kozacy') {
      if (r === 'infantry') return { coat: '#e6dfcc', sleeve: '#e6dfcc', pants: c, wide: true, sash: '#a8322a', boots: '#7a2a22', lock: true, mustache: '#2a2018', weapon: 'sabre' };
      if (r === 'ranged') return { coat: '#7d7868', long: true, sash: c, pants: c, boots: BLACK, hat: 'cossack', weapon: 'musket', mustache: '#2a2018' };
      if (r === 'cavalry') return { coat: c, long: true, sash: t, pants: '#a8322a', boots: BLACK, hat: 'cossack', weapon: 'spis', mustache: '#2a2018' };
      return { coat: '#e6dfcc', pants: c, wide: true, sash: '#a8322a', boots: BLACK, hat: 'cossack', mustache: '#2a2018' };
    }
    if (f === 'szwedzi') {
      if (d.plume) return { coat: c, sleeve: c, armor: 'plate', pants: c, boots: BLACK, hat: 'morion', plume: true, weapon: 'halberd', sash: t };
      if (r === 'infantry') return { coat: c, sleeve: c, armor: 'plate', pants: '#b8a476', boots: '#4a3624', hat: 'morion', weapon: 'pike' };
      if (r === 'ranged') return { coat: c, sleeve: c, pants: '#b8a476', boots: '#4a3624', hat: 'cavalier', hatCol: '#3a342c', bandolier: true, weapon: 'musket' };
      if (r === 'cavalry') return { coat: '#c2a058', sleeve: '#c2a058', armor: 'plate', pants: '#c2a058', boots: BLACK, hat: 'cavalier', sash: c, weapon: 'sword' };
      return { coat: c, sleeve: c, pants: '#b8a476', boots: BLACK, hat: 'cavalier', hatCol: '#3a342c' };
    }
    // moskwa
    if (d.plume) return { coat: c, long: true, frogs: true, sash: t, boots: '#c9a03a', hat: 'pointed', plume: true, beard: '#4a3828', weapon: 'musket', back: 'bardiche' };
    if (r === 'infantry') return { coat: c, long: true, sash: '#5a4636', boots: '#4a3624', hat: 'pointed', hatCol: '#7a2a22', beard: '#5a4634', weapon: 'spear' };
    if (r === 'ranged') return { coat: c, long: true, sash: t, boots: '#6a4a2a', hat: 'pointed', beard: '#4a3828', weapon: 'musket' };
    if (r === 'cavalry') return { coat: c, long: true, armor: 'mail', sleeve: DSTEEL, cloak: c, pants: '#4a3a30', boots: '#7a2a22', hat: 'shishak', beard: '#3a2a1c', weapon: 'sabre' };
    return { coat: c, long: true, sash: t, boots: BLACK, hat: 'pointed', beard: '#4a3828' };
  }
  function horseSpec(d, T) {
    var f = d.faction;
    if (d.wings) return { coat: '#5a3a22', mane: '#1f1610', cloth: T.c, trim: T.t };
    if (d.id === 'envoy') return { coat: '#e8e2d6', mane: '#bdb5a6', cloth: B.hex('#5a1424'), trim: B.hex('#dcb040') };
    if (f === 'rz') return { coat: '#6e4627', mane: '#2a1b10', cloth: T.c, trim: T.t };
    if (f === 'kozacy') return { coat: '#a39c90', mane: '#4a4640' };
    if (f === 'szwedzi') return { coat: '#4a2e1c', mane: '#1a120c', cloth: T.c, trim: T.t };
    return { coat: '#2c2420', mane: '#120e0c', cloth: T.c, trim: T.t };
  }

  // ---------- pozy ----------
  // Liczba klatek każdej animacji.
  X.FRAMES = { idle: 1, walk: 8, walkW: 8, walkG: 8, attack: 6, work: 6, die: 5 };
  function footPose(d, U, anim, f) {
    var s = Math.sin(f * TAU), c = Math.cos(f * TAU), P = {}, w = U.weapon, pole = w === 'pike' || w === 'spear' || w === 'bardiche' || w === 'halberd';
    if (anim === 'idle') {
      P = { lt: 0.04, rt: -0.04, lk: 0.05, rk: 0.05, la: 0.05, le: 0.2, ra: 0.25, re: 0.9, wa: 0.04 };
      if (w === 'musket') { P.ra = 0.1; P.re = 1.3; P.wa = -0.25; P.la = 0.5; P.le = 1.4; }
      if (w === 'axe') { P.ra = 0.05; P.re = 0.3; P.wa = 2.6; }
      if (w === 'sabre' || w === 'sword') { P.ra = 0.1; P.re = 0.5; P.wa = 2.3; }
      return P;
    }
    if (anim === 'walk' || anim === 'walkW' || anim === 'walkG') {
      P = { lt: 0.55 * s, rt: -0.55 * s, lk: 0.1 + 0.75 * Math.max(0, c), rk: 0.1 + 0.75 * Math.max(0, -c), la: -0.5 * s, le: 0.35, ra: 0.25, re: 0.95, wa: 0.1, bob: 0.03 * Math.abs(c) - 0.02, lean: 0.06 };
      if (!pole) { P.ra = 0.5 * s; P.re = 0.35; P.wa = 2.4 + 0.3 * s; }
      if (w === 'musket') { P.ra = 0.1; P.re = 1.35; P.wa = -0.3; P.la = 0.5; P.le = 1.4; }
      if (w === 'axe') { P.ra = 0.2; P.re = 1.7; P.wa = -0.9; }
      if (anim === 'walkW') { P.carry = 'wood'; P.noWeapon = true; P.la = 2.6; P.le = 0.6; P.ra = 0.4 * s; P.re = 0.3; }
      if (anim === 'walkG') { P.carry = 'gold'; P.noWeapon = true; P.la = 0.3; P.le = 1.8; P.ra = 0.3; P.re = 1.8; P.lean = 0.2; }
      return P;
    }
    if (anim === 'attack' || anim === 'work') {
      var up = ease(seg(f, 0, 0.4)), dn = ease(seg(f, 0.4, 0.62)), rc = ease(seg(f, 0.72, 1));
      if (w === 'musket' && anim === 'attack') {
        var aim = ease(seg(f, 0, 0.3)) * (1 - ease(seg(f, 0.75, 1))), kick = seg(f, 0.36, 0.44) * (1 - seg(f, 0.44, 0.7));
        return { lt: 0.3 * aim, rt: -0.25 * aim, lk: 0.2 * aim, rk: 0.05, ra: lerp(0.1, 1.25, aim), re: lerp(1.3, 0.45, aim), la: lerp(0.5, 1.45, aim), le: lerp(1.4, 0.2, aim), wa: lerp(-0.25, 1.55, aim) - kick * 0.25, lean: 0.08 * aim - 0.12 * kick, lin: 0.12 * aim };
      }
      if ((w === 'pike' || w === 'spear') && anim === 'attack') {
        var lv = ease(seg(f, 0, 0.3)) * (1 - ease(seg(f, 0.8, 1))), th = ease(seg(f, 0.3, 0.5)) * (1 - ease(seg(f, 0.5, 0.8)));
        return { lt: 0.35 * lv + 0.25 * th, rt: -0.3 * lv - 0.15 * th, lk: 0.3 * lv, rk: 0.05, ra: lerp(0.25, 0.3 + 0.9 * th, lv), re: lerp(0.95, 1.25 - 1.0 * th, lv), la: 0.9 * lv, le: 0.8 * lv, wa: lerp(0.04, 1.5, lv), lean: 0.12 * lv + 0.2 * th, rin: 0.1 * lv };
      }
      // zamach znad głowy: siekiera, berdysz, halabarda, szabla, młot
      var raise = up * (1 - dn), hit = dn * (1 - rc);
      P = { lt: 0.25 + 0.2 * hit, rt: -0.25, lk: 0.15 + 0.3 * hit, rk: 0.05, la: 0.3 + 0.5 * hit, le: 0.6, lean: -0.12 * raise + 0.35 * hit };
      P.ra = lerp(lerp(0.25, -0.5, raise), 1.25, hit) + (raise > 0 ? 2.6 * raise : 0) * 0;
      P.ra = 0.25 + 2.5 * raise * 1.0 + 0.95 * hit;       // ręka idzie w górę (przez przód), potem w dół przed siebie
      P.re = 0.9 + 0.5 * raise - 0.6 * hit;
      P.wa = lerp(lerp(0.05, -0.75, raise), anim === 'work' ? 2.0 : 1.75, hit);
      if (anim === 'work') P.tool = d.role === 'worker' ? (U.workTool || 'axe') : undefined;
      return P;
    }
    if (anim === 'die') {
      var fl = ease(f);
      return { fall: fl, lt: 0.3 * fl, rt: -0.2 * fl, lk: 0.5 * fl, rk: 0.2 * fl, la: -0.6 * fl, le: 0.4, ra: -0.9 * fl, re: 0.5, wa: 0.3, lo: 0.2 * fl, ro: 0.25 * fl, noWeapon: fl > 0.5 };
    }
    return P;
  }

  /* Siatka jednostki: def (R.UNIT[id]), team {color, trim}, animacja, faza f (0..1), kąt kierunku w świecie. */
  X.unit = function (d, team, anim, f, angle, opt) {
    var m = new B.Mesh(), T = { c: B.hex(team.color), t: B.hex(team.trim) }, U = spec(d, T);
    if (opt && opt.tool) U.workTool = opt.tool;
    m.rotZ(angle).scale(SCALE);
    if (d.role === 'wagon') {                                // wóz kupiecki: koń w zaprzęgu, woźnica, plandeka i towar
      m = new B.Mesh(); m.rotZ(angle);
      var fall = anim === 'die' ? ease(f) : 0;
      if (fall) m.translate(0, 0, -0.05 * fall).rotX(0.35 * fall);
      X.wagon(m, -0.18, 0, 0, 'canvas', T);
      X.barrel(m, -0.48, 0.1, 0.26, 0.6); X.crate(m, -0.5, -0.08, 0.26, 0.12);
      m.push().translate(0.62, 0, 0).scale(0.31); horse(m, { coat: '#7a5634', mane: '#2a1b10', saddle: false }, { ph: f, idle: anim !== 'walk', fall: fall }, T); m.pop();
      m.push().translate(0.16, 0, 0.42).scale(0.3);
      human(m, { coat: '#8a7a5a', sleeve: LINEN, pants: '#5a5248', boots: '#3a2c20', hat: 'straw', sash: T.c, mustache: '#4a3524' }, { sit: true, la: 0.9, le: 0.9, ra: 0.9, re: 0.9, noWeapon: true }, T);
      m.pop();
      return m;
    }
    if (d.role === 'artillery') {
      var Pc = { ph: anim === 'walk' ? f : 0, idle: anim !== 'walk' };
      if (anim === 'attack') { Pc.recoil = seg(f, 0.3, 0.4) * (1 - ease(seg(f, 0.4, 1))); Pc.fire = f > 0.15 && f < 0.6; }
      if (anim === 'die') Pc.fall = ease(f);
      cannon(m, { bronze: d.faction !== 'szwedzi' && d.faction !== 'moskwa', big: d.faction === 'szwedzi' }, Pc, T, U);
      return m;
    }
    if (d.role === 'cavalry') {
      var Ph = { ph: f, idle: anim !== 'walk' }, Pr = { sit: true, la: 0.5, le: 1.0, ra: 0.35, re: 1.0, wa: 0.05, lo: 0.02 }, lance = U.weapon === 'lance' || U.weapon === 'spis';
      if (anim === 'idle' && !lance) { Pr.wa = 2.2; Pr.ra = 0.1; Pr.re = 0.4; }
      if (anim === 'walk') { Pr.lean = 0.14; Pr.bob = 0.05 * Math.cos(f * TAU * 2); if (!lance) { Pr.wa = 0.5; Pr.ra = 0.5; Pr.re = 1.2; } else Pr.wa = 0.18; }
      if (anim === 'attack') {
        var up = ease(seg(f, 0, 0.35)), dn = ease(seg(f, 0.35, 0.6)), rc = ease(seg(f, 0.7, 1));
        if (lance) { var lv = up * (1 - rc); Pr.wa = lerp(0.05, 1.52, lv); Pr.ra = lerp(0.35, 0.2 + 0.7 * dn * (1 - rc), lv); Pr.re = lerp(1.0, 1.4 - 0.9 * dn * (1 - rc), lv); Pr.lean = 0.25 * lv; Pr.rin = 0.1 * lv; Ph.rear = 0.12 * dn * (1 - rc); }
        else { var raise = up * (1 - dn), hit = dn * (1 - rc); Pr.ra = 0.3 + 2.4 * raise + 1.0 * hit; Pr.re = 0.9 + 0.4 * raise - 0.5 * hit; Pr.wa = lerp(lerp(0.3, -0.7, raise), 1.9, hit); Pr.lean = 0.3 * hit; Pr.ro = 0.25; Ph.rear = 0.22 * raise; }
      }
      if (anim === 'die') { Ph.fall = ease(f); Pr.fall = 0; }
      m.push();
      if (Ph.fall) m.translate(0, 0.3 * Ph.fall, 0).rotX(Ph.fall * 1.4).translate(0, -0.3 * Ph.fall * 0, 0);
      var keepFall = Ph.fall; Ph.fall = 0;
      horse(m, horseSpec(d, T), Ph, T);
      m.push();
      if (Ph.rear) m.translate(-0.55, 0, 0.9).rotY(-Ph.rear).translate(0.55, 0, -0.9);
      m.translate(-0.08, 0, 1.5 + 0.05 * Math.cos(f * TAU * 2) * (anim === 'walk' ? 1 : 0));
      if (keepFall) { Pr.la = -0.8; Pr.ra = -0.8; Pr.noWeapon = keepFall > 0.5; }
      human(m, U, Pr, T);
      m.pop(); m.pop();
      return m;
    }
    human(m, U, footPose(d, U, anim, f), T);
    return m;
  };
  X.unitSpec = spec;
})(RZ);
