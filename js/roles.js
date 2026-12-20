/* roles.js - which stations exist and who holds them. Pure logic, unit-tested in test-game.js.
 *
 *  1 player (debug only): Steering + Cannon
 *  2 players: 4 stations, two each (split screen)     3 players: 4 stations, one player holds two
 *  4 players: one each                                5: + Repair        6: + Radar
 *
 * Rotation: after every wave the stations are dealt again. Nobody keeps a station they just had
 * (a player holding two may keep one of them), so everyone really changes seat.
 */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});

  var BASE = ['steering', 'shields', 'cannon', 'engine'];

  function stationsFor(n) {
    if (n <= 1) return ['steering', 'cannon'];
    if (n <= 4) return BASE.slice();
    if (n === 5) return BASE.concat(['repair']);
    return BASE.concat(['repair', 'radar']);
  }

  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pack(seats, stations, deal) {
    var byStation = {}, bySeat = {};
    stations.forEach(function (st) { byStation[st] = []; });
    seats.forEach(function (x) { bySeat[x] = []; });
    deal.forEach(function (pair) { byStation[pair[0]].push(pair[1]); bySeat[pair[1]].push(pair[0]); });
    return { byStation: byStation, bySeat: bySeat };
  }

  // First deal: station i goes to seat i (round-robin if there are fewer seats than stations).
  function assign(seats, stations) {
    var s = seats.slice().sort(function (a, b) { return a - b; });
    if (!s.length) return pack(s, stations, []);
    return pack(s, stations, stations.map(function (st, i) { return [st, s[i % s.length]]; }));
  }

  // Next deal, given the previous one.
  function rotate(seats, stations, prev, rng) {
    rng = rng || Math.random;
    var s = seats.slice().sort(function (a, b) { return a - b; });
    var n = s.length, k = stations.length, tries, i;
    if (!n) return pack(s, stations, []);
    var base = Math.floor(k / n), extra = k % n;

    for (tries = 0; tries < 400; tries++) {
      var order = shuffle(stations, rng), seatOrder = shuffle(s, rng), deal = [], p = 0, ok = true;
      for (i = 0; i < n && ok; i++) {
        var seat = seatOrder[i], size = base + (i < extra ? 1 : 0), mine = order.slice(p, p + size);
        p += size;
        var before = (prev && prev.bySeat[seat]) || [];
        var overlap = mine.filter(function (x) { return before.indexOf(x) >= 0; }).length;
        if (overlap > Math.max(0, before.length - 1)) ok = false;
        mine.forEach(function (st) { deal.push([st, seat]); });
      }
      if (ok) return pack(s, stations, deal);
    }
    // fallback (cannot normally happen): shift everything one seat along
    return pack(s, stations, stations.map(function (st, j) {
      var from = (prev && prev.byStation[st] && prev.byStation[st][0]);
      var idx = s.indexOf(from);
      return [st, s[((idx < 0 ? j : idx) + 1) % n]];
    }));
  }

  NS.Roles = { stationsFor: stationsFor, assign: assign, rotate: rotate };
  if (typeof module !== 'undefined') module.exports = NS.Roles;
})(typeof window !== 'undefined' ? window : globalThis);
