/* bots.js - debug bot players. Each bot is a fake phone connected to the host through
 * net.addLoopback(), speaking exactly the same protocol as play.js. No network needed.
 */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});
  var C = NS.Config;
  var NAMES = ['Beep', 'Boop', 'Zorp', 'Nova', 'Pixel', 'Gizmo'];

  function Bot(net, index) {
    var self = this;
    this.index = index;
    this.name = NAMES[index % NAMES.length];
    this.client = net.addLoopback();
    this.token = null;
    this.joined = false;
    this.joining = false;
    this.dead = false;
    this.spam = false;
    this.taken = [];
    this._timer = null;
    this.mode = 'sloppy';        // set by the manager: 'off' | 'sloppy' | 'good'
    this.stations = [];
    this.playing = false;
    this.heat = 0;
    this.power = 60;
    this.hull = 100;
    this.pumpSide = 0;
    this.pumpCd = 0;
    this.repCd = 0;
    this.sweep = 0;
    this.locked = false;
    this.fireCd = 0;
    this.phase = Math.random() * 6;
    this._pt = null;
    this._t0 = Date.now();

    this.client.on('open', function () {
      if (self.token) { self.joining = true; self._sendJoin(); }
    });
    this.client.on('close', function () { self.joined = false; self.joining = false; self._stopPlay(); });
    this.client.on('message', function (m) { self._onMsg(m); });
    this._loop();
  }

  Bot.prototype._sendJoin = function () {
    this.client.send({ t: 'join', token: this.token, name: this.name, color: this.color || this._pickColor(), bot: true });
  };

  Bot.prototype._pickColor = function () {
    var free = C.COLORS.filter(function (c) { return this.taken.indexOf(c) < 0; }, this);
    this.color = free.length ? free[Math.floor(Math.random() * free.length)] : null;
    return this.color;
  };

  Bot.prototype._onMsg = function (m) {
    if (!m || !m.t) return;
    if (m.t === 'lobby') {
      this.taken = m.taken || [];
      if (!this.joined && !this.joining && !this.dead) {
        var col = this._pickColor();
        if (col) { this.joining = true; this.client.send({ t: 'join', name: this.name, color: col, look: NS.Ui ? NS.Ui.randomLook() : undefined, bot: true }); }
      }
    } else if (m.t === 'welcome') {
      this.joined = true; this.joining = false; this.token = m.token; this.color = m.color;
    } else if (m.t === 'reject') {
      this.joining = false; this.color = null;
    } else if (m.t === 'kicked') {
      this.joined = false; this.joining = false; this.token = null; this.dead = true;
      this._stopPlay();
    } else if (m.t === 'role') {
      var self = this;
      this.stations = m.stations || [];
      this._stopPlay();
      if (m.tutorial) {
        setTimeout(function () {
          if (self.dead || self.client.state !== 'open') return;
          self.client.send({ t: 'ready' });
          self._startPlay();
        }, 500 + Math.random() * 900);
      } else {
        this._startPlay();
      }
    } else if (m.t === 'guessStart') {          // Secret Agendas: bots just guess at random
      var self = this;
      (m.targets || []).forEach(function (tg, i) {
        if (tg.done || !tg.opts || !tg.opts.length) return;
        setTimeout(function () { if (self.client && !self.dead) self.client.send({ t: 'guess', target: tg.seat, id: tg.opts[Math.floor(Math.random() * tg.opts.length)] }); }, 400 + i * 350);
      });
    } else if (m.t === 'next') {
      // Wave break: stop playing, "read" the tutorial, then say ready.
      var me = this;
      this._stopPlay();
      setTimeout(function () {
        if (me.dead || me.client.state !== 'open') return;
        me.client.send({ t: 'ready' });
      }, 600 + Math.random() * 1500);
    } else if (m.t === 'info') {
      if (m.h != null) this.heat = m.h;
      if (m.l != null) this.locked = !!m.l;
      if (m.p != null) this.power = m.p;
      if (m.hull != null) this.hull = m.hull;
    } else if (m.t === 'end' || m.t === 'toLobby') {
      this._stopPlay();
    }
  };

  Bot.prototype._startPlay = function () {
    var self = this;
    this.playing = true;
    this._t0 = Date.now();
    clearInterval(this._pt);
    this._pt = setInterval(function () { self._tick(); }, 60);
  };
  Bot.prototype._stopPlay = function () {
    this.playing = false;
    clearInterval(this._pt);
    this._pt = null;
  };

  // Sloppy bots wave their arms about; good bots peek at the host's game (debug only) and play well.
  Bot.prototype._tick = function () {
    if (!this.playing || this.mode === 'off' || this.dead || this.client.state !== 'open') return;
    var dbg = root.OneShipDebug, g = dbg && dbg.match && dbg.match.game;
    var good = this.mode === 'good' && !!g;
    var t = (Date.now() - this._t0) / 1000 + this.phase, st = this.stations, has = function (s) { return st.indexOf(s) >= 0; };
    var send = this.client.send.bind(this.client), dt = 0.06;
    if (has('steering')) {
      var x = good ? g.bestDodgeX(1.0) / C.GAME.W : 0.5 + 0.42 * Math.sin(t * 0.8) + 0.08 * Math.sin(t * 2.7);
      send({ t: 'in', s: 'steering', x: Math.max(0, Math.min(1, x)) });
    }
    if (has('cannon')) {
      var a = 1.0 * Math.sin(t * 1.3), tgt = null;
      if (good) {
        var sh = g.ship;
        g.asteroids.forEach(function (r) { if (!r.ghost && r.y > -20 && r.y < sh.y - 40 && (!tgt || r.y > tgt.y)) tgt = r; });
        if (tgt) a = Math.atan2(tgt.x - sh.x, sh.y - tgt.y);
      }
      this.fireCd -= dt;
      if (this.fireCd <= 0 && !this.locked && this.heat < (good ? 0.6 : 0.75) && (good ? !!tgt : Math.random() < 0.6)) {
        send({ t: 'in', s: 'cannon', a: a, f: 1 });
        this.fireCd = good ? 0.3 : 0.2;
      } else {
        send({ t: 'in', s: 'cannon', a: a });
      }
    }
    if (has('shields')) {
      var ba = good ? g.nearestBoltAngle() : null;
      var sa = ba != null ? ba : 1.2 * Math.sin(t * 1.1) + (good ? 0 : Math.PI * 0.2 * Math.sin(t * 0.37));
      send({ t: 'in', s: 'shields', a: sa });
    }
    if (has('engine')) {
      this.pumpCd -= dt;
      if (this.pumpCd <= 0) {
        if (good || Math.random() < 0.7) this.pumpSide = 1 - this.pumpSide;   // sloppy bots sometimes hit the same pedal twice
        send({ t: 'in', s: 'engine', side: this.pumpSide });
        this.pumpCd = good ? 0.12 : 0.25 + Math.random() * 0.2;
      }
    }
    if (has('repair')) {
      this.repCd -= dt;
      if (this.repCd <= 0) {
        var r = Math.random(), q = good ? (r < 0.8 ? 2 : 1) : (r < 0.25 ? 2 : r < 0.6 ? 1 : 0);
        send({ t: 'in', s: 'repair', q: q });
        this.repCd = good ? 2.6 : 3.2;
      }
    }
  };

  Bot.prototype._loop = function () {
    var self = this;
    this._timer = setTimeout(function () {
      if (self.dead) return;
      if (self.spam && self.joined && self.client.state === 'open') self.client.send({ t: 'test' });
      self._loop();
    }, 1200 + Math.random() * 2500);
  };

  Bot.prototype.toggleConnection = function () {
    if (this.client.state === 'open') this.client.disconnect();
    else this.client.connect();
  };

  Bot.prototype.isOnline = function () { return this.client.state === 'open'; };

  Bot.prototype.leave = function () {
    this.client.send({ t: 'leave' });
    this.dead = true;
    clearTimeout(this._timer);
    this._stopPlay();
    var c = this.client;
    setTimeout(function () { c.disconnect(); }, 20);
  };

  // Manager used by the host page.
  function create(net, lobby) {
    var bots = [];
    var counter = 0;
    var spam = false;
    var mode = 'sloppy';

    function prune() { bots = bots.filter(function (b) { return !b.dead; }); }

    return {
      list: function () { prune(); return bots; },
      add: function () {
        prune();
        var pending = bots.filter(function (b) { return !b.joined; }).length;
        if (lobby.players.length + pending >= C.MAX_PLAYERS) return null;
        var b = new Bot(net, counter++);
        b.spam = spam;
        b.mode = mode;
        bots.push(b);
        return b;
      },
      removeLast: function () {
        prune();
        var b = bots.pop();
        if (b) b.leave();
      },
      fillTo: function (n) {
        while (lobby.players.length + bots.filter(function (b) { return !b.joined; }).length < n) {
          if (!this.add()) break;
        }
      },
      setSpam: function (on) { spam = !!on; bots.forEach(function (b) { b.spam = spam; }); },
      getSpam: function () { return spam; },
      setMode: function (m) { mode = m; bots.forEach(function (b) { b.mode = mode; }); },
      getMode: function () { return mode; },
      cycleMode: function () { this.setMode(mode === 'sloppy' ? 'good' : mode === 'good' ? 'off' : 'sloppy'); return mode; }
    };
  }

  NS.Bots = { create: create };
  if (typeof module !== 'undefined') module.exports = NS.Bots;
})(typeof window !== 'undefined' ? window : globalThis);
