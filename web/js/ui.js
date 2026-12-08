/* RZ — interfejs: menu, ustawienia potyczki, kampania, panel HUD, panel poleceń i ekran końca gry. */
(function (R) {
  'use strict';

  var UI = R.UI = {};
  var app = null;
  var $ = function (id) { return document.getElementById(id); };
  // Ustawienia potyczki. mode 'world': świat z generatora (szablon, rozmiar, ziarno, 2–8 graczy);
  // mode 'classic': trzy mapy z 0.6.0 (dwóch graczy).
  var setup = { faction: 'rz', map: 'mazowsze', level: 'normal', opp: 'random', mode: 'world', template: 'mazowsze', size: 'm', seed: '',
    team: 1, ais: [{ faction: 'random', level: 'normal', team: 2 }], baseDist: 'mid', forest: 1, gold: 1, pop: 200, fog: true };
  var cmdSig = '';
  var msgSig = '';
  var objSig = '';
  var infoSig = '';
  var UNIT_SLOTS = ['worker', 'infantry', 'ranged', 'cavalry', 'artillery', 'elite'];

  function costText(cost) {
    var parts = [];
    R.RESOURCES.forEach(function (k) { if (cost[k]) parts.push(R.RES_NAMES[k] + ' ' + cost[k]); });
    return parts.length ? parts.join(', ') : 'bezpłatnie';
  }
  function mmss(t) {
    var s = Math.floor(t), m = Math.floor(s / 60);
    return (m < 10 ? '0' : '') + m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }
  // Ikona jednostki lub budynku w barwach gracza (wypalana z tego samego modelu co sprite w grze).
  function icon(kind, id, owner, G, size) {
    var team = app.teamOf ? app.teamOf(owner) : null, P = G.players[owner];
    if (!team || !P || !R.Art) return '';
    try { return '<img alt="" src="' + R.Art.icon(kind, id, P.faction, team, size || 56) + '">'; } catch (e) { return ''; }
  }
  function hpHtml(e) {
    var f = Math.max(0, e.hp / e.maxHp);
    return '<div class="hp"><i class="' + (f > 0.6 ? '' : (f > 0.3 ? 'mid' : 'low')) + '" style="width:' + Math.round(f * 100) + '%"></i></div>';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  UI.init = function (a) {
    app = a;
    document.body.addEventListener('click', onClick);
    renderSetup();
    renderCampaign();
    window.setTimeout(menuArt, 80);
  };

  // Ilustracja w menu: dwór i husaria wypalone z tych samych modeli co w grze, w dużej skali.
  function menuArt() {
    var cv = $('menu-art');
    if (!cv || !R.Bake || !R.Models) return;
    try {
      var g = cv.getContext('2d'), B = R.Bake, X = R.Models, F = R.FACTIONS.rz, team = { color: F.color, trim: F.trim };
      var gr = g.createRadialGradient(310, 400, 20, 310, 400, 330);
      gr.addColorStop(0, 'rgba(120,158,74,1)'); gr.addColorStop(0.75, 'rgba(84,122,54,0.95)'); gr.addColorStop(1, 'rgba(40,60,30,0)');
      g.save(); g.translate(310, 400); g.scale(1, 0.5); g.translate(-310, -400); g.fillStyle = gr; g.fillRect(0, 0, 620, 800); g.restore();
      var put = function (mesh, q, x, y, outline) { var r = B.render(mesh, { q: q, ss: 2, outline: outline }); g.drawImage(B.toCanvas(r), x - r.ax, y - r.ay); };
      put(X.building('hall', 'rz', team), 2.1, 250, 330);
      put(X.tree(0, 1), 2.1, 70, 380); put(X.tree(1, 0), 2.1, 560, 330); put(X.tree(2, 2), 2.1, 520, 300);
      put(X.unit(R.UNIT['rz.infantry'], team, 'idle', 0, Math.PI * 0.4), 3.4, 150, 440, 0.6);
      put(X.unit(R.UNIT['rz.ranged'], team, 'idle', 0, Math.PI * 0.3), 3.4, 215, 462, 0.6);
      put(X.unit(R.UNIT['rz.elite'], team, 'walk', 0.18, Math.PI * 0.42), 3.6, 420, 450, 0.6);
    } catch (e) { /* ilustracja jest ozdobą: błąd nie może zatrzymać menu */ }
  }

  UI.showScreen = function (name) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.add('hidden');
    var hud = $('hud');
    if (name === 'game') {
      hud.classList.remove('hidden');
    } else {
      hud.classList.add('hidden');
      var el = $('screen-' + name);
      if (el) el.classList.remove('hidden');
    }
    if (name === 'over') { /* panel końcowy pokazuje się w showOver */ }
    if (name === 'setup') renderSetup();
    if (name === 'options' && $('opt-cache')) $('opt-cache').value = String(R.terrainCacheMB || R.TERRAIN_CACHE_MB);
  };

  function onClick(e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el || el.disabled) return;
    var act = el.getAttribute('data-act'), arg = el.getAttribute('data-arg');
    switch (act) {
      case 'go': UI.showScreen(arg); break;
      case 'setup-faction': setup.faction = arg; renderSetup(); break;
      case 'setup-map': setup.map = arg; setup.mode = 'classic'; setup.ais = setup.ais.slice(0, 1); renderSetup(); break;
      case 'setup-tpl': setup.template = arg; setup.mode = 'world'; renderSetup(); break;
      case 'setup-size': setup.size = arg; renderSetup(); break;
      case 'setup-level': setup.level = arg; setup.ais.forEach(function (a) { a.level = arg; }); renderSetup(); break;
      case 'setup-opp': setup.opp = arg; if (setup.ais[0]) setup.ais[0].faction = arg; renderSetup(); break;
      case 'setup-add': if (setup.mode === 'world' && setup.ais.length < 7) setup.ais.push({ faction: 'random', level: setup.level, team: arg === 'ally' ? setup.team : nextTeam() }); renderSetup(); break;
      case 'setup-del': setup.ais.splice(parseInt(arg, 10), 1); if (!setup.ais.length) setup.ais.push({ faction: 'random', level: setup.level, team: 2 }); renderSetup(); break;
      case 'setup-teams': teamPreset(arg); renderSetup(); break;
      case 'setup-opt': { var kv = arg.split(':'); setup[kv[0]] = kv[0] === 'baseDist' ? kv[1] : (kv[0] === 'fog' ? kv[1] === '1' : parseFloat(kv[1])); renderSetup(); break; }
      case 'setup-reseed': setup.seed = String(Math.floor(Math.random() * 900000) + 100000); renderSetup(); break;
      case 'start-skirmish': app.beginGame(skirmishCfg()); break;
      case 'start-mission': showBrief(arg); break;
      case 'brief-go': if (briefId !== null) app.beginGame(missionCfg(briefId)); break;
      case 'next-mission': {
        var cur = app.state().G && app.state().G.scenario ? app.state().G.scenario.def.id : 0;
        var nx = nextOf(cur);
        if (nx !== null) showBrief(nx); else UI.showScreen('campaign');
        break;
      }
      case 'exit': $('menu-note').textContent = 'W wersji przeglądarkowej zamknij po prostu kartę lub okno.'; break;
      case 'fullscreen': app.toggleFullscreen(); break;
      case 'scroll': app.setScroll(parseInt(arg, 10)); break;
      case 'to-menu': app.toMenu(); break;
      case 'again': app.restart(); break;
      case 'act': app.act(arg, el.getAttribute('data-x')); break;
      default: break;
    }
  }

  // ---- ustawienia potyczki i kampanii ----
  function nextTeam() { var used = [setup.team].concat(setup.ais.map(function (a) { return a.team; })); for (var t = 1; t <= 8; t++) if (used.indexOf(t) < 0) return t; return 8; }
  function teamPreset(kind) {
    if (kind === 'ffa') { setup.team = 1; setup.ais.forEach(function (a, i) { a.team = i + 2; }); }
    else if (kind === 'two') { setup.team = 1; setup.ais.forEach(function (a, i) { a.team = i % 2 === 0 ? 2 : 1; }); }
    else if (kind === 'allvs') { setup.team = 1; setup.ais.forEach(function (a) { a.team = 2; }); }
  }
  // Na zmiany w listach rozwijanych i w polu ziarna (data-act jak przy przyciskach).
  function onChange(e) {
    var el = e.target, act = el && el.getAttribute && el.getAttribute('data-act');
    if (!act) return;
    var idx = parseInt(el.getAttribute('data-arg'), 10), v = el.value;
    if (act === 'setup-pfac') setup.ais[idx].faction = v;
    else if (act === 'setup-plev') setup.ais[idx].level = v;
    else if (act === 'setup-pteam') { if (idx < 0) setup.team = parseInt(v, 10); else setup.ais[idx].team = parseInt(v, 10); }
    else if (act === 'setup-seed') { setup.seed = v.replace(/[^0-9]/g, '').slice(0, 9); return; }
    else if (act === 'opt-cache') { R.terrainCacheMB = parseInt(v, 10); try { window.localStorage.setItem('rz1667.cacheMB', v); } catch (er) { /* bez zapisu */ } return; }
    else return;
    renderSetup();
  }
  document.addEventListener('change', onChange);
  try { var cmb = parseInt(window.localStorage.getItem('rz1667.cacheMB'), 10); if (cmb >= 8) R.terrainCacheMB = cmb; } catch (er) { /* bez zapisu */ }
  function skirmishCfg() {
    var others = R.FACTION_ORDER.filter(function (f) { return f !== setup.faction; });
    function pick(f) { return f === 'random' ? others[Math.floor(Math.random() * others.length)] : f; }
    var ais = setup.mode === 'world' ? setup.ais : setup.ais.slice(0, 1);
    var players = [{ faction: setup.faction, human: true, team: setup.team }].concat(ais.map(function (a) {
      return { faction: pick(a.faction), human: false, level: a.level, team: a.team };
    }));
    if (setup.mode !== 'world') {
      players[1].team = players[1].team === players[0].team ? players[0].team + 1 : players[1].team;
      return { map: setup.map, seed: Math.floor(Math.random() * 100000) + 1, players: players, popLimit: setup.pop, fog: setup.fog };
    }
    var seed = parseInt(setup.seed, 10) || Math.floor(Math.random() * 900000) + 100000;
    var tpl = setup.template === 'random' ? R.TEMPLATE_ORDER[seed % R.TEMPLATE_ORDER.length] : setup.template;
    var size = R.MAP_SIZES.filter(function (z) { return z.id === setup.size; })[0] || R.MAP_SIZES[2];
    var def = R.worldDef({ template: tpl, mul: size.mul, seed: seed, players: players.length, teams: players.map(function (p) { return p.team; }),
      baseDist: setup.baseDist, forest: setup.forest, gold: setup.gold });
    def.name = R.MAP_TEMPLATES[tpl].name + ' (' + size.name.toLowerCase() + ', ' + def.w + '×' + def.h + ')';
    return { mapDef: def, seed: seed, players: players, popLimit: setup.pop, fog: setup.fog, intro: 'Mapa: ' + def.name + ' · ziarno ' + seed + '.' };
  }
  // Ukończone misje zapamiętane w przeglądarce (bez blokowania kolejnych: każdą misję można zagrać).
  var DONE_KEY = 'rz1667.campaign.done';
  function doneList() { try { return JSON.parse(window.localStorage.getItem(DONE_KEY) || '[]'); } catch (e) { return []; } }
  UI.markDone = function (id) {
    try { var d = doneList(); if (d.indexOf(id) < 0) { d.push(id); window.localStorage.setItem(DONE_KEY, JSON.stringify(d)); } } catch (e) { /* bez zapisu */ }
  };
  var briefId = null;
  function campOf(m) { return R.CAMPAIGNS.filter(function (c) { return c.id === m.campaign; })[0] || R.CAMPAIGNS[0]; }
  function nextOf(id) {
    var m = R.MISSIONS.filter(function (x) { return x.id === id; })[0];
    if (!m) return null;
    var c = campOf(m), i = c.missions.indexOf(id);
    return i >= 0 && i + 1 < c.missions.length ? c.missions[i + 1] : null;
  }
  function showBrief(id) {
    var m = R.MISSIONS.filter(function (x) { return String(x.id) === String(id); })[0];
    if (!m) return;
    briefId = m.id;
    var camp = campOf(m);
    $('brief-tag').textContent = camp.title + ' · misja ' + (camp.missions.indexOf(m.id) + 1) + ' z ' + camp.missions.length + ' · ' + m.tag;
    $('brief-title').textContent = m.name;
    $('brief-text').textContent = m.brief || m.desc;
    $('brief-obj').innerHTML = m.objectives.map(function (o) {
      return '<li>' + esc(o.text) + (o.after ? ' <span class="tag">(później)</span>' : '') + (o.optional ? ' <span class="tag">(opcjonalnie)</span>' : '') + '</li>';
    }).join('');
    $('brief-tips').innerHTML = (m.tips || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    UI.showScreen('brief');
  }
  UI.showBrief = showBrief;
  function missionCfg(id) {
    var m = R.MISSIONS.filter(function (x) { return String(x.id) === String(id); })[0];
    return {
      map: m.map, seed: m.seed || 77, mission: m, start: m.start,
      players: m.players.map(function (p) { return Object.assign({ human: false }, p); })
    };
  }

  function renderSetup() {
    var box = $('setup-body');
    if (!box) return;
    function chips(list, cur, act) {
      return list.map(function (o) { return '<button class="chip' + (String(cur) === String(o[0]) ? ' on' : '') + '" data-act="' + act + '" data-arg="' + o[0] + '">' + esc(o[1]) + (o[2] ? '<small>' + esc(o[2]) + '</small>' : '') + '</button>'; }).join('');
    }
    function sel(act, arg, cur, opts) {
      return '<select data-act="' + act + '" data-arg="' + arg + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
    }
    var world = setup.mode === 'world';
    var fac = R.FACTION_ORDER.map(function (f) {
      var F = R.FACTIONS[f], on = setup.faction === f ? ' on' : '';
      return '<button class="card' + on + '" data-act="setup-faction" data-arg="' + f + '">' +
        '<span class="swatch" style="background:' + F.color + ';border-color:' + F.trim + '"></span>' +
        '<b>' + esc(F.name) + '</b><small>' + esc(F.desc) + '</small></button>';
    }).join('');
    var tpls = R.TEMPLATE_ORDER.map(function (t) { return [t, R.MAP_TEMPLATES[t].name, R.MAP_TEMPLATES[t].desc]; }).concat([['random', 'Losowy świat', 'Szablon wybrany przez ziarno']]);
    var tplHtml = tpls.map(function (o) { return '<button class="chip' + (world && setup.template === o[0] ? ' on' : '') + '" data-act="setup-tpl" data-arg="' + o[0] + '">' + esc(o[1]) + '<small>' + esc(o[2]) + '</small></button>'; }).join('');
    var classic = R.MAPS.map(function (m) {
      return '<button class="chip' + (!world && setup.map === m.id ? ' on' : '') + '" data-act="setup-map" data-arg="' + m.id + '">' + esc(m.name) + '<small>' + esc(m.desc) + '</small></button>';
    }).join('');
    var sizes = R.MAP_SIZES.map(function (z) {
      var area = R.MAP_BASE_AREA * z.mul;
      return [z.id, z.name, '×' + z.mul + ' · ~' + Math.round(area / 100) / 10 + ' tys. pól'];
    });
    var levels = [['easy', 'Łatwy'], ['normal', 'Normalny'], ['hard', 'Trudny']];
    var facOpts = [['random', 'Losowa frakcja']].concat(R.FACTION_ORDER.map(function (f) { return [f, R.FACTIONS[f].name]; }));
    var teamOpts = [1, 2, 3, 4, 5, 6, 7, 8].map(function (t) { return [t, 'Drużyna ' + t]; });
    var ais = world ? setup.ais : setup.ais.slice(0, 1);
    var rows = '<tr><td><b>Ty</b></td><td>' + esc(R.FACTIONS[setup.faction].name) + '</td><td>—</td><td>' + sel('setup-pteam', -1, setup.team, teamOpts) + '</td><td></td></tr>' +
      ais.map(function (a, i) {
        var ally = a.team === setup.team;
        return '<tr><td>' + (ally ? 'Sojusznik' : 'Przeciwnik') + ' ' + (i + 1) + '</td><td>' + sel('setup-pfac', i, a.faction, facOpts) + '</td><td>' + sel('setup-plev', i, a.level, levels) + '</td><td>' + sel('setup-pteam', i, a.team, teamOpts) + '</td><td>' +
          (ais.length > 1 ? '<button class="chip small" data-act="setup-del" data-arg="' + i + '">Usuń</button>' : '') + '</td></tr>';
      }).join('');
    var nPl = 1 + ais.length;
    box.innerHTML =
      '<h3>Frakcja gracza</h3><div class="cards">' + fac + '</div>' +
      '<h3>Świat (generowany z ziarna)</h3><div class="row">' + tplHtml + '</div>' +
      (world ? '<h3>Rozmiar świata</h3><div class="row">' + chips(sizes, setup.size, 'setup-size') + '</div>' +
        '<div class="row seedrow"><label>Ziarno mapy: <input type="text" inputmode="numeric" data-act="setup-seed" value="' + esc(setup.seed) + '" placeholder="losowe"></label> <button class="chip small" data-act="setup-reseed">Losuj ziarno</button>' +
        '<span class="note">Ta sama liczba daje ten sam świat. Puste pole: nowy świat przy każdej bitwie.</span></div>' : '') +
      '<h3>Mapy klasyczne (2 graczy)</h3><div class="row">' + classic + '</div>' +
      '<h3>Gracze (' + nPl + ' z 8)</h3><table class="players">' + rows + '</table>' +
      (world ? '<div class="row"><button class="chip small" data-act="setup-add" data-arg="enemy"' + (nPl >= 8 ? ' disabled' : '') + '>+ przeciwnik</button><button class="chip small" data-act="setup-add" data-arg="ally"' + (nPl >= 8 ? ' disabled' : '') + '>+ sojusznik</button>' +
        '<button class="chip small" data-act="setup-teams" data-arg="ffa">Każdy na każdego</button><button class="chip small" data-act="setup-teams" data-arg="two">Dwie drużyny</button><button class="chip small" data-act="setup-teams" data-arg="allvs">Wszyscy przeciw tobie</button></div>' : '') +
      '<h3>Poziom AI (wszystkich)</h3><div class="row">' + chips(levels, setup.level, 'setup-level') + '</div>' +
      (world ? '<h3>Odległość między bazami</h3><div class="row">' + chips([['baseDist:near', 'Bliska'], ['baseDist:mid', 'Średnia'], ['baseDist:far', 'Daleka']], 'baseDist:' + setup.baseDist, 'setup-opt') + '</div>' +
        '<h3>Lasy i złoto</h3><div class="row">' + chips([['forest:0.6', 'Rzadkie lasy'], ['forest:1', 'Zwykłe lasy'], ['forest:1.5', 'Gęste lasy']], 'forest:' + setup.forest, 'setup-opt') +
        chips([['gold:0.6', 'Mało złota'], ['gold:1', 'Zwykle złota'], ['gold:1.6', 'Dużo złota']], 'gold:' + setup.gold, 'setup-opt') + '</div>' : '') +
      '<h3>Limit ludności na gracza</h3><div class="row">' + chips([['pop:100', '100'], ['pop:200', '200'], ['pop:300', '300'], ['pop:500', '500']], 'pop:' + setup.pop, 'setup-opt') + '</div>' +
      '<h3>Mgła wojny</h3><div class="row">' + chips([['fog:1', 'Włączona'], ['fog:0', 'Wyłączona (cała mapa odkryta)']], 'fog:' + (setup.fog ? 1 : 0), 'setup-opt') + '</div>';
  }

  function renderCampaign() {
    var box = $('camp-list');
    if (!box) return;
    var done = doneList();
    box.innerHTML = R.CAMPAIGNS.map(function (c) {
      var n = c.missions.filter(function (id) { return done.indexOf(id) >= 0; }).length;
      return '<h3 class="camp-title">' + esc(c.title) + ' <span class="tag">(' + n + '/' + c.missions.length + ' ukończonych)</span></h3><p class="intro">' + esc(c.intro) + '</p>' +
        c.missions.map(function (id, k) {
          var m = R.MISSIONS.filter(function (x) { return x.id === id; })[0];
          var btn = m.ready ? '<button data-act="start-mission" data-arg="' + m.id + '">Graj</button>' : '<button disabled>W przygotowaniu</button>';
          return '<div class="mission"><div><b>' + (k + 1) + '. ' + esc(m.name) + '</b> <span class="tag">[' + esc(m.tag) + ']</span>' +
            (done.indexOf(m.id) >= 0 ? '<span class="done-mark">✔ ukończona</span>' : '') +
            '<p>' + esc(m.desc) + '</p></div>' + btn + '</div>';
        }).join('');
    }).join('');
  }

  // ---- HUD (aktualizowany co ~0,2 s) ----
  UI.hud = function (G, S, a) {
    var me = G.me >= 0 ? G.players[G.me] : null;
    if (me) {
      $('r-gold').textContent = Math.floor(me.res.gold);
      $('r-wood').textContent = Math.floor(me.res.wood);
      $('r-food').textContent = Math.floor(me.res.food);
      var cap = G.supplyCap(G.me);
      $('r-sup').textContent = cap > 0 ? G.supplyUsed(G.me) + '/' + cap : String(G.supplyUsed(G.me));
      $('r-fname').textContent = R.FACTIONS[me.faction] ? R.FACTIONS[me.faction].name : me.faction;
      $('r-fcolor').style.background = me.color;
    }
    $('clock').textContent = mmss(G.t);
    var msgs = G.log.filter(function (m) { return (m.owner === G.me || m.owner === -1) && G.t - m.t < 12; }).slice(-4);
    var ms = msgs.map(function (m) { return m.text; }).join('|');
    if (ms !== msgSig) { msgSig = ms; $('msgs').innerHTML = msgs.map(function (m) { return '<div>' + esc(m.text) + '</div>'; }).join(''); }
    if (G.scenario) {
      var os = G.scenario.obj.map(function (o) { return (o.done ? '1' : '0') + o.text; }).join('|');
      if (os !== objSig) {
        objSig = os;
        $('objectives').innerHTML = '<h4>' + esc(G.scenario.def.name) + '</h4><ul>' + G.scenario.obj.map(function (o) {
          return '<li class="' + (o.done ? 'done' : (o.optional ? 'opt' : '')) + '">' + (o.done ? '✔ ' : (o.info ? '⌛ ' : (o.at ? '◎ ' : '○ '))) + esc(o.text) + '</li>';
        }).join('') + '</ul>';
      }
    }
    renderSelection(G, S, a);
  };

  function selEnts(G, S) {
    return S.sel.map(function (id) { return G.ents.get(id); }).filter(function (e) { return !!e && !e.dead; });
  }

  function renderSelection(G, S, a) {
    var sel = selEnts(G, S);
    var cmds = $('cmds');
    var info = { set innerHTML(h) { if (h !== infoSig) { infoSig = h; $('info').innerHTML = h; } } };
    var mine = sel.filter(function (e) { return e.owner === G.me; });
    if (!sel.length) {
      info.innerHTML = '<p class="hint">Zaznacz jednostki lewym przyciskiem (lub prostokątem). Prawy przycisk wydaje rozkaz. Klawisze: A atak, S stop, H trzymaj, Esc anuluj.</p>';
    } else if (sel.length === 1) {
      var e = sel[0];
      var name = e.kind === 'bld' ? G.bname(e.owner, e.type) : e.def.name;
      var owner = G.players[e.owner] ? G.players[e.owner].name : '';
      var pic = e.kind === 'res' ? '' : icon(e.kind === 'bld' ? 'bld' : 'unit', e.type, e.owner, G, 96);
      if (e.kind === 'res') {
        info.innerHTML = '<div class="txt"><h4>' + (e.res === 'gold' ? 'Złoże złota' : 'Drzewo') + '</h4><p>Pozostało: ' + Math.ceil(e.amount) + '</p></div>';
      } else {
        info.innerHTML = (pic ? '<div class="portrait">' + pic + '</div>' : '') + '<div class="txt"><h4>' + esc(name) + '</h4>' + hpHtml(e) +
          '<p>' + esc(owner) + ' · życie ' + Math.ceil(e.hp) + '/' + e.maxHp +
          (e.kind === 'unit' && e.def.dmg ? ' · obrażenia ' + e.def.dmg : '') +
          (e.kind === 'unit' ? ' · pancerz ' + e.def.armor : '') +
          (e.kind === 'bld' && !e.complete ? ' · budowa ' + Math.floor(e.progress * 100) + '%' : '') + '</p></div>';
      }
    } else {
      var counts = {}, first = {};
      sel.forEach(function (e) { var n = e.kind === 'bld' ? G.bname(e.owner, e.type) : (e.def ? e.def.name : 'Zasób'); counts[n] = (counts[n] || 0) + 1; first[n] = first[n] || e; });
      info.innerHTML = '<div class="txt"><h4>Zaznaczono: ' + sel.length + '</h4><div class="group">' + Object.keys(counts).map(function (k) {
        var e0 = first[k];
        return '<span title="' + esc(k) + '">' + (e0.kind === 'res' ? '' : icon(e0.kind === 'bld' ? 'bld' : 'unit', e0.type, e0.owner, G, 42)) + '<b>' + counts[k] + '</b></span>';
      }).join('') + '</div><p>' + Object.keys(counts).map(function (k) { return esc(k) + ' × ' + counts[k]; }).join(', ') + '</p></div>';
    }
    var sig = [S.mode || '', S.buildType || '', sel.map(function (e) { return e.id; }).join(','), sel.map(function (e) {
      return e.kind === 'bld' ? (e.complete + ':' + e.queue.length) : '';
    }).join(';'), Object.keys(G.players[G.me] ? G.players[G.me].upgrades : {}).join(',')].join('#');
    if (sig === cmdSig) return;
    cmdSig = sig;
    cmds.innerHTML = commandHtml(G, sel, mine, S);
  }

  function commandHtml(G, sel, mine, S) {
    var P = G.players[G.me];
    var units = mine.filter(function (e) { return e.kind === 'unit'; });
    var blds = mine.filter(function (e) { return e.kind === 'bld'; });
    var html = '';
    if (S.mode === 'build') html += '<div class="modebar">Stawianie: ' + esc(R.BUILDINGS[S.buildType].name) + ' — kliknij miejsce, Esc anuluje</div>';
    if (S.mode === 'attack') html += '<div class="modebar">Atak: wskaż cel lub punkt marszu</div>';
    if (units.length) {
      var workers = units.filter(function (u) { return u.def.role === 'worker'; });
      var military = units.filter(function (u) { return u.def.role !== 'worker'; });
      if (workers.length) {
        html += '<div class="grp"><h5>Buduj</h5><div class="btns">' + R.BUILD_MENU.map(function (t) {
          var b = R.BUILDINGS[t];
          if (b.only && b.only !== P.faction) return '';
          return '<button class="tile" data-act="act" data-arg="build" data-x="' + t + '" title="' + esc(b.name + ' — ' + costText(b.cost)) + '">' + icon('bld', t, G.me, G, 56) + '<span>' + esc(b.name) + '</span></button>';
        }).join('') + '</div></div>';
      }
      html += '<div class="grp"><h5>Rozkazy</h5><div class="btns">' +
        (workers.length ? '<button data-act="act" data-arg="return" title="Oddaj niesione surowce">Wróć z surowcami</button>' : '') +
        (military.length ? '<button data-act="act" data-arg="attack" title="Klawisz A">Atak (A)</button><button data-act="act" data-arg="hold" title="Klawisz H">Trzymaj pozycję (H)</button>' : '') +
        '<button data-act="act" data-arg="stop" title="Klawisz S">Zatrzymaj (S)</button></div></div>';
    } else if (blds.length === 1) {
      var b = blds[0];
      if (!b.complete) {
        html += '<p class="hint">Budowa w toku. Pracownicy kończą ją przy budynku.</p>';
      } else {
        var trains = UNIT_SLOTS.map(function (s) { return R.UNIT[P.faction + '.' + s]; }).filter(function (d) { return d && d.trainer === b.type; });
        if (trains.length) {
          html += '<div class="grp"><h5>Szkolenie</h5><div class="btns">' + trains.map(function (d) {
            return '<button class="tile" data-act="act" data-arg="train" data-x="' + d.slot + '" title="' + esc(d.name + ' — ' + costText(d.cost)) + '">' + icon('unit', d.id, G.me, G, 56) + '<span>' + esc(d.name) + '</span></button>';
          }).join('') + '</div></div>';
        }
        if (b.type === 'forge') {
          html += '<div class="grp"><h5>Technologie</h5><div class="btns">' + Object.keys(R.TECHS).filter(function (k) { return !P.upgrades[k]; }).map(function (k) {
            var t = R.TECHS[k];
            return '<button data-act="act" data-arg="research" data-x="' + k + '" title="' + esc(t.desc + ' · ' + costText(t.cost)) + '">' + esc(t.name) + '</button>';
          }).join('') + '</div></div>';
        }
        if (b.queue.length) {
          html += '<div class="grp"><h5>Kolejka</h5><ol>' + b.queue.map(function (q) {
            return '<li>' + esc(q.tech ? R.TECHS[q.tech].name : R.UNIT[q.unit].name) + ' (' + Math.ceil(q.left) + ' s)</li>';
          }).join('') + '</ol><button data-act="act" data-arg="cancel">Anuluj ostatnią pozycję</button></div>';
        }
        if (trains.length) html += '<p class="hint">Prawy przycisk na ziemi ustawia punkt zbiórki.</p>';
      }
    }
    return html;
  }

  // Ekran końca gry.
  UI.showOver = function (G, a) {
    var win = G.over.win;
    $('over-title').textContent = win ? 'ZWYCIĘSTWO' : 'PORAŻKA';
    $('over-title').className = win ? 'win' : 'lose';
    var P = G.players[G.me] || G.players[0];
    $('over-text').textContent = G.over.reason || '';
    $('over-stats').innerHTML = '<table>' +
      '<tr><td>Czas gry</td><td>' + mmss(G.t) + '</td></tr>' +
      '<tr><td>Zabici wrogowie</td><td>' + P.stats.killed + '</td></tr>' +
      '<tr><td>Straty</td><td>' + P.stats.lost + '</td></tr>' +
      '<tr><td>Wyszkoleni</td><td>' + P.stats.trained + '</td></tr>' +
      '<tr><td>Zebrane złoto</td><td>' + P.stats.gathered.gold + '</td></tr>' +
      '<tr><td>Zebrane drewno</td><td>' + P.stats.gathered.wood + '</td></tr>' +
      '</table>';
    var sc = G.scenario, hasNext = false;
    if (sc) {
      if (win) UI.markDone(sc.def.id);
      hasNext = win && nextOf(sc.def.id) !== null;
      $('over-obj').innerHTML = sc.obj.filter(function (o) { return !o.info; }).map(function (o) { return '<li class="' + (o.done ? 'done' : 'fail') + '">' + (o.done ? '✔ ' : '✗ ') + esc(o.text) + '</li>'; }).join('');
    } else $('over-obj').innerHTML = '';
    $('over-next').classList.toggle('hidden', !hasNext);
    $('over-camp').classList.toggle('hidden', !sc);
    UI.showScreen('over');
    $('screen-over').classList.remove('hidden');
  };

  UI.resetRound = function () {
    // null, a nie '': pusty stan nowej gry też musi nadpisać to, co zostało z poprzedniej
    cmdSig = null; msgSig = null; objSig = null; infoSig = null;
    ['msgs', 'objectives', 'info', 'cmds'].forEach(function (id) { if ($(id)) $(id).innerHTML = ''; });
  };
})(RZ);
