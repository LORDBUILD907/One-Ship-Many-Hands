/* Run with: node test-lobby.js
 * Checks the lobby logic, the loopback transport used by bots, and i18n coverage.
 */
const assert = require('assert');
const fs = require('fs');

require('./js/config.js');
const I18n = require('./js/i18n.js');
const Net = require('./js/net.js');
const Lobby = require('./js/lobby.js');
const Bots = require('./js/bots.js');
const C = globalThis.OneShip.Config;

let passed = 0;
function test(name, fn) {
  return Promise.resolve().then(fn).then(
    () => { passed++; console.log('  ok   ' + name); },
    (e) => { console.error('  FAIL ' + name + '\n       ' + (e && e.stack || e)); process.exitCode = 1; }
  );
}
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

(async () => {
  console.log('Lobby');
  await test('character look is clamped, defaulted and published', () => {
    const l = new Lobby(C);
    const a = l.join('L1', { name: 'Ana', color: C.COLORS[0], look: { b: 2, h: 7, f: 5, a: 1 } });
    assert.deepStrictEqual(a.player.look, { b: 2, h: 7, f: 5, a: 1 });
    const b = l.join('L2', { name: 'Bo', color: C.COLORS[1], look: { b: 99, h: -3, f: 'x', a: 2.7 } });
    assert.deepStrictEqual(b.player.look, { b: 0, h: 0, f: 0, a: 2 });
    assert.deepStrictEqual(l.join('L3', { name: 'Cy', color: C.COLORS[2] }).player.look, { b: 0, h: 0, f: 0, a: 0 });
    assert.deepStrictEqual(l.publicPlayers()[0].look, { b: 2, h: 7, f: 5, a: 1 });
  });
  await test('join, unique names, color conflict', () => {
    const l = new Lobby(C);
    const a = l.join('L1', { name: 'Ana', color: C.COLORS[0] });
    assert(a.ok && a.player.seat === 0);
    const b = l.join('L2', { name: 'ana', color: C.COLORS[1] });
    assert(b.ok && b.player.name === 'ana 2');
    assert.strictEqual(l.join('L3', { name: 'Zed', color: C.COLORS[0] }).reason, 'colorTaken');
    assert.strictEqual(l.join('L3', { name: '   ', color: C.COLORS[2] }).reason, 'name');
    assert.strictEqual(l.join('L3', { name: 'Zed', color: '#000' }).reason, 'color');
  });

  await test('max 6 players, seats reused after removal', () => {
    const l = new Lobby(C);
    for (let i = 0; i < 6; i++) assert(l.join('L' + i, { name: 'P' + i, color: C.COLORS[i] }).ok);
    assert.strictEqual(l.join('LX', { name: 'Extra', color: C.COLORS[7] }).reason, 'full');
    l.remove(2);
    const r = l.join('LY', { name: 'New', color: C.COLORS[7] });
    assert(r.ok && r.player.seat === 2);
  });

  await test('returning phone gets its seat back (token), old link reported', () => {
    const l = new Lobby(C);
    const a = l.join('L1', { name: 'Ana', color: C.COLORS[0] });
    l.disconnect('L1');
    assert.strictEqual(a.player.connected, false);
    const back = l.join('L9', { token: a.player.token });
    assert(back.ok && back.reconnected && back.player.seat === 0 && back.player.connected);
    const dup = l.join('L10', { token: a.player.token });
    assert.strictEqual(dup.oldLinkId, 'L9');
  });

  await test('started game rejects newcomers but accepts returning tokens', () => {
    const l = new Lobby(C);
    const a = l.join('L1', { name: 'Ana', color: C.COLORS[0] });
    l.phase = 'playing';
    assert.strictEqual(l.join('L2', { name: 'Bo', color: C.COLORS[1] }).reason, 'started');
    assert(l.join('L3', { token: a.player.token }).ok);
  });

  await test('names are sanitised and limited', () => {
    const l = new Lobby(C);
    const r = l.join('L1', { name: '<b>Averyveryverylongname</b>', color: C.COLORS[0] });
    assert(r.player.name.length <= C.NAME_MAX && !/[<>]/.test(r.player.name));
  });

  await test('layouts by player count', () => {
    assert.deepStrictEqual(Lobby.layoutFor(4).stations.length, 4);
    assert(Lobby.layoutFor(5).stations.includes('repair') && !Lobby.layoutFor(5).stations.includes('radar'));
    assert(Lobby.layoutFor(6).stations.includes('radar'));
  });

  console.log('Loopback transport and bots');
  await test('loopback message flow, drop and reconnect', async () => {
    const host = Net.createHost();
    const got = [];
    const closed = [];
    host.on('link', (l) => l.send({ t: 'hi' }));
    host.on('message', (l, m) => got.push(m));
    host.on('close', (l) => closed.push(l.id));
    const c = host.addLoopback();
    const fromHost = [];
    c.on('message', (m) => fromHost.push(m));
    await tick();
    c.send({ t: 'test' });
    await tick();
    assert.deepStrictEqual(got, [{ t: 'test' }]);
    assert.deepStrictEqual(fromHost, [{ t: 'hi' }]);
    c.disconnect();
    await tick();
    assert.strictEqual(closed.length, 1);
    c.connect();
    await tick();
    assert.strictEqual(host.links.size, 1);
  });

  await test('bots join, press test, drop and come back with the same seat', async () => {
    const host = Net.createHost();
    const lobby = new Lobby(C);
    // Minimal copy of host.js join handling.
    host.on('link', (l) => l.send({ t: 'lobby', taken: lobby.takenColors() }));
    host.on('message', (l, m) => {
      if (m.t === 'join') {
        const r = lobby.join(l.id, m);
        if (!r.ok) { l.send({ t: 'reject', reason: r.reason }); l.send({ t: 'lobby', taken: lobby.takenColors() }); return; }
        l.send({ t: 'welcome', seat: r.player.seat, token: r.player.token, color: r.player.color });
      } else if (m.t === 'test') {
        lobby.findByLink(l.id).testCount++;
      }
    });
    host.on('close', (l) => lobby.disconnect(l.id));
    const bots = Bots.create(host, lobby);
    bots.fillTo(6);
    await tick(80);
    assert.strictEqual(lobby.players.length, 6);
    assert.strictEqual(new Set(lobby.takenColors()).size, 6);
    assert.strictEqual(bots.add(), null, 'no 7th bot');
    const b = bots.list()[0];
    const seat = lobby.findByToken(b.token).seat;
    b.toggleConnection();
    await tick(40);
    assert.strictEqual(lobby.findBySeat(seat).connected, false);
    b.toggleConnection();
    await tick(40);
    assert.strictEqual(lobby.findBySeat(seat).connected, true);
    assert.strictEqual(lobby.players.length, 6);
    b.dead = true; // stop its timer
    bots.list().forEach((x) => { x.dead = true; });
  });

  console.log('i18n');
  await test('Spanish has every English key and vice versa', () => {
    const en = Object.keys(I18n.DICT.en).sort();
    const es = Object.keys(I18n.DICT.es).sort();
    assert.deepStrictEqual(es, en);
  });

  await test('every key used in the code exists in the dictionary', () => {
    const files = ['js/host.js', 'js/play.js', 'host.html', 'play.html', 'index.html', 'js/bots.js', 'js/render.js'];
    const used = new Set();
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\bt\('([A-Za-z0-9_]+)'\s*[,)]/g)) used.add(m[1]);
      for (const m of src.matchAll(/data-i18n(?:-ph)?="([A-Za-z0-9_]+)"/g)) used.add(m[1]);
      for (const m of src.matchAll(/(?:setErr|showCode)\('(?:[a-zA-Z]+', )?'([A-Za-z0-9_]+)'/g)) used.add(m[1]);
    }
    // dynamic keys
    ['layout2', 'layout3', 'layout4', 'layout5', 'layout6'].forEach((k) => used.add(k));
    C.STATIONS.forEach((s) => used.add('st_' + s));
    ['steering', 'cannon'].forEach((s) => used.add('tut_' + s));
    ['popBoom1', 'popBoom2', 'popBoom3', 'popHit1', 'popHit2'].forEach((k) => used.add(k));
    const missing = [...used].filter((k) => !(k in I18n.DICT.en));
    assert.deepStrictEqual(missing, []);
  });

  console.log('\n' + passed + ' checks passed' + (process.exitCode ? ' (with failures)' : ''));
  process.exit(process.exitCode || 0);
})();
