# Day Wrap

Calmly close out your day in 30 seconds. **Day Wrap** presents your due and overdue tasks **one card at a time** so you can complete, move to tomorrow, defer, drop, or keep each item in a single tap — with full **Undo** and an optional end-of-day wrap-up log.

Completely **standalone** (no Daily Notes or Tasks plugins required), desktop & mobile friendly, and available in **5 languages**: **English**, **Simplified Chinese (简体中文)**, **German (Deutsch)**, **Russian (Русский)**, and **Japanese (日本語)**.

![Day Wrap triage card](docs/screenshot.png)

---

## Features

- **Calm, focused one-card-at-a-time triage**: No overwhelming task lists — review one task at a time with a clean progress bar.
- **Five one-tap actions (plus keyboard shortcuts)**:
  - **Done (`D`)**: Marks `- [ ]` as `- [x]` directly in the source note.
  - **Tomorrow (`T`)**: Updates the task's due date to tomorrow (preserves your existing date format: `📅`, `[due:: ...]`, `due:`, `期限:`, `截止:`, `Frist:`, `срок:`).
  - **Defer (`W`)**: Pushes the task forward by your configured offset (default: `+7 days`).
  - **Drop (`X`)**: Marks the task as cancelled (`- [-]`) or completed with strikethrough (`- [x] ~~...~~`).
  - **Keep / Skip (`S`)**: Leaves the task untouched and moves to the next card.
- **Instant Undo (`Z`)**: Reverts the exact line in the source Markdown file if you tap the wrong button.
- **Safe source-note editing**: Checks line integrity before writing and automatically ignores frontmatter, code blocks, excluded folders (`Templates`), and ignore comments (`<!-- day-wrap-ignore -->`, `<!-- todays-home-ignore -->`).
- **Optional wrap-up summary log**: When all cards are triaged, review your daily stats and optionally save a short reflection to `Day Wrap Log.md` (created automatically, newest date on top).
- **Works seamlessly alongside Todays Home and Free Slots**: Plain Markdown edits mean every change is reflected everywhere immediately.

---

## Quick start

1. Install and enable **Day Wrap** in **Settings → Community plugins**.
2. Click the **moon icon** in the ribbon (or run `Day Wrap: Wrap up due and overdue tasks`).
3. Triage each card with buttons or keyboard shortcuts (`D` / `T` / `W` / `X` / `S` / `Z`).

---

## Commands

| Command | Action |
| :--- | :--- |
| `Day Wrap: Wrap up due and overdue tasks` | Triage tasks due today or overdue |
| `Day Wrap: Wrap up all open tasks` | Triage all open checkboxes across your scan scope |

---

## Support development

Day Wrap is free and open source under the MIT License. If it helps you end your day with a clearer mind, you can support ongoing maintenance here:

- [Buy Me a Coffee](https://buymeacoffee.com/taigakoizumi)

---

## 日本語概要

**Day Wrap** は、1日の終わりに**今日期限・期限切れの未完了タスクを1枚ずつカード形式で仕分けできる**、軽量・モバイル対応のプラグインです（他プラグイン不要・単体完結）。

- **完了（`D`）／明日へ（`T`）／7日後へ（`W`）／取り消し（`X`）／そのまま（`S`）** を1タップまたはショートカットで処理し、元ノートのMarkdownを安全に直接書き換えます（**元に戻す `Z`** 対応）。
- 既存の期限書式（`📅 YYYY-MM-DD`, `[due:: ...]`, `due:`, `期限:` 等）を維持したまま日付だけを更新し、終了時には任意で `Day Wrap Log.md` へ振り返りサマリーを保存できます。

---

## License

[MIT](LICENSE)
