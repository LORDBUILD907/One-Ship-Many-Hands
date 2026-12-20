/* render.js - draws the game on the host canvas: cardboard ship, rocks, bullets, HUD.
 * No game rules in here, only drawing. Everything is made of wobbly marker shapes, no art files.
 */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});
  var G = NS.Config.GAME;
  var t = function (k, p) { return NS.I18n.t(k, p); };
  var INK = '#1d1630', SHK = 1;   // SHK: canvas shadow offsets ignore the transform, so we scale them by hand
  var FONT = '"Lilita One","Baloo 2","Arial Rounded MT Bold",system-ui,sans-serif';
  var S = G.SHIP_SCALE; // ship drawing scale

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mulberry(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------------------------------------------------- marker drawing helpers */
  function wobPath(ctx, pts, closed, seed, amt) {
    var r = mulberry(seed), n = pts.length, i;
    ctx.beginPath();
    ctx.moveTo(pts[0][0] + (r() - 0.5) * amt, pts[0][1] + (r() - 0.5) * amt);
    var last = closed ? n : n - 1;
    for (i = 0; i < last; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      ctx.quadraticCurveTo((a[0] + b[0]) / 2 + (r() - 0.5) * amt * 2, (a[1] + b[1]) / 2 + (r() - 0.5) * amt * 2,
        b[0] + (r() - 0.5) * amt, b[1] + (r() - 0.5) * amt);
    }
    if (closed) ctx.closePath();
  }
  // Marker-outlined paper cut-out. Fill casts a hard shadow, like a sheet lifted off the page.
  function shape(ctx, pts, fill, seed, amt, lw, closed, noShadow) {
    wobPath(ctx, pts, closed !== false, seed, amt == null ? 2.5 : amt);
    if (fill) {
      ctx.fillStyle = fill;
      if (!noShadow) { ctx.shadowColor = 'rgba(7,4,24,.5)'; ctx.shadowOffsetX = 5 * SHK; ctx.shadowOffsetY = 7 * SHK; ctx.shadowBlur = 0; }
      ctx.fill();
      ctx.shadowColor = 'transparent';
    }
    ctx.lineWidth = lw || 6; ctx.strokeStyle = INK; ctx.stroke();
  }
  // Re-trace a shape's path (same seed = same wobble) and clip to it, to paint shading inside.
  function inside(ctx, pts, seed, amt, fn) {
    ctx.save(); wobPath(ctx, pts, true, seed, amt == null ? 2.5 : amt); ctx.clip(); fn(); ctx.restore();
  }
  function blob(ctx, x, y, r, fill, seed, amt, lw) {
    var pts = [], n = 12, i;
    for (i = 0; i < n; i++) { var a = i / n * Math.PI * 2; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
    shape(ctx, pts, fill, seed, amt == null ? r * 0.05 : amt, lw);
  }
  function eye(ctx, x, y, r, px, py, cross) {
    var lw = Math.max(3, r * 0.22);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke();
    var pr = r * 0.48, m = r - pr - lw * 0.4, d = Math.sqrt(px * px + py * py);
    if (d > m) { px = px / d * m; py = py / d * m; }
    if (cross) {
      ctx.beginPath();
      ctx.moveTo(x - r * 0.5, y - r * 0.5); ctx.lineTo(x + r * 0.5, y + r * 0.5);
      ctx.moveTo(x + r * 0.5, y - r * 0.5); ctx.lineTo(x - r * 0.5, y + r * 0.5);
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x + px, y + py, pr, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
    }
  }
  function txt(ctx, s, x, y, size, align, fill, outline) {
    ctx.font = size + 'px ' + FONT;
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (outline) { ctx.lineWidth = size * 0.26; ctx.strokeStyle = outline; ctx.strokeText(s, x, y); }
    ctx.fillStyle = fill || INK; ctx.fillText(s, x, y);
  }
  function fitText(ctx, s, maxW, size) {
    ctx.font = size + 'px ' + FONT;
    while (size > 14 && ctx.measureText(s).width > maxW) { size -= 2; ctx.font = size + 'px ' + FONT; }
    return size;
  }
  function star5(ctx, x, y, R, rot) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = rot + i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? R * 0.45 : R;
      ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  // Small marker glyphs for the station badges.
  function glyph(ctx, st, x, y, s) {
    ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = s * 0.16;
    if (!NS.Theme.isRocket() && st === 'steering') {            // ship's wheel
      ctx.beginPath(); ctx.arc(0, 0, s * .45, 0, 6.3); ctx.stroke();
      ctx.beginPath(); for (var q = 0; q < 8; q++) { var qa = q * Math.PI / 4; ctx.moveTo(Math.cos(qa) * s * .2, Math.sin(qa) * s * .2); ctx.lineTo(Math.cos(qa) * s * .72, Math.sin(qa) * s * .72); } ctx.stroke();
    } else if (!NS.Theme.isRocket() && st === 'engine') {      // powder keg
      ctx.beginPath(); ctx.moveTo(-s * .4, -s * .5); ctx.quadraticCurveTo(-s * .62, 0, -s * .4, s * .5); ctx.lineTo(s * .4, s * .5); ctx.quadraticCurveTo(s * .62, 0, s * .4, -s * .5); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * .55, -s * .15); ctx.lineTo(s * .55, -s * .15); ctx.moveTo(-s * .55, s * .2); ctx.lineTo(s * .55, s * .2); ctx.stroke();
    } else if (!NS.Theme.isRocket() && st === 'repair') {      // hammer
      ctx.beginPath(); ctx.moveTo(-s * .5, s * .6); ctx.lineTo(s * .15, -s * .05); ctx.stroke();
      ctx.save(); ctx.translate(s * .25, -s * .2); ctx.rotate(-0.78); ctx.fillRect(-s * .38, -s * .2, s * .76, s * .4); ctx.restore();
    } else if (!NS.Theme.isRocket() && st === 'radar') {       // spyglass
      ctx.beginPath(); ctx.moveTo(-s * .6, s * .3); ctx.lineTo(s * .1, -s * .05); ctx.stroke();
      ctx.save(); ctx.translate(s * .3, -s * .15); ctx.rotate(-0.46); ctx.fillRect(-s * .22, -s * .2, s * .5, s * .4); ctx.restore();
    } else if (st === 'steering') { ctx.beginPath(); ctx.moveTo(-s * .6, 0); ctx.lineTo(s * .6, 0); ctx.moveTo(-s * .6, 0); ctx.lineTo(-s * .25, -s * .3); ctx.moveTo(-s * .6, 0); ctx.lineTo(-s * .25, s * .3); ctx.moveTo(s * .6, 0); ctx.lineTo(s * .25, -s * .3); ctx.moveTo(s * .6, 0); ctx.lineTo(s * .25, s * .3); ctx.stroke(); }
    else if (st === 'shields') { ctx.beginPath(); ctx.arc(0, s * .25, s * .6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (st === 'cannon') { ctx.beginPath(); ctx.arc(0, 0, s * .42, 0, 6.3); ctx.moveTo(0, -s * .7); ctx.lineTo(0, -s * .2); ctx.moveTo(0, s * .7); ctx.lineTo(0, s * .2); ctx.moveTo(-s * .7, 0); ctx.lineTo(-s * .2, 0); ctx.moveTo(s * .7, 0); ctx.lineTo(s * .2, 0); ctx.stroke(); }
    else if (st === 'engine') { ctx.beginPath(); ctx.moveTo(s * .15, -s * .7); ctx.lineTo(-s * .4, s * .1); ctx.lineTo(0, s * .1); ctx.lineTo(-s * .15, s * .7); ctx.lineTo(s * .4, -s * .1); ctx.lineTo(0, -s * .1); ctx.closePath(); ctx.fill(); }
    else if (st === 'repair') { ctx.beginPath(); ctx.moveTo(-s * .55, s * .55); ctx.lineTo(s * .2, -s * .2); ctx.stroke(); ctx.beginPath(); ctx.arc(s * .3, -s * .3, s * .3, 0.5, 5.8); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(0, 0, s * .62, 0, 6.3); ctx.moveTo(s * .3, 0); ctx.arc(0, 0, s * .3, 0, 6.3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s * .5, -s * .4); ctx.stroke(); }
    ctx.restore();
  }
  // A cardboard plate: fill, lighter top edge, darker bottom edge, hard shadow.
  function card(ctx, x, y, w, h, fill, seed) {
    var pts = [[x, y], [x + w, y + 1], [x + w - 2, y + h], [x + 3, y + h - 1]];
    shape(ctx, pts, fill || '#d9a35f', seed || 1, 3, 5);
    inside(ctx, pts, seed || 1, 3, function () {
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x, y, w, h * 0.16);
      ctx.fillStyle = 'rgba(29,22,48,.22)'; ctx.fillRect(x, y + h * 0.82, w, h * 0.2);
    });
  }
  function slot(ctx, x, y, w, h) {       // dark inset track for bars
    ctx.fillStyle = '#1d1630'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, h / 2) : ctx.rect(x, y, w, h); ctx.fill();
  }

  /* ---------------------------------------------------------- ship parts (local coords, y up = negative) */
  var PART = {
    wingL: { pts: [[-42, -5], [-118, 84], [-42, 62]], fill: '#2f8cff', root: [-42, 20], side: -1, at: 0.72 },
    wingR: { pts: [[42, -5], [118, 84], [42, 62]], fill: '#2f8cff', root: [42, 20], side: 1, at: 0.40 },
    tail: { pts: [[-16, 40], [0, 112], [16, 40]], fill: '#ffcf3f', root: [0, 40], side: 0, at: 0.55 }
  };
  var PART_P = {   // pirate ship: the two side sails fall off first, then the stern flag
    wingL: { pts: [[-54, -40], [-118, -6], [-54, 32]], fill: '#fbf0d2', root: [-54, -4], side: -1 },
    wingR: { pts: [[54, -40], [118, -6], [54, 32]], fill: '#fbf0d2', root: [54, -4], side: 1 },
    tail: { pts: [[-14, 58], [14, 58], [14, 104], [0, 94], [-14, 104]], fill: '#2a2438', root: [0, 58], side: 0 }
  };
  var CRACKS = [
    [[-30, -50], [-20, -35], [-26, -22], [-12, -8]],
    [[30, 10], [18, 22], [26, 36], [10, 52]],
    [[-34, 20], [-18, 26], [-24, 44], [-6, 50]],
    [[10, -52], [2, -40], [14, -28], [4, -18]]
  ];
  var CRACK_AT = [0.85, 0.65, 0.45, 0.25];
  var TAPES = [ // x, y, angle, w, h, shows-below-hull-ratio  (kept off the window so the eyes stay visible)
    [0, -58, 0.05, 96, 26, 2], [-26, 36, -0.5, 60, 20, 2],
    [30, 42, 0.7, 56, 18, 0.8], [-30, 54, 0.4, 60, 18, 0.6], [4, 57, -0.1, 84, 18, 0.4], [36, -50, 0.9, 50, 16, 0.25]
  ];

  /* ---------------------------------------------------------- renderer */
  function Renderer(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.game = null;
    this.parts = []; this.debris = []; this.pops = [];
    this.shake = 0;
    this.detached = {};
    this.pupil = { x: 0, y: 4 };
    this.smokeAcc = 0;
    this.shieldFlash = 0;
    this.pending = [];
    this.far = []; this.mid = []; this.planets = []; this.streaks = [];
    var r = mulberry(7), i;
    for (i = 0; i < 120; i++) { var z = r(); this.far.push({ x: r() * G.W, y: r() * G.H, z: z, s: 1 + z * 1.6, v: 14 + z * 50, c: r() < 0.15 ? '#ffcf3f' : '#fff3d6' }); }
    for (i = 0; i < 16; i++) this.mid.push({ x: r() * G.W, y: r() * G.H, R: 7 + r() * 9, v: 70 + r() * 50, rot: r() * 6, vr: (r() - 0.5) * 1.2, c: r() < 0.5 ? '#ffe27a' : r() < 0.5 ? '#fff3d6' : '#ff8fd0' });
    for (i = 0; i < 18; i++) this.streaks.push({ x: r() * G.W, y: r() * G.H, l: 60 + r() * 140, v: 520 + r() * 380 });
    this.planets = [
      { x: 230, y: 160, R: 120, c: '#6b3fa0', c2: '#4a2a78', ring: true, v: 11, seed: 3 },
      { x: 1340, y: -420, R: 84, c: '#1f8a8a', c2: '#176468', ring: false, v: 11, seed: 5 },
      { x: 760, y: -1100, R: 150, c: '#b0507e', c2: '#873a5f', ring: true, v: 11, seed: 9 }
    ];
    this.bg = null; this.fibers = [];
    this.resize();
  }

  Renderer.prototype.resize = function () {
    var w = root.innerWidth, h = root.innerHeight, dpr = Math.min(2, root.devicePixelRatio || 1);
    this.dpr = dpr;
    this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.sc = Math.min(w / G.W, h / G.H);
    this.ox = (w - G.W * this.sc) / 2; this.oy = (h - G.H * this.sc) / 2;
  };

  Renderer.prototype.addEvents = function (list) {
    for (var i = 0; i < list.length; i++) this.pending.push(list[i]);
  };

  Renderer.prototype._reset = function (game) {
    this.game = game;
    this.detached = {}; this.parts = []; this.debris = []; this.pops = [];
    this.shake = 0; this.pending = []; this.lastScore = null; this.scoreBump = 0;
  };

  Renderer.prototype._confetti = function (x, y, n, colors, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (0.3 + Math.random()) * speed;
      this.parts.push({ k: 'conf', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, w: 10 + Math.random() * 14, h: 6 + Math.random() * 9,
        c: colors[(Math.random() * colors.length) | 0], life: 0.8 + Math.random() * 0.7, max: 1.5 });
    }
  };
  Renderer.prototype._pop = function (x, y, text, size, color) {
    this.pops.push({ x: x, y: y, text: text, size: size, c: color || '#ffe14d', life: 0.9, max: 0.9, rot: (Math.random() - 0.5) * 0.4 });
  };

  Renderer.prototype._handle = function (e) {
    var ship = this.game.ship;
    var BROWN = ['#8d6e4f', '#c9a06b', '#ff9f1c', '#ffe14d'], RED = ['#ff4d4d', '#ff9f1c', '#fff7e0'];
    switch (e.type) {
      case 'shot':
        this._confetti(e.x, e.y, 3, ['#ffe14d', '#fff7e0'], 220);
        break;
      case 'bosshit':
        this._confetti(e.x, e.y, 8, ['#b78bff', '#fff7e0', '#7bd36b'], 300);
        this._pop(e.x, e.y - 30, t('popBoom1'), 48);
        this.shake = Math.max(this.shake, 8);
        break;
      case 'bossdead':
        this._confetti(e.x, e.y, 70, ['#b78bff', '#ffe14d', '#ff4d4d', '#7bd36b', '#fff7e0'], 760);
        this.shake = 40;
        break;
      case 'bonk':
        this._confetti(e.x, e.y, 4, ['#c9a06b', '#8d6e4f'], 180);
        break;
      case 'boom':
        this._confetti(e.x, e.y, e.big ? 24 : 14, BROWN, e.big ? 520 : 400);
        this._pop(e.x, e.y - e.r * 0.4, t('popBoom' + (1 + ((Math.random() * 3) | 0))), e.big ? 84 : 62);
        break;
      case 'hit':
        this.shake = Math.max(this.shake, e.big ? 26 : 16);
        this._confetti(ship.x, ship.y - 20, 22, RED, 520);
        this._pop(ship.x, ship.y - 150, t('popHit' + (1 + ((Math.random() * 2) | 0))), 96, '#ff6b4d');
        break;
      case 'overheat':
        this._pop(ship.x, ship.y - 170, t('popHot'), 90, '#ff9f1c');
        break;
      case 'block':
        this.shieldFlash = 0.25;
        this._confetti(e.x, e.y, 10, ['#2ec4ff', '#d6f5ff', '#fff7e0'], 380);
        this._pop(e.x, e.y - 40, t('popBlock'), 64, '#8fe3ff');
        break;
      case 'bolt':
        this._confetti(e.x, e.y + 20, 4, ['#ff4da6', '#fff7e0'], 200);
        break;
      case 'drone':
        this._pop(e.x, e.y + 70, t('popDrone'), 60, '#d9c2ff');
        break;
      case 'repair':
        if (e.healed > 0) this._pop(ship.x, ship.y - 190, t('popFix', { n: Math.round(e.healed * 10) / 10 }), 70, '#7dffb0');
        break;
      case 'nopower':
        if (!this._noPowerT || this.time - this._noPowerT > 1.2) { this._noPowerT = this.time; this._pop(ship.x, ship.y - 190, t('popNoPower'), 64, '#ffb3b3'); }
        break;
      case 'lose':
        this.shake = 34;
        this._confetti(ship.x, ship.y, 60, RED.concat(BROWN), 760);
        break;
    }
  };

  Renderer.prototype._detach = function (key) {
    var p = (NS.Theme.isRocket() ? PART : PART_P)[key], ship = this.game.ship, cx = 0, cy = 0, i;
    for (i = 0; i < p.pts.length; i++) { cx += p.pts[i][0]; cy += p.pts[i][1]; }
    cx /= p.pts.length; cy /= p.pts.length;
    var rel = p.pts.map(function (q) { return [(q[0] - cx) * S, (q[1] - cy) * S]; });
    this.debris.push({ pts: rel, fill: p.fill, x: ship.x + cx * S, y: ship.y + cy * S,
      vx: (p.side || (Math.random() < 0.5 ? -1 : 1)) * (140 + Math.random() * 120), vy: -260 - Math.random() * 120,
      rot: 0, vr: (p.side || 1) * (3 + Math.random() * 3), seed: 40 + this.debris.length });
    this.shake = Math.max(this.shake, 20);
    this._confetti(ship.x + cx * S, ship.y + cy * S, 10, ['#d9b27c', p.fill, '#f3e3b0'], 380);
  };

  Renderer.prototype.update = function (game, dt) {
    if (game !== this.game) this._reset(game);
    this.time += dt;
    var ship = game.ship, ratio = ship.hull / ship.maxHull, i;

    var ev = this.pending; this.pending = [];
    for (i = 0; i < ev.length; i++) this._handle(ev[i]);

    for (var k in PART) if (!this.detached[k] && ratio < PART[k].at) { this.detached[k] = true; this._detach(k); }

    this.shake = Math.max(0, this.shake - dt * 60);
    this.scoreBump = Math.max(0, (this.scoreBump || 0) - dt * 3);
    if (game.score !== this.lastScore) { if (this.lastScore != null && game.score > this.lastScore) this.scoreBump = 1; this.lastScore = game.score; }
    this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    for (i = 0; i < this.far.length; i++) { var st = this.far[i]; st.y += st.v * dt; if (st.y > G.H + 10) { st.y = -10; st.x = Math.random() * G.W; } }
    for (i = 0; i < this.mid.length; i++) { var ms = this.mid[i]; ms.y += ms.v * dt; ms.rot += ms.vr * dt; if (ms.y > G.H + 30) { ms.y = -30; ms.x = Math.random() * G.W; } }
    for (i = 0; i < this.streaks.length; i++) { var sk = this.streaks[i]; sk.y += sk.v * (NS.Theme.isRocket() ? 1 : 0.22) * dt; if (sk.y - (NS.Theme.isRocket() ? sk.l : 20) > G.H) { sk.y = -20; sk.x = Math.random() * G.W; } }
    for (i = 0; i < this.planets.length; i++) { var pl = this.planets[i]; pl.y += pl.v * dt; if (pl.y - pl.R * 2 > G.H) { pl.y = -pl.R * 3 - Math.random() * 600; pl.x = 150 + Math.random() * (G.W - 300); } }
    // pupils dangle behind the ship's movement
    var tx = clamp(-ship.vx / G.SHIP_SPEED * 9, -9, 9);
    this.pupil.x += (tx - this.pupil.x) * Math.min(1, 10 * dt);
    this.pupil.y += (6 - this.pupil.y) * Math.min(1, 10 * dt);

    // smoke and fire when badly hurt
    if (!game.over || game.over === 'win') {
      var rate = ratio < 0.5 ? (0.5 - ratio) * 40 : 0;
      this.smokeAcc += rate * dt;
      while (this.smokeAcc >= 1) {
        this.smokeAcc -= 1;
        var fire = ratio < 0.25 && Math.random() < 0.6;
        this.parts.push({ k: fire ? 'fire' : 'smoke', x: ship.x + (Math.random() - 0.5) * 70, y: ship.y - 20 + (Math.random() - 0.5) * 40,
          vx: (Math.random() - 0.5) * 40, vy: -90 - Math.random() * 60, life: 0.9, max: 0.9, r: 16 });
      }
    }

    for (i = this.parts.length - 1; i >= 0; i--) {
      var p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'conf') { p.vy += 900 * dt; p.rot += p.vr * dt; }
    }
    for (i = this.debris.length - 1; i >= 0; i--) {
      var d = this.debris[i];
      d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
      if (d.y > G.H + 200) this.debris.splice(i, 1);
    }
    for (i = this.pops.length - 1; i >= 0; i--) {
      var q = this.pops[i];
      q.life -= dt; q.y -= 70 * dt;
      if (q.life <= 0) this.pops.splice(i, 1);
    }
  };

  /* ---------------------------------------------------------- drawing */
  // Static part of the sky (gradient, paper-cut nebula clouds, grain) is painted once and cached.
  Renderer.prototype._makeBg = function () {
    var c = document.createElement('canvas'); c.width = G.W; c.height = G.H;
    var g = c.getContext('2d'), i;
    var gr = g.createLinearGradient(0, 0, 0, G.H); gr.addColorStop(0, '#1d1748'); gr.addColorStop(1, '#0e0b26');
    g.fillStyle = gr; g.fillRect(0, 0, G.W, G.H);
    function glow(x, y, R, col) { var rg = g.createRadialGradient(x, y, 0, x, y, R); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - R, y - R, R * 2, R * 2); }
    glow(200, 140, 620, 'rgba(214,64,160,.30)'); glow(1450, 330, 600, 'rgba(31,181,168,.24)'); glow(800, 980, 820, 'rgba(98,60,210,.5)');
    // layered paper clouds, each with its own cut shadow
    var r = mulberry(21), n, k;
    var clouds = [['#2c2266', 0.55], ['#3a2a86', 0.5], ['#5a2a86', 0.38], ['#1c5f7c', 0.32]];
    for (k = 0; k < 9; k++) {
      var cl = clouds[k % clouds.length], cx = r() * G.W, cy = r() * G.H, cr = 120 + r() * 220, pts = [];
      for (n = 0; n < 9; n++) { var a = n / 9 * 6.283; pts.push([cx + Math.cos(a) * cr * (1.2 + r() * 0.5), cy + Math.sin(a) * cr * (0.5 + r() * 0.3)]); }
      g.save(); g.globalAlpha = cl[1];
      wobPath(g, pts, true, 100 + k, cr * 0.25); g.fillStyle = 'rgba(8,5,30,.5)'; g.translate(10, 14); g.fill(); g.translate(-10, -14);
      wobPath(g, pts, true, 100 + k, cr * 0.25); g.fillStyle = cl[0]; g.fill(); g.restore();
    }
    // paper grain
    var gc = document.createElement('canvas'); gc.width = gc.height = 160;
    var gg = gc.getContext('2d'), id = gg.createImageData(160, 160), rr = mulberry(5);
    for (i = 0; i < id.data.length; i += 4) { var v = rr() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 22; }
    gg.putImageData(id, 0, 0);
    g.fillStyle = g.createPattern(gc, 'repeat'); g.fillRect(0, 0, G.W, G.H);
    this.bg = c;
  };

  Renderer.prototype._planet = function (ctx, p) {
    var pts = [], n = 14, i;
    for (i = 0; i < n; i++) pts.push([p.x + Math.cos(i / n * 6.283) * p.R, p.y + Math.sin(i / n * 6.283) * p.R]);
    ctx.save(); ctx.globalAlpha = 0.9;
    if (p.ring) { ctx.strokeStyle = 'rgba(29,22,48,.8)'; ctx.lineWidth = 22; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.R * 1.7, p.R * 0.42, -0.35, Math.PI, 6.283); ctx.stroke(); ctx.strokeStyle = '#f3d98a'; ctx.lineWidth = 12; ctx.stroke(); }
    shape(ctx, pts, p.c, p.seed, p.R * 0.03, 7);
    inside(ctx, pts, p.seed, p.R * 0.03, function () {
      ctx.fillStyle = p.c2; ctx.beginPath(); ctx.arc(p.x + p.R * 0.45, p.y + p.R * 0.45, p.R * 1.05, 0, 6.3); ctx.arc(p.x - p.R * 0.12, p.y - p.R * 0.12, p.R * 0.98, 0, 6.3, true); ctx.fill('evenodd');
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (var b = -1; b <= 1; b++) { ctx.beginPath(); ctx.moveTo(p.x - p.R, p.y + b * p.R * 0.42); ctx.quadraticCurveTo(p.x, p.y + b * p.R * 0.42 + 24, p.x + p.R, p.y + b * p.R * 0.42 - 10); ctx.stroke(); }
    });
    if (p.ring) { ctx.strokeStyle = 'rgba(29,22,48,.8)'; ctx.lineWidth = 22; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.R * 1.7, p.R * 0.42, -0.35, 0, Math.PI); ctx.stroke(); ctx.strokeStyle = '#f3d98a'; ctx.lineWidth = 12; ctx.stroke(); }
    ctx.restore();
  };

  Renderer.prototype._bgRocket = function (ctx) {
    var i;
    if (!this.bg) this._makeBg();
    ctx.drawImage(this.bg, 0, 0);
    for (i = 0; i < this.far.length; i++) {
      var s = this.far[i]; ctx.globalAlpha = 0.35 + s.z * 0.6; ctx.fillStyle = s.c;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.s, 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < this.planets.length; i++) this._planet(ctx, this.planets[i]);
    ctx.lineJoin = 'round';
    for (i = 0; i < this.mid.length; i++) {          // little paper stars, glued on
      var m = this.mid[i];
      star5(ctx, m.x + 3, m.y + 5, m.R, m.rot); ctx.fillStyle = 'rgba(7,4,24,.45)'; ctx.fill();
      star5(ctx, m.x, m.y, m.R, m.rot); ctx.fillStyle = m.c; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,243,214,.14)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (i = 0; i < this.streaks.length; i++) { var k = this.streaks[i]; ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(k.x, k.y - k.l); ctx.stroke(); }
  };

  Renderer.prototype._rockRocket = function (ctx, a, boil, ship) {
    var r = mulberry(a.seed), n = 10, pts = [], i, ang, rad, big = a.maxhp >= 3;
    for (i = 0; i < n; i++) { ang = i / n * Math.PI * 2 + a.rot; rad = a.r * (0.8 + r() * 0.3); pts.push([a.x + Math.cos(ang) * rad, a.y + Math.sin(ang) * rad]); }
    var base = big ? '#a58b7e' : '#d29a62', dark = big ? '#6e5a58' : '#9a6a3e';
    shape(ctx, pts, base, a.seed + boil, 3, 6);
    inside(ctx, pts, a.seed + boil, 3, function () {          // cut-paper shading: a dark crescent on the lower right
      ctx.fillStyle = dark; ctx.fillRect(a.x - a.r * 1.5, a.y - a.r * 1.5, a.r * 3, a.r * 3);
      ctx.fillStyle = base; ctx.beginPath(); ctx.arc(a.x - a.r * 0.2, a.y - a.r * 0.22, a.r * 0.98, 0, 6.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.ellipse(a.x - a.r * 0.35, a.y - a.r * 0.45, a.r * 0.3, a.r * 0.14, -0.7, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(29,22,48,.4)'; ctx.lineWidth = 3; ctx.lineCap = 'round';      // marker hatching in the shade
      for (var h = 0; h < 4; h++) { var hx = a.x + a.r * (0.25 + h * 0.17), hy = a.y + a.r * (0.5 - h * 0.12); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + a.r * 0.18, hy - a.r * 0.2); ctx.stroke(); }
    });
    for (i = 0; i < 3; i++) {                                  // craters: dark pit, light lip
      ang = r() * 6.28 + a.rot; rad = a.r * (0.2 + r() * 0.4);
      var cx = a.x + Math.cos(ang) * rad, cy = a.y + Math.sin(ang) * rad, cr = a.r * (0.1 + r() * 0.1);
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, 6.3); ctx.fillStyle = dark; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, cr * 0.55, 0.3, 2.6); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
    }
    if (a.hp < a.maxhp) {
      ctx.lineWidth = 4.5; ctx.strokeStyle = INK;
      for (i = 0; i < a.maxhp - a.hp; i++) {
        ang = a.rot + i * 2.1;
        ctx.beginPath();
        ctx.moveTo(a.x + Math.cos(ang) * a.r * 0.9, a.y + Math.sin(ang) * a.r * 0.9);
        ctx.lineTo(a.x + Math.cos(ang + 0.2) * a.r * 0.55, a.y + Math.sin(ang + 0.2) * a.r * 0.55);
        ctx.lineTo(a.x + Math.cos(ang - 0.1) * a.r * 0.3, a.y + Math.sin(ang - 0.1) * a.r * 0.3);
        ctx.stroke();
      }
    }
    if (a.eyes) {
      var look = Math.atan2(ship.y - a.y, ship.x - a.x), er = a.r * 0.22;
      eye(ctx, a.x - a.r * 0.27, a.y - a.r * 0.08, er, Math.cos(look) * er * 0.5, Math.sin(look) * er * 0.5);
      eye(ctx, a.x + a.r * 0.27, a.y - a.r * 0.08, er, Math.cos(look) * er * 0.5, Math.sin(look) * er * 0.5);
    }
  };

  Renderer.prototype._shipRocket = function (ctx, game) {
    var ship = game.ship, ratio = ship.hull / ship.maxHull, c = game.cannon;
    var boil = Math.floor(this.time * 6), sd = 100 + boil % 3 * 7, k, i;
    if (game.over === 'lose') return;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.scale(S, S);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    // flame: three layers of tissue paper, flickering
    var fl = 50 + (boil % 2) * 10 + Math.sin(this.time * 40) * 6;
    ctx.save(); ctx.shadowColor = 'rgba(255,160,40,.8)'; ctx.shadowBlur = 40 * SHK;
    shape(ctx, [[-26, 82], [-8, 82 + fl * 0.8], [0, 84 + fl], [10, 82 + fl * 0.75], [26, 82]], '#ff5a2e', sd + 1, 1.6, 5, true, true);
    ctx.restore();
    shape(ctx, [[-17, 82], [0, 84 + fl * 0.72], [17, 82]], '#ff9f1c', sd + 2, 1.2, 3.5, true, true);
    shape(ctx, [[-8, 82], [0, 84 + fl * 0.42], [8, 82]], '#fff3d6', sd + 2, 1, 2.5, true, true);

    // tail fin, behind the body
    if (!this.detached.tail) {
      shape(ctx, PART.tail.pts, PART.tail.fill, sd + 3, 2, 6);
      inside(ctx, PART.tail.pts, sd + 3, 2, function () { ctx.fillStyle = 'rgba(29,22,48,.2)'; ctx.fillRect(0, 30, 30, 100); ctx.fillStyle = '#ff4a3d'; ctx.fillRect(-20, 82, 40, 10); });
    }

    // wings; they droop before they fall off
    ['wingL', 'wingR'].forEach(function (key, idx) {
      if (this.detached[key]) return;
      var p = PART[key], droop = clamp((p.at + 0.2 - ratio) / 0.2, 0, 1) * 0.4;
      ctx.save();
      ctx.translate(p.root[0], p.root[1]); ctx.rotate(p.side * droop); ctx.translate(-p.root[0], -p.root[1]);
      shape(ctx, p.pts, p.fill, sd + 4 + idx, 2.2, 6);
      inside(ctx, p.pts, sd + 4 + idx, 2.2, function () {
        ctx.fillStyle = 'rgba(29,22,48,.22)'; ctx.beginPath(); ctx.moveTo(p.pts[0][0], p.pts[0][1]); ctx.lineTo(p.pts[1][0], p.pts[1][1]); ctx.lineTo(p.pts[2][0], p.pts[2][1]); ctx.lineTo(p.pts[0][0] + p.side * 40, p.pts[2][1] - 30); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.side * 56, 10); ctx.lineTo(p.side * 100, 76); ctx.stroke();
        ctx.fillStyle = '#ffcf3f'; ctx.fillRect(Math.min(p.side * 62, p.side * 84), 56, 22, 9);
      });
      ctx.restore();
    }, this);

    // nozzle
    shape(ctx, [[-30, 62], [30, 62], [24, 86], [-24, 86]], '#8d8aa3', sd + 6, 1.6, 5);
    inside(ctx, [[-30, 62], [30, 62], [24, 86], [-24, 86]], sd + 6, 1.6, function () { ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(-26, 62, 10, 26); ctx.fillStyle = 'rgba(29,22,48,.3)'; ctx.fillRect(12, 62, 20, 26); });

    // body: corrugated cardboard
    var BODY = [[-42, -60], [42, -60], [42, 64], [-42, 64]];
    shape(ctx, BODY, '#d9a35f', sd + 7, 2.4, 6);
    inside(ctx, BODY, sd + 7, 2.4, function () {
      ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(-42, -60, 14, 124);
      ctx.fillStyle = 'rgba(29,22,48,.2)'; ctx.fillRect(24, -60, 20, 124);
      ctx.strokeStyle = 'rgba(120,76,28,.55)'; ctx.lineWidth = 3;
      for (var j = 0; j < 12; j++) { ctx.beginPath(); ctx.moveTo(-42, 12 + j * 5); ctx.lineTo(42, 12 + j * 5 + 2); ctx.stroke(); }
      ctx.fillStyle = '#ff4a3d'; ctx.font = '12px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save(); ctx.translate(0, 44); ctx.rotate(-0.04); ctx.fillText('THIS SIDE UP', 0, 0); ctx.restore();
    });
    // bottle-cap rivets
    [[-34, -50], [34, -50], [-34, 56], [34, 56]].forEach(function (q) {
      ctx.beginPath(); ctx.arc(q[0], q[1], 4.6, 0, 6.3); ctx.fillStyle = '#e8e4f2'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    });
    // nose cone with a painted white zig-zag
    var NOSE = [[-42, -58], [0, -136], [42, -58]];
    shape(ctx, NOSE, '#ff4a3d', sd + 8, 2.4, 6);
    inside(ctx, NOSE, sd + 8, 2.4, function () {
      ctx.fillStyle = 'rgba(29,22,48,.22)'; ctx.beginPath(); ctx.moveTo(4, -136); ctx.lineTo(44, -56); ctx.lineTo(8, -56); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-20, -86); ctx.lineTo(-4, -118); ctx.stroke();
      ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-40, -70); for (var z = 0; z < 6; z++) ctx.lineTo(-40 + 8 + z * 14, z % 2 ? -70 : -80); ctx.stroke();
    });
    // pipe-cleaner antenna with a pom-pom, wobbling
    var wob = Math.sin(this.time * 6) * 4 + this.pupil.x * 0.8;
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -134); ctx.quadraticCurveTo(wob * 2, -152, wob * 3, -164); ctx.stroke();
    blob(ctx, wob * 3, -168, 9, '#ff8fd0', sd + 30, 1.4, 3.5);

    // porthole: yellow rim, glass, glare, googly eyes
    ctx.beginPath(); ctx.arc(0, -10, 38, 0, 6.3); ctx.fillStyle = '#ffcf3f'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
    blob(ctx, 0, -10, 31, '#bfe6ff', sd + 9, 1.6, 5);
    ctx.save(); ctx.beginPath(); ctx.arc(0, -10, 29, 0, 6.3); ctx.clip();
    ctx.fillStyle = 'rgba(29,22,48,.14)'; ctx.fillRect(-30, 8, 60, 30);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, -10, 24, 3.5, 4.5); ctx.stroke();
    var hurt = ship.hitT > 0, panic = ratio < 0.3;
    var px = this.pupil.x, py = this.pupil.y;
    if (panic) { px = Math.sin(this.time * 17) * 7; py = Math.cos(this.time * 13) * 7; }
    eye(ctx, -13, -10, hurt ? 15 : 13, px, py, hurt && ratio < 0.5);
    eye(ctx, 14, -10, hurt ? 12 : 11, px, py, hurt && ratio < 0.5);
    if (ratio < 0.35) {
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(8, -38); ctx.lineTo(-4, -18); ctx.lineTo(10, -4); ctx.lineTo(0, 16);
      ctx.moveTo(-4, -18); ctx.lineTo(-24, -14); ctx.stroke();
    }

    // cracks, then tape (more tape as it gets worse)
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    for (i = 0; i < CRACKS.length; i++) {
      if (ratio >= CRACK_AT[i]) continue;
      ctx.beginPath(); ctx.moveTo(CRACKS[i][0][0], CRACKS[i][0][1]);
      for (k = 1; k < CRACKS[i].length; k++) ctx.lineTo(CRACKS[i][k][0], CRACKS[i][k][1]);
      ctx.stroke();
    }
    for (i = 0; i < TAPES.length; i++) {
      var tp = TAPES[i];
      if (ratio >= tp[5]) continue;
      ctx.save(); ctx.translate(tp[0], tp[1]); ctx.rotate(tp[2]);
      ctx.fillStyle = 'rgba(243,227,176,.88)'; ctx.fillRect(-tp[3] / 2, -tp[4] / 2, tp[3], tp[4]);
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#8a7a44'; ctx.strokeRect(-tp[3] / 2, -tp[4] / 2, tp[3], tp[4]);
      ctx.restore();
    }
    // a strip of tape where a part used to be
    if (this.detached.wingL) { ctx.save(); ctx.translate(-42, 20); ctx.rotate(0.5); ctx.fillStyle = 'rgba(243,227,176,.9)'; ctx.fillRect(-12, -9, 40, 18); ctx.restore(); }
    if (this.detached.wingR) { ctx.save(); ctx.translate(42, 20); ctx.rotate(-0.5); ctx.fillStyle = 'rgba(243,227,176,.9)'; ctx.fillRect(-28, -9, 40, 18); ctx.restore(); }
    ctx.restore();

    // cannon barrel (a toilet-roll tube), in world scale, glows when hot
    ctx.save();
    ctx.translate(ship.x, ship.y - G.BARREL_PIVOT);
    ctx.rotate(c.aim);
    var len = G.BARREL_LEN, w = 15;
    shape(ctx, [[-w, 14], [w, 14], [w, -len], [-w, -len]], '#e9d3a8', sd + 20, 1.5, 6);
    if (c.heat > 0.02) {
      ctx.fillStyle = 'rgba(255,60,30,' + (c.heat * 0.75).toFixed(2) + ')';
      ctx.fillRect(-w + 2, -len + 2, w * 2 - 4, len + 10);
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-w, -len + 14); ctx.lineTo(w, -len + 14); ctx.stroke();
    blob(ctx, 0, 14, 9, '#ffe14d', sd + 21, 1, 4);
    ctx.restore();

    if (ship.hitT > 0) { // white flash on the ship's silhouette area
      ctx.save(); ctx.globalAlpha = clamp(ship.hitT * 1.1, 0, 0.5);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ship.x, ship.y, ship.r * 1.1, 0, 6.3); ctx.fill(); ctx.restore();
    }
  };

  Renderer.prototype._shield = function (ctx, game) {
    if (!game.has.shields || game.over === 'lose') return;
    var s = game.ship, sh = game.shield, up = game.shieldUp(), R = G.SHIELD_R, f = this.shieldFlash;
    var a0 = sh.angle - G.SHIELD_HALF - Math.PI / 2, a1 = sh.angle + G.SHIELD_HALF - Math.PI / 2;
    ctx.save(); ctx.translate(s.x, s.y); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, R, a0, a1); ctx.arc(0, 0, R - 30, a1, a0, true); ctx.closePath();
    ctx.fillStyle = up ? 'rgba(80,225,255,' + (0.26 + f * 1.6).toFixed(2) + ')' : 'rgba(170,170,190,.16)'; ctx.fill();
    if (up) { ctx.shadowColor = 'rgba(80,225,255,.9)'; ctx.shadowBlur = (24 + f * 90) * SHK; }
    ctx.lineWidth = 18; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(0, 0, R, a0, a1); ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 10; ctx.strokeStyle = up ? (f > 0 ? '#ffffff' : '#35d6ff') : '#8d8aa3';
    if (!up) ctx.setLineDash([16, 14]);
    ctx.beginPath(); ctx.arc(0, 0, R, a0, a1); ctx.stroke();
    if (up) { ctx.setLineDash([]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(0, 0, R - 5, a0 + 0.08, a0 + 0.5); ctx.stroke(); }
    ctx.restore();
  };

  Renderer.prototype._droneRocket = function (ctx, d, boil, ship) {
    var x = d.x, y = d.y + Math.sin(this.time * 4 + d.id) * 5, sd = d.id * 7 + boil;
    var look = Math.atan2(ship.y - y, ship.x - x), c = Math.cos(look), sn = Math.sin(look);
    ctx.save(); ctx.lineJoin = 'round';
    if (d.flash > 0) { ctx.fillStyle = 'rgba(255,77,166,.45)'; ctx.beginPath(); ctx.arc(x, y + 10, 70, 0, 6.3); ctx.fill(); }
    var HULL = [[x - 56, y], [x - 32, y - 16], [x + 32, y - 16], [x + 56, y], [x + 32, y + 18], [x - 32, y + 18]];
    shape(ctx, HULL, '#9b7bff', sd, 2.5, 6);
    inside(ctx, HULL, sd, 2.5, function () { ctx.fillStyle = 'rgba(29,22,48,.3)'; ctx.fillRect(x - 60, y + 2, 120, 20); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x - 60, y - 16, 120, 6); });
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + 14, y - 40); ctx.lineTo(x + 24, y - 62); ctx.stroke();
    blob(ctx, x + 25, y - 66, 7, '#ff4da6', sd + 5, 1, 3);
    blob(ctx, x, y - 20, 25, '#d6f5ff', sd + 1, 1.5, 5);
    eye(ctx, x, y - 20, 16, c * 6, sn * 6);
    ctx.fillStyle = '#ffcf3f';
    for (var i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(x + i * 26, y + 4, 5, 0, 6.3); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke(); }
    if (d.hp < d.maxhp) { ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(x - 20, y - 14); ctx.lineTo(x - 6, y); ctx.lineTo(x - 16, y + 12); ctx.stroke(); }
    ctx.restore();
  };

  Renderer.prototype._boltRocket = function (ctx, b) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vx, -b.vy));
    ctx.shadowColor = 'rgba(255,77,166,.9)'; ctx.shadowBlur = 24 * SHK;
    shape(ctx, [[0, 40], [7, 12], [0, 0]], 'rgba(255,77,166,.5)', b.id, 1, 3, true, true);
    shape(ctx, [[0, -24], [12, 0], [0, 24], [-12, 0]], '#ff4da6', b.id + 3, 1.4, 5, true, true);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, 6.3); ctx.fill();
    ctx.restore();
  };

  Renderer.prototype._columns = function (ctx) {   // numbered columns so the Radar player can call out "column 4!"
    var i, w = G.W / 5;
    ctx.save(); ctx.strokeStyle = 'rgba(255,243,214,.16)'; ctx.lineWidth = 3; ctx.setLineDash([14, 14]);
    for (i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(w * i, 190); ctx.lineTo(w * i, G.H - 100); ctx.stroke(); }
    ctx.restore();
    for (i = 0; i < 5; i++) txt(ctx, String(i + 1), w * (i + 0.5), 225, 60, 'center', 'rgba(255,243,214,.45)');
  };


  /* ============================================================== PIRATE THEME ============================================================== */
  Renderer.prototype._makeSea = function () {
    var c = document.createElement('canvas'); c.width = G.W; c.height = G.H;
    var g = c.getContext('2d'), i, n, k;
    var gr = g.createLinearGradient(0, 0, 0, G.H); gr.addColorStop(0, '#33c4c0'); gr.addColorStop(0.5, '#1b8fb8'); gr.addColorStop(1, '#0c4a86');
    g.fillStyle = gr; g.fillRect(0, 0, G.W, G.H);
    var rr = mulberry(33);
    var layers = [['#46d3c8', 0.35], ['#2aa8c4', 0.4], ['#8be8dc', 0.22], ['#1c78b4', 0.4]];
    for (k = 0; k < 12; k++) {       // paper-cut swells, each with its own cut shadow
      var cl = layers[k % layers.length], cx = rr() * G.W, cy = rr() * G.H, cr = 130 + rr() * 220, pts = [];
      for (n = 0; n < 9; n++) { var a = n / 9 * 6.283; pts.push([cx + Math.cos(a) * cr * (1.2 + rr() * 0.5), cy + Math.sin(a) * cr * (0.45 + rr() * 0.3)]); }
      g.save(); g.globalAlpha = cl[1];
      wobPath(g, pts, true, 200 + k, cr * 0.25); g.fillStyle = 'rgba(4,40,80,.5)'; g.translate(10, 14); g.fill(); g.translate(-10, -14);
      wobPath(g, pts, true, 200 + k, cr * 0.25); g.fillStyle = cl[0]; g.fill(); g.restore();
    }
    var gc = document.createElement('canvas'); gc.width = gc.height = 160;
    var gg = gc.getContext('2d'), id = gg.createImageData(160, 160), q = mulberry(5);
    for (i = 0; i < id.data.length; i += 4) { var v = q() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 20; }
    gg.putImageData(id, 0, 0);
    g.fillStyle = g.createPattern(gc, 'repeat'); g.fillRect(0, 0, G.W, G.H);
    this.bgSea = c;
  };

  Renderer.prototype._palm = function (ctx, x, y, L, seed) {
    var k, a;
    ctx.save(); ctx.lineJoin = 'round';
    for (k = 0; k < 6; k++) {
      a = k * 1.047 + seed;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a - 0.45) * L * 0.75, y + Math.sin(a - 0.45) * L * 0.75, x + Math.cos(a) * L, y + Math.sin(a) * L);
      ctx.quadraticCurveTo(x + Math.cos(a + 0.45) * L * 0.75, y + Math.sin(a + 0.45) * L * 0.75, x, y);
      ctx.fillStyle = k % 2 ? '#2e9a58' : '#3fb86b'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
    }
    ctx.fillStyle = '#7a4a22'; ctx.beginPath(); ctx.arc(x, y, L * 0.14, 0, 6.3); ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  };

  Renderer.prototype._island = function (ctx, p, idx) {
    var pts = [], n = 12, i, R = p.R, sw = Math.sin(this.time * 1.6 + idx) * 0.03;
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, R * (1.2 + sw), 0, 6.3); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.stroke();
    for (i = 0; i < n; i++) pts.push([p.x + Math.cos(i / n * 6.283) * R, p.y + Math.sin(i / n * 6.283) * R * 0.92]);
    shape(ctx, pts, '#f1d08a', p.seed, R * 0.04, 6);
    inside(ctx, pts, p.seed, R * 0.04, function () { ctx.fillStyle = 'rgba(160,110,50,.35)'; ctx.fillRect(p.x - R, p.y + R * 0.3, R * 2, R); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(p.x - R, p.y - R, R * 0.5, R * 2); });
    var gp = [];
    for (i = 0; i < 9; i++) gp.push([p.x + R * 0.06 + Math.cos(i / 9 * 6.283) * R * 0.6, p.y - R * 0.05 + Math.sin(i / 9 * 6.283) * R * 0.5]);
    shape(ctx, gp, '#46b36b', p.seed + 4, R * 0.05, 5);
    this._palm(ctx, p.x - R * 0.12, p.y - R * 0.08, R * 0.5, p.seed);
    if (p.ring) this._palm(ctx, p.x + R * 0.28, p.y + R * 0.12, R * 0.36, p.seed + 1);
    else {                                         // X marks the spot
      ctx.strokeStyle = '#e0302b'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x + R * 0.28, p.y + R * 0.4); ctx.lineTo(p.x + R * 0.5, p.y + R * 0.62); ctx.moveTo(p.x + R * 0.5, p.y + R * 0.4); ctx.lineTo(p.x + R * 0.28, p.y + R * 0.62); ctx.stroke();
    }
    ctx.restore();
  };

  Renderer.prototype._seaBg = function (ctx) {
    var i;
    if (!this.bgSea) this._makeSea();
    ctx.drawImage(this.bgSea, 0, 0);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 4;
    for (i = 0; i < this.streaks.length; i++) {      // wave crests
      var k = this.streaks[i], w = k.l * 0.9;
      ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.quadraticCurveTo(k.x + w * 0.25, k.y - 9, k.x + w * 0.5, k.y); ctx.quadraticCurveTo(k.x + w * 0.75, k.y + 9, k.x + w, k.y); ctx.stroke();
    }
    for (i = 0; i < this.far.length; i++) {
      var s = this.far[i]; ctx.globalAlpha = 0.2 + s.z * 0.45; ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.s * 1.1, 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < this.planets.length; i++) this._island(ctx, this.planets[i], i);
    var fish = ['#ff8f70', '#ffe27a', '#fff3d6'];
    for (i = 0; i < this.mid.length; i++) {          // paper starfish drifting by
      var m = this.mid[i];
      star5(ctx, m.x + 3, m.y + 5, m.R, m.rot); ctx.fillStyle = 'rgba(4,40,80,.4)'; ctx.fill();
      star5(ctx, m.x, m.y, m.R, m.rot); ctx.fillStyle = fish[i % 3]; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    }
  };

  Renderer.prototype._rock = function (ctx, a, boil, ship) {
    if (NS.Theme.isRocket()) return this._rockRocket(ctx, a, boil, ship);
    var r = mulberry(a.seed), n = 10, pts = [], i, ang, rad, big = a.maxhp >= 3;
    // foam ring around the base
    ctx.beginPath(); ctx.arc(a.x, a.y, a.r * (1.22 + Math.sin(this.time * 3 + a.seed) * 0.04), 0, 6.3);
    ctx.fillStyle = 'rgba(255,255,255,.32)'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.stroke();
    for (i = 0; i < n; i++) { ang = i / n * Math.PI * 2 + a.rot; rad = a.r * (0.8 + r() * 0.3); pts.push([a.x + Math.cos(ang) * rad, a.y + Math.sin(ang) * rad]); }
    var base = big ? '#8d94a6' : '#bba984', dark = big ? '#58607a' : '#8a7550';
    shape(ctx, pts, base, a.seed + boil, 3, 6);
    inside(ctx, pts, a.seed + boil, 3, function () {
      ctx.fillStyle = dark; ctx.fillRect(a.x - a.r * 1.5, a.y - a.r * 1.5, a.r * 3, a.r * 3);
      ctx.fillStyle = base; ctx.beginPath(); ctx.arc(a.x - a.r * 0.2, a.y - a.r * 0.22, a.r * 0.98, 0, 6.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.beginPath(); ctx.ellipse(a.x - a.r * 0.35, a.y - a.r * 0.45, a.r * 0.3, a.r * 0.14, -0.7, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(29,22,48,.4)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var h = 0; h < 4; h++) { var hx = a.x + a.r * (0.25 + h * 0.17), hy = a.y + a.r * (0.5 - h * 0.12); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + a.r * 0.18, hy - a.r * 0.2); ctx.stroke(); }
    });
    for (i = 0; i < 3; i++) {                                  // moss patches
      ang = r() * 6.28 + a.rot; rad = a.r * (0.2 + r() * 0.4);
      blob(ctx, a.x + Math.cos(ang) * rad, a.y + Math.sin(ang) * rad, a.r * (0.1 + r() * 0.1), '#4a9f55', a.seed + i, 1.5, 3);
    }
    if (a.hp < a.maxhp) {
      ctx.lineWidth = 4.5; ctx.strokeStyle = INK;
      for (i = 0; i < a.maxhp - a.hp; i++) {
        ang = a.rot + i * 2.1;
        ctx.beginPath();
        ctx.moveTo(a.x + Math.cos(ang) * a.r * 0.9, a.y + Math.sin(ang) * a.r * 0.9);
        ctx.lineTo(a.x + Math.cos(ang + 0.2) * a.r * 0.55, a.y + Math.sin(ang + 0.2) * a.r * 0.55);
        ctx.lineTo(a.x + Math.cos(ang - 0.1) * a.r * 0.3, a.y + Math.sin(ang - 0.1) * a.r * 0.3);
        ctx.stroke();
      }
    }
    if (a.eyes) {
      var look = Math.atan2(ship.y - a.y, ship.x - a.x), er = a.r * 0.22;
      eye(ctx, a.x - a.r * 0.27, a.y - a.r * 0.08, er, Math.cos(look) * er * 0.5, Math.sin(look) * er * 0.5);
      eye(ctx, a.x + a.r * 0.27, a.y - a.r * 0.08, er, Math.cos(look) * er * 0.5, Math.sin(look) * er * 0.5);
    }
  };

  // Enemy: a ghostly skiff that fires cannonballs at you.
  Renderer.prototype._enemy = function (ctx, d, boil, ship) {
    if (NS.Theme.isRocket()) return this._droneRocket(ctx, d, boil, ship);
    var x = d.x, y = d.y + Math.sin(this.time * 4 + d.id) * 5, sd = d.id * 7 + boil;
    var look = Math.atan2(ship.y - y, ship.x - x), c = Math.cos(look), sn = Math.sin(look);
    ctx.save(); ctx.lineJoin = 'round'; ctx.translate(x, y);
    ctx.beginPath(); ctx.ellipse(0, 4, 62, 56, 0, 0, 6.3); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
    if (d.flash > 0) { ctx.fillStyle = 'rgba(255,120,60,.5)'; ctx.beginPath(); ctx.arc(0, 8, 74, 0, 6.3); ctx.fill(); }
    var H = [[0, 50], [24, 26], [30, -18], [18, -38], [-18, -38], [-30, -18], [-24, 26]];
    shape(ctx, H, '#6d5aa8', sd, 2.2, 6);
    inside(ctx, H, sd, 2.2, function () {
      ctx.fillStyle = '#a893e0'; ctx.fillRect(-20, -30, 40, 64);
      ctx.strokeStyle = 'rgba(29,22,48,.35)'; ctx.lineWidth = 2.5; for (var q = -12; q <= 12; q += 12) { ctx.beginPath(); ctx.moveTo(q, -30); ctx.lineTo(q, 34); ctx.stroke(); }
      ctx.fillStyle = 'rgba(29,22,48,.25)'; ctx.fillRect(12, -40, 24, 100);
    });
    var SAIL = [[-30, -18], [30, -18], [26, 18], [-26, 18]];
    shape(ctx, SAIL, '#e9e2f7', sd + 2, 1.8, 5);
    eye(ctx, 0, 0, 14, c * 6, sn * 6);
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-30, -20); ctx.lineTo(30, -20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, -48); ctx.stroke();
    shape(ctx, [[0, -50], [22, -44], [0, -38]], '#ff4da6', sd + 3, 1, 3);
    if (d.hp < d.maxhp) { ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(-20, 10); ctx.lineTo(-6, 24); ctx.lineTo(-16, 36); ctx.stroke(); }
    ctx.restore();
  };

  // Enemy fire: an iron cannonball with a burning fuse trail.
  Renderer.prototype._ball = function (ctx, b) {
    if (NS.Theme.isRocket()) return this._boltRocket(ctx, b);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vx, -b.vy));
    var tg = ctx.createLinearGradient(0, 0, 0, 80); tg.addColorStop(0, 'rgba(255,110,40,.8)'); tg.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.lineTo(0, 80); ctx.fill();
    ctx.shadowColor = 'rgba(255,80,60,.95)'; ctx.shadowBlur = 26 * SHK;
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, 6.3); ctx.fillStyle = '#34314a'; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(-5, -6, 5, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 17); ctx.quadraticCurveTo(8, 24, 4, 31); ctx.stroke();
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(4, 32, 4, 0, 6.3); ctx.fill();
    ctx.restore();
  };

  Renderer.prototype._cannonball = function (ctx, b) {   // our own shot
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vx, -b.vy));
    var tg = ctx.createLinearGradient(0, 0, 0, 80); tg.addColorStop(0, 'rgba(255,207,63,.75)'); tg.addColorStop(1, 'rgba(255,207,63,0)');
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(0, 80); ctx.fill();
    ctx.shadowColor = 'rgba(255,207,63,.9)'; ctx.shadowBlur = 20 * SHK;
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, 6.3); ctx.fillStyle = '#3a3750'; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(-4, -4, 3.5, 0, 6.3); ctx.fill();
    ctx.restore();
  };

  var HULL_P = [[0, -138], [20, -116], [38, -80], [46, -30], [46, 30], [42, 60], [26, 76], [-26, 76], [-42, 60], [-46, 30], [-46, -30], [-38, -80], [-20, -116]].map(function (p) { return [p[0] * 1.16, p[1]]; });
  var DECK_P = HULL_P.map(function (p) { return [p[0] * 0.78, (p[1] + 30) * 0.82 - 30]; });
  var SAIL_P = [[-52, -44], [-18, -50], [18, -50], [52, -44], [56, 6], [20, 16], [-20, 16], [-56, 6]];

  Renderer.prototype._shipPirate = function (ctx, game) {
    var ship = game.ship, ratio = ship.hull / ship.maxHull, c = game.cannon, self = this;
    var boil = Math.floor(this.time * 6), sd = 300 + boil % 3 * 7, i, k;
    if (game.over === 'lose') return;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(Math.sin(this.time * 1.7) * 0.03 + Math.sin(this.time * 5.3) * (1 - ratio) * 0.05);   // rocks on the swell, lurches when hurt
    ctx.scale(S, S);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    // ----- water: wake, bow wave, foam hugging the hull
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 9; ctx.setLineDash([16, 20]); ctx.lineDashOffset = -this.time * 90;
    [-1, 1].forEach(function (sd2) { ctx.beginPath(); ctx.moveTo(sd2 * 40, 40); ctx.quadraticCurveTo(sd2 * 62, 100, sd2 * (74 + Math.sin(self.time * 3) * 4), 190); ctx.stroke(); });
    ctx.setLineDash([]);
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath(); ctx.moveTo(-38, -92); ctx.quadraticCurveTo(0, -158 + Math.sin(this.time * 6) * 3, 38, -92); ctx.stroke();
    wobPath(ctx, HULL_P.map(function (p) { return [p[0] * 1.14, p[1] * 1.08]; }), true, sd, 2);
    ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
    ctx.restore();

    // ----- stern flag (the tail part)
    if (!this.detached.tail) {
      var fl = PART_P.tail.pts.map(function (q) { return [q[0] + Math.sin(self.time * 9 + q[1] * 0.12) * 3.5, q[1]]; });
      ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 36); ctx.lineTo(0, 62); ctx.stroke();
      shape(ctx, fl, '#2a2438', sd + 1, 1.2, 5);
      var fx = Math.sin(self.time * 9 + 90 * 0.12) * 3;
      ctx.beginPath(); ctx.arc(fx, 80, 5.5, 0, 6.3); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(fx - 9, 90); ctx.lineTo(fx + 9, 96); ctx.moveTo(fx + 9, 90); ctx.lineTo(fx - 9, 96); ctx.stroke();
    }
    // rudder
    shape(ctx, [[-6, 74], [6, 74], [7, 94], [-7, 94]], '#5a3516', sd + 2, 1, 4);

    // ----- gun ports on the sides (little iron muzzles poking out)
    [-30, 2, 34].forEach(function (yy, idx) {
      [-1, 1].forEach(function (sd2) {
        shape(ctx, [[sd2 * 48, yy - 7], [sd2 * 66, yy - 6], [sd2 * 66, yy + 6], [sd2 * 48, yy + 7]], '#3a3750', sd + 10 + idx, 1, 4);
        ctx.fillStyle = '#e0a93a'; ctx.fillRect(sd2 > 0 ? 60 : -64, yy - 7, 4, 14);
      });
    });

    // ----- hull
    shape(ctx, HULL_P, '#7a4a22', sd + 3, 2.2, 7);
    inside(ctx, HULL_P, sd + 3, 2.2, function () {
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(-50, -140, 16, 220);
      ctx.fillStyle = 'rgba(29,22,48,.25)'; ctx.fillRect(30, -140, 22, 220);
    });
    shape(ctx, DECK_P, '#e0b070', sd + 4, 1.8, 4, true, true);
    inside(ctx, DECK_P, sd + 4, 1.8, function () {
      ctx.strokeStyle = 'rgba(122,74,34,.55)'; ctx.lineWidth = 2.5;
      for (var x = -36; x <= 36; x += 12) { ctx.beginPath(); ctx.moveTo(x, -140); ctx.lineTo(x, 80); ctx.stroke(); }
      for (var y = -120; y < 80; y += 34) { ctx.beginPath(); ctx.moveTo(-40 + (y % 3) * 4, y); ctx.lineTo(-30, y); ctx.moveTo(-12, y + 14); ctx.lineTo(10, y + 14); ctx.moveTo(24, y + 6); ctx.lineTo(40, y + 6); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(-40, -140, 12, 220);
      ctx.fillStyle = 'rgba(29,22,48,.18)'; ctx.fillRect(22, -140, 20, 220);
    });
    // nails along the rail
    ctx.fillStyle = '#d6cfe0';
    for (i = -100; i < 70; i += 26) { [-1, 1].forEach(function (sd2) { var hw = i < -60 ? 32 : 46; ctx.beginPath(); ctx.arc(sd2 * (hw + 2), i, 2.2, 0, 6.3); ctx.fill(); }); }

    // ----- stern cabin with glowing windows and a lantern
    var CAB = [[-40, 28], [40, 28], [44, 72], [-44, 72]];
    shape(ctx, CAB, '#9a6430', sd + 5, 1.6, 5);
    inside(ctx, CAB, sd + 5, 1.6, function () {
      ctx.fillStyle = '#c98f47'; ctx.fillRect(-46, 28, 92, 12);
      ctx.fillStyle = 'rgba(29,22,48,.25)'; ctx.fillRect(14, 28, 26, 46);
      ctx.strokeStyle = 'rgba(29,22,48,.3)'; ctx.lineWidth = 2; for (var x = -28; x <= 28; x += 14) { ctx.beginPath(); ctx.moveTo(x, 40); ctx.lineTo(x, 74); ctx.stroke(); }
    });
    [-16, 16].forEach(function (wx) {
      ctx.fillStyle = '#ffe27a'; ctx.fillRect(wx - 7, 50, 14, 12); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeRect(wx - 7, 50, 14, 12);
      ctx.beginPath(); ctx.moveTo(wx, 50); ctx.lineTo(wx, 62); ctx.stroke();
    });
    ctx.save(); ctx.shadowColor = 'rgba(255,200,80,.9)'; ctx.shadowBlur = 18 * SHK;
    ctx.beginPath(); ctx.arc(0, 36, 5, 0, 6.3); ctx.fillStyle = '#ffd24a'; ctx.fill(); ctx.restore();

    // ----- barrels on deck
    [[-24, 22, 8], [24, 20, 7]].forEach(function (b, bi) {
      ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, 6.3); ctx.fillStyle = '#a56a30'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(b[0], b[1], b[2] * 0.55, 0, 6.3); ctx.strokeStyle = 'rgba(29,22,48,.55)'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#e0b070'; ctx.beginPath(); ctx.arc(b[0] - 2, b[1] - 2, b[2] * 0.3, 0, 6.3); ctx.fill();
    });

    // ----- side sails (the "wings": they droop, then fall off)
    ['wingL', 'wingR'].forEach(function (key, idx) {
      if (self.detached[key]) {
        var sg = PART_P[key].side; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(sg * 54, -4); ctx.lineTo(sg * 72, 10); ctx.stroke();
        ctx.strokeStyle = '#a56a30'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sg * 54, -4); ctx.lineTo(sg * 72, 10); ctx.stroke(); return;
      }
      var p = PART_P[key], droop = clamp((PART[key].at + 0.2 - ratio) / 0.2, 0, 1) * 0.4;
      ctx.save();
      ctx.translate(p.root[0], p.root[1]); ctx.rotate(p.side * droop + Math.sin(self.time * 3 + idx * 2) * 0.03); ctx.translate(-p.root[0], -p.root[1]);
      shape(ctx, p.pts, p.fill, sd + 20 + idx, 2, 6);
      inside(ctx, p.pts, sd + 20 + idx, 2, function () {
        ctx.fillStyle = 'rgba(29,22,48,.14)'; ctx.beginPath(); ctx.moveTo(p.pts[0][0], p.pts[0][1]); ctx.lineTo(p.pts[1][0], p.pts[1][1]); ctx.lineTo(p.pts[2][0], p.pts[2][1]); ctx.lineTo(p.side * 70, 6); ctx.fill();
        ctx.strokeStyle = 'rgba(120,90,50,.45)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(p.side * 50, -22); ctx.lineTo(p.side * 100, -6); ctx.moveTo(p.side * 50, 8); ctx.lineTo(p.side * 98, -4); ctx.stroke();
        ctx.fillStyle = '#ff8f70'; ctx.fillRect(Math.min(p.side * 62, p.side * 84), -2, 22, 16);
        ctx.strokeStyle = 'rgba(29,22,48,.6)'; ctx.lineWidth = 1.8; ctx.setLineDash([3, 3]); ctx.strokeRect(Math.min(p.side * 62, p.side * 84), -2, 22, 16); ctx.setLineDash([]);
      });
      ctx.restore();
    });

    // ----- main sail with the painted skull (googly eyes!)
    var yard = [[-64, -54], [64, -54], [64, -46], [-64, -46]];
    shape(ctx, SAIL_P, '#f4e7c3', sd + 7, 2.2, 6);
    inside(ctx, SAIL_P, sd + 7, 2.2, function () {
      var g = ctx.createLinearGradient(0, -50, 0, 16); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(120,90,50,.28)');
      ctx.fillStyle = g; ctx.fillRect(-60, -52, 120, 70);
      ctx.fillStyle = 'rgba(29,22,48,.14)'; ctx.fillRect(22, -52, 40, 70);
      ctx.strokeStyle = 'rgba(120,90,50,.35)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-58, -30); ctx.quadraticCurveTo(0, -24, 58, -30); ctx.moveTo(-58, -6); ctx.quadraticCurveTo(0, 2, 58, -6); ctx.stroke();
    });
    shape(ctx, yard, '#6b3f1d', sd + 8, 1.2, 5);
    ctx.fillStyle = '#6b3f1d'; [-64, 64].forEach(function (yx) { ctx.beginPath(); ctx.arc(yx, -50, 6, 0, 6.3); ctx.fill(); ctx.lineWidth = 3.5; ctx.stroke(); });
    // crossbones, then skull
    ctx.strokeStyle = INK; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(-32, 4); ctx.lineTo(32, -34); ctx.moveTo(32, 4); ctx.lineTo(-32, -34); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-32, 4); ctx.lineTo(32, -34); ctx.moveTo(32, 4); ctx.lineTo(-32, -34); ctx.stroke();
    [[-32, 4], [32, -34], [32, 4], [-32, -34]].forEach(function (q) { ctx.beginPath(); ctx.arc(q[0], q[1], 5, 0, 6.3); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); });
    blob(ctx, 0, -22, 22, '#ffffff', sd + 9, 1.4, 5);
    shape(ctx, [[-12, -6], [12, -6], [11, 8], [-11, 8]], '#ffffff', sd + 10, 1, 4, true, true);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(-4, 8); ctx.moveTo(4, -4); ctx.lineTo(4, 8); ctx.stroke();
    ctx.fillStyle = '#ffcf3f'; ctx.fillRect(4, 1, 5, 7);                                   // gold tooth
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(-4, -6); ctx.lineTo(4, -6); ctx.closePath(); ctx.fill();   // nose
    var hurt = ship.hitT > 0, panic = ratio < 0.3, px = this.pupil.x, py = this.pupil.y;
    if (panic) { px = Math.sin(this.time * 17) * 7; py = Math.cos(this.time * 13) * 7; }
    eye(ctx, -10, -22, hurt ? 12 : 10.5, px * 0.8, py * 0.8, hurt && ratio < 0.5);
    eye(ctx, 11, -22, hurt ? 10 : 9, px * 0.8, py * 0.8, hurt && ratio < 0.5);
    // red bandana with a knot
    shape(ctx, [[-21, -34], [21, -34], [19, -44], [-19, -44]], '#e0302b', sd + 11, 1, 4, true, true);
    ctx.fillStyle = '#fff'; [-12, -3, 7, 15].forEach(function (dx, di) { ctx.beginPath(); ctx.arc(dx, -39 + (di % 2) * 2, 1.8, 0, 6.3); ctx.fill(); });
    shape(ctx, [[19, -39], [32, -46], [30, -33]], '#e0302b', sd + 12, 0.8, 3.5, true, true);
    if (ratio < 0.35) {                                                                    // cracked skull when it's going badly
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(6, -40); ctx.lineTo(1, -30); ctx.lineTo(8, -24); ctx.stroke();
    }

    // ----- damage: splintered planks, then wooden patches
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    for (i = 0; i < CRACKS.length; i++) {
      if (ratio >= CRACK_AT[i]) continue;
      ctx.beginPath(); ctx.moveTo(CRACKS[i][0][0], CRACKS[i][0][1]);
      for (k = 1; k < CRACKS[i].length; k++) ctx.lineTo(CRACKS[i][k][0], CRACKS[i][k][1]);
      ctx.stroke();
    }
    for (i = 0; i < TAPES.length; i++) {
      var tp = TAPES[i];
      if (ratio >= tp[5]) continue;
      ctx.save(); ctx.translate(tp[0], tp[1]); ctx.rotate(tp[2]);
      ctx.scale(0.72, 0.72); ctx.fillStyle = '#c98f47'; ctx.fillRect(-tp[3] / 2, -tp[4] / 2, tp[3], tp[4]);
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.strokeRect(-tp[3] / 2, -tp[4] / 2, tp[3], tp[4]);
      ctx.fillStyle = '#d6cfe0'; ctx.beginPath(); ctx.arc(-tp[3] / 2 + 6, 0, 2.2, 0, 6.3); ctx.arc(tp[3] / 2 - 6, 0, 2.2, 0, 6.3); ctx.fill();
      ctx.restore();
    }
    // ----- crow's nest with the Lookout (only when somebody holds the Radar)
    if (game.has.radar) {
      ctx.save(); ctx.translate(-36, -46);
      var lk = Math.sin(this.time * 1.7) * 0.25;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.3); ctx.fillStyle = '#a56a30'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.3); ctx.fillStyle = '#ff9fdc'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();   // head, seen from above
      ctx.save(); ctx.translate(0, 0); ctx.rotate(lk);
      ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -30); ctx.stroke();
      ctx.strokeStyle = '#e0a93a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -29); ctx.stroke();
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();

    // ----- the bow cannon (world scale so it matches the aim), swivel-mounted
    var recoil = clamp(c.cd / G.FIRE_CD, 0, 1) * 9;
    ctx.save();
    ctx.translate(ship.x, ship.y - G.BARREL_PIVOT);
    ctx.rotate(c.aim);
    var len = G.BARREL_LEN;
    ctx.translate(0, recoil);
    var BAR = [[-16, 16], [16, 16], [12, -len + 8], [-12, -len + 8]];
    shape(ctx, BAR, '#6b6890', sd + 40, 1.4, 6);
    inside(ctx, BAR, sd + 40, 1.4, function () {
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-16, -len, 9, len + 20);
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(6, -len, 10, len + 20);
      if (c.heat > 0.02) { ctx.fillStyle = 'rgba(255,70,30,' + (c.heat * 0.8).toFixed(2) + ')'; ctx.fillRect(-14, -len, 28, len + 20); }
    });
    shape(ctx, [[-22, -len - 8], [22, -len - 8], [15, -len + 12], [-15, -len + 12]], '#4a4768', sd + 41, 1, 5);
    ctx.beginPath(); ctx.ellipse(0, -len - 6, 15, 5, 0, 0, 6.3); ctx.fillStyle = INK; ctx.fill();   // dark bore: it is a gun
    [-30, -len * 0.55].forEach(function (ry) { ctx.fillStyle = '#e0a93a'; ctx.fillRect(-14, ry - 4, 28, 8); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.strokeRect(-14, ry - 4, 28, 8); });
    ctx.beginPath(); ctx.arc(0, 16, 16, 0, 6.3); ctx.fillStyle = '#6b6890'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 16, 6, 0, 6.3); ctx.fillStyle = '#e0a93a'; ctx.fill();
    ctx.restore();
    // carriage (does not rotate): a wooden block with two wheels
    shape(ctx, [[-22, -G.BARREL_PIVOT + 2], [22, -G.BARREL_PIVOT + 2], [24, -G.BARREL_PIVOT + 22], [-24, -G.BARREL_PIVOT + 22]].map(function (q) { return [ship.x + q[0], ship.y + q[1]]; }), '#8a5a2b', sd + 42, 1.2, 5);

    if (ship.hitT > 0) {
      ctx.save(); ctx.globalAlpha = clamp(ship.hitT * 1.1, 0, 0.5);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ship.x, ship.y, ship.r * 1.1, 0, 6.3); ctx.fill(); ctx.restore();
    }
  };


  // The boss: a kraken (pirate) or a big green mothership-blob (rocket). Same body, different paint.
  // Player avatars on the station tags: the same SVG as the phones, rasterised once per colour+look.
  Renderer.prototype._avatarImg = function (color, look) {
    var key = color + JSON.stringify(look), c = this._av || (this._av = {});
    if (!c[key]) {
      var img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(NS.Ui.avatar(color, look));
      c[key] = img;
    }
    return c[key].complete && c[key].naturalWidth ? c[key] : null;
  };

  Renderer.prototype._boss = function (ctx, game, boil) {
    var b = game.boss; if (!b) return;
    var rocket = NS.Theme.isRocket(), tm = this.time, r = b.r;
    var body = rocket ? '#7bd36b' : '#8a5fc8', belly = rocket ? '#b9f09a' : '#c7a6f2', dark = rocket ? '#3c8f3a' : '#5a3a93';
    var flash = b.flash > 0 && Math.floor(tm * 20) % 2 === 0;
    var rage = b.hp / b.maxhp < 0.5;
    ctx.save(); ctx.translate(b.x, b.y); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var bob = Math.sin(tm * 2.2) * 6;
    // tentacles: eight wobbly sausages hanging below the head
    var i, k;
    for (i = 0; i < 8; i++) {
      var tx = (i - 3.5) * r * 0.27, ph = tm * (rage ? 4.2 : 2.6) + i * 0.9, pts = [], L = 105 + (i % 2) * 30;
      for (k = 0; k <= 6; k++) { var u = k / 6; pts.push([tx + Math.sin(ph + u * 3.2) * 26 * u + (i - 3.5) * 14 * u, r * 0.55 + u * L]); }
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.lineWidth = 44; ctx.strokeStyle = INK; ctx.stroke();
      ctx.lineWidth = 30; ctx.strokeStyle = flash ? '#fff' : (i % 2 ? body : dark); ctx.stroke();
      for (k = 1; k < 6; k += 2) { ctx.beginPath(); ctx.arc(pts[k][0], pts[k][1] + 4, 5, 0, 6.3); ctx.fillStyle = belly; ctx.fill(); }
    }
    // head
    var hp = [], n = 14;
    for (i = 0; i < n; i++) { var a = i / n * Math.PI * 2; hp.push([Math.cos(a) * r * 1.05, Math.sin(a) * r * (a > 0.2 && a < 2.9 ? 0.86 : 1.12) + bob]); }
    shape(ctx, hp, flash ? '#ffffff' : body, 77, 4, 8);
    inside(ctx, hp, 77, 4, function () {
      ctx.fillStyle = belly; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(0, r * 0.55 + bob, r * 0.9, r * 0.4, 0, 0, 6.3); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = dark; for (var q = 0; q < 7; q++) { ctx.beginPath(); ctx.arc(-r * 0.7 + q * r * 0.23, -r * 0.7 + ((q * 37) % 5) * 12 + bob, 9 + (q % 3) * 3, 0, 6.3); ctx.fill(); }
    });
    // face
    var ex = r * 0.38, ey = -r * 0.12 + bob, sx = game.ship.x - b.x, sy = game.ship.y - b.y, dd = Math.hypot(sx, sy) || 1;
    eye(ctx, -ex, ey, 34, sx / dd * 11, sy / dd * 11, false);
    eye(ctx, ex, ey, 34, sx / dd * 11, sy / dd * 11, false);
    ctx.lineWidth = 11; ctx.strokeStyle = INK;
    var br = rage ? 22 : 10;
    ctx.beginPath(); ctx.moveTo(-ex - 42, ey - 50 - br); ctx.lineTo(-ex + 38, ey - 38 + br); ctx.moveTo(ex + 42, ey - 50 - br); ctx.lineTo(ex - 38, ey - 38 + br); ctx.stroke();
    ctx.beginPath();   // mouth: a jagged grin, wider when angry
    var my = r * 0.38 + bob, mw = r * (rage ? 0.5 : 0.36);
    ctx.moveTo(-mw, my); for (i = 1; i <= 6; i++) ctx.lineTo(-mw + i * mw / 3, my + (i % 2 ? 22 : -4));
    ctx.fillStyle = '#2b0f2e'; ctx.fill(); ctx.stroke();
    ctx.restore();
  };

  Renderer.prototype._bossBar = function (ctx, game) {
    var b = game.boss, f = clamp(b.hp / b.maxhp, 0, 1);
    card(ctx, 650, 22, 300, 118, '#d9a35f', 13);
    txt(ctx, t('hudBoss'), 800, 48, 30, 'center', CREAM, INK);
    slot(ctx, 672, 72, 256, 44);
    ctx.fillStyle = f < 0.5 ? '#ff4a3d' : '#b78bff'; ctx.fillRect(677, 77, 246 * f, 34);
    if (b.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(677, 77, 246 * f, 34); }
    txt(ctx, b.hp + ' / ' + b.maxhp, 800, 94, 26, 'center', CREAM, INK);
  };

  // Event banner: a taped-up sheet of paper under the HUD.
  Renderer.prototype._banner = function (ctx, view) {
    var bn = view.banner; if (!bn) return;
    var age = (performance.now() - bn.born) / 1000, left = view.bannerT;
    var slide = clamp(Math.min(age * 4, left * 4), 0, 1), y = 168 + (1 - slide) * -120;
    var col = bn.kind === 'hqbad' || bn.kind === 'cut' || bn.kind === 'boss' ? '#ff8f86' : bn.kind === 'hqgood' ? '#9be7a8' : '#ffe27a';
    var size = fitText(ctx, bn.text, 1180, 52);
    ctx.save(); ctx.globalAlpha = slide; ctx.translate(G.W / 2, y + 40); ctx.rotate(Math.sin(this.time * 2) * 0.012);
    var w = 1240, h = 96;
    ctx.fillStyle = col; ctx.shadowColor = 'rgba(7,4,24,.5)'; ctx.shadowOffsetX = 5 * SHK; ctx.shadowOffsetY = 7 * SHK;
    ctx.fillRect(-w / 2, -h / 2, w, h); ctx.shadowColor = 'transparent';
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.strokeRect(-w / 2, -h / 2, w, h);
    txt(ctx, bn.text, 0, 3, size, 'center', INK);
    ctx.restore();
  };

  Renderer.prototype._powerCut = function (ctx, game) {
    if (!(game.cut > 0)) return;
    var flick = 0.62 + 0.18 * Math.sin(this.time * 31) * Math.sin(this.time * 7.3);
    ctx.fillStyle = 'rgba(4,3,16,' + flick + ')'; ctx.fillRect(0, 0, G.W, G.H);
    if (Math.floor(this.time * 3) % 2 === 0) txt(ctx, t('hudNoPower'), G.W / 2, G.H / 2 + 40, 110, 'center', '#ff8f86', INK);
  };

  function isLight(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return false;
    return (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) > 150;
  }
  var STC = { steering: '#46b8ff', shields: '#2fe0c0', cannon: '#ff7a59', engine: '#ffcf3f', repair: '#b88bff', radar: '#ff7fd0' };
  var CREAM = '#fff3d6';

  Renderer.prototype._cells = function (ctx, x, y, w, h, frac, col) {   // chunky battery-style bar
    slot(ctx, x, y, w, h);
    var n = 10, gap = 4, cw = (w - 8 - gap * (n - 1)) / n, i;
    for (i = 0; i < n; i++) {
      var f = clamp(frac * n - i, 0, 1), cx = x + 4 + i * (cw + gap);
      ctx.fillStyle = 'rgba(255,243,214,.12)'; ctx.fillRect(cx, y + 4, cw, h - 8);
      if (f > 0) { ctx.fillStyle = col; ctx.fillRect(cx, y + 4, cw * f, h - 8); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(cx, y + 4, cw * f, (h - 8) * 0.3); }
    }
  };

  Renderer.prototype._hud = function (ctx, game, view) {
    var ship = game.ship, ratio = ship.hull / ship.maxHull, i;
    ctx.lineJoin = 'round';
    // hull
    card(ctx, 30, 22, 560, 100, '#d9a35f', 11);
    txt(ctx, t('hudHull'), 52, 50, 34, 'left', CREAM, INK);
    txt(ctx, Math.round(ship.hull) + '%', 568, 50, 34, 'right', CREAM, INK);
    var col = ratio > 0.6 ? '#3ddc84' : ratio > 0.3 ? '#ffcf3f' : '#ff4a3d';
    if (ratio < 0.3 && Math.floor(this.time * 4) % 2) col = '#ff8f86';
    this._cells(ctx, 50, 72, 520, 34, ratio, col);
    // wave + timer
    var left = Math.max(0, Math.ceil(game.duration - game.t)), frac = clamp(1 - game.t / game.duration, 0, 1);
    if (game.boss) { this._bossBar(ctx, game); } else {
    card(ctx, 650, 22, 300, 118, '#d9a35f', 13);
    txt(ctx, t('hudWave', { n: game.wave, max: game.waves }), 800, 48, 30, 'center', CREAM, INK);
    txt(ctx, '0:' + (left < 10 ? '0' : '') + left, 800, 92, 62, 'center', left <= 5 ? '#ff8f86' : CREAM, INK);
    slot(ctx, 672, 120, 256, 12);
    ctx.fillStyle = left <= 5 ? '#ff4a3d' : '#ffcf3f'; ctx.fillRect(675, 123, 250 * frac, 6);
    }
    // score
    card(ctx, 1010, 22, 560, 100, '#d9a35f', 14);
    txt(ctx, t('hudScore'), 1034, 52, 32, 'left', CREAM, INK);
    var bump = 1 + (this.scoreBump || 0) * 0.28;
    ctx.save(); ctx.translate(1546, 74); ctx.scale(bump, bump);
    txt(ctx, String(game.score), 0, 0, 68, 'right', this.scoreBump > 0.3 ? '#ffe27a' : CREAM, INK);
    ctx.restore();

    // power (only when there is an Engine to make it)
    if (game.has.engine) {
      var pw = game.power / G.POWER_MAX, low = pw < 0.2, blink2 = Math.floor(this.time * 4) % 2 === 0;
      card(ctx, 30, 132, 560, 62, '#d9a35f', 15);
      glyph(ctx, 'engine', 62, 164, 26); ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.restore();
      txt(ctx, t('hudPower'), 90, 163, 28, 'left', low && blink2 ? '#ff8f86' : CREAM, INK);
      this._cells(ctx, 250, 146, 322, 34, pw, low ? '#ff4a3d' : '#ffcf3f');
    }

    // who holds what: one tag per station, in the station's colour, with the player's colour as its body
    var holders = view.holders || [], blink = Math.floor(this.time * 3) % 2 === 0;
    var k = Math.max(1, holders.length), gap = 14, pw2 = Math.min(470, (G.W - 60 - gap * (k - 1)) / k);
    var total = pw2 * k + gap * (k - 1), x0 = G.W / 2 - total / 2;
    for (i = 0; i < holders.length; i++) {
      var h = holders[i], x = x0 + i * (pw2 + gap), y = G.H - 88;
      if (h.station === 'cannon') {
        var heat = game.cannon.heat, locked = game.cannon.locked;
        slot(ctx, x, y - 34, pw2, 24);
        if (heat > 0) { ctx.fillStyle = locked ? (blink ? '#ff2b2b' : '#ff7a2b') : heat > 0.7 ? '#ff7a2b' : '#ffcf3f'; ctx.fillRect(x + 5, y - 29, (pw2 - 10) * heat, 14); }
        if (locked) txt(ctx, t('overheated'), x + pw2 / 2, y - 22, 24, 'center', '#fff', INK);
      }
      card(ctx, x, y, pw2, 70, h.color || '#d9a35f', 21 + i);
      var avw = h.color && h.looks && h.looks[0] ? this._avatarImg(h.color, h.looks[0]) : null;
      if (avw) ctx.drawImage(avw, x + pw2 - 70, y - 22, 64, 64);
      // badge
      ctx.beginPath(); ctx.arc(x + 38, y + 35, 27, 0, 6.3); ctx.fillStyle = STC[h.station] || CREAM; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      glyph(ctx, h.station, x + 38, y + 35, 26);
      var lit = isLight(h.color);
      txt(ctx, t('st_' + h.station), x + 76, y + 20, 22, 'left', lit ? INK : CREAM, lit ? null : INK);
      var size = fitText(ctx, h.label, pw2 - 160, 34);
      txt(ctx, h.label, x + 76, y + 49, size, 'left', lit ? INK : CREAM, lit ? null : INK);
      if (h.auto) {
        ctx.save(); ctx.translate(x + pw2 - 96, y - 6); ctx.rotate(-0.08);
        ctx.fillStyle = blink ? '#ffcf3f' : '#fff3d6'; ctx.fillRect(-90, -17, 180, 34);
        ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(-90, -17, 180, 34);
        txt(ctx, t('autopilot'), 0, 1, 22, 'center', '#e0302b');
        ctx.restore();
      }
    }
  };

  Renderer.prototype.draw = function (game, view, dt) {
    this.update(game, dt);
    var ctx = this.ctx, i;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0920'; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    SHK = this.sc * this.dpr;
    ctx.setTransform(this.sc * this.dpr, 0, 0, this.sc * this.dpr, this.ox * this.dpr, this.oy * this.dpr);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, G.W, G.H); ctx.clip();
    (NS.Theme.isRocket() ? this._bgRocket(ctx) : this._seaBg(ctx));

    ctx.save();
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    var boil = Math.floor(this.time * 5) % 3;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (game.has.radar) this._columns(ctx);
    for (i = 0; i < game.asteroids.length; i++) {
      var ast = game.asteroids[i];
      if (ast.ghost) {   // invisible until the last moment: only the Radar phone can see them coming
        var near = game.ship.y - ast.y;
        if (near > G.GHOST_REVEAL) continue;
        ctx.save(); ctx.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(this.time * 18)); this._rock(ctx, ast, boil, game.ship); ctx.restore();
        continue;
      }
      this._rock(ctx, ast, boil, game.ship);
    }
    if (game.boss) this._boss(ctx, game, boil);
    for (i = 0; i < game.drones.length; i++) this._enemy(ctx, game.drones[i], boil, game.ship);
    for (i = 0; i < this.debris.length; i++) {
      var d = this.debris[i];
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot);
      shape(ctx, d.pts, d.fill, d.seed, 2, 6); ctx.restore();
    }
    (NS.Theme.isRocket() ? this._shipRocket(ctx, game) : this._shipPirate(ctx, game));
    this._shield(ctx, game);
    for (i = 0; i < game.bolts.length; i++) this._ball(ctx, game.bolts[i]);
    for (i = 0; i < game.bullets.length; i++) {
      var b = game.bullets[i];
      if (!NS.Theme.isRocket()) { this._cannonball(ctx, b); continue; }
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vx, -b.vy));
      var tg = ctx.createLinearGradient(0, 0, 0, 70); tg.addColorStop(0, 'rgba(255,207,63,.7)'); tg.addColorStop(1, 'rgba(255,207,63,0)');
      ctx.fillStyle = tg; ctx.fillRect(-6, 14, 12, 70);
      ctx.shadowColor = 'rgba(255,207,63,.9)'; ctx.shadowBlur = 20 * SHK;
      shape(ctx, [[-8, -22], [8, -22], [8, 18], [-8, 18]], '#fff3d6', b.id, 1.2, 4, true, true);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#ffcf3f'; ctx.fillRect(-4, -18, 8, 20);
      ctx.restore();
    }
    for (i = 0; i < this.parts.length; i++) {
      var p = this.parts[i], f = p.life / p.max;
      if (p.k === 'conf') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, f * 2);
        ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      } else {
        ctx.save(); ctx.globalAlpha = f * 0.8;
        blob(ctx, p.x, p.y, p.r * (2.2 - f), p.k === 'fire' ? (f > 0.5 ? '#ffe14d' : '#ff7a2b') : '#6d6f7c', Math.floor(p.x), 2, 3.5);
        ctx.restore();
      }
    }
    for (i = 0; i < this.pops.length; i++) {
      var q = this.pops[i], pf = q.life / q.max, sc = pf > 0.8 ? 0.6 + (1 - pf) / 0.2 * 0.6 : 1.2 - (0.8 - pf) * 0.3;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.scale(sc, sc); ctx.globalAlpha = Math.min(1, pf * 3);
      txt(ctx, q.text, 0, 0, q.size, 'center', q.c, INK);
      ctx.restore();
    }
    ctx.restore(); // shake

    var vg = ctx.createRadialGradient(G.W / 2, G.H / 2, G.H * 0.55, G.W / 2, G.H / 2, G.W * 0.62);   // soft vignette
    vg.addColorStop(0, 'rgba(8,5,26,0)'); vg.addColorStop(1, 'rgba(8,5,26,.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, G.W, G.H);
    this._powerCut(ctx, game);
    this._hud(ctx, game, view || {});
    this._banner(ctx, view || {});
    ctx.restore(); // clip
  };

  NS.Renderer = Renderer;
  if (typeof module !== 'undefined') module.exports = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
