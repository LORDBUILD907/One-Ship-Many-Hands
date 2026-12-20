/* agendas.js - "Secret Agendas" mode. Every player gets a private goal that only THEY can try to reach (usually by
 * doing something slightly bad for the crew). If the ship survives, the most points wins.
 * Stats are attributed to whoever holds the station at that moment, so the rotation makes it chaotic.
 *
 * Tracker: feed it game events (onGameEvent), the current roles, and wave ends. At the end, ask for results.
 */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});

  // id -> goal. `stat` is a per-seat counter; `target` the amount needed (booleans use target 1).
  // `needs`: a station that must exist on the ship, or the goal cannot be assigned.
  var DEFS = [
    { id: 'hits3', stat: 'steerHits', target: 3 },                  // let 3 rocks hit the ship while at the Helm
    { id: 'bossKill', stat: 'bossKill', target: 1, bool: true },     // be at the Cannon when the boss dies
    { id: 'shots45', stat: 'shots', target: 45 },
    { id: 'blocks8', stat: 'blocks', target: 8, needs: 'shields' },
    { id: 'pumps150', stat: 'pumps', target: 150, needs: 'engine' },
    { id: 'perfect4', stat: 'perfects', target: 4, needs: 'repair' },
    { id: 'clean2', stat: 'cleanWaves', target: 2 },                // hold the Helm through 2 waves with no hits
    { id: 'variety4', stat: 'variety', target: 4 },                  // hold 4 different stations
    { id: 'lowHull', stat: 'lowHull', target: 1, bool: true, atEnd: true },
    { id: 'highHull', stat: 'highHull', target: 1, bool: true, atEnd: true },
    { id: 'skiffs3', stat: 'skiffs', target: 3, needs: 'shields' },
    { id: 'overheat2', stat: 'overheats', target: 2 }
  ];
  var BY_ID = {};
  DEFS.forEach(function (d) { BY_ID[d.id] = d; });

  function shuffle(arr, rng) {
    var a = arr.slice(), i, j, t;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(rng() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Deal one distinct agenda to every seat.
  function deal(seats, stations, rng) {
    var pool = DEFS.filter(function (d) { return !d.needs || stations.indexOf(d.needs) >= 0; });
    var order = shuffle(pool, rng), out = {}, i;
    for (i = 0; i < seats.length; i++) out[seats[i]] = order[i % order.length].id;
    return out;
  }

  function Tracker(seats, stations, deals, G) {
    this.G = G;
    this.seats = seats.slice();
    this.stations = stations.slice();
    this.deals = deals;
    this.s = {};
    this.waveHits = {};
    this.visited = {};
    this.hullEnd = null;
    this.guessPts = {};
    seats.forEach(function (seat) {
      this.s[seat] = { steerHits: 0, bossKill: 0, shots: 0, blocks: 0, pumps: 0, perfects: 0, cleanWaves: 0, variety: 0, lowHull: 0, highHull: 0, skiffs: 0, overheats: 0 };
      this.waveHits[seat] = 0; this.visited[seat] = {}; this.guessPts[seat] = 0;
    }, this);
  }

  Tracker.prototype._each = function (roles, station, fn) {
    var list = (roles && roles.byStation && roles.byStation[station]) || [];
    for (var i = 0; i < list.length; i++) if (this.s[list[i]]) fn(this.s[list[i]], list[i]);
  };

  Tracker.prototype.visit = function (roles) {   // call whenever stations are (re)assigned
    var self = this;
    Object.keys(roles.bySeat).forEach(function (seat) {
      if (!self.s[seat]) return;
      (roles.bySeat[seat] || []).forEach(function (st) { self.visited[seat][st] = true; });
      self.s[seat].variety = Object.keys(self.visited[seat]).length;
    });
  };

  Tracker.prototype.onGameEvent = function (ev, roles) {
    var self = this;
    switch (ev.type) {
      case 'hit':
        if (ev.bolt) break;
        this._each(roles, 'steering', function (st, seat) { st.steerHits++; self.waveHits[seat]++; });
        break;
      case 'shot': this._each(roles, 'cannon', function (st) { st.shots++; }); break;
      case 'overheat': this._each(roles, 'cannon', function (st) { st.overheats++; }); break;
      case 'block': this._each(roles, 'shields', function (st) { st.blocks++; }); break;
      case 'boom': if (ev.drone) this._each(roles, 'cannon', function (st) { st.skiffs++; }); break;
      case 'pump': this._each(roles, 'engine', function (st) { st.pumps++; }); break;
      case 'repair': if (ev.q === 2) this._each(roles, 'repair', function (st) { st.perfects++; }); break;
      case 'bossdead': this._each(roles, 'cannon', function (st) { st.bossKill = 1; }); break;
    }
  };

  // A wave ended: whoever held the Helm and took no hits gets a clean wave.
  Tracker.prototype.onWaveEnd = function (roles) {
    var self = this;
    this._each(roles, 'steering', function (st, seat) { if (self.waveHits[seat] === 0) st.cleanWaves++; });
    this.seats.forEach(function (seat) { self.waveHits[seat] = 0; });
  };

  Tracker.prototype.finish = function (hullPct) {
    this.hullEnd = hullPct;
    var self = this;
    this.seats.forEach(function (seat) {
      self.s[seat].lowHull = hullPct < 50 ? 1 : 0;
      self.s[seat].highHull = hullPct > 80 ? 1 : 0;
    });
  };

  Tracker.prototype.progress = function (seat) {
    var d = BY_ID[this.deals[seat]], st = this.s[seat];
    if (!d || !st) return { value: 0, target: 1, done: false };
    var v = st[d.stat] || 0;
    if (d.atEnd && this.hullEnd == null) return { value: 0, target: d.target, done: false };
    return { value: Math.min(v, d.target), target: d.target, done: v >= d.target };
  };

  Tracker.prototype.points = function (seat) {
    var G = this.G, d = BY_ID[this.deals[seat]], p = this.progress(seat);
    if (p.done) return G.AGENDA_POINTS;
    if (d && d.bool) return 0;
    return Math.floor(G.AGENDA_PARTIAL * p.value / p.target);
  };

  // Decoys for the guessing game: the real one plus three others, shuffled.
  Tracker.prototype.options = function (target, rng) {
    var real = this.deals[target];
    var others = shuffle(DEFS.map(function (d) { return d.id; }).filter(function (id) { return id !== real; }), rng).slice(0, 3);
    return shuffle([real].concat(others), rng);
  };

  Tracker.prototype.guess = function (guesser, target, id) {
    if (guesser === target || !this.deals[target] || this.guessPts[guesser] == null) return null;
    this._g = this._g || {};
    var key = guesser + ':' + target;
    if (this._g[key]) return null;                         // one guess per target
    var right = this.deals[target] === id;
    this._g[key] = { id: id, right: right };
    if (right) this.guessPts[guesser] += this.G.GUESS_POINTS;
    return right;
  };

  Tracker.prototype.guessCount = function (guesser) {
    var n = 0, self = this;
    Object.keys(this._g || {}).forEach(function (k) { if (k.indexOf(guesser + ':') === 0) n++; });
    return n;
  };

  // Final table, best first. total = agenda points + guess points.
  Tracker.prototype.results = function () {
    var self = this;
    var rows = this.seats.map(function (seat) {
      var p = self.progress(seat), pts = self.points(seat), gp = self.guessPts[seat];
      return { seat: seat, id: self.deals[seat], done: p.done, value: p.value, target: p.target, agendaPts: pts, guessPts: gp, total: pts + gp };
    });
    rows.sort(function (a, b) { return b.total - a.total; });
    var top = rows.length ? rows[0].total : 0;
    rows.forEach(function (r) { r.winner = r.total === top && top > 0; });
    return rows;
  };

  NS.Agendas = { DEFS: DEFS, BY_ID: BY_ID, deal: deal, Tracker: Tracker };
  if (typeof module !== 'undefined') module.exports = NS.Agendas;
})(typeof window !== 'undefined' ? window : globalThis);
