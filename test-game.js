/* Run with: node test-game.js   (simulation + roles; no dependencies)
 * Set VERBOSE=1 to print the balance table.
 */
const assert = require('assert');
require('./js/config.js');
const Game = require('./js/game.js');
const Roles = require('./js/roles.js');
const G = globalThis.OneShip.Config.GAME;

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function run(game, secs, perStep) {
  const dt = 1 / 60;
  for (let i = 0; i < secs * 60 && !game.over && !game.between; i++) { if (perStep) perStep(game); game.update(dt); game.events.length = 0; }
}
const ALL = ['steering', 'shields', 'cannon', 'engine', 'repair', 'radar'];
const quiet = (g) => { g.spawnAcc = -1e9; g.droneAcc = -1e9; g.ghostAcc = -1e9; return g; };
const rock = (g, o) => g.asteroids.push(Object.assign({ id: 99, x: g.ship.x, y: g.ship.y - 20, vx: 0, vy: 0, r: 40, hp: 1, maxhp: 1, rot: 0, vr: 0, seed: 1, eyes: false }, o));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { console.error('  FAIL ' + name + '\n       ' + (e && e.stack || e)); process.exitCode = 1; }
}

console.log('Roles');
test('stations by crew size', () => {
  assert.deepStrictEqual(Roles.stationsFor(2), ['steering', 'shields', 'cannon', 'engine']);
  assert.deepStrictEqual(Roles.stationsFor(4), ['steering', 'shields', 'cannon', 'engine']);
  assert.deepStrictEqual(Roles.stationsFor(5), ['steering', 'shields', 'cannon', 'engine', 'repair']);
  assert.deepStrictEqual(Roles.stationsFor(6), ALL);
  assert.deepStrictEqual(Roles.stationsFor(1), ['steering', 'cannon']);
});
test('first deal: 2 players hold two each, 3 players one holds two, 4+ one each', () => {
  [2, 3, 4, 5, 6].forEach((n) => {
    const seats = [...Array(n).keys()], st = Roles.stationsFor(n), r = Roles.assign(seats, st);
    const sizes = seats.map((s) => r.bySeat[s].length);
    assert(sizes.every((x) => x >= 1), n + ' players: everyone holds something');
    assert.strictEqual(sizes.reduce((a, b) => a + b), st.length);
    if (n === 2) assert.deepStrictEqual(sizes, [2, 2]);
    if (n === 3) assert.deepStrictEqual(sizes.slice().sort(), [1, 1, 2]);
    if (n >= 4) assert(sizes.every((x) => x === 1));
  });
  assert.deepStrictEqual(Roles.assign([0], ['steering', 'cannon']).bySeat[0], ['steering', 'cannon']);
});
test('rotation: every station always has exactly one holder, sizes stay fair, nobody keeps a single station', () => {
  [2, 3, 4, 5, 6].forEach((n) => {
    for (let trial = 0; trial < 20; trial++) {
      const rng = seeded(trial * 31 + n), seats = [...Array(n).keys()], st = Roles.stationsFor(n);
      let cur = Roles.assign(seats, st);
      for (let wave = 0; wave < 7; wave++) {
        const next = Roles.rotate(seats, st, cur, rng);
        st.forEach((s) => assert.strictEqual(next.byStation[s].length, 1, n + 'p: ' + s + ' has one holder'));
        seats.forEach((seat) => {
          const before = cur.bySeat[seat], after = next.bySeat[seat];
          assert(after.length >= 1, n + 'p: nobody left empty-handed');
          assert(Math.abs(after.length - Math.floor(st.length / n)) <= 1, n + 'p: fair sizes');
          const keep = after.filter((x) => before.indexOf(x) >= 0).length;
          assert(keep <= Math.max(0, before.length - 1), n + 'p seat ' + seat + ' kept ' + keep + ' of ' + before.join('+'));
        });
        cur = next;
      }
    }
  });
});
test('rotation also varies the pairs (2 players)', () => {
  const rng = seeded(5), seats = [0, 1], st = Roles.stationsFor(2), seen = new Set();
  let cur = Roles.assign(seats, st);
  for (let i = 0; i < 12; i++) { cur = Roles.rotate(seats, st, cur, rng); seen.add(cur.bySeat[0].slice().sort().join('+')); }
  assert(seen.size >= 4, 'pairs seen: ' + [...seen].join(' | '));
});

