/**
 * @file config.js
 * アプリの「項目定義」と表示設定。
 *
 * このファイルだけを書き換えれば、インターン管理以外
 * （本選考・イベント・読書記録など）にも流用できる。
 * app.js / storage.js はこのファイルの中身に依存しない汎用コード。
 *
 * ES Modules を使わずグローバル変数 APP_CONFIG で公開しているのは、
 * index.html をダブルクリック（file://）で開いても動かせるようにするため。
 */

/* =====================================================
   型定義
===================================================== */

/**
 * 入力欄の種類。
 * - text     : 1行テキスト
 * - textarea : 複数行テキスト
 * - url      : URL（一覧ではリンクとして表示）
 * - date     : 日付（YYYY-MM-DD）
 * - select   : 選択肢から1つ選ぶ（options が必要）
 * @typedef {"text"|"textarea"|"url"|"date"|"select"} FieldType
 */

/**
 * 1項目（1列）の定義。
 * @typedef {Object} FieldDef
 * @property {string}    key          - レコード内のプロパティ名（英数字。保存データのキーになるので途中で変えない）
 * @property {string}    label        - 画面に出す項目名
 * @property {FieldType} type         - 入力欄の種類
 * @property {boolean}   [required]   - 必須入力か
 * @property {string[]}  [options]    - type が select のときの選択肢
 * @property {string}    [placeholder]- 入力欄のヒント
 * @property {boolean}   [searchable] - キーワード検索の対象にするか
 * @property {boolean}   [showInCard] - 一覧カードに表示するか
 */

/**
 * アプリ全体の設定。
 * @typedef {Object} AppConfig
 * @property {string}     appTitle        - 画面タイトル
 * @property {string}     itemName        - 1件を何と呼ぶか（「インターン」「イベント」など）
 * @property {string}     storageKey      - localStorage のキー（用途ごとに変えるとデータが混ざらない）
 * @property {string}     titleField      - カードの見出しに使う項目の key
 * @property {string}     subtitleField   - 見出しの下に出す項目の key
 * @property {string}     deadlineField   - 締切として並べ替え・強調に使う date 項目の key
 * @property {string}     statusField     - 絞り込みタブに使う select 項目の key
 * @property {string[]}   doneStatuses    - 締切の強調をしない（終わった扱いの）状態
 * @property {string}     doneLastLabel   - 「終わった扱いのものを一覧の下へ」チェックボックスの文言
 * @property {number}     soonDays        - 締切が何日以内なら「もうすぐ」と強調するか
 * @property {FieldDef[]} fields          - 項目の定義（この順で入力フォームに並ぶ）
 */

/* =====================================================
   設定本体（インターン管理用）
===================================================== */

/** @type {AppConfig} */
const APP_CONFIG = Object.freeze({
  appTitle: "インターン管理",
  itemName: "インターン",
  storageKey: "intern_finder_records_v1",

  titleField: "company",
  subtitleField: "role",
  deadlineField: "deadline",
  statusField: "status",
  doneStatuses: ["応募済み", "選考中", "内定", "見送り", "辞退"],
  doneLastLabel: "応募済みなどを下へ",
  soonDays: 3,

  fields: [
    { key: "company",  label: "企業名", type: "text",     required: true,  placeholder: "例：株式会社サンプル", searchable: true, showInCard: true },
    { key: "role",     label: "職種",   type: "text",     required: false, placeholder: "例：Webエンジニア（5days）", searchable: true, showInCard: true },
    { key: "deadline", label: "締切",   type: "date",     required: false, showInCard: true },
    {
      key: "status", label: "応募状況", type: "select", required: true, showInCard: true,
      options: ["気になる", "応募予定", "応募済み", "選考中", "内定", "見送り", "辞退"],
    },
    { key: "url",      label: "URL",    type: "url",      required: false, placeholder: "https://", showInCard: true },
    { key: "memo",     label: "メモ",   type: "textarea", required: false, placeholder: "選考フロー、ES の設問など", searchable: true, showInCard: true },
  ],
});
