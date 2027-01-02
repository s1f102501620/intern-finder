# DESIGN — intern-finder

## 目的
インターン情報（企業名・職種・締切・応募状況・URL・メモ）を登録・検索し、締切が近い順に並べて管理する。
同じ仕組みで **本選考・説明会/イベント・資格試験** などにも流用できるよう、「何を管理するか」を設定ファイルに分離する。

## 方針
- vanilla HTML / CSS / JavaScript（フレームワーク・ビルドなし）。GitHub Pages でそのまま公開できる。
- `index.html` をダブルクリック（file://）でも動くよう、ES Modules は使わず `<script>` を順に読み込む。
- データはブラウザの localStorage に保存（サーバーなし）。
- スマホ（360〜430px）を最初から想定したレイアウト。

## ファイル構成と責務
| ファイル | 役割 | 用途を変えるとき |
|---|---|---|
| `config.js` | 設定の型（`AppConfig`）と、プリセットの登録 `registerPreset`・選択 `resolvePreset` | 基本は触らない |
| `configs/*.js` | 用途ごとの項目定義（intern / job / event） | **用途を足す・変えるときはここ** |
| `select-preset.js` | 今回の用途を決めて `APP_CONFIG` を作る | 触らない |
| `storage.js` | localStorage の読み書き `RecordStorage`、id 生成 | 変更不要 |
| `app.js` | 検索・絞り込み・並べ替え、描画、入力フォーム、操作 | 変更不要 |
| `style.css` | 見た目（色・余白は `:root` の変数で一元管理） | 色を変えたいときだけ |

## データ構造
```js
// localStorage[APP_CONFIG.storageKey] に配列で保存
{
  id: "uuid",          // 自動
  createdAt: 1734400000000, updatedAt: 1734400000000, // 自動（ミリ秒）
  // ↓ APP_CONFIG.fields の key ごとの値（すべて文字列）
  company: "株式会社サンプル", role: "Webエンジニア", deadline: "2026-12-20",
  status: "応募予定", url: "https://...", memo: "..."
}
```
- `field.key` は保存データのキーなので、運用開始後は変更しない（変えるならデータ移行処理を書く）。
- 形式を変えるときは `storageKey` の末尾 `_v1` を上げる。

## 項目の種類（FieldType）
`text` / `textarea` / `url`（http/https のみ・一覧でリンク表示） / `date`（YYYY-MM-DD） / `select`（`options` 必須）

## 表示ルール
- 並び順：締切が近い順 → 締切なしは最後 → 同じ締切なら更新が新しい順。
- 緊急度（カード左の色）：
  - `doneStatuses`（応募済み・選考中・内定・見送り・辞退）に含まれる状態 → 灰色（締切を気にしない）
  - 締切切れ → 赤 / `soonDays`（3日）以内 → 黄 / それ以外 → 緑
- 検索：`searchable: true` の項目を対象に、空白区切りの AND 検索（大文字小文字を区別しない）。
- 状態タブ：`statusField` の選択肢 + 「すべて」。件数を表示。

## 締切カレンダー
- 並び順の行の「📅 カレンダー」で開閉（開閉状態は表示設定 `<storageKey>__view` の `calendarOpen` に保存）。
- 月表示・日曜始まり・6週×7日の固定42マス（`CALENDAR_CELL_COUNT`）。‹ › で月を移動。今日は丸印。
- `deadlineField` の日付ごとに件数の点を表示。点の色はその日で一番急ぎの緊急度（期限切れ赤＞もうすぐ黄＞通常緑＞終わった灰）。
- 件数は状態タブ・検索を反映（`getRecordsIgnoringDate`）。日付を押すとその日だけ一覧に表示（`dateFilter`）、同じ日をもう一度押す／「解除」／カレンダーを閉じると解除。日付の絞り込みは保存しない。
- 日付を選んでいる間に ＋ で追加すると、締切欄にその日付が入った状態でフォームが開く（`getDefaultFieldValue`）。
- 締切のない日も押せる。日付を選ぶと絞り込みバーに「＋ この日に追加」ボタンが出て、押すとその日付が入ったフォームが開く。
- 用途が event なら「開催日」で同じように動く（項目名は `getField(deadlineField).label` から）。

