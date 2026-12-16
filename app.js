/**
 * @file app.js
 * 汎用レコード管理アプリの本体。
 * 項目の定義はすべて config.js の APP_CONFIG から読み取るので、
 * このファイルには「インターン」固有の処理を書かない。
 *
 * 依存（index.html で先に読み込む）:
 *   - APP_CONFIG    (config.js)
 *   - RecordStorage (storage.js)
 */

/* =====================================================
   定数
===================================================== */

/** 状態タブの「すべて」を表す値 */
const STATUS_ALL = "";

/** Toast の表示時間（ms） */
const TOAST_DURATION_MS = 2000;

/** 1日のミリ秒 */
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** URL として受け付ける形式（http/https のみ） */
const URL_PATTERN = /^https?:\/\/\S+$/i;

/** 書き出しファイルの形式名（読み込み時の確認に使う） */
const EXPORT_FORMAT = "record-manager-backup";

/** 書き出しファイルの形式バージョン */
const EXPORT_VERSION = 1;

/** 検索ボックスのキーワード区切り（半角・全角スペース） */
const SEARCH_SPLIT_PATTERN = /[\s　]+/;

/**
 * 締切の緊急度。CSS クラス名 `is-<値>` にも使う。
 * @readonly
 * @enum {string}
 */
const URGENCY = Object.freeze({
  OVERDUE: "overdue", // 締切を過ぎた（未応募のまま）
  SOON: "soon",       // APP_CONFIG.soonDays 日以内
  NORMAL: "normal",   // まだ余裕がある / 締切なし
  DONE: "done",       // 応募済みなど、締切を気にしなくてよい状態
});

/* =====================================================
   状態
===================================================== */

/** @type {RecordItem[]} 全レコード */
let records = [];

/** 状態タブの選択値（STATUS_ALL = すべて） */
let filterStatus = STATUS_ALL;

/** 検索キーワード（入力そのまま） */
let searchText = "";

/** 編集中レコードの id（新規追加なら null） */
let editingId = null;

/* =====================================================
   DOM 参照
===================================================== */

const appTitleEl       = document.getElementById("appTitle");
const summaryTextEl    = document.getElementById("summaryText");
const searchInputEl    = document.getElementById("searchInput");
const statusTabsEl     = document.getElementById("statusTabs");
const emptyHintEl      = document.getElementById("emptyHint");
const recordListEl     = document.getElementById("recordList");
const addBtnEl         = document.getElementById("addBtn");

const editDialogEl     = document.getElementById("editDialog");
const editFormEl       = document.getElementById("editForm");
const dialogTitleEl    = document.getElementById("dialogTitle");
const dialogCloseBtnEl = document.getElementById("dialogCloseBtn");
const formFieldsEl     = document.getElementById("formFields");
const formErrorEl      = document.getElementById("formError");
const deleteBtnEl      = document.getElementById("deleteBtn");

const toastContainerEl = document.getElementById("toastContainer");

const exportBtnEl       = document.getElementById("exportBtn");
const importBtnEl       = document.getElementById("importBtn");
const importFileInputEl = document.getElementById("importFileInput");

/* =====================================================
   ユーティリティ（設定・日付）
===================================================== */

/**
 * key から項目定義を探す。
 * @param {string} key
 * @returns {FieldDef|undefined}
 */
function getField(key) {
  return APP_CONFIG.fields.find(f => f.key === key);
}

/**
 * 今日の 00:00 を返す。
 * @returns {Date}
 */
function getToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * "YYYY-MM-DD" をローカル時刻の Date にする（タイムゾーンずれ防止）。
 * @param {string} s
 * @returns {Date|null} 不正な文字列なら null
 */
