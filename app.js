/**
 * @file app.js
 * 汎用レコード管理アプリの本体。
 * 項目の定義はすべて config.js の APP_CONFIG から読み取るので、
 * このファイルには「インターン」固有の処理を書かない。
 *
 * 依存（index.html で先に読み込む）:
 *   - APP_CONFIG / APP_PRESET (select-preset.js)
 *   - APP_CONFIG_PRESETS / PRESET_QUERY_PARAM / PRESET_STORAGE_KEY (config.js)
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

/** カードの URL 表示で、ドメインの後ろに付けるパスの最大文字数（超えたら … で省略） */
const URL_LABEL_MAX_PATH_CHARS = 16;

/** 文章の中から最初の URL を探す形式（共有メニューの「タイトル＋URL」などから取り出す） */
const URL_IN_TEXT_PATTERN = /https?:\/\/[^\s"'<>（）「」、。]+/i;

/** 見出し候補を作るとき、ドメインの先頭から取り除く採用ページ用のサブドメイン */
const TITLE_SUGGEST_SUBDOMAINS = ["www", "recruit", "recruiting", "saiyo", "career", "careers", "job", "jobs", "intern", "internship", "hr"];

/** 見出し候補を作るとき、ドメインの末尾から取り除く部分（長いものから順に照合） */
const TITLE_SUGGEST_SUFFIXES = [
  "co.jp", "ne.jp", "or.jp", "ac.jp", "go.jp", "ed.jp", "gr.jp", "lg.jp",
  "com", "net", "org", "jp", "io", "co", "dev", "app", "inc", "biz", "info", "tech",
];

/** 見出し候補が「同じサイトの登録済みレコード」から来たときに候補ボタンへ添える説明 */
const TITLE_SUGGEST_FROM_RECORDS_NOTE = "同じサイトの登録あり";

/** 就活サイトなど、ドメインが企業名にならないサイト（見出し候補を出さない）。末尾一致で判定 */
const TITLE_SUGGEST_IGNORED_HOSTS = [
  "mynavi.jp", "rikunabi.com", "onecareer.jp", "wantedly.com", "offerbox.jp", "goodfind.jp",
  "gaishishukatsu.com", "unistyleinc.com", "labbase.jp", "type.jp", "en-japan.com", "doda.jp",
  "talentsquare.co.jp", "supporterz.jp", "paiza.jp", "google.com", "forms.gle", "docs.google.com",
  "x.com", "twitter.com", "instagram.com", "linkedin.com", "note.com", "connpass.com", "peatix.com",
];

/** 重複チェックで比べるとき、URL の末尾から取り除く部分（# 以降・末尾のスラッシュ） */
const DUPLICATE_URL_TRIM_PATTERN = /(#.*)?\/*$/;

/** 重複の確認ダイアログに並べる、見つかったレコードの最大件数 */
const DUPLICATE_LIST_MAX_ITEMS = 3;

/** 省略した印 */
const ELLIPSIS = "…";

/** 書き出しファイルの形式名（読み込み時の確認に使う） */
const EXPORT_FORMAT = "record-manager-backup";

/** 書き出しファイルの形式バージョン */
const EXPORT_VERSION = 1;

/** 並び順・「終わったものを下へ」の設定を保存する localStorage キー（用途ごとに分ける） */
const VIEW_PREFS_STORAGE_KEY = `${APP_CONFIG.storageKey}__view`;

/**
 * 並び順の種類。value は select の値と保存値に使う。
 * @readonly
 * @type {ReadonlyArray<{value: string, label: string}>}
 */
const SORT_MODES = Object.freeze([
  { value: "deadline", label: "締切が近い順" },
  { value: "updated",  label: "更新が新しい順" },
  { value: "title",    label: "名前順" }, // APP_CONFIG.titleField の五十音・ABC順
]);

/** 既定の並び順 */
const DEFAULT_SORT_MODE = "deadline";

/** 複数行テキストをカードで省略表示する行数（style.css の -webkit-line-clamp と揃える） */
const TEXTAREA_PREVIEW_LINES = 3;

/** これより長い複数行テキストには「もっと見る」ボタンを付ける（文字数の目安） */
const TEXTAREA_PREVIEW_MAX_CHARS = 80;

/** 検索ボックスのキーワード区切り（半角・全角スペース） */
const SEARCH_SPLIT_PATTERN = /[\s　]+/;

/** 「近い締切」まとめに出す範囲（今日から何日後の締切まで） */
const UPCOMING_DAYS = 7;

/** 「近い締切」まとめに出す最大件数（多すぎると横スクロールが長くなるため） */
const UPCOMING_MAX_ITEMS = 10;

/** まとめのチップから移動したカードを強調表示しておく時間 */
const CARD_HIGHLIGHT_MS = 1600;

/** カレンダーの曜日見出し（日曜始まり。Date.getDay() の順） */
const CALENDAR_WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

/** カレンダーの1か月分のマス数（6週 × 7日。月によって行数が変わってガタつかないよう固定） */
const CALENDAR_CELL_COUNT = 42;

/** 日付で絞り込んでいないときの値 */
const DATE_FILTER_NONE = "";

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

/** 並び順（SORT_MODES の value） */
let sortMode = DEFAULT_SORT_MODE;

/** true なら doneStatuses の状態（応募済みなど）を一覧の下にまとめる */
let doneLast = true;

/** 編集中レコードの id（新規追加なら null） */
let editingId = null;

/** カレンダーで選んだ締切日（"YYYY-MM-DD"）。DATE_FILTER_NONE なら日付で絞り込まない */
let dateFilter = DATE_FILTER_NONE;

/** カレンダーに表示している月の1日（00:00） */
let calendarMonth = (() => { const d = getToday(); return new Date(d.getFullYear(), d.getMonth(), 1); })();

/** カレンダーを開いているか（表示設定として保存する） */
let calendarOpen = false;

/* =====================================================
   DOM 参照
===================================================== */

const appTitleEl       = document.getElementById("appTitle");
const summaryTextEl    = document.getElementById("summaryText");
const searchInputEl    = document.getElementById("searchInput");
const sortSelectEl     = document.getElementById("sortSelect");
const doneLastCheckEl  = document.getElementById("doneLastCheck");
const statusTabsEl     = document.getElementById("statusTabs");
const upcomingStripEl  = document.getElementById("upcomingStrip");
const upcomingTitleEl  = document.getElementById("upcomingTitle");
const upcomingListEl   = document.getElementById("upcomingList");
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

const presetSwitchEl    = document.getElementById("presetSwitch");
const presetSelectEl    = document.getElementById("presetSelect");

const calendarToggleBtnEl  = document.getElementById("calendarToggleBtn");
const calendarPanelEl      = document.getElementById("calendarPanel");
const calendarPrevBtnEl    = document.getElementById("calendarPrevBtn");
const calendarNextBtnEl    = document.getElementById("calendarNextBtn");
const calendarMonthLabelEl = document.getElementById("calendarMonthLabel");
const calendarGridEl       = document.getElementById("calendarGrid");
const dateFilterBarEl      = document.getElementById("dateFilterBar");
const dateFilterTextEl     = document.getElementById("dateFilterText");
const dateFilterClearBtnEl = document.getElementById("dateFilterClearBtn");
const dateFilterAddBtnEl   = document.getElementById("dateFilterAddBtn");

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
 * Date → "YYYY-MM-DD"（ローカル時刻）。
 * @param {Date} date
 * @returns {string}
 */
function toDateStr(date) {
  const pad = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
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
 * 更新が新しい順に比べる。
 * @param {RecordItem} a
 * @param {RecordItem} b
 * @returns {number}
 */
function compareByUpdated(a, b) {
  return (b.updatedAt || 0) - (a.updatedAt || 0);
}

/**
 * 見出し項目（企業名など）の名前順に比べる。日本語の読み順に近づけるため localeCompare("ja") を使う。
 * @param {RecordItem} a
 * @param {RecordItem} b
 * @returns {number}
 */
function compareByTitle(a, b) {
  const ta = String(a[APP_CONFIG.titleField] || "");
  const tb = String(b[APP_CONFIG.titleField] || "");
  return ta.localeCompare(tb, "ja") || compareByDeadline(a, b);
}

/** 並び順の value → 比較関数 */
const SORT_COMPARATORS = Object.freeze({
  deadline: compareByDeadline,
  updated: compareByUpdated,
  title: compareByTitle,
});

/**
 * 現在の設定（sortMode・doneLast）で比べる関数を返す。
 * @returns {(a: RecordItem, b: RecordItem) => number}
 */
function getComparator() {
  const base = SORT_COMPARATORS[sortMode] || compareByDeadline;
  if (!doneLast) return base;
  const isDone = r => APP_CONFIG.doneStatuses.includes(r[APP_CONFIG.statusField]);
  return (a, b) => (isDone(a) - isDone(b)) || base(a, b);
}

/**
 * 画面に出すレコード（絞り込み・検索・並べ替え済み）を返す。
 * @returns {RecordItem[]}
 */
function getVisibleRecords() {
  return getRecordsIgnoringDate()
    .filter(r => dateFilter === DATE_FILTER_NONE || r[APP_CONFIG.deadlineField] === dateFilter)
    .sort(getComparator());
}

/**
 * 状態タブ・検索だけを適用したレコード（日付の絞り込みはしない、並べ替えもしない）。
 * カレンダーの件数表示に使う（日付を選んでも他の日の点が消えないように）。
 * @returns {RecordItem[]}
 */
function getRecordsIgnoringDate() {
  const terms = searchText.trim().toLowerCase().split(SEARCH_SPLIT_PATTERN).filter(Boolean);
  return records
    .filter(r => filterStatus === STATUS_ALL || r[APP_CONFIG.statusField] === filterStatus)
    .filter(r => matchesSearch(r, terms));
}

/* =====================================================
   表示設定（並び順）の保存・読み込み
===================================================== */

/**
 * 並び順の設定を読み込み、select とチェックボックスに反映する。
 * @returns {void}
 */
function loadViewPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_PREFS_STORAGE_KEY) || "{}");
    if (SORT_MODES.some(m => m.value === saved.sortMode)) sortMode = saved.sortMode;
    if (typeof saved.doneLast === "boolean") doneLast = saved.doneLast;
    if (typeof saved.calendarOpen === "boolean") calendarOpen = saved.calendarOpen;
  } catch (e) {
    console.warn("表示設定の読み込みに失敗しました:", e);
  }
  sortSelectEl.value = sortMode;
  doneLastCheckEl.checked = doneLast;
}

