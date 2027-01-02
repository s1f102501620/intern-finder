/**
 * @file configs/event.js
 * プリセット：説明会・イベント管理。
 * 締切の代わりに「開催日」で並べる例。
 */

registerPreset({
  id: "event",
  label: "イベント",
  config: {
    appTitle: "イベント管理",
    itemName: "イベント",
    storageKey: "event_records_v1",

    titleField: "name",
    subtitleField: "organizer",
    deadlineField: "date",
    statusField: "status",
    doneStatuses: ["参加済み", "不参加"],
    doneLastLabel: "終わったものを下へ",
    soonDays: 2,

    // 同じ URL、または同じ組み合わせのものを追加しようとしたら確認する
    duplicateKeys: [["url"], ["name", "date"]],

    fields: [
      { key: "name",      label: "イベント名", type: "text",     required: true,  placeholder: "例：IT業界研究セミナー", searchable: true, showInCard: true },
      { key: "organizer", label: "主催",       type: "text",     required: false, placeholder: "例：株式会社サンプル", searchable: true, showInCard: true },
      { key: "date",      label: "開催日",     type: "date",     required: false, showInCard: true },
      {
        key: "status", label: "参加状況", type: "select", required: true, showInCard: true,
        options: ["気になる", "参加予定", "申込済み", "参加済み", "不参加"],
      },
      { key: "place",     label: "場所",       type: "text",     required: false, placeholder: "例：オンライン（Zoom）", searchable: true, showInCard: true },
      { key: "url",       label: "URL",        type: "url",      required: false, placeholder: "https://", showInCard: true },
      { key: "memo",      label: "メモ",       type: "textarea", required: false, placeholder: "持ち物、服装など", searchable: true, showInCard: true },
    ],
  },
});