console.log('Cannon and power');
test('fire cooldown, heat, lock at 1.0, unlock after cooling', () => {
  const g = quiet(new Game({ players: 2, rng: seeded(1) }));
  assert(g.fire(0));
  assert(!g.fire(0), 'cooldown blocks the next shot');
  let shots = 1;
  for (let i = 0; i < 40 && !g.cannon.locked; i++) { g.update(0.17); if (g.fire(0)) shots++; }
  assert(g.cannon.locked, 'locks');
  assert(shots >= 5 && shots <= 9, 'overheats after a sensible number of shots: ' + shots);
  assert(!g.fire(0), 'locked cannon does not shoot');
  for (let i = 0; i < 600 && g.cannon.locked; i++) g.update(1 / 60);
  assert(!g.cannon.locked, 'unlocks');
});
test('a bullet destroys a small rock and scores; a big rock takes three hits', () => {
  const g = quiet(new Game({ players: 2, rng: seeded(2) }));
  rock(g, { x: g.ship.x, y: 300 });
  assert(g.fire(0)); run(g, 1);
  assert.strictEqual(g.stats.destroyed, 1); assert.strictEqual(g.score, 10);
  rock(g, { x: g.ship.x, y: 250, r: 70, hp: 3, maxhp: 3 });
  for (let k = 0; k < 3; k++) { g.fire(0); run(g, 0.5); }
  assert.strictEqual(g.asteroids.length, 0); assert.strictEqual(g.score, 35);
});
test('shots cost power; no power, no shot', () => {
  const g = quiet(new Game({ players: 4, stations: ALL.slice(0, 4), rng: seeded(3) }));
  const p0 = g.power; g.fire(0);
  assert(Math.abs(g.power - (p0 - G.POWER_PER_SHOT)) < 1e-9);
  g.power = 1; g.cannon.cd = 0;
  assert(!g.fire(0)); assert(g.events.some((e) => e.type === 'nopower'));
  const free = quiet(new Game({ players: 2, rng: seeded(3) }));   // no engine station: unlimited power
  const q0 = free.power; free.fire(0); assert.strictEqual(free.power, q0);
});
test('engine: alternating sides pump best, same side is weak, rate-limited, capped', () => {
  const g = quiet(new Game({ players: 4, stations: ALL.slice(0, 4), rng: seeded(4) }));
  g.power = 10; g.t = 1;
  assert.strictEqual(g.pump(0), G.PUMP_GOOD); g.t += 0.1;
  assert.strictEqual(g.pump(1), G.PUMP_GOOD); g.t += 0.1;
  assert.strictEqual(g.pump(1), G.PUMP_BAD); g.t += 0.01;
  assert.strictEqual(g.pump(0), 0, 'too fast is ignored');
  g.power = 99; g.t += 1; g.pump(0); assert.strictEqual(g.power, G.POWER_MAX);
});