/**
 * 並び順の設定を保存する（失敗しても動作は続ける）。
 * @returns {void}
 */
function saveViewPrefs() {
  try {
    localStorage.setItem(VIEW_PREFS_STORAGE_KEY, JSON.stringify({ sortMode, doneLast, calendarOpen }));
  } catch (e) {
    console.warn("表示設定の保存に失敗しました:", e);
  }
}

/**
 * 並び順の select に選択肢を入れる（起動時に1回）。
 * @returns {void}
 */
function buildSortOptions() {
  SORT_MODES.forEach(m => {
    const opt = document.createElement("option");
    opt.value = m.value;
    opt.textContent = m.label;
    sortSelectEl.appendChild(opt);
  });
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
  updateStatusTabsFade();
}

/**
 * スクロール位置の誤差（px）。小数ピクセルの丸めで端判定がぶれないように使う。
 * @type {number}
 */
const SCROLL_EDGE_TOLERANCE_PX = 2;

/**
 * 状態タブ列の左右に「まだタブが隠れている」フェードを付け外しする。
 * スクロールできない幅（PC など）ではどちらも外す。
 * @returns {void}
 */
function updateStatusTabsFade() {
  const { scrollLeft, scrollWidth, clientWidth } = statusTabsEl;
  const maxScroll = scrollWidth - clientWidth;
  statusTabsEl.classList.toggle("has-more-start", scrollLeft > SCROLL_EDGE_TOLERANCE_PX);
  statusTabsEl.classList.toggle("has-more-end", maxScroll - scrollLeft > SCROLL_EDGE_TOLERANCE_PX);
}