function parseDateStr(s) {
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

/**
 * 今日から締切までの日数（今日 = 0、昨日 = -1）。
 * @param {string} dateStr
 * @returns {number|null} 締切なしなら null
 */
function daysUntil(dateStr) {
  const date = parseDateStr(dateStr);
  if (!date) return null;
  return Math.round((date - getToday()) / MS_PER_DAY);
}

/**
 * 締切の表示文字列（例: "12/20(日)"）。
 * @param {string} dateStr
 * @returns {string}
 */
function formatDate(dateStr) {
  const date = parseDateStr(dateStr);
  if (!date) return "";
  const weekday = "日月火水木金土"[date.getDay()];
  return `${date.getMonth() + 1}/${date.getDate()}(${weekday})`;
}

/**
 * 残り日数の短い説明（例: "あと3日" / "今日まで" / "2日前に締切"）。
 * @param {number} days
 * @returns {string}
 */
function formatDaysLeft(days) {
  if (days === 0) return "今日まで";
  if (days > 0) return `あと${days}日`;
  return `${-days}日前に締切`;
}

/**
 * レコードの締切緊急度を判定する。
 * @param {RecordItem} record
 * @returns {string} URGENCY のいずれか
 */
function getUrgency(record) {
  if (APP_CONFIG.doneStatuses.includes(record[APP_CONFIG.statusField])) return URGENCY.DONE;
  const days = daysUntil(record[APP_CONFIG.deadlineField]);
  if (days === null) return URGENCY.NORMAL;
  if (days < 0) return URGENCY.OVERDUE;
  if (days <= APP_CONFIG.soonDays) return URGENCY.SOON;
  return URGENCY.NORMAL;
}

/* =====================================================
   Toast
===================================================== */

/**
 * 画面下に短い通知を出す。
 * @param {string} message
 * @param {"success"|"error"} [type="success"]
 * @returns {void}
 */
function showToast(message, type = "success") {
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = message;
  toastContainerEl.appendChild(el);
  setTimeout(() => el.remove(), TOAST_DURATION_MS + 300);
}

/* =====================================================
   保存
===================================================== */

/**
 * 現在の records を保存する。失敗したら Toast で知らせる。
 * @returns {void}
 */
function persist() {
  if (!RecordStorage.save(APP_CONFIG.storageKey, records)) {
    showToast("保存に失敗しました", "error");
  }
}

/* =====================================================
   検索・絞り込み・並べ替え
===================================================== */

/**
 * キーワード検索に一致するか（空白区切りの AND 検索、大文字小文字を区別しない）。
 * @param {RecordItem} record
 * @param {string[]} terms - 小文字化済みのキーワード
 * @returns {boolean}
 */
function matchesSearch(record, terms) {
  if (terms.length === 0) return true;
  const haystack = APP_CONFIG.fields
    .filter(f => f.searchable)
    .map(f => String(record[f.key] || ""))
    .join("\n")
    .toLowerCase();
  return terms.every(term => haystack.includes(term));
}

/**
 * 締切が近い順に比べる。締切なしは最後、同じ締切なら更新が新しい順。
 * @param {RecordItem} a
 * @param {RecordItem} b
 * @returns {number}
 */
function compareByDeadline(a, b) {
  const key = APP_CONFIG.deadlineField;
  const da = a[key] || "";
  const db = b[key] || "";
  if (da !== db) {
    if (!da) return 1;
    if (!db) return -1;
    return da < db ? -1 : 1; // "YYYY-MM-DD" は文字列比較で日付順になる
  }
  return (b.updatedAt || 0) - (a.updatedAt || 0);
}

/**
 * 画面に出すレコード（絞り込み・検索・並べ替え済み）を返す。
 * @returns {RecordItem[]}
 */
function getVisibleRecords() {
  const terms = searchText.trim().toLowerCase().split(SEARCH_SPLIT_PATTERN).filter(Boolean);
  return records
    .filter(r => filterStatus === STATUS_ALL || r[APP_CONFIG.statusField] === filterStatus)
    .filter(r => matchesSearch(r, terms))
    .sort(compareByDeadline);
}

/* =====================================================
   描画 ── 状態タブ
===================================================== */

/**
 * 状態タブ（すべて + 各選択肢、件数付き）を描画する。
 * @returns {void}
 */
function renderStatusTabs() {
  const statusField = getField(APP_CONFIG.statusField);
  const options = statusField ? statusField.options : [];
  const tabs = [{ value: STATUS_ALL, label: "すべて", count: records.length }].concat(
    options.map(opt => ({
      value: opt,
      label: opt,
      count: records.filter(r => r[APP_CONFIG.statusField] === opt).length,
    }))
  );

  statusTabsEl.innerHTML = "";
  tabs.forEach(tab => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "status-tab";
    btn.setAttribute("aria-pressed", String(tab.value === filterStatus));
    btn.textContent = tab.label;

    const countEl = document.createElement("span");
    countEl.className = "status-tab-count";
    countEl.textContent = tab.count;
    btn.appendChild(countEl);

    btn.addEventListener("click", () => {
      filterStatus = tab.value;
      render();
    });
    statusTabsEl.appendChild(btn);
  });
}

/* =====================================================
   描画 ── 一覧カード
===================================================== */

