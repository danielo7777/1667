/* RZ — interfejs: menu, ustawienia potyczki, kampania, panel HUD, panel poleceń i ekran końca gry. */
(function (R) {
  'use strict';

  var UI = R.UI = {};
  var app = null;
  var $ = function (id) { return document.getElementById(id); };
  var setup = { faction: 'rz', map: 'mazowsze', level: 'normal', opp: 'random' };
  var cmdSig = '';
  var msgSig = '';
  var objSig = '';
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
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  UI.init = function (a) {
    app = a;
    document.body.addEventListener('click', onClick);
    renderSetup();
    renderCampaign();
  };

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
  };

  function onClick(e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el || el.disabled) return;
    var act = el.getAttribute('data-act'), arg = el.getAttribute('data-arg');
    switch (act) {
      case 'go': UI.showScreen(arg); break;
      case 'setup-faction': setup.faction = arg; renderSetup(); break;
      case 'setup-map': setup.map = arg; renderSetup(); break;
      case 'setup-level': setup.level = arg; renderSetup(); break;
      case 'setup-opp': setup.opp = arg; renderSetup(); break;
      case 'start-skirmish': app.startGame(skirmishCfg()); break;
      case 'start-mission': app.startGame(missionCfg(arg)); break;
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
  function skirmishCfg() {
    var others = R.FACTION_ORDER.filter(function (f) { return f !== setup.faction; });
    var opp = setup.opp === 'random' ? others[Math.floor(Math.random() * others.length)] : setup.opp;
    return {
      map: setup.map, seed: Math.floor(Math.random() * 100000) + 1,
      players: [
        { faction: setup.faction, human: true },
        { faction: opp, human: false, level: setup.level }
      ]
    };
  }
  function missionCfg(id) {
    var m = R.MISSIONS.filter(function (x) { return String(x.id) === String(id); })[0];
    return {
      map: m.map, seed: 77, mission: m, start: m.start,
      players: [
        { faction: 'rz', human: true },
        { faction: 'szwedzi', human: false, base: false, name: 'Najemnicy (fikcja)' }
      ]
    };
  }

  function renderSetup() {
    var box = $('setup-body');
    if (!box) return;
    var fac = R.FACTION_ORDER.map(function (f) {
      var F = R.FACTIONS[f], on = setup.faction === f ? ' on' : '';
      return '<button class="card' + on + '" data-act="setup-faction" data-arg="' + f + '">' +
        '<span class="swatch" style="background:' + F.color + ';border-color:' + F.trim + '"></span>' +
        '<b>' + esc(F.name) + '</b><small>' + esc(F.desc) + '</small></button>';
    }).join('');
    var maps = R.MAPS.map(function (m) {
      return '<button class="chip' + (setup.map === m.id ? ' on' : '') + '" data-act="setup-map" data-arg="' + m.id + '">' + esc(m.name) + '<small>' + esc(m.desc) + '</small></button>';
    }).join('');
    var levels = [['easy', 'Łatwy'], ['normal', 'Normalny'], ['hard', 'Trudny']].map(function (l) {
      return '<button class="chip' + (setup.level === l[0] ? ' on' : '') + '" data-act="setup-level" data-arg="' + l[0] + '">' + l[1] + '</button>';
    }).join('');
    var opps = [['random', 'Losowy']].concat(R.FACTION_ORDER.map(function (f) { return [f, R.FACTIONS[f].name]; }));
    var oppHtml = opps.map(function (o) {
      return '<button class="chip' + (setup.opp === o[0] ? ' on' : '') + '" data-act="setup-opp" data-arg="' + o[0] + '">' + esc(o[1]) + '</button>';
    }).join('');
    box.innerHTML =
      '<h3>Frakcja gracza</h3><div class="cards">' + fac + '</div>' +
      '<h3>Mapa</h3><div class="row">' + maps + '</div>' +
      '<h3>Przeciwnik komputerowy</h3><div class="row">' + oppHtml + '</div>' +
      '<h3>Poziom AI</h3><div class="row">' + levels + '</div>';
  }

  function renderCampaign() {
    var box = $('camp-list');
    if (!box) return;
    box.innerHTML = '<p class="intro">' + esc(R.CAMPAIGN.intro) + '</p>' + R.MISSIONS.map(function (m) {
      var btn = m.ready
        ? '<button data-act="start-mission" data-arg="' + m.id + '">Graj</button>'
        : '<button disabled>W przygotowaniu</button>';
      return '<div class="mission"><div><b>' + m.id + '. ' + esc(m.name) + '</b> <span class="tag">[' + esc(m.tag) + ']</span>' +
        '<p>' + esc(m.desc) + '</p></div>' + btn + '</div>';
    }).join('');
  }

  // ---- HUD (aktualizowany co ~0,2 s) ----
  UI.hud = function (G, S, a) {
    var me = G.me >= 0 ? G.players[G.me] : null;
    if (me) {
      $('r-gold').textContent = Math.floor(me.res.gold);
      $('r-wood').textContent = Math.floor(me.res.wood);
      $('r-food').textContent = Math.floor(me.res.food);
      $('r-sup').textContent = G.supplyUsed(G.me) + '/' + G.supplyCap(G.me);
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
          return '<li class="' + (o.done ? 'done' : '') + '">' + (o.done ? '✔ ' : '○ ') + esc(o.text) + '</li>';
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
    var info = $('info'), cmds = $('cmds');
    var mine = sel.filter(function (e) { return e.owner === G.me; });
    if (!sel.length) {
      info.innerHTML = '<p class="hint">Zaznacz jednostki lewym przyciskiem (lub prostokątem). Prawy przycisk wydaje rozkaz. Klawisze: A atak, S stop, H trzymaj, Esc anuluj.</p>';
    } else if (sel.length === 1) {
      var e = sel[0];
      var name = e.kind === 'bld' ? G.bname(e.owner, e.type) : e.def.name;
      var owner = G.players[e.owner] ? G.players[e.owner].name : '';
      info.innerHTML = '<h4>' + esc(name) + '</h4><p>' + esc(owner) + ' · życie ' + Math.ceil(e.hp) + '/' + e.maxHp +
        (e.kind === 'unit' && e.def.dmg ? ' · obrażenia ' + e.def.dmg : '') +
        (e.kind === 'bld' && !e.complete ? ' · budowa ' + Math.floor(e.progress * 100) + '%' : '') + '</p>';
    } else {
      var counts = {};
      sel.forEach(function (e) { var n = e.kind === 'bld' ? G.bname(e.owner, e.type) : e.def.name; counts[n] = (counts[n] || 0) + 1; });
      info.innerHTML = '<h4>Zaznaczono: ' + sel.length + '</h4><p>' + Object.keys(counts).map(function (k) { return esc(k) + ' × ' + counts[k]; }).join(', ') + '</p>';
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
          return '<button data-act="act" data-arg="build" data-x="' + t + '" title="' + esc(costText(b.cost)) + '">' + esc(b.name) + '</button>';
        }).join('') + '</div></div>';
        html += '<div class="grp"><h5>Pracownicy</h5><div class="btns"><button data-act="act" data-arg="return" title="Oddaj niesione surowce">Wróć z surowcami</button></div></div>';
      }
      if (military.length) {
        html += '<div class="grp"><h5>Wojsko</h5><div class="btns"><button data-act="act" data-arg="attack" title="Klawisz A">Atak (A)</button>' +
          '<button data-act="act" data-arg="hold" title="Klawisz H">Trzymaj pozycję (H)</button></div></div>';
      }
      html += '<div class="grp"><div class="btns"><button data-act="act" data-arg="stop" title="Klawisz S">Zatrzymaj (S)</button></div></div>';
    } else if (blds.length === 1) {
      var b = blds[0];
      if (!b.complete) {
        html += '<p class="hint">Budowa w toku. Pracownicy kończą ją przy budynku.</p>';
      } else {
        var trains = UNIT_SLOTS.map(function (s) { return R.UNIT[P.faction + '.' + s]; }).filter(function (d) { return d && d.trainer === b.type; });
        if (trains.length) {
          html += '<div class="grp"><h5>Szkolenie</h5><div class="btns">' + trains.map(function (d) {
            return '<button data-act="act" data-arg="train" data-x="' + d.slot + '" title="' + esc(costText(d.cost)) + '">' + esc(d.name) + '</button>';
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
    UI.showScreen('over');
    $('screen-over').classList.remove('hidden');
  };

  UI.resetRound = function () { cmdSig = ''; msgSig = ''; objSig = ''; };
})(RZ);