/* =====================================================
   描画 ── 一覧カード
===================================================== */

/**
 * 省略表示だと隠れてしまいそうな長さか（行数または文字数で判定）。
 * @param {string} text
 * @returns {boolean}
 */
function isLongText(text) {
  return text.split("\n").length > TEXTAREA_PREVIEW_LINES || text.length > TEXTAREA_PREVIEW_MAX_CHARS;
}

/**
 * 省略表示の「もっと見る / 閉じる」切替ボタンを作る。
 * @param {HTMLElement} textEl - 省略表示している要素（.clamp-text）
 * @returns {HTMLButtonElement}
 */
function buildExpandButton(textEl) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "expand-btn";
  btn.textContent = "もっと見る";
  btn.setAttribute("aria-expanded", "false");
  btn.addEventListener("click", () => {
    const expanded = textEl.classList.toggle("is-expanded");
    btn.textContent = expanded ? "閉じる" : "もっと見る";
    btn.setAttribute("aria-expanded", String(expanded));
  });
  return btn;
}

/**
 * カードに出す URL の短い表記を作る。
 * 「www.」と末尾の「/」を省いたドメイン＋短く切ったパスにする
 * （例: https://www.example.co.jp/recruit/intern/2027/detail?id=1 → example.co.jp/recruit/intern/…）。
 * URL として解釈できなければ、元の文字列をそのまま返す。
 * @param {string} value - URL_PATTERN を満たす文字列
 * @returns {string}
 */
function formatUrlLabel(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch (e) {
    return value;
  }
  const host = parsed.hostname.replace(/^www\./i, "");
  let rest = `${parsed.pathname}${parsed.search}`.replace(/\/$/, "");
  try {
    rest = decodeURI(rest); // 日本語のパスを %E3… ではなく読める形に
  } catch (e) { /* 壊れたエスケープはそのまま */ }
  if (rest.length > URL_LABEL_MAX_PATH_CHARS) {
    rest = rest.slice(0, URL_LABEL_MAX_PATH_CHARS) + ELLIPSIS;
  }
  return host + rest;
}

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
    a.textContent = formatUrlLabel(value);
    a.title = value; // 長押し・マウスオーバーで全体を確認できるように
    dd.appendChild(a);
  } else if (field.type === "date") {
    dd.textContent = formatDate(value);
  } else if (field.type === "textarea") {
    const textEl = document.createElement("div");
    textEl.className = "clamp-text";
    textEl.textContent = value;
    dd.appendChild(textEl);
    if (isLongText(value)) dd.appendChild(buildExpandButton(textEl));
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
  li.dataset.id = record.id; // 「近い締切」チップからの移動先を探すため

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
   描画 ── 近い締切のまとめ
===================================================== */

/**
 * 今日〜UPCOMING_DAYS 日以内に締切がある未完了のレコードを、締切が近い順に返す。
 * 絞り込み・検索に関係なく全レコードから選ぶ（見落とし防止のため）。
 * @returns {RecordItem[]}
 */
function getUpcomingRecords() {
  return records
    .filter(r => {
      if (APP_CONFIG.doneStatuses.includes(r[APP_CONFIG.statusField])) return false;
      const days = daysUntil(r[APP_CONFIG.deadlineField]);
      return days !== null && days >= 0 && days <= UPCOMING_DAYS;
    })
    .sort(compareByDeadline)
    .slice(0, UPCOMING_MAX_ITEMS);
}

/**
 * 「近い締切」まとめ（横並びのチップ）を描画する。0件なら隠す。
 * @returns {void}
 */
function renderUpcoming() {
  const upcoming = getUpcomingRecords();
  upcomingStripEl.hidden = upcoming.length === 0;
  upcomingListEl.innerHTML = "";
  if (upcoming.length === 0) return;

  upcomingTitleEl.textContent = `${UPCOMING_DAYS}日以内の${getField(APP_CONFIG.deadlineField).label}`;
  upcoming.forEach(r => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `upcoming-chip is-${getUrgency(r)}`;

    const days = document.createElement("span");
    days.className = "upcoming-days";
    days.textContent = formatDaysLeft(daysUntil(r[APP_CONFIG.deadlineField]));
    const title = document.createElement("span");
    title.className = "upcoming-name";
    title.textContent = r[APP_CONFIG.titleField] || "（無題）";

    btn.append(days, title);
    btn.setAttribute("aria-label", `${title.textContent}（${days.textContent}）のカードへ移動`);
    btn.addEventListener("click", () => scrollToCard(r.id));
    li.appendChild(btn);
    upcomingListEl.appendChild(li);
  });
}