/**
 * カード内の「項目名: 値」1行を作る。値の表示は項目の type に合わせる。
 * @param {FieldDef} field
 * @param {string} value
 * @returns {HTMLElement}
 */
function buildFieldRow(field, value) {
  const row = document.createElement("div");
  row.className = `card-row card-row--${field.type}`;

  const dt = document.createElement("dt");
  dt.textContent = field.label;

  const dd = document.createElement("dd");
  if (field.type === "url" && URL_PATTERN.test(value)) {
    const a = document.createElement("a");
    a.href = value;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = value;
    dd.appendChild(a);
  } else if (field.type === "date") {
    dd.textContent = formatDate(value);
  } else {
    dd.textContent = value;
  }

  row.append(dt, dd);
  return row;
}

/**
 * レコード1件のカードを作る。
 * @param {RecordItem} record
 * @returns {HTMLLIElement}
 */
function buildCard(record) {
  const urgency = getUrgency(record);
  const li = document.createElement("li");
  li.className = `record-card is-${urgency}`;

  // ── 見出し行：タイトル・サブタイトル・状態バッジ・編集ボタン ──
  const head = document.createElement("div");
  head.className = "card-head";

  const titles = document.createElement("div");
  titles.className = "card-titles";
  const titleEl = document.createElement("h3");
  titleEl.className = "card-title";
  titleEl.textContent = record[APP_CONFIG.titleField] || "（無題）";
  titles.appendChild(titleEl);
  if (record[APP_CONFIG.subtitleField]) {
    const subEl = document.createElement("p");
    subEl.className = "card-subtitle";
    subEl.textContent = record[APP_CONFIG.subtitleField];
    titles.appendChild(subEl);
  }

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "card-edit-btn";
  editBtn.textContent = "編集";
  editBtn.setAttribute("aria-label", `${titleEl.textContent} を編集`);
  editBtn.addEventListener("click", () => openDialog(record));

  head.append(titles, editBtn);
  li.appendChild(head);

  // ── 状態バッジ + 締切 ──
  const meta = document.createElement("div");
  meta.className = "card-meta";
  if (record[APP_CONFIG.statusField]) {
    const badge = document.createElement("span");
    badge.className = "status-badge";
    badge.textContent = record[APP_CONFIG.statusField];
    meta.appendChild(badge);
  }
  const deadline = record[APP_CONFIG.deadlineField];
  if (deadline) {
    const dl = document.createElement("span");
    dl.className = "deadline";
    const days = daysUntil(deadline);
    const deadlineLabel = getField(APP_CONFIG.deadlineField).label;
    dl.textContent = `${deadlineLabel} ${formatDate(deadline)}`;
    if (urgency !== URGENCY.DONE && days !== null) {
      const left = document.createElement("strong");
      left.className = "days-left";
      left.textContent = formatDaysLeft(days);
      dl.appendChild(left);
    }
    meta.appendChild(dl);
  }
  li.appendChild(meta);

  // ── その他の項目（見出し・状態・締切以外で showInCard のもの） ──
  const shownElsewhere = [
    APP_CONFIG.titleField, APP_CONFIG.subtitleField,
    APP_CONFIG.statusField, APP_CONFIG.deadlineField,
  ];
  const dl = document.createElement("dl");
  dl.className = "card-fields";
  APP_CONFIG.fields
    .filter(f => f.showInCard && !shownElsewhere.includes(f.key) && record[f.key])
    .forEach(f => dl.appendChild(buildFieldRow(f, record[f.key])));
  if (dl.childElementCount > 0) li.appendChild(dl);

  return li;
}

/* =====================================================
   描画 ── エントリーポイント
===================================================== */

/**
 * 状態タブ・概要・一覧をすべて描画し直す。
 * 状態変数（records / filterStatus / searchText）を変えたら必ず呼ぶ。
 * @returns {void}
 */
function render() {
  renderStatusTabs();

  const visible = getVisibleRecords();

  // 概要：締切が近いものの件数
  const soonCount = records.filter(r => getUrgency(r) === URGENCY.SOON).length;
  summaryTextEl.textContent =
    `${records.length}件` + (soonCount ? ` ／ ${APP_CONFIG.soonDays}日以内に締切 ${soonCount}件` : "");

  // 空状態
  if (records.length === 0) {
    emptyHintEl.textContent = `まだ${APP_CONFIG.itemName}がありません。右下の ＋ から追加してください。`;
  } else if (visible.length === 0) {
    emptyHintEl.textContent = "条件に合うものがありません。";
  }
  emptyHintEl.hidden = visible.length > 0;

  recordListEl.innerHTML = "";
  visible.forEach(r => recordListEl.appendChild(buildCard(r)));
}

