/**
 * @file configs/intern.js
 * プリセット：インターン管理（既定）。
 * storageKey を変えると既存データが見えなくなるので変更しないこと。
 */

registerPreset({
  id: "intern",
  label: "インターン",
  config: {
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
    suggestTitleFromUrl: true,

    // 同じ URL、または同じ組み合わせのものを追加しようとしたら確認する
    duplicateKeys: [["url"], ["company", "role"]],
    // 重複チェックで企業名の「株式会社」「(株)」などの有無を無視する（「㈱」「（株）」も同じ扱い）
    duplicateIgnoreWords: { company: COMPANY_SUFFIX_WORDS },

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
  },
});
