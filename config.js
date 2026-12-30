/**
 * @file config.js
 * 設定（項目定義）の型と、「プリセット」の登録・選択の仕組み。
 *
 * 用途ごとの設定本体は configs/ フォルダにある（intern.js / job.js / event.js）。
 * 新しい用途を足すときは configs/ にファイルを1つ作って registerPreset() を呼び、
 * index.html に <script> を1行足すだけでよい。
 * app.js / storage.js はどの用途かを知らない汎用コード。
 *
 * 読み込み順（index.html）:
 *   config.js → configs/*.js（registerPreset）→ select-preset.js（APP_CONFIG を決める）→ storage.js → app.js
 *
 * ES Modules を使わずグローバル変数で公開しているのは、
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
 * @property {boolean}    [suggestTitleFromUrl] - URL を入れたとき、見出し項目が空ならドメインから候補を出すか（企業名など、ドメインと名前が近い用途向け）
 * @property {string[][]} [duplicateKeys]  - 重複登録とみなす項目の組み合わせ。内側の配列の項目がすべて同じなら重複（例 [["url"], ["company", "role"]]）。省略すると確認しない
 * @property {Object<string, string[]>} [duplicateIgnoreWords] - 重複チェックのとき無視する語（項目の key ごと）。例 { company: ["株式会社", "(株)"] }。全角半角は区別しない
 * @property {FieldDef[]} fields          - 項目の定義（この順で入力フォームに並ぶ）
 */

/* =====================================================
   プリセット共通の定数
===================================================== */

/**
 * 企業名の重複チェックで無視する法人格の表記（duplicateIgnoreWords 用）。
 * 比べるときに NFKC をかけるので「㈱」「（株）」は「(株)」、「Ｉｎｃ．」は「inc.」として扱われる。
 * 比べる前に空白は消えるので「Sample, Inc.」は「sample,inc.」になる。カンマ付きの形を先に並べて先に消す。
 * 「inc」のように他の単語の一部になりやすい語は、ピリオドやカンマ付きの形だけを入れている。
 * @type {string[]}
 */
const COMPANY_SUFFIX_WORDS = Object.freeze([
  "株式会社", "有限会社", "合同会社", "合資会社", "合名会社",
  "(株)", "(有)", "(同)",
  ",co.,ltd.", "co.,ltd.", ",inc.", "inc.", ",ltd.", "ltd.", ",llc", "llc",
]);

/* =====================================================
   プリセットの登録・選択
===================================================== */

/**
 * 1つの用途（プリセット）。
 * @typedef {Object} Preset
 * @property {string}    id     - URL の ?preset= に使う英数字の ID
 * @property {string}    label  - 切替メニューに出す名前
 * @property {AppConfig} config - 設定本体
 */

/** 用途を URL で指定するときのクエリ名（例: index.html?preset=event） */
const PRESET_QUERY_PARAM = "preset";

/** 最後に使った用途を覚えておく localStorage キー（全用途で共通） */
const PRESET_STORAGE_KEY = "record_manager_preset_v1";

/** どれも指定されていないときに使う用途の ID */
const DEFAULT_PRESET_ID = "intern";

/**
 * 登録済みのプリセット（configs/*.js が registerPreset で追加する）。
 * @type {Preset[]}
 */
const APP_CONFIG_PRESETS = [];

/**
 * プリセットを登録する。configs/*.js から呼ぶ。
 * @param {Preset} preset
 * @returns {void}
 */
function registerPreset(preset) {
  if (APP_CONFIG_PRESETS.some(p => p.id === preset.id)) {
    console.warn(`プリセット ID が重複しています: ${preset.id}`);
    return;
  }
  APP_CONFIG_PRESETS.push(Object.freeze({ ...preset, config: Object.freeze(preset.config) }));
}

/**
 * 使う用途を決める。優先順：URL の ?preset= → 前回使った用途 → DEFAULT_PRESET_ID → 最初に登録されたもの。
 * 決まった用途は次回のために localStorage に覚えておく。
 * @returns {Preset}
 */
function resolvePreset() {
  const findById = id => APP_CONFIG_PRESETS.find(p => p.id === id);

  let fromUrl = null;
  try {
    fromUrl = new URLSearchParams(window.location.search).get(PRESET_QUERY_PARAM);
  } catch (e) { /* 古いブラウザなどでは無視 */ }

  let fromStorage = null;
  try {
    fromStorage = localStorage.getItem(PRESET_STORAGE_KEY);
  } catch (e) { /* プライベートモード等では無視 */ }

  const preset =
    findById(fromUrl) || findById(fromStorage) || findById(DEFAULT_PRESET_ID) || APP_CONFIG_PRESETS[0];

  try {
    localStorage.setItem(PRESET_STORAGE_KEY, preset.id);
  } catch (e) { /* 保存できなくても動作は続ける */ }

  return preset;
}
