/* config.js - shared constants. Loaded first by every page. */
(function (root) {
  var NS = (root.OneShip = root.OneShip || {});

  // Theme: 'pirate' (default) or 'rocket' (the hidden easter egg). The host decides; phones follow it.
  // Switch: ?theme=rocket on the host, or tap the title five times on the lobby screen.
  var themeListeners = [], theme = 'pirate';
  function lsTheme(get, val) {
    try { if (get) return root.localStorage.getItem('oneship.theme'); root.localStorage.setItem('oneship.theme', val); } catch (e) { /* storage blocked */ }
    return null;
  }
  function applyAttr() { if (root.document && root.document.documentElement) root.document.documentElement.setAttribute('data-theme', theme); }
  NS.Theme = {
    get: function () { return theme; },
    set: function (name, remember) {
      if (name !== 'pirate' && name !== 'rocket') return;
      if (remember) lsTheme(false, name);
      if (name === theme) return;
      theme = name; applyAttr();
      themeListeners.forEach(function (fn) { fn(theme); });
    },
    toggle: function () { this.set(theme === 'pirate' ? 'rocket' : 'pirate', true); },
    onChange: function (fn) { themeListeners.push(fn); },
    isRocket: function () { return theme === 'rocket'; }
  };
  (function () {
    var q = null;
    try { q = new URLSearchParams(root.location.search).get('theme'); } catch (e) { /* node */ }
    var saved = q || lsTheme(true);
    if (saved === 'rocket' || saved === 'pirate') theme = saved;
    if (q) lsTheme(false, theme);
    applyAttr();
  })();

  NS.Config = {
    // Prefix for PeerJS ids on the shared public broker (avoids clashes with other apps).
    PEER_PREFIX: 'oneship-hands-v1-',
    // No I or O (look like 1 and 0).
    CODE_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
    CODE_LENGTH: 4,

    MAX_PLAYERS: 6,
    MIN_PLAYERS: 2,
    NAME_MAX: 12,

    COLORS: [
      '#ff4d4d', // red
      '#ff9f1c', // orange
      '#ffe14d', // yellow
      '#3ddc84', // green
      '#2ec4b6', // teal
      '#4d8dff', // blue
      '#a66bff', // purple
      '#ff6bcb'  // pink
    ],

    STATIONS: ['steering', 'shields', 'cannon', 'engine', 'repair', 'radar'],

    // Heartbeat: phones ping the host; silence longer than DEAD_MS = disconnected.
    PING_MS: 2000,
    DEAD_MS: 8000,

    // null = use PeerJS defaults (Google STUN + PeerJS free TURN).
    // Set to an array like [{urls:'stun:...'}] to override.
    ICE_SERVERS: null,

    // A saved phone session older than this is ignored (ms).
    SESSION_MAX_AGE: 6 * 60 * 60 * 1000,

    // ---- game tuning (all numbers in world units: the playfield is W x H) ----
    GAME: {
      W: 1600, H: 900,
      WAVES: 8,
      WAVE_SECONDS: 30,
      HULL: 100,
      SHIP_Y: 650, SHIP_R: 80, SHIP_SPEED: 900,
      SHIP_SCALE: 1.6,           // how big the cardboard ship is drawn (hitbox follows SHIP_R)
      AUTO_STEER_SPEED: 0.35,    // autopilot flies at 35% speed, sees little, reacts slowly
      AUTO_FIRE_EVERY: 1.3,      // autopilot gunner: one sloppy shot every ~1.3 s
      AIM_MAX: 1.2, AIM_SLEW: 7, // radians, radians/second
      BARREL_PIVOT: 100, BARREL_LEN: 118,
      BULLET_SPEED: 1200, BULLET_LIFE: 1.4, BULLET_R: 10, FIRE_CD: 0.16,
      HEAT_PER_SHOT: 0.2, HEAT_DECAY: 0.3, HEAT_UNLOCK: 0.45,
      BRIEFING_MS: 6500, COUNTDOWN_S: 3,
      // between waves: 3 s warning, then the swap (waits for tutorials, at most BREAK_MAX)
      BREAK_MIN: 3, BREAK_MAX: 6.5, TUT_SECS_NEW: 5, TUT_SECS_SEEN: 3,
      // power (Engine makes it, Shields and Cannon use it)
      START_POWER: 60, POWER_MAX: 100, POWER_IDLE_SHIELD: 1.5, POWER_PER_BLOCK: 6, POWER_PER_SHOT: 1.5,
      PUMP_GOOD: 3.5, PUMP_BAD: 1, PUMP_GAP: 0.08, AUTO_POWER: 3,
      // shields and enemy fire
      SHIELD_R: 135, SHIELD_HALF: 0.62, SHIELD_SLEW: 9, AUTO_SHIELD_SPEED: 0.4,
      DRONE_HP: 2, DRONE_LIFE: 9, BOLT_SPEED: 430, BOLT_R: 13, BOLT_DMG: 7,
      // repair, radar
      REPAIR_PERFECT: 2, REPAIR_PARTIAL: 0.5, REPAIR_GAP: 0.7, AUTO_REPAIR: 0.4,
      GHOST_REVEAL: 280, WAVE_BONUS: 100,
      // the boss (last wave): ends when it dies, not on the clock
      BOSS_HP_BASE: 10, BOSS_HP_PER: 1, BOSS_R: 120, BOSS_Y: 245, BOSS_ENTER: 2.2, BOSS_SWAY: 470, BOSS_SPEED: 0.55,
      BOSS_BOLT_EVERY: 4.4, BOSS_ROCK_EVERY: 8, BOSS_SCORE: 500,
      // random events (at most one per wave, never on wave 1 or the boss wave)
      EVENT_CHANCE: 0.75, EVENT_MIN_T: 6, EVENT_MAX_T: 15,
      SWAP_SECONDS: 12, CAT_SECONDS: 10, CUT_SECONDS: 7, HQ_SECONDS: 8,
      // secret agendas
      AGENDA_POINTS: 100, AGENDA_PARTIAL: 50, GUESS_POINTS: 50, GUESS_SECONDS: 30
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