/**
 * 指定 id のカードまでスクロールして一時的に強調する。
 * 絞り込みや検索で隠れているときは、絞り込みを解除してから移動する。
 * @param {string} id
 * @returns {void}
 */
function scrollToCard(id) {
  const findCard = () => recordListEl.querySelector(`[data-id="${CSS.escape(id)}"]`);
  let card = findCard();
  if (!card) {
    filterStatus = STATUS_ALL;
    searchText = "";
    searchInputEl.value = "";
    render();
    card = findCard();
    if (!card) return;
    showToast("絞り込みを解除しました");
  }
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  card.classList.add("is-highlighted");
  setTimeout(() => card.classList.remove("is-highlighted"), CARD_HIGHLIGHT_MS);
}

/* =====================================================
   描画 ── エントリーポイント
===================================================== */

/**
 * ブラウザのタブ名の先頭に付ける件数の書式。例：(2) インターン管理
 * @param {number} count
 * @returns {string}
 */
const formatTitleBadge = count => `(${count}) `;

/**
 * ブラウザのタブ名（document.title）を更新する。
 * 締切が近いものがあれば件数を先頭に付け、別のタブを見ていても気づけるようにする。
 * @param {number} soonCount - APP_CONFIG.soonDays 日以内に締切のレコード数
 * @returns {void}
 */
function updateDocumentTitle(soonCount) {
  document.title = (soonCount > 0 ? formatTitleBadge(soonCount) : "") + APP_CONFIG.appTitle;
}

/**
 * 状態タブ・概要・一覧をすべて描画し直す。
 * 状態変数（records / filterStatus / searchText）を変えたら必ず呼ぶ。
 * @returns {void}
 */
function render() {
  renderStatusTabs();
  renderUpcoming();
  renderCalendar();
  renderDateFilterBar();

  const visible = getVisibleRecords();

  // 概要：締切が近いものの件数
  const soonCount = records.filter(r => getUrgency(r) === URGENCY.SOON).length;
  summaryTextEl.textContent =
    `${records.length}件` + (soonCount ? ` ／ ${APP_CONFIG.soonDays}日以内に締切 ${soonCount}件` : "");
  updateDocumentTitle(soonCount);

  // 空状態
  if (records.length === 0) {
    emptyHintEl.textContent = `まだ${APP_CONFIG.itemName}がありません。右下の ＋ から追加してください。`;
  } else if (visible.length === 0) {
    emptyHintEl.textContent = dateFilter !== DATE_FILTER_NONE
      ? `${formatDate(dateFilter)} の${getField(APP_CONFIG.deadlineField).label}はありません。「＋ この日に追加」から登録できます。`
      : "条件に合うものがありません。";
  }
  emptyHintEl.hidden = visible.length > 0;

  recordListEl.innerHTML = "";
  visible.forEach(r => recordListEl.appendChild(buildCard(r)));
}

/* =====================================================
   描画 ── 締切カレンダー
===================================================== */

/**
 * 締切日ごとの件数と、その日の一番急ぎの緊急度をまとめる。
 * @param {RecordItem[]} list
 * @returns {Map<string, {count: number, urgency: string}>} キーは "YYYY-MM-DD"
 */
function countByDeadline(list) {
  /** 緊急度の強さ（大きいほど目立たせる） */
  const rank = { [URGENCY.DONE]: 0, [URGENCY.NORMAL]: 1, [URGENCY.SOON]: 2, [URGENCY.OVERDUE]: 3 };
  const map = new Map();
  list.forEach(r => {
    const key = r[APP_CONFIG.deadlineField];
    if (!parseDateStr(key)) return;
    const urgency = getUrgency(r);
    const cur = map.get(key);
    if (!cur) {
      map.set(key, { count: 1, urgency });
      return;
    }
    cur.count += 1;
    if (rank[urgency] > rank[cur.urgency]) cur.urgency = urgency;
  });
  return map;
}

/**
 * 月表示のカレンダーを描画する。閉じているときは何もしない。
 * 締切がある日は件数の点を出し、押すとその日の分だけ一覧に表示する。
 * @returns {void}
 */
