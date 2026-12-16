# PROGRESS

週次の自動作業（予約タスク）の進捗メモ。新しい回は下に追記する。

## 2026-12-17 (木) 00:55頃 JST — 設計メモと最小限の版

### 今回やったこと
- `DESIGN.md`：目的・ファイル構成・データ構造・表示ルール・流用方法・今後の機能候補。
- 最小限の版：
  - `config.js` に項目定義を分離（企業名・職種・締切・応募状況・URL・メモ）。フォームとカードは定義から自動生成。
  - 追加・編集・削除（`<dialog>`、スマホでは下から出るシート）、必須・URL 形式のチェック。
  - 締切が近い順に表示、締切切れ（赤）・3日以内（黄）・応募済み等（灰）の色分け、「あと◯日」表示。
  - キーワード検索（空白区切り AND）、応募状況タブ（件数付き）。
  - localStorage に保存（キー `intern_finder_records_v1`）。
- 確認：Playwright で 375px / 1024px を表示し、追加・検証エラー・検索・絞り込み・編集・削除・リロード後の保持を操作テスト。JS エラーなし、横はみ出しなし。

### 次にやること（具体的に）
1. ~~JSON エクスポート / インポート~~ → 同日の2周目で対応済み。
2. **並び順の切替**：締切順／更新順／企業名順の select を toolbar に追加（`SORT_MODES` 定数で定義）。「終わったもの（doneStatuses）を下に回す」チェックも。
3. GitHub Pages を有効化（Settings → Pages → main / root）して README にデモ URL を追記（※ユーザー操作が必要）。
4. 設定プリセットの切替（`configs/` フォルダに intern / event を置く）を検討。

## 2026-12-17 (木) 00:55頃 JST（同じ回の2周目） — JSON の書き出し・読み込み

### 今回やったこと
- ヘッダー右上に「書き出し」「読み込み」ボタン。
  - 書き出し：`{format, version, storageKey, exportedAt, records}` の JSON をダウンロード（ファイル名 `<storageKey>-YYYY-MM-DD.json`）。
  - 読み込み：形式・`storageKey` を確認 → 確認ダイアログ → id でマージ（同じ id は `updatedAt` が新しい方を残す）。結果を「追加 ◯件・更新 ◯件」で通知。
  - 別アプリのファイル・壊れた JSON はエラー表示して何も変えない。
- 確認：Playwright で書き出し → 編集した JSON の読み込み（追加1・更新1）→ 不正ファイル2種のエラー表示。360px で横はみ出しなし、JS エラーなし。

### 次にやること（具体的に）
1. ~~並び順の切替~~ → 臨時実行（01:00頃）で対応済み。
2. GitHub Pages を有効化（Settings → Pages → main / root）して README にデモ URL を追記（※ユーザー操作が必要）。
3. 設定プリセットの切替（`configs/` に intern / event を置く）を検討。
4. カードをタップで詳細（メモ全文）を展開できるようにする（今はメモ3行で省略）。

## 2026-12-17 (木) 01:00頃 JST（臨時実行） — 並び順の切替

### 今回やったこと
- 検索ボックスの下に **並び順** の select（締切が近い順／更新が新しい順／名前順）を追加。定義は `SORT_MODES`、比較関数は `SORT_COMPARATORS` にまとめた。
  - 名前順は `localeCompare(..., "ja")`。同名なら締切順。
- **「応募済みなどを下へ」** チェック（既定 ON）：`doneStatuses` の状態を一覧の下にまとめる。文言は `config.js` の `doneLastLabel` で用途ごとに変えられる。
- 並び順・チェックの状態は `<storageKey>__view` に保存（用途ごとに別キー）。
- 確認：Playwright（360px）で各並び順・チェック切替・リロード後の保持を確認。JS エラーなし、横はみ出しなし。

### 次にやること（具体的に）
1. GitHub Pages を有効化（Settings → Pages → main / root）して README にデモ URL を追記（※ユーザー操作が必要）。
2. ~~メモ全文の展開~~ → 同じ回の2周目で対応済み。
3. 設定プリセットの切替（`configs/intern.js`・`configs/event.js` を用意し、index.html の読み込みを差し替えるだけで使えるように）。
4. 状態タブの横スクロールに気づきにくいので、右端にフェード表示を付ける。

## 2026-12-17 (木) 01:05頃 JST（臨時実行の2周目） — 長いメモの「もっと見る」

### 今回やったこと
- 複数行テキスト（メモ）が長いとき、カードに「もっと見る／閉じる」ボタンを表示（`aria-expanded` 付き）。
  - 判定は名前付き定数：`TEXTAREA_PREVIEW_LINES`（3行）・`TEXTAREA_PREVIEW_MAX_CHARS`（80文字）。短いメモにはボタンを出さない。
- 確認：Playwright（360px）で展開・折りたたみと高さの変化を確認。JS エラーなし。

### 次にやること（具体的に）
1. GitHub Pages を有効化（Settings → Pages → main / root）して README にデモ URL を追記（※ユーザー操作が必要）。
2. 設定プリセットの切替（`configs/intern.js`・`configs/event.js` を用意し、index.html の読み込みを差し替えるだけで使えるように）。
3. 状態タブの横スクロールに気づきにくいので、右端にフェード表示を付ける。
4. 締切が近いものの件数をタイトル横のバッジにも表示（ブラウザのタブ名 `document.title` にも「(2)」など）。

## 2026-12-17 (木) 01:50頃 JST — 用途（プリセット）の切替

### 今回やったこと
- 設定を **プリセット** 方式に変更。`configs/intern.js`（既定）・`configs/job.js`（本選考）・`configs/event.js`（説明会・イベント）を追加。
  - `config.js` は型定義と `registerPreset()` / `resolvePreset()` だけに。`select-preset.js` が今回の用途を決めて `APP_CONFIG` を作る（app.js / storage.js は変更最小限）。
  - 用途の決め方：URL の `?preset=` → 前回使った用途（localStorage `record_manager_preset_v1`）→ `DEFAULT_PRESET_ID`（intern）。不明な ID は無視。
  - ヘッダーに「用途」メニュー。切り替えると `?preset=<id>` を付けて読み直す。プリセットが1つなら非表示。
  - インターンの `storageKey` は旧版と同じなので、既存データはそのまま見える。用途ごとにデータ・並び順設定は別保存。
- README・DESIGN.md を更新。
- 確認：Playwright（360px）で、旧データの表示、イベントへの切替（フォーム項目が変わる）、パラメータなしで前回の用途を復元、`?preset=job`、不明 ID、インターンに戻って旧データ表示を確認。JS エラー・警告なし、横はみ出しなし。

### 次にやること（具体的に）
1. GitHub Pages を有効化（Settings → Pages → main / root）して README にデモ URL を追記（※ユーザー操作が必要）。
2. 状態タブの横スクロールに気づきにくいので、右端にフェード表示を付ける（スクロール位置が右端なら消す）。
3. 締切が近いものの件数をブラウザのタブ名 `document.title` にも「(2) インターン管理」のように表示。
4. 書き出しファイルに `presetId` を含め、別の用途のファイルを読み込もうとしたら「◯◯用のファイルです」と案内する。
