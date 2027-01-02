/**
 * @file configs/job.js
 * プリセット：本選考（就活）管理。
 */

registerPreset({
  id: "job",
  label: "本選考",
  config: {
    appTitle: "本選考管理",
    itemName: "企業",
    storageKey: "job_hunting_records_v1",

    titleField: "company",
    subtitleField: "course",
    deadlineField: "deadline",
    statusField: "status",
    doneStatuses: ["内定", "お見送り", "辞退"],
    doneLastLabel: "結果が出たものを下へ",
    soonDays: 3,
    suggestTitleFromUrl: true,

    // 同じ URL、または同じ組み合わせのものを追加しようとしたら確認する
    duplicateKeys: [["url"], ["company", "course"]],
    // 重複チェックで企業名の「株式会社」「(株)」などの有無を無視する（「㈱」「（株）」も同じ扱い）
    duplicateIgnoreWords: { company: COMPANY_SUFFIX_WORDS },

    fields: [
      { key: "company",  label: "企業名",       type: "text",     required: true,  placeholder: "例：株式会社サンプル", searchable: true, showInCard: true },
      { key: "course",   label: "コース・職種", type: "text",     required: false, placeholder: "例：総合職（IT）", searchable: true, showInCard: true },
      { key: "deadline", label: "次の締切",     type: "date",     required: false, showInCard: true },
      {
        key: "status", label: "選考状況", type: "select", required: true, showInCard: true,
        options: ["気になる", "ES提出前", "ES提出済み", "Webテスト", "一次面接", "二次面接", "最終面接", "内定", "お見送り", "辞退"],
      },
      { key: "url",      label: "マイページURL", type: "url",     required: false, placeholder: "https://", showInCard: true },
      { key: "memo",     label: "メモ",          type: "textarea", required: false, placeholder: "志望動機、面接で聞かれたことなど", searchable: true, showInCard: true },
    ],
  },
});
