/* MojiRitori — game engine.
 *
 * 5×5, 6×6 or 7×7 board; drag to swap neighbouring tiles; words of 3+ characters
 * read left→right / top→bottom (or backwards when 逆読み is on) vanish, the rest
 * falls and the board chains.
 *
 * Reading direction (Build 110): every word — straight or curved — starts
 * left→right or top→bottom and never steps back along that axis. 逆読み (reverse)
 * is the only thing that opens right→left and bottom→top starts.
 *
 * 💣 bombs: a tile that is not a letter. Making a word that ends in ん (Japanese),
 * is 5+ letters long, or uses a rare letter (Q X Z J K W) leaves a bomb on the
 * board. Tapping it (or swapping onto it) clears the 3×3 around it, then the
 * board falls and chains as usual.
 *
 * This file is pure: no DOM, no sound, no timers, so the unit tests can run it
 * in a plain Node context.
 */
const MR_ENGINE = (() => {
  'use strict';

  const SIZES = [5, 6, 7];
  const DEFAULT_SIZE = 6;
  const BOMB = '💣';
  const LANGS = (typeof MR_LANGS !== 'undefined') ? MR_LANGS : ['ja', 'en'];
  const RARE = {
    ja: '',
    en: 'qxzjk',
    es: 'qxzjnñ',
    fr: 'qxzjk',
    de: 'qxzjk',
    it: 'qxzjk',
    pt: 'qxzjk',
  };

  const DICTS = {};
  const GLOSSES = {};
  const SENSES = {};
  for (const lang of LANGS) {
    const list = (typeof MR_WORDS !== 'undefined' && MR_WORDS[lang]) ? MR_WORDS[lang] : [];
    const set = new Set(list);
    const byFirst = new Map();
    for (const w of set) {
      const c = w[0];
      if (!byFirst.has(c)) byFirst.set(c, []);
      byFirst.get(c).push(w);
    }
    DICTS[lang] = { set, list: [...set], byFirst };
    GLOSSES[lang] = (typeof MR_GLOSS !== 'undefined' && MR_GLOSS[lang]) ? MR_GLOSS[lang] : {};
    const src = (typeof MR_SENSES !== 'undefined' && MR_SENSES[lang]) ? MR_SENSES[lang] : null;
    const map = {};
    if (src) {
      for (const w of Object.keys(src)) map[w] = src[w];
    } else {
      for (const w of Object.keys(GLOSSES[lang])) map[w] = [GLOSSES[lang][w]];
    }
    SENSES[lang] = map;
  }

  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const chars = (w) => Array.from(w);

  /* ---------- per-language pools and patterns (built on first use) ---------- */

  /* Two pools per language: every letter, and the letters that can *begin* a
   * word. Build 111 uses the second one for the board, because a filler tile
   * that cannot start a word is nearly dead weight — for Japanese that is ん,
   * っ, ー and the small kana (ゃゅょ…), which took about one tile in six on
   * the 6×6 board while English spent every tile on a usable letter. */
  const POOLS = {};
  function poolFor(lang, starterOnly) {
    const key = lang + (starterOnly ? ':start' : '');
    if (POOLS[key]) return POOLS[key];
    const freq = new Map();
    for (const w of DICTS[lang].list) {
      if (starterOnly) {
        const c = chars(w)[0];
        freq.set(c, (freq.get(c) || 0) + 1);
      } else {
        for (const c of chars(w)) freq.set(c, (freq.get(c) || 0) + 1);
      }
    }
    const entries = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => [c, Math.pow(n, 0.78)]);
    const total = entries.reduce((s, e) => s + e[1], 0) || 1;
    let acc = 0;
    const cum = entries.map(([c, w]) => { acc += w; return [c, acc / total]; });
    POOLS[key] = { cum, items: entries };
    return POOLS[key];
  }

  function pickFrom(pool) {
    if (!pool.cum.length) return null;
    const r = Math.random();
    let lo = 0, hi = pool.cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pool.cum[mid][1] < r) lo = mid + 1; else hi = mid;
    }
    return pool.cum[lo][0];
  }

  /* Distinct letters taken from a pool by weight, without replacement: the
   * alphabet one board is built from. */
  function sampleDistinct(pool, k) {
    const items = pool.items.slice();
    const out = [];
    let total = items.reduce((s, e) => s + e[1], 0);
    while (out.length < k && items.length && total > 0) {
      let r = Math.random() * total, acc = 0, idx = items.length - 1;
      for (let i = 0; i < items.length; i++) { acc += items[i][1]; if (acc >= r) { idx = i; break; } }
      out.push(items[idx][0]);
      total -= items[idx][1];
      items.splice(idx, 1);
    }
    return out;
  }

  const PATTERNS = {};
  function patternsFor(lang) {
    if (PATTERNS[lang]) return PATTERNS[lang];
    const map = new Map();
    for (const w of DICTS[lang].list) {
      const arr = chars(w);
      for (let i = 0; i < arr.length; i++) {
        const p = arr.slice(); p[i] = '?';
        const k = p.join('');
        let a = map.get(k);
        if (!a) { a = []; map.set(k, a); }
        a.push(arr[i]);
      }
    }
    PATTERNS[lang] = map;
    return map;
  }

  /* A fallen letter is very often a letter a word can start with (88%); the
   * rest keeps the few letters that only live inside a word (ん・っ・ゃ…) so
   * words that need them can still arrive from the supply. */
  function randomChar(lang) {
    const starter = poolFor(lang, true);
    if (starter.cum.length && Math.random() < 0.88) return pickFrom(starter);
    const any = poolFor(lang, false);
    const c = pickFrom(any);
    if (c) return c;
    const s = pickFrom(starter);
    return s || 'a';
  }

  /* ---------- reading windows per board size ---------- */

  const WINDOWS = {};
  const WIN_BY_CELL = {};
  function windowsFor(size) {
    if (WINDOWS[size]) return WINDOWS[size];
    const N = size;
    const out = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let L = 3; L <= N - x; L++) {
      const cells = [];
      for (let i = 0; i < L; i++) cells.push(y * N + x + i);
      out.push({ cells, dir: 'h' });
    }
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) for (let L = 3; L <= N - y; L++) {
      const cells = [];
      for (let i = 0; i < L; i++) cells.push((y + i) * N + x);
      out.push({ cells, dir: 'v' });
    }
    WINDOWS[size] = out;
    const m = Array.from({ length: N * N }, () => []);
    for (const w of out) for (const c of w.cells) m[c].push(w);
    WIN_BY_CELL[size] = m;
    return out;
  }

  const wordScore = (len) => (len <= 3 ? 100 : len === 4 ? 300 : len === 5 ? 700 : len === 6 ? 1500 : len === 7 ? 2500 : 4000);

  /* The vowel row of a kana: 0=あ 1=い 2=う 3=え 4=お 5=その他. The screen
   * paints each row its own colour, so the board's alphabet is kept spread
   * over these rows (app.js reads this table too). */
  const VOWEL_ROWS = [
    ['あかさたなはまやらわがざだばぱぁゃ', 0],
    ['いきしちにひみりぎじぢびぴ', 1],
    ['うくすつぬふむゆるぐずづぶぷゅ', 2],
    ['えけせてねへめれげぜでべぺ', 3],
    ['おこそとのほもよろをごぞどぼぽょ', 4],
    ['んっー', 5],
  ];
  const VOWEL_OF = {};
  for (const [row, k] of VOWEL_ROWS) for (const c of row) VOWEL_OF[c] = k;
  const vowelRow = (ch) => (VOWEL_OF[ch] == null ? 5 : VOWEL_OF[ch]);

  /* Seconds a 60秒 clear gives back: three chained words — or three words in one
   * clear, which is what the player sees as a 3連鎖 — is always +3, and a 4+
   * letter word +2. */
  function timeRecovery(chains, maxLen, words) {
    if (!words) return 0;
    if (chains >= 3 || words >= 3) return 3;
    if (maxLen >= 4) return 2;
    return 0;
  }

  /* ---------- geometry ---------- */

  function neighbours(i, size) {
    const N = size, x = i % N, y = (i / N) | 0, a = [];
    if (x > 0) a.push(i - 1);
    if (x < N - 1) a.push(i + 1);
    if (y > 0) a.push(i - N);
    if (y < N - 1) a.push(i + N);
    return a;
  }

  /* ---------- word detection ---------- */

  /* Prefixes prune the curved-path search: a path only continues while some
   * dictionary word starts with its letters. */
  const PREFIXES = {};
  function prefixesFor(lang) {
    if (PREFIXES[lang]) return PREFIXES[lang];
    const set = new Set();
    for (const w of DICTS[lang].list) {
      for (let i = 1; i <= w.length; i++) set.add(w.slice(0, i));
    }
    PREFIXES[lang] = set;
    return set;
  }

  /* Words that turn while they are read: L, N, V, W, Z and other orthogonal
   * paths, no diagonal and no cell twice. Curved words start at 4 letters:
   * measured on real boards, 3-letter curves fire about 7 times per random
   * move (before the player means them), while 4+ fire under once.
   *
   * The reading starts left→right (axis h) or top→bottom (axis v) and never
   * steps back along that axis, so a curve cannot begin right→left or
   * bottom→top (that was the Build 109 defect: a vertical-start walk was free
   * to run leftwards, so 「あかつき」 read あ←か←つ across the top row cleared).
   * Turning up/down inside a word is part of the curve. 逆読み is the only
   * switch that opens the other two starts. */
  const CURVE_MIN = 4;
  const SIGNS = (reverse) => (reverse ? [1, -1] : [1]);
  function stepAlong(axis, sign, px, py, dx, dy) {
    if (px < 0) return axis === 'h' ? (dy === 0 && dx === sign) : (dx === 0 && dy === sign);
    return axis === 'h' ? sign * dx >= 0 : sign * dy >= 0;
  }
  function curvedWordsIn(b, lang, reverse, size, minLen) {
    const N = size || DEFAULT_SIZE;
    const min = minLen || CURVE_MIN;
    const dict = DICTS[lang].set;
    const pref = prefixesFor(lang);
    const maxLen = Math.min(7, N);
    const found = new Map();
    const add = (word, cells, turns) => {
      const key = word + ':' + cells.join(',');
      const prev = found.get(key);
      if (!prev || turns < prev.turns) {
        found.set(key, { word, cells: cells.slice(), dir: 'curve', len: chars(word).length, rev: false, curve: true, turns });
      }
    };
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const walk = (x, y, visited, s, cells, axis, sign, turns, px, py) => {
      if (s.length >= min && dict.has(s)) add(s, cells, turns);
      if (reverse && s.length >= min) {
        const r = chars(s).reverse().join('');
        if (dict.has(r)) add(r, [...cells].reverse(), turns);
      }
      if (s.length >= maxLen) return;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const ni = ny * N + nx;
        if (visited.has(ni)) continue;
        if (!stepAlong(axis, sign, px, py, dx, dy)) continue;
        const ch = b[ni];
        if (ch == null || ch === BOMB) continue;
        const ns = s + ch;
        if (!pref.has(ns)) continue;
        const turn = (px < 0 || (dx !== px || dy !== py)) ? 1 : 0;
        visited.add(ni); cells.push(ni);
        walk(nx, ny, visited, ns, cells, axis, sign, turns + turn, dx, dy);
        cells.pop(); visited.delete(ni);
      }
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const ch = b[y * N + x];
      if (ch == null || ch === BOMB || !pref.has(ch)) continue;
      for (const axis of ['h', 'v']) for (const sign of SIGNS(reverse)) {
        const visited = new Set([y * N + x]);
        walk(x, y, visited, ch, [y * N + x], axis, sign, 0, -1, -1);
      }
    }
    return [...found.values()];
  }

  function findWordsIn(b, lang, reverse, size) {
    const N = size || DEFAULT_SIZE;
    const dict = DICTS[lang].set;
    const raw = [];
    for (const w of windowsFor(N)) {
      let s = '', blocked = false;
      for (const c of w.cells) {
        const ch = b[c];
        if (ch == null || ch === BOMB) { blocked = true; break; }
        s += ch;
      }
      if (blocked) continue;
      if (dict.has(s)) raw.push({ word: s, cells: w.cells, dir: w.dir, len: chars(s).length, rev: false, curve: false });
      if (reverse) {
        const r = chars(s).reverse().join('');
        if (r !== s && dict.has(r)) raw.push({ word: r, cells: [...w.cells].reverse(), dir: w.dir, len: chars(r).length, rev: true, curve: false });
      }
    }
    for (const c of curvedWordsIn(b, lang, reverse, N, CURVE_MIN)) raw.push(c);
    /* Longest first, and a straight word wins a tie against a curved one. */
    raw.sort((a, b) => b.len - a.len || (a.curve ? 1 : 0) - (b.curve ? 1 : 0) || a.cells[0] - b.cells[0]);
    const used = new Set(), out = [];
    for (const m of raw) {
      if (m.cells.some((c) => used.has(c))) continue;
      m.cells.forEach((c) => used.add(c));
      out.push(m);
    }
    return out;
  }

  /* ---------- しりとり head ---------- */

  const SMALL_KANA = { 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お' };
  function nextHead(word, lang) {
    if (!word) return null;
    const arr = chars(word);
    let c = arr[arr.length - 1];
    if (c === 'ー') {
      let i = arr.length - 2;
      while (i >= 0 && arr[i] === 'ー') i--;
      c = i >= 0 ? arr[i] : null;
    }
    if (!c) return null;
    if (SMALL_KANA[c]) c = SMALL_KANA[c];
    if (c === 'ん' || c === 'っ') return null;
    const d = DICTS[lang || 'ja'];
    return d.byFirst.has(c) ? c : null;
  }

  /* ---------- board generation ---------- */

  /* Letters with no finished word: the board every mode starts from.
   *
   * Build 111 — the Japanese board's alphabet is now concentrated. English has
   * 26 letters and a 6×6 board shows about 17 of them, so the same letter
   * comes back two or three times; hiragana has 46+ (with 濁音・半濁音・小書き
   * about 77 turn up) and the old board spread 25 different kana over 36 tiles,
   * which made a word almost impossible to see at a glance. The board is now
   * filled from a bag of 10–14 of the commonest word-initial letters (plus a
   * few others), so the same kana repeats and words can be spotted and built —
   * the puzzle-game feel English already had. */
  function letterBag(lang, N) {
    const pool = poolFor(lang, true);
    const want = Math.max(8, Math.min(15, Math.round(N * 2.05)));
    const bag = sampleDistinct(pool, want);
    return bag.length ? bag : [randomChar(lang)];
  }

  function freshLetters(lang, N, reverse) {
    const b = new Array(N * N);
    const bag = letterBag(lang, N);
    for (let i = 0; i < b.length; i++) b[i] = Math.random() < 0.8 ? bag[rnd(bag.length)] : randomChar(lang);
    for (let guard = 0; guard < 40; guard++) {
      const ws = findWordsIn(b, lang, !!reverse, N);
      if (!ws.length) break;
      for (const m of ws) for (const c of m.cells) b[c] = randomChar(lang);
    }
    return b;
  }

  /* ---------- a board with several answers, sometimes a long one ----------
   *
   * A word is planted as "one letter away": its window holds the word except
   * one letter, and the letter it needs sits in another free cell, so one free
   * swap finishes it. Planting several words this way makes one move offer
   * more than a single answer, and about 45% of boards are given a 6-letter
   * word (a 7-letter word on the 7×7 board). */
  const POOL_BY_LEN = {};
  function wordsOfLength(lang, len) {
    const key = lang + ':' + len;
    if (!POOL_BY_LEN[key]) POOL_BY_LEN[key] = DICTS[lang].list.filter((w) => chars(w).length === len);
    return POOL_BY_LEN[key];
  }

  /* The everyday end of the dictionary. data.js keeps the curated words first
   * and the large list in order of how common each word is, so the head of the
   * list is what a player recognizes at a glance — a second answer that is an
   * everyday word is one they can actually choose. */
  const COMMON_BY_LEN = {};
  function commonWords(lang, len) {
    const key = lang + ':' + len;
    if (COMMON_BY_LEN[key]) return COMMON_BY_LEN[key];
    const list = DICTS[lang].list;
    const cut = Math.min(2600, Math.max(200, Math.round(list.length * 0.3)));
    COMMON_BY_LEN[key] = list.slice(0, cut).filter((w) => chars(w).length === len);
    return COMMON_BY_LEN[key];
  }
  function poolFor2(lang, len, common) {
    if (!common) return wordsOfLength(lang, len);
    const c = commonWords(lang, len);
    return c.length >= 4 ? c : wordsOfLength(lang, len);
  }

  /* A planted word needs its missing letter in another cell. A move the player
   * can see is a swap with a tile close to the gap, so the letter waits in a
   * nearby free cell (distance 1–2) whenever there is one; only a crowded
   * board sends it further away. */
  function pickSource(free, target, N, near) {
    if (!free.length) return null;
    const lim = near == null ? 2 : near;
    const tx = target % N, ty = (target / N) | 0;
    const dist = (i) => Math.abs((i % N) - tx) + Math.abs(((i / N) | 0) - ty);
    const close = free.filter((i) => dist(i) <= lim);
    if (close.length) return pick(close);
    let bd = Infinity;
    for (const i of free) bd = Math.min(bd, dist(i));
    return pick(free.filter((i) => dist(i) === bd));
  }

  function plantWordInto(b, lang, reverse, size, len, opts) {
    const N = size || DEFAULT_SIZE;
    const o = opts || {};
    const avail = o.available || null;
    const protect = o.protect || null;
    const used = o.used || new Set();
    const prefer = o.prefer || null;
    const pool = poolFor2(lang, len, o.common);
    if (!pool.length) return null;
    /* Prefer a word that reuses a letter already on the board: the answers then
     * share letters, so the board's alphabet stays small (Build 111) and the
     * player can build one answer with the letters of another. */
    let base = pool;
    if (o.share && o.share.size) {
      const shared = pool.filter((w) => chars(w).some((c) => o.share.has(c)));
      if (shared.length >= 6) base = shared;
    }
    const pref = prefer ? base.filter((w) => w[0] === prefer) : null;
    if (prefer && o.allowOther === false && (!pref || !pref.length)) return null;
    const finalPool = (prefer && o.allowOther === false) ? pref : ((pref && pref.length >= 3) ? pref : base);
    const wins = windowsFor(N).filter((w) => w.cells.length === len
      && w.cells.every((c) => b[c] !== BOMB && (!avail || avail.has(c)) && (!protect || !protect.has(c)) && !used.has(c)));
    if (!wins.length) return null;
    const tries = Math.min(200, wins.length * 5);
    for (let t = 0; t < tries; t++) {
      const cells = pick(wins).cells;
      const w = pick(finalPool);
      const arr = chars(w);
      const d = rnd(len);
      const need = arr[d];
      let wrong;
      do { wrong = randomChar(lang); } while (wrong === need);
      const free = [];
      for (let i = 0; i < b.length; i++) {
        if (b[i] !== BOMB && (!avail || avail.has(i)) && (!protect || !protect.has(i)) && !used.has(i)
          && cells.indexOf(i) < 0 && b[i] !== need) free.push(i);
      }
      if (!free.length) continue;
      const src = pickSource(free, cells[d], N, o.near);
      if (src == null) continue;
      const backup = cells.map((c) => b[c]);
      const bsrc = b[src];
      for (let i = 0; i < len; i++) b[cells[i]] = arr[i];
      b[cells[d]] = wrong;
      b[src] = need;
      if (!findWordsIn(b, lang, reverse, N).length) {
        cells.forEach((c) => used.add(c));
        used.add(src);
        return { word: w, cells, src, len, swap: [src, cells[d]] };
      }
      for (let i = 0; i < len; i++) b[cells[i]] = backup[i];
      b[src] = bsrc;
    }
    return null;
  }

  /* A curved word planted the same way: its letters lie along an L/N/V/W/Z
   * path except one, and the missing letter waits in another cell. */
  function plantCurvedInto(b, lang, reverse, size, len, opts) {
    const N = size || DEFAULT_SIZE;
    const o = opts || {};
    const avail = o.available || null;
    const protect = o.protect || null;
    const used = o.used || new Set();
    const prefer = o.prefer || null;
    const pool = poolFor2(lang, len, o.common);
    if (!pool.length) return null;
    const pref = prefer ? pool.filter((w) => w[0] === prefer) : null;
    const finalPool = (prefer && o.allowOther === false) ? (pref || []) : ((pref && pref.length >= 3) ? pref : pool);
    if (!finalPool.length) return null;
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const allowed = (c) => b[c] !== BOMB && (!avail || avail.has(c)) && (!protect || !protect.has(c)) && !used.has(c);
    const makePath = () => {
      const sx = rnd(N), sy = rnd(N);
      const start = sy * N + sx;
      if (!allowed(start)) return null;
      const axis = Math.random() < 0.5 ? 'h' : 'v';
      const sign = (reverse && Math.random() < 0.5) ? -1 : 1;
      const cells = [start], visited = new Set([start]);
      let px = -1, py = -1, turns = 0;
      while (cells.length < len) {
        const last = cells[cells.length - 1];
        const x = last % N, y = (last / N) | 0;
        const step = [];
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const ni = ny * N + nx;
          if (visited.has(ni) || !allowed(ni)) continue;
          if (!stepAlong(axis, sign, px, py, dx, dy)) continue;
          step.push([nx, ny, ni, dx, dy]);
        }
        if (!step.length) return null;
        /* Turn when possible so the path is not just a straight line. */
        const turnable = step.filter(([,,, dx, dy]) => px >= 0 && (dx !== px || dy !== py));
        const choices = (turns === 0 && turnable.length) ? turnable : step;
        const [nx, ny, ni, dx, dy] = pick(choices);
        if (px >= 0 && (dx !== px || dy !== py)) turns++;
        cells.push(ni); visited.add(ni); px = dx; py = dy;
      }
      if (!turns) return null;
      return cells;
    };
    for (let t = 0; t < 160; t++) {
      const cells = makePath();
      if (!cells) continue;
      const w = pick(finalPool);
      const arr = chars(w);
      const d = rnd(len);
      const need = arr[d];
      let wrong;
      do { wrong = randomChar(lang); } while (wrong === need);
      const free = [];
      for (let i = 0; i < b.length; i++) {
        if (!allowed(i) || cells.indexOf(i) >= 0 || b[i] === need) continue;
        free.push(i);
      }
      if (!free.length) continue;
      const src = pickSource(free, cells[d], N, o.near);
      if (src == null) continue;
      const backup = cells.map((c) => b[c]);
      const bsrc = b[src];
      for (let i = 0; i < len; i++) b[cells[i]] = arr[i];
      b[cells[d]] = wrong;
      b[src] = need;
      if (!findWordsIn(b, lang, reverse, N).length) {
        cells.forEach((c) => used.add(c));
        used.add(src);
        return { word: w, cells, src, len, curve: true, swap: [src, cells[d]] };
      }
      for (let i = 0; i < len; i++) b[cells[i]] = backup[i];
      b[src] = bsrc;
    }
    return null;
  }

  /* Build 111 — the board's letters are taken from its own answers.
   *
   * Planting a word writes new letters into the grid, so the alphabet a player
   * meets is the bag (10–14 kana) plus everything the planted words brought,
   * and hiragana spread out to 25 different kana over 36 tiles again. Here the
   * cells the answers do not use are refilled with the letters of the answers
   * themselves, so the same kana repeats — the way an English board repeats
   * E, R, A… and the way a word puzzle is meant to read. Cells of a planted
   * word and the cell holding its missing letter are kept as they are, and the
   * refill never leaves a finished word standing. */
  function concentrateLetters(b, lang, reverse, N, plants, prefer) {
    const protect = new Set();
    const bag = [];
    for (const p of plants || []) {
      if (!p) continue;
      for (const c of p.cells) { protect.add(c); if (b[c] != null && b[c] !== BOMB) bag.push(b[c]); }
      if (p.src != null) protect.add(p.src);
    }
    if (prefer) bag.push(prefer);
    /* One copy of each answer letter: two answers that both use く must not
     * make く the letter half the board is built from. */
    const starters = new Set(poolFor(lang, true).items.map((e) => e[0]));
    let fill = [...new Set(bag)].filter((c) => starters.has(c));
    if (fill.length < 4) fill = [...new Set(bag)];
    if (!fill.length) return;
    /* A board needs enough different letters to read like a word puzzle; when
     * the answers are short, a few common letters join the bag. */
    const want = Math.max(8, Math.min(13, Math.round(N * 2)));
    if (fill.length < want) {
      const extra = sampleDistinct(poolFor(lang, true), want).filter((c) => fill.indexOf(c) < 0);
      for (const c of extra) { if (fill.length >= want) break; fill.push(c); }
    }
    /* Fill with the least used letter of the bag each time, so no letter takes
     * over the board (Build 111: く ×9 on a 6×6 read as a defect). */
    const used = new Map(fill.map((c) => [c, 0]));
    const nextLetter = () => {
      let min = Infinity;
      for (const c of fill) min = Math.min(min, used.get(c));
      const low = fill.filter((c) => used.get(c) === min);
      const ch = low[rnd(low.length)];
      used.set(ch, used.get(ch) + 1);
      return ch;
    };
    for (let i = 0; i < b.length; i++) {
      if (protect.has(i) || b[i] === BOMB) continue;
      b[i] = nextLetter();
    }
    for (let guard = 0; guard < 24; guard++) {
      const ws = findWordsIn(b, lang, reverse, N);
      if (!ws.length) break;
      for (const m of ws) {
        for (const c of m.cells) {
          if (protect.has(c)) continue;
          let ch = nextLetter();
          if (ch === b[c]) ch = nextLetter();
          b[c] = ch;
        }
      }
    }
    /* Keep the colours: four answers can be all そ・も・こ, and the screen paints
     * each vowel row its own colour, so a few plain cells are moved to letters
     * of a row the board is missing. */
    if (lang === 'ja') {
      const rows = new Set(b.map(vowelRow));
      const missing = [0, 1, 2, 3, 4].filter((r) => !rows.has(r));
      const others = missing.length
        ? poolFor(lang, true).items.filter(([c]) => missing.indexOf(vowelRow(c)) >= 0)
        : [];
      for (let n = 0; n < 4 && others.length; n++) {
        const free = [];
        for (let i = 0; i < b.length; i++) if (!protect.has(i) && b[i] !== BOMB) free.push(i);
        if (!free.length) break;
        const at = free[rnd(free.length)];
        b[at] = others[rnd(others.length)][0];
        protect.add(at);
      }
    }
  }

  /* A board that offers several answers at once (Build 110 #2).
   *
   * Build 109 already planted words "one letter away", but each missing letter
   * could sit anywhere on the board and the count of answers was never checked
   * after the first two plants, so the board a player met was usually one
   * obvious gap plus a scatter of words nobody would see: it played as
   * "hunt for the single spot that breaks a block". Now three or four 4+
   * letter words are planted in different corners of the board, each with its
   * missing letter in a neighbouring cell (a swap the eye can find) and from
   * the everyday end of the dictionary (a word the player can choose on
   * purpose), and the finished board is checked for distinct swap spots.
   */
  function craftBoard(lang, reverse, size, prefer) {
    const N = size || DEFAULT_SIZE;
    const longChance = Math.random() < 0.45;
    const want = 3 + (Math.random() < 0.5 ? 1 : 0);
    const head = prefer || null;
    const plantOpts = (used) => ({
      used, near: 2, common: true, prefer: head, allowOther: !head,
    });
    let best = null, bestSpots = -1, backup = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const b = freshLetters(lang, N, reverse);
      const used = new Set();
      const plants = [];
      const planted = new Set();
      let four = 0;
      backup = b;
      const opts = plantOpts(used);
      opts.share = planted;
      /* One curved answer on most boards, planted while the board is free so
       * its turning path still fits. */
      if (Math.random() < 0.75) {
        const lens2 = longChance ? [6, 5, 4] : [4, 5, 6];
        for (const L of lens2) {
          const p = plantCurvedInto(b, lang, reverse, N, L, opts);
          if (p) { plants.push(p); for (const c of p.cells) planted.add(b[c]); if (p.len >= 4) four++; break; }
        }
      }
      /* Build 111: 4–5 letter answers are the ones a player can build by hand,
       * so they come first and in more places. */
      const lengths = [];
      if (longChance) lengths.push(N >= 7 && Math.random() < 0.5 ? 7 : 6);
      lengths.push(4, 5, 4, 5, 4, 3, 4);
      for (const L of lengths) {
        if (four >= want) break;
        const p = plantWordInto(b, lang, reverse, N, L, opts);
        if (p) { plants.push(p); for (const c of p.cells) planted.add(b[c]); if (p.len >= 4) four++; }
      }
      concentrateLetters(b, lang, reverse, N, plants, head);
      /* A board with fewer than three 4+ answers is not worth checking: the
       * plants themselves are the answers. Among boards that pass, the one with
       * the tighter alphabet wins (Build 111), so a rare 24-kana board does not
       * slip through when a 16-kana one was also made. */
      if (four >= 3) {
        const st = spotStats(b, lang, reverse, N, head);
        const distinct = new Set(b).size;
        const cap = Math.round(N * 3.2);
        const rank = st.nearSpots * 100 - distinct;
        if (!best || rank > bestSpots) { best = b; bestSpots = rank; }
        if (st.nearSpots >= 3 && st.nearWords >= 3 && distinct <= cap) return b;
      } else if (!best) {
        best = b; bestSpots = four;
      }
    }
    /* しりとり keeps a head: if the head-initial plants did not work, a board
     * with any answers beats an empty one. */
    if (best && head) {
      const loose = spotStats(best, lang, reverse, N);
      if (loose.nearSpots >= 3) return best;
    }
    return best || backup || freshLetters(lang, N, reverse);
  }

  function freshBoard(lang, reverse, size, prefer) {
    return craftBoard(lang, reverse, size, prefer);
  }

  /* Every different word one free swap can finish, with the pair to swap.
   * A window can be fixed either by bringing one letter from elsewhere or by
   * exchanging two letters inside the window. */
  /* The same idea on curved paths: one letter may be brought in from another
   * cell, or two letters of the path may be exchanged. */
  function curvedSolutionsIn(b, lang, reverse, size, minLen) {
    const N = size || DEFAULT_SIZE;
    const min = minLen || CURVE_MIN;
    const dict = DICTS[lang].set;
    const pat = patternsFor(lang);
    const pref = prefixesFor(lang);
    const maxLen = Math.min(7, N);
    const at = new Map();
    for (let i = 0; i < b.length; i++) {
      const ch = b[i];
      if (ch == null || ch === BOMB) continue;
      if (!at.has(ch)) at.set(ch, []);
      at.get(ch).push(i);
    }
    const found = new Map();
    const add = (word, a, c, cells, turns) => {
      if (found.has(word)) return;
      found.set(word, { word, len: chars(word).length, a, b: c, cells: cells.slice(), curve: true, turns });
    };
    const test = (s, cells, turns) => {
      for (let i = 0; i < s.length; i++) {
        const key = s.slice(0, i) + '?' + s.slice(i + 1);
        const cand = pat.get(key);
        if (!cand) continue;
        for (const ch of cand) {
          if (ch === s[i]) continue;
          const made = s.slice(0, i) + ch + s.slice(i + 1);
          const rev = chars(made).reverse().join('');
          const word = dict.has(made) ? made : (reverse && dict.has(rev) ? rev : null);
          if (!word) continue;
          const src = (at.get(ch) || []).find((x) => cells.indexOf(x) < 0);
          if (src == null) continue;
          add(word, src, cells[i], dict.has(made) ? cells : [...cells].reverse(), turns);
        }
      }
      for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
        const arr = chars(s);
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        const made = arr.join('');
        if (dict.has(made)) add(made, cells[i], cells[j], cells, turns);
        else if (reverse) {
          const rev = chars(made).reverse().join('');
          if (dict.has(rev)) add(rev, cells[i], cells[j], [...cells].reverse(), turns);
        }
      }
    };
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const walk = (x, y, visited, s, cells, axis, sign, turns, px, py) => {
      if (s.length >= min) test(s, cells, turns);
      if (s.length >= maxLen) return;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const ni = ny * N + nx;
        if (visited.has(ni)) continue;
        if (!stepAlong(axis, sign, px, py, dx, dy)) continue;
        const ch = b[ni];
        if (ch == null || ch === BOMB) continue;
        const ns = s + ch;
        const turn = (px < 0 || dx !== px || dy !== py) ? 1 : 0;
        visited.add(ni); cells.push(ni);
        walk(nx, ny, visited, ns, cells, axis, sign, turns + turn, dx, dy);
        cells.pop(); visited.delete(ni);
      }
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const ch = b[y * N + x];
      if (ch == null || ch === BOMB || !pref.has(ch)) continue;
      for (const axis of ['h', 'v']) for (const sign of SIGNS(reverse)) {
        const visited = new Set([y * N + x]);
        walk(x, y, visited, ch, [y * N + x], axis, sign, 0, -1, -1);
      }
    }
    return [...found.values()];
  }

  function solutionsIn(b, lang, reverse, size) {
    const N = size || DEFAULT_SIZE;
    const pat = patternsFor(lang);
    const dict = DICTS[lang].set;
    const at = new Map();
    for (let i = 0; i < b.length; i++) {
      const ch = b[i];
      if (ch == null || ch === BOMB) continue;
      if (!at.has(ch)) at.set(ch, []);
      at.get(ch).push(i);
    }
    const found = new Map();
    const add = (word, a, c, cells, curve, turns) => {
      if (!found.has(word)) found.set(word, { word, len: chars(word).length, a, b: c, cells: cells.slice(), curve: !!curve, turns: turns || 0 });
    };
    for (const w of windowsFor(N)) {
      const cells = w.cells, L = cells.length;
      const arr = [];
      let ok = true;
      for (const c of cells) {
        const ch = b[c];
        if (ch == null || ch === BOMB) { ok = false; break; }
        arr.push(ch);
      }
      if (!ok) continue;
      for (let i = 0; i < L; i++) {
        const key = arr.map((ch, k) => (k === i ? '?' : ch)).join('');
        const cand = pat.get(key);
        if (!cand) continue;
        for (const ch of cand) {
          if (ch === arr[i]) continue;
          arr[i] = ch;
          const made = arr.join('');
          arr[i] = b[cells[i]];
          const rev = chars(made).reverse().join('');
          const word = dict.has(made) ? made : (reverse && dict.has(rev) ? rev : null);
          if (!word) continue;
          const src = (at.get(ch) || []).find((x) => cells.indexOf(x) < 0);
          if (src == null) continue;
          add(word, src, cells[i], cells);
        }
      }
      for (let i = 0; i < L; i++) for (let j = i + 1; j < L; j++) {
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        const made = arr.join('');
        arr[j] = arr[i]; arr[i] = t;
        if (dict.has(made)) add(made, cells[i], cells[j], cells);
        else if (reverse) {
          const rev = chars(made).reverse().join('');
          if (dict.has(rev)) add(rev, cells[i], cells[j], cells);
        }
      }
    }
    for (const x of curvedSolutionsIn(b, lang, reverse, N, CURVE_MIN)) add(x.word, x.a, x.b, x.cells, true, x.turns);
    return [...found.values()];
  }

  /* How many answers a board offers right now: the 4+ letter words one swap
   * can finish, counted as words and as distinct swap spots. Two words made by
   * the same swap are one spot — the player has one place to move.
   * `near` is the tighter, player-visible count: the spots whose two tiles sit
   * within two cells of each other, which is a swap the eye finds. */
  function spotStats(b, lang, reverse, size, prefer, near) {
    const N = size || DEFAULT_SIZE;
    const lim = near == null ? 2 : near;
    const sols = solutionsIn(b, lang, reverse, size);
    const spots = new Set(), words = new Set(), nearSpots = new Set(), nearWords = new Set();
    for (const x of sols) {
      if (x.len < 4) continue;
      if (prefer && x.word[0] !== prefer) continue;
      const key = Math.min(x.a, x.b) + ':' + Math.max(x.a, x.b);
      words.add(x.word);
      spots.add(key);
      const d = Math.abs((x.a % N) - (x.b % N)) + Math.abs(((x.a / N) | 0) - ((x.b / N) | 0));
      if (d <= lim) { nearWords.add(x.word); nearSpots.add(key); }
    }
    return {
      spots: spots.size, words: words.size,
      nearSpots: nearSpots.size, nearWords: nearWords.size,
      solutions: sols.length,
    };
  }

  /* Plants more answers into the cells that are free (or newly fallen).
   * Returns the cells it wrote and the near-spot count it reached. */
  function topUpBoard(b, lang, reverse, size, opts) {
    const o = opts || {};
    const need = o.need == null ? 3 : o.need;
    const prefer = o.prefer || null;
    const avail = o.available || null;
    const changed = [];
    const sols = solutionsIn(b, lang, reverse, size);
    const useful = (x) => x.len >= 4 && (!prefer || x.word[0] === prefer);
    const spots = new Set(), words = new Set(), nearSpots = new Set(), nearWords = new Set();
    const N = size || DEFAULT_SIZE;
    for (const x of sols) {
      if (!useful(x)) continue;
      const key = Math.min(x.a, x.b) + ':' + Math.max(x.a, x.b);
      words.add(x.word);
      spots.add(key);
      const d = Math.abs((x.a % N) - (x.b % N)) + Math.abs(((x.a / N) | 0) - ((x.b / N) | 0));
      if (d <= 2) { nearWords.add(x.word); nearSpots.add(key); }
    }
    const protect = new Set();
    for (const x of sols) {
      if (!useful(x)) continue;
      const d = Math.abs((x.a % N) - (x.b % N)) + Math.abs(((x.a / N) | 0) - ((x.b / N) | 0));
      /* Keep the answers the player can see; a word that needs a tile from
       * across the board is fair game for a new planting. */
      if (d > 2) continue;
      protect.add(x.a); protect.add(x.b);
      for (const c of x.cells) protect.add(c);
    }
    const used = new Set();
    const lengths = [4, 5, 4, 6, 3, 4, 5, 3];
    for (const L of lengths) {
      if (nearSpots.size >= need && nearWords.size >= need) break;
      const p = plantWordInto(b, lang, reverse, size, L, {
        available: avail, protect, used, prefer, allowOther: false, near: 2, common: true,
      });
      if (!p) continue;
      for (const c of p.cells) changed.push(c);
      changed.push(p.src);
      if (p.len >= 4 && (!prefer || p.word[0] === prefer) && p.swap) {
        const key = Math.min(p.swap[0], p.swap[1]) + ':' + Math.max(p.swap[0], p.swap[1]);
        const d = Math.abs((p.swap[0] % N) - (p.swap[1] % N)) + Math.abs(((p.swap[0] / N) | 0) - ((p.swap[1] / N) | 0));
        words.add(p.word); spots.add(key);
        if (d <= 2) { nearWords.add(p.word); nearSpots.add(key); }
      }
    }
    return {
      cells: changed, spots: spots.size, words: words.size,
      nearSpots: nearSpots.size, nearWords: nearWords.size,
    };
  }

  /* One free move that makes a word anywhere on the board.
   *
   * A move swaps two cells, however far apart, so a word is one move away when
   * a reading window is a dictionary word except for one position, and the
   * character that position needs already sits somewhere else on the board.
   * The pattern index (a word with one letter blanked) answers that in a few
   * lookups per window instead of trying every pair of cells. */
  function oneSwap(b, lang, reverse, size) {
    const N = size || DEFAULT_SIZE;
    const pat = patternsFor(lang);
    const dict = DICTS[lang].set;
    const at = new Map();
    for (let i = 0; i < b.length; i++) {
      const ch = b[i];
      if (ch == null || ch === BOMB) continue;
      let a = at.get(ch);
      if (!a) { a = []; at.set(ch, a); }
      a.push(i);
    }
    for (const w of windowsFor(N)) {
      const cells = w.cells, L = cells.length;
      let ok = true;
      const arr = [];
      for (const c of cells) {
        const ch = b[c];
        if (ch == null || ch === BOMB) { ok = false; break; }
        arr.push(ch);
      }
      if (!ok) continue;
      for (let i = 0; i < L; i++) {
        const key = arr.map((ch, k) => (k === i ? '?' : ch)).join('');
        const cand = pat.get(key);
        if (!cand) continue;
        for (const ch of cand) {
          if (ch === arr[i]) continue;
          arr[i] = ch;
          const s = arr.join('');
          const hit = dict.has(s) || (reverse && dict.has(chars(s).reverse().join('')));
          arr[i] = b[cells[i]];
          if (!hit) continue;
          const src = (at.get(ch) || []).find((x) => cells.indexOf(x) < 0);
          if (src == null) continue;
          return [src, cells[i]];
        }
      }
    }
    return null;
  }

  function plant(b, lang, reverse, size, prefer) {
    const N = size || DEFAULT_SIZE;
    const d = DICTS[lang];
    const cand = prefer && d.byFirst.get(prefer);
    const pool = cand && cand.length > 4 ? cand : d.list;
    for (let t = 0; t < 600; t++) {
      const w = pick(pool);
      const arr = chars(w);
      const L = arr.length;
      if (L > N) continue;
      const horiz = Math.random() < 0.5;
      const s0 = rnd(N - L + 1), line = rnd(N);
      const cells = [];
      for (let i = 0; i < L; i++) cells.push(horiz ? line * N + s0 + i : (s0 + i) * N + line);
      if (cells.some((c) => b[c] === BOMB)) continue;
      const bi = rnd(L), target = cells[bi];
      const nbrs = neighbours(target, N).filter((c) => cells.indexOf(c) < 0 && b[c] !== BOMB);
      if (!nbrs.length) continue;
      const src = pick(nbrs);
      const backup = cells.map((c) => b[c]);
      const bsrc = b[src];
      for (let i = 0; i < L; i++) b[cells[i]] = arr[i];
      let fill;
      do { fill = randomChar(lang); } while (fill === arr[bi]);
      b[target] = fill;
      b[src] = arr[bi];
      if (!findWordsIn(b, lang, reverse, N).length) return [target, src];
      for (let i = 0; i < L; i++) b[cells[i]] = backup[i];
      b[src] = bsrc;
    }
    return null;
  }

  /* ---------- supply / gravity ---------- */

  function makeSupply(size) {
    return Array.from({ length: size }, () => []);
  }
  function supplyChar(supply, x, lang) {
    const q = supply[x] || (supply[x] = []);
    if (!q.length) for (let i = 0; i < 10; i++) q.push(randomChar(lang));
    return q.shift();
  }
  function gravityOn(board, supply, lang, cols, size) {
    const N = size;
    const touched = [], filled = [];
    for (const x of cols) {
      const keep = [];
      for (let y = 0; y < N; y++) {
        const v = board[y * N + x];
        if (v != null) keep.push(v);
      }
      const need = N - keep.length;
      const col = [];
      for (let i = 0; i < need; i++) { col.push(supplyChar(supply, x, lang)); filled.push(i * N + x); }
      for (const v of keep) col.push(v);
      for (let y = 0; y < N; y++) {
        const v = col[y];
        if (board[y * N + x] !== v) touched.push(y * N + x);
        board[y * N + x] = v;
      }
    }
    return { touched, filled };
  }

  function boostRefill(board, cells, lang, chain, size, reverse, prefer) {
    if (chain > 3) return 0;
    const pat = patternsFor(lang);
    const prob = lang === 'en' ? 0.17 : 0.34;
    let made = 0;
    for (const c of cells) {
      if (board[c] === BOMB) continue;
      if (Math.random() >= prob) continue;
      const wins = (WIN_BY_CELL[size] || [])[c];
      if (!wins || !wins.length) continue;
      const start = (Math.random() * wins.length) | 0;
      for (let k = 0; k < wins.length; k++) {
        const w = wins[(start + k) % wins.length];
        let s = '', ok = true;
        for (const cell of w.cells) {
          const ch = board[cell];
          if (ch == null || ch === BOMB) { ok = false; break; }
          s += cell === c ? '?' : ch;
        }
        if (!ok) continue;
        const cand = pat.get(s);
        if (!cand || !cand.length) continue;
        const ch = pick(cand);
        if (ch === board[c]) continue;
        board[c] = ch;
        made++;
        break;
      }
    }
    /* The letters that just fell in can also be shaped into one or two
     * answers, so the board keeps offering choices after a clear. */
    if (cells.length) {
      const available = new Set(cells.filter((c) => board[c] !== BOMB));
      const used = new Set();
      let planted = 0;
      const lengths = [];
      if (available.size >= 6 && Math.random() < 0.3) lengths.push(6);
      lengths.push(4, 4, 5, 3);
      for (const L of lengths) {
        if (planted >= 2) break;
        if (!plantWordInto(board, lang, !!reverse, size, L, { available, used, prefer, allowOther: false, near: 2, common: true })) continue;
        planted++;
      }
      made += planted;
    }
    return made;
  }

  /* ---------- chain core ---------- */

  function chainCore(board0, supply0, st, maxChain, size) {
    const N = size || st.size || DEFAULT_SIZE;
    const limit = maxChain || 20;
    const board = board0.slice();
    const supply = supply0.map((a) => a.slice());
    const steps = [];
    let words = findWordsIn(board, st.lang, st.reverse, N);
    while (words.length && steps.length < limit) {
      const chain = steps.length + 1;
      const n = words.length;
      const base = words.reduce((s, m) => s + wordScore(m.len), 0);
      const wm = 1 + 0.5 * (n - 1);
      const cm = chain === 1 ? 1 : Math.min(8, Math.pow(2, chain - 1));
      let sm = 1, shiWord = null, shiChain = null;
      if (st.mode === 'shiritori' && st.last) {
        const need = nextHead(st.last, st.lang);
        const hit = need ? words.find((m) => m.word[0] === need) : null;
        if (hit) {
          st.shiStreak = (st.shiStreak || 0) + 1;
          sm = Math.min(3, 1.5 + 0.5 * (st.shiStreak - 1));
          shiWord = hit.word;
          shiChain = need;
        }
      }
      const pts = Math.round(base * wm * cm * sm);
      st.score += pts;

      let bonus = 0, rescued = false, bombWanted = false;
      if (st.mode === 'shiritori') {
        /* The chain continues from the word that answered つぎ「〇」, even when a
         * longer word cleared on the same step. A word that does not answer the
         * head never becomes the next head. */
        const lw = shiWord || (!st.last ? words[words.length - 1].word : null);
        if (lw) {
          const rawTail = chars(lw).pop();
          const head = nextHead(lw, st.lang);
          if (rawTail === 'ん' || !head) {
            if (rawTail === 'ん') { bonus = 300; st.score += bonus; bombWanted = true; }
            st.last = null; st.shiStreak = 0; rescued = true;
          } else {
            st.last = lw;
          }
        }
      }
      /* a bomb for a long word or a rare letter, in any mode */
      for (const m of words) {
        if (m.len >= 5) bombWanted = true;
        const rare = RARE[st.lang] || '';
        for (const ch of chars(m.word)) if (rare.indexOf(ch) >= 0) bombWanted = true;
      }

      const cellSet = new Set();
      for (const m of words) for (const c of m.cells) cellSet.add(c);
      const cols = [...new Set([...cellSet].map((c) => c % N))];
      const afterClear = board.slice();
      for (const c of cellSet) afterClear[c] = null;
      const afterFall = afterClear.slice();
      const { touched, filled } = gravityOn(afterFall, supply, st.lang, cols, N);
      const nextNeed = st.mode === 'shiritori' && st.last ? nextHead(st.last, st.lang) : null;
      boostRefill(afterFall, filled, st.lang, chain, N, st.reverse, nextNeed);

      steps.push({
        chain, base, wm, cm, sm, pts, bonus, shiWord, shiChain, rescued, bombWanted,
        words: words.map((m) => ({ word: m.word, cells: m.cells.slice(), dir: m.dir, len: m.len, rev: !!m.rev })),
        beforeClear: board.slice(), afterClear, afterFall, cols, touched,
        lastAfter: st.last, shiAfter: st.shiStreak,
      });

      board.splice(0, board.length, ...afterFall);
      words = findWordsIn(board, st.lang, st.reverse, N);
    }
    return { steps, board, supply };
  }

  /* ---------- a playable game ---------- */

  /* How each mode ends. `lives` is the hearts of しりとり and `moveLimit` how
   * many free swaps one hand allows (60秒 lets the hand move without a limit).
   *
   * Build 112: エンドレス has no turn countdown any more. Its only resource is
   * のこり手 — 6 swaps in a hand. A word cleared with at least one move in it
   * fills the hand again; a hand spent without a word sets the score back to 0
   * and play carries on with 6 moves (Build 111's 15-turn countdown ended the
   * run, which トモアキさん replaced with this endless loop). */
  const MODE_RULES = {
    endless: { turns: 0, maxTurns: 0, lives: 0, moveLimit: 6 },
    time: { turns: 0, maxTurns: 0, lives: 0, moveLimit: Infinity },
    shiritori: { turns: 0, maxTurns: 0, lives: 3, moveLimit: 6 },
  };

  function create(opts) {
    const o = opts || {};
    const size = SIZES.includes(o.size) ? o.size : DEFAULT_SIZE;
    const g = {
      lang: DICTS[o.lang] ? o.lang : 'ja',
      mode: ['endless', 'time', 'shiritori'].includes(o.mode) ? o.mode : 'endless',
      reverse: !!o.reverse,
      mean: ['ja', 'en', 'self', 'off'].includes(o.mean) ? o.mean : 'en',
      size,
      pro: !!o.pro,
      catLabel: typeof o.catLabel === 'function' ? o.catLabel : null,
      board: [],
      supply: makeSupply(size),
      score: 0,
      bestChain: 0,
      found: [],
      foundSet: new Set(),
      foundLog: [],
      senseLog: [],
      foundTotal: 0,
      last: null,
      shiStreak: 0,
      ended: false,
      bombsMade: 0,
      bombsBlown: 0,
    };
    const rules = MODE_RULES[g.mode];
    g.turns = rules.turns;
    g.maxTurns = rules.maxTurns;
    g.lives = rules.lives;
    g.moveLimit = rules.moveLimit;
    g.movesLeft = rules.moveLimit;
    g.turnStart = [];
    g.turnHistory = [];

    g.dictSize = () => DICTS[g.lang].list.length;
    g.allWords = () => DICTS[g.lang].list.slice();
    g.words = () => findWordsIn(g.board, g.lang, g.reverse, g.size);
    /* Repeated hint taps walk through different answers, longest first. */
    g.hintCursor = 0;
    g.hintInfo = () => {
      const need = g.headNeeded();
      let sols = solutionsIn(g.board, g.lang, g.reverse, g.size);
      if (need) {
        const withHead = sols.filter((x) => x.word[0] === need);
        if (withHead.length) sols = withHead;
      }
      if (!sols.length) return null;
      const N2 = g.size;
      const dist2 = (p, q) => Math.abs((p % N2) - (q % N2)) + Math.abs(((p / N2) | 0) - ((q / N2) | 0));
      /* Among words of the same length, a hint points at one the player can
       * see: its two tiles sit close together (Build 110). */
      sols.sort((x, y) => ((y.len >= 4) - (x.len >= 4)) || (y.len - x.len)
        || ((dist2(y.a, y.b) <= 2 ? 1 : 0) - (dist2(x.a, x.b) <= 2 ? 1 : 0))
        || ((x.curve ? 1 : 0) - (y.curve ? 1 : 0)) || x.word.localeCompare(y.word));
      const total = sols.length;
      const start = (g.hintCursor || 0) % total;
      let chosen = sols[start], best = start;
      /* A same-length word can sit on the same cells and win the clear first.
       * Only hint words that are still there after the swap. */
      for (let k = 0; k < Math.min(total, 10); k++) {
        const cand = sols[(start + k) % total];
        const b = g.board.slice();
        const t = b[cand.a]; b[cand.a] = b[cand.b]; b[cand.b] = t;
        const key = cand.cells.join(',');
        if (findWordsIn(b, g.lang, g.reverse, g.size).some((w) => w.word === cand.word && w.cells.join(',') === key)) {
          chosen = cand; best = (start + k) % total; break;
        }
      }
      g.hintCursor = (best + 1) % total;
      /* How many other answers the player can actually see: distinct 4+ letter
       * words whose two tiles sit within two cells of each other, minus the
       * spot this hint points at. */
      const chosenKey = Math.min(chosen.a, chosen.b) + ':' + Math.max(chosen.a, chosen.b);
      const otherSpots = new Set(), nearWords = new Set();
      for (const x of sols) {
        if (x.len < 4 || dist2(x.a, x.b) > 2) continue;
        const key = Math.min(x.a, x.b) + ':' + Math.max(x.a, x.b);
        nearWords.add(x.word);
        if (key !== chosenKey) otherSpots.add(key);
      }
      return {
        a: chosen.a, b: chosen.b, word: chosen.word, len: chosen.len, cells: chosen.cells.slice(), curve: !!chosen.curve,
        count: nearWords.size, spots: otherSpots.size, near: dist2(chosen.a, chosen.b) <= 2,
      };
    };
    g.hint = () => {
      const h = g.hintInfo();
      return h ? [h.a, h.b] : null;
    };
    /* Build 112: one 💡Hint is worth one move of the hand. At のこり手 1 the
     * hint is not offered at all, so a hint can never eat the last move. 60秒
     * has no move limit, so there it stays free. */
    g.hintCostsMove = () => g.moveLimit !== Infinity;
    g.hintBlocked = () => g.ended || (g.hintCostsMove() && g.movesLeft <= 1);
    g.spendHint = () => {
      if (g.hintBlocked()) return false;
      if (g.hintCostsMove()) g.movesLeft -= 1;
      return true;
    };
    g.solutions = () => solutionsIn(g.board, g.lang, g.reverse, g.size);
    g.bombCells = () => g.board.map((c, i) => (c === BOMB ? i : -1)).filter((i) => i >= 0);

    /* しりとり: the character the next word has to start with (null in other modes). */
    g.headNeeded = () => (g.mode === 'shiritori' && g.last ? nextHead(g.last, g.lang) : null);

    g.sensesOf = (word) => (SENSES[g.lang][word] || []).slice();
    g.senseRow = (word, i) => {
      const list = SENSES[g.lang][word] || [];
      if (!list.length) return null;
      return list[((i % list.length) + list.length) % list.length];
    };
    /* Each clear of a word shows its next meaning: とうぶ is 東部 the first
     * time, 頭部 the second, then back to 東部. */
    g.glossOf = (word, sense) => {
      if (g.mean === 'off') return '';
      const list = SENSES[g.lang][word] || [];
      const row = list.length ? list[((sense || 0) % list.length + list.length) % list.length] : GLOSSES[g.lang][word];
      if (!row) return '';
      if (g.mean === 'self') {
        if (row[2]) return row[2];
        if (row[3] && g.catLabel) return g.catLabel(row[3]);
        return '';
      }
      const text = g.mean === 'ja' ? row[0] : row[1];
      if (!text || text === word) return '';
      return text;
    };
    /* Counts how many times this word has already been found this game and
     * stores it as the word's meaning for this clear. */
    g.noteWord = (m) => {
      if (!g.senseLog) g.senseLog = [];
      const before = g.senseLog.filter((x) => x.word === m.word).length;
      const list = SENSES[g.lang][m.word] || [];
      m.sense = list.length ? before % list.length : 0;
      g.senseLog.push({ word: m.word, sense: m.sense });
      if (!g.foundSet.has(m.word)) { g.foundSet.add(m.word); g.found.push(m.word); }
      g.foundLog.push(m.word);
      g.foundTotal++;
    };

    g.ensureSolvable = () => {
      const prefer = g.mode === 'shiritori' && g.last ? nextHead(g.last, g.lang) : null;
      /* Build 110 #2: three different answers — three places the player can
       * move — are the floor, not "at least one". 4+ letter words are the ones
       * worth choosing between, and the ones counted here sit within two cells
       * of their swap, so the player can see them. */
      const NEED = 3;
      const changed = [];
      let st = spotStats(g.board, g.lang, g.reverse, g.size, prefer);
      const done = () => st.nearSpots >= NEED && st.nearWords >= NEED;
      if (!done()) {
        for (let round = 0; round < 4 && !done(); round++) {
          const top = topUpBoard(g.board, g.lang, g.reverse, g.size, { need: NEED, prefer });
          for (const c of top.cells) changed.push(c);
          /* The top-up's own count can be optimistic (a later planting may
           * swallow an answer), so the board is measured again after it. */
          st = spotStats(g.board, g.lang, g.reverse, g.size, prefer);
        }
      }
      if (done()) return changed.length ? { kind: 'plant', cells: changed } : null;

      /* Nothing left to plant into: rebuild until a board carries three
       * visible answers, which a crafted board almost always does. */
      for (let t = 0; t < 4; t++) {
        const fresh = freshBoard(g.lang, g.reverse, g.size, prefer);
        const f2 = spotStats(fresh, g.lang, g.reverse, g.size, prefer);
        if (f2.nearSpots >= NEED && f2.nearWords >= NEED && !findWordsIn(fresh, g.lang, g.reverse, g.size).length) {
          g.board = fresh;
          return { kind: 'reshuffle', cells: [] };
        }
      }
      return changed.length ? { kind: 'plant', cells: changed } : null;
    };

    g.forceChar = (ch) => {
      if (!ch || g.board.indexOf(ch) >= 0) return null;
      const idx = [];
      for (let i = 0; i < g.board.length; i++) if (g.board[i] !== ch && g.board[i] !== BOMB) idx.push(i);
      for (let k = idx.length - 1; k > 0; k--) {
        const j = (Math.random() * (k + 1)) | 0;
        const t = idx[k]; idx[k] = idx[j]; idx[j] = t;
      }
      for (const i of idx) {
        const old = g.board[i];
        g.board[i] = ch;
        if (!findWordsIn(g.board, g.lang, g.reverse, g.size).length) { g.board[i] = old; return i; }
        g.board[i] = old;
      }
      return null;
    };

    /* Leaves one bomb on a plain tile that no word is using. */
    g.dropBomb = () => {
      const words = findWordsIn(g.board, g.lang, g.reverse, g.size);
      const busy = new Set();
      for (const m of words) for (const c of m.cells) busy.add(c);
      const free = [];
      for (let i = 0; i < g.board.length; i++) if (g.board[i] !== BOMB && !busy.has(i)) free.push(i);
      if (!free.length) return -1;
      const at = pick(free);
      g.board[at] = BOMB;
      g.bombsMade++;
      return at;
    };

    /* Blows the 3×3 around a bomb and lets the board fall and chain. */
    g.explode = (index) => {
      if (g.board[index] !== BOMB) return null;
      const N = g.size;
      const x = index % N, y = (index / N) | 0;
      const cells = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        cells.push(ny * N + nx);
      }
      const cleared = cells.length;
      const pts = cleared * 120;
      const beforeScore = g.score;
      g.score += pts;
      g.bombsBlown++;
      const afterClear = g.board.slice();
      for (const c of cells) afterClear[c] = null;
      const afterFall = afterClear.slice();
      const cols = [...new Set(cells.map((c) => c % N))];
      const { touched, filled } = gravityOn(afterFall, g.supply, g.lang, cols, N);
      boostRefill(afterFall, filled, g.lang, 1, N, g.reverse, g.mode === 'shiritori' && g.last ? nextHead(g.last, g.lang) : null);
      const st = { lang: g.lang, mode: g.mode, reverse: g.reverse, last: g.last, shiStreak: g.shiStreak, score: g.score };
      const res = chainCore(afterFall, g.supply, st, 20, N);
      const steps = res.steps.map((s) => Object.assign({}, s, { chain: s.chain + 1 }));
      for (const step of steps) {
        g.bestChain = Math.max(g.bestChain, step.chain);
        for (const m of step.words) g.noteWord(m);
      }
      g.score = st.score;
      g.last = st.last;
      g.shiStreak = st.shiStreak;
      g.board = res.board.slice();
      g.supply = res.supply.map((a) => a.slice());
      const fix = g.ensureSolvable();
      /* Build 112: a bomb does not hand back a fresh のこり手 — the hand stays
       * as it was, so a bomb on a spent hand cannot skip the score reset. */
      const keptMoves = g.movesLeft;
      g.beginTurn();
      if (g.mode === 'endless') g.movesLeft = Math.min(keptMoves, g.moveLimit);
      return {
        kind: 'bomb', index, cells, cleared, pts,
        fall: { afterClear, afterFall, touched },
        steps, gained: g.score - beforeScore,
        note: fix ? fix.kind : null,
        noteCells: fix && fix.cells ? fix.cells : [],
      };
    };

    g.reset = () => {
      g.board = freshBoard(g.lang, g.reverse, g.size);
      /* A starting board never carries a finished word: the first read would
       * clear it by itself and hand out points for nothing. */
      for (let t = 0; t < 6 && findWordsIn(g.board, g.lang, g.reverse, g.size).length; t++) {
        g.board = freshBoard(g.lang, g.reverse, g.size);
      }
      g.supply = makeSupply(g.size);
      g.score = 0; g.bestChain = 0;
      g.found = []; g.foundSet = new Set(); g.foundLog = []; g.senseLog = []; g.foundTotal = 0;
      g.last = null; g.shiStreak = 0; g.ended = false;
      g.bombsMade = 0; g.bombsBlown = 0;
      g.turns = rules.turns; g.lives = rules.lives;
      g.ensureSolvable();
      g.beginTurn();
      return g;
    };

    /* ---------- one turn of free swaps ---------- */

    g.beginTurn = () => {
      g.turnStart = g.board.slice();
      g.turnHistory = [];
      g.movesLeft = g.moveLimit;
    };

    /* Swaps any two cells (however far apart) and spends one move. */
    g.move = (a, b) => {
      if (a === b || a == null || b == null) return false;
      if (a < 0 || b < 0 || a >= g.board.length || b >= g.board.length) return false;
      if (g.board[a] === BOMB || g.board[b] === BOMB) return false;
      if (g.movesLeft <= 0) return false;
      const t = g.board[a];
      g.board[a] = g.board[b];
      g.board[b] = t;
      g.movesLeft -= 1;
      g.turnHistory.push([a, b]);
      return true;
    };

    g.undoMove = () => {
      const last = g.turnHistory.pop();
      if (!last) return false;
      const t = g.board[last[0]];
      g.board[last[0]] = g.board[last[1]];
      g.board[last[1]] = t;
      g.movesLeft += 1;
      return true;
    };

    g.resetTurn = () => {
      g.board = g.turnStart.slice();
      g.turnHistory = [];
      g.movesLeft = g.moveLimit;
      return true;
    };

    /* Puts a board on the table and starts a turn from it (tests, and the
     * review hooks that place a word on purpose). */
    g.setBoard = (arr) => {
      g.board = arr.slice();
      g.supply = makeSupply(g.size);
      g.beginTurn();
      return g;
    };

    /* 確定: judge the arranged board, score it, and start the next turn.
     *
     * endless     のこり手 — a word cleared after ≥1 move fills the hand (6);
     *             a hand spent with no word resets the score to 0 and play
     *             carries on (Build 112, no game over of its own)
     * time        no turn is spent; 4+ letters gives +2s and 3+ chains +3s
     * shiritori   a word that does not continue from the last one, or no word at
     *             all, costs a heart; every word gives seconds back
     * A turn with no word puts the board back as it was, so a miss never leaves
     * a broken board behind. */
    g.confirm = () => {
      const beforeLast = g.last;
      const res = g.resolve(null);
      const steps = res.steps;
      /* しりとり: a word that does not start with つぎ「〇」 is not cleared. The turn
       * is judged as a miss (one heart) and the board goes back to its start. */
      if (res.note === 'head') {
        g.lives -= 1;
        g.board = g.turnStart.slice();
        g.beginTurn();
        const over = g.lives <= 0 ? 'lives' : null;
        if (over) { g.lives = 0; g.ended = true; }
        return Object.assign({}, res, {
          blocked: true, need: res.need, maxLen: 0, chains: 0, recoverTurns: 0, recoverSeconds: 0,
          lifeLost: true, why: 'head', over, turns: g.turns, lives: g.lives, movesLeft: g.movesLeft,
        });
      }
      const flat = steps.reduce((a, s) => a.concat(s.words), []);
      const maxLen = flat.reduce((m, w) => Math.max(m, w.len), 0);
      const chains = steps.length;
      /* How much of the hand was spent before this 確定 (beginTurn clears the
       * history below, so it is read first). */
      const usedMoves = g.turnHistory.length;
      const keptMoves = g.movesLeft;
      let recoverTurns = 0, recoverSeconds = 0, lifeLost = false, why = null;
      let didReset = false, scoreReset = 0, resetFix = null;
      if (g.mode === 'endless') {
        /* のこり手 is the whole resource. A word fills the hand; a hand spent
         * with no word resets the score and a new hand starts on an assured
         * board — the run never stops on its own (Build 112). */
        if (!steps.length && keptMoves <= 0) {
          scoreReset = g.score;
          g.score = 0;
          didReset = true;
          why = 'moves';
          g.board = g.turnStart.slice();
          resetFix = g.ensureSolvable();
        } else if (!steps.length) {
          g.board = g.turnStart.slice();
        }
      } else if (g.mode === 'time') {
        recoverSeconds = timeRecovery(chains, maxLen, flat.length);
      } else if (g.mode === 'shiritori') {
        const need = beforeLast ? nextHead(beforeLast, g.lang) : null;
        const connected = !need || steps.some((s) => s.shiWord);
        if (!steps.length) { g.lives -= 1; lifeLost = true; why = 'noword'; }
        else if (!connected) { g.lives -= 1; lifeLost = true; why = 'disconnect'; }
        recoverSeconds = steps.length ? Math.min(9, 3 * flat.length) : 0;
        if (g.lives <= 0) { g.lives = 0; why = 'lives'; }
      }
      if (g.mode !== 'endless' && !steps.length) g.board = g.turnStart.slice();
      g.beginTurn();
      if (g.mode === 'endless' && !didReset) {
        /* Only a word cleared after a move fills the hand again; a miss keeps
         * whatever was left, and a word that fell into place costs no move. */
        if (!steps.length || usedMoves === 0) g.movesLeft = Math.min(keptMoves, g.moveLimit);
      }
      const over = g.mode === 'shiritori' ? (g.lives <= 0 ? 'lives' : null) : null;
      if (over) g.ended = true;
      return Object.assign({}, res, {
        beforeBoard: res.beforeBoard, maxLen, chains, recoverTurns, recoverSeconds,
        lifeLost, why, over, turns: g.turns, lives: g.lives, movesLeft: g.movesLeft,
        usedMoves, didReset, scoreReset,
        resetFix: resetFix ? resetFix.kind : null,
        resetCells: resetFix && resetFix.cells ? resetFix.cells : [],
      });
    };

    g.resolve = (pair) => {
      const beforeBoard = g.board.slice();
      if (pair) {
        const t = g.board[pair[0]];
        g.board[pair[0]] = g.board[pair[1]];
        g.board[pair[1]] = t;
      }
      /* しりとり: when words are on the board but none starts with つぎ「〇」, the
       * board is not judged at all: nothing clears and no score is kept. */
      const need = g.headNeeded();
      if (need) {
        const onBoard = findWordsIn(g.board, g.lang, g.reverse, g.size);
        if (onBoard.length && !onBoard.some((m) => m.word[0] === need)) {
          if (pair) {
            const t2 = g.board[pair[0]];
            g.board[pair[0]] = g.board[pair[1]];
            g.board[pair[1]] = t2;
          }
          return { steps: [], gained: 0, note: 'head', need, bombs: [], beforeBoard };
        }
      }
      const before = { score: g.score };
      const st = { lang: g.lang, mode: g.mode, reverse: g.reverse, last: g.last, shiStreak: g.shiStreak, score: g.score };
      const res = chainCore(g.board, g.supply, st, 20, g.size);
      if (!res.steps.length) {
        g.score = before.score;
        return { steps: [], gained: 0, note: 'none', bombs: [], beforeBoard };
      }
      for (const step of res.steps) {
        g.bestChain = Math.max(g.bestChain, step.chain);
        for (const m of step.words) g.noteWord(m);
      }
      g.score = st.score;
      g.last = st.last;
      g.shiStreak = st.shiStreak;
      g.board = res.board.slice();
      g.supply = res.supply.map((a) => a.slice());

      const bombs = [];
      for (const step of res.steps) {
        if (step.bombWanted) {
          const at = g.dropBomb();
          if (at >= 0) bombs.push(at);
        }
      }

      let note = null, noteCells = [];
      if (g.mode === 'shiritori' && g.last) {
        const at = g.forceChar(nextHead(g.last, g.lang));
        if (at != null) noteCells.push(at);
      }
      const fix = g.ensureSolvable();
      if (fix) {
        if (fix.kind === 'reshuffle') note = 'reshuffle';
        else { note = 'plant'; noteCells = noteCells.concat(fix.cells); }
      }
      return { steps: res.steps, gained: st.score - before.score, note, noteCells, bombs, last: g.last, shiStreak: g.shiStreak, beforeBoard };
    };

    g.snapshot = () => ({
      lang: g.lang, mode: g.mode, size: g.size, reverse: g.reverse, mean: g.mean,
      board: g.board.slice(), score: g.score, bestChain: g.bestChain,
      found: g.found.slice(), foundLog: g.foundLog.slice(), senseLog: g.senseLog.slice(), foundTotal: g.foundTotal,
      last: g.last, shiStreak: g.shiStreak, ended: g.ended,
      bombsMade: g.bombsMade, bombsBlown: g.bombsBlown,
      turns: g.turns, maxTurns: g.maxTurns, lives: g.lives,
      movesLeft: g.movesLeft, moveLimit: g.moveLimit,
    });

    if (!o.keepBoard) g.reset();
    else { g.board = o.board.slice(); g.supply = o.supply ? o.supply.map((a) => a.slice()) : makeSupply(size); g.beginTurn(); }
    return g;
  }

  return {
    SIZES, DEFAULT_SIZE, BOMB, LANGS, RARE, VOWEL_ROWS, vowelRow,
    DICTS, GLOSSES, SENSES,
    create, findWordsIn, freshBoard, oneSwap, plant, chainCore, nextHead,
    solutionsIn, curvedWordsIn, CURVE_MIN, topUpBoard, plantCurvedInto, plantWordInto, spotStats,
    wordScore, randomChar, gravityOn, neighbours, windowsFor, chars, timeRecovery,
    dictSize: (lang) => DICTS[lang].list.length,
    allWords: (lang) => DICTS[lang].list.slice(),
    glossRow: (lang, word) => GLOSSES[lang][word] || null,
    sensesOf: (lang, word) => (SENSES[lang][word] || []).slice(),
    senseRow: (lang, word, i) => {
      const list = SENSES[lang][word] || [];
      return list.length ? list[((i % list.length) + list.length) % list.length] : null;
    },
    glossIn: (lang, word, mean, catLabel) => {
      if (mean === 'off') return '';
      const row = GLOSSES[lang][word];
      if (!row) return '';
      if (mean === 'self') return row[2] || (row[3] && catLabel ? catLabel(row[3]) : '');
      const t = mean === 'ja' ? row[0] : row[1];
      return !t || t === word ? '' : t;
    },
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MR_ENGINE;
