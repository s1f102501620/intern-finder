/**
 * @file storage.js
 * レコードの保存・読み込み（localStorage）。
 * 項目の中身には関知せず、「id を持つオブジェクトの配列」として扱う。
 */

/* =====================================================
   型定義
===================================================== */

/**
 * 保存される1件分のデータ。
 * id / createdAt / updatedAt 以外のプロパティは APP_CONFIG.fields の key で決まる。
 * @typedef {Object} RecordItem
 * @property {string} id         - 一意な識別子
 * @property {number} createdAt  - 作成日時（ミリ秒）
 * @property {number} updatedAt  - 更新日時（ミリ秒）
 */

/* =====================================================
   ストレージ操作
===================================================== */

const RecordStorage = {
  /**
   * localStorage からレコード一覧を読み込む。
   * 壊れたデータ・使えない環境（プライベートモード等）では空配列を返す。
   * @param {string} key - localStorage のキー
   * @returns {RecordItem[]}
   */
  load(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.warn("読み込みに失敗しました:", e);
      return [];
    }
  },

  /**
   * レコード一覧を localStorage に保存する。
   * @param {string} key
   * @param {RecordItem[]} records
   * @returns {boolean} 保存に成功したか
   */
  save(key, records) {
    try {
      localStorage.setItem(key, JSON.stringify(records));
      return true;
    } catch (e) {
      console.warn("保存に失敗しました:", e);
      return false;
    }
  },

  /**
   * 新しい一意な id を作る。
   * @returns {string}
   */
  createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  },
};
