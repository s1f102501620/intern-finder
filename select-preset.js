/**
 * @file select-preset.js
 * 登録済みのプリセットから今回使う用途を決め、グローバル定数 APP_CONFIG を作る。
 * configs/*.js をすべて読み込んだあと、storage.js / app.js より前に読み込むこと。
 */

/** 今回使う用途（切替メニューの選択状態にも使う） */
const APP_PRESET = resolvePreset();

/** 今回使う設定本体。app.js はこれだけを見る */
const APP_CONFIG = APP_PRESET.config;
