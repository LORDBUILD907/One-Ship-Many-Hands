/* lobby.js - pure lobby logic (no DOM, no network). The host page drives this.
 * Seats, names, colors, tokens for reconnection. Unit-tested in test-lobby.js.
 */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});

  function randHex(n) {
    var a = new Uint8Array(n), i;
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(a);
    else for (i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    var s = '';
    for (i = 0; i < n; i++) s += (a[i] < 16 ? '0' : '') + a[i].toString(16);
    return s;
  }

  function cleanName(s, max) {
    return String(s == null ? '' : s)
      .replace(/[\u0000-\u001f\u007f<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max);
  }

  function Lobby(cfg) {
    this.cfg = cfg;
    this.players = [];
    this.phase = 'lobby'; // 'lobby' | 'playing'
  }

  Lobby.prototype.takenColors = function () {
    return this.players.map(function (p) { return p.color; });
  };
  Lobby.prototype.findByToken = function (tok) {
    return tok ? this.players.filter(function (p) { return p.token === tok; })[0] || null : null;
  };
  Lobby.prototype.findByLink = function (id) {
    return this.players.filter(function (p) { return p.linkId === id; })[0] || null;
  };
  Lobby.prototype.findBySeat = function (seat) {
    return this.players.filter(function (p) { return p.seat === seat; })[0] || null;
  };

  // Returns { ok:true, player, reconnected, oldLinkId } or { ok:false, reason }.
  Lobby.prototype.join = function (linkId, msg) {
    var cfg = this.cfg;
    var existing = this.findByToken(typeof msg.token === 'string' ? msg.token : null);
    if (existing) {
      var oldLinkId = existing.linkId && existing.linkId !== linkId ? existing.linkId : null;
      existing.linkId = linkId;
      existing.connected = true;
      return { ok: true, player: existing, reconnected: true, oldLinkId: oldLinkId };
    }
    if (this.phase !== 'lobby') return { ok: false, reason: 'started' };
    if (this.players.length >= cfg.MAX_PLAYERS) return { ok: false, reason: 'full' };

    var name = cleanName(msg.name, cfg.NAME_MAX);
    if (!name) return { ok: false, reason: 'name' };
    if (cfg.COLORS.indexOf(msg.color) < 0) return { ok: false, reason: 'color' };
    if (this.takenColors().indexOf(msg.color) >= 0) return { ok: false, reason: 'colorTaken' };

    // Unique name: "Ana", "Ana 2", "Ana 3"...
    var base = name, n = 1, self = this;
    while (this.players.some(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })) {
      n++;
      var suffix = ' ' + n;
      name = base.slice(0, cfg.NAME_MAX - suffix.length) + suffix;
      if (n > 99) break;
    }

    var seat = 0;
    while (self.findBySeat(seat)) seat++;

    var p = {
      seat: seat, name: name, color: msg.color, look: cleanLook(msg.look), token: randHex(12),
      linkId: linkId, connected: true, isBot: !!msg.bot, testCount: 0, rtt: 0
    };
    this.players.push(p);
    this.players.sort(function (a, b) { return a.seat - b.seat; });
    return { ok: true, player: p, reconnected: false, oldLinkId: null };
  };

  Lobby.prototype.disconnect = function (linkId) {
    var p = this.findByLink(linkId);
    if (!p) return null;
    p.connected = false;
    p.linkId = null;
    p.rtt = 0;
    return p;
  };

  Lobby.prototype.remove = function (seat) {
    var p = this.findBySeat(seat);
    if (!p) return null;
    this.players = this.players.filter(function (x) { return x !== p; });
    return p;
  };

  // A look is four small integers; anything else is clamped, so a hostile client can't send junk to the TV.
  var LOOK_MAX = { b: 4, h: 8, f: 6, a: 6 };
  function cleanLook(l) {
    var out = {};
    Object.keys(LOOK_MAX).forEach(function (k) {
      var v = l && Math.floor(Number(l[k]));
      out[k] = (v >= 0 && v < LOOK_MAX[k]) ? v : 0;
    });
    return out;
  }

  Lobby.prototype.publicPlayers = function () {
    return this.players.map(function (p) {
      return { seat: p.seat, name: p.name, color: p.color, look: p.look, connected: p.connected };
    });
  };

  // Which stations exist and how they are shared, by player count (design doc).
  Lobby.layoutFor = function (n) {
    var base = ['steering', 'shields', 'cannon', 'engine'];
    if (n <= 2) return { key: 'layout2', stations: base };
    if (n === 3) return { key: 'layout3', stations: base };
    if (n === 4) return { key: 'layout4', stations: base };
    if (n === 5) return { key: 'layout5', stations: base.concat(['repair']) };
    return { key: 'layout6', stations: base.concat(['repair', 'radar']) };
  };

  Lobby.cleanName = cleanName;
  NS.Lobby = Lobby;
  if (typeof module !== 'undefined') module.exports = Lobby;
})(typeof window !== 'undefined' ? window : globalThis);
