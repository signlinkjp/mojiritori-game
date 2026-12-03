/* MojiRitori — screens and everything the player touches.
 *
 * The engine (engine.js) judges words; this file owns the DOM: the opening,
 * the mode screen, the board animation, the word book, the settings and the
 * PRO sheet. Nothing here reaches the network; every record stays in
 * localStorage on the device.
 */
(() => {
  'use strict';

  const N = 6, CELLS = 36;
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);
  const qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const VERSION = '1.0.0';
  const KEY_SETTINGS = 'mr.settings.v1';
  const KEY_RECORDS = 'mr.records.v1';
  const KEY_PRO = 'mr.pro.v1';

  /* ============================================================
     settings + records
     ============================================================ */
  const defaultSettings = () => ({
    uiLang: '',
    playLang: 'ja',
    mean: 'en',
    reverse: false,
    mode: 'endless',
    sound: true,
    bgm: true,
    vibe: true,
    size: 'normal',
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

  const S = {
    settings: Object.assign(defaultSettings(), readJson(KEY_SETTINGS, {})),
    records: Object.assign({ best: {}, book: {} }, readJson(KEY_RECORDS, {})),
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
  };

  if (!S.settings.uiLang) S.settings.uiLang = MR_I18N.normalize((navigator.language || 'ja'));
  S.settings.uiLang = MR_I18N.normalize(S.settings.uiLang);
  if (!['normal', 'large', 'xlarge'].includes(S.settings.size)) S.settings.size = 'normal';
  if (!['ja', 'en'].includes(S.settings.playLang)) S.settings.playLang = 'ja';
  if (!['ja', 'en', 'off'].includes(S.settings.mean)) S.settings.mean = S.settings.playLang === 'en' ? 'ja' : 'en';
  if (!['endless', 'time', 'shiritori'].includes(S.settings.mode)) S.settings.mode = 'endless';

  const saveSettings = () => writeJson(KEY_SETTINGS, S.settings);
  const saveRecords = () => writeJson(KEY_RECORDS, S.records);
  const savePro = () => writeJson(KEY_PRO, S.pro);

  const t = (key) => MR_I18N.t(S.settings.uiLang, key);

  const isPro = () => Boolean(S.pro.owned);

  /* ---------- records ---------- */
  function bestKey(mode) { return mode + '.' + S.settings.playLang; }
  function bestOf(mode) {
    const v = S.records.best[bestKey(mode)];
    return typeof v === 'number' ? v : 0;
  }
  function recordBest(mode, score) {
    if (score <= bestOf(mode)) return false;
    S.records.best[bestKey(mode)] = score;
    saveRecords();
    return true;
  }
  function bookOf(lang) {
    const list = S.records.book[lang];
    return Array.isArray(list) ? list : [];
  }
  function bookAdd(lang, words) {
    const list = bookOf(lang);
    const set = new Set(list);
    let added = 0;
    for (const w of words) if (!set.has(w)) { set.add(w); list.push(w); added++; }
    if (added) { S.records.book[lang] = list; saveRecords(); }
    return added;
  }

  /* ============================================================
     text size: our three steps, raised by the iPhone setting
     ============================================================ */
  const SCALE_STEPS = ['normal', 'large', 'xlarge'];
  function effectiveSize() {
    const user = SCALE_STEPS.indexOf(S.settings.size);
    return SCALE_STEPS[Math.max(user, S.nativeScale)] || 'normal';
  }
  function applySize() {
    const size = effectiveSize();
    document.documentElement.setAttribute('data-size', size);
    qsa('#szSeg button').forEach((b) => b.classList.toggle('on', b.dataset.size === S.settings.size));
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
    let bgmTimer = 0;
    let bgmStep = 0;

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

    function play(name, level) {
      if (!S.settings.sound) return;
      const c = ac();
      if (!c) return;
      try {
        if (name === 'clear') {
          const n = Math.min(6, Math.max(2, level || 2));
          for (let i = 0; i < n; i++) blip(523.25 * Math.pow(2, (i * 3) / 12), i * 0.055, 0.18, 0.05);
        } else if (name === 'chain') {
          const steps = [0, 2, 4, 7, 9, 12];
          const n = Math.min(6, Math.max(1, level || 1));
          for (let i = 0; i < n; i++) blip(659.25 * Math.pow(2, steps[i] / 12), i * 0.07, 0.22, 0.055);
        } else if (name === 'tap') {
          blip(880, 0, 0.06, 0.03, 'sine');
        } else if (name === 'move') {
          blip(392, 0, 0.05, 0.02, 'sine');
        } else if (name === 'miss') {
          blip(196, 0, 0.12, 0.035, 'sawtooth');
        } else if (name === 'win') {
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(f, i * 0.09, 0.28, 0.05));
        } else if (name === 'buy') {
          [659.25, 880, 1174.66].forEach((f, i) => blip(f, i * 0.08, 0.3, 0.06));
        }
      } catch (e) { /* silent */ }
    }

    /* A slow four-bar arpeggio; deliberately quiet so it never fights the game. */
    const BGM_CHORDS = [
      [261.63, 329.63, 392.0, 523.25],
      [293.66, 349.23, 440.0, 587.33],
      [246.94, 293.66, 392.0, 493.88],
      [261.63, 329.63, 415.3, 523.25],
    ];
    function bgmTick() {
      if (!S.settings.bgm) return;
      const chord = BGM_CHORDS[bgmStep % BGM_CHORDS.length];
      const note = chord[bgmStep % chord.length];
      blip(note, 0, 0.9, 0.014, 'sine');
      if (bgmStep % 4 === 0) blip(chord[0] / 2, 0, 1.4, 0.012, 'sine');
      bgmStep++;
    }
    function startBgm() {
      if (bgmTimer || !S.settings.bgm) return;
      ac();
      bgmTimer = setInterval(bgmTick, 620);
    }
    function stopBgm() {
      if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = 0; }
    }
    function sync() {
      if (S.settings.bgm && S.screen === 'game') startBgm(); else stopBgm();
    }
    function unlock() { ac(); }

    return { play, startBgm, stopBgm, sync, unlock };
  })();

  /* ============================================================
     screens
     ============================================================ */
  function show(screen) {
    S.screen = screen;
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

  function renderHome() {
    $('homeTitle').textContent = t('home.title');
    $('homeStart').textContent = t('home.start');
    $('bookBtnLabel').textContent = t('home.book');
    $('settingsBtnLabel').textContent = t('settings.title');
    $('homeBestLabel').textContent = t('home.best');
    $('modeEndless').textContent = t('mode.endless');
    $('modeEndlessDesc').textContent = t('mode.endlessDesc');
    $('modeTime').textContent = t('mode.time');
    $('modeTimeDesc').textContent = t('mode.timeDesc');
    $('modeShiritori').textContent = t('mode.shiritori');
    $('modeShiritoriDesc').textContent = t('mode.shiritoriDesc');
    $('optPlayLangLabel').textContent = t('opt.playLang');
    $('optMeanLabel').textContent = t('opt.mean');
    $('optReverseLabel').textContent = t('opt.reverse');
    $('langJa').textContent = t('lang.ja');
    $('langEn').textContent = t('lang.en');
    $('meanJa').textContent = t('lang.ja');
    $('meanEn').textContent = t('lang.en');
    $('meanOff').textContent = t('opt.off');
    $('reverseOn').textContent = t('settings.on');
    $('homeProBtn').textContent = isPro() ? t('pro.ownedBadge') : t('common.pro');
    const lock = $('modeShiritoriLock');
    if (lock) lock.hidden = isPro();
    syncHomeOptions();
  }

  function syncHomeOptions() {
    qsa('#modeSeg button[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.settings.mode));
    qsa('#playLangSeg button').forEach((b) => b.classList.toggle('on', b.dataset.lang === S.settings.playLang));
    qsa('#meanSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mean === S.settings.mean));
    qsa('#reverseSeg button').forEach((b) => b.classList.toggle('on', (b.dataset.rev === '1') === S.settings.reverse));
    const m = S.settings.mode || 'endless';
    $('homeBestValue').textContent = bestOf(m).toLocaleString();
  }

  /* ============================================================
     the game screen
     ============================================================ */
  function ensureTiles() {
    const el = $('board');
    el.dataset.en = S.settings.playLang === 'en' ? '1' : '0';
    if (S.tiles.length !== CELLS) {
      el.replaceChildren();
      S.tiles = Array.from({ length: CELLS }, (_, i) => {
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

  const VOWELS = [
    ['あかさたなはまやらわがざだばぱぁゃ', 0],
    ['いきしちにひみりぎじぢびぴ', 1],
    ['うくすつぬふむゆるぐずづぶぷゅ', 2],
    ['えけせてねへめれげぜでべぺ', 3],
    ['おこそとのほもよろをごぞどぼぽょ', 4],
    ['んっー', 5],
  ];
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

  let vanish = new Set(), fallSet = new Set(), popCells = new Set(), hintPair = null, liveWords = [], burst = false;

  function paint() {
    ensureTiles();
    const g = S.game;
    const hl = new Set();
    for (const m of liveWords) for (const c of m.cells) hl.add(c);
    const held = S.drag ? S.drag.at : -1;
    for (let i = 0; i < CELLS; i++) {
      const tile = S.tiles[i];
      const ch = g.board[i];
      tile.textContent = ch == null ? '' : dispChar(ch);
      let cls = 'tile';
      cls += ch == null ? ' empty' : ' ' + colorClass(ch);
      if (hl.has(i)) cls += ' word';
      if (i === held) cls += ' held';
      if (hintPair && hintPair.indexOf(i) >= 0) cls += ' hint';
      if (vanish.has(i)) cls += ' vanish';
      if (fallSet.has(i)) cls += ' fall';
      if (popCells.has(i)) cls += ' pop';
      tile.className = cls;
    }
    drawLines(liveWords);
    renderHud();
  }

  function drawLines(words) {
    const svg = $('lines');
    const board = $('board');
    const w = board.clientWidth, h = board.clientHeight;
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    qsa('g.wordline', svg).forEach((g) => g.remove());
    if (!words || !words.length) return;
    for (const m of words) {
      const a = centerOf(m.cells[0]);
      const b = centerOf(m.cells[m.cells.length - 1]);
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'wordline' + (burst ? ' burst' : ''));
      g.dataset.word = m.word;
      for (const cls of ['glow', 'core']) {
        const ln = document.createElementNS(NS, 'line');
        ln.setAttribute('x1', a.x); ln.setAttribute('y1', a.y);
        ln.setAttribute('x2', b.x); ln.setAttribute('y2', b.y);
        ln.setAttribute('class', cls);
        ln.style.setProperty('--len', len);
        ln.setAttribute('stroke-dasharray', len);
        g.appendChild(ln);
      }
      const cap = document.createElementNS(NS, 'circle');
      cap.setAttribute('cx', b.x); cap.setAttribute('cy', b.y); cap.setAttribute('r', 6);
      cap.setAttribute('class', 'cap');
      g.appendChild(cap);
      svg.appendChild(g);
    }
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
    } else if (g.mode === 'shiritori') {
      $('gThirdLabel').textContent = t('game.shiritori');
      $('gThird').textContent = g.shiStreak ? '×' + (1.5 + 0.5 * (g.shiStreak - 1)).toFixed(1) : '—';
    } else {
      $('gThirdLabel').textContent = t('game.words');
      $('gThird').textContent = String(g.foundTotal);
    }
    $('gHintLabel').textContent = t('game.hint');
    $('collHeadLabel').textContent = t('game.found');
    $('gNewLabel').textContent = t('nav.home');
    $('gNew').addEventListener('click', () => {
      if (S.busy) return;
      if (S.game && S.game.score > 0) endGame(); else { stopTimer(); show('home'); renderHome(); }
    });
    $('gMenuBtn').setAttribute('aria-label', t('game.menu'));
  }

  function setStatus(html, cls) {
    const el = $('status');
    el.className = 'status ' + (cls || '');
    let extra = '';
    const g = S.game;
    if (g && g.mode === 'shiritori' && g.last) {
      const head = MR_ENGINE.nextHead(g.last, g.lang);
      if (head) extra = '<span class="next">' + t('game.next') + '「' + dispWord(head) + '」</span>';
    }
    el.innerHTML = html + extra;
  }

  let popToken = 0;
  function showPopup(step) {
    const el = $('pop');
    const main = step.words.map((w) => dispWord(w.word));
    const multi = main.length > 1;
    let badge = '';
    if (step.chain > 1) badge = '<div class="badge">' + step.chain + ' ' + t('popup.chain') + '</div>';
    else if (multi) badge = '<div class="badge">' + main.length + ' ' + t('popup.multi') + '</div>';
    const gloss = step.words.length === 1 ? S.game.glossOf(step.words[0].word) : '';
    const sub = [];
    const unit = S.settings.playLang === 'en' ? t('popup.letters') : t('popup.moji');
    sub.push(step.words[0].len + ' ' + unit);
    if (step.shiWord) sub.push(t('popup.shiritori') + ' ×' + step.sm.toFixed(1));
    if (step.bonus) sub.push(t('popup.clear') + ' +' + step.bonus);
    sub.push('+' + step.pts.toLocaleString());
    el.innerHTML =
      '<div class="box">' + badge +
      '<div class="main' + (multi ? ' multi' : '') + '">' + main.join('・') + '</div>' +
      (gloss ? '<div class="gloss">' + gloss + '</div>' : '') +
      '<div class="sub">' + sub.join(' ／ ') + '</div></div>';
    el.classList.add('show');
    const token = ++popToken;
    setTimeout(() => { if (token === popToken) el.classList.remove('show'); }, 470);
    setTimeout(() => { if (token === popToken) el.innerHTML = ''; }, 780);
  }

  function renderFoundStrip() {
    const g = S.game;
    const body = $('foundStrip');
    const list = g.found.slice().reverse().slice(0, 30);
    $('foundCount').textContent = String(g.found.length);
    if (!list.length) {
      body.innerHTML = '<span class="chip empty-chip">' + t('book.empty') + '</span>';
      return;
    }
    body.innerHTML = list.map((w) => {
      const cls = 'chip' + (w.length >= 5 ? ' gold' : '');
      const gl = g.glossOf(w);
      return '<span class="' + cls + '">' + dispWord(w) + (gl ? '<b>（' + gl + '）</b>' : '') +
        '<i>' + w.length + '</i></span>';
    }).join('');
  }

  function startGame(mode) {
    const m = mode || S.settings.mode || 'endless';
    if (m === 'shiritori' && !isPro()) { openPro('shiritori'); return; }
    S.settings.mode = m;
    saveSettings();
    S.hintsLeft = isPro() ? Infinity : 3;
    S.remaining = 60;
    S.running = m === 'time';
    S.paused = false;
    S.deadline = m === 'time' ? performance.now() + 60000 : 0;
    S.bestThisRound = false;
    vanish = new Set(); fallSet = new Set(); popCells = new Set(); hintPair = null; liveWords = []; burst = false;
    S.game = MR_ENGINE.create({
      lang: S.settings.playLang,
      mode: m,
      reverse: S.settings.reverse,
      mean: S.settings.mean,
      pro: isPro(),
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
      if (S.remaining <= 0 && !S.busy && !S.drag) endGame();
    }, 100);
  }
  function stopTimer() { if (S.timer) { clearInterval(S.timer); S.timer = 0; } }

  function endGame() {
    const g = S.game;
    if (!g) return;
    S.running = false;
    g.ended = true;
    stopTimer();
    const best = recordBest(g.mode, g.score);
    S.bestThisRound = best;
    $('resTitle').textContent = g.mode === 'time' ? t('result.timeup') : t('result.title');
    $('resScoreLabel').textContent = t('result.score');
    $('resScore').textContent = g.score.toLocaleString();
    $('resDetail').innerHTML =
      t('result.words') + ' ' + g.found.length + ' ／ ' + t('result.chain') + ' ' + g.bestChain;
    $('resBest').hidden = !best;
    $('resBest').textContent = t('result.best');
    $('resAgain').textContent = t('result.again');
    $('resHome').textContent = t('nav.home');
    $('resultBox').classList.add('show');
    Audio2.play('win');
    Native.haptic('success');
  }

  function closeResult() { $('resultBox').classList.remove('show'); }

  /* ---------- one player move ---------- */
  async function resolve() {
    const g = S.game;
    if (!g || !S.drag || S.busy) return;
    const d = S.drag;
    S.drag = null;
    S.busy = true;
    hintPair = null;
    liveWords = g.words();
    if (!liveWords.length) {
      g.board = d.before.slice();
      liveWords = [];
      paint();
      setStatus('<span class="dim">' + t('game.noWord') + '</span>', 'warn');
      Audio2.play('miss');
      Native.haptic('warning');
      S.busy = false;
      return;
    }
    paint();
    setStatus(liveWords.map((w) => '<span class="w">' + dispWord(w.word) + '</span>').join('') +
      '<span class="dim">' + (liveWords.length > 1 ? liveWords.length + ' ' + t('popup.multi') : liveWords[0].len + ' ' + (S.settings.playLang === 'en' ? t('popup.letters') : t('popup.moji'))) + '</span>', 'ok');

    const res = g.resolve();
    for (const step of res.steps) {
      liveWords = step.words;
      burst = true;
      paint();
      Audio2.play(step.chain > 1 ? 'chain' : 'clear', step.chain > 1 ? step.chain + 1 : step.words[0].len);
      Native.haptic(step.chain > 1 ? 'success' : 'light');
      await sleep(300);
      burst = false;
      bookAdd(g.lang, step.words.map((w) => w.word));
      S.game.foundTotal = S.game.foundTotal;
      renderHud();
      renderFoundStrip();
      showPopup(step);
      await sleep(360);

      liveWords = [];
      vanish = new Set(step.words.flatMap((m) => m.cells));
      paint();
      await sleep(150);

      vanish = new Set();
      g.board = step.afterClear.slice();
      paint();
      await sleep(70);

      g.board = step.afterFall.slice();
      fallSet = new Set(step.touched);
      paint();
      await sleep(240);
      fallSet = new Set();
    }

    liveWords = [];
    renderFoundStrip();
    if (res.noteCells && res.noteCells.length) {
      popCells = new Set(res.noteCells);
      setTimeout(() => { popCells = new Set(); paint(); }, 420);
    }
    paint();
    const msg = '<span class="w">+' + res.gained.toLocaleString() + '</span><span class="dim">' +
      (res.steps.length > 1 ? res.steps.length + ' ' + t('game.chainN') : t('game.gained')) + '</span>';
    setStatus(res.note === 'reshuffle' ? t('game.reshuffle') : msg, res.note === 'reshuffle' ? 'warn' : 'ok');
    S.busy = false;
    if (S.settings.playLang === 'en') $('board').dataset.en = '1';
  }

  /* ---------- pointer input ---------- */
  function tileCellAt(cx, cy) {
    const board = $('board');
    const r = board.getBoundingClientRect();
    const t0 = S.tiles[0], t1 = S.tiles[1], t6 = S.tiles[6];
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

  function moveCell(x, y) {
    const d = S.drag, g = S.game;
    if (!d) return;
    let a = d.at, ax = a % N, ay = (a / N) | 0;
    let guard = 0;
    while ((ax !== x || ay !== y) && guard++ < 12) {
      if (Math.abs(x - ax) >= Math.abs(y - ay) && ax !== x) ax += Math.sign(x - ax);
      else if (ay !== y) ay += Math.sign(y - ay);
      else break;
      const b = ay * N + ax;
      const tmp = g.board[a]; g.board[a] = g.board[b]; g.board[b] = tmp;
      a = b;
      d.moved = true;
    }
    d.at = a;
  }

  function bindBoard() {
    const board = $('board');

    board.addEventListener('pointerdown', (e) => {
      const g = S.game;
      if (!g || S.busy || g.ended || S.drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      Audio2.unlock();
      hintPair = null;
      const { i } = tileCellAt(e.clientX, e.clientY);
      S.drag = { at: i, before: g.board.slice(), id: e.pointerId, moved: false, x: e.clientX, y: e.clientY };
      try { board.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
      liveWords = [];
      paint();
      setStatus('<span class="dim">' + t('game.searching') + '</span>');
      Audio2.play('move');
    });

    board.addEventListener('pointermove', (e) => {
      const d = S.drag;
      if (!d || e.pointerId !== d.id || S.busy) return;
      e.preventDefault();
      const evts = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      const list = evts.length ? evts : [e];
      for (const p of list) {
        const dx = p.clientX - d.x, dy = p.clientY - d.y;
        const stepPx = Math.max(8, S.tiles[0].offsetWidth / 3);
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / stepPx));
        for (let k = 1; k <= steps; k++) {
          const { x, y } = tileCellAt(d.x + (dx * k) / steps, d.y + (dy * k) / steps);
          moveCell(x, y);
        }
        d.x = p.clientX; d.y = p.clientY;
      }
      liveWords = S.game.words();
      paint();
      if (!liveWords.length) setStatus('<span class="dim">' + t('game.dragMore') + '</span>');
      else setStatus(liveWords.map((w) => '<span class="w">' + dispWord(w.word) + '</span>').join('') +
        '<span class="dim">' + (liveWords.length > 1 ? liveWords.length + ' ' + t('popup.multi')
          : liveWords[0].len + ' ' + (S.settings.playLang === 'en' ? t('popup.letters') : t('popup.moji'))) + '</span>', 'ok');
    });

    board.addEventListener('pointerup', (e) => {
      if (S.drag && S.drag.id === e.pointerId) resolve();
    });
    board.addEventListener('pointercancel', (e) => {
      if (S.drag && S.drag.id === e.pointerId) {
        S.game.board = S.drag.before.slice();
        S.drag = null;
        liveWords = [];
        paint();
        setStatus('<span class="dim">' + t('game.cancel') + '</span>');
      }
    });
    board.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ============================================================
     the word book
     ============================================================ */
  let bookLang = 'ja';
  let bookFilter = 'all';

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
    grid.innerHTML = list.map((w) => {
      const has = found.has(w);
      if (!has && !showAll) {
        return '<div class="word locked"><span class="w">' + t('book.locked') + '</span><i>' + w.length + '</i></div>';
      }
      const gloss = S.settings.mean === 'off' ? '' : MR_ENGINE.glossIn(lang, w, S.settings.mean);
      const cls = 'word' + (has ? ' found' : ' pro-only') + (w.length >= 5 ? ' long' : '');
      return '<div class="' + cls + '"><span class="w">' + (lang === 'en' ? w.toUpperCase() : w) + '</span>' +
        (gloss ? '<b>' + gloss + '</b>' : '') + '<i>' + w.length + '</i></div>';
    }).join('');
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
    $('lblPro').textContent = t('settings.pro');
    $('lblProState').textContent = isPro() ? t('settings.proOwned') : t('common.free');
    $('lblRules').textContent = t('settings.rules');
    $('lblPrivacy').textContent = t('settings.privacy');
    $('lblReset').textContent = t('settings.reset');
    $('lblVersion').textContent = t('settings.version');
    $('versionValue').textContent = VERSION;
    $('szNormal').textContent = t('size.normal');
    $('szLarge').textContent = t('size.large');
    $('szXlarge').textContent = t('size.xlarge');
    qsa('#szSeg button').forEach((b) => b.classList.toggle('on', b.dataset.size === S.settings.size));
    qsa('#playLangSeg2 button').forEach((b) => b.classList.toggle('on', b.dataset.lang === S.settings.playLang));
    qsa('#meanSeg2 button').forEach((b) => b.classList.toggle('on', b.dataset.mean === S.settings.mean));
    qsa('#reverseSeg2 button').forEach((b) => b.classList.toggle('on', (b.dataset.rev === '1') === S.settings.reverse));
    $('langJa2').textContent = t('lang.ja');
    $('langEn2').textContent = t('lang.en');
    $('meanJa2').textContent = t('lang.ja');
    $('meanEn2').textContent = t('lang.en');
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
    const keys = ['rules.p1', 'rules.p2', 'rules.p3', 'rules.p4', 'rules.p5', 'rules.p6'];
    $('rulesList').innerHTML = keys.map((k) => '<p>' + t(k) + '</p>').join('');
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
    $('proList').innerHTML = ['pro.f1', 'pro.f2', 'pro.f3', 'pro.f4'].map((k) => '<li>' + t(k) + '</li>').join('');
    $('proBuy').textContent = isPro() ? t('pro.thanks') : t('pro.buy');
    $('proBuy').disabled = isPro();
    $('proRestore').textContent = t('pro.restore');
    $('proClose').setAttribute('aria-label', t('nav.close'));
    $('proPrice').textContent = MojiPro.priceLabel();
    $('proMsg').textContent = MojiPro.message();
  }

  function openPro(reason) {
    if (S.screen !== 'pro') S.proReturn = S.screen;
    renderPro();
    $('proReason').textContent = reason === 'shiritori' ? t('mode.shiritoriDesc') : '';
    show('pro');
  }

  /* ============================================================
     apply UI text everywhere
     ============================================================ */
  function applyLanguage() {
    document.documentElement.lang = S.settings.uiLang;
    document.title = 'MojiRitori';
    renderOpen();
    renderHome();
    renderSettings();
    renderRules();
    if (S.game) { renderHud(); renderFoundStrip(); }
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
      if (b.dataset.mode === 'shiritori' && !isPro()) { openPro('shiritori'); return; }
      S.settings.mode = b.dataset.mode;
      saveSettings();
      syncHomeOptions();
    });

    $('playLangSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-lang]');
      if (!b || b.dataset.lang === S.settings.playLang) return;
      S.settings.playLang = b.dataset.lang;
      S.settings.mean = b.dataset.lang === 'en' ? 'ja' : 'en';   // hiragana→English, English→Japanese
      saveSettings();
      renderHome(); renderSettings();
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
      S.settings.reverse = b.dataset.rev === '1';
      saveSettings();
      syncHomeOptions();
    });

    $('homeStart').addEventListener('click', () => { Audio2.play('tap'); startGame(S.settings.mode || 'endless'); });
    $('bookBtn').addEventListener('click', () => { Audio2.play('tap'); show('book'); renderBook(); });
    $('settingsBtn').addEventListener('click', () => { Audio2.play('tap'); show('settings'); renderSettings(); });
    $('homeProBtn').addEventListener('click', () => openPro());

    $('gBack').addEventListener('click', () => {
      if (S.busy) return;
      if (S.game && S.game.score > 0) endGame();
      else { stopTimer(); show('home'); renderHome(); }
    });
    $('gMenuBtn').addEventListener('click', () => {
      if (S.busy) return;
      if (S.game && S.game.score > 0) endGame(); else { show('home'); renderHome(); }
    });
    $('gHint').addEventListener('click', () => {
      const g = S.game;
      if (!g || S.busy || g.ended) return;
      if (!isPro() && S.hintsLeft <= 0) { openPro(); return; }
      let pair = g.hint();
      if (!pair) { g.ensureSolvable(); pair = g.hint(); paint(); }
      if (pair) {
        if (!isPro()) S.hintsLeft--;
        hintPair = pair;
        paint();
        setStatus('<span class="dim">' + t('game.hintPair') + '</span>', 'ok');
        Audio2.play('tap');
      } else {
        setStatus('<span class="dim">' + t('game.noHint') + '</span>', 'warn');
      }
    });
    $('gNewLabel').textContent = t('nav.home');
    $('gNew').addEventListener('click', () => {
      if (S.busy) return;
      if (S.game && S.game.score > 0) endGame(); else { stopTimer(); show('home'); renderHome(); }
    });

    $('resAgain').addEventListener('click', () => { closeResult(); startGame(S.game ? S.game.mode : 'endless'); });
    $('resHome').addEventListener('click', () => { closeResult(); show('home'); renderHome(); });

    $('bookBack').addEventListener('click', () => { show('home'); renderHome(); });
    $('bookTabs').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-book]');
      if (!b) return;
      bookLang = b.dataset.book;
      renderBook();
    });
    $('bookProNote').addEventListener('click', () => openPro());

    $('settingsBack').addEventListener('click', () => { show('home'); renderHome(); });

    const toggles = { sound: 'sound', bgm: 'bgm', vibe: 'vibe' };
    for (const key of Object.keys(toggles)) {
      $('sw-' + key).addEventListener('click', () => {
        S.settings[key] = !S.settings[key];
        saveSettings();
        renderSettings();
        if (key === 'sound' && S.settings.sound) Audio2.play('tap');
        if (key === 'bgm') Audio2.sync();
        if (key === 'vibe' && S.settings.vibe) Native.haptic('light');
      });
    }

    $('szSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-size]');
      if (!b) return;
      S.settings.size = b.dataset.size;
      saveSettings();
      renderSettings();
    });

    $('uiLangSelect').addEventListener('change', (e) => {
      S.settings.uiLang = MR_I18N.normalize(e.target.value);
      saveSettings();
      applyLanguage();
    });

    $('playLangSeg2').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-lang]');
      if (!b || b.dataset.lang === S.settings.playLang) return;
      S.settings.playLang = b.dataset.lang;
      S.settings.mean = b.dataset.lang === 'en' ? 'ja' : 'en';
      saveSettings();
      renderSettings(); renderHome();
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
      S.settings.reverse = b.dataset.rev === '1';
      saveSettings();
      renderSettings();
    });

    $('rulesBtn').addEventListener('click', () => { show('rules'); renderRules(); });
    $('rulesClose').addEventListener('click', () => { show('settings'); renderSettings(); });
    $('privacyBtn').addEventListener('click', () => { window.location.href = 'privacy.html'; });
    $('resetBtn').addEventListener('click', () => {
      if (!window.confirm(t('settings.resetAsk'))) return;
      S.records = { best: {}, book: {} };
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
    bindBoard();
    bindEvents();
    applyLanguage();
    applySize();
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
    screen: () => S.screen,
    settings: () => Object.assign({}, S.settings),
    setScreen: (s) => { show(s); if (s === 'book') renderBook(); if (s === 'settings') renderSettings(); },
    start: (mode) => startGame(mode),
    board: () => (S.game ? S.game.board.slice() : []),
    setBoard: (a) => { S.game.board = a.slice(); paint(); },
    words: () => (S.game ? S.game.words().map((w) => w.word) : []),
    hint: () => (S.game ? S.game.hint() : null),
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
    setSize: (size) => { S.settings.size = size; saveSettings(); applySize(); return effectiveSize(); },
    end: () => endGame(),
    timeLeft: () => Math.round(S.remaining),
    busy: () => S.busy,
    best: (mode) => bestOf(mode || (S.game ? S.game.mode : 'endless')),
    lastWords: () => liveWords.map((w) => w.word),
    lineCount: () => document.querySelectorAll('#lines g.wordline').length,
    resetRecords: () => { S.records = { best: {}, book: {} }; saveRecords(); return true; },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
