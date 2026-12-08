/* RZ — sterowanie i pętla gry: mysz, klawiatura, rozkazy, ruch kamery, start i koniec rozgrywki. */
(function (R) {
  'use strict';


  var app = R.App = {};
  var BOTTOM = 168;                        // wysokość panelu dolnego w pikselach (zgodna z #bottom w index.html)
  var canvas, miniCanvas, renderer, minimap, G = null, cfg = null, overShown = false;
  var S = {
    sel: [], mode: null, buildType: null, groups: {}, drag: null,
    mx: -1, my: -1, inside: false, keys: {}, scroll: 520, t: 0, mouseDown: false
  };
  var acc = 0, last = 0, hudT = 0, screen = 'menu', cssW = 0, cssH = 0;

  function me() { return G ? G.players[G.me] : null; }
  function selEnts() {
    return S.sel.map(function (id) { return G.ents.get(id); }).filter(function (e) { return !!e && !e.dead; });
  }
  function selOwn(kind) {
    return selEnts().filter(function (e) { return e.owner === G.me && (!kind || e.kind === kind); });
  }
  function msg(text) { G.log.push({ t: G.t, owner: G.me, text: text }); }
  function world(sx, sy) { return renderer.worldOf(sx, sy); }
  function canvasPos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // Obiekt (jednostka, budynek lub zasób) pod kursorem.
  function pickAt(sx, sy) {
    return renderer ? renderer.pick(sx, sy) : null;
  }

  function selectUnits(list, add) {
    var ids = list.map(function (e) { return e.id; });
    S.sel = add ? S.sel.concat(ids.filter(function (id) { return S.sel.indexOf(id) < 0; })) : ids;
  }

  // Prostokąt zaznaczania liczony na ekranie: w rzucie izometrycznym prostokąt ekranu
  // to romb w świecie, więc porównujemy pozycje obiektów z prostokątem na ekranie.
  function boxSelect(x0, y0, x1, y1, add) {
    var l = Math.min(x0, x1), r = Math.max(x0, x1), t = Math.min(y0, y1), b = Math.max(y0, y1);
    var units = [], blds = [];
    G.ents.forEach(function (e) {
      if (e.dead || e.owner !== G.me || !G.visible(e)) return;
      if (e.kind !== 'unit' && e.kind !== 'bld') return;
      var p = renderer.screenOf(e.x, e.y, 0.5);
      if (!p || p.x < l || p.x > r || p.y < t || p.y > b) return;
      if (e.kind === 'unit') units.push(e); else blds.push(e);
    });
    if (units.length) selectUnits(units, add);
    else if (blds.length) selectUnits([blds[0]], add);
    else if (!add) S.sel = [];
  }

  function clickSelect(sx, sy, add) {
    var e = pickAt(sx, sy);
    if (!e) { if (!add) S.sel = []; return; }
    if (e.kind === 'unit' && e.owner === G.me && add) {
      var idx = S.sel.indexOf(e.id);
      if (idx >= 0) S.sel.splice(idx, 1); else S.sel.push(e.id);
      return;
    }
    S.sel = [e.id];
  }

  function placeBuilding() {
    var type = S.buildType, size = R.BUILDINGS[type].size, w = world(S.mx, S.my);
    var tx = Math.round(w.x - size / 2), ty = Math.round(w.y - size / 2);
    var workers = selOwn('unit').filter(function (u) { return u.def.role === 'worker'; });
    if (!workers.length) { msg('Wybierz pracownika, aby stawiać budynki.'); return; }
    workers.sort(function (a, b) { return Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty); });
    var r = G.place(G.me, type, tx, ty, workers.slice(0, 3), false);
    if (r.err) { msg(r.err); return; }
    msg('Rozpoczęto budowę: ' + R.BUILDINGS[type].name + '.');
    S.mode = null; S.buildType = null;
  }

  function attackAt(sx, sy) {
    var units = selOwn('unit').filter(function (u) { return u.def.dmg > 0; });
    var target = pickAt(sx, sy);
    if (target && target.owner >= 0 && target.owner !== G.me && (target.kind === 'unit' || target.kind === 'bld')) {
      G.cmd.attack(units, target);
    } else {
      var w = world(sx, sy);
      G.cmd.move(units, w.x, w.y, true);
    }
    S.mode = null;
  }

  // Prawy przycisk: kontekstowy rozkaz dla zaznaczonych jednostek.
  function contextOrder(sx, sy) {
    var w = world(sx, sy);
    var units = selOwn('unit');
    var blds = selOwn('bld');
    if (!units.length) {
      if (blds.length) { G.cmd.rally(blds, w.x, w.y); msg('Ustawiono punkt zbiórki.'); }
      return;
    }
    var target = pickAt(sx, sy);
    var workers = units.filter(function (u) { return u.def.role === 'worker'; });
    var military = units.filter(function (u) { return u.def.role !== 'worker'; });
    if (target && target.owner >= 0 && target.owner !== G.me) {
      G.cmd.attack(units, target);
      renderer.ping(target.x, target.y, '#ff6a5a');
      return;
    }
    if (target && target.kind === 'res' && workers.length) {
      renderer.ping(target.x, target.y, '#f2d878');
      G.cmd.gather(workers, target);
      G.cmd.move(military, target.x, target.y, false);
      return;
    }
    if (target && target.kind === 'bld' && target.owner === G.me && !target.complete && workers.length) {
      G.cmd.build(workers, target);
      G.cmd.move(military, target.x, target.y, false);
      return;
    }
    if (target && target.kind === 'bld' && target.owner === G.me && target.complete) {
      var carrying = workers.filter(function (u) { return u.carryAmt > 0; });
      if (carrying.length) {
        G.cmd.returnCargo(carrying);
        G.cmd.move(workers.filter(function (u) { return u.carryAmt <= 0; }).concat(military), w.x, w.y, false);
        return;
      }
    }
    G.cmd.move(units, w.x, w.y, false);
    renderer.ping(w.x, w.y, '#b9ffad');
  }

  // Działania z panelu poleceń (przyciski w HUD).
  app.teamOf = function (owner) { return renderer ? renderer.teams[owner] : null; };
  app.act = function (name, x) {
    if (!G || G.over) return;
    var units = selOwn('unit'), blds = selOwn('bld');
    switch (name) {
      case 'build': S.mode = 'build'; S.buildType = x; break;
      case 'attack': S.mode = 'attack'; break;
      case 'hold': G.cmd.hold(units.filter(function (u) { return u.def.role !== 'worker'; })); break;
      case 'stop': G.cmd.stop(units); S.mode = null; break;
      case 'return': G.cmd.returnCargo(units.filter(function (u) { return u.def.role === 'worker'; })); break;
      case 'train': {
        var err = blds.length === 1 ? G.trainUnit(blds[0], x) : 'Wybierz jeden budynek.';
        if (err) msg(err);
        break;
      }
      case 'research': {
        var rerr = blds.length === 1 ? G.research(blds[0], x) : 'Wybierz kuźnię.';
        if (rerr) msg(rerr);
        break;
      }
      case 'cancel': {
        if (blds.length === 1) {
          var q = G.cancelLast(blds[0]);
          if (q) msg('Anulowano: ' + (q.tech ? R.TECHS[q.tech].name : R.UNIT[q.unit].name) + '.');
        }
        break;
      }
      default: break;
    }
    R.UI.resetRound();
  };

  app.setScroll = function (v) { S.scroll = v; };
  // Klawisz Home: kamera na główną siedzibę (pierwszy Ratusz), a bez niej na pierwszy budynek lub jednostkę.
  function goHome() {
    if (!G || !renderer) return;
    var b = G.bldsOf(G.me), hall = b.filter(function (x) { return x.type === 'hall'; })[0] || b[0];
    if (hall) renderer.center(hall.x, hall.y);
    else { var u0 = G.unitsOf(G.me)[0]; if (u0) renderer.center(u0.x, u0.y); }
  }
  app.goHome = goHome;
  function centerOn(list) {
    if (!list.length) return;
    var x = 0, y = 0;
    list.forEach(function (e) { x += e.x; y += e.y; });
    renderer.center(x / list.length, y / list.length);
  }
  app.toggleFullscreen = function () {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(function () {});
    else document.exitFullscreen().catch(function () {});
  };

  app.startGame = function (c) {
    cfg = c;
    G = R.createGame(c);
    overShown = false;
    renderer = R.createRenderer(canvas, G);
    if (!renderer) {
      // Bez kontekstu Canvas 2D nie ma czym rysować świata; zostajemy w menu z komunikatem.
      G = null;
      var note = document.getElementById('menu-note');
      if (note) note.textContent = 'Ta przeglądarka nie obsługuje Canvas 2D. Zobacz KNOWN_ISSUES.md.';
      R.UI.showScreen('menu');
      return;
    }
    minimap = R.createMinimap(miniCanvas, G);
    S.sel = []; S.mode = null; S.buildType = null; S.drag = null; S.groups = {};
    R.UI.resetRound();
    goHome();
    if (c.intro) msg(c.intro);
    screen = 'game';
    resize();
    R.UI.showScreen('game');
  };
  // Start z ekranem ładowania: grafika (teren, budynki, ikony, pierwsze klatki jednostek) przygotowuje się
  // po kawałku na próbnej kopii gry, z paskiem postępu; potem startuje właściwa gra z gotowych zasobów.
  app.beginGame = function (c) {
    var ld = document.getElementById('loading'), bar = document.getElementById('loading-bar');
    if (!ld) { app.startGame(c); return; }
    ld.classList.remove('hidden');
    if (bar) bar.style.width = '0%';
    var jobs = null, i = 0, token = {};
    app._loading = token;
    function finish() {
      try { app.startGame(c); } finally { ld.classList.add('hidden'); }
    }
    function chunk() {
      if (app._loading !== token) return;
      try {
        if (!jobs) jobs = R.artJobs(R.createGame(c));
        var t0 = performance.now();
        while (i < jobs.length && performance.now() - t0 < 60) jobs[i++]();
        if (bar) bar.style.width = Math.round(100 * i / jobs.length) + '%';
      } catch (e) { i = jobs ? jobs.length : 0; jobs = jobs || []; }
      if (i < jobs.length) window.setTimeout(chunk, 0); else window.setTimeout(finish, 0);
    }
    window.setTimeout(chunk, 30);
  };
  app.toMenu = function () {
    G = null; screen = 'menu';
    R.UI.showScreen('menu');
  };
  app.restart = function () { if (cfg) app.beginGame(cfg); };

  // Symulacja bez pętli klatek (do testów i skryptów).
  app.debugRun = function (seconds) {
    var n = Math.round(seconds / R.STEP);
    for (var i = 0; i < n && G && !G.over; i++) G.step(R.STEP);
    return G ? G.t : 0;
  };
  app.state = function () { return { G: G, S: S, screen: screen, renderer: renderer }; };

  function resize() {
    if (!canvas) return;
    // Płótno ma rozdzielczość ekranu (do 2x na ekranach o dużej gęstości), a renderer liczy w pikselach CSS.
    var w = window.innerWidth, h = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    cssW = w; cssH = Math.max(50, h - BOTTOM);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    if (renderer) renderer.resize(cssW, cssH, dpr);
  }

  // Przewijanie obrazu: strzałki i krawędź ekranu. Prędkość w pikselach ekranu na sekundę
  // (S.scroll), więc przybliżenie nie zmienia tempa ruchu na ekranie.
  function scrollCam(dt) {
    var dx = 0, dy = 0, sp = S.scroll * dt;
    if (S.keys.ArrowLeft) dx -= sp;
    if (S.keys.ArrowRight) dx += sp;
    if (S.keys.ArrowUp) dy -= sp;
    if (S.keys.ArrowDown) dy += sp;
    if (S.inside && !S.drag) {
      var edge = 14;
      if (S.mx < edge) dx -= sp; else if (S.mx > cssW - edge) dx += sp;
      if (S.my < edge) dy -= sp; else if (S.my > cssH - edge) dy += sp;
    }
    // Strzałka w lewo przesuwa kamerę w lewo, czyli obraz w prawo: stąd znak minus.
    if (dx || dy) renderer.panPx(-dx, -dy);
  }

  function view() {
    var v = { sel: S.sel, t: S.t };
    if (S.mode === 'build' && S.buildType && S.inside) {
      var size = R.BUILDINGS[S.buildType].size, w = world(S.mx, S.my);
      var tx = Math.round(w.x - size / 2), ty = Math.round(w.y - size / 2);
      v.ghost = { type: S.buildType, tx: tx, ty: ty, valid: !G.checkBuild(G.me, S.buildType, tx, ty, false) };
    }
    if (S.drag && S.drag.moved) v.drag = { x0: S.drag.x0, y0: S.drag.y0, x1: S.mx, y1: S.my };
    return v;
  }

  function bindInput() {
    canvas.addEventListener('mousemove', function (e) {
      var p = canvasPos(e);
      S.mx = p.x; S.my = p.y; S.inside = true;
      if (S.drag && Math.hypot(p.x - S.drag.x0, p.y - S.drag.y0) > 5) S.drag.moved = true;
    });
    canvas.addEventListener('mouseleave', function () { S.inside = false; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.addEventListener('wheel', function (e) {
      if (screen !== 'game' || !renderer) return;
      e.preventDefault();
      var zp = canvasPos(e);
      renderer.zoom(e.deltaY, zp.x, zp.y);
    }, { passive: false });
    canvas.addEventListener('mousedown', function (e) {
      if (screen !== 'game' || !G) return;
      var p = canvasPos(e);
      S.mx = p.x; S.my = p.y;
      if (e.button === 2) {
        if (S.mode) { S.mode = null; S.buildType = null; R.UI.resetRound(); }
        else contextOrder(p.x, p.y);
        return;
      }
      if (e.button !== 0) return;
      if (S.mode === 'build') { placeBuilding(); R.UI.resetRound(); return; }
      if (S.mode === 'attack') { attackAt(p.x, p.y); R.UI.resetRound(); return; }
      S.drag = { x0: p.x, y0: p.y, moved: false, shift: e.shiftKey };
    });
    window.addEventListener('mouseup', function (e) {
      if (screen !== 'game' || !G || e.button !== 0 || !S.drag) return;
      var d = S.drag;
      S.drag = null;
      if (!d.moved) clickSelect(d.x0, d.y0, d.shift);
      else boxSelect(d.x0, d.y0, S.mx, S.my, d.shift);
      R.UI.resetRound();
    });
    window.addEventListener('keydown', function (e) {
      if (screen !== 'game' || !G) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var k = e.key;
      if (k.indexOf('Arrow') === 0 || k === ' ') e.preventDefault();
      if (k.indexOf('Arrow') === 0) { S.keys[k] = true; return; }
      if (/^[0-9]$/.test(k)) {
        if (e.ctrlKey) { S.groups[k] = S.sel.slice(); msg('Zapisano grupę ' + k + '.'); }
        else if (S.groups[k]) {
          S.sel = S.groups[k].filter(function (id) { var x = G.ents.get(id); return x && !x.dead; });
          // dwukrotne naciśnięcie numeru grupy: kamera na oddział
          if (S.lastGroup === k && S.t - S.lastGroupT < 0.45) centerOn(selEnts());
          S.lastGroup = k; S.lastGroupT = S.t;
        }
        R.UI.resetRound();
        return;
      }
      if (k === 'Home') { e.preventDefault(); goHome(); return; }
      var lk = k.toLowerCase();
      if (k === 'Escape') { S.mode = null; S.buildType = null; S.sel = []; }
      else if (lk === 'a') { if (selOwn('unit').some(function (u) { return u.def.role !== 'worker'; })) S.mode = 'attack'; }
      else if (lk === 's') app.act('stop');
      else if (lk === 'h') app.act('hold');
      else if (k === ' ') {
        var es = selEnts();
        if (es.length) renderer.center(es[0].x, es[0].y);
      }
      R.UI.resetRound();
    });
    window.addEventListener('keyup', function (e) { if (S.keys[e.key]) S.keys[e.key] = false; });
    window.addEventListener('blur', function () { S.keys = {}; });
    window.addEventListener('resize', resize);
    // Minimapa: klik przenosi kamerę, przeciągnięcie przesuwa ją płynnie; prawy przycisk wydaje rozkaz marszu.
    function miniAt(e) {
      var r = miniCanvas.getBoundingClientRect();
      return minimap.toTile((e.clientX - r.left) * miniCanvas.width / r.width, (e.clientY - r.top) * miniCanvas.height / r.height);
    }
    miniCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    miniCanvas.addEventListener('mousedown', function (e) {
      if (!G || screen !== 'game') return;
      e.preventDefault();
      var t = miniAt(e);
      if (e.button === 2) {
        var units = selOwn('unit');
        if (units.length) { G.cmd.move(units, t.x, t.y, units.every(function (u) { return u.def.role !== 'worker'; }) && S.mode === 'attack'); renderer.ping(t.x, t.y); }
        return;
      }
      S.miniDrag = true;
      renderer.center(t.x, t.y);
    });
    window.addEventListener('mousemove', function (e) { if (S.miniDrag && G) { var t = miniAt(e); renderer.center(t.x, t.y); } });
    window.addEventListener('mouseup', function () { S.miniDrag = false; });
  }

  var frameCount = 0;
  function frame(now) {
    var dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (screen === 'game' && G) {
      acc += dt;
      var n = 0;
      while (acc >= R.STEP && n < 8) { G.step(R.STEP); acc -= R.STEP; n++; }
      if (n === 8) acc = 0;
      S.t += dt;
      S.sel = S.sel.filter(function (id) { var e = G.ents.get(id); return !!e && !e.dead; });
      scrollCam(dt);
      renderer.draw(view());
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.2;
        R.UI.hud(G, S, app);
      }
      minimap.draw(renderer);
      if (G.over && !overShown) { overShown = true; R.UI.showOver(G, app); }
      frameCount++;
    }
    window.requestAnimationFrame(frame);
  }

  app.init = function () {
    canvas = document.getElementById('game');
    miniCanvas = document.getElementById('minimap');
    R.UI.init(app);
    bindInput();
    resize();
    R.UI.showScreen('menu');
    window.requestAnimationFrame(function (t) { last = t; frame(t); });
  };
  app.frames = function () { return frameCount; };
  app.centerOn = function (tx, ty) { if (renderer) renderer.center(tx, ty); };
  app.select = function (ids) { S.sel = ids; };
  app.setMode = function (m, type) { S.mode = m; S.buildType = type || null; };
  app.mouse = function (sx, sy) { S.mx = sx; S.my = sy; S.inside = true; };
  app.pickScreen = function (e) { return pickAt(e.x, e.y); };
  app.screenOf = function (x, y, h) { return renderer ? renderer.screenOf(x, y, h) : null; };
  app.pixelAt = function (sx, sy) { return renderer ? renderer.pixelAt(sx, sy) : null; };
  app.focus = function () { return renderer ? renderer.focus() : null; };
  app.renderStats = function () { return renderer ? renderer.stats() : null; };
  app.canvasRect = function () { return canvas.getBoundingClientRect(); };
  app.sel = function () { return S.sel.slice(); };
  app.mode = function () { return S.mode; };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { app.init(); });
  else app.init();
})(RZ);
