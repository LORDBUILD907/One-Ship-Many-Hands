/* game.js - the authoritative simulation. No DOM, no network: the host page feeds it
 * inputs and reads state. Unit-tested in test-game.js.
 *
 * Stations present depend on the crew size (see roles.js). A feature only exists when its
 * station does: no Shields = no enemy drones; no Engine = unlimited power; no Radar = no ghost rocks.
 */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});
  var G = NS.Config.GAME;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function wrapPi(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }

  function Game(opts) {
    opts = opts || {};
    this.players = clamp(opts.players || 2, 1, 6);
    this.stations = (opts.stations || ['steering', 'cannon']).slice();
    this.has = {};
    for (var i = 0; i < this.stations.length; i++) this.has[this.stations[i]] = true;
    this.wave = opts.wave || 1;
    this.waves = opts.waves || G.WAVES;
    this.rng = opts.rng || Math.random;
    this.duration = G.WAVE_SECONDS;
    this.t = 0;
    this.ship = { x: G.W / 2, y: G.SHIP_Y, tx: G.W / 2, r: G.SHIP_R, vx: 0, hull: G.HULL, maxHull: G.HULL, hitT: 0 };
    this.cannon = { aim: 0, target: 0, heat: 0, locked: false, cd: 0 };
    this.shield = { angle: 0, target: 0 };
    this.power = this.has.engine ? G.START_POWER : G.POWER_MAX;
    this.pumpSide = -1; this.lastPump = -9;
    this.lastRepair = -9;
    this.asteroids = [];
    this.bullets = [];
    this.drones = [];
    this.bolts = [];
    this.nextId = 1;
    this.spawnAcc = -0.5;            // a short calm before the first rock
    this.droneAcc = 0; this.ghostAcc = 0;
    this.score = 0;
    this.stats = { destroyed: 0, hits: 0, shots: 0, blocked: 0, drones: 0, repaired: 0 };
    this.over = null;                // null | 'win' | 'lose'
    this.between = false;            // true while waiting for the host to start the next wave
    this.events = [];                // drained by the host every frame (sounds, particles)
    this.auto = {};
    for (i = 0; i < this.stations.length; i++) this.auto[this.stations[i]] = false;
    this._steerT = 0; this._fireT = 1; this._shieldT = 0;
    this.cut = 0;                    // seconds of power cut left (event)
    this.boss = null;
    if (this.wave >= this.waves) this._startBoss();
  }

  Game.prototype.emit = function (type, data) {
    data = data || {};
    data.type = type;
    this.events.push(data);
    if (this.events.length > 300) this.events.shift();
  };

  /* ------------------------------------------------------------ difficulty */
  // More players = more stations to keep busy = more trouble (and more shouting).
  // (5+ players also have Repair on board, so they get extra trouble to compensate; 6 also get ghost rocks)
  Game.prototype._crewF = function () { return 0.85 + 0.07 * this.players + (this.players === 5 ? 0.25 : this.players >= 6 ? 0.05 : 0); };
  Game.prototype.spawnRate = function () { return this._crewF() * (1 + 0.08 * (this.wave - 1)) * (this.boss ? 0.45 : 1); };
  Game.prototype.droneRate = function () { return this._crewF() / Math.max(5, 12 - (this.wave - 1)); };
  Game.prototype.maxDrones = function () { return Math.min(4, 1 + Math.floor(this.wave / 3)); };
  Game.prototype.ghostRate = function () { return 0.06 + 0.015 * (this.wave - 1); };
  Game.prototype.shieldUp = function () { return !this.has.engine || this.power > 0; };

  /* ------------------------------------------------------------ inputs */
  Game.prototype.setSteer = function (x01) { this.ship.tx = clamp(x01, 0, 1) * G.W; };
  Game.prototype.setAim = function (a) { this.cannon.target = clamp(a, -G.AIM_MAX, G.AIM_MAX); };
  Game.prototype.setShield = function (a) { this.shield.target = wrapPi(a); };

  // Returns true if a bullet left the barrel.
  Game.prototype.fire = function (a) {
    var c = this.cannon, s = this.ship;
    if (this.over || this.between) return false;
    if (a != null) { c.target = c.aim = clamp(a, -G.AIM_MAX, G.AIM_MAX); }
    if (c.locked) { this.emit('jam', {}); return false; }
    if (c.cd > 0) return false;
    if (this.has.engine && this.power < G.POWER_PER_SHOT) { this.emit('nopower', {}); return false; }
    if (this.has.engine) this.power -= G.POWER_PER_SHOT;
    var sn = Math.sin(c.aim), cs = Math.cos(c.aim);
    var x = s.x + sn * G.BARREL_LEN, y = s.y - G.BARREL_PIVOT - cs * G.BARREL_LEN;
    this.bullets.push({ id: this.nextId++, x: x, y: y, vx: sn * G.BULLET_SPEED, vy: -cs * G.BULLET_SPEED, life: G.BULLET_LIFE });
    c.cd = G.FIRE_CD;
    c.heat += G.HEAT_PER_SHOT;
    this.stats.shots++;
    this.emit('shot', { x: x, y: y, a: c.aim });
    if (c.heat >= 1) {
      c.heat = 1; c.locked = true;
      this.emit('overheat', { x: s.x, y: s.y });
    }
    return true;
  };

  // Engine: alternating sides pump best. Returns the power gained.
  Game.prototype.pump = function (side) {
    if (!this.has.engine || this.over || this.between || this.cut > 0) return 0;
    if (this.t - this.lastPump < G.PUMP_GAP) return 0;
    var gain = side !== this.pumpSide ? G.PUMP_GOOD : G.PUMP_BAD;
    this.pumpSide = side; this.lastPump = this.t;
    this.power = Math.min(G.POWER_MAX, this.power + gain);
    this.emit('pump', { good: gain === G.PUMP_GOOD });
    return gain;
  };

  // Repair minigame result: 0 = failed, 1 = partial, 2 = perfect.
  Game.prototype.repair = function (q) {
    if (!this.has.repair || this.over || this.between) return 0;
    if (this.t - this.lastRepair < G.REPAIR_GAP) return 0;
    this.lastRepair = this.t;
    var heal = q === 2 ? G.REPAIR_PERFECT : q === 1 ? G.REPAIR_PARTIAL : 0;
    var s = this.ship, before = s.hull;
    s.hull = Math.min(s.maxHull, s.hull + heal);
    this.stats.repaired += s.hull - before;
    this.emit('repair', { q: q, healed: s.hull - before });
    return s.hull - before;
  };

  // Hidden rocks, for the Radar phone only. Normalised to 0..1.
  Game.prototype.radarBlips = function () {
    var out = [];
    for (var i = 0; i < this.asteroids.length; i++) {
      var a = this.asteroids[i];
      if (a.ghost && a.y > -a.r) out.push([Math.round(a.x / G.W * 1000) / 1000, Math.round(a.y / G.H * 1000) / 1000, Math.round(a.r / G.W * 1000) / 1000]);
    }
    return out;
  };

  // Debug helpers.
  Game.prototype.hurt = function (n) {
    if (this.over) return;
    var s = this.ship;
    s.hull = Math.max(0, s.hull - n);
    s.hitT = 0.5;
    this.emit('hit', { x: s.x, y: s.y - 30, dmg: n, big: true });
    if (s.hull <= 0) { this.over = 'lose'; this.emit('lose', {}); }
  };
  Game.prototype.winNow = function () { if (this.boss) this.boss.hp = 0; else this.t = this.duration; };

  /* ------------------------------------------------------------ events and the boss */
  // Event: the power goes out. Returns false when there is nothing to cut.
  Game.prototype.cutPower = function (sec) {
    if (!this.has.engine || this.over || this.between) return false;
    this.cut = sec; this.power = 0;
    this.emit('powercut', { sec: sec });
    return true;
  };

  Game.prototype._startBoss = function () {
    var hp = G.BOSS_HP_BASE + G.BOSS_HP_PER * this.players;
    this.boss = { x: G.W / 2, y: -220, r: G.BOSS_R, hp: hp, maxhp: hp, t: 0, enter: true, boltT: 2.5, rockT: 4, flash: 0, seed: 77 };
    this.emit('bossstart', {});
  };

  Game.prototype._updateBoss = function (dt) {
    var b = this.boss, s = this.ship, i, j;
    b.t += dt; b.flash = Math.max(0, b.flash - dt);
    if (b.hp <= 0) { this._bossDown(); return; }
    var frac = b.hp / b.maxhp;
    if (b.enter) {
      b.y = -220 + (G.BOSS_Y + 220) * Math.min(1, b.t / G.BOSS_ENTER);
      if (b.t >= G.BOSS_ENTER) b.enter = false;
      return;
    }
    b.ph = (b.ph || 0) + dt * G.BOSS_SPEED * (frac < 0.5 ? 1.4 : 1);   // accumulated phase: no jump when it speeds up
    b.x = G.W / 2 + Math.sin(b.ph) * G.BOSS_SWAY;
    b.y = G.BOSS_Y + Math.sin(b.t * 1.1) * 18;
    b.boltT -= dt; b.rockT -= dt;
    if (b.boltT <= 0) {
      b.boltT = G.BOSS_BOLT_EVERY * (frac < 0.5 ? 0.7 : 1) * (0.9 + this.rng() * 0.3);
      var n = frac < 0.5 ? 5 : 3, base = Math.atan2(s.x - b.x, s.y - (b.y + 60));   // 0 = straight down
      for (i = 0; i < n; i++) {
        var a = base + (i - (n - 1) / 2) * 0.3;
        this.bolts.push({ id: this.nextId++, x: b.x, y: b.y + 70, vx: Math.sin(a) * G.BOLT_SPEED, vy: Math.cos(a) * G.BOLT_SPEED });
      }
      b.flash = 0.25;
      this.emit('bolt', { x: b.x, y: b.y });
    }
    if (b.rockT <= 0) {
      b.rockT = G.BOSS_ROCK_EVERY * (frac < 0.5 ? 0.7 : 1);
      this._spawn(false, b.x - 90, true); this._spawn(false, b.x + 90, true);
    }
    for (j = this.bullets.length - 1; j >= 0; j--) {
      var bl = this.bullets[j], dx = bl.x - b.x, dy = bl.y - b.y, rr = b.r + G.BULLET_R;
      if (dx * dx + dy * dy <= rr * rr) {
        this.bullets.splice(j, 1);
        b.hp--; b.flash = 0.18; this.score += 2;
        if (b.hp <= 0) { this._bossDown(); return; }
        this.emit('bosshit', { x: bl.x, y: bl.y });
      }
    }
  };

  Game.prototype._bossDown = function () {
    var b = this.boss;
    b.hp = 0;
    this.score += G.BOSS_SCORE + Math.round(this.ship.hull) * 5;
    this.emit('bossdead', { x: b.x, y: b.y });
    this.over = 'win';
    this.emit('win', {});
  };

  Game.prototype.nextWave = function () {
    this.wave++;
    this.t = 0;
    this.between = false;
    this.asteroids = []; this.bolts = []; this.bullets = []; this.drones = [];
    this.cannon.heat = 0; this.cannon.locked = false; this.cannon.cd = 0;
    this.spawnAcc = -0.5; this.droneAcc = -0.4; this.ghostAcc = 0;
    this._steerT = 0;
    this.cut = 0; this.boss = null;
    this.lastPump = -9; this.lastRepair = -9;   // these are timestamps on the per-wave clock
    if (this.wave >= this.waves) this._startBoss();
    this.emit('wavestart', { wave: this.wave, boss: !!this.boss });
  };

  /* ------------------------------------------------------------ things that move */
  Game.prototype._spawn = function (ghost, atX, forceBig) {
    var rng = this.rng, s = this.ship;
    var big = !ghost && (forceBig || rng() < 0.35);
    var r = ghost ? 38 + rng() * 18 : (big ? 62 + rng() * 22 : 32 + rng() * 22);
    var x = atX != null ? clamp(atX, r, G.W - r) : r + rng() * (G.W - 2 * r);
    var y = (this.boss && atX != null) ? this.boss.y + 70 : -r - 10;   // the boss throws its own rocks
    var speedF = 1 + 0.05 * (this.wave - 1);
    var vy = (170 + rng() * 140) * speedF * (big ? 0.85 : 1);
    var vx;
    if (rng() < (ghost ? 0.75 : 0.3)) {      // aimed at where the ship is right now
      var tt = (s.y - y) / vy;
      vx = clamp((s.x - x) / tt, -280, 280);
    } else {
      vx = (rng() - 0.5) * 120;
    }
    var hp = big ? 3 : 1;
    this.asteroids.push({
      id: this.nextId++, x: x, y: y, vx: vx, vy: vy, r: r, hp: hp, maxhp: hp,
      rot: rng() * 6.28, vr: (rng() - 0.5) * 2, seed: Math.floor(rng() * 1e9), eyes: !ghost && rng() < 0.3, ghost: !!ghost
    });
  };

  Game.prototype._spawnDrone = function () {
    var rng = this.rng, top = rng() < 0.6, d;
    if (top) d = { x: 150 + rng() * (G.W - 300), y: 95, vx: (rng() - 0.5) * 120, vy: 0 };
    else { var left = rng() < 0.5; d = { x: left ? 70 : G.W - 70, y: 230 + rng() * 330, vx: 0, vy: (rng() - 0.5) * 60 }; }
    d.id = this.nextId++; d.hp = G.DRONE_HP; d.maxhp = G.DRONE_HP; d.life = G.DRONE_LIFE; d.fireT = 1.2 + rng() * 0.8; d.flash = 0;
    this.drones.push(d);
    this.emit('drone', { x: d.x, y: d.y });
  };

  Game.prototype._fireBolt = function (d) {
    var s = this.ship, dx = s.x - d.x, dy = s.y - d.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
    this.bolts.push({ id: this.nextId++, x: d.x, y: d.y + 20, vx: dx / len * G.BOLT_SPEED, vy: dy / len * G.BOLT_SPEED });
    d.flash = 0.25;
    this.emit('bolt', { x: d.x, y: d.y });
  };

  /* ------------------------------------------------------------ autopilot (weak on purpose) */
  // Best x to be at, looking at the rocks about to cross the ship's line.
  // `skip(a)` lets a caller ignore some rocks (e.g. ghosts nobody called out).
  Game.prototype.bestDodgeX = function (look, skip) {
    look = look || 2.4;
    var s = this.ship, best = s.x, bestScore = -Infinity;
    for (var cand = s.r; cand <= G.W - s.r; cand += 40) {
      var danger = 0;
      for (var i = 0; i < this.asteroids.length; i++) {
        var a = this.asteroids[i];
        if (skip && skip(a)) continue;
        var ty = (s.y - a.y) / a.vy;
        if (ty < -0.25 || ty > look) continue;
        var px = a.x + a.vx * Math.max(ty, 0);
        var gap = Math.abs(px - cand) - (a.r * 0.9 + s.r * 0.85);
        if (gap < 0) danger += (3 - Math.max(ty, 0)) * (40 - gap);
        else if (gap < 70) danger += (70 - gap) * 0.3 / (1 + Math.max(ty, 0));
      }
      var sc = -danger - Math.abs(cand - s.x) * 0.04;
      if (sc > bestScore) { bestScore = sc; best = cand; }
    }
    return best;
  };

  // Angle (0 = straight up, + = right) from the ship to the nearest incoming bolt, or null.
  Game.prototype.nearestBoltAngle = function () {
    var s = this.ship, best = null, bd = Infinity;
    for (var i = 0; i < this.bolts.length; i++) {
      var b = this.bolts[i], dx = b.x - s.x, dy = b.y - s.y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = Math.atan2(dx, -dy); }
    }
    return best;
  };

  Game.prototype._autoSteer = function (dt) {
    this._steerT -= dt;
    if (this._steerT > 0) return;
    this._steerT = 0.8 + this.rng() * 0.6;   // slow reactions
    // short-sighted, and never quite where it meant to be
    var x = this.bestDodgeX(1.1) + (this.rng() - 0.5) * 220;
    this.ship.tx = clamp(x, this.ship.r, G.W - this.ship.r);
  };

  Game.prototype._autoFire = function (dt) {
    this._fireT -= dt;
    if (this._fireT > 0) return;
    this._fireT = G.AUTO_FIRE_EVERY * (0.8 + this.rng() * 0.5);
    var s = this.ship, tgt = null;
    for (var i = 0; i < this.asteroids.length; i++) {
      var a = this.asteroids[i];
      if (a.y > -20 && a.y < s.y - 40 && (!tgt || a.y > tgt.y)) tgt = a;
    }
    if (!tgt && this.boss && !this.boss.enter) tgt = this.boss;
    if (!tgt) return;
    var ang = Math.atan2(tgt.x - s.x, s.y - tgt.y) + (this.rng() - 0.5) * 0.5;  // sloppy aim
    this.fire(clamp(ang, -G.AIM_MAX, G.AIM_MAX));
  };

  Game.prototype._autoShield = function (dt) {
    this._shieldT -= dt;
    if (this._shieldT > 0) return;
    this._shieldT = 0.5 + this.rng() * 0.5;
    var a = this.nearestBoltAngle();
    if (a != null) this.shield.target = wrapPi(a + (this.rng() - 0.5) * 0.7);
  };

  /* ------------------------------------------------------------ step */
  Game.prototype.update = function (dt) {
    if (this.over || this.between) return;
    var s = this.ship, c = this.cannon, sh = this.shield, i, j;
    this.t += dt;
    s.hitT = Math.max(0, s.hitT - dt);

    // spawning
    this.spawnAcc += this.spawnRate() * dt;
    while (this.spawnAcc >= 1) { this.spawnAcc -= 1; this._spawn(false); }
    if (this.has.shields && this.wave >= 2) {
      this.droneAcc += this.droneRate() * dt;
      if (this.droneAcc >= 1) {
        if (this.drones.length < this.maxDrones()) { this.droneAcc -= 1; this._spawnDrone(); } else this.droneAcc = 1;
      }
    }
    if (this.has.radar && this.wave >= 2) {
      this.ghostAcc += this.ghostRate() * dt;
      while (this.ghostAcc >= 1) { this.ghostAcc -= 1; this._spawn(true); }
    }

    // ship
    if (this.auto.steering) this._autoSteer(dt);
    var sp = G.SHIP_SPEED * (this.auto.steering ? G.AUTO_STEER_SPEED : 1);
    var v = clamp((s.tx - s.x) * 9, -sp, sp);
    s.x = clamp(s.x + v * dt, s.r, G.W - s.r);
    s.vx = v;

    // power and repair by autopilot
    if (this.auto.engine) this.power = Math.min(G.POWER_MAX, this.power + G.AUTO_POWER * dt);
    if (this.auto.repair && s.hull < s.maxHull) s.hull = Math.min(s.maxHull, s.hull + G.AUTO_REPAIR * dt);
    if (this.has.engine && this.has.shields && this.power > 0) this.power = Math.max(0, this.power - G.POWER_IDLE_SHIELD * dt);
    if (this.cut > 0) { this.cut -= dt; this.power = 0; if (this.cut <= 0) { this.cut = 0; this.emit('powerback', {}); } }

    // shield
    if (this.auto.shields) this._autoShield(dt);
    var sd = wrapPi(sh.target - sh.angle), sm = G.SHIELD_SLEW * (this.auto.shields ? G.AUTO_SHIELD_SPEED : 1) * dt;
    sh.angle = wrapPi(sh.angle + clamp(sd, -sm, sm));

    // cannon
    if (this.auto.cannon) this._autoFire(dt);
    var d = c.target - c.aim, mx = G.AIM_SLEW * dt;
    c.aim += Math.abs(d) <= mx ? d : mx * (d < 0 ? -1 : 1);
    c.cd = Math.max(0, c.cd - dt);
    c.heat = Math.max(0, c.heat - G.HEAT_DECAY * dt);
    if (c.locked && c.heat <= G.HEAT_UNLOCK) { c.locked = false; this.emit('cool', {}); }

    // bullets
    for (i = this.bullets.length - 1; i >= 0; i--) {
      var b = this.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.y < -60 || b.x < -60 || b.x > G.W + 60) this.bullets.splice(i, 1);
    }

    // drones: drift, shoot at the ship, get shot
    for (i = this.drones.length - 1; i >= 0; i--) {
      var dr = this.drones[i], gone = false;
      dr.x = clamp(dr.x + dr.vx * dt, 60, G.W - 60);
      dr.y = clamp(dr.y + dr.vy * dt, 80, 600);
      dr.life -= dt; dr.flash = Math.max(0, dr.flash - dt);
      dr.fireT -= dt;
      if (dr.fireT <= 0) {
        this._fireBolt(dr);
        dr.fireT = Math.max(1.4, 2.8 - 0.18 * (this.wave - 1)) * (0.9 + this.rng() * 0.3);
      }
      for (j = this.bullets.length - 1; j >= 0; j--) {
        var bd = this.bullets[j], ddx = bd.x - dr.x, ddy = bd.y - dr.y, rr = 52 + G.BULLET_R;
        if (ddx * ddx + ddy * ddy <= rr * rr) {
          this.bullets.splice(j, 1);
          dr.hp--;
          if (dr.hp <= 0) {
            gone = true; this.stats.drones++; this.score += 30;
            this.emit('boom', { x: dr.x, y: dr.y, r: 52, big: true, drone: true });
          } else this.emit('bonk', { x: dr.x, y: dr.y });
          break;
        }
      }
      if (gone || dr.life <= 0) this.drones.splice(i, 1);
    }

    // enemy bolts: blocked by the shield (if it faces them and has power) or they hit the ship
    for (i = this.bolts.length - 1; i >= 0; i--) {
      var bo = this.bolts[i];
      bo.x += bo.vx * dt; bo.y += bo.vy * dt;
      var bx = bo.x - s.x, by = bo.y - s.y, dist = Math.sqrt(bx * bx + by * by);
      if (dist <= G.SHIELD_R && this.shieldUp()) {
        var ang = Math.atan2(bx, -by);
        if (Math.abs(wrapPi(ang - sh.angle)) <= G.SHIELD_HALF) {
          this.bolts.splice(i, 1);
          this.stats.blocked++;
          this.score += 5;
          if (this.has.engine) this.power = Math.max(0, this.power - G.POWER_PER_BLOCK);
          this.emit('block', { x: bo.x, y: bo.y, a: ang });
          continue;
        }
      }
      if (dist <= s.r * 0.85 + G.BOLT_R) {
        this.bolts.splice(i, 1);
        s.hull = Math.max(0, s.hull - G.BOLT_DMG);
        s.hitT = 0.5;
        this.stats.hits++;
        this.emit('hit', { x: bo.x, y: bo.y, dmg: G.BOLT_DMG, big: false, bolt: true });
        continue;
      }
      if (bo.x < -80 || bo.x > G.W + 80 || bo.y < -80 || bo.y > G.H + 80) this.bolts.splice(i, 1);
    }

    if (this.boss) { this._updateBoss(dt); if (this.over) return; }

    // rocks: move, get shot, hit the ship
    for (i = this.asteroids.length - 1; i >= 0; i--) {
      var a = this.asteroids[i];
      a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.vr * dt;
      var dead = false;

      for (j = this.bullets.length - 1; j >= 0; j--) {
        var bl = this.bullets[j];
        var dx = bl.x - a.x, dy = bl.y - a.y, rr2 = a.r + G.BULLET_R;
        if (dx * dx + dy * dy <= rr2 * rr2) {
          this.bullets.splice(j, 1);
          a.hp--;
          if (a.hp <= 0) {
            dead = true;
            this.stats.destroyed++;
            this.score += a.maxhp >= 3 ? 25 : 10;
            this.emit('boom', { x: a.x, y: a.y, r: a.r, big: a.maxhp >= 3 });
          } else {
            this.emit('bonk', { x: a.x, y: a.y });
          }
          break;
        }
      }

      if (!dead) {
        var sx = a.x - s.x, sy = a.y - s.y, hr = a.r * 0.9 + s.r * 0.85;
        if (sx * sx + sy * sy < hr * hr) {
          var dmg = a.ghost ? 10 : (a.maxhp >= 3 ? 14 : 8);
          s.hull = Math.max(0, s.hull - dmg);
          s.hitT = 0.5;
          this.stats.hits++;
          this.emit('hit', { x: a.x, y: a.y, dmg: dmg, big: a.maxhp >= 3 || a.ghost });
          dead = true;
        }
      }

      if (dead || a.y > G.H + a.r + 40 || a.x < -a.r - 200 || a.x > G.W + a.r + 200) this.asteroids.splice(i, 1);
    }

    if (s.hull <= 0) { this.over = 'lose'; this.emit('lose', {}); return; }
    if (!this.boss && this.t >= this.duration) {
      this.t = this.duration;
      if (this.wave >= this.waves) {
        this.over = 'win';
        this.score += Math.round(s.hull) * 5;      // bonus for hull left
        this.emit('win', {});
      } else {
        this.between = true;
        this.score += G.WAVE_BONUS;
        this.emit('waveend', { wave: this.wave });
      }
    }
  };

  NS.Game = Game;
  if (typeof module !== 'undefined') module.exports = Game;
})(typeof window !== 'undefined' ? window : globalThis);