/* =====================================================
   入力フォーム
===================================================== */

/**
 * config の fields から入力欄を生成する（起動時に1回だけ）。
 * 各入力欄の id は `field-<key>`。
 * @returns {void}
 */
function buildFormFields() {
  formFieldsEl.innerHTML = "";
  APP_CONFIG.fields.forEach(field => {
    const wrap = document.createElement("div");
    wrap.className = "form-field";

    const label = document.createElement("label");
    label.htmlFor = `field-${field.key}`;
    label.textContent = field.label;
    if (field.required) {
      const req = document.createElement("span");
      req.className = "required-mark";
      req.textContent = "必須";
      label.appendChild(req);
    }

    /** @type {HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement} */
    let input;
    if (field.type === "select") {
      input = document.createElement("select");
      field.options.forEach(opt => {
        const o = document.createElement("option");
        o.value = opt;
        o.textContent = opt;
        input.appendChild(o);
      });
    } else if (field.type === "textarea") {
      input = document.createElement("textarea");
      input.rows = 4;
    } else {
      input = document.createElement("input");
      input.type = field.type; // text / url / date
      input.autocomplete = "off";
    }
    input.id = `field-${field.key}`;
    input.name = field.key;
    if (field.placeholder) input.placeholder = field.placeholder;

    wrap.append(label, input);
    formFieldsEl.appendChild(wrap);
  });
}

/**
 * フォームの入力値を {key: 値} で取り出す（前後の空白は除く）。
 * @returns {Object<string, string>}
 */
function readForm() {
  const values = {};
  APP_CONFIG.fields.forEach(f => {
    values[f.key] = editFormEl.elements[f.key].value.trim();
  });
  return values;
}

/**
 * 入力値をチェックし、問題があればエラーメッセージを返す。
 * @param {Object<string, string>} values
 * @returns {string|null} 問題なければ null
 */
function validate(values) {
  for (const f of APP_CONFIG.fields) {
    const v = values[f.key];
    if (f.required && !v) return `「${f.label}」を入力してください`;
    if (f.type === "url" && v && !URL_PATTERN.test(v)) return `「${f.label}」は http:// か https:// で始めてください`;
    if (f.type === "date" && v && !parseDateStr(v)) return `「${f.label}」の日付が正しくありません`;
  }
  return null;
}

/**
 * 追加・編集ダイアログを開く。
 * @param {RecordItem|null} [record=null] - 編集するレコード（新規なら null）
 * @returns {void}
 */
function openDialog(record = null) {
  editingId = record ? record.id : null;
  dialogTitleEl.textContent = record ? `${APP_CONFIG.itemName}を編集` : `${APP_CONFIG.itemName}を追加`;
  deleteBtnEl.hidden = !record;
  formErrorEl.hidden = true;

  APP_CONFIG.fields.forEach(f => {
    const input = editFormEl.elements[f.key];
    if (record) {
      input.value = record[f.key] || "";
    } else {
      input.value = f.type === "select" ? f.options[0] : "";
    }
  });

  editDialogEl.showModal();
  editFormEl.elements[APP_CONFIG.fields[0].key].focus();
}

/**
 * ダイアログを閉じる。
 * @returns {void}
 */
function closeDialog() {
  editDialogEl.close(); // editingId のリセットは "close" イベントで行う
}

/* =====================================================
   操作ハンドラー
===================================================== */

/**
 * フォーム送信：検証して追加 or 更新する。
 * @param {SubmitEvent} e
 * @returns {void}
 */
function handleSubmit(e) {
  e.preventDefault();
  const values = readForm();
  const error = validate(values);
  if (error) {
    formErrorEl.textContent = error;
    formErrorEl.hidden = false;
    return;
  }

  const now = Date.now();
  if (editingId) {
    const target = records.find(r => r.id === editingId);
    if (target) Object.assign(target, values, { updatedAt: now });
    showToast("更新しました");
  } else {
    records.push({ id: RecordStorage.createId(), createdAt: now, updatedAt: now, ...values });
    showToast("追加しました");
  }
  persist();
  closeDialog();
  render();
}

/**
 * 編集中のレコードを確認のうえ削除する。
 * @returns {void}
 */
