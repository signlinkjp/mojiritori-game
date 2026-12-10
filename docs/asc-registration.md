# イングリッシュパズル / English Puzzle — App Store Connect 登録メモ

App Store Connect の API では「アプリの新規作成」と「アプリ内課金の作成」ができないため、
この2つだけは App Store Connect の画面で作る。以下はそのまま入力できる値。

## 1. 新規 App 登録（6項目）

| 項目 | 値 |
| --- | --- |
| プラットフォーム | iOS |
| 名前 | イングリッシュパズル |
| プライマリ言語 | 日本語 |
| バンドル ID | `jp.signlink.MojiRitori` |
| SKU | `MOJIRITORI001` |
| ユーザアクセス | フルアクセス |

- 価格: 無料（アプリ内課金で PRO ¥300）
- カテゴリ: ゲーム › パズル ／ 副カテゴリ: 教育
- 年齢制限: 4+
- 著作権: © 2026 Sign Link

英名（英語ストア用）: **English Puzzle**（名称重複の場合の新候補: `English Puzzle: Word Match`。旧 Word Chain は使用しない。名称空き状況・ASCの編集可能状態は未確認）

## 2. アプリ内課金（PRO）

| 項目 | 値 |
| --- | --- |
| タイプ | 非消耗型（Consumable ではない） |
| 参照名 | English Puzzle PRO |
| 製品 ID | `jp.signlink.MojiRitori.pro` |
| 表示名（日本語） | イングリッシュパズル PRO |
| 表示名（英語） | English Puzzle PRO |
| 価格 | ¥300（日本・基準地域 JPN）／ 米国 $1.99 目安 |
| ファミリー共有 | 可 |
| 内容 | ひらがな＋韓国語・スペイン語・フランス語・ドイツ語・イタリア語・ポルトガル語の7言語 / 盤面サイズ 5×5・6×6 / 図鑑フル＋ヒント無制限 |

説明（日本語）:
> ひらがな＋韓国語・西・仏・独・伊・葡の7言語、盤面サイズ 5×5・6×6、図鑑の全ことばとヒント無制限が使える買い切りのアップグレードです。無料では English・7×7 で遊べます。

説明（英語）:
> Unlock seven play languages (Hiragana, Korean, Spanish, French, German, Italian, Portuguese), the 5×5 and 6×6 boards, every word in the book and unlimited hints. One-time purchase. English on the 7×7 board is free.

**注意**: アプリ内課金は「アプリ」を作った後でないと作成できません。作成後、状態が
「提出準備完了」になると、アプリ内の PRO 画面に実際の価格（例 ¥300）が表示されます
（それまでは ¥300 の固定表示で、購入ボタンはストアからの応答を待ちます）。

## 3. すでに済んでいること（API で実施済み）

| もの | 値 |
| --- | --- |
| Bundle ID | `jp.signlink.MojiRitori`（ASC ID `5K5RA9T29Q`、In-App Purchase 有効） |
| 配布用証明書 | `Apple Distribution: Tomoaki Shimabukuro`（`9NQH4S4YRU`、2027-12-02 まで） |
| App Store プロファイル | `MojiRitori App Store`（UUID `b6f3cb12-6f52-4864-aeaa-d1bca22d81f3`、有効） |

プロファイルはワークフローが `.p8` から自動取得する（`tools/fetch-profile.mjs`）ので、
`IOS_PROVISION_PROFILE_BASE64` シークレットは無くても動く。

## 3-2. 2026-12-04 時点で完了していること

- Secrets 6件は登録済み（`IOS_PROVISION_PROFILE_BASE64` も入っている）。ワークフローは
  `.github/workflows/ios-testflight.yml` に配置済み。
- `upload=no` / `signing=manual` の検証ビルドが **success**（run 47158552014、IPA 4.2MB、
  署名は Apple Distribution + `MojiRitori App Store`、アップロードなし）。
- `npm test` は CI 上でも合格（エンジン + 12言語 + Playwright）。

## 4. GitHub Actions の Secrets（6件）

| Secret | 内容 |
| --- | --- |
| `APPLE_TEAM_ID` | `TGBNH8WJV6` |
| `APP_STORE_CONNECT_API_KEY_ID` | `A3HP7J8LCK` |
| `APP_STORE_CONNECT_API_ISSUER_ID` | `a88c4a38-fcf8-44b6-afe8-0719ff0a8b2b` |
| `APP_STORE_CONNECT_API_KEY_P8_BASE64` | `base64 -w0 AuthKey_A3HP7J8LCK.p8` |
| `IOS_DIST_CERT_P12_BASE64` | `base64 -w0 distribution.p12`（Apple Distribution） |
| `IOS_DIST_CERT_PASSWORD` | その .p12 のパスワード |

Mac がある場合の base64 化:

```sh
base64 -i AuthKey_A3HP7J8LCK.p8 | tr -d '\n'
base64 -i distribution.p12 | tr -d '\n'
```

## 5. 検証ビルド（TestFlight に送らない）

Actions →「MojiRitori iOS TestFlight」→ Run workflow

- `signing`: manual
- `build_number`: 空（run number + 100）
- `upload`: **no**

成功すると IPA が Artifact `mojiritori-ipa` に残る（14日）。`upload: yes` にすれば
そのまま TestFlight に載る。

## No.001-C3 次回更新案（未提出）

日本語サブタイトル: 英単語を作って爽快連鎖

英語サブタイトル: Make Words, Match & Cascade

7×7専用化に伴うPRO説明の変更は既存購入者対応の確認後に実施する。旧説明は履歴として上に残す。次回更新の詳細は [C3開発メモ](en-expansion-phase-c3.md) を参照。Bundle ID、SKU、製品ID、既存レコードは維持する。