function renderCalendar() {
  calendarPanelEl.hidden = !calendarOpen;
  calendarToggleBtnEl.setAttribute("aria-expanded", String(calendarOpen));
  if (!calendarOpen) return;

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  calendarMonthLabelEl.textContent = `${year}年${month + 1}月`;

  const counts = countByDeadline(getRecordsIgnoringDate());
  const todayStr = toDateStr(getToday());
  const firstWeekday = new Date(year, month, 1).getDay();
  const deadlineLabel = getField(APP_CONFIG.deadlineField).label;

  calendarGridEl.innerHTML = "";
  CALENDAR_WEEKDAYS.forEach((w, i) => {
    const head = document.createElement("div");
    head.className = "calendar-weekday" + (i === 0 ? " is-sun" : i === 6 ? " is-sat" : "");
    head.textContent = w;
    calendarGridEl.appendChild(head);
  });

  for (let i = 0; i < CALENDAR_CELL_COUNT; i++) {
    const date = new Date(year, month, 1 - firstWeekday + i);
    const dateStr = toDateStr(date);
    const info = counts.get(dateStr);

    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "calendar-day";
    cell.dataset.date = dateStr;
    if (date.getMonth() !== month) cell.classList.add("is-other-month");
    if (dateStr === todayStr) cell.classList.add("is-today");
    if (dateStr === dateFilter) cell.classList.add("is-selected");
    cell.setAttribute("aria-pressed", String(dateStr === dateFilter));

    const num = document.createElement("span");
    num.className = "calendar-day-num";
    num.textContent = date.getDate();
    cell.appendChild(num);

    if (info) {
      const dot = document.createElement("span");
      dot.className = `calendar-dot is-${info.urgency}`;
      dot.textContent = info.count;
      cell.appendChild(dot);
      cell.setAttribute("aria-label", `${formatDate(dateStr)} ${deadlineLabel} ${info.count}件`);
    } else {
      // 何もない日も押せる（選ぶと「この日に追加」ボタンから、その日付で登録できる）
      cell.classList.add("is-empty");
      cell.setAttribute("aria-label", `${formatDate(dateStr)} ${deadlineLabel}なし`);
    }
    calendarGridEl.appendChild(cell);
  }
}

/**
 * 「◯/◯ の締切だけ表示中」バーを描画する。
 * @returns {void}
 */
function renderDateFilterBar() {
  dateFilterBarEl.hidden = dateFilter === DATE_FILTER_NONE;
  if (dateFilter === DATE_FILTER_NONE) return;
  dateFilterTextEl.textContent = `${formatDate(dateFilter)} の${getField(APP_CONFIG.deadlineField).label}だけ表示中`;
}

/**
 * カレンダーの日付が押されたら、その日で絞り込む（同じ日をもう一度押すと解除）。
 * カレンダーは描き直しのたびに作り直すので、親の calendarGridEl で受け取る（イベント委譲）。
 * @param {MouseEvent} event
 * @returns {void}
 */
function handleCalendarDayClick(event) {
  const cell = event.target.closest(".calendar-day");
  if (!cell) return;
  dateFilter = cell.dataset.date === dateFilter ? DATE_FILTER_NONE : cell.dataset.date;
  render();
}

/**
 * カレンダーの表示月を前後に動かす。
 * @param {number} delta - -1 で前の月、+1 で次の月
 * @returns {void}
 */
function shiftCalendarMonth(delta) {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + delta, 1);
  renderCalendar();
}

/**
 * カレンダーを開閉する。閉じたときは日付の絞り込みも解除する。
 * @returns {void}
 */
function toggleCalendar() {
  calendarOpen = !calendarOpen;
  if (!calendarOpen) dateFilter = DATE_FILTER_NONE;
  saveViewPrefs();
  render();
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
    if (field.type === "url") {
      // 「タイトル https://…」のような貼り付けは、入力欄を離れたときに URL だけにする
      input.addEventListener("blur", () => {
        input.value = normalizeUrlInput(input.value);
        updateTitleSuggestion();
      });
      input.addEventListener("input", updateTitleSuggestion);
    }

    wrap.append(label, input);
    if (field.key === APP_CONFIG.titleField && APP_CONFIG.suggestTitleFromUrl) {
      wrap.appendChild(buildTitleSuggestButton(input));
      input.addEventListener("input", updateTitleSuggestion);
    }
    formFieldsEl.appendChild(wrap);
  });
}

/* =====================================================
   見出し項目の候補（URL のドメインから）
===================================================== */

/**
 * 見出し項目の下に出す「候補：◯◯ を入れる」ボタンを作る（最初は非表示）。
 * @param {HTMLInputElement} titleInput - 見出し項目の入力欄
 * @returns {HTMLButtonElement}
 */
function buildTitleSuggestButton(titleInput) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "titleSuggestBtn";
  btn.className = "title-suggest";
  btn.hidden = true;
  btn.addEventListener("click", () => {
    titleInput.value = btn.dataset.value || "";
    btn.hidden = true;
    titleInput.focus();
  });
  return btn;
}

/**
 * URL の文字列からサイトを表す情報を取り出す。
 * 例：https://recruit.sample-tech.co.jp/intern → { name: "sample-tech", siteKey: "sample-tech.co.jp" }
 * 就活サイトなど TITLE_SUGGEST_IGNORED_HOSTS のドメインや、URL でないときは null。
 * @param {string} urlText
 * @returns {{name: string, siteKey: string}|null} name: 見出し候補にする名前部分 / siteKey: 同じ企業のサイトか比べる鍵
 */
