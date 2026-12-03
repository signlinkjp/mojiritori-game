/* MojiRitori — game engine.
 *
 * 6×6 board, drag to swap neighbouring tiles, words of 3+ characters read
 * left→right / top→bottom (or backwards when 逆読み is on) vanish, the rest
 * falls down and the board chains. This file is pure: no DOM, no sound, no
 * timers, so the unit tests can run it in a plain Node context.
 *
 * Everything the screens need is exposed through MR_ENGINE; the visual layer
 * (app.js) only animates the steps this engine returns.
 */
const MR_ENGINE = (() => {
  'use strict';

  const N = 6;
  const CELLS = N * N;

  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];

  /* ---------- dictionaries ---------- */

  function buildDict(list) {
    const set = new Set(list);
    const byFirst = new Map();
    for (const w of set) {
      const c = w[0];
      if (!byFirst.has(c)) byFirst.set(c, []);
      byFirst.get(c).push(w);
    }
    return { set, list: [...set], byFirst };
  }

  const DICTS = {
    ja: buildDict(typeof MR_WORDS_JA !== 'undefined' ? MR_WORDS_JA : []),
    en: buildDict(typeof MR_WORDS_EN !== 'undefined' ? MR_WORDS_EN : []),
  };
  const GLOSS = {
    ja: typeof MR_GLOSS_JA !== 'undefined' ? MR_GLOSS_JA : {},
    en: typeof MR_GLOSS_EN !== 'undefined' ? MR_GLOSS_EN : {},
  };

  const otherLanguage = (lang) => (lang === 'en' ? 'ja' : 'en');

  /* ---------- tile supply weighted by how often a character is used ---------- */

  function makePool(lang) {
    const d = DICTS[lang];
    const freq = new Map();
    for (const w of d.list) for (const c of w) freq.set(c, (freq.get(c) || 0) + 1);
    const entries = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => [c, Math.pow(n, 0.78)]);
    const total = entries.reduce((s, e) => s + e[1], 0);
    let acc = 0;
    const cum = entries.map(([c, w]) => { acc += w; return [c, acc / total]; });
    return { cum };
  }
  const POOLS = { ja: makePool('ja'), en: makePool('en') };

  function randomChar(lang) {
    const p = POOLS[lang];
    const r = Math.random();
    let lo = 0, hi = p.cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (p.cum[mid][1] < r) lo = mid + 1; else hi = mid;
    }
    return p.cum[lo][0];
  }

  /* ---------- reading windows (60 horizontal + 60 vertical) ---------- */

  const WINDOWS = (() => {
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
    return out;
  })();

  const wordScore = (len) => (len <= 3 ? 100 : len === 4 ? 300 : len === 5 ? 700 : 1500);

  /* One character hidden: the key says which character would complete a word,
     so refills can be nudged into making chains. */
  function buildPatterns(lang) {
    const map = new Map();
    for (const w of DICTS[lang].list) {
      const arr = [...w];
      for (let i = 0; i < arr.length; i++) {
        const p = arr.slice(); p[i] = '?';
        const k = p.join('');
        let a = map.get(k);
        if (!a) { a = []; map.set(k, a); }
        a.push(arr[i]);
      }
    }
    return map;
  }
  const PATTERNS = { ja: buildPatterns('ja'), en: buildPatterns('en') };

  const WIN_BY_CELL = (() => {
    const m = Array.from({ length: CELLS }, () => []);
    for (const w of WINDOWS) for (const c of w.cells) m[c].push(w);
    return m;
  })();

  /* Last character of a word as the next しりとり head. ー reads as the vowel
     before it, small kana as their full form; ん / っ / an unplayable character
     ends the streak (null = free choice). */
  const SMALL_KANA = { 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お' };
  function nextHead(word, lang) {
    if (!word) return null;
    const arr = [...word];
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

  /* ---------- geometry ---------- */

  function adj(i) {
    const x = i % N, y = (i / N) | 0, a = [];
    if (x > 0) a.push(i - 1);
    if (x < N - 1) a.push(i + 1);
    if (y > 0) a.push(i - N);
    if (y < N - 1) a.push(i + N);
    return a;
  }

  /* ---------- word detection ---------- */

  function findWordsIn(b, lang, reverse) {
    const dict = DICTS[lang].set;
    const raw = [];
    for (const w of WINDOWS) {
      let s = '';
      for (const c of w.cells) {
        const ch = b[c];
        if (ch == null) return [];          // no judging while tiles are falling
        s += ch;
      }
      if (dict.has(s)) raw.push({ word: s, cells: w.cells, dir: w.dir, len: s.length, rev: false });
      if (reverse) {
        const r = [...s].reverse().join('');
        if (r !== s && dict.has(r)) raw.push({ word: r, cells: [...w.cells].reverse(), dir: w.dir, len: r.length, rev: true });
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

  /* ---------- board generation ---------- */

  function freshBoard(lang, reverse) {
    const b = new Array(CELLS);
    for (let i = 0; i < CELLS; i++) b[i] = randomChar(lang);
    for (let guard = 0; guard < 40; guard++) {
      const ws = findWordsIn(b, lang, reverse);
      if (!ws.length) break;
      for (const m of ws) for (const c of m.cells) b[c] = randomChar(lang);
    }
    return b;
  }

  function oneSwap(b, lang, reverse) {
    for (let a = 0; a < CELLS; a++) {
      for (const c of adj(a)) {
        if (c <= a || b[a] === b[c]) continue;
        const t = b[a]; b[a] = b[c]; b[c] = t;
        const ok = findWordsIn(b, lang, reverse).length > 0;
        b[c] = b[a]; b[a] = t;
        if (ok) return [a, c];
      }
    }
    return null;
  }

  /* Puts a word one swap away from being complete, so the board is never dead.
     Returns the two cells that would be swapped. */
  function plant(b, lang, reverse, prefer) {
    const d = DICTS[lang];
    const cand = prefer && d.byFirst.get(prefer);
    const pool = cand && cand.length > 4 ? cand : d.list;
    for (let t = 0; t < 600; t++) {
      const w = pick(pool);
      const L = w.length;
      if (L > N) continue;
      const horiz = Math.random() < 0.5;
      const s0 = rnd(N - L + 1), line = rnd(N);
      const cells = [];
      for (let i = 0; i < L; i++) cells.push(horiz ? line * N + s0 + i : (s0 + i) * N + line);
      const bi = rnd(L), target = cells[bi];
      const nbrs = adj(target).filter((c) => cells.indexOf(c) < 0);
      if (!nbrs.length) continue;
      const src = pick(nbrs);
      const backup = cells.map((c) => b[c]);
      const bsrc = b[src];
      for (let i = 0; i < L; i++) b[cells[i]] = w[i];
      let fill;
      do { fill = randomChar(lang); } while (fill === w[bi]);
      b[target] = fill;
      b[src] = w[bi];
      if (!findWordsIn(b, lang, reverse).length) return [target, src];
      for (let i = 0; i < L; i++) b[cells[i]] = backup[i];
      b[src] = bsrc;
    }
    return null;
  }

  /* ---------- supply / gravity ---------- */

  function makeSupply() {
    return Array.from({ length: N }, () => []);
  }
  function supplyChar(supply, x, lang) {
    const q = supply[x] || (supply[x] = []);
    if (!q.length) for (let i = 0; i < 10; i++) q.push(randomChar(lang));
    return q.shift();
  }
  function gravityOn(board, supply, lang, cols) {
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

  /* Some refills are chosen to complete a word, so chains keep coming. */
  function boostRefill(board, cells, lang, chain) {
    if (chain > 3) return 0;
    const pat = PATTERNS[lang];
    const prob = lang === 'en' ? 0.17 : 0.34;
    let made = 0;
    for (const c of cells) {
      if (Math.random() >= prob) continue;
      const wins = WIN_BY_CELL[c];
      if (!wins.length) continue;
      const start = (Math.random() * wins.length) | 0;
      for (let k = 0; k < wins.length; k++) {
        const w = wins[(start + k) % wins.length];
        let s = '', ok = true;
        for (const cell of w.cells) {
          const ch = board[cell];
          if (ch == null) { ok = false; break; }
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

  /* ---------- chain core: judge, score, chain — returns the steps to animate ---------- */

  function chainCore(board0, supply0, st, maxChain) {
    const limit = maxChain || 20;
    const board = board0.slice();
    const supply = supply0.map((a) => a.slice());
    const steps = [];
    let words = findWordsIn(board, st.lang, st.reverse);
    while (words.length && steps.length < limit) {
      const chain = steps.length + 1;
      const n = words.length;
      const base = words.reduce((s, m) => s + wordScore(m.len), 0);
      const wm = 1 + 0.5 * (n - 1);
      const cm = chain === 1 ? 1 : Math.min(8, Math.pow(2, chain - 1));
      let sm = 1, shiWord = null;
      if (st.mode === 'shiritori' && st.last) {
        const need = nextHead(st.last, st.lang);
        const hit = need ? words.find((m) => m.word[0] === need) : null;
        if (hit) {
          st.shiStreak = (st.shiStreak || 0) + 1;
          sm = Math.min(3, 1.5 + 0.5 * (st.shiStreak - 1));
          shiWord = hit.word;
        }
      }
      const pts = Math.round(base * wm * cm * sm);
      st.score += pts;

      let bonus = 0, rescued = false;
      if (st.mode === 'shiritori') {
        const lw = words[words.length - 1].word;
        const rawTail = [...lw].pop();
        const head = nextHead(lw, st.lang);
        if (rawTail === 'ん' || !head) {
          if (rawTail === 'ん') { bonus = 300; st.score += bonus; }
          st.last = null; st.shiStreak = 0; rescued = true;
        } else {
          st.last = lw;
        }
      }

      const cellSet = new Set();
      for (const m of words) for (const c of m.cells) cellSet.add(c);
      const cols = [...new Set([...cellSet].map((c) => c % N))];
      const afterClear = board.slice();
      for (const c of cellSet) afterClear[c] = null;
      const afterFall = afterClear.slice();
      const { touched, filled } = gravityOn(afterFall, supply, st.lang, cols);
      boostRefill(afterFall, filled, st.lang, chain);

      steps.push({
        chain, base, wm, cm, sm, pts, bonus, shiWord, rescued,
        words: words.map((m) => ({ word: m.word, cells: m.cells.slice(), dir: m.dir, len: m.len, rev: !!m.rev })),
        afterClear, afterFall, cols, touched,
        lastAfter: st.last, shiAfter: st.shiStreak,
      });

      board.splice(0, board.length, ...afterFall);
      words = findWordsIn(board, st.lang, st.reverse);
    }
    return { steps, board, supply };
  }

  /* ---------- a playable game ---------- */

  function create(opts) {
    const o = opts || {};
    const g = {
      lang: o.lang === 'en' ? 'en' : 'ja',
      mode: ['endless', 'time', 'shiritori'].includes(o.mode) ? o.mode : 'endless',
      reverse: !!o.reverse,
      mean: o.mean || (o.lang === 'en' ? 'ja' : 'en'),
      pro: !!o.pro,
      board: [],
      supply: makeSupply(),
      score: 0,
      bestChain: 0,
      found: [],
      foundSet: new Set(),
      foundTotal: 0,
      last: null,
      shiStreak: 0,
      ended: false,
    };

    g.dict = () => DICTS[g.lang];
    g.dictSize = () => DICTS[g.lang].list.length;
    g.allWords = () => DICTS[g.lang].list.slice();
    g.words = () => findWordsIn(g.board, g.lang, g.reverse);
    g.hint = () => oneSwap(g.board, g.lang, g.reverse);
    g.answer = (pair) => {
      const b = g.board.slice();
      if (pair) { const t = b[pair[0]]; b[pair[0]] = b[pair[1]]; b[pair[1]] = t; }
      return findWordsIn(b, g.lang, g.reverse);
    };

    g.glossOf = (word) => {
      if (g.mean === 'off') return '';
      const row = GLOSS[g.lang][word];
      if (!row) return '';
      const text = g.mean === 'ja' ? row[0] : row[1];
      if (!text || text === word) return '';
      return text;
    };

    /* A board is only kept when some single swap makes a word. The check runs
       again after every rebuild, so no path leaves a dead board behind. */
    g.ensureSolvable = () => {
      const playable = () => Boolean(oneSwap(g.board, g.lang, g.reverse));
      if (playable()) return null;
      const prefer = g.mode === 'shiritori' && g.last ? nextHead(g.last, g.lang) : null;
      for (let k = 0; k < 60; k++) {
        const cells = plant(g.board, g.lang, g.reverse, prefer);
        if (cells && playable()) return { kind: 'plant', cells };
        g.board = freshBoard(g.lang, g.reverse);
        if (playable()) return { kind: 'reshuffle', cells: [] };
      }
      return { kind: 'reshuffle', cells: [] };
    };

    /* Forces a character onto the board for the next しりとり word. */
    g.forceChar = (ch) => {
      if (!ch || g.board.indexOf(ch) >= 0) return null;
      const idx = [];
      for (let i = 0; i < CELLS; i++) if (g.board[i] !== ch) idx.push(i);
      for (let k = idx.length - 1; k > 0; k--) {
        const j = (Math.random() * (k + 1)) | 0;
        const t = idx[k]; idx[k] = idx[j]; idx[j] = t;
      }
      for (const i of idx) {
        const old = g.board[i];
        g.board[i] = ch;
        if (!findWordsIn(g.board, g.lang, g.reverse).length) { g.board[i] = old; return i; }
        g.board[i] = old;
      }
      return null;
    };

    g.reset = () => {
      g.board = freshBoard(g.lang, g.reverse);
      g.supply = makeSupply();
      g.score = 0; g.bestChain = 0;
      g.found = []; g.foundSet = new Set(); g.foundTotal = 0;
      g.last = null; g.shiStreak = 0; g.ended = false;
      g.ensureSolvable();
      return g;
    };

    /* Plays one swap (or judges the current board) and commits the result.
       Returns the steps so the screen can animate them. */
    g.resolve = (pair) => {
      if (pair) {
        const b = g.board.slice();
        const t = b[pair[0]]; b[pair[0]] = b[pair[1]]; b[pair[1]] = t;
        g.board = b;
      }
      const before = { score: g.score, last: g.last, shiStreak: g.shiStreak };
      const st = { lang: g.lang, mode: g.mode, reverse: g.reverse, last: g.last, shiStreak: g.shiStreak, score: g.score };
      const res = chainCore(g.board, g.supply, st, 20);
      if (!res.steps.length) {
        g.score = before.score;
        return { steps: [], gained: 0, note: 'none' };
      }
      for (const step of res.steps) {
        g.bestChain = Math.max(g.bestChain, step.chain);
        for (const m of step.words) {
          if (!g.foundSet.has(m.word)) { g.foundSet.add(m.word); g.found.push(m.word); }
          g.foundTotal++;
        }
      }
      g.score = st.score;
      g.last = st.last;
      g.shiStreak = st.shiStreak;
      g.board = res.board.slice();
      g.supply = res.supply.map((a) => a.slice());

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
      return { steps: res.steps, gained: st.score - before.score, note, noteCells, last: g.last, shiStreak: g.shiStreak };
    };

    g.snapshot = () => ({
      lang: g.lang, mode: g.mode, reverse: g.reverse, mean: g.mean,
      board: g.board.slice(), score: g.score, bestChain: g.bestChain,
      found: g.found.slice(), foundTotal: g.foundTotal,
      last: g.last, shiStreak: g.shiStreak, ended: g.ended,
    });

    if (!o.keepBoard) g.reset();
    else { g.board = o.board.slice(); g.supply = o.supply ? o.supply.map((a) => a.slice()) : makeSupply(); }
    return g;
  }

  return {
    N, CELLS, DICTS, GLOSS, WINDOWS, PATTERNS, WIN_BY_CELL,
    create, findWordsIn, freshBoard, oneSwap, plant, chainCore, nextHead,
    wordScore, randomChar, supplyChar, gravityOn, boostRefill, adj,
    otherLanguage, dictSize: (lang) => DICTS[lang].list.length,
    allWords: (lang) => DICTS[lang].list.slice(),
    glossIn: (lang, word, mean) => {
      if (mean === 'off') return '';
      const row = GLOSS[lang][word];
      if (!row) return '';
      const t = mean === 'ja' ? row[0] : row[1];
      return !t || t === word ? '' : t;
    },
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MR_ENGINE;