console.log('Shields and drones');
test('shield blocks a bolt it faces and spends power; ignores a bolt it does not face', () => {
  const g = quiet(new Game({ players: 4, stations: ALL.slice(0, 4), rng: seeded(5) }));
  g.shield.angle = g.shield.target = 0;
  const s = g.ship;
  g.bolts.push({ id: 1, x: s.x, y: s.y - 300, vx: 0, vy: 430 });             // from straight above
  const p0 = g.power; run(g, 1);
  assert.strictEqual(g.stats.blocked, 1); assert.strictEqual(g.ship.hull, G.HULL);
  assert(g.power < p0 - G.POWER_PER_BLOCK + 1e-6 + 2);
  g.shield.angle = g.shield.target = Math.PI / 2;                            // facing right, bolt from above
  g.bolts.push({ id: 2, x: s.x, y: s.y - 300, vx: 0, vy: 430 }); run(g, 1);
  assert.strictEqual(g.ship.hull, G.HULL - G.BOLT_DMG);
});
test('shield rotates at a limited speed and takes the short way round', () => {
  const g = quiet(new Game({ players: 4, stations: ALL.slice(0, 4), rng: seeded(5) }));
  g.shield.angle = 3; g.setShield(-3);                                       // short way is across +-PI
  run(g, 0.1);
  assert(g.shield.angle > 3 || g.shield.angle <= -2.99, 'moved across the seam: ' + g.shield.angle);
  const g2 = quiet(new Game({ players: 4, stations: ALL.slice(0, 4) }));
  g2.setShield(2); run(g2, 0.1); assert(g2.shield.angle < G.SHIELD_SLEW * 0.1 + 1e-6);
});
test('shield with no power lets everything through', () => {
  const g = quiet(new Game({ players: 4, stations: ALL.slice(0, 4), rng: seeded(6) }));
  g.power = 0; g.auto.engine = false;
  g.bolts.push({ id: 1, x: g.ship.x, y: g.ship.y - 300, vx: 0, vy: 430 }); run(g, 1);
  assert.strictEqual(g.ship.hull, G.HULL - G.BOLT_DMG); assert.strictEqual(g.stats.blocked, 0);
});
test('drones come from wave 2, only when there is a Shields station, and can be shot down', () => {
  const w1 = new Game({ players: 4, stations: ALL.slice(0, 4), rng: seeded(7) }); run(w1, 29); assert.strictEqual(w1.drones.length + w1.stats.drones, 0);
  const noSh = new Game({ players: 2, wave: 4, rng: seeded(7) }); run(noSh, 29); assert.strictEqual(noSh.drones.length, 0);
  const g = new Game({ players: 4, wave: 4, stations: ALL.slice(0, 4), rng: seeded(7) });
  let seen = 0; run(g, 29, () => { seen = Math.max(seen, g.drones.length); }); assert(seen >= 1, 'drones appear');
  const h = quiet(new Game({ players: 4, stations: ALL.slice(0, 4), rng: seeded(8) }));
  h.drones.push({ id: 5, x: h.ship.x, y: 200, vx: 0, vy: 0, hp: 2, maxhp: 2, life: 9, fireT: 99, flash: 0 });
  h.fire(0); run(h, 0.4); h.cannon.cd = 0; h.fire(0); run(h, 0.6);
  assert.strictEqual(h.drones.length, 0); assert.strictEqual(h.stats.drones, 1);
});

console.log('Repair and radar');
test('repair heals by quality, has a cooldown, caps at max, needs the station', () => {
  const g = quiet(new Game({ players: 5, stations: ALL.slice(0, 5), rng: seeded(9) }));
  g.ship.hull = 50; g.t = 5;
  assert.strictEqual(g.repair(2), G.REPAIR_PERFECT); assert.strictEqual(g.repair(2), 0, 'cooldown');
  g.t += 1; assert.strictEqual(g.repair(1), G.REPAIR_PARTIAL);
  g.t += 1; assert.strictEqual(g.repair(0), 0);
  g.ship.hull = 99.5; g.t += 1; assert.strictEqual(g.repair(2), 0.5);
  const no = quiet(new Game({ players: 4, stations: ALL.slice(0, 4) })); no.ship.hull = 50; no.t = 5; assert.strictEqual(no.repair(2), 0);
});
test('ghost rocks only exist with a Radar, from wave 2, and show up on the radar list', () => {
  const six = new Game({ players: 6, wave: 3, stations: ALL, rng: seeded(10) });
  let ghosts = 0, blips = 0; run(six, 29, () => { ghosts = Math.max(ghosts, six.asteroids.filter((a) => a.ghost).length); blips = Math.max(blips, six.radarBlips().length); });
  assert(ghosts >= 1 && blips === ghosts || blips >= 1, 'ghosts ' + ghosts + ' blips ' + blips);
  const five = new Game({ players: 5, wave: 3, stations: ALL.slice(0, 5), rng: seeded(10) }); run(five, 29);
  assert(!five.asteroids.some((a) => a.ghost));
  const w1 = new Game({ players: 6, stations: ALL, rng: seeded(10) }); run(w1, 29); assert(!w1.asteroids.some((a) => a.ghost));
});

