/* audio.js - synthesized sound effects (WebAudio, no files). Browsers need one tap to unlock. */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});
  var ctx = null;

  function ensure() {
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    return ctx;
  }

  function unlock() {
    var c = ensure();
    if (c && c.state !== 'running') { try { c.resume(); } catch (e) { /* ignore */ } }
  }

  function tone(o) {
    var c = ensure();
    if (!c || c.state !== 'running') return;
    var f = o.f || 440, dur = o.dur || 0.2, vol = o.vol == null ? 0.2 : o.vol;
    var t0 = c.currentTime + (o.delay || 0);
    var osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise(o) {
    var c = ensure();
    if (!c || c.state !== 'running') return;
    var dur = o.dur || 0.3, vol = o.vol == null ? 0.25 : o.vol;
    var n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    var t0 = c.currentTime + (o.delay || 0);
    src.buffer = buf; f.type = 'lowpass';
    f.frequency.setValueAtTime(o.f || 1800, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, o.f2 || 200), t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  var HONK = [220, 247, 262, 294, 330, 370];

  NS.Sfx = {
    unlock: unlock,
    isRunning: function () { return !!ctx && ctx.state === 'running'; },
    honk: function (seat) {
      var b = HONK[(seat || 0) % HONK.length];
      tone({ f: b, f2: b * 1.5, dur: 0.18, type: 'sawtooth', vol: 0.18 });
      tone({ f: b * 2, f2: b * 1.2, dur: 0.12, type: 'square', vol: 0.08, delay: 0.05 });
    },
    join: function () {
      tone({ f: 392, dur: 0.1, type: 'triangle', vol: 0.2 });
      tone({ f: 523, dur: 0.1, type: 'triangle', vol: 0.2, delay: 0.09 });
      tone({ f: 784, dur: 0.18, type: 'triangle', vol: 0.2, delay: 0.18 });
    },
    leave: function () {
      tone({ f: 392, f2: 196, dur: 0.25, type: 'triangle', vol: 0.18 });
    },
    shoot: function () { tone({ f: 900, f2: 260, dur: 0.1, type: 'square', vol: 0.07 }); },
    bonk: function () { tone({ f: 200, f2: 120, dur: 0.08, type: 'triangle', vol: 0.18 }); },
    boom: function () { noise({ dur: 0.38, f: 2400, f2: 120, vol: 0.3 }); tone({ f: 120, f2: 40, dur: 0.3, type: 'sine', vol: 0.3 }); },
    hit: function () { noise({ dur: 0.45, f: 1200, f2: 80, vol: 0.4 }); tone({ f: 160, f2: 45, dur: 0.4, type: 'sawtooth', vol: 0.25 }); },
    overheat: function () { tone({ f: 300, f2: 900, dur: 0.35, type: 'sawtooth', vol: 0.14 }); tone({ f: 320, f2: 940, dur: 0.35, type: 'square', vol: 0.06, delay: 0.02 }); },
    block: function () { tone({ f: 700, f2: 1400, dur: 0.12, type: 'triangle', vol: 0.16 }); },
    zap: function () { tone({ f: 1200, f2: 300, dur: 0.14, type: 'sawtooth', vol: 0.07 }); },
    drone: function () { tone({ f: 500, f2: 120, dur: 0.3, type: 'square', vol: 0.12 }); noise({ dur: 0.25, f: 1800, f2: 200, vol: 0.18 }); },
    pump: function (good) { tone({ f: good ? 330 : 180, f2: good ? 440 : 150, dur: 0.07, type: 'triangle', vol: 0.1 }); },
    repair: function (q) { tone({ f: q === 2 ? 880 : q === 1 ? 600 : 160, f2: q === 2 ? 1320 : q === 1 ? 700 : 100, dur: 0.18, type: 'triangle', vol: 0.16 }); },
    // Stage 5: boss and event sounds
    roar: function () { tone({ f: 90, f2: 45, dur: 1.1, type: 'sawtooth', vol: 0.28 }); tone({ f: 130, f2: 60, dur: 1.0, type: 'square', vol: 0.1, delay: 0.05 }); noise({ dur: 0.9, f: 500, f2: 80, vol: 0.2 }); },
    bossHit: function () { tone({ f: 220, f2: 90, dur: 0.18, type: 'sawtooth', vol: 0.2 }); noise({ dur: 0.15, f: 900, f2: 200, vol: 0.2 }); },
    bossDie: function () { tone({ f: 200, f2: 30, dur: 1.4, type: 'sawtooth', vol: 0.3 }); noise({ dur: 1.2, f: 2000, f2: 60, vol: 0.35 }); [0, 0.15, 0.3, 0.45].forEach(function (d, i) { tone({ f: 523 * Math.pow(1.25, i), dur: 0.3, type: 'triangle', vol: 0.15, delay: 1.1 + d }); }); },
    powerDown: function () { tone({ f: 600, f2: 50, dur: 0.7, type: 'sawtooth', vol: 0.2 }); },
    powerUp: function () { tone({ f: 80, f2: 700, dur: 0.5, type: 'triangle', vol: 0.2 }); },
    meow: function () { tone({ f: 500, f2: 900, dur: 0.18, type: 'triangle', vol: 0.15 }); tone({ f: 900, f2: 450, dur: 0.3, type: 'triangle', vol: 0.15, delay: 0.18 }); },
    swap: function () { [0, 0.09, 0.18].forEach(function (d, i) { tone({ f: i % 2 ? 400 : 700, f2: i % 2 ? 700 : 400, dur: 0.1, type: 'square', vol: 0.09, delay: d }); }); },
    hqPing: function () { tone({ f: 1000, dur: 0.1, type: 'sine', vol: 0.18 }); tone({ f: 1000, dur: 0.1, type: 'sine', vol: 0.18, delay: 0.18 }); },
    tick: function () { tone({ f: 1400, dur: 0.03, type: 'square', vol: 0.05 }); },
    jam: function () { tone({ f: 110, dur: 0.06, type: 'square', vol: 0.1 }); },
    beep: function (high) { tone({ f: high ? 880 : 440, dur: high ? 0.4 : 0.15, type: 'square', vol: 0.15 }); },
    win: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone({ f: f, dur: 0.22, type: 'triangle', vol: 0.22, delay: i * 0.12 }); });
    },
    lose: function () {
      noise({ dur: 0.9, f: 1500, f2: 60, vol: 0.4 });
      [392, 330, 262, 196].forEach(function (f, i) { tone({ f: f, dur: 0.3, type: 'sawtooth', vol: 0.18, delay: 0.15 + i * 0.22 }); });
    },
    error: function () {
      tone({ f: 120, dur: 0.25, type: 'sawtooth', vol: 0.2 });
    }
  };

  if (typeof module !== 'undefined') module.exports = NS.Sfx;
})(typeof window !== 'undefined' ? window : globalThis);
