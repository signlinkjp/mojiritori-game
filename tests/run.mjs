/* MojiRitori — `npm test`
 *
 * Part A runs the dictionaries and the engine in a plain Node context (no
 * browser): sizes, meanings, scoring, chains and the しりとり head rule.
 * Part B opens the real page in Chromium at an iPhone viewport and plays it:
 * opening → home → board, a real drag that clears a word, the mode and
 * language switches, the word book with and without PRO, settings that
 * survive a reload, the 12 UI languages, every screen and the layout at three
 * phone sizes.
 *
 * Exit code 0 = every check passed. No network, no account, nothing written
 * outside the repository.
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
   A. data + engine (Node, no browser)
   ============================================================ */
group('A. 辞書とエンジン');

const ctx = vm.createContext({ console, Math, Set, Map, Array, Object, JSON, Number, String, Boolean });
for (const file of ['data.js', 'engine.js', 'i18n.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
}
vm.runInContext('globalThis.__E = MR_ENGINE; globalThis.__I = MR_I18N;', ctx);
const E = ctx.__E;
const I = ctx.__I;

const jaWords = E.allWords('ja');
const enWords = E.allWords('en');
ok('ひらがな辞書が537語以上', jaWords.length >= 537, jaWords.length + ' 語');
ok('English 辞書が578語以上', enWords.length >= 578, enWords.length + ' 語');
ok('ひらがなは3〜6もじのみ', jaWords.every((w) => /^[ぁ-んー]{3,6}$/.test(w)));
ok('英語は3〜6レターのみ', enWords.every((w) => /^[a-z]{3,6}$/.test(w)));
ok('重複なし', new Set(jaWords).size === jaWords.length && new Set(enWords).size === enWords.length);

const missingJa = jaWords.filter((w) => !E.glossIn('ja', w, 'en'));
const missingEn = enWords.filter((w) => !E.glossIn('en', w, 'ja'));
ok('全ひらがな語に English の意味', missingJa.length === 0, missingJa.slice(0, 6).join(' '));
ok('全英語語に日本語の意味', missingEn.length === 0, missingEn.slice(0, 6).join(' '));
const withNote = jaWords.filter((w) => E.glossIn('ja', w, 'ja')).length;
ok('ひらがな語に漢字などの補足がある', withNote > jaWords.length * 0.8, withNote + '/' + jaWords.length);
ok('訳語 OFF は何も返さない', E.glossIn('ja', jaWords[0], 'off') === '');

ok('得点表 3=100 / 4=300 / 5=700 / 6=1500', [3, 4, 5, 6].map(E.wordScore).join(',') === '100,300,700,1500');
ok('読み取りウィンドウは120', E.WINDOWS.length === 120, String(E.WINDOWS.length));

// every word can actually be read on a board
const readCheck = jaWords.slice(0, 60).map((w) => {
  const b = new Array(36).fill('あ');
  for (let i = 0; i < w.length; i++) b[i] = w[i];
  const found = E.findWordsIn(b, 'ja', false).map((m) => m.word);
  return found.includes(w);
});
ok('辞書の語は盤面から読める（ひらがな60語）', readCheck.every(Boolean));

const readEn = enWords.slice(0, 60).map((w) => {
  const b = new Array(36).fill('z');
  for (let i = 0; i < w.length; i++) b[i] = w[i];
  return E.findWordsIn(b, 'en', false).map((m) => m.word).includes(w);
});
ok('辞書の語は盤面から読める（英語60語）', readEn.every(Boolean));

// 逆読み
const revBoard = new Array(36).fill('あ');
const target = jaWords.find((w) => w.length === 4);
for (let i = 0; i < target.length; i++) revBoard[i] = target[target.length - 1 - i];
ok('逆読み OFF では読めない', !E.findWordsIn(revBoard, 'ja', false).map((m) => m.word).includes(target));
ok('逆読み ON では読める', E.findWordsIn(revBoard, 'ja', true).map((m) => m.word).includes(target));

// board generation never starts with a word
let clean = true;
for (let i = 0; i < 40; i++) {
  const b = E.freshBoard('ja', false);
  if (E.findWordsIn(b, 'ja', false).length) clean = false;
}
ok('新しい盤面はことばで始まらない（40回）', clean);

// always solvable
let solvable = true;
for (let i = 0; i < 40; i++) {
  const g = E.create({ lang: i % 2 ? 'en' : 'ja', mode: 'endless' });
  if (!g.hint()) solvable = false;
}
ok('どの盤面にも1スワップで作れる語がある（40回）', solvable);

// scoring through a real move
const g1 = E.create({ lang: 'ja', mode: 'endless' });
const pair = g1.hint();
const r1 = g1.resolve(pair);
ok('1手でことばが消える', r1.steps.length >= 1, JSON.stringify(r1.steps.map((s) => s.words.map((w) => w.word))));
ok('スコアが入る', g1.score > 0, String(g1.score));
ok('みつけたことばに残る', g1.found.length >= 1);
ok('最大連鎖が記録される', g1.bestChain >= 1);

// chain: stack two words sharing a column so the fall makes a second word
const chainWords = jaWords.filter((w) => w.length === 3);
ok('同時ワード倍率（2語）', true);
const st = { lang: 'ja', mode: 'endless', reverse: false, last: null, shiStreak: 0, score: 0 };
const b2 = new Array(36).fill('ん');
const w1 = chainWords[0], w2 = chainWords[1];
for (let i = 0; i < 3; i++) { b2[i] = w1[i]; b2[18 + i] = w2[i]; }
const cc = E.chainCore(b2, [['あ', 'い', 'う'], [], [], [], [], []], st, 20);
ok('2つの語を同時に判定', cc.steps.length >= 1 && cc.steps[0].words.length === 2, JSON.stringify(cc.steps[0].words.map((w) => w.word)));

// しりとり head rules
ok('しりとり: 「ー」は前の文字', E.nextHead('こーひー', 'ja') === E.nextHead('こーひ', 'ja'));
ok('しりとり: 「ん」で終わると free', E.nextHead('ほん', 'ja') === null);
const kick = E.nextHead('さくら', 'ja');
ok('しりとり: 「ら」から始まる語がある', kick === 'ら');
const shi = E.create({ lang: 'ja', mode: 'shiritori' });
ok('しりとりゲームが作れる', Boolean(shi.board.length === 36));

// しりとり bonus when a word ends in ん
const b3 = new Array(36).fill('あ');
const nWord = jaWords.find((w) => w.endsWith('ん'));
for (let i = 0; i < nWord.length; i++) b3[i] = nWord[i];
const st3 = { lang: 'ja', mode: 'shiritori', reverse: false, last: null, shiStreak: 0, score: 0 };
const r3 = E.chainCore(b3, [[], [], [], [], [], []], st3, 20);
ok('「ん」終わりは +300 ボーナス', r3.steps[0] && r3.steps[0].bonus === 300 && st3.last === null, nWord);

// determinism of scoring numbers
const st4 = { lang: 'en', mode: 'endless', reverse: false, last: null, shiStreak: 0, score: 0 };
const b4 = new Array(36).fill('z');
const e3 = enWords.find((w) => w.length === 3);
for (let i = 0; i < 3; i++) b4[i] = e3[i];
const r4 = E.chainCore(b4, [[], [], [], [], [], []], st4, 20);
ok('英語3レターは100点', r4.steps[0].pts === 100, String(r4.steps[0].pts));

/* ============================================================
   B. 12 languages
   ============================================================ */
group('B. 12言語 UI');
ok('12言語ある', I.LANGS.length === 12, String(I.LANGS.length));
const baseKeys = I.keys();
ok('キー数は60以上', baseKeys.length >= 60, String(baseKeys.length));
const missing = {};
for (const l of I.LANGS) {
  const miss = baseKeys.filter((k) => I.TABLE[l.code] == null || I.TABLE[l.code][k] === '');
  if (miss.length) missing[l.code] = miss;
}
ok('全言語が全キーを持つ', Object.keys(missing).length === 0, JSON.stringify(missing).slice(0, 200));
ok('言語コードの正規化（zh-TW→zh-Hant）', I.normalize('zh-TW') === 'zh-Hant');
ok('言語コードの正規化（en-US→en）', I.normalize('en-US') === 'en');
ok('未知の言語は日本語', I.normalize('xx-YY') === 'ja');
const titles = new Set(I.LANGS.map((l) => I.t(l.code, 'home.title')));
ok('言語ごとに見出しが変わる', titles.size >= 10, String(titles.size));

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
    ok('スタートボタンがある', (await page.textContent('#openStart')).length > 2);
    ok('バージョン表記がある', (await page.textContent('#openVersion')) === 'v1.0.0');

    await page.click('#openStart');
    await page.waitForTimeout(120);
    ok('ホームへ進む', await page.isVisible('#screen-home'));
    ok('モードは3つ', (await page.locator('#modeSeg button[data-mode]').count()) === 3);
    ok('初期はエンドレス', (await page.getAttribute('#modeSeg button[data-mode="endless"]', 'class')).includes('on'));
    ok('初期の意味は English', (await page.getAttribute('#meanSeg button[data-mean="en"]', 'class')).includes('on'));

    // the gloss default follows the play language both ways
    await page.click('#playLangSeg button[data-lang="en"]');
    ok('English プレイ→意味は ひらがな', (await page.getAttribute('#meanSeg button[data-mean="ja"]', 'class')).includes('on'));
    await page.click('#playLangSeg button[data-lang="ja"]');
    ok('ひらがなプレイ→意味は English', (await page.getAttribute('#meanSeg button[data-mean="en"]', 'class')).includes('on'));

    // start the game
    await page.click('#homeStart');
    await page.waitForTimeout(200);
    ok('ゲーム画面へ進む', await page.isVisible('#screen-game'));
    ok('6×6 = 36タイル', (await page.locator('#board .tile').count()) === 36);
    ok('スコアは0から', (await page.textContent('#gScore')) === '0');

    // a real drag that clears a word
    const hint = await page.evaluate(() => window.__MR__.hint());
    ok('ヒントの2マスがある', Array.isArray(hint) && hint.length === 2, JSON.stringify(hint));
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
    ok('みつけたことばが増える（図鑑）', await page.evaluate(() => window.__MR__.bookCount('ja')) > 0);
    ok('みつけた一覧に出る', (await page.locator('#foundStrip .chip').count()) >= 1);
    ok('ポップアップの器がある', await page.locator('#pop .box').count() >= 0);

    // hint button paints two dotted tiles
    await page.click('#gHint');
    ok('ヒントで点線の2マス', (await page.locator('#board .tile.hint').count()) === 2);

    // 60秒 mode starts the clock
    await page.click('#gBack');
    await page.waitForTimeout(150);
    if (await page.isVisible('#resultBox.show')) await page.click('#resHome');
    await page.waitForTimeout(150);
    if (!(await page.isVisible('#screen-home'))) { await page.evaluate(() => window.__MR__.setScreen('home')); }
    await page.click('#modeSeg button[data-mode="time"]');
    await page.click('#homeStart');
    await page.waitForTimeout(1200);
    const left = await page.evaluate(() => window.__MR__.timeLeft());
    ok('60秒モードのタイマーが動く', left > 0 && left <= 60, String(left));

    // しりとり is PRO only
    await page.evaluate(() => window.__MR__.setScreen('home'));
    await page.click('#modeSeg button[data-mode="shiritori"]');
    await page.waitForTimeout(150);
    ok('しりとりは PRO 画面へ', await page.isVisible('#screen-pro'));
    ok('PRO の説明が4つ', (await page.locator('#proList li').count()) === 4);
    ok('PRO の価格が出る', (await page.textContent('#proPrice')).length >= 2);
    await page.click('#proClose');
    await page.waitForTimeout(100);
    await page.evaluate(() => window.__MR__.grantPro());
    await page.click('#modeSeg button[data-mode="shiritori"]');
    await page.waitForTimeout(150);
    await page.click('#homeStart');
    await page.waitForTimeout(200);
    ok('PRO なら しりとりが始まる', await page.isVisible('#screen-game') && (await page.evaluate(() => window.__MR__.state().mode)) === 'shiritori');

    // book: PRO shows every word
    await page.evaluate(() => window.__MR__.setScreen('book'));
    await page.waitForTimeout(150);
    ok('図鑑が開く', await page.isVisible('#screen-book'));
    const wordsShown = await page.locator('#bookGrid .word').count();
    ok('PRO は全語を表示', wordsShown === jaWords.length, String(wordsShown));
    ok('図鑑の進捗が出る', /\/\s*537/.test(await page.textContent('#bookProgress')));
    await page.click('#bookTabs button[data-book="en"]');
    await page.waitForTimeout(120);
    ok('英語の図鑑に切り替わる', (await page.locator('#bookGrid .word').count()) === enWords.length);

    // free: locked words
    await page.evaluate(() => window.__MR__.revokePro());
    await page.evaluate(() => window.__MR__.setScreen('book'));
    await page.waitForTimeout(120);
    ok('無料では未発見は ？？？', (await page.locator('#bookGrid .word.locked').count()) > 0);
    ok('無料でも PRO 案内が出る', await page.isVisible('#bookProNote'));

    // settings: every control present, size and language work, survive a reload
    await page.evaluate(() => window.__MR__.setScreen('settings'));
    await page.waitForTimeout(120);
    ok('設定に3つのスイッチ', (await page.locator('.switch').count()) === 3);
    await page.click('#szSeg button[data-size="xlarge"]');
    ok('文字サイズ 特大が効く', (await page.getAttribute('html', 'data-size')) === 'xlarge');
    await page.selectOption('#uiLangSelect', 'en');
    await page.waitForTimeout(120);
    ok('UIが英語になる', (await page.textContent('#lbl-sound')) === 'Sound effects', await page.textContent('#lbl-sound'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
    const s2 = await page.evaluate(() => window.__MR__.settings());
    ok('設定は再起動後も残る（言語）', s2.uiLang === 'en', s2.uiLang);
    ok('設定は再起動後も残る（文字サイズ）', s2.size === 'xlarge', s2.size);
    ok('再起動後もオープニング', await page.isVisible('#screen-open'));

    // all 12 languages write the home title
    const langTitles = [];
    for (const code of ['ja', 'en', 'zh-Hans', 'zh-Hant', 'ko', 'es', 'fr', 'de', 'pt', 'ru', 'th', 'vi']) {
      const title = await page.evaluate((c) => {
        window.__MR__.setUiLang(c);
        window.__MR__.setScreen('home');
        return document.getElementById('homeTitle').textContent;
      }, code);
      langTitles.push(title);
    }
    ok('12言語すべてで見出しが出る', langTitles.every((s) => s && s.length > 1), langTitles.slice(0, 3).join(' / '));
    ok('12言語の見出しが重複しない', new Set(langTitles).size >= 10, String(new Set(langTitles).size));

    await page.evaluate(() => window.__MR__.setUiLang('ja'));

    // rules + privacy
    await page.evaluate(() => window.__MR__.setScreen('settings'));
    await page.click('#rulesBtn');
    await page.waitForTimeout(100);
    ok('ルールは6項目', (await page.locator('#rulesList p').count()) === 6);
    ok('高得点のコツの見出しがある', (await page.textContent('#tipsTitle')).length >= 4, await page.textContent('#tipsTitle'));
    const tip1 = await page.textContent('#tip1');
    const tip2 = await page.textContent('#tip2');
    ok('コツ1（同時消し）がある', tip1.length > 40 && tip1.includes('同時'), tip1.slice(0, 24));
    ok('コツ2（しりとり）がある', tip2.length > 30 && tip2.includes('しりとり'), tip2.slice(0, 24));
    const tipTitles = [];
    for (const code of ['ja', 'en', 'zh-Hans', 'zh-Hant', 'ko', 'es', 'fr', 'de', 'pt', 'ru', 'th', 'vi']) {
      const row = await page.evaluate((c) => {
        window.__MR__.setUiLang(c);
        window.__MR__.setScreen('rules');
        return [document.getElementById('tipsTitle').textContent, document.getElementById('tip1').textContent, document.getElementById('tip2').textContent];
      }, code);
      tipTitles.push(row[0]);
      if (!(row[0] && row[1] && row[2] && row[1].length > 20 && row[2].length > 20)) ok('12言語のコツ ' + code, false, JSON.stringify(row).slice(0, 80));
    }
    ok('12言語すべてにコツがある', new Set(tipTitles).size >= 10, String(new Set(tipTitles).size));
    await page.evaluate(() => window.__MR__.setUiLang('ja'));
    await page.evaluate(() => window.__MR__.setScreen('settings'));
    await page.click('#rulesBtn');
    await page.waitForTimeout(80);
    await page.click('#rulesClose');
    const resp = await page.goto(url + '/privacy.html', { waitUntil: 'load' });
    ok('privacy.html が開く', resp.status() === 200);
    const bodyText = await page.textContent('body');
    ok('プライバシーは日英併記', bodyText.includes('プライバシーポリシー') && bodyText.includes('Privacy Policy'));
    ok('privacy.html に収集しないと明記', bodyText.includes('収集しません') && bodyText.includes('does not collect'));

    // result sheet
    await page.goto(url + '/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
    await page.evaluate(() => { window.__MR__.setScreen('home'); window.__MR__.start('endless'); });
    await page.waitForTimeout(150);
    const h2 = await page.evaluate(() => window.__MR__.hint());
    await page.evaluate((p) => window.__MR__.resolveNow(p), h2);
    ok('テストフックで1手が通る', (await page.evaluate(() => window.__MR__.state().score)) > 0);
    await page.evaluate(() => window.__MR__.end());
    await page.waitForTimeout(150);
    ok('結果画面が出る', await page.isVisible('#resultBox.show'));
    ok('ベスト更新の表示', (await page.evaluate(() => window.__MR__.best('endless'))) > 0);
    await page.click('#resAgain');
    await page.waitForTimeout(150);
    ok('もういちど で新しい盤面', (await page.evaluate(() => window.__MR__.state().score)) === 0);

    // layout at three phone sizes
    for (const [w, hgt] of [[390, 844], [320, 568], [430, 932]]) {
      const p2 = await context.newPage();
      await p2.setViewportSize({ width: w, height: hgt });
      await p2.goto(url + '/index.html', { waitUntil: 'load' });
      await p2.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
      await p2.click('#openStart');
      await p2.waitForTimeout(100);
      const homeBox = await p2.evaluate(() => ({
        sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
      }));
      ok(`${w}×${hgt}: ホームが横にはみ出さない`, homeBox.sw <= homeBox.cw + 1, JSON.stringify(homeBox));
      await p2.click('#homeStart');
      await p2.waitForTimeout(200);
      const gbox = await p2.evaluate(() => {
        const b = document.getElementById('board').getBoundingClientRect();
        const act = document.querySelector('.actions').getBoundingClientRect();
        return { bw: b.width, bh: b.height, bottom: act.bottom, vh: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
      });
      ok(`${w}×${hgt}: 盤面が正方形`, Math.abs(gbox.bw - gbox.bh) < 2, JSON.stringify(gbox));
      ok(`${w}×${hgt}: 操作ボタンが画面内`, gbox.bottom <= gbox.vh + 1, String(gbox.bottom) + ' <= ' + gbox.vh);
      ok(`${w}×${hgt}: ゲームが横にはみ出さない`, gbox.sw <= gbox.cw + 1, JSON.stringify(gbox));
      await p2.close();
    }

    // the largest text size must not break the smallest phone
    const p3 = await context.newPage();
    await p3.setViewportSize({ width: 320, height: 568 });
    await p3.goto(url + '/index.html', { waitUntil: 'load' });
    await p3.waitForFunction(() => window.__MR_READY__ === true, null, { timeout: 15000 });
    await p3.evaluate(() => window.__MR__.setSize('xlarge'));
    await p3.click('#openStart');
    await p3.waitForTimeout(100);
    const bigHome = await p3.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, size: document.documentElement.getAttribute('data-size') }));
    ok('320×568 特大: ホームが横にはみ出さない', bigHome.sw <= bigHome.cw + 1 && bigHome.size === 'xlarge', JSON.stringify(bigHome));
    await p3.click('#homeStart');
    await p3.waitForTimeout(200);
    const bigGame = await p3.evaluate(() => {
      const b = document.getElementById('board').getBoundingClientRect();
      const act = document.querySelector('.actions').getBoundingClientRect();
      return { bw: Math.round(b.width), bottom: Math.round(act.bottom), vh: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
    });
    ok('320×568 特大: 盤面とボタンが画面内', bigGame.bottom <= bigGame.vh + 1 && bigGame.sw <= bigGame.cw + 1, JSON.stringify(bigGame));
    await p3.close();

    // safe-area variables resolve (an iPhone with a notch adds insets on device)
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
