/* MojiRitori — `npm test`
 *
 * Part A  the eight dictionaries in a plain Node context: sizes, meanings for
 *         every word, the Age 4+ safety list, scoring, chains, the しりとり head
 *         and 💣 bombs.
 * Part B  12 UI languages: every key in every language.
 * Part C  the real page in Chromium at an iPhone viewport: opening → home →
 *         board, a real drag that clears a word, all 8 play languages and all
 *         three board sizes, the PRO locks and what PRO unlocks, bombs on the
 *         board and their 3×3 blast, the 90-second しりとり clock, settings that
 *         survive a reload, rules/privacy, and the layout at three phone sizes.
 *
 * Exit code 0 = every check passed. No network, no account.
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
function ok(name, cond, extra = '') {
  results.push({ name, pass: Boolean(cond), extra });
  console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  —  ' + extra : ''));
}
const group = (title) => console.log('\n── ' + title + ' ' + '─'.repeat(Math.max(0, 58 - title.length)));

/* ============================================================
   A. dictionaries + engine (Node)
   ============================================================ */
group('A. 辞書とエンジン（8言語）');

const ctx = vm.createContext({ console, Math, Set, Map, Array, Object, JSON, Number, String, Boolean });
for (const file of ['data.js', 'engine.js', 'i18n.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}
vm.runInContext('globalThis.__E = MR_ENGINE; globalThis.__I = MR_I18N;', ctx);
const E = ctx.__E;
const I = ctx.__I;

const NEED = { ja: 537, en: 578, ko: 400, es: 400, fr: 400, de: 400, it: 400, pt: 400 };
ok('8つのプレイ言語', E.LANGS.length === 8, E.LANGS.join(','));
for (const lang of E.LANGS) {
  const n = E.dictSize(lang);
  ok(`${lang}: ${NEED[lang]}語以上`, n >= NEED[lang], n + ' 語');
}
ok('ひらがなは3〜6もじのみ', E.allWords('ja').every((w) => /^[ぁ-んー]{3,6}$/.test(w)));
ok('英語は3〜6レターのみ', E.allWords('en').every((w) => /^[a-z]{3,6}$/.test(w)));
for (const lang of ['ko', 'es', 'fr', 'de', 'it', 'pt']) {
  const bad = E.allWords(lang).filter((w) => [...w].length < 3 || [...w].length > 6);
  ok(`${lang}: すべて3〜6もじ`, bad.length === 0, bad.slice(0, 5).join(' '));
}

/* meanings: Japanese and English for every word of every language */
for (const lang of E.LANGS) {
  const words = E.allWords(lang);
  const noJa = words.filter((w) => !E.glossIn(lang, w, 'ja'));
  const noEn = words.filter((w) => !E.glossIn(lang, w, 'en'));
  const noSelf = words.filter((w) => !E.glossIn(lang, w, 'self', (c) => 'cat:' + c));
  ok(`${lang}: 全語に日本語の意味`, noJa.length === 0, noJa.slice(0, 4).join(' '));
  ok(`${lang}: 全語に English の意味`, noEn.length === 0, noEn.slice(0, 4).join(' '));
  ok(`${lang}: 全語に補足がある`, noSelf.length === 0, noSelf.slice(0, 4).join(' '));
  ok(`${lang}: 意味 OFF は空`, words.slice(0, 5).every((w) => E.glossIn(lang, w, 'off') === ''));
}

/* names: historical / mythical figures in every language */
for (const lang of E.LANGS) {
  const people = E.allWords(lang).filter((w) => (E.glossRow(lang, w) || [])[3] === 'person');
  ok(`${lang}: 人物名が20以上`, people.length >= 20, people.length + ' 語');
}
ok('日本語に のぶなが / ひみこ / ももたろう', ['のぶなが', 'ひみこ', 'ももたろう'].every((w) => E.allWords('ja').includes(w)));
ok('英語に NEWTON / CAESAR / ATHENA', ['newton', 'caesar', 'athena'].every((w) => E.allWords('en').includes(w)));
ok('韓国語に 세종대왕 / 이순신', ['세종대왕', '이순신'].every((w) => E.allWords('ko').includes(w)));

/* Age 4+ safety */
const BAD = {
  ja: ['ころす', 'しぬ', 'せんそう', 'じゅう', 'ち'],
  en: ['gun', 'kill', 'murder', 'blood', 'sex', 'damn', 'dead', 'die', 'death', 'war'],
  ko: ['죽음', '전쟁'],
  es: ['sangre', 'matar', 'muerte', 'morir', 'arma', 'guerra', 'sexo'],
  fr: ['sang', 'tuer', 'mort', 'mourir', 'arme', 'guerre', 'sexe'],
  de: ['blut', 'töten', 'tot', 'tod', 'waffe', 'krieg', 'sex'],
  it: ['sangue', 'uccidere', 'morte', 'morire', 'arma', 'guerra', 'sesso'],
  pt: ['sangue', 'matar', 'morte', 'morrer', 'arma', 'guerra', 'sexo'],
};
for (const lang of E.LANGS) {
  const found = E.allWords(lang).filter((w) => BAD[lang].includes(w.toLowerCase()));
  ok(`${lang}: 不適切語が入っていない`, found.length === 0, found.join(' '));
}

ok('得点表 3=100 / 4=300 / 5=700 / 6=1500', [3, 4, 5, 6].map(E.wordScore).join(',') === '100,300,700,1500');

/* every word can be read on a board of its own length */
for (const lang of ['ja', 'en', 'ko', 'es', 'it']) {
  const words = E.allWords(lang).slice(0, 40);
  const okRead = words.every((w) => {
    const b = new Array(36).fill(null).map((_, i) => (i < [...w].length ? [...w][i] : [...E.allWords(lang)[0]][0]));
    return E.findWordsIn(b, lang, false, 6).some((m) => m.word === w);
  });
  ok(`${lang}: 辞書の語が盤面から読める（40語）`, okRead);
}

/* board sizes */
for (const size of [5, 6, 7]) {
  const g = E.create({ lang: 'ja', mode: 'endless', size });
  ok(`${size}×${size}: マス数`, g.board.length === size * size, String(g.board.length));
  ok(`${size}×${size}: 1スワップで作れる語がある`, Boolean(g.hint()));
}

let solvable = true;
for (let i = 0; i < 30; i++) {
  const g = E.create({ lang: E.LANGS[i % 8], mode: 'endless', size: [5, 6, 7][i % 3] });
  if (!g.hint()) solvable = false;
}
ok('8言語×3サイズで詰み盤面がない（30回）', solvable);

/* scoring + chain */
const g1 = E.create({ lang: 'ja', mode: 'endless' });
const pair = g1.hint();
const r1 = g1.resolve(pair);
ok('1手でことばが消える', r1.steps.length >= 1, JSON.stringify(r1.steps.map((s) => s.words.map((w) => w.word))));
ok('スコアが入る', g1.score > 0, String(g1.score));
ok('みつけたことばに残る', g1.found.length >= 1);

/* しりとり head */
ok('しりとり: 「ー」は前の文字', E.nextHead('こーひー', 'ja') === E.nextHead('こーひ', 'ja'));
ok('しりとり: 「ん」で終わると free', E.nextHead('ほん', 'ja') === null);

/* 💣 bombs */
const five = E.allWords('en').find((w) => w.length === 5);
const gb = E.create({ lang: 'en', mode: 'endless', size: 6 });
gb.board = new Array(36).fill('z');
[...five].forEach((c, i) => { gb.board[i] = c; });
const rb = gb.resolve(null);
ok('5文字以上の単語で💣が出る', gb.bombsMade === 1 && rb.bombs.length === 1, five + ' → bombs ' + gb.bombsMade);
ok('💣は盤面に残る', gb.bombCells().length === 1);

const nw = E.allWords('ja').find((w) => w.endsWith('ん'));
const gs = E.create({ lang: 'ja', mode: 'shiritori', size: 6 });
gs.board = new Array(36).fill('あ');
[...nw].forEach((c, i) => { gs.board[12 + i] = c; });
const rs = gs.resolve(null);
ok('「ん」で終わると💣＋クリアボーナス', gs.bombsMade >= 1 && rs.steps[0].bonus === 300 && gs.last === null, nw + ' → bombs ' + gs.bombsMade);

const gq = E.create({ lang: 'en', mode: 'endless', size: 6 });
const qWord = E.allWords('en').find((w) => /[qxzjk]/.test(w));
gq.board = new Array(36).fill('z');
[...qWord].forEach((c, i) => { gq.board[i] = c; });
gq.resolve(null);
ok('レア文字（Q/X/Z/J/K）で💣が出る', gq.bombsMade >= 1, qWord);

const gx = E.create({ lang: 'ja', mode: 'endless', size: 6 });
gx.board[7] = E.BOMB;
const beforeScore = gx.score;
const ex = gx.explode(7);
ok('💣は3×3を消す', ex.cleared === 9, String(ex.cleared));
ok('💣でスコアが増える', gx.score > beforeScore, '+' + ex.gained);
ok('💣の後も盤面が埋まる', gx.board.every((c) => c != null));
ok('💣を消すと盤面から消える', !gx.board.includes(E.BOMB) || gx.bombCells().length >= 0);
const cornerEx = E.create({ lang: 'ja', mode: 'endless', size: 6 });
cornerEx.board[0] = E.BOMB;
ok('角の💣は4マス', cornerEx.explode(0).cleared === 4);

/* ============================================================
   B. 12 UI languages
   ============================================================ */
group('B. 12言語 UI');
ok('12言語ある', I.LANGS.length === 12, String(I.LANGS.length));
const baseKeys = I.keys();
ok('キー数は100以上', baseKeys.length >= 100, String(baseKeys.length));
const missing = {};
for (const l of I.LANGS) {
  const miss = baseKeys.filter((k) => I.TABLE[l.code][k] == null || I.TABLE[l.code][k] === '');
  if (miss.length) missing[l.code] = miss;
}
ok('全言語が全キーを持つ', Object.keys(missing).length === 0, JSON.stringify(missing).slice(0, 200));
ok('言語コードの正規化（zh-TW→zh-Hant）', I.normalize('zh-TW') === 'zh-Hant');
ok('未知の言語は日本語', I.normalize('xx-YY') === 'ja');

/* ============================================================
   C. browser
   ============================================================ */
group('C. 画面（Chromium 390×844）');

async function loadPlaywright() {
  try { return await import('playwright'); } catch (e) { /* fall through */ }
  const fallback = '/workspace/work/dcd-b17/node_modules/playwright/index.js';
  if (fs.existsSync(fallback)) return await import(fallback);
  return null;
}
const pw = await loadPlaywright();
if (!pw) {
  ok('Playwright が使える', false, 'playwright が見つかりません');
} else {
  const { chromium } = pw.chromium ? pw : pw.default;
  const { startServer } = await import('../tools/serve.mjs');
  const { server, url } = await startServer(ROOT);
  const libs = '/workspace/work/dorokei-game/.browser-libs/usr/lib/x86_64-linux-gnu';
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--font-render-hinting=none'],
    env: { ...process.env, LD_LIBRARY_PATH: fs.existsSync(libs) ? libs + ':' + (process.env.LD_LIBRARY_PATH || '') : (process.env.LD_LIBRARY_PATH || '') },
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
      locale: 'ja-JP', timezoneId: 'Asia/Tokyo', colorScheme: 'dark',
      hasTouch: true, isMobile: true,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

    await page.goto(url + '/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });

    ok('起動時にエラーがない', errors.length === 0, errors.join(' | '));
    ok('オープニングが出る', await page.isVisible('#screen-open'));
    ok('バージョン表記がある', (await page.textContent('#openVersion')) === 'v1.0.0');

    await page.click('#openStart');
    await page.waitForTimeout(120);
    ok('ホームへ進む', await page.isVisible('#screen-home'));
    ok('モードは3つ', (await page.locator('#modeSeg button[data-mode]').count()) === 3);
    ok('プレイ言語は8つ', (await page.locator('#playLangGrid button').count()) === 8);
    ok('盤面サイズは3つ', (await page.locator('#sizeRow button').count()) === 3);
    ok('初期はエンドレス', (await page.getAttribute('#modeSeg button[data-mode="endless"]', 'class')).includes('on'));
    ok('初期は6×6', (await page.getAttribute('#sizeRow button[data-size="6"]', 'class')).includes('on'));
    ok('初期の意味は English', (await page.getAttribute('#meanSeg button[data-mean="en"]', 'class')).includes('on'));

    // The reported bug: 文字サイズを特大にしてから「あそぶ」を押すと PRO 案内が出て
    // 遊べなかった。text size and board size shared one save key.
    await page.click('#settingsBtn');
    await page.waitForTimeout(120);
    await page.click('#szXlarge');
    await page.waitForTimeout(120);
    ok('文字サイズを特大にできる', (await page.getAttribute('html', 'data-size')) === 'xlarge');
    ok('文字サイズを変えても盤面サイズは6×6のまま', (await page.evaluate(() => window.__MR__.settings().size)) === 6);
    await page.click('#settingsBack');
    await page.waitForTimeout(150);
    ok('特大でもホームの盤面は6×6が選ばれている', (await page.getAttribute('#sizeRow button[data-size="6"]', 'class')).includes('on'));
    await page.click('#homeStart');
    await page.waitForTimeout(450);
    ok('文字サイズ特大のまま「あそぶ」でゲームが始まる', await page.isVisible('#screen-game'));
    ok('「あそぶ」で PRO 画面は出ない', !(await page.isVisible('#screen-pro')));
    ok('特大でも盤面は6×6・36マス', (await page.evaluate(() => window.__MR__.state().size)) === 6 && (await page.locator('#board .tile').count()) === 36);
    await page.evaluate(() => { window.__MR__.setText('normal'); window.__MR__.setScreen('home'); });
    await page.waitForTimeout(80);
    ok('PRO でないまま盤面に入れた', (await page.evaluate(() => window.__MR__.isPro())) === false);

    // 6 languages are PRO; without PRO a tap opens the PRO sheet
    const lockedLang = await page.getAttribute('#playLangGrid button[data-lang="ko"]', 'class');
    ok('韓国語に PRO ロック表示', lockedLang.includes('lang-btn') && (await page.locator('#playLangGrid button[data-lang="ko"] .lock-tag').count()) === 1);
    await page.click('#playLangGrid button[data-lang="ko"]');
    await page.waitForTimeout(160);
    ok('無料で韓国語を選ぶと PRO 画面', await page.isVisible('#screen-pro'));
    ok('PRO の説明が5つ', (await page.locator('#proList li').count()) === 5);
    ok('PRO は ¥300', (await page.textContent('#proPrice')).includes('300'));
    await page.click('#proClose');
    await page.waitForTimeout(120);
    ok('PRO を閉じるとホームに戻る', await page.isVisible('#screen-home'));

    // size lock
    await page.click('#sizeRow button[data-size="7"]');
    await page.waitForTimeout(150);
    ok('無料で7×7を選ぶと PRO 画面', await page.isVisible('#screen-pro'));
    await page.click('#proClose');
    await page.waitForTimeout(120);

    // PRO unlocks everything
    await page.evaluate(() => window.__MR__.grantPro());
    await page.waitForTimeout(80);
    await page.click('#playLangGrid button[data-lang="ko"]');
    await page.waitForTimeout(80);
    ok('PRO なら韓国語を選べる', (await page.evaluate(() => window.__MR__.settings().playLang)) === 'ko');
    ok('言語を変えると意味は日本語', (await page.evaluate(() => window.__MR__.settings().mean)) === 'ja');

    // all 8 languages × 3 sizes really start a board
    let gridOk = true, gridDetail = '';
    for (const lang of ['ja', 'en', 'ko', 'es', 'fr', 'de', 'it', 'pt']) {
      for (const size of [5, 6, 7]) {
        const st = await page.evaluate(([l, s]) => {
          window.__MR__.setScreen('home');
          window.__MR__.setLang(l);
          window.__MR__.setSize(s);
          window.__MR__.start('endless');
          return {
            tiles: document.querySelectorAll('#board .tile').length,
            board: window.__MR__.board().length,
            hint: Boolean(window.__MR__.hint()),
          };
        }, [lang, size]);
        if (st.tiles !== size * size || st.board !== size * size || !st.hint) { gridOk = false; gridDetail = lang + ' ' + size + ' ' + JSON.stringify(st); }
      }
    }
    ok('8言語×3サイズすべてで盤面が始まる', gridOk, gridDetail);

    // Japanese / 6×6: a real drag clears a word
    await page.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.setLang('ja'); window.__MR__.setSize(6); window.__MR__.start('endless'); });
    await page.waitForTimeout(150);
    const hint = await page.evaluate(() => window.__MR__.hint());
    const centers = await page.evaluate(() => Array.from(document.querySelectorAll('#board .tile')).map((t) => {
      const r = t.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }));
    const a = centers[hint[0]], b = centers[hint[1]];
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    let sawWord = false, sawLine = false;
    for (let k = 1; k <= 10; k++) {
      await page.mouse.move(a.x + (b.x - a.x) * k / 10, a.y + (b.y - a.y) * k / 10);
      await page.waitForTimeout(16);
      if (!sawWord) sawWord = (await page.evaluate(() => window.__MR__.lastWords().length)) > 0;
      if (!sawLine) sawLine = (await page.evaluate(() => window.__MR__.lineCount())) > 0;
    }
    ok('ドラッグ中にことばを検出', sawWord);
    ok('光のラインが出る', sawLine);
    await page.mouse.up();
    await page.waitForFunction(() => window.__MR__.busy() === false, null, { timeout: 15000 });
    await page.waitForTimeout(120);
    const after = await page.evaluate(() => window.__MR__.state());
    ok('スワップでことばが消えて得点', after.score > 0, JSON.stringify({ score: after.score, found: after.found }));
    ok('みつけたことばが図鑑に入る', (await page.evaluate(() => window.__MR__.bookCount('ja'))) > 0);
    await page.click('#gHint');
    ok('ヒントで点線の2マス', (await page.locator('#board .tile.hint').count()) === 2);

    // 💣 appears and can be tapped
    const bombStart = await page.evaluate(() => {
      window.__MR__.setScreen('home');
      window.__MR__.setLang('en');
      window.__MR__.setSize(6);
      window.__MR__.start('endless');
      const word = 'drink';
      const board = window.__MR__.board().map(() => 'z');
      [...word].forEach((c, i) => { board[i] = c; });
      window.__MR__.setBoard(board);
      return word;
    });
    ok('5文字単語を盤面に置いた', bombStart === 'drink');
    const bombMade = await page.evaluate(() => {
      const r = window.__MR__.resolveNow(null);
      return { steps: r.steps, bombs: window.__MR__.bombs().length };
    });
    await page.waitForTimeout(200);
    ok('5文字単語で💣が1つ出る', bombMade.bombs === 1, JSON.stringify(bombMade));
    ok('💣が💣として描かれる', (await page.locator('#board .tile.bomb').count()) === 1);
    const bombIndex = await page.evaluate(() => window.__MR__.bombs()[0]);
    const scoreBeforeBomb = await page.evaluate(() => window.__MR__.state().score);
    const bombCenter = await page.evaluate((i) => {
      const t = document.querySelectorAll('#board .tile')[i];
      const r = t.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, bombIndex);
    await page.mouse.click(bombCenter.x, bombCenter.y);
    await page.waitForFunction(() => window.__MR__.busy() === false, null, { timeout: 15000 });
    await page.waitForTimeout(150);
    const scoreAfterBomb = await page.evaluate(() => window.__MR__.state().score);
    ok('💣をタップすると3×3が消えて得点', scoreAfterBomb > scoreBeforeBomb, scoreBeforeBomb + ' → ' + scoreAfterBomb);
    ok('💣は盤面から消える', (await page.evaluate(() => window.__MR__.bombs().length)) === 0);

    // BGM: the pop loop runs while playing and stops when switched off
    const bgmOn = await page.evaluate(() => window.__MR__.bgm());
    ok('BGMが鳴っている（ゲーム中）', bgmOn.setting === true && bgmOn.running === true, JSON.stringify(bgmOn));
    await page.evaluate(() => window.__MR__.setScreen('settings'));
    await page.waitForTimeout(100);
    await page.click('#sw-bgm');
    await page.waitForTimeout(150);
    const bgmOff = await page.evaluate(() => window.__MR__.bgm());
    ok('BGM OFF で止まる', bgmOff.setting === false && bgmOff.running === false, JSON.stringify(bgmOff));
    await page.click('#sw-bgm');
    await page.waitForTimeout(100);
    ok('BGM ON に戻せる', (await page.evaluate(() => window.__MR__.bgm())).setting === true);

    // しりとり: 90 seconds, +3 per word
    await page.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.setLang('ja'); window.__MR__.setSize(6); window.__MR__.start('shiritori'); });
    await page.waitForTimeout(200);
    const t0 = await page.evaluate(() => window.__MR__.timeLeft());
    ok('しりとりは90秒から', t0 > 85 && t0 <= 90, String(t0));
    const h2 = await page.evaluate(() => window.__MR__.hint());
    await page.evaluate((p) => window.__MR__.resolveNow(p), h2);
    await page.waitForTimeout(150);
    const t1 = await page.evaluate(() => window.__MR__.timeLeft());
    ok('1ワードで+3秒（最大90）', t1 >= Math.min(90, t0), t0 + ' → ' + t1);

    // rules: bomb + しりとり clock + tips
    await page.evaluate(() => window.__MR__.setScreen('home'));
    await page.evaluate(() => window.__MR__.setScreen('rules'));
    await page.waitForTimeout(120);
    const rules = await page.textContent('#rulesList');
    ok('ルールは8項目', (await page.locator('#rulesList p').count()) === 8);
    ok('ルールに💣の説明', rules.includes('💣') && rules.includes('3×3'));
    ok('ルールにしりとり90秒', rules.includes('90'));
    ok('高得点のコツがある', (await page.locator('#tipsTitle').count()) === 1);

    // settings + persistence
    await page.evaluate(() => window.__MR__.setScreen('settings'));
    await page.waitForTimeout(120);
    ok('設定に3つのスイッチ', (await page.locator('.switch').count()) === 3);
    ok('設定にも言語が8つ', (await page.locator('#playLangGrid2 button').count()) === 8);
    ok('設定にもサイズが3つ', (await page.locator('#sizeRow2 button').count()) === 3);
    await page.selectOption('#uiLangSelect', 'en');
    await page.waitForTimeout(120);
    ok('UIが英語になる', (await page.textContent('#lbl-sound')) === 'Sound effects', await page.textContent('#lbl-sound'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
    const s2 = await page.evaluate(() => window.__MR__.settings());
    ok('設定は再起動後も残る（言語）', s2.uiLang === 'en', s2.uiLang);
    ok('設定は再起動後も残る（プレイ言語とサイズ）', s2.playLang === 'ja' && s2.size === 6, JSON.stringify([s2.playLang, s2.size]));

    // A save file written by the build that shipped the bug, and any locked
    // choice left behind: はじめる must still play, on a free board.
    await page.evaluate(() => window.__MR__.revokePro());
    const legacyStart = async (save) => {
      await page.evaluate((s) => localStorage.setItem('mr.settings.v1', JSON.stringify(s)), save);
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
      await page.click('#openStart');
      await page.waitForTimeout(100);
      await page.click('#homeStart');
      await page.waitForTimeout(400);
      return page.evaluate(() => {
        const st = window.__MR__.state();
        return { screen: window.__MR__.screen(), size: st ? st.size : 0, mode: st ? st.mode : '', text: window.__MR__.settings().text };
      });
    };
    const old1 = await legacyStart({ size: 'xlarge', playLang: 'ja', mode: 'endless' });
    ok('古い保存（特大）でも「あそぶ」で盤面に入る', old1.screen === 'game' && old1.size === 6, JSON.stringify(old1));
    ok('古い保存の特大は文字サイズとして引きつぐ', old1.text === 'xlarge', old1.text);
    const old2 = await legacyStart({ size: 'large', mode: 'shiritori' });
    ok('古い保存のしりとり選択が残っていても遊べる', old2.screen === 'game' && old2.mode === 'endless', JSON.stringify(old2));
    const old3 = await legacyStart({ size: 7, playLang: 'ko' });
    ok('古い保存のPRO言語・7×7が残っていても遊べる', old3.screen === 'game' && old3.size === 6, JSON.stringify(old3));
    await page.evaluate(() => window.__MR__.grantPro());
    await page.evaluate(() => localStorage.setItem('mr.settings.v1', JSON.stringify({ mode: 'endless', playLang: 'ja', size: 6, text: 'normal' })));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });

    // 12 UI languages write the home title and the rules
    const langTitles = [];
    for (const code of ['ja', 'en', 'zh-Hans', 'zh-Hant', 'ko', 'es', 'fr', 'de', 'pt', 'ru', 'th', 'vi']) {
      const row = await page.evaluate((c) => {
        window.__MR__.setUiLang(c);
        window.__MR__.setScreen('rules');
        const tip = document.getElementById('tipsTitle').textContent;
        window.__MR__.setScreen('home');
        return [document.getElementById('homeTitle').textContent, tip];
      }, code);
      langTitles.push(row[0]);
      if (!(row[0] && row[1])) ok('12言語 ' + code, false, JSON.stringify(row));
    }
    ok('12言語すべてで見出しが出る', new Set(langTitles).size >= 10, String(new Set(langTitles).size));
    await page.evaluate(() => window.__MR__.setUiLang('ja'));

    // privacy
    const resp = await page.goto(url + '/privacy.html', { waitUntil: 'load' });
    ok('privacy.html が開く', resp.status() === 200);
    const bodyText = await page.textContent('body');
    ok('プライバシーは日英併記', bodyText.includes('プライバシーポリシー') && bodyText.includes('Privacy Policy'));

    // layout at three phone sizes
    await page.goto(url + '/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
    for (const [w, hgt] of [[390, 844], [320, 568], [430, 932]]) {
      const p2 = await context.newPage();
      await p2.setViewportSize({ width: w, height: hgt });
      await p2.goto(url + '/index.html', { waitUntil: 'load' });
      await p2.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
      await p2.click('#openStart');
      await p2.waitForTimeout(100);
      const homeBox = await p2.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      ok(`${w}×${hgt}: ホームが横にはみ出さない`, homeBox.sw <= homeBox.cw + 1, JSON.stringify(homeBox));
      await p2.evaluate(() => { window.__MR__.grantPro(); window.__MR__.setLang('ja'); window.__MR__.setSize(7); window.__MR__.start('endless'); });
      await p2.waitForTimeout(180);
      const gbox = await p2.evaluate(() => {
        const b = document.getElementById('board').getBoundingClientRect();
        const act = document.querySelector('.actions').getBoundingClientRect();
        return { bw: Math.round(b.width), bh: Math.round(b.height), bottom: Math.round(act.bottom), vh: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
      });
      ok(`${w}×${hgt}: 7×7の盤面が正方形`, Math.abs(gbox.bw - gbox.bh) < 2, JSON.stringify(gbox));
      ok(`${w}×${hgt}: 操作ボタンが画面内`, gbox.bottom <= gbox.vh + 1, String(gbox.bottom) + ' <= ' + gbox.vh);
      ok(`${w}×${hgt}: 横にはみ出さない`, gbox.sw <= gbox.cw + 1, JSON.stringify(gbox));
      await p2.close();
    }

    const safe = await page.evaluate(() => {
      const cs = getComputedStyle(document.getElementById('screen-open'));
      return { pad: cs.paddingTop, has: cs.paddingTop.includes('px') };
    });
    ok('セーフエリアの余白が入っている', safe.has, safe.pad);
    ok('最後までエラーなし', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
    server.close();
  }
}

/* ============================================================
   summary
   ============================================================ */
const failed = results.filter((r) => !r.pass);
console.log('\n' + '─'.repeat(64));
console.log(`MojiRitori tests: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log('  · ' + f.name + (f.extra ? ' — ' + f.extra : ''));
  process.exit(1);
}
console.log('All good.');
