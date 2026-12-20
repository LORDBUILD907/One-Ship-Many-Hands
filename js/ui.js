/* ui.js - small drawing helpers shared by host and phone (no external art). */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // A wobbly paper-cut blob with googly eyes, in the player's color.
  // Character looks: { b: body, h: hat, f: face, a: accessory } as small integers (see LOOK_COUNTS).
  var LOOK_COUNTS = { b: 4, h: 8, f: 6, a: 6 };
  var LOOK_KEYS = ['b', 'h', 'f', 'a'];
  function cleanLook(l) {
    var out = {}, i;
    for (i = 0; i < LOOK_KEYS.length; i++) {
      var k = LOOK_KEYS[i], v = l && Math.floor(Number(l[k]));
      out[k] = (v >= 0 && v < LOOK_COUNTS[k]) ? v : 0;
    }
    return out;
  }
  function randomLook() {
    var out = {};
    LOOK_KEYS.forEach(function (k) { out[k] = Math.floor(Math.random() * LOOK_COUNTS[k]); });
    return out;
  }

  var INKC = '#1d1630';
  var BODIES = [
    'M16 78 C6 58 12 28 38 18 C64 8 90 28 87 55 C85 74 70 90 48 88 C33 87 23 85 16 78Z',      // blob
    'M50 14 C78 14 90 34 90 54 C90 76 72 90 50 90 C28 90 10 76 10 54 C10 34 22 14 50 14Z',    // round
    'M20 22 L80 20 C88 20 90 26 90 32 L88 74 C88 84 82 88 74 88 L26 88 C16 88 12 82 12 74 L12 30 C12 24 14 22 20 22Z', // square
    'M50 6 C62 6 76 40 86 66 C92 82 82 90 68 90 L32 90 C18 90 8 82 14 66 C24 40 38 6 50 6Z'  // tall egg
  ];
  // hats are drawn on top of the head; every one sits around y 4..32
  var HATS = [
    '',
    '<path d="M16 30 Q50 -6 84 30 Q50 22 16 30Z" fill="#2b2540" stroke="' + INKC + '" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="16" r="5" fill="#fff"/><path d="M47 13 l6 6 M53 13 l-6 6" stroke="' + INKC + '" stroke-width="2"/>',   // pirate
    '<path d="M14 34 Q50 8 86 34 L84 26 Q50 -2 16 26Z" fill="#e0302b" stroke="' + INKC + '" stroke-width="4" stroke-linejoin="round"/><path d="M82 28 l12 -6 -2 14z" fill="#e0302b" stroke="' + INKC + '" stroke-width="3" stroke-linejoin="round"/>', // bandana
    '<path d="M20 26 Q50 0 80 26 Z" fill="#fff" stroke="' + INKC + '" stroke-width="4" stroke-linejoin="round"/><rect x="18" y="24" width="64" height="9" rx="3" fill="#1d3c78" stroke="' + INKC + '" stroke-width="4"/><circle cx="50" cy="29" r="3.5" fill="#ffd24a"/>',   // captain
    '<path d="M24 28 L22 6 L36 18 L50 2 L64 18 L78 6 L76 28Z" fill="#ffd24a" stroke="' + INKC + '" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="20" r="3.5" fill="#e0302b"/>',                  // crown
    '<path d="M26 28 Q10 18 24 8 Q26 -2 40 4 Q50 -4 60 4 Q74 -2 76 8 Q90 18 74 28Z" fill="#fff" stroke="' + INKC + '" stroke-width="4" stroke-linejoin="round"/><rect x="26" y="26" width="48" height="7" fill="#e9e4f4" stroke="' + INKC + '" stroke-width="4"/>', // chef
    '<rect x="30" y="0" width="40" height="28" rx="3" fill="#2b2540" stroke="' + INKC + '" stroke-width="4"/><rect x="30" y="18" width="40" height="7" fill="#e0302b"/><rect x="18" y="27" width="64" height="7" rx="3" fill="#2b2540" stroke="' + INKC + '" stroke-width="4"/>', // top hat
    '<path d="M50 -4 L72 32 L28 32Z" fill="#ff7fd0" stroke="' + INKC + '" stroke-width="4" stroke-linejoin="round"/><circle cx="40" cy="22" r="3" fill="#ffe27a"/><circle cx="56" cy="16" r="3" fill="#7be0ff"/><circle cx="50" cy="28" r="3" fill="#fff"/><circle cx="50" cy="-4" r="4" fill="#ffe27a" stroke="' + INKC + '" stroke-width="2"/>' // party
  ];
  function eyesWhite(extra) {
    return '<circle cx="36" cy="48" r="15" fill="#fff" stroke="' + INKC + '" stroke-width="4.5"/><circle cx="66" cy="45" r="12" fill="#fff" stroke="' + INKC + '" stroke-width="4.5"/>' + extra;
  }
  var FACES = [
    // 0 googly
    eyesWhite('<circle cx="40" cy="54" r="7" fill="' + INKC + '"/><circle cx="62" cy="50" r="5.5" fill="' + INKC + '"/><circle cx="42" cy="51" r="2.2" fill="#fff"/><circle cx="63.5" cy="48" r="1.8" fill="#fff"/><path d="M34 72 Q50 85 68 70" stroke="' + INKC + '" stroke-width="5" fill="none" stroke-linecap="round"/>'),
    // 1 happy
    '<ellipse cx="36" cy="48" rx="6" ry="8" fill="' + INKC + '"/><ellipse cx="64" cy="48" rx="6" ry="8" fill="' + INKC + '"/><circle cx="38" cy="45" r="2.2" fill="#fff"/><circle cx="66" cy="45" r="2.2" fill="#fff"/><path d="M30 66 Q50 90 70 66Z" fill="#7a1f3a" stroke="' + INKC + '" stroke-width="4.5" stroke-linejoin="round"/><ellipse cx="22" cy="62" rx="6" ry="4" fill="#ff7b8f" opacity=".6"/><ellipse cx="78" cy="62" rx="6" ry="4" fill="#ff7b8f" opacity=".6"/>',
    // 2 grumpy
    eyesWhite('<circle cx="38" cy="54" r="6" fill="' + INKC + '"/><circle cx="64" cy="51" r="5" fill="' + INKC + '"/><path d="M20 30 L50 42 M84 28 L56 40" stroke="' + INKC + '" stroke-width="6" stroke-linecap="round"/><path d="M34 78 Q50 66 68 77" stroke="' + INKC + '" stroke-width="5" fill="none" stroke-linecap="round"/>'),
    // 3 eyepatch
    '<path d="M10 30 L88 62" stroke="' + INKC + '" stroke-width="4"/><circle cx="64" cy="46" r="12" fill="#fff" stroke="' + INKC + '" stroke-width="4.5"/><circle cx="62" cy="49" r="5.5" fill="' + INKC + '"/><ellipse cx="36" cy="48" rx="15" ry="14" fill="#2b2540" stroke="' + INKC + '" stroke-width="4.5"/><path d="M34 74 Q50 84 68 72" stroke="' + INKC + '" stroke-width="5" fill="none" stroke-linecap="round"/>',
    // 4 sunglasses
    '<rect x="16" y="38" width="30" height="20" rx="6" fill="#15102a" stroke="' + INKC + '" stroke-width="4"/><rect x="54" y="38" width="30" height="20" rx="6" fill="#15102a" stroke="' + INKC + '" stroke-width="4"/><path d="M46 44 H54" stroke="' + INKC + '" stroke-width="4"/><path d="M20 42 l8 0 M58 42 l8 0" stroke="#fff" stroke-width="3" opacity=".6" stroke-linecap="round"/><path d="M36 72 Q52 80 68 68" stroke="' + INKC + '" stroke-width="5" fill="none" stroke-linecap="round"/>',
    // 5 surprised
    eyesWhite('<circle cx="36" cy="49" r="5" fill="' + INKC + '"/><circle cx="66" cy="46" r="4" fill="' + INKC + '"/><ellipse cx="52" cy="74" rx="8" ry="10" fill="#7a1f3a" stroke="' + INKC + '" stroke-width="4.5"/>')
  ];
  var ACCS = [
    '',
    '<path d="M18 66 Q14 92 50 96 Q86 92 82 66 Q66 80 50 76 Q34 80 18 66Z" fill="#7a4a24" stroke="' + INKC + '" stroke-width="4" stroke-linejoin="round"/>',   // beard
    '<path d="M50 70 Q36 62 26 72 Q38 76 50 72 Q62 76 74 72 Q64 62 50 70Z" fill="#3a2418" stroke="' + INKC + '" stroke-width="3" stroke-linejoin="round"/>',   // mustache
    '<circle cx="12" cy="64" r="7" fill="none" stroke="#ffd24a" stroke-width="4"/>',                                                                           // earring
    '<path d="M70 28 L80 50" stroke="#e0302b" stroke-width="4" stroke-linecap="round"/><path d="M68 38 l9 -4 M72 46 l9 -4" stroke="#e0302b" stroke-width="3" stroke-linecap="round"/>', // scar
    '<ellipse cx="86" cy="64" rx="10" ry="13" fill="#e0302b" stroke="' + INKC + '" stroke-width="3.5"/><circle cx="88" cy="48" r="8" fill="#e0302b" stroke="' + INKC + '" stroke-width="3.5"/><path d="M92 46 l8 4 -8 3z" fill="#ffd24a" stroke="' + INKC + '" stroke-width="2"/><circle cx="87" cy="46" r="2" fill="#fff"/><path d="M84 76 l-4 14 M90 76 l2 14" stroke="#2f8cff" stroke-width="4" stroke-linecap="round"/>' // parrot
  ];
  // the accessory is drawn above the face for beard/mustache/parrot, underneath nothing: one pass is enough
  function avatar(color, look) {
    var c = esc(color), l = cleanLook(look);
    var body = BODIES[l.b];
    return '' +
      '<svg class="avatar" viewBox="-8 -8 116 116" width="100" height="100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="' + body + '" fill="#1d1630" opacity=".35" transform="translate(3 5)"/>' +
      '<path d="' + body + '" fill="' + c + '" stroke="#1d1630" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M22 44 C22 30 32 22 44 20" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".4"/>' +
      FACES[l.f] + ACCS[l.a] + HATS[l.h] +
      '</svg>';
  }

  // Draws a QR code on a canvas using the qrcode-generator library. Returns false if unavailable.
  function drawQR(canvas, text) {
    if (typeof root.qrcode !== 'function') return false;
    try {
      var qr = root.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      var n = qr.getModuleCount(), quiet = 2;
      var cell = Math.max(4, Math.floor(512 / (n + quiet * 2)));
      var size = (n + quiet * 2) * cell;
      canvas.width = size; canvas.height = size;
      var g = canvas.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
      g.fillStyle = '#1a1a1a';
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (qr.isDark(r, c)) g.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
        }
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  // Small marker-style icons for the tutorial and the steering panel.
  var K = '#1d1630';
  var ICONS = {
    ship: '<svg viewBox="0 0 100 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M40 102 Q50 132 60 102Z" fill="#ffcf3f" stroke="' + K + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M44 102 Q50 122 56 102Z" fill="#fff3d6"/>' +
      '<path d="M32 62 L6 108 L32 98Z M68 62 L94 108 L68 98Z" fill="#2f8cff" stroke="' + K + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M14 98 L30 92 M86 98 L70 92" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M44 96 L50 70 L56 96Z" fill="#ffcf3f" stroke="' + K + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M28 54 L28 102 L72 102 L72 54Z" fill="#d9a35f" stroke="' + K + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M32 84 H68 M32 91 H68 M32 98 H68" stroke="#a56f35" stroke-width="2.5"/>' +
      '<path d="M28 56 L50 6 L72 56Z" fill="#ff4a3d" stroke="' + K + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M40 40 L50 16" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="50" cy="70" r="16" fill="#bfe6ff" stroke="' + K + '" stroke-width="5"/>' +
      '<circle cx="44" cy="68" r="6.5" fill="#fff" stroke="' + K + '" stroke-width="3"/><circle cx="57" cy="68" r="5.5" fill="#fff" stroke="' + K + '" stroke-width="3"/>' +
      '<circle cx="45" cy="70" r="2.8" fill="' + K + '"/><circle cx="56" cy="70" r="2.3" fill="' + K + '"/>' +
      '<rect x="60" y="86" width="22" height="9" fill="#ffe27a" stroke="' + K + '" stroke-opacity=".4" stroke-width="2" transform="rotate(-12 71 90)"/></svg>',
    steering: '<svg viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M10 40 L38 14 L38 30 L82 30 L82 14 L110 40 L82 66 L82 50 L38 50 L38 66Z" fill="#46b8ff" stroke="' + K + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M44 36 H76" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/></svg>',
    cannon: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="31" fill="#ff7a59" stroke="' + K + '" stroke-width="5"/>' +
      '<circle cx="50" cy="50" r="17" fill="#fff3d6" stroke="' + K + '" stroke-width="4"/>' +
      '<path d="M50 6 V30 M50 70 V94 M6 50 H30 M70 50 H94" stroke="' + K + '" stroke-width="6" stroke-linecap="round"/>' +
      '<circle cx="50" cy="50" r="6" fill="#e0302b" stroke="' + K + '" stroke-width="3"/></svg>',
    shields: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M12 66 A42 42 0 0 1 88 66" fill="none" stroke="' + K + '" stroke-width="18" stroke-linecap="round"/>' +
      '<path d="M12 66 A42 42 0 0 1 88 66" fill="none" stroke="#2fe0c0" stroke-width="10" stroke-linecap="round"/>' +
      '<path d="M22 54 A34 34 0 0 1 42 38" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="50" cy="76" r="12" fill="#d9a35f" stroke="' + K + '" stroke-width="5"/></svg>',
    engine: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M58 6 L22 56 H46 L38 94 L80 40 H54Z" fill="#ffcf3f" stroke="' + K + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M54 18 L34 48" stroke="#fff" stroke-opacity=".6" stroke-width="4" stroke-linecap="round"/></svg>',
    repair: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M70 10 A22 22 0 0 0 52 40 L12 80 L22 90 L62 50 A22 22 0 0 0 90 30 L76 44 L62 38 L56 24Z" fill="#b88bff" stroke="' + K + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<circle cx="20" cy="82" r="4" fill="#fff" stroke="' + K + '" stroke-width="2.5"/></svg>',
    radar: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="40" fill="#0f3a2a" stroke="' + K + '" stroke-width="5"/>' +
      '<circle cx="50" cy="50" r="24" fill="none" stroke="#7dffb0" stroke-width="3"/><circle cx="50" cy="50" r="10" fill="none" stroke="#7dffb0" stroke-width="3"/>' +
      '<path d="M50 50 L80 26" stroke="#7dffb0" stroke-width="5" stroke-linecap="round"/>' +
      '<circle cx="64" cy="66" r="7" fill="#ff7fd0" stroke="#fff" stroke-width="2.5"/></svg>'
  };
  var ICONS_P = {
    ship: '<svg viewBox="0 0 100 130" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M50 6 C66 24 82 50 82 82 C82 106 70 118 56 120 H44 C30 118 18 106 18 82 C18 50 34 24 50 6Z" fill="#7a4a22" stroke="' + K + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M50 20 C62 36 72 56 72 82 C72 98 64 108 54 110 H46 C36 108 28 98 28 82 C28 56 38 36 50 20Z" fill="#e0b070"/>' +
      '<path d="M40 40 V104 M50 30 V108 M60 40 V104" stroke="#a56f35" stroke-width="2.5"/>' +
      '<path d="M4 62 L24 50 L24 90Z M96 62 L76 50 L76 90Z" fill="#fbf0d2" stroke="' + K + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M20 52 Q50 44 80 52 L82 84 Q50 92 18 84Z" fill="#f4e7c3" stroke="' + K + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<circle cx="50" cy="64" r="13" fill="#fff" stroke="' + K + '" stroke-width="3.5"/>' +
      '<circle cx="45" cy="63" r="5" fill="#fff" stroke="' + K + '" stroke-width="2.5"/><circle cx="56" cy="63" r="4.5" fill="#fff" stroke="' + K + '" stroke-width="2.5"/>' +
      '<circle cx="46" cy="64.5" r="2.2" fill="' + K + '"/><circle cx="55" cy="64.5" r="2" fill="' + K + '"/>' +
      '<path d="M37 54 H63 L61 49 H39Z" fill="#e0302b" stroke="' + K + '" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M44 73 H56" stroke="' + K + '" stroke-width="3" stroke-linecap="round"/>' +
      '<rect x="44" y="92" width="12" height="12" rx="2" fill="#ffe27a" stroke="' + K + '" stroke-width="3"/></svg>',
    steering: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<g stroke="' + K + '" stroke-width="5" stroke-linecap="round"><path d="M50 8 V92 M8 50 H92 M20 20 L80 80 M80 20 L20 80"/></g>' +
      '<circle cx="50" cy="50" r="30" fill="none" stroke="' + K + '" stroke-width="16"/>' +
      '<circle cx="50" cy="50" r="30" fill="none" stroke="#d9a35f" stroke-width="8"/>' +
      '<circle cx="50" cy="50" r="9" fill="#ffcf3f" stroke="' + K + '" stroke-width="4"/></svg>',
    engine: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M26 14 Q10 50 26 86 H74 Q90 50 74 14Z" fill="#a56a30" stroke="' + K + '" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M16 34 H84 M14 66 H86" stroke="' + K + '" stroke-width="5"/><path d="M16 34 H84 M14 66 H86" stroke="#ffcf3f" stroke-width="2.5"/>' +
      '<path d="M32 22 Q22 50 32 78" stroke="#fff" stroke-opacity=".4" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<path d="M50 14 Q54 4 62 6" stroke="' + K + '" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="64" cy="6" r="4" fill="#ff7a2b"/></svg>',
    repair: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M22 90 L58 46" stroke="' + K + '" stroke-width="16" stroke-linecap="round"/><path d="M22 90 L58 46" stroke="#c98f47" stroke-width="8" stroke-linecap="round"/>' +
      '<rect x="40" y="14" width="46" height="26" rx="5" transform="rotate(40 63 27)" fill="#b88bff" stroke="' + K + '" stroke-width="5"/></svg>',
    radar: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M12 78 L58 40" stroke="' + K + '" stroke-width="22" stroke-linecap="round"/><path d="M12 78 L58 40" stroke="#e0a93a" stroke-width="13" stroke-linecap="round"/>' +
      '<path d="M54 44 L86 18" stroke="' + K + '" stroke-width="26" stroke-linecap="round"/><path d="M54 44 L86 18" stroke="#ff7fd0" stroke-width="17" stroke-linecap="round"/>' +
      '<path d="M30 68 L40 60" stroke="' + K + '" stroke-width="5"/><circle cx="88" cy="16" r="7" fill="#bfe6ff" stroke="' + K + '" stroke-width="4"/></svg>'
  };

  function icon(name) {
    var rocket = NS.Theme && NS.Theme.isRocket();
    return (!rocket && ICONS_P[name]) || ICONS[name] || '';
  }

  NS.Ui = { esc: esc, avatar: avatar, cleanLook: cleanLook, randomLook: randomLook, LOOK_COUNTS: LOOK_COUNTS, drawQR: drawQR, icon: icon };
  if (typeof module !== 'undefined') module.exports = NS.Ui;
})(typeof window !== 'undefined' ? window : globalThis);