function parseSiteFromUrl(urlText) {
  const value = normalizeUrlInput(String(urlText || ""));
  if (!URL_PATTERN.test(value)) return null;
  let host;
  try {
    host = new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (!host || /^[\d.]+$/.test(host) || host === "localhost") return null;
  if (TITLE_SUGGEST_IGNORED_HOSTS.some(h => host === h || host.endsWith("." + h))) return null;

  let labels = host.split(".");
  let suffix = "";
  // 末尾（co.jp / com など）を、ドメイン名が1つ以上残る範囲で取り除く
  for (const candidate of TITLE_SUGGEST_SUFFIXES) {
    const parts = candidate.split(".");
    const tail = labels.slice(-parts.length).join(".");
    if (labels.length > parts.length && tail === candidate) {
      labels = labels.slice(0, -parts.length);
      suffix = candidate;
      break;
    }
  }
  // 先頭の www / recruit などを取り除く
  while (labels.length > 1 && TITLE_SUGGEST_SUBDOMAINS.includes(labels[0])) labels.shift();
  // 残りのうち一番右（登録ドメインの名前部分）を候補にする
  const name = labels[labels.length - 1] || "";
  if (!name) return null;
  return { name, siteKey: suffix ? `${name}.${suffix}` : name };
}

/**
 * URL の文字列から見出し（企業名など）の候補を作る。
 * 例：https://recruit.sample-tech.co.jp/intern → "sample-tech"
 * @param {string} urlText
 * @returns {string} 候補がなければ空文字
 */
function suggestTitleFromUrl(urlText) {
  const site = parseSiteFromUrl(urlText);
  return site ? site.name : "";
}

/**
 * 同じサイト（siteKey が同じ URL）を持つ登録済みレコードの見出し（企業名）を探す。
 * 複数あれば最後に更新したものを使う。編集中のレコード自身は除く。
 * 「sample-tech」より「株式会社サンプルテック」のように、自分で入れた表記をそろえて使えるようにするため。
 * @param {string} urlText
 * @returns {string} 見つからなければ空文字
 */
function findTitleFromSameSite(urlText) {
  const site = parseSiteFromUrl(urlText);
  const urlField = APP_CONFIG.fields.find(f => f.type === "url");
  if (!site || !urlField) return "";
  let best = null;
  for (const record of records) {
    if (record.id === editingId) continue;
    const title = String(record[APP_CONFIG.titleField] || "").trim();
    if (!title) continue;
    const other = parseSiteFromUrl(record[urlField.key]);
    if (!other || other.siteKey !== site.siteKey) continue;
    if (!best || (record.updatedAt || 0) > (best.updatedAt || 0)) best = record;
  }
  return best ? String(best[APP_CONFIG.titleField]).trim() : "";
}

/**
 * 見出し項目が空で、URL 欄からの候補があるときだけ候補ボタンを表示する。
 * 同じサイトの登録済みレコードがあればその見出しを優先し、なければドメイン名を候補にする。
 * suggestTitleFromUrl が無効なプリセットでは何もしない。
 * @returns {void}
 */
function updateTitleSuggestion() {
  const btn = document.getElementById("titleSuggestBtn");
  if (!btn) return;
  const titleInput = editFormEl.elements[APP_CONFIG.titleField];
  const urlField = APP_CONFIG.fields.find(f => f.type === "url");
  const urlText = urlField && !titleInput.value.trim() ? editFormEl.elements[urlField.key].value : "";
  const fromRecords = urlText ? findTitleFromSameSite(urlText) : "";
  const candidate = fromRecords || (urlText ? suggestTitleFromUrl(urlText) : "");
  btn.hidden = !candidate;
  btn.dataset.value = candidate;
  btn.textContent = !candidate
    ? ""
    : fromRecords
      ? `候補：「${candidate}」を入れる（${TITLE_SUGGEST_FROM_RECORDS_NOTE}）`
      : `候補：「${candidate}」を入れる`;
}

/**
 * URL 欄の入力を整える。前後の空白を除き、URL そのものでなければ文中の最初の URL を取り出す。
 * URL が見つからなければ（空白を除いた）入力をそのまま返し、validate() でエラーにする。
 * @param {string} text
 * @returns {string}
 */
function normalizeUrlInput(text) {
  const trimmed = text.trim();
  if (!trimmed || URL_PATTERN.test(trimmed)) return trimmed;
  const found = trimmed.match(URL_IN_TEXT_PATTERN);
  return found ? found[0] : trimmed;
}

/**
 * フォームの入力値を {key: 値} で取り出す（前後の空白は除く。URL 欄は normalizeUrlInput で整える）。
 * @returns {Object<string, string>}
 */
function readForm() {
  const values = {};
  APP_CONFIG.fields.forEach(f => {
    const raw = editFormEl.elements[f.key].value;
    values[f.key] = f.type === "url" ? normalizeUrlInput(raw) : raw.trim();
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
      input.value = getDefaultFieldValue(f);
    }
  });

  updateTitleSuggestion();
  editDialogEl.showModal();
  editFormEl.elements[APP_CONFIG.fields[0].key].focus();
}

/**
 * 新規追加のときの入力欄の初期値。
 * select は最初の選択肢、締切はカレンダーで日付を選んでいればその日付、それ以外は空。
 * @param {FieldDef} field
 * @returns {string}
 */
function getDefaultFieldValue(field) {
  if (field.type === "select") return field.options[0];
  if (field.key === APP_CONFIG.deadlineField && dateFilter !== DATE_FILTER_NONE) return dateFilter;
  return "";
}

/**
 * ダイアログを閉じる。
 * @returns {void}
 */
function closeDialog() {
  editDialogEl.close(); // editingId のリセットは "close" イベントで行う
}

/* =====================================================
   重複登録のチェック
===================================================== */

/**
 * 重複チェック用に値をそろえる。
 * 全角・半角（NFKC）と大文字小文字をそろえ、空白を除く。URL は # 以降と末尾の / も除く。
 * @param {FieldDef} field
 * @param {string} value
 * @returns {string}
 */
function normalizeForDuplicate(field, value) {
  let v = normalizeDuplicateText(value);
  if (field.type === "url") v = v.replace(DUPLICATE_URL_TRIM_PATTERN, "");
  return removeDuplicateIgnoreWords(field.key, v);
}

