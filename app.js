/* English Puzzle — screens and everything the player touches.
 *
 * The engine (engine.js) judges words; this file owns the DOM: the opening,
 * the mode screen, the board animation, the word book, the settings and the
 * PRO sheet. Nothing here reaches the network; every record stays in
 * localStorage on the device.
 */
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);
  const qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* The pace of a clear. 標準 is the gentle, child-friendly one; テンポアップ
   * shortens every wait (430ms → 200ms before an automatic clear) and the CSS
   * side shortens the clear / drop animations with html[data-tempo="up"]. */
  const TEMPO = {
    normal: { confirm: 430, waitWord: 1200, waitMiss: 750, manualWait: 750, wrongHead: 1400,
      preClear: 220, burst: 360, popup: 850, vanish: 260, refill: 80, fall: 300,
      popupHide: 1000, popupClear: 1300, note: 420, resetModal: 780,
      blastPre: 950, blastFall: 360, blastBurst: 360, blastPopup: 850,
      blastVanish: 260, blastRefill: 80, blastFall2: 300 },
    up: { confirm: 200, waitWord: 700, waitMiss: 480, manualWait: 480, wrongHead: 850,
      preClear: 110, burst: 230, popup: 600, vanish: 170, refill: 50, fall: 200,
      popupHide: 730, popupClear: 980, note: 260, resetModal: 430,
      blastPre: 720, blastFall: 260, blastBurst: 240, blastPopup: 600,
      blastVanish: 170, blastRefill: 50, blastFall2: 200 },
  };
  const tempoMs = () => TEMPO[S.settings.tempo] || TEMPO.normal;
  function applyTempo() {
    document.documentElement.setAttribute('data-tempo', S.settings.tempo === 'up' ? 'up' : 'normal');
  }

  const VERSION = '1.0.0';
  const KEY_SETTINGS = 'mr.settings.v1';
  const KEY_RECORDS = 'mr.records.v1';
  const KEY_PRO = 'mr.pro.v1';

  /* ============================================================
     settings + records
     ============================================================ */
  /* Build 114: English is the free language and 7×7 the standard board, so the
   * free choice comes first. ひらがな and the other six languages, and the 5×5 /
   * 6×6 boards, are PRO. */
  const PLAY_LANGS = [
    { code: 'en', label: 'English', free: true },
    { code: 'ja', label: 'ひらがな', free: false },
    { code: 'ko', label: '한국어', free: false },
    { code: 'es', label: 'Español', free: false },
    { code: 'fr', label: 'Français', free: false },
    { code: 'de', label: 'Deutsch', free: false },
    { code: 'it', label: 'Italiano', free: false },
    { code: 'pt', label: 'Português', free: false },
  ];
  const SIZES = [
    { size: 7, key: 'size.long', free: true },
  ];
  const FREE_LANG = 'en';
  const FREE_SIZE = 7;
  const langFree = (code) => {
    const row = PLAY_LANGS.find((l) => l.code === code);
    return Boolean(row && row.free);
  };
  const sizeFree = (size) => SIZES.some((s2) => s2.size === size && s2.free);

  /* `size` is the board (5/6/7). `text` is the player's own text size. They
   * used to share the one `size` key, so picking 特大 in the settings turned
   * the board size into 'xlarge' and the start button then held PRO up. */
  const TEXT_STEPS = ['normal', 'large', 'xlarge'];
  const defaultSettings = () => ({
    uiLang: '',
    /* Build 114: first launch plays English on the 7×7 board, with the meaning
     * shown in Japanese. */
    playLang: 'en',
    mean: 'ja',
    reverse: false,
    mode: 'endless',
    size: 7,
    text: 'normal',
    sound: true,
    bgm: true,
    vibe: true,
    /* Build 108: OFF by default — a word clears by itself as soon as it is made.
     * ON brings the 確定 button back for players learning the game. */
    manualConfirm: false,
    /* 標準 is the gentle pace for children; テンポアップ clears and drops
     * faster for the puzzle-game feel. */
    tempo: 'normal',
  });

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const v = JSON.parse(raw);
      return v && typeof v === 'object' ? v : fallback;
    } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  /* Reads the save file of any version: a stored text size ('normal'/'large'/
   * 'xlarge') moves to `text` and the board goes back to 6×6. */
  function loadSettings() {
    const raw = readJson(KEY_SETTINGS, {}) || {};
    const s = Object.assign(defaultSettings(), raw);
    const legacy = raw.size;
    const legacyText = TEXT_STEPS.includes(legacy) ? legacy : null;
    const board = Number(raw.size);
    s.size = FREE_SIZE;
    s.reverse = false;
    s.text = TEXT_STEPS.includes(raw.text) ? raw.text : (legacyText || 'normal');
    if (!PLAY_LANGS.some((l) => l.code === s.playLang)) s.playLang = FREE_LANG;
    if (!['ja', 'en', 'self', 'off'].includes(s.mean)) s.mean = 'ja';
    if (!['endless', 'time'].includes(s.mode)) s.mode = 'endless';
    s.manualConfirm = raw.manualConfirm === true;
    if (!['normal', 'up'].includes(s.tempo)) s.tempo = 'normal';
    return s;
  }

  const S = {
    settings: loadSettings(),
    records: Object.assign({ best: {}, book: {}, senses: {} }, readJson(KEY_RECORDS, {})),
    pro: Object.assign({ owned: false, checked: 0 }, readJson(KEY_PRO, {})),
    screen: 'open',
    game: null,
    tiles: [],
    drag: null,
    busy: false,
    lastWords: [],
    timer: 0,
    deadline: 0,
    remaining: 60,
    running: false,
    paused: false,
    hintsLeft: 3,
    toastTimer: 0,
    bestThisRound: false,
    nativeScale: 0,
    sel: null,
    hover: null,
    dragFrom: null,
    pendingConfirm: 0,
    endedShown: false,
    sheetPausedAt: 0,
    /* Build 117: a round left from the ‹ menu, kept so ホーム can offer
     * つづきから with the same score and board. */
    resume: null,
    /* The last finished round, for the スコア記録 sheet and シェア. */
    lastResult: null,
  };

  const esc = (s2) => String(s2 == null ? '' : s2).replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  if (!S.settings.uiLang) S.settings.uiLang = MR_I18N.normalize((navigator.language || 'ja'));
  S.settings.uiLang = MR_I18N.normalize(S.settings.uiLang);

  const saveSettings = () => writeJson(KEY_SETTINGS, S.settings);
  const saveRecords = () => writeJson(KEY_RECORDS, S.records);
  const savePro = () => writeJson(KEY_PRO, S.pro);

  const t = (key) => MR_I18N.t(S.settings.uiLang, key);

  const isPro = () => Boolean(S.pro.owned);

  /* A free play choice has to survive everything the save file can hold: a
   * mode that was free in an older build, a PRO choice whose purchase is no
   * longer confirmed, a text size saved into the board field. Whatever is
   * left, the start button plays. */
  function fitSettings() {
    let changed = false;
    if (S.settings.reverse) { S.settings.reverse = false; changed = true; }
    if (Number(S.settings.size) !== FREE_SIZE) { S.settings.size = FREE_SIZE; changed = true; }
    S.settings.size = Number(S.settings.size);
    if (!TEXT_STEPS.includes(S.settings.text)) { S.settings.text = 'normal'; changed = true; }
    if (!PLAY_LANGS.some((l) => l.code === S.settings.playLang)) { S.settings.playLang = FREE_LANG; changed = true; }
    if (!['endless', 'time'].includes(S.settings.mode)) { S.settings.mode = 'endless'; changed = true; }
    if (!['normal', 'up'].includes(S.settings.tempo)) { S.settings.tempo = 'normal'; changed = true; }
    if (!isPro()) {
      if (!langFree(S.settings.playLang)) { S.settings.playLang = FREE_LANG; changed = true; }
      if (!sizeFree(S.settings.size)) { S.settings.size = FREE_SIZE; changed = true; }
    }
    if (changed) saveSettings();
    return changed;
  }

  /* ---------- records ---------- */
  function bestKey(mode, lang) { return mode + '.' + (lang || S.settings.playLang); }
  function bestValue(mode, lang) {
    const v = S.records.best[bestKey(mode, lang)];
    return typeof v === 'number' ? v : 0;
  }
  function bestOf(mode) {
    return bestValue(mode);
  }
  function recordBest(mode, score, lang) {
    if (score <= 0 || score <= bestValue(mode, lang)) return false;
    S.records.best[bestKey(mode, lang)] = score;
    saveRecords();
    return true;
  }

  /* Build 117: ラウンドがおわったときのスコアを残す（ベストだけでなく履歴も）。
   * 6手つかいきり・時間ぎれ・あきらめた ラウンドの 3つがここに入る。 */
  function addHistory(entry) {
    if (!entry || !(entry.s > 0)) return;
    const list = Array.isArray(S.records.history) ? S.records.history : [];
    list.unshift(Object.assign({ t: Date.now() }, entry));
    S.records.history = list.slice(0, 20);
    saveRecords();
  }
  function historyOf(mode) {
    const list = Array.isArray(S.records.history) ? S.records.history : [];
    return list.filter((h) => h && typeof h.s === 'number' && (!mode || h.m === mode));
  }

  /* Throws away a paused round (a new game started instead of つづきから),
   * keeping its score in the records. */
  function dropResume(record) {
    const r = S.resume;
    S.resume = null;
    if (!r || !record || !(r.snap.score > 0)) return;
    recordBest(r.snap.mode, r.snap.score, r.snap.lang);
    addHistory({ s: r.snap.score, w: r.snap.found.length, c: r.snap.bestChain, m: r.snap.mode, l: r.snap.lang, t: r.at });
  }
  function bookOf(lang) {
    const list = S.records.book[lang];
    return Array.isArray(list) ? list : [];
  }
  /* records.senses[lang][word] = how many meanings of the word have been seen.
   * Old saves have only records.book, so a found word counts as one meaning. */
  function senseBookOf(lang) {
    const m = S.records.senses && S.records.senses[lang];
    return m && typeof m === 'object' ? m : {};
  }
  function discoveredSenses(lang, word) {
    const n = Number(senseBookOf(lang)[word] || 0);
    return Math.max(n, bookOf(lang).includes(word) ? 1 : 0);
  }
  function bookAdd(lang, items) {
    const list = bookOf(lang);
    const set = new Set(list);
    const senseMap = senseBookOf(lang);
    let added = 0, senses = 0;
    for (const item of items) {
      const w = typeof item === 'string' ? item : item.word;
      const sense = typeof item === 'string' ? 0 : (item.sense || 0);
      if (!set.has(w)) { set.add(w); list.push(w); added++; }
      const next = Math.max(sense + 1, Number(senseMap[w] || 0));
      if (next > Number(senseMap[w] || 0)) { senseMap[w] = next; senses++; }
    }
    if (added) S.records.book[lang] = list;
    if (senses) {
      S.records.senses = S.records.senses || {};
      S.records.senses[lang] = senseMap;
    }
    if (added || senses) saveRecords();
    return added;
  }

  /* ============================================================
     text size: our three steps, raised by the iPhone setting
     ============================================================ */
  function effectiveSize() {
    const user = TEXT_STEPS.indexOf(S.settings.text);
    return TEXT_STEPS[Math.max(user, S.nativeScale, 0)] || 'normal';
  }
  function applySize() {
    const size = effectiveSize();
    document.documentElement.setAttribute('data-size', size);
    qsa('#szSeg button').forEach((b) => b.classList.toggle('on', b.dataset.size === S.settings.text));
    if (S.game) renderHud();
    const native = $('szNative');
    if (native) native.hidden = S.nativeScale === 0;
  }

  /* ============================================================
     native shell: haptics + iPhone text size (Capacitor only)
     ============================================================ */
  const Native = (() => {
    function plugin() {
      const cap = window.Capacitor;
      return cap && cap.Plugins && cap.Plugins.NativeShell && typeof cap.Plugins.NativeShell.haptic === 'function'
        ? cap.Plugins.NativeShell
        : null;
    }
    return {
      available: () => Boolean(plugin()),
      async haptic(kind) {
        if (!S.settings.vibe) return;
        const p = plugin();
        if (p) {
          try { await p.haptic({ kind: kind || 'light' }); return; } catch (e) { /* fall through */ }
        }
        if (navigator.vibrate) {
          try { navigator.vibrate(kind === 'success' ? [12, 40, 18] : kind === 'warning' ? [22] : [8]); } catch (e) { /* noop */ }
        }
      },
      async textScale() {
        const p = plugin();
        if (!p || typeof p.textScale !== 'function') return 0;
        try {
          const r = await p.textScale();
          const n = Number(r && r.step);
          return Number.isFinite(n) ? Math.max(0, Math.min(2, Math.round(n))) : 0;
        } catch (e) { return 0; }
      },
    };
  })();

  /* ============================================================
     sound: effects and a quiet BGM, all generated (no assets)
     ============================================================ */
  const Audio2 = (() => {
    let ctx = null;

    function ac() {
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        ctx = new C();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }

    function blip(freq, when, dur, gain, type) {
      const c = ac();
      if (!c) return;
      const t0 = c.currentTime + when;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'triangle';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }

    const rewardSample = 'data:audio/mpeg;base64,SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/83DAAAAAAAAAAAAASW5mbwAAAA8AAAAOAAAE/wA0NDQ0NDQ0Q0NDQ0NDQ1NTU1NTU1NjY2NjY2NjcnJycnJycoKCgoKCgoKSkpKSkpKSoaGhoaGhoaGxsbGxsbGxwcHBwcHBwdDQ0NDQ0NDg4ODg4ODg8PDw8PDw8P////////8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJARJAAAAAAAABP9E52XqAAAAAAAAAAAAAAAAAP/zMMQADhg+6H9GGAJKW20bcAXd3d2xABgMLJp28oUBDicPvT4Y4DfpBDl393+UBAEAQBMHwfB8PggCAIS4f/KAmD4Pg+oigAKQBgMCgf/zMsQIEADWzlmZUAAAwDhJzfjYf8lcPhwsma8ZMAI5lBmvONZeG4AaAJAK/isIoRX5CPR6d/j4fEI9HvxEFQV/lgqCqhICFG0tKWhGQJj/8zDEChDYZlQB3hAAwTQbjClD8MRMEoxZwRDApQQPRxPEzEBrzEwDfMJgEMwAQCjAfAcEgMgwAFca71OI3KK9IGgo0pNdVXABP/twAJ3/8zLEBw/ojtJY3rCjo5Y77KFp6yf5EJPNzH7chBGee7iMcLOnkdnLGAboRIweABLLcJlsKYc4sDQJF6S7kpVGVRlqgZXiGlIZf5/X6aaW//MwxAkP0IJUAM+0ZGjITM+ww7ApSFZjAAAnMDsGww6CuzqmSmMUwIUwNQIGEGjJAvqDgL6PNROVDOOFezsBFhrlZGoMAByUAAGJd3eY//MwxAoQmJaBuEc0LWkIqLvYmxNQxAQZEbBkbVmQxKYvD4cVNDPPetLCAzwouItSzK0AiRCmj8Y08bjdPYcPw/AAAPSAFTcgBh3b8AL1//MyxAgQkKLKeA7YHyqGlTKmfr60qppUwJQZ+n2WFBAGACqwYmsnGOpszSbIlmaFaV1OraiqoKu0KXDIxMXZheDDegor8XcVCqP2eo7cgv/zMMQHDnCiUACfsGjUUAwR5Z9phfMwMAQjIggRMI4AgbWmYoW4qr0k3sWO+k26EZnqWd7WvMEIXB/RdK///7lCWgBeH/AC+RlWqzUphv/zMMQOEejG2ngPNFedn/72wuaFxSnpK8wOmQGIMxW7DvEiMSHExuJjlJzbhB6aUOBY+HCC6bXHbiElmqazavBhaKErJElKEDI/ZLV2xf/zMsQHDqiqWCCXcFQ87DzWYAgeHvdJ1vVSaG6iuhkAASCphMNB0HyhmkMhgyBZiUXDSoVQWO5EKvWgWF3f//9Vg4ABW//+nqqWJyIQI3P/8zDEDg3w2nQ4bzDFaEKAUxFIQc0VfqVpFpFoOJgLsXyZ4hF2QMQdx343Ty/VJSUlgfwQZ7AhQAn4ADv//szBmZntNASJy7wABStcmW7/8zLEFw4Q6oh4OPSlpS7LDUTTtIT2vgEKadXhp/n+Yczp/pd2rTU1rJ4KDPmBVR9IMtpooaywSBiKOUSJVr1Vd5mceUZBQm9XZzdZEwsZ//MwxCAOKMI8AHm0OExzYAVUmwIvyu13qz/PW7EQNPh38V///3IUFZZY6DigoYKCBhA6EayyyqyywOgsUFDBRURhjxYWFmm///xUVFUg//MwxCgNEKD4IhjGTFFRUV+LCwsJDYSFhapMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
    function playRewardSample() {
      try { const sample = new Audio(rewardSample); sample.volume = 0.45; sample.play().catch(() => {}); } catch(e) {}
    }
    function play(name, level) {
      if (!S.settings.sound || (name === 'clear' && level < 5) || (name === 'chain' && level < 3)) return;
      const c = ac();
      if (!c) return;
      try {
        if (name === 'clear') {
          const steps = [0, 4, 7, 12, 16, 19];
          const n = Math.min(6, 2 + Math.floor((level - 5) / 2));
          for (let i = 0; i < n; i++) blip(523.25 * Math.pow(2, steps[i] / 12), i * 0.12, 0.44, 0.055, 'triangle');
        } else if (name === 'chain') {
          const steps = [0, 2, 4, 7, 9, 12];
          const n = level >= 12 ? 6 : level >= 10 ? 5 : level >= 8 ? 4 : level >= 5 ? 3 : 2;
          const base = 440 * Math.pow(2, Math.min(level - 3, 9) / 12);
          for (let i = 0; i < n; i++) blip(base * Math.pow(2, steps[i] / 12), i * 0.12, 0.46, 0.055, 'triangle');
        } else if (name === 'tap') {
          blip(880, 0, 0.06, 0.03, 'sine');
        } else if (name === 'move') {
          blip(392, 0, 0.05, 0.02, 'sine');
        } else if (name === 'miss') {
          blip(196, 0, 0.12, 0.035, 'sawtooth');
        } else if (name === 'win') {
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(f, i * 0.09, 0.28, 0.05));
        } else if (name === 'itemRewardV' || name === 'itemRewardH' || name === 'itemRewardX') {
          playRewardSample();
          const notes = name === 'itemRewardV' ? [392,523,784,1047] : name === 'itemRewardH' ? [1047,784,523,659] : [523,659,784,1047,1319];
          notes.forEach((f,j)=>blip(f,j*0.085,0.26,0.035,'triangle'));
          if(name==='itemRewardX') blip(196,0.1,0.38,0.03,'sine');
        } else if (name === 'itemReward') {
          playRewardSample();
          [523,784,1047].forEach((f,i)=>blip(f,i*0.09,0.28,0.038));
        } else if (name === 'rocketV' || name === 'rocketH' || name === 'rocketX') {
          const o=c.createOscillator(), g=c.createGain(), t0=c.currentTime;
          o.type='triangle'; o.frequency.setValueAtTime(name==='rocketH'?1150:180,t0);
          o.frequency.exponentialRampToValueAtTime(name==='rocketH'?190:1350,t0+0.65);
          g.gain.setValueAtTime(0.065,t0); g.gain.exponentialRampToValueAtTime(0.0001,t0+0.85);
          o.connect(g).connect(c.destination);o.start(t0);o.stop(t0+0.9);
          [440,660,880].forEach((f,i)=>blip(f,0.15+i*0.18,0.35,0.05));
          if(name==='rocketX'){playRewardSample();blip(110,0.35,0.65,0.06,'triangle');}
        } else if (name === 'bomb') {
          const o = ac().createOscillator(), g = ac().createGain();
          const t0 = ac().currentTime;
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(180, t0);
          o.frequency.exponentialRampToValueAtTime(40, t0 + 0.65);
          g.gain.setValueAtTime(0.11, t0);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.78);
          o.connect(g).connect(ac().destination);
          o.start(t0); o.stop(t0 + 0.8);
          blip(90, 0, 0.55, 0.06, 'triangle');
          blip(220, 0.12, 0.48, 0.045, 'triangle');
          blip(330, 0.23, 0.45, 0.035, 'sine');
        } else if (name === 'buy') {
          [659.25, 880, 1174.66].forEach((f, i) => blip(f, i * 0.08, 0.3, 0.06));
        }
      } catch (e) { /* silent */ }
    }

    /* ---------- BGM: bright pop-puzzle loop, 128 BPM, I–V–vi–IV ---------- */
    const BPM = 128;
    const STEP = 60 / BPM / 4;            // one 16th note
    const CHORDS = [
      { root: 130.81, notes: [261.63, 329.63, 392.0, 523.25] },   // C
      { root: 98.0, notes: [246.94, 293.66, 392.0, 493.88] },     // G
      { root: 110.0, notes: [220.0, 261.63, 329.63, 440.0] },     // Am
      { root: 87.31, notes: [174.61, 220.0, 261.63, 349.23] },    // F
    ];
    /* A short singable motif per bar (16th-note steps, 0 = rest). */
    const MELODY = [
      [523.25, 0, 659.25, 0, 783.99, 0, 659.25, 523.25, 587.33, 0, 523.25, 0, 392.0, 0, 0, 0],
      [493.88, 0, 587.33, 0, 783.99, 0, 659.25, 587.33, 493.88, 0, 392.0, 0, 293.66, 0, 0, 0],
      [440.0, 0, 523.25, 0, 659.25, 0, 587.33, 523.25, 440.0, 0, 523.25, 0, 659.25, 0, 0, 0],
      [349.23, 0, 440.0, 0, 523.25, 0, 587.33, 523.25, 440.0, 0, 349.23, 0, 261.63, 0, 0, 0],
    ];
    let bgmTimer = 0, bgmStep = 0, bgmNext = 0, bgmMaster = null, noiseBuf = null;

    function noise(c) {
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.06), c.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      return src;
    }

    function bgmVoice(freq, when, dur, gain, type) {
      const c = ac();
      if (!c || !bgmMaster) return;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'triangle';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gain, when + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      o.connect(g).connect(bgmMaster);
      o.start(when); o.stop(when + dur + 0.02);
    }

    function bgmHat(when, gain) {
      const c = ac();
      if (!c || !bgmMaster) return;
      const src = noise(c);
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7000;
      const g = c.createGain();
      g.gain.setValueAtTime(gain, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
      src.connect(hp).connect(g).connect(bgmMaster);
      src.start(when); src.stop(when + 0.07);
    }

    function bgmKick(when) {
      const c = ac();
      if (!c || !bgmMaster) return;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(140, when);
      o.frequency.exponentialRampToValueAtTime(55, when + 0.11);
      g.gain.setValueAtTime(0.32, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
      o.connect(g).connect(bgmMaster);
      o.start(when); o.stop(when + 0.18);
    }

    function scheduleBgm() {
      const c = ac();
      if (!c || !bgmMaster) return;
      while (bgmNext < c.currentTime + 0.28) {
        const i = bgmStep % 16;
        const bar = Math.floor(bgmStep / 16) % 4;
        const chord = CHORDS[bar];
        const when = bgmNext;
        const melody = MELODY[bar][i];
        if (melody) bgmVoice(melody, when, 0.19, 0.075, 'triangle');
        if (i === 0 || i === 8) { bgmVoice(chord.root, when, 0.32, 0.11, 'sine'); bgmKick(when); }
        if (i === 6 || i === 14) bgmVoice(chord.notes[2], when, 0.2, 0.055, 'sine');
        if (i % 4 === 2) bgmHat(when, 0.045);
        if (i === 12) bgmHat(when, 0.03);
        bgmNext += STEP;
        bgmStep++;
      }
    }

    function startBgm() {
      if (bgmTimer || !S.settings.bgm) return;
      const c = ac();
      if (!c) return;
      if (!bgmMaster) {
        bgmMaster = c.createGain();
        bgmMaster.gain.value = 0.55;          // the voices already carry their own level
        bgmMaster.connect(c.destination);
      }
      bgmNext = c.currentTime + 0.06;
      bgmTimer = setInterval(scheduleBgm, 90);
      scheduleBgm();
    }

    function stopBgm() {
      if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = 0; }
      const c = ctx;
      if (c && bgmMaster) {
        try {
          bgmMaster.gain.cancelScheduledValues(c.currentTime);
          bgmMaster.gain.setTargetAtTime(0.0001, c.currentTime, 0.05);
        } catch (e) { /* noop */ }
        const old = bgmMaster;
        bgmMaster = null;
        setTimeout(() => { try { old.disconnect(); } catch (e) { /* noop */ } }, 300);
      }
    }

    function sync() {
      if (S.settings.bgm && S.screen === 'game') startBgm(); else stopBgm();
    }
    function unlock() { ac(); }

    const isRunning = () => Boolean(bgmTimer);
    return { play, startBgm, stopBgm, sync, unlock, isRunning };
  })();

  /* ============================================================
     screens
     ============================================================ */
  function show(screen) {
    S.screen = screen;
    closeWordSheet();
    closeGameSheet();
    qsa('.screen').forEach((el) => {
      const on = el.id === 'screen-' + screen;
      el.classList.toggle('show', on);
      el.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    document.body.setAttribute('data-screen', screen);
    if (screen !== 'game') {
      S.running = false;
      Audio2.stopBgm();
    } else {
      Audio2.sync();
    }
    window.scrollTo(0, 0);
  }

  function toast(text, kind) {
    const el = $('toast');
    if (!el || !text) return;
    el.textContent = text;
    el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(() => { el.className = 'toast'; }, 1900);
  }

  /* ============================================================
     the opening and the home screen
     ============================================================ */
  function renderOpen() {
    const start = $('openStart');
    if (start) start.textContent = t('open.tap');
    const best = bestOf('endless');
    const el = $('openBest');
    if (el) el.textContent = best ? t('open.best') + ' ' + best.toLocaleString() : '';
    const badge = $('openPro');
    if (badge) badge.hidden = !isPro();
    const tag = $('openTagline');
    if (tag) tag.textContent = t('app.tagline');
    const sub = $('openSub');
    if (sub) sub.textContent = t('app.sub');
    const ver = $('openVersion');
    if (ver) ver.textContent = 'v' + VERSION;
  }

  function buildLangGrid(container, lang) {
    container.innerHTML = PLAY_LANGS.map((l) => {
      const on = l.code === S.settings.playLang ? ' on' : '';
      const locked = !l.free && !isPro();
      const lock = locked ? '<span class="lock-tag">PRO</span>' : '';
      return '<button data-lang="' + l.code + '" class="lang-btn' + on + (locked ? ' locked' : '') + '">' + l.label + lock + '</button>';
    }).join('');
  }

  function buildSizeRow(container) {
    container.innerHTML = SIZES.map((s2) => {
      const on = s2.size === S.settings.size ? ' on' : '';
      const locked = !s2.free && !isPro();
      const lock = locked ? '<span class="lock-tag">PRO</span>' : '';
      return '<button data-size="' + s2.size + '" class="size-btn' + on + (locked ? ' locked' : '') + '">' + t(s2.key) + lock + '</button>';
    }).join('');
  }

  function renderHome() {
    $('homeTitle').textContent = t('home.title');
    $('homeStart').textContent = t('home.start');
    $('homeResumeLabel').textContent = t('home.resume');
    syncResumeButton();
    $('bookBtnLabel').textContent = t('home.book');
    $('settingsBtnLabel').textContent = t('settings.title');
    $('homeBestLabel').textContent = t('home.best');
    $('modeEndless').textContent = t('mode.endless');
    $('modeEndlessDesc').textContent = t('mode.endlessDesc');
    $('modeTime').textContent = t('mode.time');
    $('modeTimeDesc').textContent = t('mode.timeDesc');
    $('optPlayLangLabel').textContent = t('opt.playLang');
    $('optMeanLabel').textContent = t('opt.mean');
    $('optReverseLabel').textContent = t('opt.reverse');
    $('optTempoLabel').textContent = t('settings.tempo');
    $('tempoNormal').textContent = t('tempo.normal');
    $('tempoUp').textContent = t('tempo.up');
    $('meanJa').textContent = t('mean.ja');
    $('meanEn').textContent = t('lang.en');
    $('meanSelf').textContent = t('opt.meanSelf');
    $('meanOff').textContent = t('opt.off');
    $('reverseOn').textContent = t('settings.on');
    $('homeProBtn').textContent = isPro() ? t('pro.ownedBadge') : t('common.pro');
    buildLangGrid($('playLangGrid'), 'home');
    syncHomeOptions();
  }

  /* Build 117: 途中で ホームへ戻った ラウンドがあるときだけ「つづきから」。 */
  function syncResumeButton() {
    const btn = $('homeResume');
    if (!btn) return;
    const r = S.resume;
    btn.hidden = !r;
    if (!r) { $('homeResumeScore').textContent = ''; return; }
    const s = r.snap;
    $('homeResumeScore').textContent = s.score.toLocaleString() +
      (s.mode === 'time' ? ' ／ ' + Math.max(0, Math.ceil(r.remaining)) + 's'
        : ' ／ ' + t('game.movesTitle') + ' ' + s.movesLeft);
  }

  function syncHomeOptions() {
    qsa('#modeSeg button[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.settings.mode));
    qsa('#playLangGrid button').forEach((b) => b.classList.toggle('on', b.dataset.lang === S.settings.playLang));
    qsa('#meanSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mean === S.settings.mean));
    qsa('#reverseSeg button').forEach((b) => b.classList.toggle('on', (b.dataset.rev === '1') === S.settings.reverse));
    qsa('#tempoSeg button').forEach((b) => b.classList.toggle('on', b.dataset.tempo === S.settings.tempo));
    const m = S.settings.mode || 'endless';
    $('homeBestValue').textContent = bestOf(m).toLocaleString();
  }

  /* ============================================================
     the game screen
     ============================================================ */
  function ensureTiles() {
    const el = $('board');
    const count = S.game ? S.game.board.length : FREE_SIZE * FREE_SIZE;
    el.dataset.en = ['ja', 'ko'].includes(S.settings.playLang) ? '0' : '1';
    el.style.setProperty('--n', String(S.game ? S.game.size : FREE_SIZE));
    if (S.tiles.length !== count) {
      el.replaceChildren();
      S.tiles = Array.from({ length: count }, (_, i) => {
        const tile = document.createElement('div');
        tile.className = 'tile';
        tile.dataset.i = String(i);
        el.appendChild(tile);
        return tile;
      });
    }
  }

  function centerOf(i) {
    const tile = S.tiles[i];
    return { x: tile.offsetLeft + tile.offsetWidth / 2, y: tile.offsetTop + tile.offsetHeight / 2 };
  }

  /* The vowel row of a kana is also its tile colour. The table lives in the
   * engine, which keeps the board's alphabet spread over the same rows. */
  const VOWELS = MR_ENGINE.VOWEL_ROWS;
  const JA_COLOR = {};
  for (const [chars, k] of VOWELS) for (const c of chars) JA_COLOR[c] = k;

  function colorClass(ch) {
    if (S.settings.playLang === 'en') {
      const i = Math.max(0, ch.charCodeAt(0) - 97);
      return 'g' + Math.min(5, Math.floor(i / 4));
    }
    const k = JA_COLOR[ch];
    return 'g' + (k === undefined ? 5 : k);
  }
  const dispChar = (ch) => (S.settings.playLang === 'en' ? ch.toUpperCase() : ch);
  const dispWord = (w) => (S.settings.playLang === 'en' ? w.toUpperCase() : w);

  let vanish = new Set(), fallSet = new Set(), popCells = new Set(), hintPair = null, hintInfo = null, liveWords = [], burst = false;

  function paint() {
    ensureTiles();
    const g = S.game;
    if (!g) return;
    $('board').dataset.size = String(g.size);
    const hl = new Set();
    for (const m of liveWords) for (const c of m.cells) hl.add(c);
    for (let i = 0; i < g.board.length; i++) {
      const tile = S.tiles[i];
      const ch = g.board[i];
      if (MR_ENGINE.isItem(ch)) {
        tile.textContent = ch === MR_ENGINE.BOMB ? '💣' : ch === MR_ENGINE.ROCKET_V ? '🚀↕' : ch === MR_ENGINE.ROCKET_H ? '🚀↔' : '🚀✚';
        tile.setAttribute('aria-label', ch === MR_ENGINE.BOMB ? 'Bomb' : ch === MR_ENGINE.ROCKET_V ? 'Vertical rocket' : ch === MR_ENGINE.ROCKET_H ? 'Horizontal rocket' : 'Cross rocket');
        let bcls = 'tile bomb' + (ch === MR_ENGINE.ROCKET_V ? ' rocket-v' : ch === MR_ENGINE.ROCKET_H ? ' rocket-h' : ch === MR_ENGINE.ROCKET_X ? ' rocket-x' : '');
        if (vanish.has(i)) bcls += ' vanish';
        if (fallSet.has(i)) bcls += ' fall';
        tile.className = bcls;
        continue;
      }
      tile.removeAttribute('aria-label');
      tile.textContent = ch == null ? '' : dispChar(ch);
      let cls = 'tile';
      cls += ch == null ? ' empty' : ' ' + colorClass(ch);
      if (hl.has(i)) cls += ' word';
      if (i === S.dragFrom) cls += ' lifted';
      if (i === S.sel) cls += ' sel';
      if (i === S.hover) cls += ' hover';
      if (hintPair && hintPair.indexOf(i) >= 0) cls += ' hint';
      if (hintInfo && hintInfo.cells && hintInfo.cells.indexOf(i) >= 0) cls += ' hint-path';
      if (hintInfo && i === hintInfo.a) cls += ' hint-from';
      if (hintInfo && i === hintInfo.b) cls += ' hint-to';
      if (vanish.has(i)) cls += ' vanish';
      if (fallSet.has(i)) cls += ' fall';
      if (popCells.has(i)) cls += ' popin';
      tile.className = cls;
    }
    drawLines(liveWords);
    drawHint();
    renderHud();
  }

  /* Build 116 — the arrow at the end of a lit route.
   *
   * The line ends on the centre of the word's last letter, so the head sits
   * there and points the way the last segment travelled: right for a
   * left→right word, down for a top→bottom one, and the closing step of a
   * curved word (L/N/V/W/Z) for a route that turns. Sized from the tile, so
   * it is the same weight on a 5×5 board and a 7×7 one. */
  function appendArrow(g, pts, cls) {
    if (!pts || pts.length < 2) return;
    const last = pts[pts.length - 1], prev = pts[pts.length - 2];
    const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
    const r = (S.tiles[0] ? S.tiles[0].offsetWidth : 44) / 2;
    const headLen = Math.max(9, r * 0.78);
    const halfW = Math.max(7, r * 0.52);
    const tipX = last.x + Math.cos(ang) * r * 0.72;
    const tipY = last.y + Math.sin(ang) * r * 0.72;
    const baseX = tipX - Math.cos(ang) * headLen;
    const baseY = tipY - Math.sin(ang) * headLen;
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    const head = document.createElementNS(NS, 'polygon');
    head.setAttribute('points', [
      tipX + ',' + tipY,
      (baseX + nx * halfW) + ',' + (baseY + ny * halfW),
      (baseX - nx * halfW) + ',' + (baseY - ny * halfW),
    ].join(' '));
    head.setAttribute('class', cls);
    g.appendChild(head);
  }

  function drawLines(words) {
    const svg = $('lines');
    const board = $('board');
    const w = board.clientWidth, h = board.clientHeight;
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    qsa('g.wordline', svg).forEach((g) => g.remove());
    if (!words || !words.length) return;
    for (const m of words) {
      /* A curved word (L/N/V/W/Z) lights its whole route, not just the ends. */
      const pts = m.cells.map((c) => centerOf(c));
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      len = len || 1;
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'wordline' + (burst ? ' burst' : ''));
      g.dataset.word = m.word;
      /* The edge keeps the white core readable on the light board (Build 116). */
      for (const cls of ['edge', 'glow', 'core']) {
        const pl = document.createElementNS(NS, 'polyline');
        pl.setAttribute('points', pts.map((p) => p.x + ',' + p.y).join(' '));
        pl.setAttribute('fill', 'none');
        pl.setAttribute('class', cls);
        pl.style.setProperty('--len', len);
        pl.setAttribute('stroke-dasharray', len);
        g.appendChild(pl);
      }
      const last = pts[pts.length - 1];
      const cap = document.createElementNS(NS, 'circle');
      cap.setAttribute('cx', last.x); cap.setAttribute('cy', last.y); cap.setAttribute('r', 7);
      cap.setAttribute('class', 'cap');
      g.appendChild(cap);
      appendArrow(g, pts, 'head');
      svg.appendChild(g);
    }
  }

  /* The hint: the word a swap makes, the route it will light, and an arrow
   * from the tile to move to the tile it goes to. */
  function drawHint() {
    const svg = $('lines');
    if (!svg) return;
    qsa('g.hintroute, g.hintmove', svg).forEach((g) => g.remove());
    if (!hintInfo) return;
    const cells = hintInfo.cells || [];
    if (cells.length > 1) {
      const pts = cells.map((c) => centerOf(c));
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      len = len || 1;
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'hintroute');
      for (const cls of ['glow', 'core']) {
        const pl = document.createElementNS(NS, 'polyline');
        pl.setAttribute('points', pts.map((p) => p.x + ',' + p.y).join(' '));
        pl.setAttribute('fill', 'none');
        pl.setAttribute('class', cls);
        pl.style.setProperty('--len', len);
        pl.setAttribute('stroke-dasharray', len);
        g.appendChild(pl);
      }
      /* Build 116: the hint route ends with the same arrow head, so the way
       * the word runs is as plain as the lit line. */
      appendArrow(g, pts, 'head');
      svg.appendChild(g);
    }
    const a = centerOf(hintInfo.a), b = centerOf(hintInfo.b);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const g2 = document.createElementNS(NS, 'g');
    g2.setAttribute('class', 'hintmove');
    const ln = document.createElementNS(NS, 'line');
    ln.setAttribute('x1', a.x); ln.setAttribute('y1', a.y);
    ln.setAttribute('x2', b.x); ln.setAttribute('y2', b.y);
    g2.appendChild(ln);
    const head = 11;
    const tri = document.createElementNS(NS, 'polygon');
    tri.setAttribute('points', [
      b.x + ',' + b.y,
      (b.x - head * Math.cos(ang - 0.42)) + ',' + (b.y - head * Math.sin(ang - 0.42)),
      (b.x - head * Math.cos(ang + 0.42)) + ',' + (b.y - head * Math.sin(ang + 0.42)),
    ].join(' '));
    g2.appendChild(tri);
    svg.appendChild(g2);
  }

  function clearHint() {
    hintInfo = null;
    hintPair = null;
  }

  function renderHud() {
    const g = S.game;
    if (!g) return;
    $('gScore').textContent = g.score.toLocaleString();
    $('gChain').textContent = g.bestChain ? String(g.bestChain) : '—';
    $('gScoreLabel').textContent = t('game.score');
    $('gChainLabel').textContent = effectiveSize() === 'xlarge' ? t('game.chainShort') : t('game.chain');
    if (g.mode === 'time') {
      $('gThirdLabel').textContent = t('game.time');
      $('gThird').textContent = Math.max(0, Math.ceil(S.remaining)) + 's';
      $('thirdChip').classList.toggle('urgent', S.remaining <= 10);
    } else {
      /* Build 112: エンドレス has no turns — the third box is のこり手, the six
       * moves of the hand (the bar under the board shows them as dots). */
      $('gThirdLabel').textContent = t('game.movesTitle');
      $('gThird').textContent = String(g.movesLeft);
      $('thirdChip').classList.toggle('urgent', g.movesLeft <= 1);
    }
    const info = $('moveInfo');
    if (info) {
      /* Build 112: the endless HUD already shows のこり手 N, so the bar under
       * it shows the hand as dots instead of repeating “のこり 6 / 6”. */
      const dots = g.mode === 'endless' && g.moveLimit !== Infinity;
      info.classList.toggle('pips', dots);
      if (dots) {
        info.innerHTML = Array.from({ length: g.moveLimit }, (_, i) =>
          '<i class="pip' + (i < g.movesLeft ? ' on' : '') + '"></i>').join('');
        info.setAttribute('aria-label', t('game.movesTitle') + ' ' + g.movesLeft + ' / ' + g.moveLimit);
      } else {
        info.textContent = g.moveLimit === Infinity ? t('game.movesFree') : t('game.movesLeft') + ' ' + g.movesLeft + ' / ' + g.moveLimit;
      }
      info.classList.toggle('empty', g.moveLimit !== Infinity && g.movesLeft === 0);
    }
    $('gHintLabel').textContent = t('game.hint');
    /* のこり手 1 ではヒントを使えない（Build 112）。押せない見た目にする。 */
    const hintOff = g.hintBlocked() || S.busy || S.endedShown;
    $('gHint').disabled = hintOff;
    $('gHint').setAttribute('aria-disabled', hintOff ? 'true' : 'false');
    $('gHint').title = hintOff ? t('game.hintBlocked') : '';
    $('gMenuBtn').setAttribute('aria-label', t('settings.title'));
    if ($('gConfirmLabel')) $('gConfirmLabel').textContent = t('game.confirm');
    /* 確定 is only there in manual mode (the default clears by itself). */
    const manual = Boolean(S.settings.manualConfirm);
    $('gConfirm').hidden = !manual;
    $('actions').classList.toggle('auto', !manual);
    const ready = manual && liveWords.length > 0 && !S.busy;
    $('gConfirm').disabled = !ready;
    $('gConfirm').classList.toggle('ready', ready);
    $('collHeadLabel').textContent = t('game.found');
  }

  function setStatus(html, cls) {
    const el = $('status');
    el.className = 'status ' + (cls || '');
    el.innerHTML = html;
  }

  let popToken = 0;
  /* A full-width notice over the board (Build 112: のこり手 0 → score reset).
   * Shares the pop token with the word popup, so whichever comes last wins. */
  function showNotice(html) {
    const el = $('pop');
    el.innerHTML = '<div class="box">' + html + '</div>';
    el.classList.add('show');
    const token = ++popToken;
    setTimeout(() => { if (token === popToken) el.classList.remove('show'); }, 1900);
    setTimeout(() => { if (token === popToken) el.innerHTML = ''; }, 2300);
  }
  function celebration(step) {
    const len = Math.max(0, ...step.words.map(w => w.len));
    const chain = step.chain;
    const wordTitle = len >= 13 ? 'LEGENDARY!!' : len >= 11 ? 'AMAZING!!' : len >= 9 ? 'EXCELLENT!!' : len >= 7 ? 'GREAT!' : len >= 5 ? 'GOOD!' : '';
    const chainTitle = chain >= 12 ? 'SUPER CHAIN!!' : chain >= 10 ? 'MEGA CHAIN!!' : chain >= 8 ? 'AMAZING CHAIN!' : chain >= 5 ? 'GREAT CHAIN!' : chain >= 3 ? 'CHAIN!' : '';
    return {len, chain, wordTitle, chainTitle, special: len >= 5 || chain >= 3};
  }
  function playCelebration(step) {
    const c = celebration(step);
    // One musical cue per wave: avoid competing fanfares when both qualify.
    if (c.chain >= 3 && (c.chain >= 10 || c.len < 9)) Audio2.play('chain', c.chain);
    else if (c.len >= 5) Audio2.play('clear', c.len);
  }
  function showPopup(step) {
    const el = $('pop');
    const main = step.words.map((w) => dispWord(w.word));
    const multi = main.length > 1;
    let badge = '';
    const c = celebration(step);
    if (c.wordTitle) badge += '<div class="badge word-award">' + c.wordTitle + '</div>';
    if (c.chainTitle) badge += '<div class="badge chain-award">' + c.chain + ' ' + c.chainTitle + '</div>';
    if (!c.special) { el.classList.remove('show'); el.innerHTML = ''; ++popToken; return; }
    const first = step.words[0];
    const gloss = step.words.length === 1 ? S.game.glossOf(first.word, first.sense) : '';
    const sub = [];
    const unit = S.settings.playLang === 'en' ? t('popup.letters') : t('popup.moji');
    sub.push(step.words[0].len + ' ' + unit);
    sub.push('+' + step.pts.toLocaleString());
    el.innerHTML =
      '<div class="box celebration" data-level="' + (c.chain >= 12 || c.len >= 13 ? 'legend' : c.chain >= 8 || c.len >= 9 ? 'high' : 'normal') + '">' + badge +
      '<div class="main' + (multi ? ' multi' : '') + '">' + main.join('・') + '</div>' +
      (gloss ? '<div class="gloss">' + gloss + '</div>' : '') +
      '<div class="sub">' + sub.join(' ／ ') + '</div></div>';
    el.classList.add('show');
    const token = ++popToken;
    const tp = tempoMs();
    setTimeout(() => { if (token === popToken) el.classList.remove('show'); }, tp.popupHide);
    setTimeout(() => { if (token === popToken) el.innerHTML = ''; }, tp.popupClear);
  }

  /* Every word this game has cleared, newest first. The same word may appear as
   * many times as it was made — the list is a log, not a set. */
  function renderFoundStrip() {
    const g = S.game;
    const body = $('foundStrip');
    const log = (g.foundLog && g.foundLog.length) ? g.foundLog : (g.found || []);
    const senseLog = g.senseLog || [];
    const entries = log.map((w, i) => ({ word: w, sense: senseLog[i] ? senseLog[i].sense : 0 }));
    const list = entries.slice(-40).reverse();
    const counts = new Map();
    for (const w of log) counts.set(w, (counts.get(w) || 0) + 1);
    $('foundCount').textContent = String(log.length);
    if (!list.length) {
      body.innerHTML = '<span class="chip empty-chip">' + t('book.empty') + '</span>';
      return;
    }
    body.innerHTML = list.map((e) => {
      const w = e.word;
      const cls = 'chip' + (w.length >= 5 ? ' gold' : '');
      const gl = g.glossOf(w, e.sense);
      const n = counts.get(w) || 1;
      return '<button type="button" class="' + cls + '" data-word="' + esc(w) + '" data-sense="' + e.sense + '">' +
        esc(dispWord(w)) + (gl ? '<b>（' + esc(gl) + '）</b>' : '') +
        (n > 1 ? '<u>×' + n + '</u>' : '') + '<i>' + w.length + '</i></button>';
    }).join('');
  }

  /* ============================================================
     word sheet: ひらがな / 漢字 / English / ぶんるい
     ============================================================ */
  const CIRCLED = ['①', '②', '③', '④', '⑤'];
  const dispWordFor = (lang, w) => (lang === 'en' ? String(w).toUpperCase() : w);

  /* One sheet holds every meaning that has been found. とうぶ shows 東部 the
   * first time and 頭部 the second; PRO shows every meaning the word has. */
  function wordInfo(word, langOverride) {
    const g = S.game;
    const lang = langOverride || (g ? g.lang : S.settings.playLang);
    const all = MR_ENGINE.sensesOf(lang, word);
    const rows = all.length ? all : [MR_ENGINE.glossRow(lang, word) || ['', '', '', 'other']];
    const seen = Math.max(1, discoveredSenses(lang, word));
    const shown = isPro() ? rows.length : Math.min(rows.length, seen);
    const senses = rows.slice(0, shown).map((row) => {
      const items = [];
      if (lang === 'ja') {
        items.push([t('word.kana'), word]);
        if (row[2] && row[2] !== word) items.push([t('word.kanji'), row[2]]);
        if (row[1]) items.push([t('word.english'), row[1]]);
      } else {
        if (row[0]) items.push([t('word.ja'), row[0]]);
        if (row[1] && row[1] !== word) items.push([t('word.english'), row[1]]);
      }
      items.push([t('word.category'), t('cat.' + (row[3] || 'other'))]);
      return { items };
    });
    return { word, lang, senses, items: senses[0].items, more: rows.length > shown };
  }

  function openWordSheet(word, langOverride) {
    if (!word) return;
    const info = wordInfo(word, langOverride);
    $('wsTitle').textContent = t('word.title');
    $('wsClose').setAttribute('aria-label', t('word.close'));
    const multi = info.senses.length > 1;
    const blocks = info.senses.map((sense, i) =>
      '<div class="ws-sense">' +
      (multi ? '<div class="ws-num">' + CIRCLED[i] + '</div>' : '') +
      '<dl class="ws-list">' + sense.items.map(([k, v]) =>
        '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl></div>').join('');
    $('wsBody').innerHTML =
      '<div class="ws-word">' + esc(dispWordFor(info.lang, info.word)) + '</div>' +
      blocks +
      (info.more ? '<p class="ws-more">' + esc(t('word.more')) + '</p>' : '');
    $('wordSheet').classList.add('show');
    $('wordSheet').setAttribute('aria-hidden', 'false');
  }
  function closeWordSheet() {
    $('wordSheet').classList.remove('show');
    $('wordSheet').setAttribute('aria-hidden', 'true');
  }

  /* ============================================================
     in-game settings sheet (text size, sound, BGM, vibration,
     meaning, 確定 button)
     ============================================================ */
  function renderGameSheet() {
    const s = S.settings;
    $('gsTitle').textContent = t('settings.title');
    $('gsClose').setAttribute('aria-label', t('nav.close'));
    const seg = (group, rows) => '<div class="seg mini gs-seg" data-group="' + group + '">' + rows.map(([v, label, on]) =>
      '<button type="button" data-v="' + v + '"' + (on ? ' class="on"' : '') + '>' + esc(label) + '</button>').join('') + '</div>';
    const sw = (key, label, on) => '<div class="row"><span>' + esc(label) + '</span>' +
      '<button class="switch' + (on ? ' on' : '') + '" role="switch" data-sw="' + key + '" aria-checked="' + (on ? 'true' : 'false') + '"><i></i></button></div>';
    $('gsBody').innerHTML =
      '<div class="row col"><span class="lbl">' + t('settings.size') + '</span>' +
        seg('text', [['normal', t('text.normal'), s.text === 'normal'], ['large', t('text.large'), s.text === 'large'], ['xlarge', t('text.xlarge'), s.text === 'xlarge']]) + '</div>' +
      '<div class="row col"><span class="lbl">' + t('settings.tempo') + '</span>' +
        seg('tempo', [['normal', t('tempo.normal'), s.tempo === 'normal'], ['up', t('tempo.up'), s.tempo === 'up']]) + '</div>' +
      '<div class="row col"><span class="lbl">' + t('settings.mean') + '</span>' +
        seg('mean', [['ja', t('lang.ja'), s.mean === 'ja'], ['en', t('lang.en'), s.mean === 'en'], ['self', t('opt.meanSelf'), s.mean === 'self'], ['off', t('opt.off'), s.mean === 'off']]) + '</div>' +
      sw('sound', t('settings.sound'), s.sound) +
      sw('bgm', t('settings.bgm'), s.bgm) +
      sw('vibe', t('settings.vibe'), s.vibe) +
      sw('confirm', t('settings.confirm'), s.manualConfirm) +
      '<em class="hint-text">' + esc(t('settings.confirmNote')) + '</em>';
  }

  function openGameSheet() {
    const g = S.game;
    if (!g) return;
    if (S.running && !S.paused) { S.paused = true; S.sheetPausedAt = performance.now(); }
    renderGameSheet();
    $('gameSheet').classList.add('show');
    $('gameSheet').setAttribute('aria-hidden', 'false');
  }
  function closeGameSheet() {
    $('gameSheet').classList.remove('show');
    $('gameSheet').setAttribute('aria-hidden', 'true');
    if (S.paused && S.sheetPausedAt) {
      S.deadline += performance.now() - S.sheetPausedAt;
      S.paused = false;
      S.sheetPausedAt = 0;
    }
  }
  const gameSheetOpen = () => $('gameSheet').classList.contains('show');

  function startGame(mode) {
    let m = mode || S.settings.mode || 'endless';
    if (!['endless', 'time'].includes(m)) m = 'endless';
    /* A new round lets go of the one left on the home screen; its score goes
     * into the records rather than vanishing. */
    dropResume(true);
    /* はじめる always plays. Only a locked choice keeps its PRO sheet up, so a
     * locked language or board size left in the save file falls back to a free
     * one and the home screen shows what is now selected. */
    fitSettings();
    S.settings.mode = m;
    saveSettings();
    S.hintsLeft = isPro() ? Infinity : 3;
    S.remaining = 60;
    S.running = m === 'time';
    S.paused = false;
    S.sheetPausedAt = 0;
    closeWordSheet();
    closeGameSheet();
    closePause();
    closeRecord();
    queuedBomb = -1;
    S.deadline = m === 'time' ? performance.now() + 60000 : 0;
    closeResult();
    S.bestThisRound = false;
    vanish = new Set(); fallSet = new Set(); popCells = new Set(); clearHint(); liveWords = []; burst = false;
    S.sel = null; S.hover = null; S.dragFrom = null; S.endedShown = false;
    clearTimeout(S.pendingConfirm);
    S.game = MR_ENGINE.create({
      lang: S.settings.playLang,
      mode: m,
      reverse: S.settings.reverse,
      mean: S.settings.mean,
      size: S.settings.size,
      pro: isPro(),
      catLabel: (cat) => t('cat.' + cat),
    });
    show('game');
    paint();
    renderFoundStrip();
    setStatus(g_html_drag());
    startTimer();
    Audio2.unlock();
    Audio2.sync();
  }

  const g_html_drag = () => '<span class="dim">' + t('game.dragHint') + '</span>';

  function startTimer() {
    stopTimer();
    S.timer = setInterval(() => {
      const g = S.game;
      if (!g || g.mode !== 'time' || !S.running || S.paused || S.busy) return;
      S.remaining = Math.max(0, (S.deadline - performance.now()) / 1000);
      $('gThird').textContent = Math.ceil(S.remaining) + 's';
      $('thirdChip').classList.toggle('urgent', S.remaining <= 10);
      if (S.remaining <= 0 && !S.busy) endGame('time');
    }, 100);
  }
  function stopTimer() { if (S.timer) { clearInterval(S.timer); S.timer = 0; } }

  /* ============================================================
     けっか・ひとやすみ（Build 117）
     ============================================================
     6手つかいきった／時間ぎれ／あきらめた ラウンドは、まずスコアを記録に
     書き（ベスト＋履歴）、そのときのスコアをカードに出してから4つの導線を
     見せる。カードの裏の進行状態はもう スコア0・残り6手のきれいな状態なので、
     閉じても 再開しても 前回のスコアは残らない。 */
  function finishRun(reason, run) {
    const g = S.game;
    const best = recordBest(g.mode, run.score, g.lang);
    addHistory({ s: run.score, w: run.words, c: run.chain, m: g.mode, l: g.lang });
    S.lastResult = {
      reason, score: run.score, words: run.words, chain: run.chain,
      best, mode: g.mode, lang: g.lang, at: Date.now(),
    };
    return S.lastResult;
  }

  function renderResult() {
    const r = S.lastResult;
    if (!r) return;
    $('resTitle').textContent = r.reason === 'moves' ? t('result.outMoves')
      : (r.reason === 'time' || r.reason === 'timeup') ? t('result.timeup') : t('result.quit');
    $('resScoreLabel').textContent = t('result.score');
    $('resScore').textContent = r.score.toLocaleString();
    $('resDetail').textContent = t('result.words') + ' ' + r.words + ' ／ ' + t('result.chain') + ' ' + r.chain;
    $('resNote').hidden = r.reason !== 'moves';
    $('resNote').textContent = r.reason === 'moves' ? t('result.keptNote') : '';
    $('resBest').hidden = !r.best;
    $('resBest').textContent = t('result.best');
    $('resultExtras').hidden = r.reason === 'moves';
    $('resAgain').textContent = t('result.continue');
    $('resRecord').textContent = t('result.record');
    $('resShare').textContent = t('result.share');
    $('resHome').textContent = t('result.homeBack');
  }

  /* The score is written down the moment the round ends — before the card is
   * on screen — so a round can never vanish unrecorded. */
  function prepareResult(reason, run) {
    const g = S.game;
    if (!g) return null;
    S.resume = null;
    finishRun(reason, run);
    return S.lastResult;
  }

  function showResult() {
    if (!S.lastResult) return;
    renderResult();
    $('resultBox').classList.add('show');
    $('resultBox').setAttribute('aria-hidden', 'false');
    Audio2.play('win');
    Native.haptic('success');
  }

  function openResult(reason, run) {
    const g = S.game;
    if (!g) return;
    S.endedShown = true;
    S.running = false;
    g.ended = true;
    stopTimer();
    clearTimeout(S.pendingConfirm);
    queuedBomb = -1;
    closeWordSheet();
    closeGameSheet();
    closePause();
    S.busy = false;
    prepareResult(reason, run);
    showResult();
  }

  function endGame(reason) {
    const g = S.game;
    if (!g || S.endedShown) return;
    openResult(reason, { score: g.score, words: g.found.length, chain: g.bestChain });
  }

  function closeResult() {
    $('resultBox').classList.remove('show');
    $('resultBox').setAttribute('aria-hidden', 'true');
  }

  /* ---------- 左上の ‹ : ひとやすみ（Build 117） ----------
   * The score and the board stay; the player picks ゲームを続ける or
   * ホームへ戻る. A round left for home is kept and offered on the home screen
   * as つづきから, so a wrong tap never costs the score. */
  const pauseOpen = () => $('pauseBox').classList.contains('show');

  function renderPause() {
    const g = S.game;
    $('pauseTitle').textContent = t('pause.title');
    $('pauseScoreLabel').textContent = t('game.score');
    $('pauseScore').textContent = g ? g.score.toLocaleString() : '0';
    $('pauseNote').textContent = t('pause.note');
    $('pauseResume').textContent = t('pause.resume');
    $('pauseHome').textContent = t('pause.home');
  }

  function openPause() {
    const g = S.game;
    if (!g) { show('home'); renderHome(); return; }
    if (S.busy || S.endedShown || $('resultBox').classList.contains('show') || pauseOpen()) return;
    if (S.running && !S.paused) { S.paused = true; S.sheetPausedAt = performance.now(); }
    clearTimeout(S.pendingConfirm);
    renderPause();
    $('pauseBox').classList.add('show');
    $('pauseBox').setAttribute('aria-hidden', 'false');
  }

  function closePause() {
    if (!pauseOpen()) return;
    $('pauseBox').classList.remove('show');
    $('pauseBox').setAttribute('aria-hidden', 'true');
    if (S.paused && S.sheetPausedAt) {
      S.deadline += performance.now() - S.sheetPausedAt;
      S.paused = false;
      S.sheetPausedAt = 0;
    }
  }

  function pauseToHome() {
    const g = S.game;
    closePause();
    if (g && g.score > 0) {
      S.resume = {
        snap: g.snapshot(),
        turnStart: g.turnStart.slice(),
        turnHistory: (g.turnHistory || []).map((p) => p.slice()),
        hints: S.hintsLeft,
        remaining: S.remaining,
        at: Date.now(),
      };
    }
    stopTimer();
    S.running = false;
    show('home');
    renderHome();
  }

  /* Picks the round up exactly where it was left: same board, score, found
   * words, hand and (in 60秒) seconds. The settings of the run are its own. */
  function resumeRun() {
    const r = S.resume;
    if (!r) return;
    const s = r.snap;
    if (s.size !== FREE_SIZE || s.board.length !== FREE_SIZE * FREE_SIZE) { S.resume = null; renderHome(); return; }
    fitSettings();
    /* Hints are per round: the count of the paused round comes back with it. */
    S.hintsLeft = isPro() ? Infinity : (Number.isFinite(r.hints) ? r.hints : 3);
    S.running = false;
    S.paused = false;
    S.sheetPausedAt = 0;
    S.bestThisRound = false;
    vanish = new Set(); fallSet = new Set(); popCells = new Set(); clearHint(); liveWords = []; burst = false;
    S.sel = null; S.hover = null; S.dragFrom = null; S.endedShown = false;
    clearTimeout(S.pendingConfirm);
    queuedBomb = -1;
    closeResult();
    closeWordSheet();
    closeGameSheet();
    closePause();
    S.game = MR_ENGINE.create({
      lang: s.lang,
      mode: s.mode,
      reverse: false,
      mean: s.mean,
      size: s.size,
      pro: isPro(),
      catLabel: (cat) => t('cat.' + cat),
      keepBoard: true,
      board: s.board,
    });
    const g = S.game;
    g.score = s.score;
    g.bestChain = s.bestChain;
    g.found = s.found.slice();
    g.foundSet = new Set(s.found);
    g.foundLog = s.foundLog.slice();
    g.senseLog = s.senseLog.slice();
    g.foundTotal = s.foundTotal;
    g.bombsMade = s.bombsMade;
    g.bombsBlown = s.bombsBlown;
    g.movesLeft = s.movesLeft;
    g.turnStart = r.turnStart.slice();
    g.turnHistory = r.turnHistory.map((p) => p.slice());
    S.resume = null;
    S.remaining = Number.isFinite(r.remaining) ? r.remaining : 60;
    S.deadline = s.mode === 'time' ? performance.now() + Math.max(0.5, S.remaining) * 1000 : 0;
    S.running = s.mode === 'time';
    show('game');
    paint();
    renderFoundStrip();
    syncWords();
    startTimer();
    Audio2.unlock();
    Audio2.sync();
  }

  /* ---------- スコア記録（けっか画面から） ---------- */
  const recordOpen = () => $('recordSheet').classList.contains('show');

  function renderRecord() {
    const g = S.game;
    const mode = (S.lastResult && S.lastResult.mode) || (g ? g.mode : (S.settings.mode || 'endless'));
    const r = S.lastResult;
    $('recTitle').textContent = t('record.title');
    const langName = (code) => (PLAY_LANGS.find((l) => l.code === code) || {}).label || String(code || '');
    const hist = historyOf(mode);
    const best = bestValue(mode, (r && r.lang) || S.settings.playLang);
    let html = '<div class="rec-best"><small>' + esc(t('record.best')) + '</small><strong>' +
      best.toLocaleString() + '</strong></div>';
    if (r) {
      html += '<div class="rec-this"><small>' + esc(t('record.this')) + '</small><b>' + r.score.toLocaleString() + '</b>' +
        '<em>' + esc(t('result.words')) + ' ' + r.words + ' ／ ' + esc(t('result.chain')) + ' ' + r.chain + '</em></div>';
    }
    html += '<div class="rec-head"><small>' + esc(t('record.recent')) + '</small><em>' + esc(t('record.note')) + '</em></div>';
    html += hist.length
      ? hist.slice(0, 10).map((h) => {
        const d = new Date(h.t || 0);
        const when = (d.getMonth() + 1) + '/' + d.getDate() + ' ' +
          String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
        return '<div class="rec-row"><b>' + Number(h.s).toLocaleString() + '</b>' +
          '<span>' + esc(t('result.words')) + ' ' + Number(h.w || 0) + '・' + esc(t('result.chain')) + ' ' + Number(h.c || 0) + '</span>' +
          '<em>' + esc(h.m === 'time' ? t('mode.time') : t('mode.endless')) + '・' + esc(langName(h.l)) + '・' + esc(when) + '</em></div>';
      }).join('')
      : '<p class="rec-empty">' + esc(t('record.empty')) + '</p>';
    $('recBody').innerHTML = html;
  }

  function openRecord() {
    renderRecord();
    $('recordSheet').classList.add('show');
    $('recordSheet').setAttribute('aria-hidden', 'false');
  }
  function closeRecord() {
    $('recordSheet').classList.remove('show');
    $('recordSheet').setAttribute('aria-hidden', 'true');
  }

  /* ---------- シェア（Web Share / クリップボード） ---------- */
  function shareText() {
    const r = S.lastResult;
    if (!r) return '';
    return t('share.text')
      .replace('{score}', r.score.toLocaleString())
      .replace('{words}', String(r.words))
      .replace('{chain}', String(r.chain));
  }

  async function shareResult() {
    const r = S.lastResult;
    if (!r) return false;
    const text = shareText();
    if (navigator.share) {
      try {
        await navigator.share({ title: t('app.sub'), text });
        return true;
      } catch (e) {
        /* A closed share sheet is not a failure. */
        if (e && (e.name === 'AbortError' || /cancel|abort/i.test(String(e.message || '')))) return false;
      }
    }
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      toast(t('share.copied'), 'ok');
      return true;
    } catch (e) {
      toast(t('share.failed'), 'boom');
      return false;
    }
  }

  /* ---------- one turn ---------- */

  /* Time comes back in 2–3 second bites in 60秒 (never past the mode's
   * ceiling). */
  function applyTime(seconds) {
    const g = S.game;
    if (!g || !seconds) return;
    const cap = 99;
    S.remaining = Math.min(cap, Math.max(0, (S.deadline - performance.now()) / 1000) + seconds);
    S.deadline = performance.now() + S.remaining * 1000;
    renderHud();
  }

  function turnMessage(res) {
    let msg = '<span class="w">+' + res.gained.toLocaleString() + '</span><span class="dim">' +
      (res.chains > 1 ? res.chains + ' ' + t('game.chainN') : t('game.gained')) + '</span>';
    if (res.recoverTurns) msg += '<span class="dim"> ／ ' + t('game.turnBack') + ' +' + res.recoverTurns + '</span>';
    if (res.recoverSeconds) msg += '<span class="dim"> ／ ' + t('game.secBack') + ' +' + res.recoverSeconds + '</span>';
    return msg;
  }

  /* 確定 — the engine judges the arranged board, scores it, spends/recoveres the
   * turn or heart, and hands back each chain step for the animation. */
  async function confirmTurn() {
    const g = S.game;
    if (!g || S.busy || S.endedShown) return;
    clearTimeout(S.pendingConfirm);
    S.busy = true;
    S.sel = null; S.hover = null; S.dragFrom = null; clearHint();
    const t0 = performance.now();
    const tp = tempoMs();
    /* Build 117: read the run before the engine's score reset clears it. */
    const runFound = g.found.length;
    const runChain = g.bestChain;
    const res = g.confirm();
    const finalBoard = g.board.slice();
    renderHud();

    /* The clock is stopped while the clear plays, so the seconds a chain earns
     * are not eaten by the animation. */
    const settleClock = () => { if (S.running) S.deadline += performance.now() - t0; };

    if (!res.steps.length) {
      /* Build 112: an empty hand in エンドレス resets the score and the engine
       * already put a fresh hand on an assured board — show that board, not the
       * arrangement that did not make a word. */
      if (!res.didReset) g.board = res.beforeBoard.slice();
      liveWords = [];
      if (res.resetCells && res.resetCells.length) {
        popCells = new Set(res.resetCells);
        setTimeout(() => { popCells = new Set(); paint(); }, tp.note);
      }
      paint();
      if (res.didReset) {
        /* Build 117: 6手つかいきりで ラウンド終了。engine はもう スコア0・
         * のこり手6の きれいな 盤面に 戻している（res.scoreReset が 今回の
         * スコア、found/bestChain も リセット前に 読んだもの）。まず 記録に
         * 書き、カードを出して 4つの導線を 見せる。 */
        renderHud();
        renderFoundStrip();
        showNotice('<div class="main multi">' + esc(t('game.movesZero')) + '</div>' +
          '<div class="gloss">' + esc(t('game.scoreReset')) + '</div>');
        setStatus('<span class="dim">' + esc(t('game.movesZero')) + ' ' + esc(t('game.scoreReset')) + '</span>', 'warn');
        Audio2.play('miss');
        Native.haptic('warning');
        settleClock();
        S.busy = false;
        /* The clean board behind waits for the card — no input until then. */
        S.endedShown = true;
        g.ended = true;
        queuedBomb = -1;
        const run = { score: res.scoreReset, words: runFound, chain: runChain };
        prepareResult('moves', run);
        setTimeout(showResult, tempoMs().resetModal);
        return;
      }
      setStatus('<span class="dim">' + t('game.noWord') + '</span>', 'warn');
      Audio2.play('miss');
      Native.haptic('warning');
      settleClock();
      S.busy = false;
      renderHud();
      flushBomb();
      return;
    }

    /* replay the chain from the board as it was when 確定 was pressed */
    g.board = res.beforeBoard.slice();
    liveWords = res.steps[0].words;
    burst = false;
    paint();
    await sleep(tp.preClear);

    for (const step of res.steps) {
      liveWords = step.words;
      burst = celebration(step).special;
      paint();
      playCelebration(step);
      Native.haptic(celebration(step).special ? 'success' : 'light');
      await sleep(tp.burst);
      burst = false;
      bookAdd(g.lang, step.words);
      renderHud();
      renderFoundStrip();
      showPopup(step);
      if (celebration(step).special) await sleep(tp.popup);

      liveWords = [];
      vanish = new Set(step.words.flatMap((m) => m.cells));
      paint();
      await sleep(tp.vanish);

      vanish = new Set();
      g.board = step.afterClear.slice();
      paint();
      await sleep(tp.refill);

      g.board = step.afterFall.slice();
      fallSet = new Set(step.touched);
      paint();
      await sleep(tp.fall);
      fallSet = new Set();
    }

    g.board = finalBoard;
    liveWords = [];
    renderFoundStrip();
    showChainRewards(res, finalBoard);
    if (res.noteCells && res.noteCells.length) {
      popCells = new Set(res.noteCells);
      setTimeout(() => { popCells = new Set(); paint(); }, tp.note);
    }
    paint();
    settleClock();
    if (res.recoverSeconds) applyTime(res.recoverSeconds);
    setStatus(res.note === 'reshuffle' ? t('game.reshuffle') : turnMessage(res), res.note === 'reshuffle' ? 'warn' : 'ok');
    renderHud();
    S.busy = false;
    renderHud();
    flushBomb();
    if (S.settings.playLang === 'en') $('board').dataset.en = '1';
  }

  function showChainRewards(res, board) {
    const made = (res.bombs || []).map(i => board[i]).filter(MR_ENGINE.isItem);
    if (!made.length) return;
    if (made.some(i => i !== MR_ENGINE.BOMB)) {
      Audio2.play(made.includes(MR_ENGINE.ROCKET_X) ? 'itemRewardX' : made.includes(MR_ENGINE.ROCKET_H) ? 'itemRewardH' : 'itemRewardV');
      toast(made.map(i => i === MR_ENGINE.BOMB ? '💣' : '🚀' + i).join(' '), 'boom');
    } else {
      toast(t('game.bombMade'), 'boom');
    }
  }

  /* ---------- 💣 bomb ----------
   *
   * Build 111: a bomb tap is never dropped. Tapping the 💣 while a clear is
   * still playing used to be swallowed by the S.busy guard (the bomb looked
   * inert), and a tap that landed on the bomb at the moment the board changed
   * could select it as a swap tile instead of blowing it up. The tap is now
   * kept and the bomb goes off as soon as the animation ends, a tap on the 💣
   * always explodes it, and a bomb never becomes the selected tile. */
  let queuedBomb = -1;
  function queueBomb(index) {
    const g = S.game;
    if (!g || g.ended || S.endedShown || (g.mode === 'endless' && g.movesLeft <= 0)) return false;
    if (!MR_ENGINE.isItem(g.board[index])) return false;
    if (S.busy) { queuedBomb = index; return true; }
    blast(index);
    return true;
  }
  function flushBomb() {
    if (queuedBomb < 0) return;
    const i = queuedBomb;
    queuedBomb = -1;
    setTimeout(() => {
      const g = S.game;
      if (g && !S.busy && !S.endedShown && !g.ended && MR_ENGINE.isItem(g.board[i])) blast(i);
    }, 20);
  }

  async function blast(index) {
    const g = S.game;
    if (!g || S.busy || S.endedShown || g.ended || (g.mode === 'endless' && g.movesLeft <= 0)) return;
    if (!MR_ENGINE.isItem(g.board[index])) return;
    S.busy = true;
    S.sel = null; S.hover = null; S.dragFrom = null; clearHint();
    const t0 = performance.now();
    const tp = tempoMs();
    liveWords = [];
    const item=g.board[index];
    const cue=item===MR_ENGINE.ROCKET_V?'rocketV':item===MR_ENGINE.ROCKET_H?'rocketH':item===MR_ENGINE.ROCKET_X?'rocketX':'bomb';
    const itemLabel=item===MR_ENGINE.BOMB?t('game.bomb'):'🚀'+item;
    Audio2.play(cue);
    Native.haptic('heavy');
    toast(itemLabel, 'boom');
    const beforeBlast = g.board.slice();
    const res = g.explode(index);
    if (!res) { S.busy = false; return; }
    const finalBlast = g.board.slice();
    g.board = beforeBlast;
    paint();
    const rocket = item !== MR_ENGINE.BOMB;
    const reduced = rocket && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const cell of res.cells) {
      const tile=S.tiles[cell]; if(!tile)continue;
      const distance=Math.abs(cell%g.size-index%g.size)+Math.abs(Math.floor(cell/g.size)-Math.floor(index/g.size));
      tile.style.setProperty('--rocket-delay', (rocket && !reduced ? distance*65 : 0)+'ms');
      if (rocket && cell === index) tile.classList.add('rocket-origin');
      if (item === MR_ENGINE.ROCKET_X) tile.classList.add(cell === index ? 'rocket-axis-both' : cell % g.size === index % g.size ? 'rocket-axis-v' : 'rocket-axis-h');
      tile.classList.add(item===MR_ENGINE.BOMB?'bomb-impact':item===MR_ENGINE.ROCKET_V?'rocket-v-impact':item===MR_ENGINE.ROCKET_H?'rocket-h-impact':'rocket-x-impact');
    }
    // 6 cells × 65ms + 800ms animation = 1190ms maximum travel.
    await sleep(!rocket ? tp.blastPre : reduced ? 350 : Math.max(tp.blastPre,item===MR_ENGINE.ROCKET_X?1450:1250));
    for(const cell of res.cells) S.tiles[cell]?.style.removeProperty('--rocket-delay');
    g.board = res.fall.afterClear.slice();
    paint();
    g.board = res.fall.afterFall.slice();
    fallSet = new Set(res.fall.touched);
    paint();
    await sleep(tp.blastFall);
    fallSet = new Set();
    for (const step of res.steps) {
      liveWords = step.words;
      burst = celebration(step).special;
      paint();
      playCelebration(step);
      await sleep(tp.blastBurst);
      burst = false;
      bookAdd(g.lang, step.words);
      showPopup(step);
      renderFoundStrip();
      if (celebration(step).special) await sleep(tp.blastPopup);
      liveWords = [];
      vanish = new Set(step.words.flatMap((m) => m.cells));
      paint();
      await sleep(tp.blastVanish);
      vanish = new Set();
      g.board = step.afterClear.slice();
      paint();
      await sleep(tp.blastRefill);
      g.board = step.afterFall.slice();
      fallSet = new Set(step.touched);
      paint();
      await sleep(tp.blastFall2);
      fallSet = new Set();
    }
    g.board = finalBlast;
    liveWords = [];
    showChainRewards(res, finalBlast);
    if (res.noteCells && res.noteCells.length) {
      popCells = new Set(res.noteCells);
      setTimeout(() => { popCells = new Set(); paint(); }, tp.note);
    }
    if (S.running) S.deadline += performance.now() - t0;
    renderFoundStrip();
    paint();
    setStatus('<span class="w">+' + res.gained.toLocaleString() + '</span><span class="dim">' + itemLabel + '</span>', 'ok');
    S.busy = false;
    renderHud();
    /* A bomb on a spent hand still hands over to 確定 / the score reset. */
    if (g.mode === 'endless' && g.movesLeft === 0) syncWords();
    flushBomb();
  }

  /* ---------- pointer input: free drag, or tap two tiles ---------- */
  function tileCellAt(cx, cy) {
    const board = $('board');
    const r = board.getBoundingClientRect();
    const N = S.game ? S.game.size : 7;
    const t0 = S.tiles[0], t1 = S.tiles[1], t6 = S.tiles[N];
    const stepX = t1.offsetLeft - t0.offsetLeft;
    const stepY = t6.offsetTop - t0.offsetTop;
    const x0 = r.left + t0.offsetLeft + t0.offsetWidth / 2;
    const y0 = r.top + t0.offsetTop + t0.offsetHeight / 2;
    let x = Math.round((cx - x0) / stepX);
    let y = Math.round((cy - y0) / stepY);
    x = Math.max(0, Math.min(N - 1, x));
    y = Math.max(0, Math.min(N - 1, y));
    return { x, y, i: y * N + x };
  }

  /* the tile that follows the finger while it is being carried */
  let ghostEl = null;
  function ghostAt(ch, x, y) {
    if (!ghostEl) {
      ghostEl = document.createElement('div');
      ghostEl.className = 'tile ghost';
      document.body.appendChild(ghostEl);
    }
    ghostEl.textContent = ch == null ? '' : dispChar(ch);
    ghostEl.className = 'tile ghost ' + (ch == null ? 'empty' : colorClass(ch));
    ghostEl.style.left = x + 'px';
    ghostEl.style.top = y + 'px';
    ghostEl.hidden = false;
  }
  function hideGhost() { if (ghostEl) ghostEl.hidden = true; }

  /* Reads the board after a move: highlights every word that would go, lights
   * up 確定, and clears / folds the turn by itself unless the player asked for
   * the manual 確定 button. */
  function syncWords() {
    const g = S.game;
    if (!g) return;
    /* A 💣 may have landed where the selected tile is no longer a letter. */
    if (S.sel != null && MR_ENGINE.isItem(g.board[S.sel])) S.sel = null;
    liveWords = g.words();
    paint();
    if (liveWords.length) {
      setStatus(liveWords.map((w) => '<span class="w">' + dispWord(w.word) + '</span>').join('') +
        '<span class="dim">' + (liveWords.length > 1 ? liveWords.length + ' ' + t('popup.multi')
          : liveWords[0].len + ' ' + (S.settings.playLang === 'en' ? t('popup.letters') : t('popup.moji'))) + '</span>' +
        '<span class="dim"> ／ ' + (S.settings.manualConfirm ? t('game.tapConfirm') : t('game.autoMode')) + '</span>', 'ok');
      Audio2.play('tap');
    } else {
      const out = g.movesLeft === 0
        ? (g.mode === 'endless' ? t('game.movesOut') : t('game.noMoves'))
        : t('game.dragMore');
      setStatus('<span class="dim">' + out + '</span>', g.movesLeft === 0 ? 'warn' : '');
    }
    clearTimeout(S.pendingConfirm);
    const tp = tempoMs();
    // Last move is judged immediately: no undo, bomb or hint escape window.
    if (g.mode === 'endless' && g.movesLeft === 0) { void confirmTurn(); return; }
    if (!S.settings.manualConfirm) {
      /* auto: a finished word goes at once; with no moves left the turn is
       * judged anyway, so a miss never leaves a stuck board. */
      if (liveWords.length) S.pendingConfirm = setTimeout(() => confirmTurn(), tp.confirm);
      else if (g.movesLeft === 0) S.pendingConfirm = setTimeout(() => confirmTurn(), tp.waitMiss);
    } else if (g.movesLeft === 0) {
      /* manual mode: the turn is judged here instead of leaving the board
       * stuck at 0 moves. */
      S.pendingConfirm = setTimeout(() => confirmTurn(), liveWords.length ? tp.manualWait : tp.waitMiss);
    }
  }

  function doMove(a, b) {
    const g = S.game;
    if (!g || S.busy || S.endedShown || g.ended || a === b) return false;
    if (b != null && MR_ENGINE.isItem(g.board[b])) { queueBomb(b); return false; }
    if (!g.move(a, b)) {
      Audio2.play('miss');
      setStatus('<span class="dim">' + t('game.noMoves') + '</span>', 'warn');
      return false;
    }
    clearHint();
    Audio2.play('move');
    Native.haptic('light');
    syncWords();
    return true;
  }

  function bindBoard() {
    const board = $('board');
    let drag = null;

    board.addEventListener('pointerdown', (e) => {
      const g = S.game;
      if (!g) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const hit = tileCellAt(e.clientX, e.clientY);
      /* A 💣 tap counts even while a clear is playing: the tap is kept and the
       * bomb goes off when the animation ends, so it is never swallowed. */
      if (!g.ended && !S.endedShown && MR_ENGINE.isItem(g.board[hit.i])) {
        e.preventDefault();
        Audio2.unlock();
        clearTimeout(S.pendingConfirm);
        S.sel = null;
        queueBomb(hit.i);
        return;
      }
      if (S.busy || g.ended || S.endedShown) return;
      e.preventDefault();
      clearTimeout(S.pendingConfirm);
      Audio2.unlock();
      clearHint();
      const { i } = hit;
      /* tapping a second tile completes the swap */
      if (S.sel != null && S.sel !== i) {
        const from = S.sel;
        S.sel = null;
        doMove(from, i);
        return;
      }
      if (S.sel === i) {
        S.sel = null;
        paint();
        setStatus(g_html_drag());
        return;
      }
      drag = { from: i, id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
      try { board.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
    });

    board.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id || S.busy) return;
      e.preventDefault();
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 8) return;
        drag.moved = true;
        S.sel = null;
        S.dragFrom = drag.from;
        Native.haptic('light');
      }
      S.hover = tileCellAt(e.clientX, e.clientY).i;
      ghostAt(S.game.board[drag.from], e.clientX, e.clientY);
      paint();
      if (S.hover === drag.from) setStatus('<span class="dim">' + t('game.dropHere') + '</span>');
    });

    board.addEventListener('pointerup', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      hideGhost();
      const hover = S.hover;
      S.hover = null;
      S.dragFrom = null;
      if (d.moved) {
        if (hover != null && hover !== d.from) doMove(d.from, hover);
        else { paint(); setStatus('<span class="dim">' + t('game.cancel') + '</span>'); }
      } else {
        /* the tap may have landed on a 💣 that fell in under the finger */
        const at = tileCellAt(e.clientX, e.clientY).i;
        if (S.game && MR_ENGINE.isItem(S.game.board[at])) { queueBomb(at); return; }
        S.sel = d.from;
        paint();
        setStatus('<span class="dim">' + t('game.pickSecond') + '</span>', 'ok');
        Audio2.play('tap');
      }
    });

    board.addEventListener('pointercancel', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      hideGhost();
      S.hover = null;
      S.dragFrom = null;
      S.sel = null;
      paint();
      setStatus('<span class="dim">' + t('game.cancel') + '</span>');
    });
    board.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ============================================================
     the word book
     ============================================================ */
  /* Each found word lists the meanings that have been discovered: kanji,
   * English and ぶんるい on one card. */
  function s2senseRows(rows, lang) {
    return rows.map((row, i) => {
      const cat = t('cat.' + (row[3] || 'other'));
      const kanji = lang === 'ja' ? (row[2] && row[2] !== row[0] ? row[2] : row[0]) : row[0];
      const en = row[1] || '';
      const head = rows.length > 1 ? CIRCLED[i] + ' ' : '';
      const bits = [kanji, en].filter((x) => x && x !== '');
      return '<b class="sense">' + esc(head) + (bits.length ? esc(bits.join(' / ')) : '') +
        '<small>' + esc(cat) + '</small></b>';
    }).join('');
  }

  let bookLang = 'ja';
  let bookFilter = 'all';
  let bookShown = 400;
  const BOOK_STEP = 400;

  function renderBook() {
    $('bookTitle').textContent = t('book.title');
    qsa('#bookTabs button').forEach((b) => b.classList.toggle('on', b.dataset.book === bookLang));
    $('bookJa').textContent = t('lang.ja');
    $('bookEn').textContent = t('lang.en');
    const words = MR_ENGINE.allWords(bookLang);
    const found = new Set(bookOf(bookLang));
    $('bookProgress').textContent = t('book.progress') + ' ' + found.size + ' / ' + words.length;
    $('bookBar').style.width = Math.round((found.size / words.length) * 100) + '%';
    $('bookProNote').hidden = isPro();
    $('bookProNote').textContent = t('book.proLocked');
    const grid = $('bookGrid');
    const list = bookFilter === 'found' ? words.filter((w) => found.has(w)) : words;
    if (!list.length) {
      grid.innerHTML = '<div class="book-empty">' + t('book.empty') + '</div>';
      return;
    }
    const showAll = isPro();
    const lang = bookLang;
    const page = list.slice(0, bookShown);
    grid.innerHTML = page.map((w) => {
      const has = found.has(w);
      if (!has && !showAll) {
        return '<div class="word locked"><span class="w">' + t('book.locked') + '</span><i>' + w.length + '</i></div>';
      }
      const cls = 'word' + (has ? ' found' : ' pro-only') + (w.length >= 5 ? ' long' : '');
      const rows = MR_ENGINE.sensesOf(lang, w);
      const all = rows.length ? rows : [MR_ENGINE.glossRow(lang, w) || ['', '', '', 'other']];
      const shown = has && !showAll ? Math.min(all.length, discoveredSenses(lang, w)) : (has ? all.length : 1);
      const senseRows = s2senseRows(all.slice(0, Math.max(1, shown)), lang);
      return '<div class="' + cls + '" data-word="' + esc(w) + '" data-lang="' + lang + '">' +
        '<span class="w">' + (lang === 'en' ? w.toUpperCase() : w) + '</span>' +
        senseRows + '<i>' + w.length + '</i></div>';
    }).join('') + (list.length > page.length
      ? '<button class="more-btn" data-more="1">' + t('book.more') + ' (' + (list.length - page.length) + ')</button>'
      : '');
    if (S.settings.mean === 'off') $('bookProgress').textContent += ' · ' + t('book.meaningOff');
  }

  /* ============================================================
     settings screen
     ============================================================ */
  function renderSettings() {
    $('settingsTitle').textContent = t('settings.title');
    const rows = [
      ['sound', 'settings.sound'],
      ['bgm', 'settings.bgm'],
      ['vibe', 'settings.vibe'],
    ];
    for (const [key, label] of rows) {
      $('sw-' + key).classList.toggle('on', Boolean(S.settings[key]));
      $('lbl-' + key).textContent = t(label);
      $('sw-' + key).setAttribute('aria-checked', S.settings[key] ? 'true' : 'false');
    }
    $('lblSize').textContent = t('settings.size');
    $('lblUiLang').textContent = t('settings.uiLang');
    $('lblGame').textContent = t('settings.game');
    $('lblPlayLang2').textContent = t('settings.playLang');
    $('lblMean2').textContent = t('settings.mean');
    $('lblReverse2').textContent = t('settings.reverse');
    $('lblTempo2').textContent = t('settings.tempo');
    $('tempoNote').textContent = t('tempo.note');
    $('tempoNormal2').textContent = t('tempo.normal');
    $('tempoUp2').textContent = t('tempo.up');
    qsa('#tempoSeg2 button').forEach((b) => b.classList.toggle('on', b.dataset.tempo === S.settings.tempo));
    $('lbl-confirm').textContent = t('settings.confirm');
    $('confirmNote').textContent = t('settings.confirmNote');
    $('sw-confirm').classList.toggle('on', Boolean(S.settings.manualConfirm));
    $('sw-confirm').setAttribute('aria-checked', S.settings.manualConfirm ? 'true' : 'false');
    $('lblPro').textContent = t('settings.pro');
    $('lblProState').textContent = isPro() ? t('settings.proOwned') : t('common.free');
    $('lblRules').textContent = t('settings.rules');
    $('lblPrivacy').textContent = t('settings.privacy');
    $('lblReset').textContent = t('settings.reset');
    $('lblVersion').textContent = t('settings.version');
    $('versionValue').textContent = VERSION;
    $('szNormal').textContent = t('text.normal');
    $('szLarge').textContent = t('text.large');
    $('szXlarge').textContent = t('text.xlarge');
    qsa('#szSeg button').forEach((b) => b.classList.toggle('on', b.dataset.size === S.settings.text));
    buildLangGrid($('playLangGrid2'), 'settings');
    qsa('#meanSeg2 button').forEach((b) => b.classList.toggle('on', b.dataset.mean === S.settings.mean));
    qsa('#reverseSeg2 button').forEach((b) => b.classList.toggle('on', (b.dataset.rev === '1') === S.settings.reverse));
    $('meanJa2').textContent = t('lang.ja');
    $('meanEn2').textContent = t('lang.en');
    $('meanSelf2').textContent = t('opt.meanSelf');
    $('meanOff2').textContent = t('opt.off');
    $('reverseOn2').textContent = t('settings.on');
    $('szNative').textContent = 'iPhone: ' + ['標準', '大', '特大'][S.nativeScale];
    $('szNative').hidden = S.nativeScale === 0;
    buildLangSelect();
    applySize();
  }

  function buildLangSelect() {
    const sel = $('uiLangSelect');
    sel.innerHTML = MR_I18N.LANGS.map((l) => '<option value="' + l.code + '">' + l.name + '</option>').join('');
    sel.value = S.settings.uiLang;
  }

  /* ============================================================
     rules + privacy
     ============================================================ */
  function renderRules() {
    $('rulesTitle').textContent = t('rules.title');
    const keys = ['rules.r1', 'rules.r2', 'rules.r3', 'rules.r4', 'rules.r5', 'rules.r6', 'rules.r7', 'rules.curve', 'rules.bomb', 'rules.confirm'];
    $('rulesList').innerHTML = keys.map((k) => '<p>' + t(k) + '</p>' + (k === 'rules.curve' ? '<div class="reading-examples" aria-label="→ ↓ →↑ →↓ ↓→; × ← ↑ ↗ ↘"><span>✓ →</span><span>✓ ↓</span><span>✓ →↑</span><span>✓ →↓</span><span>✓ ↓→</span><span>× ←</span><span>× ↑</span><span>× ↗ ↘</span><span>× →↓→</span></div>' : '')).join('');
    $('tipsTitle').textContent = t('rules.tipTitle');
    const tipHtml = (key) => t(key).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    $('tip1').innerHTML = tipHtml('rules.tip1');
    $('tip2').innerHTML = tipHtml('rules.tip2');
    $('rulesClose').textContent = t('nav.close');
  }

  /* ============================================================
     PRO sheet
     ============================================================ */
  function renderPro() {
    $('proTitle').textContent = t('pro.title');
    $('proLead').textContent = t('pro.lead');
    /* PRO の特典は、実際に開くものだけを並べる（Build 113: しりとりモードの
     * 解放はなくなった）。f2=追加6言語 / f3=5×5・7×7 盤面 / f4=図鑑の全語と
     * ヒント無制限 / f5=買い切り。 */
    $('proList').innerHTML = ['pro.f2', 'pro.f4', 'pro.f5'].map((k) => '<li>' + t(k) + '</li>').join('');
    $('proBuy').textContent = isPro() ? t('pro.thanks') : t('pro.buy');
    $('proBuy').disabled = isPro();
    $('proRestore').textContent = t('pro.restore');
    $('proClose').setAttribute('aria-label', t('nav.close'));
    $('proPrice').textContent = MojiPro.priceLabel();
    $('proMsg').textContent = MojiPro.message();
  }

  function openPro() {
    if (S.screen !== 'pro') S.proReturn = S.screen;
    renderPro();
    show('pro');
  }

  /* ============================================================
     apply UI text everywhere
     ============================================================ */
  function applyLanguage() {
    document.documentElement.lang = S.settings.uiLang;
    document.title = S.settings.uiLang === 'ja' ? 'イングリッシュパズル' : 'English Puzzle';
    renderOpen();
    renderHome();
    renderSettings();
    renderRules();
    if (S.game) { renderHud(); renderFoundStrip(); }
    if (gameSheetOpen()) renderGameSheet();
    if (pauseOpen()) renderPause();
    if ($('resultBox').classList.contains('show')) renderResult();
    if (recordOpen()) renderRecord();
    if ($('screen-book').classList.contains('show')) renderBook();
  }

  /* ============================================================
     events
     ============================================================ */
  function bindEvents() {
    $('openStart').addEventListener('click', () => {
      Audio2.unlock();
      Audio2.play('tap');
      Native.haptic('light');
      show('home');
      renderHome();
    });

    $('modeSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-mode]');
      if (!b) return;
      Audio2.play('tap');
      S.settings.mode = b.dataset.mode;
      saveSettings();
      syncHomeOptions();
    });

    const chooseLang = (code) => {
      if (!code || code === S.settings.playLang) return false;
      if (!langFree(code) && !isPro()) { openPro('lang'); return false; }
      S.settings.playLang = code;
      // hiragana → English, everything else → Japanese
      S.settings.mean = code === 'ja' ? 'en' : 'ja';
      saveSettings();
      return true;
    };
    const chooseSize = (size) => {
      const n = Number(size);
      if (n !== FREE_SIZE || n === S.settings.size) return false;
      if (!sizeFree(n) && !isPro()) { openPro('size'); return false; }
      S.settings.size = n;
      saveSettings();
      return true;
    };
    const chooseText = (text) => {
      if (!TEXT_STEPS.includes(text)) return false;
      S.settings.text = text;
      saveSettings();
      return true;
    };

    ['#playLangGrid', '#playLangGrid2'].forEach((sel) => {
      $(sel.slice(1)).addEventListener('click', (e) => {
        const b = e.target.closest('button[data-lang]');
        if (!b) return;
        Audio2.play('tap');
        if (!chooseLang(b.dataset.lang)) return;
        renderHome(); renderSettings();
      });
    });

    $('meanSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-mean]');
      if (!b) return;
      S.settings.mean = b.dataset.mean;
      saveSettings();
      syncHomeOptions();
    });

    $('reverseSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-rev]');
      if (!b) return;
      S.settings.reverse = false;
      saveSettings();
      syncHomeOptions();
    });

    const chooseTempo = (value) => {
      if (!['normal', 'up'].includes(value) || value === S.settings.tempo) return false;
      S.settings.tempo = value;
      saveSettings();
      applyTempo();
      return true;
    };
    $('tempoSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tempo]');
      if (!b) return;
      Audio2.play('tap');
      if (chooseTempo(b.dataset.tempo)) syncHomeOptions();
    });
    $('tempoSeg2').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tempo]');
      if (!b) return;
      Audio2.play('tap');
      if (chooseTempo(b.dataset.tempo)) renderSettings();
    });

    $('homeStart').addEventListener('click', () => { Audio2.play('tap'); startGame(S.settings.mode || 'endless'); });
    $('bookBtn').addEventListener('click', () => { Audio2.play('tap'); show('book'); renderBook(); });
    $('settingsBtn').addEventListener('click', () => { Audio2.play('tap'); show('settings'); renderSettings(); });
    $('homeProBtn').addEventListener('click', () => openPro());

    /* 左上の ‹ は ひとやすみ（Build 117）: 誤タップで スコアが 消えない。 */
    $('pauseResume').addEventListener('click', () => {
      Audio2.play('tap');
      closePause();
      /* A word that was about to clear by itself goes on and clears. */
      if (S.game && !S.endedShown && !S.settings.manualConfirm && liveWords.length) syncWords();
      else if (S.game) renderHud();
    });
    $('pauseHome').addEventListener('click', () => { Audio2.play('tap'); pauseToHome(); });
    $('pauseBox').addEventListener('click', (e) => {
      /* カードの外（うすい幕）を押したら そのまま 続ける。 */
      if (e.target === $('pauseBox')) closePause();
    });
    $('homeResume').addEventListener('click', () => { Audio2.play('tap'); resumeRun(); });
    $('recClose').addEventListener('click', () => closeRecord());
    $('recordSheet').addEventListener('click', (e) => { if (e.target === $('recordSheet')) closeRecord(); });
    /* 右上は設定: プレイ中に文字サイズ・音・BGM・バイブ・訳語・確定ボタンを
     * その場で変えられる（タイマーは設定を開いている間止まる）。 */
    $('gMenuBtn').addEventListener('click', () => {
      if (S.busy) return;
      Audio2.play('tap');
      openGameSheet();
    });
    $('gsClose').addEventListener('click', () => closeGameSheet());
    $('gameSheet').addEventListener('click', (e) => {
      if (e.target === $('gameSheet')) closeGameSheet();
      const sw = e.target.closest('[data-sw]');
      if (sw) {
        const key = sw.dataset.sw;
        if (key === 'confirm') S.settings.manualConfirm = !S.settings.manualConfirm;
        else S.settings[key] = !S.settings[key];
        saveSettings();
        renderGameSheet();
        if (S.game && !S.settings.manualConfirm && liveWords.length) syncWords(); else renderHud();
        if (key === 'bgm') Audio2.sync();
        if (key === 'vibe' && S.settings.vibe) Native.haptic('light');
        if (key === 'sound' && S.settings.sound) Audio2.play('tap');
        if ($('screen-settings').classList.contains('show')) renderSettings();
        return;
      }
      const b = e.target.closest('.gs-seg button');
      if (!b) return;
      const group = b.closest('.gs-seg').dataset.group;
      if (group === 'text' && TEXT_STEPS.includes(b.dataset.v)) { S.settings.text = b.dataset.v; saveSettings(); applySize(); }
      if (group === 'tempo' && ['normal', 'up'].includes(b.dataset.v)) { S.settings.tempo = b.dataset.v; saveSettings(); applyTempo(); }
      if (group === 'mean' && ['ja', 'en', 'self', 'off'].includes(b.dataset.v)) { S.settings.mean = b.dataset.v; saveSettings(); renderFoundStrip(); }
      renderGameSheet();
      if ($('screen-settings').classList.contains('show')) renderSettings();
    });
    $('foundStrip').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-word]');
      if (!chip) return;
      Audio2.play('tap');
      openWordSheet(chip.dataset.word);
    });
    $('wsClose').addEventListener('click', () => closeWordSheet());
    $('wordSheet').addEventListener('click', (e) => {
      if (e.target === $('wordSheet')) closeWordSheet();
    });
    $('gConfirm').addEventListener('click', () => confirmTurn());
    $('gHint').addEventListener('click', () => {
      const g = S.game;
      if (!g || S.busy || g.ended || S.endedShown) return;
      /* Build 112: のこり手 1 ではヒント禁止（ボタンは disabled だが念のため）. */
      if (g.hintBlocked()) {
        setStatus('<span class="dim">' + esc(t('game.hintBlocked')) + '</span>', 'warn');
        return;
      }
      if (!isPro() && S.hintsLeft <= 0) { openPro(); return; }
      let info = g.hintInfo();
      if (!info) { g.ensureSolvable(); info = g.hintInfo(); paint(); }
      if (info) {
        /* ヒント1回＝のこり手1手（60秒は手数むげんなので減らない）. */
        if (!g.spendHint()) { renderHud(); return; }
        if (!isPro()) S.hintsLeft--;
        hintPair = [info.a, info.b];
        hintInfo = info;
        paint();
        setStatus('<span class="w">' + esc(dispWord(info.word)) + '</span><span class="dim">' +
          t('game.hintMake') + ' ／ ' + t('game.hintPair') + '</span>' +
          (g.hintCostsMove() ? '<span class="next">' + esc(t('game.hintCost')) + '</span>' : ''), 'ok');
        Audio2.play('tap');
      } else {
        clearHint();
        paint();
        setStatus('<span class="dim">' + t('game.noHint') + '</span>', 'warn');
      }
    });
    $('resAgain').addEventListener('click', () => { closeResult(); startGame(S.game ? S.game.mode : 'endless'); });
    $('resHome').addEventListener('click', () => { closeResult(); stopTimer(); show('home'); renderHome(); });
    $('resRecord').addEventListener('click', () => { Audio2.play('tap'); openRecord(); });
    $('resShare').addEventListener('click', () => { Audio2.play('tap'); shareResult(); });

    $('bookBack').addEventListener('click', () => { show('home'); renderHome(); });
    $('bookTabs').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-book]');
      if (!b) return;
      bookLang = b.dataset.book;
      bookShown = BOOK_STEP;
      renderBook();
    });
    $('bookProNote').addEventListener('click', () => openPro());
    $('bookGrid').addEventListener('click', (e) => {
      const more = e.target.closest('[data-more]');
      if (more) { bookShown += BOOK_STEP; renderBook(); return; }
      const card = e.target.closest('[data-word]');
      if (!card) return;
      Audio2.play('tap');
      openWordSheet(card.dataset.word, card.dataset.lang || bookLang);
    });

    $('settingsBack').addEventListener('click', () => { show('home'); renderHome(); });

    const toggles = { sound: 'sound', bgm: 'bgm', vibe: 'vibe' };
    for (const key of Object.keys(toggles)) {
      $('sw-' + key).addEventListener('click', () => {
        S.settings[key] = !S.settings[key];
        saveSettings();
        renderSettings();
        if (S.game) renderHud();
        if (key === 'sound' && S.settings.sound) Audio2.play('tap');
        if (key === 'bgm') Audio2.sync();
        if (key === 'vibe' && S.settings.vibe) Native.haptic('light');
      });
    }
    $('sw-confirm').addEventListener('click', () => {
      S.settings.manualConfirm = !S.settings.manualConfirm;
      saveSettings();
      renderSettings();
      if (S.game) { if (!S.settings.manualConfirm && liveWords.length) syncWords(); else renderHud(); }
      Native.haptic('light');
    });

    $('szSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-size]');
      if (!b) return;
      if (!chooseText(b.dataset.size)) return;
      renderSettings();
    });

    $('uiLangSelect').addEventListener('change', (e) => {
      S.settings.uiLang = MR_I18N.normalize(e.target.value);
      saveSettings();
      applyLanguage();
    });

    $('meanSeg2').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-mean]');
      if (!b) return;
      S.settings.mean = b.dataset.mean;
      saveSettings();
      renderSettings();
    });
    $('reverseSeg2').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-rev]');
      if (!b) return;
      S.settings.reverse = false;
      saveSettings();
      renderSettings();
    });

    $('rulesBtn').addEventListener('click', () => { show('rules'); renderRules(); });
    $('rulesClose').addEventListener('click', () => { show('settings'); renderSettings(); });
    $('privacyBtn').addEventListener('click', () => { window.location.href = 'privacy.html'; });
    $('resetBtn').addEventListener('click', () => {
      if (!window.confirm(t('settings.resetAsk'))) return;
      S.records = { best: {}, book: {}, senses: {} };
      saveRecords();
      toast(t('settings.reset'));
      renderSettings();
      renderHome();
    });
    $('proRow').addEventListener('click', () => openPro());

    $('proClose').addEventListener('click', () => {
      const back = S.proReturn || 'home';
      show(back);
      if (back === 'home') renderHome();
      if (back === 'book') renderBook();
      if (back === 'settings') renderSettings();
      if (back === 'game' && S.game) paint();
    });
    $('proBuy').addEventListener('click', async () => {
      const r = await MojiPro.buy();
      $('proMsg').textContent = MojiPro.message();
      renderPro();
      if (r === 'success') { Audio2.play('buy'); Native.haptic('success'); renderHome(); }
    });
    $('proRestore').addEventListener('click', async () => {
      const r = await MojiPro.restore();
      $('proMsg').textContent = MojiPro.message();
      renderPro();
      if (r === 'owned') { Audio2.play('buy'); renderHome(); }
    });

    window.addEventListener('resize', () => { if (S.game) drawLines(liveWords); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) Audio2.stopBgm();
      else Audio2.sync();
    });
  }

  /* ============================================================
     boot
     ============================================================ */
  async function boot() {
    fitSettings();
    bindBoard();
    bindEvents();
    applyLanguage();
    applySize();
    applyTempo();
    show('open');
    renderOpen();
    Native.textScale().then((step) => {
      S.nativeScale = step;
      applySize();
      if (S.screen === 'settings') renderSettings();
    });
    try {
      await MojiPro.refresh();
      if (isPro() !== Boolean(S.pro.owned)) { /* refresh already saved */ }
      renderOpen();
      renderHome();
    } catch (e) { /* the store stays closed */ }
    window.__MR_READY__ = true;
    document.documentElement.setAttribute('data-ready', '1');
  }

  /* StoreKit can answer later (Ask to Buy, a restore on another device). */
  window.__MR_PRO_CHANGED__ = (owned) => {
    S.pro.owned = Boolean(owned);
    savePro();
    renderHome();
    if (S.screen === 'pro') renderPro();
    if (S.screen === 'book') renderBook();
    if (S.screen === 'settings') renderSettings();
  };

  /* ---------- test / review hooks ---------- */
  window.__MR__ = {
    version: VERSION,
    state: () => (S.game ? S.game.snapshot() : null),
    best: (mode) => bestOf(mode || (S.game ? S.game.mode : S.settings.mode || 'endless')),
    screen: () => S.screen,
    settings: () => Object.assign({}, S.settings),
    setScreen: (s) => { show(s); if (s === 'book') renderBook(); if (s === 'settings') renderSettings(); },
    start: (mode) => startGame(mode),
    board: () => (S.game ? S.game.board.slice() : []),
    setBoard: (a) => { S.game.setBoard(a); liveWords = []; syncWords(); },
    words: () => (S.game ? S.game.words().map((w) => w.word) : []),
    hint: () => (S.game ? S.game.hint() : null),
    hintInfo: () => (S.game ? S.game.hintInfo() : null),
    currentHint: () => (hintInfo ? Object.assign({}, hintInfo) : null),
    solutions: () => (S.game ? S.game.solutions() : []),
    move: (a, b) => doMove(a, b),
    undo: () => (S.game ? S.game.undoMove() : false),
    resetTurn: () => (S.game ? (S.game.resetTurn(), true) : false),
    confirm: async () => { await confirmTurn(); return S.game ? S.game.snapshot() : null; },
    rules: () => (S.game ? { turns: S.game.turns, movesLeft: S.game.movesLeft, mode: S.game.mode } : null),
    setManual: (v) => {
      S.settings.manualConfirm = Boolean(v);
      saveSettings();
      if (S.game) { if (!S.settings.manualConfirm && liveWords.length) syncWords(); else renderHud(); }
      return S.settings.manualConfirm;
    },
    manual: () => Boolean(S.settings.manualConfirm),
    confirmVisible: () => !$('gConfirm').hidden,
    foundLog: () => (S.game ? (S.game.foundLog || []).slice() : []),
    foundShown: () => document.querySelectorAll('#foundStrip .chip[data-word]').length,
    wordInfo: (w, lang) => wordInfo(w, lang),
    senses: (w, lang) => MR_ENGINE.sensesOf(lang || (S.game ? S.game.lang : S.settings.playLang), w),
    senseLog: () => (S.game && S.game.senseLog ? S.game.senseLog.slice() : []),
    discovered: (w, lang) => discoveredSenses(lang || (S.game ? S.game.lang : S.settings.playLang), w),
    tempo: () => S.settings.tempo,
    timing: () => Object.assign({}, tempoMs()),
    setTempo: (v) => {
      S.settings.tempo = ['normal', 'up'].includes(v) ? v : 'normal';
      saveSettings();
      applyTempo();
      renderHome(); renderSettings();
      if (gameSheetOpen()) renderGameSheet();
      return S.settings.tempo;
    },
    openWord: (w) => { openWordSheet(w); return true; },
    wordSheetOpen: () => $('wordSheet').classList.contains('show'),
    openGameSettings: () => { openGameSheet(); return true; },
    gameSheetOpen: () => gameSheetOpen(),
    closeSheet: () => { closeGameSheet(); closeWordSheet(); },
    cancelAuto: () => { clearTimeout(S.pendingConfirm); return true; },
    swap: (a, b) => {
      const g = S.game;
      const tmp = g.board[a]; g.board[a] = g.board[b]; g.board[b] = tmp;
      paint();
    },
    resolveNow: async (pair) => {
      const g = S.game;
      if (pair) {
        const tmp = g.board[pair[0]]; g.board[pair[0]] = g.board[pair[1]]; g.board[pair[1]] = tmp;
      }
      const res = g.resolve();
      if (res.steps.length) {
        for (const step of res.steps) bookAdd(g.lang, step.words.map((w) => w.word));
        renderFoundStrip();
      }
      paint();
      return { steps: res.steps.length, gained: res.gained, words: res.steps.flatMap((s) => s.words.map((w) => w.word)) };
    },
    bookCount: (lang) => bookOf(lang || S.settings.playLang).length,
    grantPro: () => {
      S.pro.owned = true; savePro();
      renderPro(); renderHome(); renderSettings();
      return true;
    },
    revokePro: () => {
      S.pro.owned = false; savePro();
      renderPro(); renderHome(); renderSettings();
      return true;
    },
    isPro: () => isPro(),
    gloss: (w) => (S.game ? S.game.glossOf(w) : MR_ENGINE.glossIn(S.settings.playLang, w, S.settings.mean)),
    i18nMissing: () => {
      const keys = MR_I18N.keys();
      const out = {};
      for (const l of MR_I18N.LANGS) {
        const miss = keys.filter((k) => MR_I18N.TABLE[l.code][k] == null);
        if (miss.length) out[l.code] = miss;
      }
      return out;
    },
    setUiLang: (code) => {
      S.settings.uiLang = MR_I18N.normalize(code);
      saveSettings(); applyLanguage();
      return S.settings.uiLang;
    },
    setText: (text) => { S.settings.text = TEXT_STEPS.includes(text) ? text : 'normal'; saveSettings(); applySize(); return effectiveSize(); },
    text: () => effectiveSize(),
    end: (reason) => endGame(reason),
    /* Build 117: ひとやすみ・つづきから・スコア記録・シェア */
    pause: () => { openPause(); return pauseOpen(); },
    pauseOpen: () => pauseOpen(),
    resumePause: () => { closePause(); return true; },
    pauseHome: () => { pauseToHome(); return true; },
    hasResume: () => Boolean(S.resume),
    resume: () => { resumeRun(); return S.game ? S.game.snapshot() : null; },
    resultOpen: () => $('resultBox').classList.contains('show'),
    lastResult: () => (S.lastResult ? Object.assign({}, S.lastResult) : null),
    history: () => historyOf(null).map((h) => Object.assign({}, h)),
    openRecord: () => { openRecord(); return true; },
    recordOpen: () => recordOpen(),
    closeRecord: () => { closeRecord(); return true; },
    shareText: () => shareText(),
    share: () => shareResult(),
    timeLeft: () => Math.round(S.remaining),
    busy: () => S.busy,
    setLang: (code) => { S.settings.playLang = code; saveSettings(); renderHome(); renderSettings(); return code; },
    setSize: (n) => { S.settings.size = FREE_SIZE; saveSettings(); applySize(); renderHome(); renderSettings(); return S.settings.size; },
    bombs: () => (S.game ? S.game.bombCells() : []),
    bombsMade: () => (S.game ? S.game.bombsMade : 0),
    explode: async (i) => { await blast(i); return true; },
    bgm: () => ({ setting: S.settings.bgm, running: Audio2.isRunning() }),
    best: (mode) => bestOf(mode || (S.game ? S.game.mode : 'endless')),
    lastWords: () => liveWords.map((w) => w.word),
    lineCount: () => document.querySelectorAll('#lines g.wordline').length,
    resetRecords: () => { S.records = { best: {}, book: {}, senses: {} }; saveRecords(); return true; },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
