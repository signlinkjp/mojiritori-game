/* MojiRitori — game engine.
 *
 * 5×5, 6×6 or 7×7 board; drag to swap neighbouring tiles; words of 3+ characters
 * read left→right / top→bottom (or backwards when 逆読み is on) vanish, the rest
 * falls and the board chains.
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
  }

  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const chars = (w) => Array.from(w);

  /* ---------- per-language pools and patterns (built on first use) ---------- */

  const POOLS = {};
  function poolFor(lang) {
    if (POOLS[lang]) return POOLS[lang];
    const freq = new Map();
    for (const w of DICTS[lang].list) for (const c of chars(w)) freq.set(c, (freq.get(c) || 0) + 1);
    const entries = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => [c, Math.pow(n, 0.78)]);
    const total = entries.reduce((s, e) => s + e[1], 0) || 1;
    let acc = 0;
    const cum = entries.map(([c, w]) => { acc += w; return [c, acc / total]; });
    POOLS[lang] = { cum };
    return POOLS[lang];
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

  function randomChar(lang) {
    const p = poolFor(lang);
    if (!p.cum.length) return 'a';
    const r = Math.random();
    let lo = 0, hi = p.cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (p.cum[mid][1] < r) lo = mid + 1; else hi = mid;
    }
    return p.cum[lo][0];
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
      if (dict.has(s)) raw.push({ word: s, cells: w.cells, dir: w.dir, len: chars(s).length, rev: false });
      if (reverse) {
        const r = chars(s).reverse().join('');
        if (r !== s && dict.has(r)) raw.push({ word: r, cells: [...w.cells].reverse(), dir: w.dir, len: chars(r).length, rev: true });
      }
    }
    raw.sort((a, b) => b.len - a.len || a.cells[0] - b.cells[0]);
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

  function freshBoard(lang, reverse, size) {
    const N = size || DEFAULT_SIZE;
    const b = new Array(N * N);
    for (let i = 0; i < b.length; i++) b[i] = randomChar(lang);
    for (let guard = 0; guard < 40; guard++) {
      const ws = findWordsIn(b, lang, reverse, N);
      if (!ws.length) break;
      for (const m of ws) for (const c of m.cells) b[c] = randomChar(lang);
    }
    return b;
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

  function boostRefill(board, cells, lang, chain, size) {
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
      boostRefill(afterFall, filled, st.lang, chain, N);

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

  /* How each mode ends. `turns` is the 持ちターン of the relaxed mode, `lives`
   * the hearts of しりとり, and `moveLimit` how many free swaps one turn allows
   * (60秒 lets the hand move without a limit). */
  const MODE_RULES = {
    endless: { turns: 15, maxTurns: 20, lives: 0, moveLimit: 6 },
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
    g.hint = () => oneSwap(g.board, g.lang, g.reverse, g.size);
    g.bombCells = () => g.board.map((c, i) => (c === BOMB ? i : -1)).filter((i) => i >= 0);

    /* しりとり: the character the next word has to start with (null in other modes). */
    g.headNeeded = () => (g.mode === 'shiritori' && g.last ? nextHead(g.last, g.lang) : null);

    g.glossOf = (word) => {
      if (g.mean === 'off') return '';
      const row = GLOSSES[g.lang][word];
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

    g.ensureSolvable = () => {
      const playable = () => Boolean(oneSwap(g.board, g.lang, g.reverse, g.size));
      if (playable()) return null;
      const prefer = g.mode === 'shiritori' && g.last ? nextHead(g.last, g.lang) : null;
      for (let k = 0; k < 60; k++) {
        const cells = plant(g.board, g.lang, g.reverse, g.size, prefer);
        if (cells && playable()) return { kind: 'plant', cells };
        g.board = freshBoard(g.lang, g.reverse, g.size);
        if (playable()) return { kind: 'reshuffle', cells: [] };
      }
      return { kind: 'reshuffle', cells: [] };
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
      boostRefill(afterFall, filled, g.lang, 1, N);
      const st = { lang: g.lang, mode: g.mode, reverse: g.reverse, last: g.last, shiStreak: g.shiStreak, score: g.score };
      const res = chainCore(afterFall, g.supply, st, 20, N);
      const steps = res.steps.map((s) => Object.assign({}, s, { chain: s.chain + 1 }));
      for (const step of steps) {
        g.bestChain = Math.max(g.bestChain, step.chain);
        for (const m of step.words) {
          if (!g.foundSet.has(m.word)) { g.foundSet.add(m.word); g.found.push(m.word); }
          g.foundLog.push(m.word);
          g.foundTotal++;
        }
      }
      g.score = st.score;
      g.last = st.last;
      g.shiStreak = st.shiStreak;
      g.board = res.board.slice();
      g.supply = res.supply.map((a) => a.slice());
      const fix = g.ensureSolvable();
      g.beginTurn();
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
      g.supply = makeSupply(g.size);
      g.score = 0; g.bestChain = 0;
      g.found = []; g.foundSet = new Set(); g.foundLog = []; g.foundTotal = 0;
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
     * endless     the turn is spent; a 4+ letter word gives +1 turn and 2+ chains
     *             +1 (+2 from the third chain), so only good turns keep you alive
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
      let recoverTurns = 0, recoverSeconds = 0, lifeLost = false, why = null;
      if (g.mode === 'endless') {
        g.turns -= 1;
        if (steps.length) {
          if (maxLen >= 4) recoverTurns += 1;
          if (chains >= 2) recoverTurns += (chains >= 3 ? 2 : 1);
        }
        g.turns = Math.min(g.maxTurns, g.turns + recoverTurns);
        if (g.turns <= 0) { g.turns = 0; why = 'turns'; }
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
      if (!steps.length) g.board = g.turnStart.slice();
      g.beginTurn();
      const over = g.mode === 'endless' ? (g.turns <= 0 ? 'turns' : null)
        : g.mode === 'shiritori' ? (g.lives <= 0 ? 'lives' : null) : null;
      if (over) g.ended = true;
      return Object.assign({}, res, {
        beforeBoard: res.beforeBoard, maxLen, chains, recoverTurns, recoverSeconds,
        lifeLost, why, over, turns: g.turns, lives: g.lives, movesLeft: g.movesLeft,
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
        for (const m of step.words) {
          if (!g.foundSet.has(m.word)) { g.foundSet.add(m.word); g.found.push(m.word); }
          g.foundLog.push(m.word);
          g.foundTotal++;
        }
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
      found: g.found.slice(), foundLog: g.foundLog.slice(), foundTotal: g.foundTotal,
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
    SIZES, DEFAULT_SIZE, BOMB, LANGS, RARE,
    DICTS, GLOSSES,
    create, findWordsIn, freshBoard, oneSwap, plant, chainCore, nextHead,
    wordScore, randomChar, gravityOn, neighbours, windowsFor, chars, timeRecovery,
    dictSize: (lang) => DICTS[lang].list.length,
    allWords: (lang) => DICTS[lang].list.slice(),
    glossRow: (lang, word) => GLOSSES[lang][word] || null,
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
