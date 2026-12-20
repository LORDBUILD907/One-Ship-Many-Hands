/* play.js - phone page. Sends inputs, receives its own role and private info. */
(function () {
  var NS = window.OneShip;
  var C = NS.Config, G = NS.Config.GAME, I18n = NS.I18n, Net = NS.Net, Ui = NS.Ui;
  var t = I18n.t;
  var $ = function (id) { return document.getElementById(id); };

  var SKEY = 'oneship.session';
  var params = new URLSearchParams(location.search);

  var client = null, room = null;
  var joined = false, pendingJoin = false;
  var taken = [], me = null, chosen = null, look = loadLook();
  var pressed = 0, lastRtt = 0, wake = null;
  var stations = [], gameOn = false, tutTimer = null, lastEnd = null;
  var uis = {};          // station -> {update(info)} for the panels currently on screen
  var tutFirst = false;
  var seen = {};         // stations whose tutorial this phone has already shown (kept in memory only)
  var agenda = null, agProg = null, agTimer = null, evTimers = [], guessTimer = null;
  var ALL = ['steering', 'cannon', 'shields', 'engine', 'repair', 'radar'];

  /* ---------------------------------------------------------- session */
  function loadSession() {
    try {
      var s = JSON.parse(localStorage.getItem(SKEY));
      if (s && s.room && s.token && Date.now() - (s.ts || 0) < C.SESSION_MAX_AGE) return s;
    } catch (e) { /* ignore */ }
    return null;
  }
  function saveSession(s) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch (e) { /* ignore */ } }
  function clearSession() { try { localStorage.removeItem(SKEY); } catch (e) { /* ignore */ } }

  /* ---------------------------------------------------------- screens */
  function show(id) {
    var list = document.querySelectorAll('.screen');
    for (var i = 0; i < list.length; i++) list[i].classList.toggle('on', list[i].id === id);
    document.body.classList.toggle('ingame', id === 's-game');
  }
  function setErr(id, key, p) { $(id).textContent = key ? t(key, p) : ''; $(id).dataset.k = key || ''; $(id).dataset.p = p ? JSON.stringify(p) : ''; }

  function showCode(errKey, errParams) {
    show('s-code');
    setErr('codeErr', errKey, errParams);
  }

  /* ---------------------------------------------------------- connection */
  function connect(code) {
    room = code;
    joined = false; pendingJoin = false;
    if (client) client.close();
    show('s-connecting');
    client = Net.createClient(code);
    client.on('open', onOpen);
    client.on('message', onMsg);
    client.on('close', function () { joined = false; pendingJoin = false; });
    client.on('failed', onFailed);
    client.on('rtt', function (ms) { lastRtt = ms; renderSignal(); });
    client.on('status', renderOverlay);
    client.connect();
  }

  function renderOverlay(state) {
    var on = state === 'reconnecting' || (state === 'connecting' && joinedOnce);
    $('overlay').classList.toggle('on', !!on);
  }
  var joinedOnce = false;

  function onOpen() {
    $('overlay').classList.remove('on');
    var s = loadSession();
    if (s && s.room === room) {
      pendingJoin = true;
      client.send({ t: 'join', token: s.token, name: s.name, color: s.color, lang: I18n.lang() });
    }
    // Otherwise wait for the host's 'lobby' message, then show the profile screen.
  }

  function onFailed() {
    var s = loadSession();
    if (s && s.room === room) clearSession();
    showCode('noRoom');
  }

  function onMsg(m) {
    if (!m || !m.t) return;
    switch (m.t) {
      case 'lobby':
        taken = m.taken || [];
        if (m.lang) I18n.followHost(m.lang);
        if (m.theme) NS.Theme.set(m.theme);
        if (!joined && !pendingJoin) { show('s-profile'); renderSwatches(); renderLook(); }
        else if (!joined) renderSwatches();
        break;

      case 'welcome':
        joined = true; joinedOnce = true; pendingJoin = false;
        me = { seat: m.seat, name: m.name, color: m.color, look: m.look, token: m.token };
        saveSession({ room: room, token: m.token, name: m.name, color: m.color, ts: Date.now() });
        renderLobby();
        show('s-lobby');
        requestWake();
        break;

      case 'reject':
        pendingJoin = false;
        if (m.reason === 'full') { dropConnection(); showCode('roomFull', { max: C.MAX_PLAYERS }); }
        else if (m.reason === 'started') { dropConnection(); showCode('alreadyStarted'); }
        else {
          show('s-profile');
          if (m.reason === 'name') setErr('profErr', 'nameRequired');
          else setErr('profErr', 'colorTaken');
          if (m.reason === 'colorTaken' || m.reason === 'color') chosen = null;
          renderSwatches();
        }
        break;

      case 'testAck':
        $('pressed').classList.remove('heard');
        void $('pressed').offsetWidth;
        $('pressed').classList.add('heard');
        break;

      case 'kicked':
        dropConnection();
        showCode('kicked');
        break;

      case 'role':
        clearEvents();
        stations = (m.stations || []).filter(function (s) { return ALL.indexOf(s) >= 0; });
        lastEnd = null;
        if (!stations.length) { show('s-lobby'); break; }
        if (m.tutorial) showTutorial(stations, G.TUT_SECS_NEW, true); else enterGame();
        break;

      case 'next':          // wave break: here is what you will hold next, read the tip
        if (!gameOn) break;
        var nx = (m.stations || []).filter(function (s) { return ALL.indexOf(s) >= 0; });
        if (!nx.length) break;
        gameOn = false; uis = {}; clearEvents();
        $('panels').innerHTML = '';
        var fresh = nx.some(function (s) { return !seen[s]; });
        showTutorial(nx, fresh ? G.TUT_SECS_NEW : G.TUT_SECS_SEEN, false);
        break;

      case 'agenda':
        agenda = { id: m.id }; agProg = null;
        renderAgenda(); toggleAgenda(true, 6500);
        break;
      case 'ev': onEvent(m); break;
      case 'guessStart': startGuess(m); break;
      case 'guessAck': markGuess(m); break;

      case 'info':
        if (m.ag) { agProg = m.ag; renderAgenda(); }
        Object.keys(uis).forEach(function (k) { uis[k].update(m); });
        break;

      case 'end':
        endGame(m);
        break;

      case 'toLobby':
        leaveGame(); lastEnd = null; agenda = null; agProg = null; clearEvents(); renderAgenda();
        if (joined) show('s-lobby');
        break;
    }
  }

  /* ---------------------------------------------------------- tutorial, stations, result */
  function showTutorial(list, secs, first) {
    clearTimeout(tutTimer);
    gameOn = false; uis = {};
    var box = $('tutCards');
    box.innerHTML = '';
    if (!first) {
      var h = document.createElement('div');
      h.className = 'tut-head';
      h.textContent = t('nextTitle');
      box.appendChild(h);
    }
    list.forEach(function (s) {
      seen[s] = true;
      var d = document.createElement('div');
      d.className = 'tut-card st-' + s;
      d.innerHTML = '<div class="tut-ic">' + Ui.icon(s) + '</div><div class="tut-t">' + Ui.esc(t('st_' + s)) +
        '</div><div class="tut-x">' + Ui.esc(t('tut_' + s)) + '</div>';
      box.appendChild(d);
    });
    var fill = $('tutFill');
    fill.style.animation = 'none'; void fill.offsetWidth;
    fill.style.animation = ''; fill.style.animationDuration = secs + 's';
    show('s-tutorial');
    tutFirst = first;
    tutTimer = setTimeout(function () { finishTutorial(first); }, secs * 1000);
  }

  // First tutorial: tell the host we are ready and jump into the game. Wave-break tutorial: tell the host
  // and keep waiting; the host swaps everybody at once and sends the new role.
  function finishTutorial(first) {
    clearTimeout(tutTimer); tutTimer = null;
    if (client) client.send({ t: 'ready' });
    if (first) enterGame();
  }

  function leaveGame() {
    clearTimeout(tutTimer); tutTimer = null;
    gameOn = false; uis = {};
    $('panels').innerHTML = '';
  }

  function enterGame() {
    clearTimeout(tutTimer); tutTimer = null;
    gameOn = true;
    buildPanels();
    show('s-game');
    requestWake();
  }

  function endGame(m) {
    lastEnd = m;
    leaveGame(); clearEvents(); clearInterval(guessTimer);
    $('endTitle').textContent = m.result === 'win' ? t('endWin') : t('endLose');
    $('endTitle').className = 'end-title ' + (m.result === 'win' ? 'win' : 'lose');
    $('endScore').textContent = t('endScore', { n: m.score });
    var ag = $('endAg');
    if (m.ag) {
      ag.hidden = false;
      ag.innerHTML = '<div class="ag-eyebrow">' + Ui.esc(t('agYour')) + '</div><div class="ag-text">' + Ui.esc(t('ag_' + m.ag.id)) + '</div>' +
        '<div class="ag-res ' + (m.ag.done ? 'ok' : 'no') + '">' + Ui.esc(t(m.ag.done ? 'agDone' : 'agFailed')) + ' · ' + t('agPts', { n: m.ag.total }) + '</div>' +
        (m.ag.win ? '<div class="ag-win">★ ' + Ui.esc(t('agYouWon')) + '</div>' : '<div class="ag-rank">' + Ui.esc(t('agRank', { n: m.ag.rank })) + '</div>');
    } else ag.hidden = true;
    show('s-end');
  }

  /* ---------------------------------------------------------- Secret Agendas + events */
  function renderAgenda() {
    $('goalBtn').hidden = !agenda;
    if (!agenda) { $('agOverlay').hidden = true; return; }
    $('agText').textContent = t('ag_' + agenda.id);
    $('agProg').textContent = agProg ? (agProg[0] >= agProg[1] ? '✓' : (agProg[1] > 1 ? agProg[0] + ' / ' + agProg[1] : '')) : '';
  }
  function toggleAgenda(on, autoMs) {
    clearTimeout(agTimer);
    $('agOverlay').hidden = !on;
    if (on && autoMs) agTimer = setTimeout(function () { $('agOverlay').hidden = true; }, autoMs);
  }

  var CAT_SVG = '<svg viewBox="0 0 300 300" class="cat-svg"><g stroke="#1d1630" stroke-width="9" stroke-linejoin="round" stroke-linecap="round">' +
    '<path d="M50 120 L62 28 L130 82 Z" fill="#f2a65a"/><path d="M250 120 L238 28 L170 82 Z" fill="#f2a65a"/>' +
    '<ellipse cx="150" cy="160" rx="118" ry="104" fill="#f2a65a"/>' +
    '<path d="M70 120 q20 -10 30 6 M200 126 q10 -16 30 -6 M140 70 l10 24 l10 -24" fill="none"/>' +
    '<ellipse cx="108" cy="150" rx="26" ry="32" fill="#fff"/><ellipse cx="192" cy="150" rx="26" ry="32" fill="#fff"/>' +
    '<ellipse cx="112" cy="156" rx="8" ry="22" fill="#1d1630"/><ellipse cx="188" cy="156" rx="8" ry="22" fill="#1d1630"/>' +
    '<path d="M138 196 h24 l-12 14 z" fill="#ff8fa3"/><path d="M150 210 q-14 22 -34 12 M150 210 q14 22 34 12" fill="none"/>' +
    '<path d="M30 190 h56 M30 214 l54 -8 M270 190 h-56 M270 214 l-54 -8" fill="none" stroke-width="6"/></g></svg>';

  function ev(html, cls, ms, interactive) {
    var d = document.createElement('div');
    d.className = 'ev ' + cls + (interactive ? ' hit' : '');
    d.innerHTML = html;
    $('evLayer').appendChild(d);
    if (ms) evTimers.push(setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, ms));
    return d;
  }
  function clearEvents() {
    evTimers.forEach(clearTimeout); evTimers = [];
    $('evLayer').innerHTML = '';
  }
  function dropEv(cls) {
    var list = $('evLayer').querySelectorAll('.' + cls);
    for (var i = 0; i < list.length; i++) list[i].parentNode.removeChild(list[i]);
  }
  function onEvent(m) {
    if (m.k === 'end') { dropEv('ev-' + m.of); if (m.of === 'hq') { /* result is shown on the TV */ } return; }
    if (m.k === 'swap') {
      ev('<b>' + Ui.esc(t('evSwapPhone')) + '</b>', 'ev-swap banner', m.ms);
    } else if (m.k === 'cut') {
      ev('<b>' + Ui.esc(t('evCutPhone')) + '</b>', 'ev-cut dark', m.ms);
    } else if (m.k === 'hq') {
      var d = ev('<div class="hq-eyebrow">' + Ui.esc(t('evHqHead')) + '</div><b>' + Ui.esc(t(m.order)) + '</b><div class="hq-bar"><i></i></div>', 'ev-hq banner', m.ms);
      var bar = d.querySelector('.hq-bar i'); bar.style.transition = 'width ' + m.ms + 'ms linear';
      requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.width = '0%'; }); });
    } else if (m.k === 'cat') {
      var hits = 0, need = 6;
      var c = ev(CAT_SVG + '<div class="cat-hint">' + Ui.esc(t('evCatPhone')) + '</div>', 'ev-cat', m.ms, true);
      c.style.setProperty('--ty', '0px');
      c.addEventListener('pointerdown', function (e) {
        e.preventDefault(); hits++;
        c.style.transform = 'translate(' + ((hits % 2 ? 1 : -1) * 22) + 'px,' + (-hits * 30) + 'px) rotate(' + ((hits % 2 ? 1 : -1) * 6) + 'deg)';
        if (hits >= need) { c.classList.add('gone'); setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 400); }
      });
    }
  }

  function startGuess(m) {
    leaveGame(); clearEvents();
    var list = $('guessList'); list.innerHTML = '';
    var left = m.secs || 30, t0 = Date.now();
    (m.targets || []).forEach(function (tg) {
      var row = document.createElement('div'); row.className = 'guess-row'; row.dataset.seat = tg.seat;
      row.style.setProperty('--pc', tg.color);
      row.innerHTML = '<div class="guess-who"><span class="av">' + Ui.avatar(tg.color, tg.look) + '</span><b>' + Ui.esc(tg.name) + '</b></div>';
      var opts = document.createElement('div'); opts.className = 'guess-opts';
      tg.opts.forEach(function (id) {
        var b = document.createElement('button'); b.className = 'guess-opt'; b.textContent = t('ag_' + id); b.dataset.id = id;
        if (tg.done) b.disabled = true;
        b.addEventListener('click', function () {
          if (row.classList.contains('done')) return;
          row.classList.add('done'); b.classList.add('picked');
          if (client) client.send({ t: 'guess', target: tg.seat, id: id });
        });
        opts.appendChild(b);
      });
      if (tg.done) row.classList.add('done');
      row.appendChild(opts); list.appendChild(row);
    });
    clearInterval(guessTimer);
    guessTimer = setInterval(function () { $('guessLeft').textContent = Math.max(0, left - Math.floor((Date.now() - t0) / 1000)) + ' s'; }, 250);
    $('guessLeft').textContent = left + ' s';
    show('s-guess');
  }
  function markGuess(m) {
    var row = document.querySelector('.guess-row[data-seat="' + m.target + '"]');
    if (row) row.classList.add(m.right ? 'right' : 'wrong');
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  // Sends at most one message per ~45 ms, always keeping the newest value.
  function makeSender() {
    var pending = null, timer = null, last = 0;
    function flush() {
      timer = null;
      if (pending && client) { client.send(pending); last = Date.now(); }
      pending = null;
    }
    return function (payload) {
      pending = payload;
      var wait = 45 - (Date.now() - last);
      if (wait <= 0) flush(); else if (!timer) timer = setTimeout(flush, wait);
    };
  }

  function buildPanels() {
    var box = $('panels');
    box.innerHTML = '';
    uis = {};
    stations.forEach(function (s) {
      var panel = document.createElement('div');
      panel.className = 'panel st-' + s;
      box.appendChild(panel);
      if (s === 'steering') buildSteer(panel);
      else if (s === 'cannon') buildCannon(panel);
      else if (s === 'shields') buildShields(panel);
      else if (s === 'engine') buildEngine(panel);
      else if (s === 'repair') buildRepair(panel);
      else if (s === 'radar') buildRadar(panel);
    });
  }

  function buildSteer(panel) {
    panel.innerHTML = '<div class="plabel">' + Ui.esc(t('st_steering')) + '</div>' +
      '<div class="lane"><div class="shipmark">' + Ui.icon('ship') + '</div></div>' +
      '<div class="phint">' + Ui.esc(t('steerHint')) + '</div>';
    var lane = panel.querySelector('.lane'), mark = panel.querySelector('.shipmark');
    var send = makeSender(), down = false;
    function setX(ev) {
      var r = lane.getBoundingClientRect();
      var x = clamp((ev.clientX - r.left) / r.width, 0, 1);
      mark.style.left = (x * 100) + '%';
      send({ t: 'in', s: 'steering', x: Math.round(x * 1000) / 1000 });
    }
    panel.addEventListener('pointerdown', function (e) {
      e.preventDefault(); down = true;
      try { panel.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      panel.classList.add('down'); setX(e);
    });
    panel.addEventListener('pointermove', function (e) { if (down) setX(e); });
    function up() { down = false; panel.classList.remove('down'); }
    panel.addEventListener('pointerup', up);
    panel.addEventListener('pointercancel', up);
  }

  function buildCannon(panel) {
    panel.innerHTML = '<div class="plabel">' + Ui.esc(t('st_cannon')) + '</div>' +
      '<div class="pad"><div class="barrel"></div><div class="cross"></div>' +
      '<div class="heatbox"><div class="heatfill"></div></div>' +
      '<div class="hot">' + Ui.esc(t('overheated')) + '</div></div>' +
      '<div class="phint">' + Ui.esc(t('cannonHint')) + '</div>';
    var pad = panel.querySelector('.pad'), barrel = panel.querySelector('.barrel'), cross = panel.querySelector('.cross');
    var fill = panel.querySelector('.heatfill');
    var send = makeSender(), down = false;

    function aimFrom(ev) {
      var r = pad.getBoundingClientRect();
      var ox = r.left + r.width / 2, oy = r.bottom - r.height * 0.04;
      var a = Math.atan2(ev.clientX - ox, Math.max(oy - ev.clientY, 8));
      a = clamp(a, -G.AIM_MAX, G.AIM_MAX);
      barrel.style.transform = 'rotate(' + a + 'rad)';
      cross.style.left = (ev.clientX - r.left) + 'px';
      cross.style.top = (ev.clientY - r.top) + 'px';
      cross.classList.add('on');
      return Math.round(a * 1000) / 1000;
    }
    pad.addEventListener('pointerdown', function (e) {
      e.preventDefault(); down = true;
      try { pad.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      var a = aimFrom(e);
      if (client) client.send({ t: 'in', s: 'cannon', a: a, f: 1 });     // tap = aim + shoot, immediately
      if (navigator.vibrate) { try { navigator.vibrate(15); } catch (err) { /* ignore */ } }
      pad.classList.remove('flash'); void pad.offsetWidth; pad.classList.add('flash');
    });
    pad.addEventListener('pointermove', function (e) {
      if (down) send({ t: 'in', s: 'cannon', a: aimFrom(e) });         // drag = aim only
    });
    function up() { down = false; }
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);

    var pw = addPowerBar(panel.querySelector('.pad'));
    uis.cannon = {
      update: function (m) {
        if (m.h != null) {
          fill.style.height = Math.round(clamp(m.h, 0, 1) * 100) + '%';
          pad.classList.toggle('locked', !!m.l);
          pad.classList.toggle('warm', !m.l && m.h > 0.7);
        }
        pw(m.p);
      }
    };
  }

  // A small vertical power meter on the left edge of a panel (only shown when the ship has an Engine).
  function addPowerBar(host) {
    var box = document.createElement('div');
    box.className = 'pwrbox'; box.hidden = true;
    box.innerHTML = '<div class="pwrfill"></div><div class="pwrlbl">' + Ui.esc(t('powerLbl')) + '</div>';
    host.appendChild(box);
    var f = box.firstChild;
    return function (p) {
      if (p == null) return;
      box.hidden = false;
      f.style.height = clamp(p, 0, G.POWER_MAX) + '%';
      box.classList.toggle('low', p < 12);
    };
  }

  function buildShields(panel) {
    panel.innerHTML = '<div class="plabel">' + Ui.esc(t('st_shields')) + '</div>' +
      '<div class="dial"><div class="dialring"><div class="dialship">' + Ui.icon('ship') + '</div>' +
      '<div class="shieldarm"><div class="shieldarc"></div></div></div></div>' +
      '<div class="phint">' + Ui.esc(t('shieldHint')) + '</div>';
    var dial = panel.querySelector('.dial'), ring = panel.querySelector('.dialring'), arm = panel.querySelector('.shieldarm');
    var send = makeSender();
    function aim(ev) {
      var r = ring.getBoundingClientRect();
      var a = Math.atan2(ev.clientX - (r.left + r.width / 2), -(ev.clientY - (r.top + r.height / 2)));
      arm.style.transform = 'rotate(' + a + 'rad)';
      send({ t: 'in', s: 'shields', a: Math.round(a * 1000) / 1000 });
    }
    var down = false;
    dial.addEventListener('pointerdown', function (e) {
      e.preventDefault(); down = true;
      try { dial.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      aim(e);
    });
    dial.addEventListener('pointermove', function (e) { if (down) aim(e); });
    function up() { down = false; }
    dial.addEventListener('pointerup', up); dial.addEventListener('pointercancel', up);
    var pw = addPowerBar(dial);
    uis.shields = { update: function (m) { pw(m.p); } };
  }

  function buildEngine(panel) {
    panel.innerHTML = '<div class="plabel">' + Ui.esc(t('st_engine')) + '</div>' +
      '<div class="pedals"><button class="pedal L" aria-label="left"></button><button class="pedal R" aria-label="right"></button>' +
      '<div class="engnum"></div></div>' +
      '<div class="phint">' + Ui.esc(t('engineHint')) + '</div>';
    var box = panel.querySelector('.pedals'), num = panel.querySelector('.engnum');
    ['L', 'R'].forEach(function (k, side) {
      var b = panel.querySelector('.pedal.' + k);
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (client) client.send({ t: 'in', s: 'engine', side: side });
        if (navigator.vibrate) { try { navigator.vibrate(10); } catch (err) { /* ignore */ } }
        b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
      });
    });
    var pw = addPowerBar(box);
    uis.engine = { update: function (m) { pw(m.p); if (m.p != null) num.textContent = Math.round(m.p); } };
  }

  // Hold the button: a ring fills in REPAIR_RING seconds. Release inside the green arc = perfect.
  function buildRepair(panel) {
    panel.innerHTML = '<div class="plabel">' + Ui.esc(t('st_repair')) + '<span class="hullnum"></span></div>' +
      '<div class="repwrap"><div class="repring"><div class="repgreen"></div><div class="repfill"></div>' +
      '<button class="repbtn">' + Ui.esc(t('holdBtn')) + '</button></div><div class="repmsg"></div></div>' +
      '<div class="phint">' + Ui.esc(t('repairHint')) + '</div>';
    var RING = 1.4, GOOD0 = 0.68, GOOD1 = 0.86, OK0 = 0.5, OK1 = 0.98;
    var btn = panel.querySelector('.repbtn'), fill = panel.querySelector('.repfill'), green = panel.querySelector('.repgreen');
    var msg = panel.querySelector('.repmsg'), hn = panel.querySelector('.hullnum');
    green.style.setProperty('--g0', (GOOD0 * 360) + 'deg'); green.style.setProperty('--g1', (GOOD1 * 360) + 'deg');
    var t0 = 0, raf = 0;
    function prog() { return clamp((Date.now() - t0) / 1000 / RING, 0, 1.2); }
    function draw() {
      var p = prog();
      fill.style.setProperty('--p', (Math.min(p, 1) * 360) + 'deg');
      if (p >= 1.05) { release(true); return; }
      raf = requestAnimationFrame(draw);
    }
    function release(snap) {
      if (!t0) return;
      var p = prog(), q = 0;
      if (!snap && p >= GOOD0 && p <= GOOD1) q = 2; else if (!snap && p >= OK0 && p <= OK1) q = 1;
      t0 = 0; cancelAnimationFrame(raf);
      fill.style.setProperty('--p', '0deg'); btn.classList.remove('down');
      msg.textContent = t(q === 2 ? 'repPerfect' : q === 1 ? 'repOk' : 'repSnap');
      msg.className = 'repmsg q' + q;
      if (client) client.send({ t: 'in', s: 'repair', q: q });
      if (navigator.vibrate) { try { navigator.vibrate(q === 2 ? [20, 30, 20] : 30); } catch (err) { /* ignore */ } }
    }
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      t0 = Date.now(); msg.textContent = ''; btn.classList.add('down'); draw();
    });
    btn.addEventListener('pointerup', function () { release(false); });
    btn.addEventListener('pointercancel', function () { release(false); });
    uis.repair = { update: function (m) { if (m.hull != null) hn.textContent = '  ' + t('hullLbl') + ' ' + m.hull; } };
  }

  // Radar: only this phone sees the hidden rocks. Shout the column number!
  function buildRadar(panel) {
    panel.innerHTML = '<div class="plabel">' + Ui.esc(t('st_radar')) + '</div>' +
      '<canvas class="radar"></canvas><div class="radmsg"></div>' +
      '<div class="phint">' + Ui.esc(t('radarHint')) + '</div>';
    var cv = panel.querySelector('canvas'), msg = panel.querySelector('.radmsg');
    var blips = [], sx = 0.5;
    function draw() {
      var r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      var g = cv.getContext('2d');
      g.fillStyle = '#0c2a1a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(80,255,150,.35)'; g.lineWidth = 2 * dpr; g.font = (14 * dpr) + 'px sans-serif'; g.fillStyle = '#7dffb0'; g.textAlign = 'center';
      for (var c = 1; c <= 5; c++) {
        var x = (c - 0.5) / 5 * w;
        if (c > 1) { g.beginPath(); g.setLineDash([8 * dpr, 8 * dpr]); g.moveTo((c - 1) / 5 * w, 0); g.lineTo((c - 1) / 5 * w, h); g.stroke(); }
        g.fillText(String(c), x, h - 8 * dpr);
      }
      g.setLineDash([]);
      for (var i = 0; i < blips.length; i++) {
        var b = blips[i], bx = b[0] * w, by = b[1] * h, br = Math.max(10 * dpr, b[2] * w * 1.1);
        g.fillStyle = '#ff5a36'; g.strokeStyle = '#fff'; g.lineWidth = 3 * dpr;
        g.beginPath(); g.arc(bx, by, br, 0, 6.3); g.fill(); g.stroke();
      }
      g.fillStyle = '#4d8dff'; g.fillRect(sx * w - 14 * dpr, h - 40 * dpr, 28 * dpr, 22 * dpr);
    }
    uis.radar = {
      update: function (m) {
        if (m.rd) { blips = m.rd; sx = m.sx != null ? m.sx : sx; draw();
          if (blips.length) { var c = Math.min(5, Math.max(1, Math.ceil(blips[0][0] * 5))); msg.textContent = t('colLbl', { n: c }); msg.classList.add('on'); }
          else { msg.textContent = t('radarClear'); msg.classList.remove('on'); } }
      }
    };
    setTimeout(draw, 30);
  }

  function dropConnection() {
    clearSession();
    joined = false; joinedOnce = false; pendingJoin = false; me = null;
    leaveGame(); lastEnd = null;
    if (client) { client.close(); client = null; }
    $('overlay').classList.remove('on');
    releaseWake();
  }

  /* ---------------------------------------------------------- profile */
  function renderSwatches() {
    var box = $('swatches');
    box.innerHTML = '';
    C.COLORS.forEach(function (col) {
      var b = document.createElement('button');
      var isTaken = taken.indexOf(col) >= 0;
      b.className = 'sw' + (col === chosen ? ' sel' : '') + (isTaken ? ' taken' : '');
      b.style.background = col;
      b.disabled = isTaken;
      b.setAttribute('aria-label', col);
      b.addEventListener('click', function () { chosen = col; setErr('profErr', ''); renderSwatches(); renderLook(); });
      box.appendChild(b);
    });
    if (chosen && taken.indexOf(chosen) >= 0) chosen = null;
  }

  /* ---------------------------------------------------------- character look */
  var LOOK_ROWS = [['h', 'lookHat'], ['f', 'lookFace'], ['a', 'lookAcc'], ['b', 'lookBody']];
  function loadLook() {
    try { var raw = localStorage.getItem('oneship.look'); if (raw) return Ui.cleanLook(JSON.parse(raw)); } catch (e) {}
    return Ui.randomLook();
  }
  function saveLook() { try { localStorage.setItem('oneship.look', JSON.stringify(look)); } catch (e) {} }
  function renderLook() {
    $('lookPreview').innerHTML = Ui.avatar(chosen || '#ffcf3f', look);
    var box = $('lookRows');
    if (!box.firstChild) {
      LOOK_ROWS.forEach(function (r) {
        var row = document.createElement('div'); row.className = 'look-row'; row.dataset.k = r[0];
        row.innerHTML = '<button type="button" class="lk-btn" data-d="-1" aria-label="prev">&#9664;</button><span class="lk-name"></span><button type="button" class="lk-btn" data-d="1" aria-label="next">&#9654;</button>';
        row.addEventListener('click', function (e) {
          var b = e.target.closest && e.target.closest('.lk-btn'); if (!b) return;
          var n = Ui.LOOK_COUNTS[r[0]];
          look[r[0]] = (look[r[0]] + Number(b.dataset.d) + n) % n; saveLook(); renderLook();
        });
        box.appendChild(row);
      });
      $('lookDice').addEventListener('click', function () { look = Ui.randomLook(); saveLook(); renderLook(); });
    }
    LOOK_ROWS.forEach(function (r) {
      box.querySelector('[data-k="' + r[0] + '"] .lk-name').textContent = t(r[1] + '_' + look[r[0]]);
    });
  }

  function submitProfile() {
    var name = $('nameInput').value.replace(/\s+/g, ' ').trim();
    if (!name) { setErr('profErr', 'nameRequired'); return; }
    if (!chosen) { setErr('profErr', 'pickColorFirst'); return; }
    setErr('profErr', '');
    pendingJoin = true;
    client.send({ t: 'join', name: name, color: chosen, look: look, lang: I18n.lang() });
  }

  /* ---------------------------------------------------------- lobby screen */
  function renderLobby() {
    if (!me) return;
    $('myAvatar').innerHTML = Ui.avatar(me.color, me.look);
    $('myName').textContent = me.name;
    $('mySeat').textContent = t('seatLabel', { n: me.seat + 1 });
    $('testBtn').style.setProperty('--pc', me.color);
    renderPressed();
    renderSignal();
    renderAwake();
  }
  function renderPressed() { $('pressed').textContent = t('pressedN', { n: pressed }); }
  function wireGoal() { $('goalBtn').addEventListener('click', function () { toggleAgenda($('agOverlay').hidden, 7000); }); $('agOverlay').addEventListener('click', function () { toggleAgenda(false); }); }
  function renderSignal() { $('signal').textContent = lastRtt ? t('signal', { ms: lastRtt }) : ''; }
  function renderAwake() {
    var el = $('awake');
    el.textContent = wake ? '✓ ' + t('awake') : t('awakeNo');
    el.classList.toggle('bad', !wake);
  }

  function press() {
    if (!client || !joined) return;
    pressed++;
    client.send({ t: 'test' });
    if (navigator.vibrate) { try { navigator.vibrate(25); } catch (e) { /* ignore */ } }
    renderPressed();
    var b = $('testBtn');
    b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
  }

  /* ---------------------------------------------------------- wake lock */
  function requestWake() {
    if (!('wakeLock' in navigator)) { renderAwake(); return; }
    navigator.wakeLock.request('screen').then(function (lock) {
      wake = lock;
      lock.addEventListener('release', function () { wake = null; renderAwake(); });
      renderAwake();
    }).catch(function () { wake = null; renderAwake(); });
  }
  function releaseWake() {
    if (wake) { try { wake.release(); } catch (e) { /* ignore */ } wake = null; }
  }

  /* ---------------------------------------------------------- init */
  function relabel() {
    I18n.apply();
    $('langBtn').textContent = t('langBtn');
    // Re-render dynamic strings.
    ['codeErr', 'profErr'].forEach(function (id) {
      var el = $(id);
      if (el.dataset.k) el.textContent = t(el.dataset.k, el.dataset.p ? JSON.parse(el.dataset.p) : undefined);
    });
    renderLobby();
    if (gameOn) buildPanels();
    if (lastEnd) endGame(lastEnd);
  }

  function init() {
    relabel(); wireGoal();
    $('langBtn').addEventListener('click', function () { I18n.toggle(); });
    I18n.onChange(function () { relabel(); renderAgenda(); if ($('lookRows').firstChild) renderLook(); });

    var code = $('codeInput');
    code.addEventListener('input', function () {
      code.value = code.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, C.CODE_LENGTH);
      setErr('codeErr', '');
    });
    function go() {
      var v = code.value;
      if (v.length !== C.CODE_LENGTH) { setErr('codeErr', 'codeShort'); return; }
      connect(v);
    }
    $('goBtn').addEventListener('click', go);
    code.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });

    $('skipBtn').addEventListener('click', function () { if (tutTimer) { clearTimeout(tutTimer); tutTimer = null; finishTutorial(tutFirst); } });
    $('cancelBtn').addEventListener('click', function () { dropConnection(); showCode(); });

    $('nameInput').maxLength = C.NAME_MAX;
    $('joinBtn').addEventListener('click', submitProfile);
    $('nameInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') submitProfile(); });

    $('testBtn').addEventListener('pointerdown', function (e) { e.preventDefault(); press(); });
    $('leaveBtn').addEventListener('click', function () {
      if (client) client.send({ t: 'leave' });
      setTimeout(function () { dropConnection(); showCode(); }, 60);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        if (joined) requestWake();
        if (client) client.poke();
      }
    });
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // Where to start: ?room=XXXX (QR), else a saved session, else the code screen.
    var roomParam = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '');
    var sess = loadSession();
    if (roomParam.length === C.CODE_LENGTH) { code.value = roomParam; connect(roomParam); }
    else if (sess) { code.value = sess.room; connect(sess.room); }
    else showCode();
  }

  init();
})();