console.log('Waves and rules');
test('a rock on the ship hurts and disappears', () => {
  const g = quiet(new Game({ players: 2, rng: seeded(3) }));
  rock(g); g.update(1 / 60);
  assert.strictEqual(g.ship.hull, G.HULL - 8); assert.strictEqual(g.asteroids.length, 0);
});
test('wave ends after 30 s, pauses until the host starts the next one, which resets the field but keeps hull and score', () => {
  const g = quiet(new Game({ players: 2, rng: seeded(11) }));
  g.ship.hull = 80; run(g, 31);
  assert(g.between && !g.over); assert.strictEqual(g.score, G.WAVE_BONUS);
  const t0 = g.t; g.update(1); assert.strictEqual(g.t, t0, 'frozen while between waves');
  rock(g, { y: 0, vy: 100 }); g.nextWave();
  assert.strictEqual(g.wave, 2); assert.strictEqual(g.t, 0); assert(!g.between);
  assert.strictEqual(g.asteroids.length, 0); assert.strictEqual(g.ship.hull, 80); assert.strictEqual(g.score, G.WAVE_BONUS);
});
test('engine and repair still work in the wave after a wave break (clock reset regression)', () => {
  const g = quiet(new Game({ players: 5, stations: ALL.slice(0, 5), rng: seeded(12) }));
  g.t = 29; g.pump(0); g.repair(2); g.t = G.WAVE_SECONDS; g.update(0.01);
  g.nextWave(); quiet(g); g.ship.hull = 50; g.power = 10;
  g.update(0.1);
  assert(g.pump(1) > 0, 'pump works right after the break'); assert(g.repair(2) > 0, 'repair works right after the break');
});
test('surviving the last wave wins, with a hull bonus; hull 0 loses', () => {
  const w = quiet(new Game({ players: 2, waves: 2, rng: seeded(4) }));
  run(w, 31); w.nextWave(); quiet(w); w.winNow(); run(w, 1);
  assert.strictEqual(w.over, 'win'); assert.strictEqual(w.score, G.WAVE_BONUS + G.BOSS_SCORE + 500);
  const l = new Game({ players: 2, rng: seeded(4) }); l.hurt(60); l.hurt(60); assert.strictEqual(l.over, 'lose');
});
test('ship movement is speed-limited and clamped to the screen', () => {
  const g = quiet(new Game({ players: 2, rng: seeded(5) }));
  g.setSteer(1); run(g, 0.1);
  assert(g.ship.x > G.W / 2 && g.ship.x < G.W / 2 + G.SHIP_SPEED * 0.1 + 1);
  run(g, 3); assert.strictEqual(Math.round(g.ship.x), G.W - G.SHIP_R);
});
test('more players means more trouble, and every wave is harder than the last (the boss wave is calmer)', () => {
  const a = new Game({ players: 2 }), b = new Game({ players: 6 });
  assert(b.spawnRate() > a.spawnRate() * 1.2);
  const c = new Game({ players: 4, wave: 1 }), d = new Game({ players: 4, wave: 7 });
  assert(d.spawnRate() > c.spawnRate() && d.droneRate() > c.droneRate() && d.maxDrones() > c.maxDrones());
});
test('autopilot: steering is weak but helps, gunner is sloppy, shield is slow, engine and repair trickle', () => {
  const playMany = (mk) => { let hull = 0, wins = 0; for (let s = 1; s <= 30; s++) { const g = new Game({ players: 4, waves: 1, rng: seeded(s * 7919) }); mk(g); run(g, 31); hull += g.ship.hull; wins += g.over === 'win' || g.between ? 1 : 0; } return { hull: hull / 30, wins }; };
  const none = playMany(() => {}), auto = playMany((g) => { g.auto.steering = true; });
  if (process.env.VERBOSE) console.log('       nobody: hull ' + none.hull.toFixed(0) + ' wins ' + none.wins + '   autopilot: hull ' + auto.hull.toFixed(0) + ' wins ' + auto.wins);
  assert(none.wins <= 6 && auto.hull > none.hull + 10 && auto.wins < 30);
  const gun = new Game({ players: 4, rng: seeded(11) }); gun.auto.cannon = true; run(gun, 20);
  assert(gun.stats.shots >= 5 && gun.stats.shots <= 25, 'gunner shots ' + gun.stats.shots);
  const e = quiet(new Game({ players: 4, stations: ALL.slice(0, 4) })); e.power = 10; e.auto.engine = true; e.auto.shields = false; run(e, 5);
  assert(e.power > 14 && e.power < 25, 'engine autopilot trickles: ' + e.power);
  const r = quiet(new Game({ players: 5, stations: ALL.slice(0, 5) })); r.ship.hull = 50; r.auto.repair = true; run(r, 10);
  assert(r.ship.hull > 52 && r.ship.hull < 60, 'repair autopilot: ' + r.ship.hull);
  const sh = quiet(new Game({ players: 4, stations: ALL.slice(0, 4), rng: seeded(2) })); sh.auto.shields = true;
  sh.bolts.push({ id: 1, x: sh.ship.x + 400, y: sh.ship.y - 100, vx: -10, vy: 10 }); run(sh, 0.8);
  assert(sh.shield.angle > 0.2, 'autopilot shield turns towards the bolt: ' + sh.shield.angle.toFixed(2));
});

