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

**しりとり**: 直前の言葉のさいごの文字から始めると ×1.5 → ×2.0 → …。
「ん」で終わると **クリアボーナス +300** と次のフリー。「ー」は前の文字でつなぎます。

## 設定（標準装備）

- **オープニング**（ロゴの光のライン演出）
- **効果音 / BGM / バイブ**: それぞれ ON/OFF（BGM と効果音は WebAudio で生成、音源ファイルなし）
- **文字サイズ**: 標準 / 大 / 特大。iPhone の「文字サイズ」設定も `NativeShell.textScale` で読み取り、大きい方に合わせます
- **表示言語（UI）**: 日本語・English・简体中文・繁體中文・한국어・Español・Français・Deutsch・Português・Русский・ไทย・Tiếng Việt の **12言語**
- **プレイ言語**（ひらがな / English）と **意味の訳語**（日本語 / English / なし）は独立。初期値は ひらがな→English、English→日本語
- **みつけたことば図鑑**: 見つけた語がたまる（無料）。PRO で全語＋意味を解放
- **ルール・遊び方 / プライバシーポリシー**（`privacy.html`、日英併記）
- **高得点のコツ**（ルール画面・12言語）: 指を離すまで消えないので交差マスや長いことばの最後の1文字で同時消しを狙う／しりとりは次の頭文字を残して最後にはめ込む
- **MojiRitori PRO**: しりとりモード・図鑑全解放・ヒント無制限（買い切り）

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
npm test         # 104項目（Node + Chromium 390×844）
npm run ios:sync # www/ を作って ios/ へ同期
npm run serve    # http://127.0.0.1:8080 で遊ぶ
```

## TestFlight（手動のみ）

GitHub の Actions →「MojiRitori iOS TestFlight」→ Run workflow。
`upload: no` で IPA を作るだけ（TestFlight には送らない）、`upload: yes` で TestFlight へ。
必要な Secrets は `docs/ios-testflight.yml` の先頭にまとめてあります（7件）。

署名は `signing=manual`（Apple Distribution の .p12 + App Store プロファイル）。このチームは開発証明書が上限のため、自動署名は使っていません。

## 辞書と訳語

- ひらがな **537語**（3〜6もじ）／ English **578語**（3〜6レター）
- 訳語は全語に用意（ひらがな語には漢字などの補足つき）
- 補充タイルは辞書の文字出現頻度で重み付け。一部は「言葉が完成する文字」にして落ちコンを起こしやすくしています
- 1スワップで作れる言葉が無い盤面は、自動で作れる形に調整（詰み防止）

## プライバシー

個人情報・位置情報・連絡先を一切収集しません。記録は端末内（localStorage）だけに保存され、アプリを消すと消えます。詳細は `privacy.html`。

© 2026 Sign Link