function handleDelete() {
  const target = records.find(r => r.id === editingId);
  if (!target) return;
  const name = target[APP_CONFIG.titleField] || "このデータ";
  if (!window.confirm(`「${name}」を削除しますか？`)) return;

  records = records.filter(r => r.id !== editingId);
  persist();
  closeDialog();
  render();
  showToast("削除しました");
}

/* =====================================================
   バックアップ（JSON 書き出し・読み込み）
===================================================== */

/**
 * 書き出しファイルの中身。
 * @typedef {Object} BackupFile
 * @property {string}       format     - EXPORT_FORMAT
 * @property {number}       version    - EXPORT_VERSION
 * @property {string}       storageKey - どの用途のデータか（APP_CONFIG.storageKey）
 * @property {string}       exportedAt - 書き出し日時（ISO 文字列）
 * @property {RecordItem[]} records
 */

/**
 * 全レコードを JSON ファイルとしてダウンロードさせる。
 * ファイル名例: intern_finder_records_v1-2026-12-17.json
 * @returns {void}
 */
function handleExport() {
  /** @type {BackupFile} */
  const backup = {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    storageKey: APP_CONFIG.storageKey,
    exportedAt: new Date().toISOString(),
    records,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const d = new Date();
  const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  a.href = url;
  a.download = `${APP_CONFIG.storageKey}-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`${records.length}件を書き出しました`);
}

/**
 * 読み込んだ JSON テキストを検証し、レコード配列を取り出す。
 * @param {string} text
 * @returns {RecordItem[]} 不正な形式なら例外を投げる
 */
function parseBackup(text) {
  const data = JSON.parse(text);
  if (!data || data.format !== EXPORT_FORMAT || !Array.isArray(data.records)) {
    throw new Error("このアプリの書き出しファイルではありません");
  }
  if (data.storageKey !== APP_CONFIG.storageKey) {
    throw new Error("別の用途（設定）のデータです");
  }
  return data.records.filter(r => r && typeof r.id === "string");
}

/**
 * 読み込んだレコードを現在のデータにマージする。
 * 同じ id があれば updatedAt が新しい方を残し、なければ追加する。
 * @param {RecordItem[]} incoming
 * @returns {{added: number, updated: number}}
 */
function mergeRecords(incoming) {
  let added = 0;
  let updated = 0;
  incoming.forEach(item => {
    const index = records.findIndex(r => r.id === item.id);
    if (index === -1) {
      records.push(item);
      added++;
    } else if ((item.updatedAt || 0) > (records[index].updatedAt || 0)) {
      records[index] = item;
      updated++;
    }
  });
  return { added, updated };
}

/**
 * ファイル選択後の読み込み処理。
 * @param {Event} e
 * @returns {Promise<void>}
 */
async function handleImportFile(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = ""; // 同じファイルをもう一度選べるようにする
  if (!file) return;

  try {
    const incoming = parseBackup(await file.text());
    if (!window.confirm(`${incoming.length}件のデータを読み込みます（同じデータは新しい方で上書き）。よろしいですか？`)) return;
    const { added, updated } = mergeRecords(incoming);
    persist();
    render();
    showToast(`追加 ${added}件・更新 ${updated}件`);
  } catch (err) {
    console.warn("読み込みエラー:", err);
    showToast(err instanceof SyntaxError ? "JSON の形式が正しくありません" : err.message, "error");
  }
}

/* =====================================================
   イベントリスナー
===================================================== */

exportBtnEl.addEventListener("click", handleExport);
importBtnEl.addEventListener("click", () => importFileInputEl.click());
importFileInputEl.addEventListener("change", handleImportFile);


addBtnEl.addEventListener("click", () => openDialog());
dialogCloseBtnEl.addEventListener("click", closeDialog);
editFormEl.addEventListener("submit", handleSubmit);
deleteBtnEl.addEventListener("click", handleDelete);

// Esc キーで閉じた場合も含め、閉じたら編集状態をリセットする
editDialogEl.addEventListener("close", () => {
  editingId = null;
});

// ダイアログの外側（背景）をクリックしたら閉じる
// （.edit-dialog は padding 0 なので、内側のクリックは必ず子要素に当たる）
editDialogEl.addEventListener("click", e => {
  if (e.target === editDialogEl) closeDialog();
});

searchInputEl.addEventListener("input", e => {
  searchText = e.target.value;
  render();
});

/* =====================================================
   初期化
===================================================== */

document.title = APP_CONFIG.appTitle;
appTitleEl.textContent = APP_CONFIG.appTitle;
records = RecordStorage.load(APP_CONFIG.storageKey);
buildFormFields();
render();
