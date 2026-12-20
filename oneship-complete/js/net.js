/* net.js - ALL networking lives here (PeerJS / WebRTC on the free public broker).
 *
 * To swap the transport later, re-implement this file and keep this interface:
 *
 *   Net.createHost(opts) -> host
 *     host.start()                    open the room
 *     host.code                       4-letter room code (final once status === 'open')
 *     host.status                     'connecting' | 'open' | 'reconnecting' | 'error'
 *     host.links                      Map id -> link
 *     host.on(event, fn)              events below
 *     host.broadcast(msg)             send to every open link
 *     host.addLoopback() -> client    in-process fake phone (bots / debug)
 *     host.retry(), host.close()
 *     events: 'status'(state, err) | 'link'(link) | 'message'(link, msg)
 *             | 'close'(link) | 'rtt'(link)
 *   link: { id, kind:'peer'|'loopback', isOpen, rtt, send(msg), close() }
 *
 *   Net.createClient(code) -> client
 *     client.connect(), client.send(msg), client.close(), client.poke()
 *     client.state                    'idle'|'connecting'|'open'|'reconnecting'|'failed'|'closed'
 *     client.rtt                      last round-trip time in ms
 *     events: 'open' | 'close' | 'message'(msg) | 'status'(state) | 'rtt'(ms) | 'failed'(reason)
 *
 * Messages are plain JSON objects. Keys starting with "_n" are reserved for this module
 * (heartbeat) and never reach the game layer.
 */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});
  var C = NS.Config;

  function Emitter() { this._h = {}; }
  Emitter.prototype.on = function (e, fn) { (this._h[e] = this._h[e] || []).push(fn); return this; };
  Emitter.prototype.emit = function (e) {
    var args = Array.prototype.slice.call(arguments, 1);
    var list = (this._h[e] || []).slice();
    for (var i = 0; i < list.length; i++) {
      try { list[i].apply(null, args); } catch (err) { if (root.console) console.error('[net] handler error', e, err); }
    }
  };

  function clone(m) { return JSON.parse(JSON.stringify(m)); }

  function randomCode() {
    var s = '';
    for (var i = 0; i < C.CODE_LENGTH; i++) s += C.CODE_ALPHABET.charAt(Math.floor(Math.random() * C.CODE_ALPHABET.length));
    return s;
  }

  function peerOptions() {
    var o = { debug: 0 };
    if (C.ICE_SERVERS) o.config = { iceServers: C.ICE_SERVERS };
    return o;
  }

  /* ------------------------------------------------------------------ HOST */
  function HostNet(opts) {
    Emitter.call(this);
    this.opts = opts || {};
    this.links = new Map();
    this.code = null;
    this.status = 'connecting';
    this.peer = null;
    this._opened = false;
    this._lb = 0;
    this._sweep = null;
  }
  HostNet.prototype = Object.create(Emitter.prototype);

  HostNet.prototype._setStatus = function (s, err) {
    this.status = s;
    this.lastErr = err || null;
    this.emit('status', s, err);
  };

  HostNet.prototype.start = function () {
    var self = this;
    this._open(this.opts.code || null, 0);
    if (!this._sweep) {
      this._sweep = setInterval(function () {
        var now = Date.now();
        self.links.forEach(function (link) {
          if (link.kind === 'peer' && now - link.lastSeen > C.DEAD_MS) link.close();
        });
      }, C.PING_MS);
    }
  };

  HostNet.prototype.retry = function () {
    this._open(this._opened ? this.code : null, 0);
  };

  HostNet.prototype._destroyPeer = function () {
    var p = this.peer;
    this.peer = null;
    if (p) { try { p.destroy(); } catch (e) { /* ignore */ } }
  };

  HostNet.prototype._open = function (forcedCode, attempt) {
    var self = this;
    this._destroyPeer();
    var code = forcedCode || randomCode();
    this.code = code;
    this._opened = false;
    this._setStatus('connecting');

    if (typeof root.Peer === 'undefined') { this._setStatus('error', 'peerjs-missing'); return; }

    var peer;
    try { peer = new root.Peer(C.PEER_PREFIX + code, peerOptions()); }
    catch (e) { this._setStatus('error', 'peerjs-init'); return; }
    this.peer = peer;

    peer.on('open', function () {
      if (peer !== self.peer) return;
      self._opened = true;
      self._setStatus('open');
    });
    peer.on('connection', function (conn) { if (peer === self.peer) self._onConn(conn); });
    peer.on('disconnected', function () {
      if (peer !== self.peer || peer.destroyed) return;
      self._setStatus('reconnecting');
      setTimeout(function () {
        if (peer === self.peer && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* ignore */ } }
      }, 1500);
    });
    peer.on('error', function (err) {
      if (peer !== self.peer) return;
      var type = err && err.type;
      if (type === 'unavailable-id' && !self._opened && attempt < 10) {
        // Code already in use on the broker: pick another one.
        self._open(null, attempt + 1);
        return;
      }
      if (type === 'peer-unavailable' || type === 'webrtc') return; // per-connection noise
      if (!self._opened) { self._setStatus('error', type || 'error'); return; }
      // Was working, broker/socket trouble: re-open with the SAME code so phones can come back.
      self._setStatus('reconnecting', type);
      setTimeout(function () { if (peer === self.peer) self._open(self.code, 0); }, 3000);
    });
  };

  HostNet.prototype._onConn = function (conn) {
    var self = this;
    var link = {
      id: conn.connectionId || ('c' + Math.random().toString(36).slice(2)),
      kind: 'peer',
      isOpen: false,
      rtt: 0,
      lastSeen: Date.now(),
      send: function (m) { if (link.isOpen && conn.open) { try { conn.send(m); } catch (e) { /* ignore */ } } },
      close: function () { kill(); }
    };
    function kill() {
      if (!link.isOpen) { try { conn.close(); } catch (e) { /* ignore */ } return; }
      link.isOpen = false;
      self.links.delete(link.id);
      try { conn.close(); } catch (e) { /* ignore */ }
      self.emit('close', link);
    }
    conn.on('open', function () {
      link.isOpen = true;
      link.lastSeen = Date.now();
      self.links.set(link.id, link);
      self.emit('link', link);
    });
    conn.on('data', function (d) {
      link.lastSeen = Date.now();
      if (d && typeof d === 'object' && d._n) {
        if (d._n === 'ping') {
          link.rtt = d.rtt || 0;
          link.send({ _n: 'pong', ts: d.ts });
          self.emit('rtt', link);
        }
        return;
      }
      self.emit('message', link, d);
    });
    conn.on('close', kill);
    conn.on('error', kill);
  };

  HostNet.prototype.broadcast = function (msg) {
    this.links.forEach(function (l) { l.send(msg); });
  };

  // In-process fake phone. Same interface as a real client, no network involved.
  HostNet.prototype.addLoopback = function () {
    var host = this;
    var base = 'lb' + (++this._lb);
    var n = 0;
    var client = new Emitter();
    var link = null;
    client.kind = 'loopback';
    client.rtt = 0;
    client.state = 'idle';
    function defer(fn) { setTimeout(fn, 0); }

    function drop(me) {
      if (!me.isOpen) return;
      me.isOpen = false;
      if (link === me) link = null;
      client.state = 'closed';
      host.links.delete(me.id);
      defer(function () {
        host.emit('close', me);
        client.emit('close');
        client.emit('status', 'closed');
      });
    }

    client.connect = function () {
      if (link) return;
      var me = {
        id: base + '-' + (++n), kind: 'loopback', isOpen: true, rtt: 0, lastSeen: Date.now(),
        send: function (m) {
          if (!me.isOpen) return;
          var c = clone(m);
          defer(function () { if (me.isOpen) client.emit('message', c); });
        },
        close: function () { drop(me); }
      };
      link = me;
      client.state = 'open';
      host.links.set(me.id, me);
      defer(function () {
        if (!me.isOpen) return;
        host.emit('link', me);
        client.emit('open');
        client.emit('status', 'open');
      });
    };
    client.send = function (m) {
      var l = link;
      if (!l || !l.isOpen) return;
      var c = clone(m);
      defer(function () { if (l.isOpen) host.emit('message', l, c); });
    };
    client.disconnect = function () { if (link) drop(link); };
    client.close = client.disconnect;
    client.poke = function () {};
    client.connect();
    return client;
  };

  HostNet.prototype.close = function () {
    if (this._sweep) { clearInterval(this._sweep); this._sweep = null; }
    this.links.forEach(function (l) { l.close(); });
    this._destroyPeer();
  };

  /* ---------------------------------------------------------------- CLIENT */
  function ClientNet(code) {
    Emitter.call(this);
    this.code = String(code || '').toUpperCase();
    this.state = 'idle';
    this.rtt = 0;
    this.closed = false;
    this._everOpened = false;
    this._tries = 0;
    this._lastPong = 0;
    this.peer = null;
    this.conn = null;
    this._timer = null;
    this._ping = null;
    this._retry = null;
  }
  ClientNet.prototype = Object.create(Emitter.prototype);

  ClientNet.prototype._setState = function (s) {
    if (this.state === s) return;
    this.state = s;
    this.emit('status', s);
  };

  ClientNet.prototype.connect = function () {
    this.closed = false;
    this._attempt();
  };

  ClientNet.prototype.send = function (m) {
    if (this.conn && this.conn.open) { try { this.conn.send(m); } catch (e) { /* ignore */ } }
  };

  ClientNet.prototype._teardown = function () {
    clearTimeout(this._timer); this._timer = null;
    clearInterval(this._ping); this._ping = null;
    clearTimeout(this._retry); this._retry = null;
    var conn = this.conn, peer = this.peer;
    this.conn = null; this.peer = null;
    if (conn) { try { conn.close(); } catch (e) { /* ignore */ } }
    if (peer) { try { peer.destroy(); } catch (e) { /* ignore */ } }
  };

  ClientNet.prototype.close = function () {
    this.closed = true;
    this._teardown();
    this._setState('closed');
  };

  ClientNet.prototype._attempt = function () {
    var self = this;
    this._teardown();
    this._setState(this._everOpened ? 'reconnecting' : 'connecting');
    var done = false;
    function fail(reason) { if (done) return; done = true; self._lost(reason); }

    if (typeof root.Peer === 'undefined') { setTimeout(function () { fail('peerjs-missing'); }, 0); return; }
    var peer;
    try { peer = new root.Peer(peerOptions()); } catch (e) { setTimeout(function () { fail('peerjs-init'); }, 0); return; }
    this.peer = peer;
    this._timer = setTimeout(function () { fail('timeout'); }, 12000);

    peer.on('error', function (err) { if (peer === self.peer) fail((err && err.type) || 'error'); });
    peer.on('open', function () {
      if (peer !== self.peer) return;
      var conn = peer.connect(C.PEER_PREFIX + self.code, { reliable: true, serialization: 'json' });
      self.conn = conn;
      conn.on('open', function () {
        if (done || conn !== self.conn) return;
        done = true;
        clearTimeout(self._timer);
        self._everOpened = true;
        self._tries = 0;
        self._lastPong = Date.now();
        self._setState('open');
        self.emit('open');
        self._startPing();
      });
      conn.on('data', function (d) {
        if (conn !== self.conn) return;
        if (d && typeof d === 'object' && d._n) {
          if (d._n === 'pong') {
            self._lastPong = Date.now();
            self.rtt = Date.now() - d.ts;
            self.emit('rtt', self.rtt);
          }
          return;
        }
        self.emit('message', d);
      });
      conn.on('close', function () { if (conn === self.conn) self._lost('closed'); });
      conn.on('error', function () { if (conn === self.conn) self._lost('conn-error'); });
    });
  };

  ClientNet.prototype._sendPing = function () {
    this.send({ _n: 'ping', ts: Date.now(), rtt: this.rtt });
  };

  ClientNet.prototype._startPing = function () {
    var self = this;
    this._sendPing();
    this._ping = setInterval(function () {
      if (Date.now() - self._lastPong > C.DEAD_MS) { self._lost('dead'); return; }
      self._sendPing();
    }, C.PING_MS);
  };

  // Call when the page becomes visible again (phone woke up): verifies the link quickly.
  ClientNet.prototype.poke = function () {
    var self = this;
    if (this.state !== 'open') return;
    var t0 = Date.now();
    this._sendPing();
    setTimeout(function () {
      if (self.state === 'open' && self._lastPong < t0) self._lost('stale');
    }, 3500);
  };

  ClientNet.prototype._lost = function (reason) {
    if (this.closed) return;
    var wasOpen = this.state === 'open';
    this._teardown();
    if (!this._everOpened && reason === 'peer-unavailable') {
      // Wrong code: do not retry forever.
      this.closed = true;
      this._setState('failed');
      this.emit('failed', 'no-room');
      return;
    }
    this._setState(this._everOpened ? 'reconnecting' : 'connecting');
    if (wasOpen) this.emit('close');
    this._tries++;
    var delay = Math.min(500 * Math.pow(1.5, this._tries), 5000);
    var self = this;
    this._retry = setTimeout(function () { self._attempt(); }, delay);
  };

  NS.Net = {
    createHost: function (opts) { return new HostNet(opts); },
    createClient: function (code) { return new ClientNet(code); },
    randomCode: randomCode
  };

  if (typeof module !== 'undefined') module.exports = NS.Net;
})(typeof window !== 'undefined' ? window : globalThis);
