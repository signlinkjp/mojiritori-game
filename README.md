# MojiRitori（もじりとり）

6×6 の文字盤をドラッグして **ひらがな / English** のことばをつくるパズル。
ことばが消えると上からタイルが落ちてきて連鎖する — ペントミノパズルの「入れかえ→消える→落ちる→連鎖」の気持ちよさを、言葉さがしに置きかえたゲームです。

- Bundle ID: `jp.signlink.MojiRitori` ／ アプリ内表示名: **MojiRitori**
- 日本語ストア表記（予定）: もじりとり - MojiRitori
- PRO（買い切り）: `jp.signlink.MojiRitori.pro` ¥300 — StoreKit 2 の非消耗型
- バージョン: 1.0.0 ／ Capacitor 8 ／ iOS 15 以上

## 遊びかた

| 操作 | 内容 |
| --- | --- |
| ドラッグ | 文字タイルが通過したマスと入れかわる |
| 消える | よこ（左→右）か たて（上→下）に **3もじ以上** ならんだ言葉。逆読み ON なら右→左・下→上も |
| 連鎖 | 消えた所に上からタイルが落ちて `2 CHAIN!!` `3 CHAIN!!` |
| 得点 | 3もじ=100 / 4もじ=300 / 5もじ=700 / 6もじ=1500。同時ワード・連鎖で倍率アップ |

**モード**: エンドレス / 60秒タイムアタック / しりとり連鎖（PRO）
**盤面**: 5×5 サクッと（PRO） / 6×6 標準 / 7×7 じっくり（PRO）
**プレイ言語**: ひらがな・English（無料）＋ 한국어・Español・Français・Deutsch・Italiano・Português（PRO）

## 💣 ボム

しりとりで **「ん」で終わる言葉**、**5もじ以上の言葉**、**Q X Z J K などのレア文字を含む言葉**を作ると、盤面に 💣 が1つ出ます。💣 をタップ（またはスワップ）すると **周囲3×3マスが爆発**して消え、上から文字が落ちて **落ちコン連鎖** します。しりとりは **90秒スタート＋1ワードごとに+3秒（最大90秒）**。

**しりとり**: 直前の言葉のさいごの文字から始めると ×1.5 → ×2.0 → …。
「ん」で終わると **クリアボーナス +300** と次のフリー。「ー」は前の文字でつなぎます。

## 設定（標準装備）

- **オープニング**（ロゴの光のライン演出）
- **効果音 / BGM / バイブ**: それぞれ ON/OFF（BGM と効果音は WebAudio で生成、音源ファイルなし）
- **文字サイズ**: 標準 / 大 / 特大。iPhone の「文字サイズ」設定も `NativeShell.textScale` で読み取り、大きい方に合わせます
- **表示言語（UI）**: 日本語・English・简体中文・繁體中文・한국어・Español・Français・Deutsch・Português・Русский・ไทย・Tiếng Việt の **12言語**
- **効果音/BGM**: BGM は WebAudio 合成のポップなループ（128 BPM・メロディ＋ベース＋軽いリズム）。音量は効果音より下げてあり、OFF も設定から
- **プレイ言語**（ひらがな / English）と **意味の訳語**（日本語 / English / なし）は独立。初期値は ひらがな→English、English→日本語
- **みつけたことば図鑑**: 見つけた語がたまる（無料）。PRO で全語＋意味を解放
- **ルール・遊び方 / プライバシーポリシー**（`privacy.html`、日英併記）
- **高得点のコツ**（ルール画面・12言語）: 指を離すまで消えないので交差マスや長いことばの最後の1文字で同時消しを狙う／しりとりは次の頭文字を残して最後にはめ込む
- **MojiRitori PRO（¥300 買い切り）**: しりとりモード／6言語プレイ（韓国語・西・仏・独・伊・葡）／盤面サイズ 5×5・7×7／図鑑フル＋ヒント無制限。無料は 6×6・ひらがな＆English・エンドレス＆60秒・基本図鑑

## ファイル構成

```
index.html            画面の骨格（すべてのスクリーン）
style.css             見た目（セーフエリア・文字サイズ・4色タイル）
data.js               辞書と訳語（ひらがな 537語 / English 578語、全語に意味）
engine.js             ゲームエンジン（DOM なし・テストから直接使える）
i18n.js               12言語の UI テキスト
pro.js                PRO 購入ブリッジ（StoreKit 2 / プレビュー時はローカル解放）
app.js                画面・設定・音・図鑑・PRO の組み立て
privacy.html          プライバシーポリシー（日英）
manifest.webmanifest  PWA 用
icon-1024.png ほか     アイコン（`downloads/mojiritori-icon-3.png` から生成）
assets/icon/          アイコンの元とスプラッシュ（iOS のアセットカタログ用）
ios/                  Capacitor の Xcode プロジェクト（署名は CI）
tools/make-data.mjs   辞書データの生成
tools/make-www.mjs    www/ の組み立て
tools/serve.mjs       ローカル確認用サーバー
tests/run.mjs         `npm test`（エンジン＋12言語＋Playwright の実機相当チェック）
docs/ios-testflight.yml  TestFlight ワークフロー（.github/workflows と同一）
```

## 開発

```sh
npm install
npm run www      # www/ を作る
npm test         # 161項目（Node + Chromium 390×844）
npm run ios:sync # www/ を作って ios/ へ同期
npm run serve    # http://127.0.0.1:8080 で遊ぶ
```

## TestFlight（手動のみ）

GitHub の Actions →「MojiRitori iOS TestFlight」→ Run workflow。
`upload: no` で IPA を作るだけ（TestFlight には送らない）、`upload: yes` で TestFlight へ。
必要な Secrets は `docs/ios-testflight.yml` の先頭にまとめてあります（7件）。

署名は `signing=manual`（Apple Distribution の .p12 + App Store プロファイル）。このチームは開発証明書が上限のため、自動署名は使っていません。

## 辞書の安全基準（Age 4+）

血・死・武器・戦争・性に関する語は全8言語で除外しています（`tools/make-data.mjs` の SAFETY 表）。`npm test` が各言語で禁止語が入っていないことを確認します。

## 辞書と訳語

- ひらがな **588語**／ English **640語**／ 한국어 **406語**／ Español **443語**／ Français **421語**／ Deutsch **425語**／ Italiano **405語**／ Português **425語**（すべて3〜6文字）
- 歴史上の人物・神話・昔話の名前（存命人物・著作権キャラは含めない）を各言語に20語以上
- 訳語は全語に 日本語・English・補足 を用意（ひらがな語は漢字、英語語はやさしい英語、他言語はカテゴリ名）
- 補充タイルは辞書の文字出現頻度で重み付け。一部は「言葉が完成する文字」にして落ちコンを起こしやすくしています
- 1スワップで作れる言葉が無い盤面は、自動で作れる形に調整（詰み防止）

## プライバシー

個人情報・位置情報・連絡先を一切収集しません。記録は端末内（localStorage）だけに保存され、アプリを消すと消えます。詳細は `privacy.html`。

© 2026 Sign Link
