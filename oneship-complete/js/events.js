/* events.js - random mid-wave events. Pure logic: the host gives it a context and it decides WHEN and WHO.
 *
 *   swap  one player's controls are mirrored (host mirrors their input)
 *   cat   a cat sits on one phone and blocks half the screen (the phone handles the shooing)
 *   cut   the power goes out for everyone (Game.cutPower)
 *   hq    a fake order from "HQ" reaches one phone; we measure who is silly enough to obey it
 *
 * At most one event per wave, none on wave 1 and none on the boss wave.
 *
 * ctx = { game, G, rng, seatsFor(station) -> [seat], seatName(seat), send(seat,msg), say(key, params, kind), roles() }
 */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});
  var KINDS = ['swap', 'cat', 'cut', 'hq'];

  // HQ orders: which station gets it, and how we tell the order was obeyed.
  var ORDERS = [
    { id: 'hold', station: 'cannon', key: 'hq_hold' },       // obeyed = no shots in the window
    { id: 'left', station: 'steering', key: 'hq_left' },     // obeyed = mostly hugging the left side
    { id: 'down', station: 'shields', key: 'hq_down' },      // obeyed = shield mostly pointing down
    { id: 'rest', station: 'engine', key: 'hq_rest' }        // obeyed = no pumping
  ];

  function Director(ctx) {
    this.ctx = ctx;
    this.active = [];          // [{kind, left, seat, ...}]
    this.timer = -1;           // seconds until the next event fires (this wave)
    this.pick = null;
    this.last = null;
    this.history = [];
  }

  Director.prototype.startWave = function (wave, waves) {
    var G = this.ctx.G, rng = this.ctx.rng;
    this.active = []; this.pick = null;
    var boss = wave >= waves;
    if (wave < 2 || boss || rng() > G.EVENT_CHANCE) { this.timer = -1; return; }
    this.timer = G.EVENT_MIN_T + rng() * (G.EVENT_MAX_T - G.EVENT_MIN_T);
    this.pick = null;
  };

  Director.prototype.eligible = function () {
    var ctx = this.ctx, g = ctx.game, out = [];
    if (ctx.seatsFor('steering').length || ctx.seatsFor('shields').length || ctx.seatsFor('cannon').length) out.push('swap');
    out.push('cat');
    if (g.has.engine) out.push('cut');
    if (ctx.seatsFor('cannon').length || ctx.seatsFor('steering').length || ctx.seatsFor('shields').length || ctx.seatsFor('engine').length) out.push('hq');
    return out;
  };

  Director.prototype.update = function (dt) {
    var i;
    for (i = this.active.length - 1; i >= 0; i--) {
      var e = this.active[i];
      e.left -= dt; e.elapsed += dt;
      this._track(e, dt);
      if (e.left <= 0) { this._finish(e); this.active.splice(i, 1); }
    }
    if (this.timer > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = -1;
        var el = this.eligible().filter(function (k) { return k !== this.last; }, this);
        if (el.length) this.fire(el[Math.floor(this.ctx.rng() * el.length)]);
      }
    }
  };

  function choice(arr, rng) { return arr[Math.floor(rng() * arr.length)]; }

  Director.prototype.fire = function (kind) {
    var ctx = this.ctx, G = ctx.G, rng = ctx.rng, e, seats, st;
    if (KINDS.indexOf(kind) < 0) return null;
    if (kind === 'swap') {
      var cand = [];
      ['steering', 'shields', 'cannon'].forEach(function (s) { ctx.seatsFor(s).forEach(function (seat) { cand.push({ seat: seat, station: s }); }); });
      if (!cand.length) return null;
      var c = choice(cand, rng);
      e = { kind: 'swap', seat: c.seat, station: c.station, left: G.SWAP_SECONDS };
      ctx.send(c.seat, { t: 'ev', k: 'swap', ms: G.SWAP_SECONDS * 1000 });
      ctx.say('evSwap', { name: ctx.seatName(c.seat) }, 'swap');
    } else if (kind === 'cat') {
      var all = ctx.allSeats();
      if (!all.length) return null;
      var seat = choice(all, rng);
      e = { kind: 'cat', seat: seat, left: G.CAT_SECONDS };
      ctx.send(seat, { t: 'ev', k: 'cat', ms: G.CAT_SECONDS * 1000 });
      ctx.say('evCat', { name: ctx.seatName(seat) }, 'cat');
    } else if (kind === 'cut') {
      if (!ctx.game.cutPower(G.CUT_SECONDS)) return null;
      e = { kind: 'cut', left: G.CUT_SECONDS };
      ctx.sendAll({ t: 'ev', k: 'cut', ms: G.CUT_SECONDS * 1000 });
      ctx.say('evCut', {}, 'cut');
    } else {
      var os = ORDERS.filter(function (o) { return ctx.seatsFor(o.station).length > 0; });
      if (!os.length) return null;
      var o = choice(os, rng), holder = choice(ctx.seatsFor(o.station), rng);
      e = { kind: 'hq', seat: holder, order: o, left: G.HQ_SECONDS, shots: 0, pumps: 0, tLeft: 0, tDown: 0, tAll: 0 };
      ctx.send(holder, { t: 'ev', k: 'hq', order: o.key, ms: G.HQ_SECONDS * 1000 });
      ctx.say('evHq', {}, 'hq');
    }
    e.elapsed = 0;
    this.active.push(e);
    this.last = kind;
    this.history.push(kind);
    return e;
  };

  // Per-frame measurement for the HQ order.
  Director.prototype._track = function (e, dt) {
    if (e.kind !== 'hq') return;
    var g = this.ctx.game, id = e.order.id;
    e.tAll += dt;
    if (id === 'left' && g.ship.x < 0.3 * this.ctx.G.W) e.tLeft += dt;
    if (id === 'down' && Math.abs(g.shield.angle) > Math.PI / 2) e.tDown += dt;
  };

  // Host forwards game events here (shots, pumps) for the HQ measurement.
  Director.prototype.onGameEvent = function (ev) {
    for (var i = 0; i < this.active.length; i++) {
      var e = this.active[i];
      if (e.kind !== 'hq') continue;
      if (ev.type === 'shot') e.shots++;
      if (ev.type === 'pump') e.pumps++;
    }
  };

  Director.prototype._finish = function (e) {
    var ctx = this.ctx;
    if (e.kind === 'swap') ctx.send(e.seat, { t: 'ev', k: 'end', of: 'swap' });
    else if (e.kind === 'cat') ctx.send(e.seat, { t: 'ev', k: 'end', of: 'cat' });
    else if (e.kind === 'cut') ctx.sendAll({ t: 'ev', k: 'end', of: 'cut' });
    else if (e.kind === 'hq') {
      var id = e.order.id, fell;
      if (id === 'hold') fell = e.shots === 0;
      else if (id === 'rest') fell = e.pumps === 0;
      else if (id === 'left') fell = e.tAll > 0 && e.tLeft / e.tAll > 0.6;
      else fell = e.tAll > 0 && e.tDown / e.tAll > 0.6;
      ctx.send(e.seat, { t: 'ev', k: 'end', of: 'hq', fell: fell });
      if (fell) ctx.say('evHqFell', { name: ctx.seatName(e.seat) }, 'hqbad');
      else { ctx.game.score += 50; ctx.say('evHqOk', {}, 'hqgood'); }
      if (ctx.onHq) ctx.onHq(e.seat, fell);
    }
  };

  // Is this seat's input for this station mirrored right now?
  Director.prototype.swapped = function (seat, station) {
    for (var i = 0; i < this.active.length; i++) {
      var e = this.active[i];
      if (e.kind === 'swap' && e.seat === seat && e.station === station) return true;
    }
    return false;
  };

  Director.prototype.cancelAll = function () { this.active = []; this.timer = -1; };
  Director.prototype.isActive = function (kind) { return this.active.some(function (e) { return e.kind === kind; }); };

  NS.Events = { Director: Director, KINDS: KINDS, ORDERS: ORDERS };
  if (typeof module !== 'undefined') module.exports = NS.Events;
})(typeof window !== 'undefined' ? window : globalThis);