/**
 * 重複チェック用の基本のそろえ方（NFKC・小文字化・空白除去）。
 * 値と無視する語（duplicateIgnoreWords）の両方に同じ処理をかけるために分けている。
 * @param {string} text
 * @returns {string}
 */
function normalizeDuplicateText(text) {
  return String(text || "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

/**
 * APP_CONFIG.duplicateIgnoreWords で指定された語（「株式会社」「(株)」など）を取り除く。
 * NFKC をかけてから比べるので「㈱」「（株）」も「(株)」として扱われる。
 * 取り除くと空になる場合（企業名が「株式会社」だけ等）は元の値のまま返す。
 * @param {string} key - 項目の key
 * @param {string} normalized - normalizeDuplicateText 済みの値
 * @returns {string}
 */
function removeDuplicateIgnoreWords(key, normalized) {
  const words = (APP_CONFIG.duplicateIgnoreWords || {})[key];
  if (!Array.isArray(words) || words.length === 0 || !normalized) return normalized;
  let v = normalized;
  for (const word of words) {
    const w = normalizeDuplicateText(word);
    if (w) v = v.split(w).join("");
  }
  return v || normalized;
}

/**
 * 1つの項目の組み合わせ（APP_CONFIG.duplicateKeys の要素）で、2つの値が重複しているか。
 * 組み合わせの項目がすべて同じで、かつどれか1つは空でないときに重複とみなす。
 * @param {string[]} keys
 * @param {Object<string, string>} a
 * @param {Object<string, string>} b
 * @returns {boolean}
 */
function isDuplicateByKeys(keys, a, b) {
  let hasValue = false;
  for (const key of keys) {
    const field = getField(key);
    if (!field) return false; // 設定ミス（存在しない key）は確認しない
    const va = normalizeForDuplicate(field, a[key]);
    if (va !== normalizeForDuplicate(field, b[key])) return false;
    if (va) hasValue = true;
  }
  return hasValue;
}

/**
 * 保存しようとしている値と重複する既存レコードを探す。
 * 編集のときは自分自身を除き、さらに「値を変えた組み合わせ」だけを調べる
 * （もともと重複していたものを、関係ない項目の編集のたびに聞かないため）。
 * @param {Object<string, string>} values - 保存しようとしている値
 * @param {RecordItem|null} original      - 編集前のレコード（新規なら null）
 * @returns {{record: RecordItem, keys: string[]}[]} 見つかったレコードと、一致した組み合わせ
 */
function findDuplicates(values, original) {
  const keySets = (APP_CONFIG.duplicateKeys || []).filter(keys =>
    !original || keys.some(k => (original[k] || "") !== values[k])
  );
  if (keySets.length === 0) return [];

  const found = [];
  for (const record of records) {
    if (original && record.id === original.id) continue;
    const keys = keySets.find(ks => isDuplicateByKeys(ks, values, record));
    if (keys) found.push({ record, keys });
  }
  return found;
}

/**
 * 重複が見つかったときに保存してよいか確認する。
 * @param {{record: RecordItem, keys: string[]}[]} duplicates
 * @returns {boolean} 保存してよければ true
 */
function confirmDuplicates(duplicates) {
  const lines = duplicates.slice(0, DUPLICATE_LIST_MAX_ITEMS).map(({ record, keys }) => {
    const name = [record[APP_CONFIG.titleField], record[APP_CONFIG.subtitleField]].filter(Boolean).join(" / ") || "（無題）";
    const labels = keys.map(k => getField(k).label).join("・");
    return `・${name}（${labels}が同じ）`;
  });
  const rest = duplicates.length - lines.length;
  if (rest > 0) lines.push(`ほか ${rest} 件`);
  return window.confirm(`似た${APP_CONFIG.itemName}がすでに登録されています。\n${lines.join("\n")}\n\nそれでも保存しますか？`);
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

  const original = editingId ? records.find(r => r.id === editingId) || null : null;
  const duplicates = findDuplicates(values, original);
  if (duplicates.length > 0 && !confirmDuplicates(duplicates)) return; // フォームは開いたまま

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
 * @property {string}       [presetId] - 書き出したときの用途の ID（案内表示用。旧ファイルにはない）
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
    presetId: APP_PRESET.id,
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
 * 別の用途のファイルを読み込もうとしたときのエラー。
 * どの用途のファイルかが分かれば preset に入れて、切替を案内できるようにする。
 */
class OtherPresetBackupError extends Error {
  /**
   * @param {Preset|null} preset - ファイルの用途（登録済みのプリセットに見つからなければ null）
   */
  constructor(preset) {
    super(preset ? `「${preset.label}」用のファイルです` : "別の用途（設定）のデータです");
    this.name = "OtherPresetBackupError";
    /** @type {Preset|null} */
    this.preset = preset;
  }
}

/**
 * 書き出しファイルの storageKey（なければ presetId）から、登録済みのプリセットを探す。
 * @param {BackupFile} data
 * @returns {Preset|null}
 */
function findPresetForBackup(data) {
  return APP_CONFIG_PRESETS.find(p => p.config.storageKey === data.storageKey)
    || APP_CONFIG_PRESETS.find(p => p.id === data.presetId)
    || null;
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
    throw new OtherPresetBackupError(findPresetForBackup(data));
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
 * 読み込むレコードのうち、新しく追加されるもの（同じ id がないもの）で、
 * 既存のレコードと duplicateKeys で重複するものの件数を数える。
 * 同じ id のものは上書き・据え置きになるので数えない。
 * @param {RecordItem[]} incoming
 * @returns {number}
 */
function countImportDuplicates(incoming) {
  const keySets = APP_CONFIG.duplicateKeys || [];
  if (keySets.length === 0) return 0;
  const existingIds = new Set(records.map(r => r.id));
  return incoming.filter(item =>
    !existingIds.has(item.id) &&
    records.some(r => keySets.some(keys => isDuplicateByKeys(keys, item, r)))
  ).length;
}

/**
 * 読み込み前の確認文。似たデータがあれば件数を添える（取り込みは止めない）。
 * @param {RecordItem[]} incoming
 * @returns {string}
 */
function buildImportConfirmMessage(incoming) {
  let message = `${incoming.length}件のデータを読み込みます（同じデータは新しい方で上書き）。`;
  const dupCount = countImportDuplicates(incoming);
  if (dupCount > 0) {
    message += `\nうち ${dupCount}件は似た${APP_CONFIG.itemName}がすでに登録されています（別のデータとして追加されます）。`;
  }
  return `${message}\nよろしいですか？`;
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
    if (!window.confirm(buildImportConfirmMessage(incoming))) return;
    const { added, updated } = mergeRecords(incoming);
    persist();
    render();
    showToast(`追加 ${added}件・更新 ${updated}件`);
  } catch (err) {
    console.warn("読み込みエラー:", err);
    // 別の用途のファイル：その用途に切り替えるか確認する（切替後にもう一度読み込んでもらう）
    if (err instanceof OtherPresetBackupError && err.preset) {
      const ok = window.confirm(
        `${err.message}。用途を「${err.preset.label}」に切り替えますか？\n（切り替えたあと、もう一度「読み込み」からファイルを選んでください）`
      );
      if (ok) switchPreset(err.preset.id);
      return;
    }
    showToast(err instanceof SyntaxError ? "JSON の形式が正しくありません" : err.message, "error");
  }
}

/* =====================================================
   用途（プリセット）の切替
===================================================== */

/**
 * 用途の切替メニューを作る。プリセットが1つだけなら出さない。
 * @returns {void}
 */
function buildPresetSwitch() {
  if (APP_CONFIG_PRESETS.length < 2) {
    presetSwitchEl.hidden = true;
    return;
  }
  presetSelectEl.innerHTML = "";
  APP_CONFIG_PRESETS.forEach(preset => {
    const opt = document.createElement("option");
    opt.value = preset.id;
    opt.textContent = preset.label;
    presetSelectEl.appendChild(opt);
  });
  presetSelectEl.value = APP_PRESET.id;
  presetSwitchEl.hidden = false;
}

/**
 * 用途を切り替える。設定は読み込み時に決まる定数なので、URL を変えて読み直す。
 * データは用途ごとに別の storageKey に保存されているので混ざらない。
 * @param {string} presetId
 * @returns {void}
 */
function switchPreset(presetId) {
  if (presetId === APP_PRESET.id) return;
  try {
    localStorage.setItem(PRESET_STORAGE_KEY, presetId);
  } catch (e) { /* 保存できなくても URL で切り替わる */ }
  const url = new URL(window.location.href);
  url.searchParams.set(PRESET_QUERY_PARAM, presetId);
  window.location.href = url.toString();
}

/* =====================================================
   イベントリスナー
===================================================== */

presetSelectEl.addEventListener("change", e => switchPreset(e.target.value));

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

sortSelectEl.addEventListener("change", e => {
  sortMode = e.target.value;
  saveViewPrefs();
  render();
});

doneLastCheckEl.addEventListener("change", e => {
  doneLast = e.target.checked;
  saveViewPrefs();
  render();
});

searchInputEl.addEventListener("input", e => {
  searchText = e.target.value;
  render();
});

calendarToggleBtnEl.addEventListener("click", toggleCalendar);
calendarPrevBtnEl.addEventListener("click", () => shiftCalendarMonth(-1));
calendarNextBtnEl.addEventListener("click", () => shiftCalendarMonth(1));
calendarGridEl.addEventListener("click", handleCalendarDayClick);
// 選んだ日付を締切に入れてフォームを開く（openDialog → getDefaultFieldValue が dateFilter を使う）
dateFilterAddBtnEl.addEventListener("click", () => openDialog());
dateFilterClearBtnEl.addEventListener("click", () => {
  dateFilter = DATE_FILTER_NONE;
  render();
});

statusTabsEl.addEventListener("scroll", updateStatusTabsFade, { passive: true });
window.addEventListener("resize", updateStatusTabsFade);

// 画面に戻ったとき：別タブでの変更を読み直し、日付が変わっていれば「あと◯日」・まとめ・タブ名を今日基準に
document.addEventListener("visibilitychange", handleVisibilityChange);

/**
 * タブ・アプリが表示に戻ったら、保存データを読み直して描き直す。
 * 編集ダイアログを開いている間は、入力中の内容と食い違わないよう何もしない。
 * @returns {void}
 */
function handleVisibilityChange() {
  if (document.visibilityState !== "visible" || editDialogEl.open) return;
  records = RecordStorage.load(APP_CONFIG.storageKey);
  render();
}

/* =====================================================
   初期化
===================================================== */

appTitleEl.textContent = APP_CONFIG.appTitle;
document.getElementById("doneLastText").textContent = APP_CONFIG.doneLastLabel || "終わったものを下へ";
records = RecordStorage.load(APP_CONFIG.storageKey);
buildPresetSwitch();
buildFormFields();
buildSortOptions();
loadViewPrefs();
render();