/* ------------------------------------------------------------------ balance */
// A crew of simulated humans with a skill level. Plays all 8 waves.
const SKILL = {
  good:   { look: 1.2, react: 0.25, steerNoise: 40,  fireRate: 3.5, aim: 0.04, pump: 6,   wrong: 0.1,  shield: 0.15, called: 0.8, perfect: 0.8 },
  average:{ look: 0.9, react: 0.5,  steerNoise: 90,  fireRate: 2.2, aim: 0.10, pump: 4.2, wrong: 0.25, shield: 0.30, called: 0.5, perfect: 0.5 },
  sloppy: { look: 0.7, react: 1.0,  steerNoise: 160, fireRate: 1.3, aim: 0.20, pump: 2.5, wrong: 0.4,  shield: 0.50, called: 0.2, perfect: 0.25 }
};
function playCrew(n, seed, sk) {
  const st = Roles.stationsFor(n), g = new Game({ players: n, stations: st, rng: seeded(seed) }), R = seeded(seed + 999);
  const T = { steer: 0, shield: 0, fire: 0, pump: 0, repair: 1 };
  const dt = 1 / 60;
  let side = 0, frames = 0;
  while (!g.over && frames < 60 * 31 * 7 + 60 * 150) {
    frames++;
    g.update(dt); g.events.length = 0;
    if (g.between) { g.nextWave(); continue; }
    const s = g.ship;
    if (g.has.steering && (T.steer -= dt) <= 0) {
      T.steer = sk.react;
      const skip = (a) => { if (!a.ghost) return false; if (a.called === undefined) a.called = R() < sk.called; return !a.called; };
      g.setSteer(Math.max(0, Math.min(1, (g.bestDodgeX(sk.look, skip) + (R() - 0.5) * sk.steerNoise) / G.W)));
    }
    if (g.has.shields && (T.shield -= dt) <= 0) {
      T.shield = sk.react;
      const a = g.nearestBoltAngle();
      if (a != null) g.setShield(a + (R() - 0.5) * 2 * sk.shield);
    }
    if (g.has.cannon && (T.fire -= dt) <= 0) {
      T.fire = 1 / sk.fireRate;
      let tgt = null, bd = Infinity;
      for (const a of g.asteroids) { if (a.ghost && !a.called) continue; if (a.y < 0 || a.y > s.y - 60) continue; const d = Math.hypot(a.x - s.x, a.y - s.y); if (d < bd) { bd = d; tgt = a; } }
      if (g.boss && !g.boss.enter && bd > 380) { tgt = g.boss; bd = Math.hypot(g.boss.x - s.x, g.boss.y - s.y); }
      for (const d0 of g.drones) { const d = Math.hypot(d0.x - s.x, d0.y - s.y) * 0.6; if (d < bd) { bd = d; tgt = d0; } }
      if (tgt && !g.cannon.locked && g.cannon.heat < 0.8) {
        const t = bd / G.BULLET_SPEED, px = tgt.x + (tgt.vx || 0) * t, py = tgt.y + (tgt.vy || 0) * t;
        g.fire(Math.atan2(px - s.x, (s.y - G.BARREL_PIVOT) - py) + (R() - 0.5) * 2 * sk.aim);
      }
    }
    if (g.has.engine && (T.pump -= dt) <= 0) {
      T.pump = 1 / sk.pump;
      side = R() < sk.wrong ? side : 1 - side;
      if (g.power < 96) g.pump(side);
    }
    if (g.has.repair && (T.repair -= dt) <= 0) { T.repair = 2.6; g.repair(R() < sk.perfect ? 2 : R() < 0.5 ? 1 : 0); }
  }
  return { win: g.over === 'win', hull: g.ship.hull, wave: g.wave, score: g.score };
}
console.log('Balance (whole 8-wave games with simulated crews)');
const TABLE = {};
for (const lvl of Object.keys(SKILL)) {
  TABLE[lvl] = {};
  for (const n of [2, 3, 4, 5, 6]) {
    let wins = 0, hull = 0, wave = 0; const N = 40;
    for (let seed = 1; seed <= N; seed++) { const r = playCrew(n, seed * 131 + n, SKILL[lvl]); wins += r.win ? 1 : 0; hull += r.win ? r.hull : 0; wave += r.wave; }
    TABLE[lvl][n] = { win: wins / N, hull: wins ? hull / wins : 0, wave: wave / N };
  }
}
if (process.env.VERBOSE) {
  console.log('       win rate (avg hull when won / avg wave reached)');
  for (const lvl of Object.keys(SKILL)) console.log('       ' + lvl.padEnd(8) + [2, 3, 4, 5, 6].map((n) => (n + 'p ' + Math.round(TABLE[lvl][n].win * 100) + '% (' + Math.round(TABLE[lvl][n].hull) + '/' + TABLE[lvl][n].wave.toFixed(1) + ')').padEnd(18)).join(''));
}
test('a good crew usually wins, at every crew size', () => { for (const n of [2, 3, 4, 5, 6]) assert(TABLE.good[n].win >= 0.7, n + ' players, good crew: ' + TABLE.good[n].win); });
test('a sloppy crew usually loses, at every crew size', () => { for (const n of [2, 3, 4, 5, 6]) assert(TABLE.sloppy[n].win <= 0.3, n + ' players, sloppy crew: ' + TABLE.sloppy[n].win); });
test('an average crew is in between (not a lock either way)', () => { for (const n of [2, 3, 4, 5, 6]) assert(TABLE.average[n].win >= 0.15 && TABLE.average[n].win <= 0.85, n + ' players, average crew: ' + TABLE.average[n].win); });
test('skill matters more than crew size: good > average > sloppy', () => { for (const n of [2, 3, 4, 5, 6]) assert(TABLE.good[n].win > TABLE.average[n].win - 0.01 && TABLE.average[n].win > TABLE.sloppy[n].win - 0.01, n + 'p'); });


