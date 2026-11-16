/* RZ — renderowanie na Canvas: teren, grafika proceduralna jednostek i budynków, mgła wojny, minimapa.
 * Nie używa żadnych obrazków zewnętrznych: wszystko powstaje z prymitywów rysunkowych. */
(function (R) {
  'use strict';

  var T = R.TILE;
  var GRASS = ['#6d9b3d', '#72a343', '#668f36'];
  var DIRT = '#a88a5a';
  var WATER = '#2c6b99';
  var WAVE = '#5f9fca';

  // Teren statyczny rysowany raz, potem tylko wycinany z bufora.
  function buildTerrain(map) {
    var cv = document.createElement('canvas');
    cv.width = map.w * T; cv.height = map.h * T;
    var g = cv.getContext('2d');
    for (var j = 0; j < map.h; j++) {
      for (var i = 0; i < map.w; i++) {
        var t = map.terrain[j * map.w + i], x = i * T, y = j * T, h = R.hash(i, j, map.w);
        if (t === R.TERRAIN.WATER) {
          g.fillStyle = WATER; g.fillRect(x, y, T, T);
          g.strokeStyle = WAVE; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x + 4, y + 10 + h * 8); g.quadraticCurveTo(x + 16, y + 6 + h * 8, x + 28, y + 12 + h * 8); g.stroke();
        } else if (t === R.TERRAIN.DIRT) {
          g.fillStyle = DIRT; g.fillRect(x, y, T, T);
          g.fillStyle = '#7d6239';
          g.beginPath(); g.arc(x + 4 + h * 24, y + 6 + R.hash(j, i, 5) * 20, 1.6, 0, 7); g.fill();
          g.beginPath(); g.arc(x + 10 + R.hash(i, j, 9) * 16, y + 22, 1.2, 0, 7); g.fill();
        } else {
          g.fillStyle = GRASS[Math.floor(h * 3) % 3]; g.fillRect(x, y, T, T);
          if (h > 0.4) {
            g.strokeStyle = '#4f7d2a'; g.lineWidth = 1.2;
            g.beginPath();
            g.moveTo(x + 6 + h * 18, y + 26); g.lineTo(x + 7 + h * 18, y + 22);
            g.moveTo(x + 20 - h * 10, y + 14); g.lineTo(x + 21 - h * 10, y + 10);
            g.stroke();
          }
          if (t === R.TERRAIN.ROCK) {
            g.fillStyle = '#7f7b78'; g.beginPath(); g.ellipse(x + 16, y + 18, 12, 9, 0, 0, 7); g.fill();
            g.fillStyle = '#aaa6a0'; g.beginPath(); g.ellipse(x + 12, y + 14, 4, 3, 0, 0, 7); g.fill();
          }
        }
      }
    }
    return cv;
  }

  // Miniaturka terenu: jeden piksel na kafelek.
  function buildMinimapBase(map) {
    var cv = document.createElement('canvas');
    cv.width = map.w; cv.height = map.h;
    var g = cv.getContext('2d');
    var img = g.createImageData(map.w, map.h);
    var cols = [[77, 122, 44], [140, 112, 64], [31, 95, 139], [106, 106, 106]];
    for (var k = 0; k < map.w * map.h; k++) {
      var c = cols[map.terrain[k]];
      img.data[k * 4] = c[0]; img.data[k * 4 + 1] = c[1]; img.data[k * 4 + 2] = c[2]; img.data[k * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.fillStyle = '#245c1a';
    map.trees.forEach(function (tr) { g.fillRect(tr.x, tr.y, 1, 1); });
    return cv;
  }

  // ---- prymitywy ----
  function shadow(c, x, y, rx, ry) {
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill();
  }
  function hpBar(c, x, y, w, frac) {
    c.fillStyle = '#1b1410'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
    c.fillStyle = frac > 0.6 ? '#4caf50' : (frac > 0.3 ? '#f2c94c' : '#e53935');
    c.fillRect(x - w / 2, y, Math.max(0, w * frac), 3);
  }

  // ---- jednostki ----
  function headgear(c, d, tr) {
    if (d.role === 'worker') {
      c.fillStyle = '#e6c15a';
      c.beginPath(); c.ellipse(0, -11, 7, 2.2, 0, 0, Math.PI * 2); c.fill();
      c.fillRect(-3, -14, 6, 3);
    } else if (d.role === 'infantry') {
      c.fillStyle = '#a7b0b8'; c.beginPath(); c.arc(0, -9, 5, Math.PI, 0); c.fill();
    } else if (d.role === 'ranged') {
      c.fillStyle = '#2d2521'; c.fillRect(-5, -12, 10, 3); c.fillRect(-7, -10, 14, 1.5);
    }
    if (d.plume) {
      c.fillStyle = tr;
      c.beginPath(); c.moveTo(-1, -15); c.quadraticCurveTo(-7, -20, -4, -10); c.quadraticCurveTo(-2, -12, -1, -15); c.fill();
    }
  }
  function weapon(c, d, working) {
    if (d.role === 'worker') {
      c.strokeStyle = '#6b4a2a'; c.lineWidth = 2;
      c.beginPath();
      if (working) { c.moveTo(5, -4); c.lineTo(9, -11); } else { c.moveTo(5, -1); c.lineTo(9, -8); }
      c.stroke();
      c.fillStyle = '#9aa3ac'; c.beginPath(); c.moveTo(8, -12); c.lineTo(11, -10); c.lineTo(9, -7); c.closePath(); c.fill();
    } else if (d.role === 'infantry') {
      c.strokeStyle = '#7a5a3a'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(-7, -17); c.lineTo(-7, 9); c.stroke();
      c.fillStyle = '#c8cdd2'; c.beginPath(); c.moveTo(-7, -21); c.lineTo(-9.5, -15); c.lineTo(-4.5, -15); c.closePath(); c.fill();
    } else if (d.role === 'ranged') {
      c.strokeStyle = '#3a2a1a'; c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(-3, 0); c.lineTo(9, -5); c.stroke();
      c.fillStyle = '#5c4632'; c.beginPath(); c.arc(-3, 1, 2.2, 0, 7); c.fill();
    }
  }
  function foot(c, d, f, tr, swing, tp) {
    var lx = swing * 2.5;
    c.strokeStyle = '#3b2a1c'; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(-3, 4); c.lineTo(-3 + lx, 10); c.moveTo(3, 4); c.lineTo(3 - lx, 10); c.stroke();
    c.fillStyle = f; c.fillRect(-5, -4, 10, 9);
    c.fillStyle = tr; c.fillRect(-5, 1, 10, 2);
    c.fillStyle = '#e9c7a0'; c.beginPath(); c.arc(0, -8, 4, 0, 7); c.fill();
    headgear(c, d, tr);
    weapon(c, d, tp);
  }
  function horse(c, d, f, tr, swing) {
    var lx = swing * 3;
    c.strokeStyle = '#3d2614'; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-6, 6); c.lineTo(-6 + lx, 11); c.moveTo(-3, 6); c.lineTo(-3 - lx, 11);
    c.moveTo(5, 6); c.lineTo(5 - lx, 11); c.moveTo(8, 6); c.lineTo(8 + lx, 11);
    c.stroke();
    if (d.wings) {
      c.fillStyle = 'rgba(245,245,240,0.9)';
      c.beginPath(); c.ellipse(-8, -14, 8, 3.2, -0.6, 0, 7); c.fill();
      c.beginPath(); c.ellipse(-7, -10, 7, 2.6, -0.3, 0, 7); c.fill();
    }
    c.fillStyle = '#7b4f2b';
    c.beginPath(); c.ellipse(0, 3, 10, 5, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(6, 0); c.lineTo(11, -8); c.lineTo(14, -7); c.lineTo(9, 4); c.closePath(); c.fill();
    c.beginPath(); c.ellipse(13, -8, 3.5, 2.6, -0.3, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3d2614'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-10, 1); c.quadraticCurveTo(-15, 2, -13, 7); c.stroke();
    if (d.elite) {
      c.strokeStyle = '#d8d8d8'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(-2, -8); c.lineTo(-16, -26); c.stroke();
      c.fillStyle = tr; c.beginPath(); c.arc(-16, -26, 1.6, 0, 7); c.fill();
    }
    c.fillStyle = f; c.fillRect(-4, -7, 8, 9);
    c.fillStyle = tr; c.fillRect(-4, -4, 8, 2);
    c.fillStyle = '#e9c7a0'; c.beginPath(); c.arc(0, -10, 3.2, 0, 7); c.fill();
    c.fillStyle = '#3a2a20'; c.fillRect(-4, -14, 8, 3);
  }
  function cannon(c, f) {
    c.fillStyle = '#5b3a22'; c.fillRect(-8, 2, 16, 5);
    c.save(); c.translate(-2, 2); c.rotate(-0.35);
    c.fillStyle = '#2c2c2c'; c.fillRect(-4, -6, 18, 5);
    c.fillStyle = '#4a4a4a'; c.fillRect(12, -7, 3, 7);
    c.restore();
    c.fillStyle = '#3b2a1a';
    c.beginPath(); c.arc(-6, 8, 3.5, 0, 7); c.arc(6, 8, 3.5, 0, 7); c.fill();
    c.fillStyle = f; c.fillRect(-14, -4, 6, 7);
    c.fillStyle = '#e9c7a0'; c.beginPath(); c.arc(-11, -6, 3, 0, 7); c.fill();
  }
  function drawUnit(c, u, px, py, t, pl, sel, own) {
    var d = u.def, ph = u.id * 1.7;
    var bob = u.moving ? Math.abs(Math.sin(t * 12 + ph)) * 1.5 : 0;
    var swing = u.moving ? Math.sin(t * 12 + ph) : 0;
    c.save();
    c.translate(Math.round(px), Math.round(py - bob));
    if (sel) {
      c.strokeStyle = own ? '#7CFC00' : '#ff5050'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(0, 9, 11, 5, 0, 0, Math.PI * 2); c.stroke();
    }
    shadow(c, 0, 9, 9, 4);
    if (d.role === 'cavalry') horse(c, d, pl.color, pl.trim, swing);
    else if (d.role === 'artillery') cannon(c, pl.color);
    else foot(c, d, pl.color, pl.trim, swing, !!u.building);
    c.restore();
    if (u.hp < u.maxHp || sel) hpBar(c, Math.round(px), Math.round(py) - 22, 24, u.hp / u.maxHp);
  }

  // ---- budynki ----
  function roof(c, x, y, w, h, color, trim) {
    c.fillStyle = color;
    c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w / 2, y); c.lineTo(x + w, y + h); c.closePath(); c.fill();
    c.strokeStyle = trim; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x + 3, y + h - 2); c.lineTo(x + w / 2, y + 4); c.lineTo(x + w - 3, y + h - 2); c.stroke();
  }
  function box(c, x, y, w, h, color) {
    c.fillStyle = color; c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(40,28,18,0.8)'; c.lineWidth = 1.5; c.strokeRect(x, y, w, h);
  }
  function flag(c, x, y, color, t) {
    c.strokeStyle = '#3b2a1c'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 22); c.stroke();
    var wave = Math.sin(t * 3) * 2;
    c.fillStyle = color;
    c.beginPath(); c.moveTo(x, y - 22); c.lineTo(x + 12, y - 18 + wave); c.lineTo(x, y - 14); c.closePath(); c.fill();
  }
  function smoke(c, x, y, t) {
    for (var k = 0; k < 3; k++) {
      var p = (t * 0.6 + k / 3) % 1;
      c.fillStyle = 'rgba(200,200,200,' + (0.5 * (1 - p)).toFixed(3) + ')';
      c.beginPath(); c.arc(x + p * 8, y - p * 22, 3 + p * 3, 0, 7); c.fill();
    }
  }
  function drawBuildingBody(c, b, x, y, S, t, pl) {
    var f = pl.color, tr = pl.trim, k = S / 64;
    switch (b.type) {
      case 'hall':
        box(c, x + 6 * k, y + 26 * k, S - 12 * k, 34 * k, '#e6d7b2');
        roof(c, x + 2, y + 6 * k, S - 4, 26 * k, f, tr);
        box(c, x + S / 2 - 6, y + S - 18 * k, 12, 16 * k, '#4a3320');
        flag(c, x + S / 2, y + 4, tr, t);
        break;
      case 'house':
        box(c, x + S * 0.18, y + S * 0.42, S * 0.64, S * 0.4, '#9a6a3c');
        roof(c, x + S * 0.12, y + S * 0.18, S * 0.76, S * 0.3, '#c99c42', '#8a6a22');
        box(c, x + S * 0.56, y + S * 0.22, 6, 12, '#5b4330');
        smoke(c, x + S * 0.58, y + S * 0.22, t);
        box(c, x + S * 0.38, y + S * 0.6, S * 0.14, S * 0.22, '#4a3320');
        break;
      case 'lumber':
        box(c, x + 6, y + S * 0.4, S - 12, S * 0.46, '#8c5e32');
        roof(c, x + 2, y + S * 0.18, S - 4, S * 0.26, '#7b4c24', f);
        c.fillStyle = '#7a4c24';
        for (var r = 0; r < 3; r++) { c.beginPath(); c.arc(x + 12 + r * 9, y + S - 8, 4, 0, 7); c.fill(); }
        c.fillStyle = f; c.fillRect(x + S / 2 - 5, y + S * 0.5, 10, 5);
        break;
      case 'farm':
        c.fillStyle = '#c9b04a'; c.fillRect(x + 2, y + 2, S - 4, S - 4);
        c.strokeStyle = '#8a7a2a'; c.lineWidth = 1.5;
        for (var s = 0; s < 6; s++) { c.beginPath(); c.moveTo(x + 4 + s * 10, y + 4); c.lineTo(x + 4 + s * 10, y + S - 4); c.stroke(); }
        box(c, x + 4, y + 4, S * 0.34, S * 0.32, '#8c5e32');
        roof(c, x + 2, y + 4, S * 0.4, S * 0.14, f, tr);
        break;
      case 'barracks':
        box(c, x + 4, y + S * 0.42, S - 8, S * 0.5, '#8d8577');
        roof(c, x + 2, y + S * 0.16, S - 4, S * 0.3, f, tr);
        flag(c, x + 10, y + S * 0.44, tr, t);
        flag(c, x + S - 10, y + S * 0.44, tr, t + 1);
        box(c, x + S * 0.4, y + S * 0.62, S * 0.2, S * 0.3, '#3d2e1f');
        break;
      case 'stable':
        box(c, x + 4, y + S * 0.4, S - 8, S * 0.48, '#8c5e32');
        roof(c, x + 2, y + S * 0.16, S - 4, S * 0.28, f, tr);
        c.strokeStyle = '#e8dcc0'; c.lineWidth = 2;
        for (var h = 0; h < 3; h++) { c.beginPath(); c.moveTo(x + 4, y + S * (0.6 + h * 0.12)); c.lineTo(x + S - 4, y + S * (0.6 + h * 0.12)); c.stroke(); }
        break;
      case 'workshop':
        box(c, x + 4, y + S * 0.4, S - 8, S * 0.5, '#8d8577');
        roof(c, x + 2, y + S * 0.16, S - 4, S * 0.26, '#5a4a3a', f);
        box(c, x + S - 16, y + S * 0.18, 8, 16, '#4a3a2e');
        smoke(c, x + S - 12, y + S * 0.18, t);
        c.strokeStyle = '#3b2a1a'; c.lineWidth = 3;
        c.beginPath(); c.arc(x + S * 0.3, y + S * 0.7, 7, 0, 7); c.stroke();
        break;
      case 'forge':
        box(c, x + 4, y + S * 0.4, S - 8, S * 0.5, '#7d766c');
        roof(c, x + 2, y + S * 0.16, S - 4, S * 0.26, '#4a4038', f);
        var glow = c.createRadialGradient(x + S * 0.66, y + S * 0.7, 2, x + S * 0.66, y + S * 0.7, S * 0.3);
        glow.addColorStop(0, 'rgba(255,170,60,' + (0.7 + Math.sin(t * 9) * 0.2).toFixed(3) + ')');
        glow.addColorStop(1, 'rgba(255,120,30,0)');
        c.fillStyle = glow; c.fillRect(x, y, S, S);
        c.fillStyle = '#2b2b2b'; c.fillRect(x + S * 0.56, y + S * 0.62, S * 0.2, 6);
        break;
      case 'tower':
        box(c, x + S * 0.28, y + S * 0.12, S * 0.44, S * 0.84, '#8d8577');
        for (var m = 0; m < 3; m++) c.fillRect(x + S * 0.28 + m * S * 0.16, y + S * 0.04, S * 0.1, S * 0.1);
        flag(c, x + S / 2, y + S * 0.08, f, t);
        c.fillStyle = '#2b2b2b'; c.fillRect(x + S * 0.42, y + S * 0.5, S * 0.16, S * 0.2);
        break;
      case 'tabor':
        c.fillStyle = '#e8dcc0';
        c.beginPath(); c.ellipse(x + S / 2, y + S / 2, S * 0.36, S * 0.3, 0, 0, 7); c.fill();
        c.fillStyle = f; c.beginPath(); c.ellipse(x + S / 2, y + S / 2, S * 0.2, S * 0.16, 0, 0, 7); c.fill();
        c.fillStyle = tr; c.fillRect(x + S / 2 - 2, y + S * 0.1, 4, S * 0.8);
        [[0.1, 0.2], [0.7, 0.1], [0.05, 0.7], [0.62, 0.7]].forEach(function (p) {
          box(c, x + S * p[0], y + S * p[1], S * 0.22, S * 0.16, '#6b4a2a');
          c.fillStyle = '#2b2b2b'; c.beginPath(); c.arc(x + S * (p[0] + 0.04), y + S * (p[1] + 0.16), 2.5, 0, 7); c.fill();
        });
        break;
      default:
        box(c, x + 4, y + 4, S - 8, S - 8, '#9a8a70');
    }
  }
  function drawBuilding(c, b, x, y, t, pl, sel, own) {
    var S = b.size * T;
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x + 4, y + S - 6, S - 4, 8);
    if (!b.complete) c.globalAlpha = 0.5 + 0.5 * b.progress;
    drawBuildingBody(c, b, x, y, S, t, pl);
    c.restore();
    if (!b.complete) {
      c.strokeStyle = '#8b6a3a'; c.lineWidth = 2;
      c.strokeRect(x + 3, y + 3, S - 6, S - 6);
      c.fillStyle = '#1b1410'; c.fillRect(x + 4, y + S - 10, S - 8, 6);
      c.fillStyle = '#f2c94c'; c.fillRect(x + 4, y + S - 10, (S - 8) * b.progress, 6);
    }
    if (sel) {
      c.strokeStyle = own ? '#7CFC00' : '#ff5050'; c.lineWidth = 2;
      c.strokeRect(x - 1, y - 1, S + 2, S + 2);
    }
    if (b.hp < b.maxHp || sel) hpBar(c, x + S / 2, y - 8, S - 8, b.hp / b.maxHp);
    if (b.queue && b.queue.length && b.complete) {
      var q = b.queue[0];
      c.fillStyle = '#1b1410'; c.fillRect(x + 2, y + 2, S - 4, 4);
      c.fillStyle = '#7ec8ff'; c.fillRect(x + 2, y + 2, (S - 4) * (1 - q.left / q.total), 4);
    }
  }

  // ---- zasoby ----
  function drawRes(c, e, x, y) {
    if (e.sub === 'mine') {
      var S = e.size * T;
      c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(x + 2, y + S - 4, S - 2, 6);
      c.fillStyle = '#7a6e5c'; c.beginPath(); c.ellipse(x + S / 2, y + S / 2 + 2, S * 0.46, S * 0.36, 0, 0, 7); c.fill();
      c.fillStyle = '#5d5345'; c.beginPath(); c.ellipse(x + S / 2 + 4, y + S / 2 + 6, S * 0.2, S * 0.12, 0, 0, 7); c.fill();
      var fill = e.amount / e.maxAmount;
      c.fillStyle = '#f2c94c';
      for (var k = 0; k < 4 * fill + 1; k++) {
        var gx = x + S * (0.3 + 0.18 * ((k * 7) % 3)), gy = y + S * (0.35 + 0.14 * ((k * 5) % 3));
        c.beginPath(); c.arc(gx, gy, 2.4, 0, 7); c.fill();
      }
      return;
    }
    var h = R.hash(e.tx, e.ty, 3);
    var s = 0.55 + 0.45 * (e.amount / e.maxAmount);
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.beginPath(); c.ellipse(x + T / 2, y + T - 4, 10 * s, 4 * s, 0, 0, 7); c.fill();
    c.fillStyle = '#5a3d20'; c.fillRect(x + T / 2 - 2, y + T / 2, 4, T / 2 - 3);
    var greens = ['#2e6b2a', '#3a7d33', '#25591f'];
    c.fillStyle = greens[Math.floor(h * 3) % 3];
    c.beginPath(); c.arc(x + T / 2, y + T / 2 - 2, 12 * s, 0, 7); c.fill();
    c.fillStyle = '#4c9a3f';
    c.beginPath(); c.arc(x + T / 2 - 3 * h, y + T / 2 - 6, 6 * s, 0, 7); c.fill();
  }

  // ---- efekty ----
  function drawFx(c, f, vx, vy) {
    var a = Math.max(0, f.t / f.max);
    if (f.k === 'shot') {
      c.strokeStyle = 'rgba(245,235,200,' + (0.9 * a).toFixed(3) + ')';
      c.lineWidth = f.ranged ? 1.2 : 2;
      c.beginPath();
      c.moveTo(f.x1 * T - vx, f.y1 * T - vy - 6);
      c.lineTo(f.x2 * T - vx, f.y2 * T - vy - 6);
      c.stroke();
    } else if (f.k === 'boom') {
      var r = (1 - a) * (f.big ? 26 : 14) + 3;
      c.strokeStyle = 'rgba(255,140,60,' + a.toFixed(3) + ')'; c.lineWidth = 3;
      c.beginPath(); c.arc(f.x * T - vx, f.y * T - vy, r, 0, 7); c.stroke();
      c.fillStyle = 'rgba(60,50,40,' + (a * 0.6).toFixed(3) + ')';
      for (var k = 0; k < 5; k++) {
        var ang = k * 1.3 + f.x;
        c.beginPath(); c.arc(f.x * T - vx + Math.cos(ang) * r, f.y * T - vy + Math.sin(ang) * r, 2.5, 0, 7); c.fill();
      }
    } else if (f.k === 'done') {
      c.strokeStyle = 'rgba(255,230,120,' + a.toFixed(3) + ')'; c.lineWidth = 2;
      c.beginPath(); c.arc(f.x * T - vx, f.y * T - vy, (1 - a) * 40 + 8, 0, 7); c.stroke();
    }
  }

  // ---- renderer ----
  R.createRenderer = function (canvas, G) {
    var c = canvas.getContext('2d');
    var map = G.map;
    var terrain = buildTerrain(map);
    var MAPW = map.w * T, MAPH = map.h * T;
    var vw = canvas.width, vh = canvas.height;
    var cam = { x: 0, y: 0 };

    function clampCam() {
      cam.x = R.clamp(cam.x, 0, Math.max(0, MAPW - vw));
      cam.y = R.clamp(cam.y, 0, Math.max(0, MAPH - vh));
    }
    function center(tx, ty) { cam.x = tx * T - vw / 2; cam.y = ty * T - vh / 2; clampCam(); }
    function resize(w, h) { canvas.width = w; canvas.height = h; vw = w; vh = h; clampCam(); }
    function worldOf(sx, sy) { return { x: (sx + cam.x) / T, y: (sy + cam.y) / T }; }

    function draw(v) {
      var t = v.t || 0;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#120d09';
      c.fillRect(0, 0, vw, vh);
      var sx = Math.max(0, Math.floor(cam.x)), sy = Math.max(0, Math.floor(cam.y));
      var ex = Math.min(MAPW, Math.ceil(cam.x + vw)), ey = Math.min(MAPH, Math.ceil(cam.y + vh));
      if (ex > sx && ey > sy) c.drawImage(terrain, sx, sy, ex - sx, ey - sy, sx - cam.x, sy - cam.y, ex - sx, ey - sy);

      var list = [];
      G.ents.forEach(function (e) {
        if (e.dead || !G.visible(e)) return;
        var px = e.x * T - cam.x, py = e.y * T - cam.y;
        if (px < -80 || py < -80 || px > vw + 80 || py > vh + 80) return;
        list.push(e);
      });
      list.sort(function (a, b) {
        var ya = a.kind === 'bld' ? (a.ty + a.size) * T : a.y * T;
        var yb = b.kind === 'bld' ? (b.ty + b.size) * T : b.y * T;
        return ya - yb;
      });
      var selSet = new Set(v.sel || []);
      list.forEach(function (e) {
        var pl = G.players[e.owner] || { color: '#777', trim: '#ccc' };
        var own = e.owner === G.me;
        var sel = selSet.has(e.id);
        if (e.kind === 'res') {
          drawRes(c, e, e.tx * T - cam.x, e.ty * T - cam.y);
        } else if (e.kind === 'bld') {
          drawBuilding(c, e, e.tx * T - cam.x, e.ty * T - cam.y, t, pl, sel, own);
        } else {
          drawUnit(c, e, e.x * T - cam.x, e.y * T - cam.y, t, pl, sel, own);
        }
      });

      // Mgła wojny: nieodkryte jest czarne, odkryte-niewidoczne przyciemnione.
      var i0 = Math.max(0, Math.floor(cam.x / T)), j0 = Math.max(0, Math.floor(cam.y / T));
      var i1 = Math.min(map.w - 1, Math.floor((cam.x + vw) / T)), j1 = Math.min(map.h - 1, Math.floor((cam.y + vh) / T));
      for (var j = j0; j <= j1; j++) {
        for (var i = i0; i <= i1; i++) {
          var f = map.fog[j * map.w + i];
          if (f === 2) continue;
          c.fillStyle = f === 0 ? '#000' : 'rgba(0,0,0,0.45)';
          c.fillRect(i * T - cam.x, j * T - cam.y, T + 1, T + 1);
        }
      }

      (G.fx || []).forEach(function (f) { drawFx(c, f, cam.x, cam.y); });

      if (v.ghost) {
        var gh = v.ghost, S = R.BUILDINGS[gh.type].size;
        c.fillStyle = gh.valid ? 'rgba(90,220,90,0.35)' : 'rgba(230,60,60,0.35)';
        c.fillRect(gh.tx * T - cam.x, gh.ty * T - cam.y, S * T, S * T);
        c.strokeStyle = gh.valid ? '#7CFC00' : '#ff5050'; c.lineWidth = 2;
        c.strokeRect(gh.tx * T - cam.x, gh.ty * T - cam.y, S * T, S * T);
      }
      if (v.drag) {
        var d = v.drag;
        c.strokeStyle = '#f2e27a'; c.lineWidth = 1.5; c.setLineDash([6, 4]);
        c.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
        c.setLineDash([]);
      }
    }

    return { draw: draw, center: center, resize: resize, cam: cam, worldOf: worldOf, clampCam: clampCam, vw: function () { return vw; }, vh: function () { return vh; } };
  };

  // Minimapa: teren, mgła, jednostki i zarys widoku. Kliknięcie przesuwa kamerę.
  R.createMinimap = function (canvas, G) {
    var c = canvas.getContext('2d');
    var map = G.map;
    var base = buildMinimapBase(map);
    c.imageSmoothingEnabled = false;
    function draw(cam, vw, vh) {
      var sx = canvas.width / map.w, sy = canvas.height / map.h;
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
        c.fillRect(e.x * sx - s / 2, e.y * sy - s / 2, s, s);
      });
      c.strokeStyle = '#fff'; c.lineWidth = 1;
      c.strokeRect(cam.x / T * sx, cam.y / T * sy, vw / T * sx, vh / T * sy);
    }
    function toTile(px, py) { return { x: px / canvas.width * map.w, y: py / canvas.height * map.h }; }
    return { draw: draw, toTile: toTile };
  };
})(RZ);