## 見出し項目の候補（URL から）
- 設定 `suggestTitleFromUrl: true` の用途（intern / job）だけ。追加・編集フォームで見出し項目（企業名）が空のとき、URL 欄のドメインから候補を作り「候補：「◯◯」を入れる」ボタンを見出し欄の下に出す。押すと入力される（自動では入れない）。
- 作り方（`suggestTitleFromUrl`）：ホスト名から末尾（`TITLE_SUGGEST_SUFFIXES`：co.jp / com など）と先頭の採用用サブドメイン（`TITLE_SUGGEST_SUBDOMAINS`：www / recruit / careers など）を除き、一番右の部分を候補にする。例 `recruit.sample-tech.co.jp` → `sample-tech`。
- 登録済みのレコードに同じサイト（`parseSiteFromUrl` の `siteKey`＝名前部分＋末尾。例 `sample-tech.co.jp`）の URL があれば、ドメイン名の代わりにそのレコードの見出し（例「株式会社サンプルテック」）を候補にし、ボタンに「（同じサイトの登録あり）」と添える（`findTitleFromSameSite`）。複数あれば最後に更新したもの。編集中のレコード自身は除く。`sample-tech.com` と `sample-tech.co.jp` は別サイト扱い。
- 就活サイト・フォーム・SNS など、ドメインが企業名にならないサイト（`TITLE_SUGGEST_IGNORED_HOSTS`）や IP アドレスでは出さない。
- イベント用途はイベント名とドメインが一致しないので無効。

## 重複登録の確認
- 設定 `duplicateKeys`（項目 key の配列の配列）で「重複とみなす組み合わせ」を決める。内側の項目がすべて同じ（かつどれか1つは空でない）なら重複。
  - intern：`[["url"], ["company", "role"]]` / job：`[["url"], ["company", "course"]]` / event：`[["url"], ["name", "date"]]`
- 比べるときは NFKC・小文字化・空白除去でそろえ、URL は `#` 以降と末尾の `/` も除く（`normalizeForDuplicate`）。
- 設定 `duplicateIgnoreWords`（項目 key → 無視する語の配列）で、比べるときに取り除く語を指定できる。intern・job は企業名から法人格（`COMPANY_SUFFIX_WORDS`：株式会社・(株)・Inc. など）を除くので「株式会社サンプル」「㈱サンプル」「サンプル」は同じ扱い。取り除くと空になるときは元の値で比べる。event は指定なし。
- 保存時に見つかれば `window.confirm` で一致したレコード（最大 `DUPLICATE_LIST_MAX_ITEMS` 件）と一致した項目名を見せる。キャンセルならフォームは開いたまま。保存は止めない（同じ企業の別コースなど正当な場合があるため）。
- 編集のときは自分自身を除き、値を変えた組み合わせだけ調べる（メモだけの編集で毎回聞かない）。
- JSON の読み込み時も、新しく追加されるレコード（同じ id がないもの）のうち既存と重複する件数を確認ダイアログに添える（`countImportDuplicates`）。取り込みは止めない。
- `duplicateKeys` を省略した用途では確認しない。

## 流用（プリセット）
- 用途ごとの設定は `configs/*.js` に置き、`registerPreset({ id, label, config })` で登録する。
  - `intern`（既定）：インターン。`storageKey` は旧版と同じ `intern_finder_records_v1`（既存データをそのまま表示）。
  - `job`：本選考。状態は「ES提出前／ES提出済み／Webテスト／一次〜最終面接／内定／お見送り／辞退」、`role` の代わりに `course`。
  - `event`：説明会・イベント。締切の代わりに「開催日」（`date`）で並べ、項目 `place` を追加。
- 用途の決め方（`resolvePreset`）：URL の `?preset=` → 前回使った用途（`record_manager_preset_v1`）→ `DEFAULT_PRESET_ID`。
- 画面の「用途」メニューで切り替えると `?preset=<id>` を付けて読み直す。データは用途ごとに別の `storageKey` なので混ざらない。
- 新しい用途を足す：`configs/<id>.js` を作って `registerPreset` → `index.html` の `select-preset.js` より前に `<script>` を足す。

## 今後の機能候補（優先順は PROGRESS.md）
1. JSON エクスポート / インポート（機種変更・バックアップ用）
2. 並び順の切替（締切順／更新順／企業名順）と「終わったものを下に回す」オプション
3. ~~締切のカレンダー表示 or 今週締切のまとめ~~ → 「7日以内の締切」まとめ（チップ）と月表示カレンダーを追加済み
4. ~~設定プリセットの切替~~（対応済み）
5. 状態の変更履歴（いつ応募したか）
