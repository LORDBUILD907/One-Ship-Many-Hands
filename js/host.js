/* host.js - shared-screen page. The host owns the authoritative state (Lobby + Game).
 * Phones only send inputs and receive their role and private info.
 *
 * Phone -> host: join | test | leave | ready
 *   | in {s:'steering',x} | in {s:'cannon',a,f?} | in {s:'shields',a} | in {s:'engine',side} | in {s:'repair',q}
 * Host -> phone: lobby | welcome | reject | kicked | testAck | role | next | info | end | toLobby
 *   info = {p?: power, h?/l?: cannon heat/locked, hull?: for Repair, rd?/sx?: radar blips and ship x}
 */
(function () {
  var NS = window.OneShip;
  var C = NS.Config, G = C.GAME, I18n = NS.I18n, Net = NS.Net, Lobby = NS.Lobby, Ui = NS.Ui, Sfx = NS.Sfx;
  var Agendas = NS.Agendas, Roles = NS.Roles, Game = NS.Game, Renderer = NS.Renderer;
  var t = I18n.t;
  var $ = function (id) { return document.getElementById(id); };

  var params = new URLSearchParams(location.search);
  var DEBUG = params.has('debug');

  var lobby = new Lobby(C);
  var net = null;
  var bots = null;
  var lastQrUrl = null;
  var slotEls = [];

  // One match = briefing -> countdown -> [ playing -> break ] x 8 -> ended
  var match = {
    phase: 'lobby', game: null, roles: null, nextRoles: null, stations: [], rotation: 0,
    ready: {}, t0: 0, cd: 0, lastCd: null, lastBreak: null,
    acc: 0, heatT: 0, endAt: 0, endMsg: null, renderer: null, last: 0, running: false, goUntil: 0, goLabel: '',
    director: null, tracker: null, banner: null, evSeen: 0, guess: null, agT: 0
  };
  // Game mode: 'crew' (everyone co-operates) or 'agendas' (secret goals too). Remembered between visits.
  var mode = 'crew';
  try { if (localStorage.getItem('oneship.mode') === 'agendas') mode = 'agendas'; } catch (e) {}
  function setMode(m) {
    mode = m === 'agendas' ? 'agendas' : 'crew';
    try { localStorage.setItem('oneship.mode', mode); } catch (e) {}
    renderModes(); broadcastLobby();
  }

  /* ------------------------------------------------------------ network */
  function startNet() {
    net = Net.createHost({ code: (params.get('code') || '').toUpperCase() || null });
    net.on('status', function (s, err) { net.lastErr = err; renderRoom(); });
    net.on('link', function (link) { link.send(lobbyState()); });
    net.on('message', onMessage);
    net.on('close', onLinkClosed);
    net.on('rtt', function (link) {
      var p = lobby.findByLink(link.id);
      if (p) { p.rtt = link.rtt; updateMeta(p); }
    });
    net.start();
    bots = NS.Bots ? NS.Bots.create(net, lobby) : null;
  }

  function lobbyState() {
    return {
      t: 'lobby', mode: mode, lang: I18n.lang(), theme: NS.Theme.get(), taken: lobby.takenColors(),
      count: lobby.players.length, max: C.MAX_PLAYERS, phase: lobby.phase,
      players: lobby.publicPlayers()
    };
  }
  function broadcastLobby() { net.broadcast(lobbyState()); }

  function sendTo(p, msg) {
    var l = p && p.linkId ? net.links.get(p.linkId) : null;
    if (l) l.send(msg);
  }

  function onMessage(link, msg) {
    if (!msg || typeof msg.t !== 'string') return;
    var p;
    switch (msg.t) {
      case 'join': return onJoin(link, msg);
      case 'test':
        p = lobby.findByLink(link.id);
        if (!p) return;
        p.testCount++;
        Sfx.honk(p.seat);
        renderSlot(p.seat);
        bump(p.seat);
        link.send({ t: 'testAck', n: p.testCount });
        return;
      case 'leave':
        p = lobby.findByLink(link.id);
        if (p && match.phase === 'lobby') { lobby.remove(p.seat); Sfx.leave(); renderAll(); broadcastLobby(); }
        return;
      case 'ready':
        p = lobby.findByLink(link.id);
        if (p && match.phase === 'briefing') { match.ready[p.seat] = true; renderVeil(); }
        return;
      case 'in':
        return onInput(link, msg);
      case 'guess':
        p = lobby.findByLink(link.id);
        if (p) onGuess(p, msg);
        return;
    }
  }

  function onInput(link, msg) {
    var p = lobby.findByLink(link.id), g = match.game;
    if (!p || !g || !match.roles || match.phase === 'lobby' || match.phase === 'ended') return;
    if ((match.roles.bySeat[p.seat] || []).indexOf(msg.s) < 0) return;   // not your station
    if (match.director && match.director.swapped(p.seat, msg.s)) {       // event: controls swapped
      msg = Object.assign({}, msg);
      if (typeof msg.x === 'number') msg.x = 1 - msg.x;
      if (typeof msg.a === 'number') msg.a = -msg.a;
    }
    if (msg.s === 'steering') {
      if (typeof msg.x === 'number' && isFinite(msg.x)) g.setSteer(msg.x);
    } else if (msg.s === 'cannon') {
      if (typeof msg.a !== 'number' || !isFinite(msg.a)) return;
      if (msg.f && match.phase === 'playing') g.fire(msg.a);
      else g.setAim(msg.a);
    } else if (msg.s === 'shields') {
      if (typeof msg.a === 'number' && isFinite(msg.a)) g.setShield(msg.a);
    } else if (match.phase !== 'playing') {
      return;
    } else if (msg.s === 'engine') {
      g.pump(msg.side === 1 ? 1 : 0);
    } else if (msg.s === 'repair') {
      g.repair(msg.q === 2 ? 2 : msg.q === 1 ? 1 : 0);
    }
  }

  function onJoin(link, msg) {
    var res = lobby.join(link.id, msg);
    if (!res.ok) {
      link.send({ t: 'reject', reason: res.reason });
      link.send(lobbyState());
      return;
    }
    var p = res.player;
    if (res.oldLinkId) {
      var old = net.links.get(res.oldLinkId);
      if (old) old.close();
    }
    link.send({ t: 'welcome', seat: p.seat, token: p.token, name: p.name, color: p.color, look: p.look });
    p.rtt = link.rtt || 0;
    if (!res.reconnected) Sfx.join();
    renderAll();
    broadcastLobby();
    if (res.reconnected) syncPlayer(p, link);
  }

  // A phone came back mid-match: give it its station (or the result) again.
  function syncPlayer(p, link) {
    if (match.phase === 'lobby') return;
    if (match.phase === 'ended') { if (match.endMsg) link.send(match.endMsg); return; }
    match.ready[p.seat] = true;
    link.send(roleMsg(p, false));
    if (match.phase === 'break' && match.nextRoles) link.send({ t: 'next', stations: match.nextRoles.bySeat[p.seat] || [] });
    sendAgenda(p);
    if (match.guess) sendGuess(p);
    if (match.phase === 'briefing') renderVeil();
  }

  function onLinkClosed(link) {
    var p = lobby.disconnect(link.id);
    if (p) { renderAll(); broadcastLobby(); if (match.phase === 'briefing' || match.phase === 'break') renderVeil(); }
  }

  function removePlayer(seat) {
    if (match.phase !== 'lobby') return;
    var p = lobby.remove(seat);
    if (!p) return;
    if (p.linkId) {
      var l = net.links.get(p.linkId);
      if (l) { l.send({ t: 'kicked' }); setTimeout(function () { l.close(); }, 50); }
    }
    Sfx.leave();
    renderAll();
    broadcastLobby();
  }

  /* ------------------------------------------------------------ lobby rendering */
  function joinUrl(code) {
    var u = new URL('play.html', location.href);
    u.search = '?room=' + code;
    u.hash = '';
    return u;
  }

  function renderRoom() {
    if (!net) return;
    var st = net.status;
    var codeEl = $('code');
    var code = net.code || '';
    codeEl.innerHTML = '';
    code.split('').forEach(function (ch) {
      var s = document.createElement('span');
      s.className = 'ch';
      s.textContent = ch;
      codeEl.appendChild(s);
    });
    codeEl.classList.toggle('dim', st !== 'open');

    var statusEl = $('netStatus'), retryBtn = $('retryBtn');
    var msg = '';
    if (st === 'connecting') msg = t('connectingBroker');
    else if (st === 'reconnecting') msg = t('brokerReconnecting');
    else if (st === 'error') msg = DEBUG ? t('offlineDebug') : (net.lastErr === 'peerjs-missing' ? t('peerMissing') : t('brokerError'));
    statusEl.textContent = msg;
    statusEl.classList.toggle('on', !!msg);
    retryBtn.hidden = st !== 'error';

    var u = joinUrl(code);
    $('joinUrl').textContent = t('joinAt', { url: u.host + u.pathname });

    var canvas = $('qr');
    if (st === 'open') {
      var full = u.toString();
      if (full !== lastQrUrl) {
        lastQrUrl = full;
        canvas.hidden = !Ui.drawQR(canvas, full);
      }
      canvas.classList.remove('dim');
    } else {
      canvas.classList.add('dim');
    }
    var dbgLink = $('dbgPhone');
    if (dbgLink) dbgLink.href = u.toString();
  }

  function buildSlots() {
    var wrap = $('slots');
    for (var i = 0; i < C.MAX_PLAYERS; i++) {
      var el = document.createElement('div');
      el.className = 'slot empty';
      wrap.appendChild(el);
      slotEls.push(el);
    }
    wrap.addEventListener('click', function (e) {
      var b = e.target.closest('.x');
      if (b) removePlayer(parseInt(b.getAttribute('data-seat'), 10));
    });
  }

  function metaText(p) {
    if (!p.connected) return t('reconnecting');
    return p.rtt ? p.rtt + ' ms' : '';
  }
  function updateMeta(p) {
    var el = slotEls[p.seat] && slotEls[p.seat].querySelector('.meta');
    if (el) el.textContent = metaText(p);
  }

  function renderSlot(i) {
    var el = slotEls[i];
    var p = lobby.findBySeat(i);
    if (!p) {
      el.className = 'slot empty';
      el.style.removeProperty('--pc');
      el.innerHTML = '<div class="ghost">+</div><div class="nm">' + Ui.esc(t('emptySeat')) + '</div>';
      return;
    }
    el.className = 'slot' + (p.connected ? '' : ' off');
    el.style.setProperty('--pc', p.color);
    el.innerHTML =
      '<div class="av">' + Ui.avatar(p.color, p.look) + '</div>' +
      '<div class="nm">' + Ui.esc(p.name) + (p.isBot ? ' 🤖' : '') + '</div>' +
      '<div class="meta">' + Ui.esc(metaText(p)) + '</div>' +
      '<div class="cnt">' + (p.testCount ? '×' + p.testCount : '') + '</div>' +
      '<button class="x" data-seat="' + i + '" title="' + Ui.esc(t('remove')) + '">✕</button>';
  }

  function bump(i) {
    var el = slotEls[i];
    el.classList.remove('bump');
    void el.offsetWidth; // restart animation
    el.classList.add('bump');
  }

  function renderLayout() {
    var n = Math.max(lobby.players.length, 2);
    var lay = Lobby.layoutFor(n);
    $('layoutTitle').textContent = t('layoutTitle', { n: n });
    $('layoutDesc').textContent = t(lay.key);
    var chips = $('stations');
    chips.innerHTML = '';
    lay.stations.forEach(function (s) {
      var c = document.createElement('span');
      c.className = 'chip st-' + s;
      c.textContent = t('st_' + s);
      chips.appendChild(c);
    });
  }

  function minPlayers() { return DEBUG ? 1 : C.MIN_PLAYERS; }

  function renderStart() {
    var n = lobby.players.length;
    $('crewCount').textContent = t('crewCount', { n: n, max: C.MAX_PLAYERS });
    var btn = $('startBtn');
    var ok = n >= minPlayers();
    btn.disabled = !ok;
    btn.textContent = ok ? t('start') : t('needMore', { n: C.MIN_PLAYERS });
  }

  function renderAll() {
    for (var i = 0; i < C.MAX_PLAYERS; i++) renderSlot(i);
    renderLayout();
    renderStart();
    renderDebug();
  }

  /* ------------------------------------------------------------ match flow */
  function roleMsg(p, tutorial) {
    return { t: 'role', stations: (match.roles && match.roles.bySeat[p.seat]) || [], tutorial: !!tutorial };
  }

  function startMatch(skipTutorial) {
    if (match.phase !== 'lobby') return;
    if (lobby.players.length < minPlayers()) return;
    Sfx.unlock();
    lobby.phase = 'playing';
    match.stations = Roles.stationsFor(lobby.players.length);
    match.roles = Roles.assign(lobby.players.map(function (p) { return p.seat; }), match.stations);
    match.nextRoles = null; match.rotation = 0;
    match.game = new Game({ players: lobby.players.length, stations: match.stations });
    match.ready = {};
    setupStage4();
    match.acc = 0; match.heatT = 0; match.endMsg = null; match.lastCd = null; match.goUntil = 0; match.goLabel = '';
    match.phase = 'briefing';
    match.t0 = performance.now();
    if (skipTutorial) lobby.players.forEach(function (p) { match.ready[p.seat] = true; });

    document.body.classList.add('ingame');
    $('gameView').hidden = false;
    if (!match.renderer) {
      match.renderer = new Renderer($('stage'));
      window.addEventListener('resize', function () { match.renderer.resize(); });
    }
    match.renderer.resize();
    lobby.players.forEach(function (p) { sendTo(p, roleMsg(p, !skipTutorial)); sendAgenda(p); });
    renderVeil();
    if (!match.running) { match.running = true; match.last = performance.now(); requestAnimationFrame(frame); }
  }

  function startCountdown() {
    match.phase = 'countdown';
    match.cd = G.COUNTDOWN_S;
    match.lastCd = null;
    renderVeil();
  }

  function beginPlay() {
    match.phase = 'playing';
    if (match.director) match.director.startWave(1, match.game.waves);
    match.goLabel = t('go');
    match.goUntil = performance.now() + 800;
    Sfx.beep(true);
    renderVeil();
  }

  function seatList() { return lobby.players.map(function (p) { return p.seat; }); }

  // Wave finished: 3 s warning, then everybody swaps stations (and waits for tutorials, up to BREAK_MAX).
  function startBreak() {
    match.phase = 'break';
    match.t0 = performance.now();
    match.ready = {};
    match.lastBreak = null;
    match.rotation++;
    if (match.tracker) match.tracker.onWaveEnd(match.roles);
    if (match.director) match.director.cancelAll();
    match.banner = null;
    match.nextRoles = Roles.rotate(seatList(), match.stations, match.roles);
    lobby.players.forEach(function (p) { sendTo(p, { t: 'next', stations: match.nextRoles.bySeat[p.seat] || [] }); });
    Sfx.win();
    renderVeil();
  }

  function finishBreak() {
    match.roles = match.nextRoles; match.nextRoles = null;
    if (match.tracker) match.tracker.visit(match.roles);
    lobby.players.forEach(function (p) { sendTo(p, roleMsg(p, false)); });
    match.game.nextWave();
    if (match.director) match.director.startWave(match.game.wave, match.game.waves);
    match.acc = 0;
    match.phase = 'playing';
    match.goLabel = t('waveGo', { n: match.game.wave });
    match.goUntil = performance.now() + 1300;
    Sfx.beep(true);
    renderVeil();
  }

  function endMatch() {
    var g = match.game;
    if (match.director) match.director.cancelAll();
    match.banner = null;
    if (match.tracker && !match.agDone) {
      match.agDone = true;
      match.tracker.finish(Math.round(g.ship.hull / g.ship.maxHull * 100));
      if (g.over === 'win' && connectedSeats().length > 1) { startGuess(); return; }
    }
    finishEnd();
  }

  function finishEnd() {
    var g = match.game;
    match.guess = null;
    match.phase = 'ended';
    match.endAt = performance.now() + (g.over === 'lose' ? 1800 : 900);
    match.endMsg = { t: 'end', result: g.over, score: g.score, hull: Math.round(g.ship.hull), stats: g.stats };
    match.agResults = match.tracker ? match.tracker.results() : null;
    if (match.agResults) {
      match.agResults.forEach(function (r) { r.rank = 0; });
      match.agResults.forEach(function (r, i) { r.rank = i + 1; });
    }
    lobby.players.forEach(function (p) {
      var m = Object.assign({}, match.endMsg);
      var row = match.agResults && match.agResults.filter(function (r) { return r.seat === p.seat; })[0];
      if (row) m.ag = { id: row.id, done: row.done, pts: row.agendaPts, gp: row.guessPts, total: row.total, rank: row.rank, win: row.winner && g.over === 'win' };
      sendTo(p, m);
    });
    renderVeil();
  }


  /* ------------------------------------------------------------ Stage 4: events, secret agendas */
  function seatPlayer(seat) { return lobby.findBySeat(seat); }
  function connectedSeats() { return lobby.players.filter(function (p) { return p.connected; }).map(function (p) { return p.seat; }); }

  function say(key, params, kind) {
    match.banner = { text: t(key, params || {}), kind: kind || 'info', until: performance.now() + 4500, born: performance.now() };
    if (kind === 'hqbad') Sfx.jam(); else if (kind === 'hqgood') Sfx.win(); else if (kind === 'cat') Sfx.meow(); else if (kind === 'swap') Sfx.swap(); else if (kind === 'hq') Sfx.hqPing(); else if (kind === 'boss' || kind === 'cut') { /* has its own sound */ } else Sfx.beep(true);
  }

  function setupStage4() {
    var seats = seatList(), rng = Math.random;
    match.agDone = false; match.guess = null; match.agResults = null; match.banner = null; match.evSeen = 0;
    match.director = new NS.Events.Director({
      game: match.game, G: G, rng: rng,
      seatsFor: function (st) { return (match.roles && match.roles.byStation[st]) || []; },
      allSeats: function () { return connectedSeats().length ? connectedSeats() : seats; },
      seatName: function (seat) { var p = seatPlayer(seat); return p ? p.name : '?'; },
      send: function (seat, m) { var p = seatPlayer(seat); if (p) sendTo(p, m); },
      sendAll: function (m) { lobby.players.forEach(function (p) { sendTo(p, m); }); },
      say: say
    });
    match.tracker = null;
    if (mode === 'agendas') {
      var deals = NS.Agendas.deal(seats, match.stations, rng);
      match.tracker = new NS.Agendas.Tracker(seats, match.stations, deals, G);
      match.tracker.visit(match.roles);
    }
  }

  function sendAgenda(p) {
    if (!match.tracker || !match.tracker.deals[p.seat]) return;
    sendTo(p, { t: 'agenda', id: match.tracker.deals[p.seat] });
  }

  // Called after every simulation step: feed new game events to the director and the agenda tracker.
  function stage4Step(dt) {
    var g = match.game, i;
    if (match.director) match.director.update(dt);
    for (i = match.evSeen; i < g.events.length; i++) {
      if (match.director) match.director.onGameEvent(g.events[i]);
      if (match.tracker) match.tracker.onGameEvent(g.events[i], match.roles);
    }
    match.evSeen = g.events.length;
  }

  function startGuess() {
    var T = match.tracker, seats = seatList(), opts = {};
    seats.forEach(function (seat) { opts[seat] = T.options(seat, Math.random); });
    match.guess = { opts: opts, left: G.GUESS_SECONDS, shown: -1 };
    match.phase = 'guess';
    lobby.players.forEach(sendGuess);
    Sfx.beep(true);
    renderVeil();
  }
  function sendGuess(p) {
    if (!match.guess) return;
    var targets = lobby.players.filter(function (q) { return q.seat !== p.seat; }).map(function (q) {
      return { seat: q.seat, name: q.name, color: q.color, look: q.look, opts: match.guess.opts[q.seat], done: !!(match.tracker._g && match.tracker._g[p.seat + ':' + q.seat]) };
    });
    sendTo(p, { t: 'guessStart', targets: targets, secs: Math.ceil(match.guess.left) });
  }
  function onGuess(p, msg) {
    if (match.phase !== 'guess' || !match.guess || typeof msg.target !== 'number') return;
    if ((match.guess.opts[msg.target] || []).indexOf(msg.id) < 0) return;
    var r = match.tracker.guess(p.seat, msg.target, msg.id);
    if (r !== null) { sendTo(p, { t: 'guessAck', target: msg.target, right: r }); Sfx.tick(); renderVeil(); }
  }
  function guessComplete() {
    var T = match.tracker, seats = seatList();
    return connectedSeats().every(function (seat) { return T.guessCount(seat) >= seats.length - 1; });
  }

  function renderModes() {
    var box = $('modeBox'); if (!box) return;
    box.innerHTML = '<div class="mode-title">' + Ui.esc(t('modeTitle')) + '</div>';
    ['crew', 'agendas'].forEach(function (m) {
      var b = document.createElement('button');
      b.className = 'mode-btn' + (mode === m ? ' on' : '');
      b.innerHTML = '<b>' + Ui.esc(t('mode_' + m)) + '</b><span>' + Ui.esc(t('modeDesc_' + m)) + '</span>';
      b.addEventListener('click', function () { if (match.phase === 'lobby') setMode(m); });
      box.appendChild(b);
    });
  }

  function backToLobby() {
    match.phase = 'lobby';
    match.game = null;
    lobby.phase = 'lobby';
    document.body.classList.remove('ingame');
    $('gameView').hidden = true;
    $('veil').hidden = true;
    net.broadcast({ t: 'toLobby' });
    renderAll();
    broadcastLobby();
  }

  function again() {
    match.phase = 'lobby';
    startMatch(true);
  }

  function allReady() {
    return lobby.players.every(function (p) { return !p.connected || match.ready[p.seat]; });
  }

  function holders() {
    var g = match.game, out = [];
    match.stations.forEach(function (st) {
      var names = (match.roles.byStation[st] || []).map(function (seat) { return lobby.findBySeat(seat); }).filter(Boolean);
      out.push({ station: st, label: names.map(function (p) { return p.name; }).join(' + '),
        color: names[0] ? names[0].color : null, looks: names.map(function (p) { return p.look || {}; }), auto: !!g.auto[st] });
    });
    return out;
  }

  function updateAutopilot() {
    match.stations.forEach(function (st) {
      var seats = match.roles.byStation[st] || [];
      match.game.auto[st] = seats.every(function (seat) {
        var p = lobby.findBySeat(seat);
        return !p || !p.connected;
      });
    });
  }

  function handleEvents(list) {
    for (var i = 0; i < list.length; i++) {
      switch (list[i].type) {
        case 'shot': Sfx.shoot(); break;
        case 'bonk': Sfx.bonk(); break;
        case 'boom': Sfx.boom(); break;
        case 'hit': Sfx.hit(); break;
        case 'overheat': Sfx.overheat(); break;
        case 'jam': Sfx.jam(); break;
        case 'block': Sfx.block(); break;
        case 'bolt': Sfx.zap(); break;
        case 'drone': Sfx.drone(); break;
        case 'pump': Sfx.pump(list[i].good); break;
        case 'repair': Sfx.repair(list[i].q); break;
        case 'nopower': Sfx.jam(); break;
        case 'bosshit': Sfx.bossHit(); break;
        case 'bossstart': Sfx.roar(); say('bossIncoming', {}, 'boss'); break;
        case 'bossdead': Sfx.bossDie(); break;
        case 'powercut': Sfx.powerDown(); break;
        case 'powerback': Sfx.powerUp(); break;
        case 'win': Sfx.win(); break;
        case 'lose': Sfx.lose(); break;
      }
    }
    match.renderer.addEvents(list);
  }

  function stepGame(dt) {
    var g = match.game, STEP = 1 / 60;
    match.acc += dt;
    while (match.acc >= STEP) {
      updateAutopilot();
      g.update(STEP);
      stage4Step(STEP);
      match.acc -= STEP;
      if (g.over) break;
    }
    match.heatT -= dt;
    if (match.heatT <= 0) { match.heatT = 0.1; sendInfo(); }
    if (g.over) endMatch();
    else if (g.between) startBreak();
  }

  // Private info, ten times a second, only what each phone's stations need.
  function sendInfo() {
    var g = match.game;
    lobby.players.forEach(function (p) {
      var mine = match.roles.bySeat[p.seat] || [];
      if (!p.connected || !mine.length) return;
      var m = { t: 'info' };
      if (g.has.engine && (mine.indexOf('shields') >= 0 || mine.indexOf('engine') >= 0 || mine.indexOf('cannon') >= 0)) m.p = Math.round(g.power);
      if (mine.indexOf('cannon') >= 0) { m.h = Math.round(g.cannon.heat * 100) / 100; m.l = g.cannon.locked; }
      if (mine.indexOf('repair') >= 0) m.hull = Math.round(g.ship.hull);
      if (match.tracker) { var pr = match.tracker.progress(p.seat); m.ag = [pr.value, pr.target]; }
      if (mine.indexOf('radar') >= 0) { m.rd = g.radarBlips(); m.sx = Math.round(g.ship.x / G.W * 1000) / 1000; }
      sendTo(p, m);
    });
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (ts - match.last) / 1000);
    match.last = ts;
    var g = match.game;
    if (!g || match.phase === 'lobby') return;

    if (match.phase === 'briefing') {
      var el = ts - match.t0;
      if ((allReady() && el > 1500) || el > G.BRIEFING_MS) startCountdown();
    } else if (match.phase === 'countdown') {
      match.cd -= dt;
      var n = Math.ceil(match.cd);
      if (n !== match.lastCd && n > 0) { match.lastCd = n; Sfx.beep(false); renderVeil(); }
      if (match.cd <= 0) beginPlay();
    } else if (match.phase === 'break') {
      var bel = (ts - match.t0) / 1000, sec = Math.max(0, Math.ceil(G.BREAK_MIN - bel));
      if (sec !== match.lastBreak) { match.lastBreak = sec; if (sec > 0) Sfx.beep(false); renderVeil(); }
      if (bel >= G.BREAK_MIN && (allReady() || bel >= G.BREAK_MAX)) finishBreak();
    } else if (match.phase === 'playing') {
      stepGame(dt);
      if (match.goUntil && ts > match.goUntil) { match.goUntil = 0; renderVeil(); }
    } else if (match.phase === 'ended') {
      if (match.endAt && ts >= match.endAt) { match.endAt = 0; renderVeil(); }
      if (g.over === 'lose') g.update(0);
    }

    if (match.phase === 'guess') {
      match.guess.left -= dt;
      if (match.guess.left <= 0 || guessComplete()) finishEnd();
      else if (Math.ceil(match.guess.left) !== match.guess.shown) renderVeil();
    }
    var events = g.events.splice(0, g.events.length);
    match.evSeen = 0;
    if (events.length) handleEvents(events);
    var banner = match.banner && performance.now() < match.banner.until ? match.banner : null;
    match.renderer.draw(g, { holders: holders(), phase: match.phase, banner: banner, bannerT: banner ? (banner.until - performance.now()) / 1000 : 0 }, dt);
  }

  /* ------------------------------------------------------------ veil (briefing, countdown, result) */
  function agendaTable(shipSurvived) {
    var rows = match.agResults.map(function (r) {
      var p = seatPlayer(r.seat); if (!p) return '';
      var crown = r.winner && shipSurvived ? '<span class="crown">★</span>' : '';
      var prog = r.done ? '✓' : (Agendas.BY_ID[r.id].bool ? '✗' : r.value + '/' + r.target);
      return '<div class="ag-row' + (r.winner && shipSurvived ? ' win' : '') + '" style="--pc:' + Ui.esc(p.color) + '"><div class="av">' + Ui.avatar(p.color, p.look) + '</div>' +
        '<div class="an">' + crown + Ui.esc(p.name) + '</div><div class="at">' + Ui.esc(t('ag_' + r.id)) + ' <em>' + prog + '</em></div>' +
        '<div class="ap">' + r.agendaPts + (r.guessPts ? ' +' + r.guessPts : '') + '<b>' + r.total + '</b></div></div>';
    }).join('');
    return '<div class="res-line small">' + Ui.esc(t(shipSurvived ? 'agWinner' : 'agSunk')) + '</div><div class="ag-table">' + rows + '</div>';
  }

  function renderVeil() {
    var v = $('veil'), title = $('veilTitle'), body = $('veilBody'), btns = $('veilBtns');
    var ph = match.phase, g = match.game;
    btns.innerHTML = '';
    body.innerHTML = '';
    v.className = 'veil';

    if (ph === 'briefing') {
      v.hidden = false;
      title.textContent = t('briefTitle');
      var rows = '';
      lobby.players.forEach(function (p) {
        var sts = (match.roles.bySeat[p.seat] || []).map(function (s) {
          return '<span class="chip st-' + s + '">' + Ui.esc(t('st_' + s)) + '</span>';
        }).join(' ');
        var ok = !p.connected || match.ready[p.seat];
        rows += '<div class="brief-row" style="--pc:' + Ui.esc(p.color) + '"><div class="av">' + Ui.avatar(p.color, p.look) + '</div>' +
          '<div class="bn">' + Ui.esc(p.name) + '</div><div class="bs">' + sts + '</div><div class="bk">' + (ok ? '✓' : '…') + '</div></div>';
      });
      body.innerHTML = '<div class="brief-list">' + rows + '</div><div class="veil-hint">' + Ui.esc(t('briefHint')) + '</div>';
    } else if (ph === 'countdown') {
      v.hidden = false;
      v.className = 'veil clear';
      title.textContent = String(Math.max(1, Math.ceil(match.cd)));
      title.className = 'veil-title huge';
    } else if (ph === 'playing' && match.goUntil) {
      v.hidden = false;
      v.className = 'veil clear';
      title.textContent = match.goLabel || t('go');
      title.className = 'veil-title huge go' + (match.goLabel && match.goLabel !== t('go') ? ' wave' : '');
    } else if (ph === 'break' && match.nextRoles) {
      v.hidden = false;
      title.textContent = t('waveClear', { n: g.wave });
      var left = Math.max(1, Math.ceil(G.BREAK_MIN - (performance.now() - match.t0) / 1000));
      var rows2 = '';
      lobby.players.forEach(function (p) {
        var sts = (match.nextRoles.bySeat[p.seat] || []).map(function (s) {
          return '<span class="chip st-' + s + '">' + Ui.esc(t('st_' + s)) + '</span>';
        }).join(' ');
        rows2 += '<div class="brief-row" style="--pc:' + Ui.esc(p.color) + '"><div class="av">' + Ui.avatar(p.color, p.look) + '</div>' +
          '<div class="bn">' + Ui.esc(p.name) + '</div><div class="bs">' + sts + '</div></div>';
      });
      body.innerHTML = '<div class="res-line small">' + Ui.esc(t('swapTitle')) + '</div><div class="brief-list">' + rows2 + '</div>' +
        '<div class="veil-hint">' + Ui.esc(t('swapIn', { n: left })) + '</div>';
    } else if (ph === 'guess' && match.guess) {
      v.hidden = false;
      match.guess.shown = Math.ceil(match.guess.left);
      title.textContent = t('guessTitle');
      var grows = '';
      lobby.players.forEach(function (p) {
        var n = match.tracker.guessCount(p.seat), tot = lobby.players.length - 1;
        grows += '<div class="brief-row" style="--pc:' + Ui.esc(p.color) + '"><div class="av">' + Ui.avatar(p.color, p.look) + '</div>' +
          '<div class="bn">' + Ui.esc(p.name) + '</div><div class="bs">' + n + ' / ' + tot + '</div><div class="bk">' + (n >= tot ? '✓' : '…') + '</div></div>';
      });
      body.innerHTML = '<div class="res-line small">' + Ui.esc(t('guessHint')) + '</div><div class="brief-list">' + grows + '</div>' +
        '<div class="veil-hint">' + match.guess.shown + ' s</div>';
    } else if (ph === 'ended' && !match.endAt) {
      v.hidden = false;
      title.className = 'veil-title';
      title.textContent = g.over === 'win' ? t(g.boss ? 'resWinBoss' : 'resWin') : t('resLose');
      body.innerHTML = '<div class="res-line">' + Ui.esc(t('resScore', { n: g.score })) + '</div>' +
        (match.agResults ? '' :
          '<div class="res-line small">' + Ui.esc(t('resWaves', { n: g.over === 'win' ? g.waves : g.wave - 1, max: g.waves })) + '</div>' +
          '<div class="res-line small">' + Ui.esc(t('resSmashed', { n: g.stats.destroyed })) + '</div>' +
          '<div class="res-line small">' + Ui.esc(t('resHits', { n: g.stats.hits })) + '</div>');
      if (match.agResults) body.innerHTML += agendaTable(g.over === 'win');
      var a = document.createElement('button'); a.className = 'btn big'; a.textContent = t('again');
      a.addEventListener('click', again);
      var b = document.createElement('button'); b.className = 'btn big alt'; b.textContent = t('toLobby');
      b.addEventListener('click', backToLobby);
      btns.appendChild(a); btns.appendChild(b);
    } else {
      v.hidden = true;
    }
    if (ph !== 'countdown' && !(ph === 'playing' && match.goUntil)) title.className = 'veil-title';
  }

  /* ------------------------------------------------------------ toast + debug panel */
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 3500);
  }

  function renderDebug() {
    if (!DEBUG || !bots) return;
    var list = $('dbgBots');
    list.innerHTML = '';
    bots.list().forEach(function (b) {
      var btn = document.createElement('button');
      btn.className = 'chip bot' + (b.isOnline() ? '' : ' off');
      btn.textContent = '🤖 ' + b.name + (b.isOnline() ? '' : ' (' + t('dbgDropped') + ')');
      btn.addEventListener('click', function () { b.toggleConnection(); setTimeout(renderDebug, 60); });
      list.appendChild(btn);
    });
    $('dbgSpam').textContent = bots.getSpam() ? t('dbgSpamOn') : t('dbgSpamOff');
    $('dbgPlay').textContent = t({ off: 'dbgPlayOff', sloppy: 'dbgPlaySloppy', good: 'dbgPlayGood' }[bots.getMode()]);
  }

  function buildDebug() {
    if (!DEBUG) return;
    var box = $('debug');
    document.body.classList.add('debug');
    box.hidden = false;
    box.innerHTML =
      '<div class="dbg-title" data-i18n="dbgTitle"></div>' +
      '<div class="dbg-row">' +
      '<button class="btn small" id="dbgAdd" data-i18n="dbgAddBot"></button>' +
      '<button class="btn small" id="dbgRem" data-i18n="dbgRemoveBot"></button>' +
      '<button class="btn small" id="dbgFill"></button>' +
      '</div>' +
      '<div class="dbg-row"><button class="btn small" id="dbgSpam"></button></div>' +
      '<div class="dbg-row"><button class="btn small" data-ev="swap">swap</button><button class="btn small" data-ev="cat">cat</button><button class="btn small" data-ev="cut">cut</button><button class="btn small" data-ev="hq">hq</button></div>' +
      '<div class="dbg-row"><button class="btn small" id="dbgPlay"></button></div>' +
      '<div class="dbg-row">' +
      '<button class="btn small" id="dbgHurt" data-i18n="dbgHurt"></button>' +
      '<button class="btn small" id="dbgWin" data-i18n="dbgWin"></button>' +
      '<button class="btn small" id="dbgSkip" data-i18n="dbgSkip"></button>' +
      '<button class="btn small" id="dbgW8" data-i18n="dbgWave8"></button>' +
      '</div>' +
      '<div id="dbgBots" class="dbg-row"></div>' +
      '<div class="dbg-hint" data-i18n="dbgHint"></div>' +
      '<a id="dbgPhone" class="dbg-link" target="_blank" rel="noopener" data-i18n="dbgPhoneTab"></a>';
    $('dbgAdd').addEventListener('click', function () { bots.add(); });
    $('dbgRem').addEventListener('click', function () { bots.removeLast(); });
    $('dbgFill').addEventListener('click', function () { bots.fillTo(C.MAX_PLAYERS); });
    $('dbgSpam').addEventListener('click', function () { bots.setSpam(!bots.getSpam()); renderDebug(); });
    $('dbgPlay').addEventListener('click', function () { bots.cycleMode(); renderDebug(); });
    Array.prototype.forEach.call(box.querySelectorAll('[data-ev]'), function (b) {
      b.addEventListener('click', function () { if (match.phase === 'playing' && match.director) match.director.fire(b.getAttribute('data-ev')); });
    });
    $('dbgHurt').addEventListener('click', function () { if (match.phase === 'playing') match.game.hurt(20); });
    $('dbgSkip').addEventListener('click', function () { if (match.phase === 'playing') match.game.winNow(); });
    $('dbgW8').addEventListener('click', function () { if (match.phase === 'playing') { match.game.wave = match.game.waves - 1; match.game.winNow(); } });
    $('dbgWin').addEventListener('click', function () { if (match.phase === 'playing') match.game.winNow(); });
    setInterval(renderDebug, 1000);
    // Handy for the automated tests and for poking around in the console.
    window.OneShipDebug = { match: match, lobby: lobby, bots: bots, startMatch: startMatch };
  }

  function labelStatic() {
    I18n.apply();
    $('langBtn').textContent = t('langBtn');
    if (DEBUG) $('dbgFill').textContent = t('dbgFill', { n: C.MAX_PLAYERS });
  }

  /* ------------------------------------------------------------ init */
  function init() {
    if (document.fonts && document.fonts.load) { document.fonts.load('30px "Lilita One"'); document.fonts.load('700 20px "Baloo 2"'); }
    startNet();
    buildDebug();
    buildSlots();
    labelStatic();
    renderRoom();
    renderAll();
    renderModes();

    $('langBtn').addEventListener('click', function () { I18n.toggle(); });
    // Easter egg: tap the title five times to swap between the pirate ship and the original rocket.
    var taps = 0, tapT = 0;
    document.querySelector('header h1').addEventListener('click', function () {
      var now = Date.now(); taps = now - tapT < 1200 ? taps + 1 : 1; tapT = now;
      if (taps >= 5) { taps = 0; NS.Theme.toggle(); toast(NS.Theme.isRocket() ? '🚀' : '🏴‍☠️'); }
    });
    NS.Theme.onChange(function () { broadcastLobby(); if (match.renderer) { match.renderer.bg = null; match.renderer.bgSea = null; } });
    I18n.onChange(function () {
      labelStatic();
      renderModes();
      renderRoom();
      renderAll();
      renderVeil();
      broadcastLobby();
    });

    $('retryBtn').addEventListener('click', function () { net.retry(); });
    $('startBtn').addEventListener('click', function () { startMatch(false); });

    // Browsers only allow audio after a tap/click.
    document.addEventListener('pointerdown', Sfx.unlock);
    document.addEventListener('keydown', Sfx.unlock);
    setInterval(function () { $('soundHint').hidden = Sfx.isRunning(); }, 700);
  }

  init();
})();