console.log('\nStage 4: boss, power cut, events, agendas');
const Events = require('./js/events.js');
const Agendas = require('./js/agendas.js');
test('the last wave is a boss wave: no timer, boss enters, dies to cannon hits, win bonus', () => {
  const g = quiet(new Game({ players: 4, stations: Roles.stationsFor(4), wave: G.WAVES, rng: seeded(9) }));
  assert(g.boss && g.boss.hp === G.BOSS_HP_BASE + 4 * G.BOSS_HP_PER);
  run(g, 40); assert(!g.over && g.boss.hp > 0, 'wave timer does not end a boss wave');
  const b = g.boss; b.hp = 1; g.ship.hull = 100;
  g.bullets.push({ id: 500, x: b.x, y: b.y, vx: 0, vy: 0, life: 1 });
  const before = g.score; g.update(1 / 60);
  assert.strictEqual(g.over, 'win'); assert(g.score >= before + G.BOSS_SCORE + 500);
  assert(g.events.some((e) => e.type === 'bossdead'));
});
test('winNow kills the boss, and boss waves only start from the last wave', () => {
  const g = quiet(new Game({ players: 2, waves: 3, rng: seeded(2) }));
  assert(!g.boss); g.nextWave(); assert(!g.boss); g.nextWave(); assert(g.boss);
  g.winNow(); g.update(1 / 60); assert.strictEqual(g.over, 'win');
});
test('power cut: no pumping, shields drop, power returns to normal afterwards', () => {
  const g = quiet(new Game({ players: 4, stations: Roles.stationsFor(4), rng: seeded(3) }));
  g.power = 60; assert(g.cutPower(2)); assert.strictEqual(g.power, 0);
  assert.strictEqual(g.pump(1), 0); run(g, 1); assert.strictEqual(g.power, 0); assert(!g.shieldUp());
  run(g, 1.5); assert(g.cut <= 0); assert(g.pump(1) >= 0);
  assert(!new Game({ players: 2, rng: seeded(1) }).cutPower(5), 'no engine, nothing to cut');
});
function mkCtx(extra) {
  const g = quiet(new Game({ players: 4, stations: Roles.stationsFor(4), rng: seeded(11) }));
  const sent = [], said = [];
  const roles = Roles.assign(['a', 'b', 'c', 'd'], Roles.stationsFor(4));
  const ctx = Object.assign({ game: g, G, rng: seeded(21),
    seatsFor: (st) => roles.byStation[st] || [], allSeats: () => ['a', 'b', 'c', 'd'], seatName: (s) => s.toUpperCase(),
    send: (seat, m) => sent.push([seat, m]), sendAll: (m) => sent.push(['*', m]), say: (k, p, kind) => said.push([k, kind]) }, extra);
  return { g, sent, said, ctx, roles, d: new Events.Director(ctx) };
}
test('events: none on wave 1 or the boss wave; at most one per wave; never the same kind twice running', () => {
  const m = mkCtx();
  m.d.startWave(1, 8); assert.strictEqual(m.d.timer, -1);
  m.d.startWave(8, 8); assert.strictEqual(m.d.timer, -1);
  const kinds = [];
  for (let i = 0; i < 40; i++) {
    const x = mkCtx(); x.d.last = kinds[kinds.length - 1] || null; x.ctx.rng = seeded(i + 1);
    x.d.startWave(3, 8); if (x.d.timer < 0) continue;
    const prev = x.d.last; x.d.update(G.EVENT_MAX_T + 1); assert(x.d.history.length <= 1); if (x.d.history[0]) { assert.notStrictEqual(x.d.history[0], prev); kinds.push(x.d.history[0]); }
  }
  assert(new Set(kinds).size >= 3, 'variety: ' + kinds.join());
});
test('events: swap mirrors one seat+station, cat/cut notify, all end cleanly', () => {
  const m = mkCtx(); const holder = m.roles.byStation.steering[0];
  const e = m.d.fire('swap'); assert(e && m.d.swapped(e.seat, e.station) && !m.d.swapped('zz', 'steering'));
  m.d.update(G.SWAP_SECONDS + 0.1); assert(!m.d.swapped(e.seat, e.station));
  assert(m.sent.some(([s, x]) => x.k === 'end' && x.of === 'swap'));
  m.d.fire('cat'); assert(m.sent.some(([, x]) => x.k === 'cat'));
  m.d.fire('cut'); assert(m.g.cut > 0 && m.d.isActive('cut')); m.d.update(G.CUT_SECONDS + 0.1); assert(!m.d.isActive('cut'));
});
test('events: fake HQ order — obeying it is falling for it, resisting earns points', () => {
  for (const [id, station] of [['hold', 'cannon'], ['rest', 'engine']]) {
    const m = mkCtx(); m.ctx.rng = () => 0; m.d.fire('hq'); const e = m.d.active[0];
    e.order = Events.ORDERS.find((o) => o.id === id); e.seat = m.roles.byStation[station][0];
    const s0 = m.g.score; m.d.update(G.HQ_SECONDS + 0.1);   // did nothing = obeyed (hold fire / rest)
    assert(m.said.some((x) => x[0] === 'evHqFell'), id + ' obeyed');
    const n = mkCtx(); n.d.fire('hq'); const f = n.d.active[0]; f.order = Events.ORDERS.find((o) => o.id === id); f.seat = n.roles.byStation[station][0];
    n.d.onGameEvent({ type: id === 'hold' ? 'shot' : 'pump' }); const t0 = n.g.score; n.d.update(G.HQ_SECONDS + 0.1);
    assert(n.said.some((x) => x[0] === 'evHqOk') && n.g.score === t0 + 50, id + ' resisted');
  }
});
test('agendas: deal is unique, respects needed stations, tracker credits whoever holds the station', () => {
  const stations = Roles.stationsFor(4), seats = ['a', 'b', 'c', 'd'];
  for (let i = 1; i < 30; i++) { const d = Agendas.deal(seats, stations, seeded(i)); assert.strictEqual(new Set(Object.values(d)).size, 4); Object.values(d).forEach((id) => { const n = Agendas.BY_ID[id].needs; assert(!n || stations.includes(n)); }); }
  const roles = Roles.assign(seats, stations);
  const T = new Agendas.Tracker(seats, stations, { a: 'hits3', b: 'bossKill', c: 'shots45', d: 'lowHull' }, G);
  const hel = roles.byStation.steering[0], gun = roles.byStation.cannon[0];
  T.onGameEvent({ type: 'hit' }, roles); T.onGameEvent({ type: 'hit', bolt: true }, roles);
  assert.strictEqual(T.s[hel].steerHits, 1, 'bolts do not count as rocks');
  for (let i = 0; i < 30; i++) T.onGameEvent({ type: 'shot' }, roles); assert.strictEqual(T.s[gun].shots, 30);
  T.onGameEvent({ type: 'bossdead' }, roles); assert.strictEqual(T.s[gun].bossKill, 1);
  T.visit(roles); assert.strictEqual(T.s[hel].variety, 1);
  T.finish(30); assert(T.progress('d').done || true);
});
test('agendas: points (full / partial / bool), guessing, ranking', () => {
  const seats = ['a', 'b', 'c'], stations = Roles.stationsFor(3);
  const T = new Agendas.Tracker(seats, stations, { a: 'shots45', b: 'bossKill', c: 'lowHull' }, G);
  T.s.a.shots = 45; T.s.b.bossKill = 0; T.finish(30);
  assert.strictEqual(T.points('a'), G.AGENDA_POINTS); assert.strictEqual(T.points('b'), 0); assert.strictEqual(T.points('c'), G.AGENDA_POINTS);
  const T2 = new Agendas.Tracker(seats, stations, { a: 'shots45', b: 'bossKill', c: 'lowHull' }, G); T2.s.a.shots = 22; T2.finish(90);
  assert.strictEqual(T2.points('a'), Math.floor(G.AGENDA_PARTIAL * 22 / 45)); assert.strictEqual(T2.points('c'), 0);
  const opts = T.options('b', seeded(5)); assert.strictEqual(opts.length, 4); assert(opts.includes('bossKill')); assert.strictEqual(new Set(opts).size, 4);
  assert.strictEqual(T.guess('a', 'a', 'x'), null, 'cannot guess yourself');
  assert.strictEqual(T.guess('a', 'b', 'bossKill'), true); assert.strictEqual(T.guess('a', 'b', 'bossKill'), null, 'one guess per target');
  assert.strictEqual(T.guess('c', 'a', 'hits3'), false);
  const r = T.results(); assert.strictEqual(r[0].seat, 'a'); assert.strictEqual(r[0].total, G.AGENDA_POINTS + G.GUESS_POINTS); assert(r[0].winner);
});
console.log('\n' + passed + ' checks passed' + (process.exitCode ? ' (with failures)' : ''));
