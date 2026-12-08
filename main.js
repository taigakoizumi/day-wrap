'use strict';

const {
  MarkdownView,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  getLanguage,
  normalizePath,
  setIcon,
} = require('obsidian');

const DATE_MS = 24 * 60 * 60 * 1000;
const SUPPORTED_LOCALES = ['en', 'zh', 'de', 'ru', 'ja'];
const WEEKDAYS = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
  de: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
  ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
  ja: ['日', '月', '火', '水', '木', '金', '土'],
};

const TASK_DEADLINE_RE = /((?:📅\s*|\[due::\s*|(?:due|期限|截止|frist|срок)\s*[:：]\s*))(\d{4}-\d{2}-\d{2})(?!\d)(\]?)/i;
const OPEN_TASK_LINE_RE = /^(\s*(?:[-*+]|\d+[.)])\s+\[) (\]\s+)(\S.*)$/;
const INLINE_TOKEN_RE = /(\[\[[^\]|]+(?:\|[^\]]+)?\]\]|\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))/g;

const DEFAULT_SETTINGS = {
  language: 'auto',
  defaultFilter: 'due', // 'due' | 'all'
  scanScope: 'vault', // 'vault' | 'folders'
  taskFolders: '',
  excludedFolders: 'Templates',
  excludeComments: '<!-- day-wrap-ignore -->, <!-- todays-home-ignore -->',
  dueDateFormat: 'emoji', // 'emoji' | 'dataview' | 'plain'
  deferDays: 7,
  dropStyle: 'cancel', // 'cancel' | 'strikethrough'
  logNotePath: 'Day Wrap Log.md',
};

const MESSAGES = {
  en: {
    pluginTitle: 'Day Wrap',
    ribbonTitle: 'Start Day Wrap',
    cmdOpenDue: 'Wrap up due and overdue tasks',
    cmdOpenAll: 'Wrap up all open tasks',
    modalTitle: 'Day Wrap',
    filterDue: 'Due & overdue',
    filterAll: 'All open',
    settingsTitle: 'Plugin settings',
    progressLabel: (cur, total) => `${cur} / ${total}`,
    overdueDays: n => `${n}d overdue`,
    dueToday: 'Due today',
    dueFuture: day => `Due ${day}`,
    noDueDate: 'No due date',
    openSourceBtn: 'Open note',
    openSourceTitle: (path, line) => `Open ${path} (line ${line})`,
    btnDone: 'Done',
    btnTomorrow: 'Tomorrow',
    btnDefer: days => `+${days} days`,
    btnDrop: 'Drop',
    btnSkip: 'Keep / Skip',
    btnUndo: 'Undo',
    shortcutHint: 'Keys: D Done · T Tomorrow · W Defer · X Drop · S Skip · Z Undo',
    emptyTitle: 'All clear for today!',
    emptyDescDue: 'No overdue or due-today tasks left to triage.',
    emptyDescAll: 'No open tasks found in your scan scope.',
    switchToAllBtn: 'Review all open tasks',
    summaryTitle: 'Day wrapped up',
    summarySubtitle: 'Your task list is tidy and ready for tomorrow.',
    statDone: 'Completed',
    statTomorrow: 'Moved to tomorrow',
    statDefer: days => `Deferred (+${days}d)`,
    statDrop: 'Dropped',
    statSkip: 'Kept as-is',
    reflectionLabel: 'Optional wrap-up note',
    reflectionPlaceholder: 'One highlight, takeaway, or focus for tomorrow…',
    btnSaveLog: 'Save wrap-up log',
    btnClose: 'Close',
    noticeLogSaved: path => `Saved wrap-up to ${path}.`,
    noticeLogFailed: 'Could not save wrap-up log.',
    noticeConflict: 'Source note changed externally — skipped to avoid overwriting.',
    noticeUndoOk: 'Undid last action.',
    noticeUndoFail: 'Could not undo because the source note changed.',
    logHeadingDone: 'Completed',
    logHeadingTomorrow: 'Moved to tomorrow',
    logHeadingDefer: 'Deferred',
    logHeadingDrop: 'Dropped',
    logHeadingNote: 'Reflection',
    // Settings (Sentence case)
    settingsGeneralHeading: 'General',
    settingsLanguageName: 'Display language',
    settingsLanguageDesc: 'Choose the interface language or follow the app setting.',
    settingsLanguageAuto: 'Auto (follow app language)',
    settingsLanguageEn: 'English',
    settingsLanguageZh: '简体中文 (Simplified Chinese)',
    settingsLanguageDe: 'Deutsch (German)',
    settingsLanguageRu: 'Русский (Russian)',
    settingsLanguageJa: '日本語 (Japanese)',
    settingsDefaultFilterName: 'Default triage view',
    settingsDefaultFilterDesc: 'Tasks shown when opening Day Wrap from the ribbon.',
    settingsScopeName: 'Task scan scope',
    settingsScopeDesc: 'Choose which notes are scanned for open tasks.',
    settingsScopeVault: 'Entire vault (excluding excluded folders)',
    settingsScopeFolders: 'Specified folders only',
    settingsTaskFoldersName: 'Task folders',
    settingsTaskFoldersDesc: 'Folders to scan when scope is set to specified folders (one per line or comma-separated).',
    settingsExcludedFoldersName: 'Excluded folders',
    settingsExcludedFoldersDesc: 'Folders to skip during scanning (one per line or comma-separated).',
    settingsExcludeCommentsName: 'Section ignore comments',
    settingsExcludeCommentsDesc: 'Comma-separated HTML comments placed below a heading to ignore its checklists.',
    settingsActionsHeading: 'Triage actions',
    settingsDueFormatName: 'Due date format when rescheduling',
    settingsDueFormatDesc: 'Format used when adding a due date to an undated task.',
    settingsDueFormatEmoji: 'Emoji (📅 YYYY-MM-DD)',
    settingsDueFormatDataview: 'Dataview ([due:: YYYY-MM-DD])',
    settingsDueFormatPlain: 'Plain (due: YYYY-MM-DD)',
    settingsDeferDaysName: 'Defer button offset (days)',
    settingsDeferDaysDesc: 'Number of days added by the defer button (2–30).',
    settingsDropStyleName: 'Drop action style',
    settingsDropStyleDesc: 'How dropped tasks are marked in the source note.',
    settingsDropCancel: 'Cancelled checkbox (- [-])',
    settingsDropStrike: 'Completed with strikethrough (- [x] ~~text~~)',
    settingsLogPathName: 'Wrap-up log note path',
    settingsLogPathDesc: 'Markdown note where optional wrap-up summaries are saved.',
    settingsSupportHeading: 'Support development',
    settingsSupportName: 'Enjoying this plugin?',
    settingsSupportDesc: 'This plugin is free and open source. You can support ongoing maintenance via the funding link.',
    settingsSupportBtn: 'Support developer',
  },
  zh: {
    pluginTitle: 'Day Wrap',
    ribbonTitle: '开始今日收尾',
    cmdOpenDue: '整理今日到期与逾期任务',
    cmdOpenAll: '整理全部未完成任务',
    modalTitle: 'Day Wrap',
    filterDue: '今日与逾期',
    filterAll: '全部未完成',
    settingsTitle: '插件设置',
    progressLabel: (cur, total) => `${cur} / ${total}`,
    overdueDays: n => `已逾期 ${n} 天`,
    dueToday: '今天到期',
    dueFuture: day => `截止 ${day}`,
    noDueDate: '无截止日期',
    openSourceBtn: '打开笔记',
    openSourceTitle: (path, line) => `打开 ${path}（第 ${line} 行）`,
    btnDone: '完成',
    btnTomorrow: '改到明天',
    btnDefer: days => `推迟 ${days} 天`,
    btnDrop: '放弃',
    btnSkip: '保留 / 跳过',
    btnUndo: '撤回',
    shortcutHint: '快捷键：D 完成 · T 明天 · W 推迟 · X 放弃 · S 跳过 · Z 撤回',
    emptyTitle: '今天已全部清空！',
    emptyDescDue: '没有剩余的今日到期或逾期任务需要处理。',
    emptyDescAll: '扫描范围内没有未完成任务。',
    switchToAllBtn: '查看全部未完成任务',
    summaryTitle: '今日收尾完成',
    summarySubtitle: '任务已整理清晰，安心迎接明天。',
    statDone: '已完成',
    statTomorrow: '移至明天',
    statDefer: days => `已推迟 (+${days}天)`,
    statDrop: '已放弃',
    statSkip: '保持不变',
    reflectionLabel: '今日小结（可选）',
    reflectionPlaceholder: '记录今天的亮点、感想或明天重点…',
    btnSaveLog: '保存收尾记录',
    btnClose: '关闭',
    noticeLogSaved: path => `已将收尾记录保存到 ${path}。`,
    noticeLogFailed: '无法保存收尾记录。',
    noticeConflict: '源笔记已被外部修改，已跳过以防覆盖。',
    noticeUndoOk: '已撤回上一步操作。',
    noticeUndoFail: '源笔记已变更，无法撤回。',
    logHeadingDone: '已完成',
    logHeadingTomorrow: '移至明天',
    logHeadingDefer: '已推迟',
    logHeadingDrop: '已放弃',
    logHeadingNote: '今日小结',
    settingsGeneralHeading: '常规',
    settingsLanguageName: '显示语言',
    settingsLanguageDesc: '选择界面语言，或跟随应用语言设置。',
    settingsLanguageAuto: '自动（跟随应用语言）',
    settingsLanguageEn: 'English',
    settingsLanguageZh: '简体中文',
    settingsLanguageDe: 'Deutsch',
    settingsLanguageRu: 'Русский',
    settingsLanguageJa: '日本語',
    settingsDefaultFilterName: '默认整理范围',
    settingsDefaultFilterDesc: '点击侧边栏图标打开 Day Wrap 时默认显示的任务范围。',
    settingsScopeName: '任务扫描范围',
    settingsScopeDesc: '选择扫描未完成任务的笔记范围。',
    settingsScopeVault: '整个仓库（排除指定文件夹）',
    settingsScopeFolders: '仅指定文件夹',
    settingsTaskFoldersName: '任务文件夹',
    settingsTaskFoldersDesc: '范围为“仅指定文件夹”时要扫描的文件夹（每行一个或逗号分隔）。',
    settingsExcludedFoldersName: '排除文件夹',
    settingsExcludedFoldersDesc: '扫描时跳过的文件夹（每行一个或逗号分隔）。',
    settingsExcludeCommentsName: '排除区块注释',
    settingsExcludeCommentsDesc: '逗号分隔的 HTML 注释，置于标题下方即可忽略该区块的复选框。',
    settingsActionsHeading: '整理操作',
    settingsDueFormatName: '改期时使用的日期格式',
    settingsDueFormatDesc: '为无截止日期的任务添加日期时的格式。',
    settingsDueFormatEmoji: 'Emoji (📅 YYYY-MM-DD)',
    settingsDueFormatDataview: 'Dataview ([due:: YYYY-MM-DD])',
    settingsDueFormatPlain: '纯文本 (due: YYYY-MM-DD)',
    settingsDeferDaysName: '推迟天数',
    settingsDeferDaysDesc: '点击“推迟”按钮时增加的天数（2–30）。',
    settingsDropStyleName: '放弃任务标记方式',
    settingsDropStyleDesc: '选择在源笔记中标记已放弃任务的方式。',
    settingsDropCancel: '取消复选框 (- [-])',
    settingsDropStrike: '完成并加删除线 (- [x] ~~内容~~)',
    settingsLogPathName: '收尾日志笔记路径',
    settingsLogPathDesc: '保存可选收尾总结与小结的 Markdown 笔记。',
    settingsSupportHeading: '支持开发',
    settingsSupportName: '喜欢这个插件吗？',
    settingsSupportDesc: '本插件免费且开源，您可以通过赞助链接支持后续维护。',
    settingsSupportBtn: '支持开发者',
  },
  de: {
    pluginTitle: 'Day Wrap',
    ribbonTitle: 'Day Wrap starten',
    cmdOpenDue: 'Fällige und überfällige Aufgaben sortieren',
    cmdOpenAll: 'Alle offenen Aufgaben sortieren',
    modalTitle: 'Day Wrap',
    filterDue: 'Fällig & überfällig',
    filterAll: 'Alle offenen',
    settingsTitle: 'Plugin-Einstellungen',
    progressLabel: (cur, total) => `${cur} / ${total}`,
    overdueDays: n => `${n} T. überfällig`,
    dueToday: 'Heute fällig',
    dueFuture: day => `Fällig ${day}`,
    noDueDate: 'Kein Datum',
    openSourceBtn: 'Notiz öffnen',
    openSourceTitle: (path, line) => `${path} öffnen (Zeile ${line})`,
    btnDone: 'Erledigt',
    btnTomorrow: 'Morgen',
    btnDefer: days => `+${days} Tage`,
    btnDrop: 'Verwerfen',
    btnSkip: 'Behalten',
    btnUndo: 'Rückgängig',
    shortcutHint: 'Tasten: D Erledigt · T Morgen · W Verschieben · X Verwerfen · S Überspringen · Z Rückgängig',
    emptyTitle: 'Alles erledigt für heute!',
    emptyDescDue: 'Keine fälligen oder überfälligen Aufgaben mehr offen.',
    emptyDescAll: 'Keine offenen Aufgaben im gewählten Suchbereich.',
    switchToAllBtn: 'Alle offenen Aufgaben prüfen',
    summaryTitle: 'Tag abgeschlossen',
    summarySubtitle: 'Deine Aufgabenliste ist aufgeräumt und bereit für morgen.',
    statDone: 'Erledigt',
    statTomorrow: 'Auf morgen verschoben',
    statDefer: days => `Verschoben (+${days} T.)`,
    statDrop: 'Verworfen',
    statSkip: 'Unverändert',
    reflectionLabel: 'Optionale Tagesnotiz',
    reflectionPlaceholder: 'Ein Highlight, eine Erkenntnis oder Fokus für morgen…',
    btnSaveLog: 'Abschluss speichern',
    btnClose: 'Schließen',
    noticeLogSaved: path => `Tagesabschluss in ${path} gespeichert.`,
    noticeLogFailed: 'Tagesabschluss konnte nicht gespeichert werden.',
    noticeConflict: 'Quellnotiz wurde extern geändert — Überspringen zum Schutz der Datei.',
    noticeUndoOk: 'Letzte Aktion rückgängig gemacht.',
    noticeUndoFail: 'Rückgängig fehlgeschlagen, da sich die Quellnotiz geändert hat.',
    logHeadingDone: 'Erledigt',
    logHeadingTomorrow: 'Auf morgen verschoben',
    logHeadingDefer: 'Verschoben',
    logHeadingDrop: 'Verworfen',
    logHeadingNote: 'Reflexion',
    settingsGeneralHeading: 'Allgemein',
    settingsLanguageName: 'Anzeigesprache',
    settingsLanguageDesc: 'Sprache wählen oder der App-Sprache folgen.',
    settingsLanguageAuto: 'Automatisch (App-Sprache folgen)',
    settingsLanguageEn: 'English',
    settingsLanguageZh: '简体中文',
    settingsLanguageDe: 'Deutsch',
    settingsLanguageRu: 'Русский',
    settingsLanguageJa: '日本語',
    settingsDefaultFilterName: 'Standard-Ansicht',
    settingsDefaultFilterDesc: 'Aufgaben beim Öffnen über das Seitenleisten-Symbol.',
    settingsScopeName: 'Suchbereich für Aufgaben',
    settingsScopeDesc: 'Wählen, welche Notizen durchsucht werden.',
    settingsScopeVault: 'Gesamter Vault (ohne ausgeschlossene Ordner)',
    settingsScopeFolders: 'Nur angegebene Ordner',
    settingsTaskFoldersName: 'Aufgaben-Ordner',
    settingsTaskFoldersDesc: 'Ordner für den eingeschränkten Suchbereich (zeilen- oder kommagetrennt).',
    settingsExcludedFoldersName: 'Ausgeschlossene Ordner',
    settingsExcludedFoldersDesc: 'Ordner, die übersprungen werden (zeilen- oder kommagetrennt).',
    settingsExcludeCommentsName: 'Ausschluss-Kommentare',
    settingsExcludeCommentsDesc: 'Kommagetrennte HTML-Kommentare unter Überschriften zum Ignorieren von Checklisten.',
    settingsActionsHeading: 'Aktionen',
    settingsDueFormatName: 'Datumsformat beim Verschieben',
    settingsDueFormatDesc: 'Format beim Hinzufügen eines Datums zu Aufgaben ohne Frist.',
    settingsDueFormatEmoji: 'Emoji (📅 YYYY-MM-DD)',
    settingsDueFormatDataview: 'Dataview ([due:: YYYY-MM-DD])',
    settingsDueFormatPlain: 'Einfach (due: YYYY-MM-DD)',
    settingsDeferDaysName: 'Tage für Verschieben-Schaltfläche',
    settingsDeferDaysDesc: 'Anzahl der Tage beim Verschieben (2–30).',
    settingsDropStyleName: 'Stil für verworfene Aufgaben',
    settingsDropStyleDesc: 'Wie verworfene Aufgaben in der Quellnotiz markiert werden.',
    settingsDropCancel: 'Abgebrochenes Kästchen (- [-])',
    settingsDropStrike: 'Erledigt & durchgestrichen (- [x] ~~Text~~)',
    settingsLogPathName: 'Pfad für Abschluss-Log',
    settingsLogPathDesc: 'Markdown-Notiz für optionale Tagesabschlüsse.',
    settingsSupportHeading: 'Entwicklung unterstützen',
    settingsSupportName: 'Gefällt dir dieses Plugin?',
    settingsSupportDesc: 'Dieses Plugin ist kostenlos und Open Source. Du kannst die Weiterentwicklung unterstützen.',
    settingsSupportBtn: 'Entwicklung unterstützen',
  },
  ru: {
    pluginTitle: 'Day Wrap',
    ribbonTitle: 'Завершить день (Day Wrap)',
    cmdOpenDue: 'Разобрать сегодняшние и просроченные задачи',
    cmdOpenAll: 'Разобрать все открытые задачи',
    modalTitle: 'Day Wrap',
    filterDue: 'Сегодня и просроченные',
    filterAll: 'Все открытые',
    settingsTitle: 'Настройки плагина',
    progressLabel: (cur, total) => `${cur} / ${total}`,
    overdueDays: n => `Просрочено: ${n} дн.`,
    dueToday: 'Срок сегодня',
    dueFuture: day => `Срок ${day}`,
    noDueDate: 'Без срока',
    openSourceBtn: 'Открыть заметку',
    openSourceTitle: (path, line) => `Открыть ${path} (строка ${line})`,
    btnDone: 'Готово',
    btnTomorrow: 'На завтра',
    btnDefer: days => `+${days} дн.`,
    btnDrop: 'Отменить',
    btnSkip: 'Оставить',
    btnUndo: 'Назад',
    shortcutHint: 'Клавиши: D Готово · T Завтра · W Отложить · X Отменить · S Пропустить · Z Назад',
    emptyTitle: 'На сегодня всё разобрано!',
    emptyDescDue: 'Просроченных и сегодняшних задач не осталось.',
    emptyDescAll: 'Открытых задач в выбранной области не найдено.',
    switchToAllBtn: 'Посмотреть все открытые задачи',
    summaryTitle: 'Итог дня готов',
    summarySubtitle: 'Список задач в порядке и готов к завтрашнему дню.',
    statDone: 'Выполнено',
    statTomorrow: 'Перенесено на завтра',
    statDefer: days => `Отложено (+${days} дн.)`,
    statDrop: 'Отменено',
    statSkip: 'Оставлено как есть',
    reflectionLabel: 'Заметка по итогам дня (необязательно)',
    reflectionPlaceholder: 'Главный вывод дня или фокус на завтра…',
    btnSaveLog: 'Сохранить итог',
    btnClose: 'Закрыть',
    noticeLogSaved: path => `Итог дня сохранён в ${path}.`,
    noticeLogFailed: 'Не удалось сохранить итог дня.',
    noticeConflict: 'Исходная заметка изменилась — пропущено во избежание конфликта.',
    noticeUndoOk: 'Последнее действие отменено.',
    noticeUndoFail: 'Не удалось отменить: исходная заметка изменилась.',
    logHeadingDone: 'Выполнено',
    logHeadingTomorrow: 'Перенесено на завтра',
    logHeadingDefer: 'Отложено',
    logHeadingDrop: 'Отменено',
    logHeadingNote: 'Рефлексия',
    settingsGeneralHeading: 'Основные',
    settingsLanguageName: 'Язык интерфейса',
    settingsLanguageDesc: 'Выберите язык интерфейса или используйте язык приложения.',
    settingsLanguageAuto: 'Авто (как в приложении)',
    settingsLanguageEn: 'English',
    settingsLanguageZh: '简体中文',
    settingsLanguageDe: 'Deutsch',
    settingsLanguageRu: 'Русский',
    settingsLanguageJa: '日本語',
    settingsDefaultFilterName: 'Режим по умолчанию',
    settingsDefaultFilterDesc: 'Какие задачи показывать при открытии с боковой панели.',
    settingsScopeName: 'Область поиска задач',
    settingsScopeDesc: 'Выберите, какие заметки сканировать.',
    settingsScopeVault: 'Всё хранилище (кроме исключённых папок)',
    settingsScopeFolders: 'Только указанные папки',
    settingsTaskFoldersName: 'Папки с задачами',
    settingsTaskFoldersDesc: 'Папки для ограниченного режима (по одной на строку или через запятую).',
    settingsExcludedFoldersName: 'Исключённые папки',
    settingsExcludedFoldersDesc: 'Папки, пропускаемые при сканировании (по одной на строку или через запятую).',
    settingsExcludeCommentsName: 'Комментарии исключения',
    settingsExcludeCommentsDesc: 'HTML-комментарии через запятую под заголовком для пропуска чек-листов.',
    settingsActionsHeading: 'Действия разбора',
    settingsDueFormatName: 'Формат даты при переносе',
    settingsDueFormatDesc: 'Формат при добавлении срока к задаче без даты.',
    settingsDueFormatEmoji: 'Emoji (📅 YYYY-MM-DD)',
    settingsDueFormatDataview: 'Dataview ([due:: YYYY-MM-DD])',
    settingsDueFormatPlain: 'Обычный (due: YYYY-MM-DD)',
    settingsDeferDaysName: 'Сдвиг кнопки «Отложить» (дней)',
    settingsDeferDaysDesc: 'Количество дней при переносе (2–30).',
    settingsDropStyleName: 'Стиль отменённых задач',
    settingsDropStyleDesc: 'Как помечать отменённые задачи в исходной заметке.',
    settingsDropCancel: 'Отменённый чекбокс (- [-])',
    settingsDropStrike: 'Завершить и зачеркнуть (- [x] ~~текст~~)',
    settingsLogPathName: 'Путь к журналу итогов',
    settingsLogPathDesc: 'Markdown-заметка для сохранения итогов дня.',
    settingsSupportHeading: 'Поддержать разработку',
    settingsSupportName: 'Нравится плагин?',
    settingsSupportDesc: 'Плагин бесплатный и с открытым исходным кодом. Вы можете поддержать его развитие.',
    settingsSupportBtn: 'Поддержать разработчика',
  },
  ja: {
    pluginTitle: 'Day Wrap',
    ribbonTitle: '1日の振り返り・タスク仕分けを開く',
    cmdOpenDue: '今日期限・期限切れタスクを仕分けする',
    cmdOpenAll: 'すべての未完了タスクを仕分けする',
    modalTitle: 'Day Wrap',
    filterDue: '今日・期限切れ',
    filterAll: 'すべて',
    settingsTitle: 'プラグイン設定',
    progressLabel: (cur, total) => `${cur} / ${total}`,
    overdueDays: n => `${n}日超過`,
    dueToday: '今日が期限',
    dueFuture: day => `期限 ${day}`,
    noDueDate: '期限なし',
    openSourceBtn: '元ノート',
    openSourceTitle: (path, line) => `${path}（${line}行目）を開く`,
    btnDone: '完了',
    btnTomorrow: '明日へ',
    btnDefer: days => `${days}日後へ`,
    btnDrop: '取り消し',
    btnSkip: 'そのまま',
    btnUndo: '元に戻す',
    shortcutHint: 'キー: D 完了 · T 明日 · W 先送り · X 取消 · S スキップ · Z 戻す',
    emptyTitle: '今日の仕分けは完了しています！',
    emptyDescDue: '今日期限・期限切れの未完了タスクはありません。',
    emptyDescAll: '対象範囲に未完了タスクはありません。',
    switchToAllBtn: 'すべての未完了タスクを確認する',
    summaryTitle: '今日の締めくくり完了',
    summarySubtitle: 'タスクが整理されました。明日に備えてゆっくり休めます。',
    statDone: '完了',
    statTomorrow: '明日へ延期',
    statDefer: days => `先送り (+${days}日)`,
    statDrop: '取り消し',
    statSkip: 'そのまま',
    reflectionLabel: '今日のひとこと振り返り（任意）',
    reflectionPlaceholder: '今日のハイライトや明日の最優先メモ…',
    btnSaveLog: '振り返りログを保存',
    btnClose: '閉じる',
    noticeLogSaved: path => `${path} に振り返りログを保存しました。`,
    noticeLogFailed: '振り返りログを保存できませんでした。',
    noticeConflict: '元ノートが外部で変更されていたため、安全のためスキップしました。',
    noticeUndoOk: '直前の操作を元に戻しました。',
    noticeUndoFail: '元ノートが変更されていたため元に戻せませんでした。',
    logHeadingDone: '完了',
    logHeadingTomorrow: '明日へ延期',
    logHeadingDefer: '先送り',
    logHeadingDrop: '取り消し',
    logHeadingNote: '振り返りメモ',
    settingsGeneralHeading: '基本設定',
    settingsLanguageName: '表示言語',
    settingsLanguageDesc: 'UIの表示言語を選びます。',
    settingsLanguageAuto: '自動（Obsidianの言語に追従）',
    settingsLanguageEn: 'English',
    settingsLanguageZh: '简体中文（中国語）',
    settingsLanguageDe: 'Deutsch（ドイツ語）',
    settingsLanguageRu: 'Русский（ロシア語）',
    settingsLanguageJa: '日本語',
    settingsDefaultFilterName: '初期表示フィルタ',
    settingsDefaultFilterDesc: 'リボンアイコンから開いたときに表示するタスク範囲です。',
    settingsScopeName: 'タスクのスキャン範囲',
    settingsScopeDesc: '未完了タスクを集める対象範囲を選びます。',
    settingsScopeVault: 'Vault全体（除外フォルダを除く）',
    settingsScopeFolders: '指定フォルダのみ',
    settingsTaskFoldersName: 'タスク対象フォルダ',
    settingsTaskFoldersDesc: '「指定フォルダのみ」のときにスキャンするフォルダ（改行またはカンマ区切り）。',
    settingsExcludedFoldersName: '除外フォルダ',
    settingsExcludedFoldersDesc: 'スキャンから除外するフォルダ（改行またはカンマ区切り）。',
    settingsExcludeCommentsName: 'セクション除外コメント',
    settingsExcludeCommentsDesc: '見出し直下に置くと配下のチェックリストを除外するコメント（カンマ区切り）。',
    settingsActionsHeading: '仕分けアクション',
    settingsDueFormatName: '期限変更・付与時の書式',
    settingsDueFormatDesc: '期限のないタスクに期限を付ける際のMarkdown形式です。',
    settingsDueFormatEmoji: '絵文字 (📅 YYYY-MM-DD)',
    settingsDueFormatDataview: 'Dataview ([due:: YYYY-MM-DD])',
    settingsDueFormatPlain: 'プレーン (due: YYYY-MM-DD)',
    settingsDeferDaysName: '「先送り」ボタンの日数',
    settingsDeferDaysDesc: '先送りボタンで追加する日数（2〜30日）。',
    settingsDropStyleName: '「取り消し」時の書き換え方式',
    settingsDropStyleDesc: '手放したタスクを元ノートでどう記録するかを選びます。',
    settingsDropCancel: 'キャンセルチェック (- [-])',
    settingsDropStrike: '完了＋打ち消し線 (- [x] ~~内容~~)',
    settingsLogPathName: '振り返りログの保存先ノート',
    settingsLogPathDesc: '完了サマリーとひとことメモを保存するMarkdownノートです。',
    settingsSupportHeading: '開発を支援',
    settingsSupportName: 'このプラグインが役立ちましたか？',
    settingsSupportDesc: '本プラグインは無料で公開しています。開発・保守の支援リンクから応援いただけます。',
    settingsSupportBtn: '開発者を支援する',
  },
};

function renderIcon(el, name) {
  if (typeof setIcon === 'function') setIcon(el, name);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function resolveLocale(languageSetting) {
  if (SUPPORTED_LOCALES.includes(languageSetting)) return languageSetting;
  let detected = '';
  try {
    if (typeof getLanguage === 'function') detected = getLanguage() || '';
  } catch {
    detected = '';
  }
  if (!detected && typeof navigator !== 'undefined') {
    detected = navigator.language || '';
  }
  const normalized = detected.toLowerCase();
  if (normalized.startsWith('zh')) return 'zh';
  if (normalized.startsWith('de')) return 'de';
  if (normalized.startsWith('ru')) return 'ru';
  if (normalized.startsWith('ja')) return 'ja';
  return 'en';
}

function todayLocal(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function addDays(day, offset) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + offset * DATE_MS).toISOString().slice(0, 10);
}

function diffDays(fromDay, toDay) {
  return Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / DATE_MS);
}

function isValidIsoDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const ts = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(ts) && new Date(ts).toISOString().slice(0, 10) === iso;
}

function formatFullDate(day, locale) {
  const wd = (WEEKDAYS[locale] ?? WEEKDAYS.en)[new Date(Date.parse(`${day}T00:00:00Z`)).getUTCDay()];
  return (locale === 'ja' || locale === 'zh') ? `${day}（${wd}）` : `${day} (${wd})`;
}

function parseListSetting(raw) {
  return String(raw ?? '')
    .split(/[\n,、]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

function normalizeFolderSetting(raw) {
  const cleaned = String(raw ?? '').trim().replace(/^\/+|\/+$/g, '');
  return cleaned ? normalizePath(cleaned) : '';
}

function normalizeNotePath(raw, fallback) {
  const trimmed = String(raw ?? '').trim() || fallback;
  const withExt = /\.md$/i.test(trimmed) ? trimmed : `${trimmed}.md`;
  return normalizePath(withExt);
}

function isPathInFolder(path, folder) {
  if (!folder) return false;
  const p = path.toLowerCase();
  const f = folder.toLowerCase();
  return p === f || p.startsWith(`${f}/`);
}

function visibleLines(lines) {
  let frontmatter = /^\uFEFF?---\s*$/.test(lines[0] ?? '');
  let fence = null;
  return lines.map((line, index) => {
    if (frontmatter) {
      if (index > 0 && /^(?:---|\.\.\.)\s*$/.test(line)) frontmatter = false;
      return '';
    }
    const marker = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
        fence = null;
      }
      return '';
    }
    if (marker) {
      fence = marker[1];
      return '';
    }
    return line;
  });
}

function headingOf(line) {
  return /^\s{0,3}(#{1,6})[ \t]+(.+?)\s*#*\s*$/.exec(line);
}

function taskDeadline(text) {
  const m = TASK_DEADLINE_RE.exec(text);
  if (!m) return null;
  return isValidIsoDate(m[2]) ? m[2] : null;
}

function cleanTaskText(text) {
  return text.replace(TASK_DEADLINE_RE, '').replace(/\s{2,}/g, ' ').trim();
}

function wikiLinkLabel(target, alias) {
  if (alias) return alias.trim();
  const [rawPath, rawHeading] = target.split('#');
  const noteName = rawPath ? rawPath.split('/').pop().replace(/\.md$/i, '') : '';
  if (noteName && rawHeading) return `${noteName} › ${rawHeading}`;
  if (rawHeading) return `#${rawHeading}`;
  return noteName || target;
}

function stripMarkdown(text) {
  return String(text ?? '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => wikiLinkLabel(target, alias))
    .replace(/\[([^\]\n]+)\]\((?:https?:\/\/|mailto:)[^)\s]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*|`([^`]+)`/g, (_, bold, code) => bold ?? code)
    .trim();
}

function renderRichText(container, text) {
  let lastIndex = 0;
  const matcher = new RegExp(INLINE_TOKEN_RE.source, 'g');
  for (const match of text.matchAll(matcher)) {
    const start = match.index;
    if (start > lastIndex) {
      container.appendChild(container.ownerDocument.createTextNode(text.slice(lastIndex, start)));
    }
    const token = match[0];
    if (token.startsWith('[[')) {
      const inner = token.slice(2, -2);
      const pipe = inner.indexOf('|');
      const target = pipe >= 0 ? inner.slice(0, pipe) : inner;
      const alias = pipe >= 0 ? inner.slice(pipe + 1) : '';
      container.createSpan({ text: wikiLinkLabel(target, alias), cls: 'day-wrap-ref' });
    } else if (token.startsWith('**')) {
      const strongEl = container.createEl('strong');
      renderRichText(strongEl, token.slice(2, -2));
    } else if (token.startsWith('`')) {
      container.createEl('code', { text: token.slice(1, -1), cls: 'day-wrap-code' });
    } else if (token.startsWith('[')) {
      const close = token.indexOf('](');
      const label = close > 1 ? token.slice(1, close) : token;
      container.createSpan({ text: label, cls: 'day-wrap-ref' });
    }
    lastIndex = start + token.length;
  }
  if (lastIndex < text.length) {
    container.appendChild(container.ownerDocument.createTextNode(text.slice(lastIndex)));
  }
}

function formatNewDueToken(day, format) {
  if (format === 'dataview') return `[due:: ${day}]`;
  if (format === 'plain') return `due: ${day}`;
  return `📅 ${day}`;
}

function transformTaskLine(rawLine, action, options) {
  const m = OPEN_TASK_LINE_RE.exec(rawLine);
  if (!m) return null;
  const [, prefix, mid, body] = m;

  if (action === 'done') {
    return `${prefix}x${mid}${body}`;
  }
  if (action === 'reschedule') {
    const newDay = options.targetDay;
    if (TASK_DEADLINE_RE.test(body)) {
      const updatedBody = body.replace(TASK_DEADLINE_RE, `$1${newDay}$3`);
      return `${prefix} ${mid}${updatedBody}`;
    }
    const token = formatNewDueToken(newDay, options.dueDateFormat);
    return `${prefix} ${mid}${body.trimEnd()} ${token}`;
  }
  if (action === 'drop') {
    if (options.dropStyle === 'strikethrough') {
      const clean = body.trim();
      const struck = clean.startsWith('~~') && clean.endsWith('~~') ? clean : `~~${clean}~~`;
      return `${prefix}x${mid}${struck}`;
    }
    return `${prefix}-${mid}${body}`;
  }
  return null;
}

function lineStarts(content) {
  return [0, ...Array.from(content.matchAll(/\r?\n/g), m => m.index + m[0].length)];
}

function exactLineReplaceEdit(content, preferredLine, expectedLine, replacementLine) {
  if (!expectedLine || replacementLine === null || expectedLine === replacementLine) return null;
  const rawLines = content.split(/\r?\n/);
  const visible = visibleLines(rawLines);
  let targetIndex = -1;

  if (Number.isInteger(preferredLine) && visible[preferredLine] === expectedLine && rawLines[preferredLine] === expectedLine) {
    targetIndex = preferredLine;
  } else {
    const matches = [];
    for (let i = 0; i < rawLines.length; i++) {
      if (visible[i] === expectedLine && rawLines[i] === expectedLine) matches.push(i);
    }
    if (matches.length === 1) targetIndex = matches[0];
  }
  if (targetIndex === -1) return null;

  const starts = lineStarts(content);
  const start = starts[targetIndex];
  const end = start + rawLines[targetIndex].length;
  return { start, end, text: replacementLine, line: targetIndex };
}

function scanTasksInNote(path, content, excludeCommentSet) {
  const tasks = [];
  const rawLines = content.split(/\r?\n/);
  const lines = visibleLines(rawLines);
  let heading = '';
  let excludedLevel = 0;

  for (const [index, line] of lines.entries()) {
    const h = headingOf(line);
    if (h) {
      const level = h[1].length;
      if (level <= excludedLevel) excludedLevel = 0;
      const nextTrimmed = lines[index + 1]?.trim() ?? '';
      if (!excludedLevel && excludeCommentSet.has(nextTrimmed)) {
        excludedLevel = level;
      }
      heading = h[2].trim();
      continue;
    }

    if (excludedLevel) continue;
    const m = OPEN_TASK_LINE_RE.exec(line);
    if (!m) continue;
    const body = m[3].trim();
    tasks.push({
      path,
      noteName: path.split('/').pop().replace(/\.md$/i, ''),
      heading,
      line: index,
      rawLine: rawLines[index],
      text: body,
      cleanText: cleanTaskText(body),
      due: taskDeadline(body),
    });
  }
  return tasks;
}

class DayWrapModal extends Modal {
  constructor(app, plugin, initialFilter = null) {
    super(app);
    this.plugin = plugin;
    this.filter = initialFilter ?? plugin.settings.defaultFilter;
    this.today = todayLocal();
    this.queue = [];
    this.index = 0;
    this.history = [];
    this.stats = { done: [], tomorrow: [], defer: [], drop: [], skip: [] };
    this.busy = false;
    this.keyHandler = null;
  }

  async onOpen() {
    this.modalEl?.addClass?.('day-wrap-modal');
    this.keyHandler = event => this.onKeyDown(event);
    const doc = this.contentEl.ownerDocument ?? document;
    doc.addEventListener?.('keydown', this.keyHandler);
    await this.loadQueue();
  }

  onClose() {
    const doc = this.contentEl.ownerDocument ?? document;
    if (this.keyHandler) doc.removeEventListener?.('keydown', this.keyHandler);
    this.contentEl.empty();
  }

  onKeyDown(event) {
    if (this.busy || this.index >= this.queue.length) return;
    const tag = event.target?.tagName?.toLowerCase?.() ?? '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const key = String(event.key ?? '').toLowerCase();
    if (key === 'd') { event.preventDefault(); this.applyAction('done'); }
    else if (key === 't') { event.preventDefault(); this.applyAction('tomorrow'); }
    else if (key === 'w') { event.preventDefault(); this.applyAction('defer'); }
    else if (key === 'x') { event.preventDefault(); this.applyAction('drop'); }
    else if (key === 's') { event.preventDefault(); this.applyAction('skip'); }
    else if (key === 'z' && this.history.length) { event.preventDefault(); this.undoLast(); }
  }

  async loadQueue() {
    this.today = todayLocal();
    const allTasks = await this.plugin.collectOpenTasks();
    const filtered = this.filter === 'due'
      ? allTasks.filter(task => task.due && task.due <= this.today)
      : allTasks;

    filtered.sort((a, b) =>
      (a.due ?? '9999-99-99').localeCompare(b.due ?? '9999-99-99')
      || a.path.localeCompare(b.path)
      || a.line - b.line,
    );

    this.queue = filtered;
    this.index = 0;
    this.history = [];
    this.stats = { done: [], tomorrow: [], defer: [], drop: [], skip: [] };
    this.render();
  }

  async applyAction(kind) {
    if (this.busy || this.index >= this.queue.length) return;
    this.busy = true;
    const { t } = this.plugin.getLocaleBundle();
    const task = this.queue[this.index];
    const deferDays = Math.min(30, Math.max(2, Number.parseInt(this.plugin.settings.deferDays, 10) || 7));

    try {
      if (kind === 'skip') {
        this.history.push({ task, kind, beforeLine: task.rawLine, afterLine: task.rawLine, mutated: false });
        this.stats.skip.push(task);
        this.index++;
        this.render();
        return;
      }

      let targetDay = null;
      let transformType = kind;
      if (kind === 'tomorrow') {
        targetDay = addDays(this.today, 1);
        transformType = 'reschedule';
      } else if (kind === 'defer') {
        targetDay = addDays(this.today, deferDays);
        transformType = 'reschedule';
      }

      const nextLine = transformTaskLine(task.rawLine, transformType, {
        targetDay,
        dueDateFormat: this.plugin.settings.dueDateFormat,
        dropStyle: this.plugin.settings.dropStyle,
      });

      const ok = await this.plugin.replaceTaskLine(task, task.rawLine, nextLine);
      if (!ok) {
        new Notice(t.noticeConflict);
        this.index++;
        this.render();
        return;
      }

      this.history.push({ task, kind, beforeLine: task.rawLine, afterLine: nextLine, mutated: true });
      this.stats[kind].push(task);
      this.index++;
      this.render();
    } finally {
      this.busy = false;
    }
  }

  async undoLast() {
    if (this.busy || !this.history.length) return;
    this.busy = true;
    const { t } = this.plugin.getLocaleBundle();
    try {
      const last = this.history.pop();
      if (last.mutated) {
        const ok = await this.plugin.replaceTaskLine(last.task, last.afterLine, last.beforeLine);
        if (!ok) {
          this.history.push(last);
          new Notice(t.noticeUndoFail);
          return;
        }
      }
      this.stats[last.kind].pop();
      this.index = Math.max(0, this.index - 1);
      new Notice(t.noticeUndoOk);
      this.render();
    } finally {
      this.busy = false;
    }
  }

  render() {
    const { locale, t } = this.plugin.getLocaleBundle();
    const deferDays = Math.min(30, Math.max(2, Number.parseInt(this.plugin.settings.deferDays, 10) || 7));
    this.setTitle(t.modalTitle);

    const root = this.contentEl;
    root.empty();
    const wrap = root.createDiv({ cls: 'day-wrap' });

    // Top bar: date, filter toggle, settings button
    const topBar = wrap.createDiv({ cls: 'day-wrap-topbar' });
    topBar.createSpan({ text: formatFullDate(this.today, locale), cls: 'day-wrap-date' });

    const rightControls = topBar.createDiv({ cls: 'day-wrap-top-right' });
    const seg = rightControls.createDiv({ cls: 'day-wrap-segment' });
    const addFilterBtn = (mode, label) => {
      const btn = seg.createEl('button', {
        type: 'button',
        text: label,
        cls: `day-wrap-seg-btn${this.filter === mode ? ' is-active' : ''}`,
      });
      btn.addEventListener('click', () => {
        if (this.filter === mode) return;
        this.filter = mode;
        this.loadQueue();
      });
    };
    addFilterBtn('due', t.filterDue);
    addFilterBtn('all', t.filterAll);

    const gearBtn = rightControls.createEl('button', {
      type: 'button',
      cls: 'day-wrap-icon-btn',
      attr: { title: t.settingsTitle, 'aria-label': t.settingsTitle },
    });
    renderIcon(gearBtn, 'settings');
    gearBtn.addEventListener('click', () => {
      this.close();
      this.plugin.openSettings();
    });

    // Empty state (no tasks in queue at all)
    if (!this.queue.length) {
      const empty = wrap.createDiv({ cls: 'day-wrap-empty-card' });
      const iconEl = empty.createDiv({ cls: 'day-wrap-empty-icon' });
      renderIcon(iconEl, 'check-circle-2');
      empty.createEl('h3', { text: t.emptyTitle });
      empty.createEl('p', { text: this.filter === 'due' ? t.emptyDescDue : t.emptyDescAll });
      if (this.filter === 'due') {
        const switchBtn = empty.createEl('button', { type: 'button', text: t.switchToAllBtn, cls: 'mod-cta' });
        switchBtn.addEventListener('click', () => {
          this.filter = 'all';
          this.loadQueue();
        });
      }
      return;
    }

    // Completion summary state
    if (this.index >= this.queue.length) {
      this.renderSummary(wrap, deferDays, t);
      return;
    }

    // Active triage card
    const task = this.queue[this.index];
    const progressWrap = wrap.createDiv({ cls: 'day-wrap-progress-wrap' });
    const progressHead = progressWrap.createDiv({ cls: 'day-wrap-progress-head' });
    progressHead.createSpan({ text: t.progressLabel(this.index + 1, this.queue.length), cls: 'day-wrap-progress-text' });
    if (this.history.length) {
      const undoBtn = progressHead.createEl('button', { type: 'button', cls: 'day-wrap-undo-btn' });
      const undoIcon = undoBtn.createSpan({ cls: 'day-wrap-btn-icon', attr: { 'aria-hidden': 'true' } });
      renderIcon(undoIcon, 'undo-2');
      undoBtn.createSpan({ text: t.btnUndo });
      undoBtn.addEventListener('click', () => this.undoLast());
    }
    const bar = progressWrap.createDiv({ cls: 'day-wrap-progress-bar' });
    const fill = bar.createDiv({ cls: 'day-wrap-progress-fill' });
    const pct = Math.round(((this.index) / this.queue.length) * 100);
    fill.style.width = `${pct}%`;

    const card = wrap.createDiv({ cls: 'day-wrap-card' });
    const metaRow = card.createDiv({ cls: 'day-wrap-card-meta' });

    let badgeText = t.noDueDate;
    let badgeTone = 'neutral';
    if (task.due) {
      const diff = diffDays(this.today, task.due);
      if (diff < 0) {
        badgeText = t.overdueDays(Math.abs(diff));
        badgeTone = 'overdue';
      } else if (diff === 0) {
        badgeText = t.dueToday;
        badgeTone = 'today';
      } else {
        badgeText = t.dueFuture(task.due);
        badgeTone = 'upcoming';
      }
    }
    metaRow.createSpan({ text: badgeText, cls: `day-wrap-badge is-${badgeTone}` });

    const sourceLabel = task.heading ? `${task.noteName} › ${stripMarkdown(task.heading)}` : task.noteName;
    metaRow.createSpan({ text: sourceLabel, cls: 'day-wrap-source' });

    const openBtn = metaRow.createEl('button', {
      type: 'button',
      cls: 'day-wrap-jump-btn',
      attr: { title: t.openSourceTitle(task.path, task.line + 1) },
    });
    openBtn.createSpan({ text: t.openSourceBtn });
    const openIcon = openBtn.createSpan({ cls: 'day-wrap-btn-icon', attr: { 'aria-hidden': 'true' } });
    renderIcon(openIcon, 'arrow-up-right');
    openBtn.addEventListener('click', async event => {
      await this.plugin.openTaskSource(task, event.metaKey || event.ctrlKey);
      this.close();
    });

    const bodyEl = card.createDiv({ cls: 'day-wrap-card-body' });
    renderRichText(bodyEl, task.cleanText || task.text);

    // Action buttons grid
    const actions = wrap.createDiv({ cls: 'day-wrap-actions' });
    const addActionBtn = (kind, label, icon, extraCls = '') => {
      const btn = actions.createEl('button', {
        type: 'button',
        cls: `day-wrap-action-btn ${extraCls}`.trim(),
      });
      const ic = btn.createSpan({ cls: 'day-wrap-btn-icon', attr: { 'aria-hidden': 'true' } });
      renderIcon(ic, icon);
      btn.createSpan({ text: label });
      btn.addEventListener('click', () => this.applyAction(kind));
    };

    addActionBtn('done', t.btnDone, 'check', 'is-done');
    addActionBtn('tomorrow', t.btnTomorrow, 'sunrise', 'is-tomorrow');
    addActionBtn('defer', t.btnDefer(deferDays), 'calendar-arrow-up', 'is-defer');
    addActionBtn('drop', t.btnDrop, 'x-circle', 'is-drop');
    addActionBtn('skip', t.btnSkip, 'arrow-right', 'is-skip');

    wrap.createDiv({ text: t.shortcutHint, cls: 'day-wrap-shortcut-hint' });
  }

  renderSummary(wrap, deferDays, t) {
    const card = wrap.createDiv({ cls: 'day-wrap-summary-card' });
    const head = card.createDiv({ cls: 'day-wrap-summary-head' });
    const icon = head.createDiv({ cls: 'day-wrap-empty-icon' });
    renderIcon(icon, 'sparkles');
    head.createEl('h3', { text: t.summaryTitle });
    head.createEl('p', { text: t.summarySubtitle });

    const grid = card.createDiv({ cls: 'day-wrap-stats-grid' });
    const addStat = (label, value, tone) => {
      const box = grid.createDiv({ cls: `day-wrap-stat-box is-${tone}` });
      box.createSpan({ text: String(value), cls: 'day-wrap-stat-num' });
      box.createSpan({ text: label, cls: 'day-wrap-stat-label' });
    };
    addStat(t.statDone, this.stats.done.length, 'done');
    addStat(t.statTomorrow, this.stats.tomorrow.length, 'tomorrow');
    addStat(t.statDefer(deferDays), this.stats.defer.length, 'defer');
    addStat(t.statDrop, this.stats.drop.length, 'drop');
    addStat(t.statSkip, this.stats.skip.length, 'skip');

    const form = card.createEl('form', { cls: 'day-wrap-reflection-form' });
    const label = form.createEl('label', { text: t.reflectionLabel });
    const textarea = label.createEl('textarea', {
      cls: 'day-wrap-reflection',
      attr: { placeholder: t.reflectionPlaceholder },
    });
    textarea.rows = 3;

    const btns = form.createDiv({ cls: 'modal-button-container' });
    if (this.history.length) {
      const undoBtn = btns.createEl('button', { type: 'button', text: t.btnUndo });
      undoBtn.addEventListener('click', () => this.undoLast());
    }
    const closeBtn = btns.createEl('button', { type: 'button', text: t.btnClose });
    closeBtn.addEventListener('click', () => this.close());
    const saveBtn = btns.createEl('button', { type: 'submit', text: t.btnSaveLog, cls: 'mod-cta' });

    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      if (saveBtn.disabled) return;
      saveBtn.disabled = true;
      try {
        const logPath = await this.plugin.saveWrapLog(this.today, this.stats, textarea.value.trim());
        new Notice(t.noticeLogSaved(logPath));
        this.close();
      } catch (error) {
        console.error('Day Wrap: failed to save wrap-up log', error);
        new Notice(t.noticeLogFailed);
        saveBtn.disabled = false;
      }
    });
  }
}

class DayWrapSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    const { t } = this.plugin.getLocaleBundle();
    const { settings } = this.plugin;

    new Setting(containerEl).setName(t.settingsGeneralHeading).setHeading();

    new Setting(containerEl)
      .setName(t.settingsLanguageName)
      .setDesc(t.settingsLanguageDesc)
      .addDropdown(dd => dd
        .addOption('auto', t.settingsLanguageAuto)
        .addOption('en', t.settingsLanguageEn)
        .addOption('zh', t.settingsLanguageZh)
        .addOption('de', t.settingsLanguageDe)
        .addOption('ru', t.settingsLanguageRu)
        .addOption('ja', t.settingsLanguageJa)
        .setValue(settings.language)
        .onChange(async value => {
          settings.language = value;
          await this.plugin.saveSettings();
          this.display();
        }));

    new Setting(containerEl)
      .setName(t.settingsDefaultFilterName)
      .setDesc(t.settingsDefaultFilterDesc)
      .addDropdown(dd => dd
        .addOption('due', t.filterDue)
        .addOption('all', t.filterAll)
        .setValue(settings.defaultFilter)
        .onChange(async value => {
          settings.defaultFilter = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName(t.settingsScopeName)
      .setDesc(t.settingsScopeDesc)
      .addDropdown(dd => dd
        .addOption('vault', t.settingsScopeVault)
        .addOption('folders', t.settingsScopeFolders)
        .setValue(settings.scanScope)
        .onChange(async value => {
          settings.scanScope = value;
          await this.plugin.saveSettings();
          this.display();
        }));

    if (settings.scanScope === 'folders') {
      new Setting(containerEl)
        .setName(t.settingsTaskFoldersName)
        .setDesc(t.settingsTaskFoldersDesc)
        .addTextArea(text => {
          text
            .setPlaceholder('Projects\nAreas')
            .setValue(settings.taskFolders)
            .onChange(async value => {
              settings.taskFolders = value;
              await this.plugin.saveSettings();
            });
          text.inputEl.rows = 3;
        });
    }

    new Setting(containerEl)
      .setName(t.settingsExcludedFoldersName)
      .setDesc(t.settingsExcludedFoldersDesc)
      .addTextArea(text => {
        text
          .setPlaceholder('Templates\nArchive')
          .setValue(settings.excludedFolders)
          .onChange(async value => {
            settings.excludedFolders = value;
            await this.plugin.saveSettings();
          });
        text.inputEl.rows = 2;
      });

    new Setting(containerEl)
      .setName(t.settingsExcludeCommentsName)
      .setDesc(t.settingsExcludeCommentsDesc)
      .addText(text => text
        .setPlaceholder('<!-- day-wrap-ignore -->')
        .setValue(settings.excludeComments)
        .onChange(async value => {
          settings.excludeComments = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl).setName(t.settingsActionsHeading).setHeading();

    new Setting(containerEl)
      .setName(t.settingsDueFormatName)
      .setDesc(t.settingsDueFormatDesc)
      .addDropdown(dd => dd
        .addOption('emoji', t.settingsDueFormatEmoji)
        .addOption('dataview', t.settingsDueFormatDataview)
        .addOption('plain', t.settingsDueFormatPlain)
        .setValue(settings.dueDateFormat)
        .onChange(async value => {
          settings.dueDateFormat = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName(t.settingsDeferDaysName)
      .setDesc(t.settingsDeferDaysDesc)
      .addText(text => text
        .setPlaceholder('7')
        .setValue(String(settings.deferDays))
        .onChange(async value => {
          const n = Number.parseInt(value, 10);
          if (Number.isFinite(n) && n >= 2 && n <= 30) {
            settings.deferDays = n;
            await this.plugin.saveSettings();
          }
        }));

    new Setting(containerEl)
      .setName(t.settingsDropStyleName)
      .setDesc(t.settingsDropStyleDesc)
      .addDropdown(dd => dd
        .addOption('cancel', t.settingsDropCancel)
        .addOption('strikethrough', t.settingsDropStrike)
        .setValue(settings.dropStyle)
        .onChange(async value => {
          settings.dropStyle = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName(t.settingsLogPathName)
      .setDesc(t.settingsLogPathDesc)
      .addText(text => text
        .setPlaceholder('Day Wrap Log.md')
        .setValue(settings.logNotePath)
        .onChange(async value => {
          settings.logNotePath = value;
          await this.plugin.saveSettings();
        }));

    const fundingUrl = this.plugin.getPrimaryFundingUrl();
    if (fundingUrl) {
      new Setting(containerEl).setName(t.settingsSupportHeading).setHeading();
      new Setting(containerEl)
        .setName(t.settingsSupportName)
        .setDesc(t.settingsSupportDesc)
        .addButton(btn => btn
          .setButtonText(t.settingsSupportBtn)
          .onClick(() => {
            window.open(fundingUrl, '_blank', 'noopener,noreferrer');
          }));
    }
  }
}

class DayWrapPlugin extends Plugin {
  constructor(app, manifest) {
    super(app, manifest);
    this.settings = { ...DEFAULT_SETTINGS };
  }

  async onload() {
    await this.loadSettings();
    const { t } = this.getLocaleBundle();

    this.addRibbonIcon('moon', t.ribbonTitle, () => this.openModal());
    this.addCommand({ id: 'open-due', name: t.cmdOpenDue, callback: () => this.openModal('due') });
    this.addCommand({ id: 'open-all', name: t.cmdOpenAll, callback: () => this.openModal('all') });
    this.addSettingTab(new DayWrapSettingTab(this.app, this));
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  getLocaleBundle() {
    const locale = resolveLocale(this.settings.language);
    return { locale, t: MESSAGES[locale] };
  }

  getPrimaryFundingUrl() {
    const funding = this.manifest?.fundingUrl;
    if (typeof funding === 'string' && funding.trim()) return funding.trim();
    if (funding && typeof funding === 'object') {
      const first = Object.values(funding).find(v => typeof v === 'string' && v.trim());
      return first ? first.trim() : '';
    }
    return '';
  }

  openSettings() {
    if (this.app.setting?.open) {
      this.app.setting.open();
      this.app.setting.openTabById?.(this.manifest.id);
    }
  }

  openModal(initialFilter = null) {
    new DayWrapModal(this.app, this, initialFilter).open();
  }

  async openTaskSource(task, newLeaf = false) {
    const file = this.app.vault.getFileByPath(task.path);
    if (file instanceof TFile) {
      await this.app.workspace.getLeaf(newLeaf).openFile(file, {
        active: true,
        eState: { line: task.line },
      });
    }
  }

  async collectOpenTasks() {
    const { vault } = this.app;
    const excludedFolders = parseListSetting(this.settings.excludedFolders).map(normalizeFolderSetting).filter(Boolean);
    const taskFolders = parseListSetting(this.settings.taskFolders).map(normalizeFolderSetting).filter(Boolean);
    const excludeComments = new Set(parseListSetting(this.settings.excludeComments));
    const logPath = normalizeNotePath(this.settings.logNotePath, DEFAULT_SETTINGS.logNotePath).toLowerCase();

    const files = vault.getMarkdownFiles().filter(file => {
      const norm = normalizePath(file.path);
      if (norm.toLowerCase() === logPath) return false;
      if (excludedFolders.some(folder => isPathInFolder(norm, folder))) return false;
      if (this.settings.scanScope === 'folders') {
        return taskFolders.some(folder => isPathInFolder(norm, folder));
      }
      return true;
    });

    const results = [];
    for (let offset = 0; offset < files.length; offset += 32) {
      const batches = await Promise.all(files.slice(offset, offset + 32).map(async file => {
        try {
          return scanTasksInNote(file.path, await vault.cachedRead(file), excludeComments);
        } catch {
          return [];
        }
      }));
      for (const batch of batches) results.push(...batch);
    }
    return results;
  }

  findOpenSourceView(path) {
    return this.app.workspace.getLeavesOfType('markdown')
      .map(leaf => leaf.view)
      .find(view => view instanceof MarkdownView && view.file?.path === path && view.getMode() === 'source');
  }

  async replaceTaskLine(task, expectedLine, replacementLine) {
    try {
      const file = this.app.vault.getFileByPath(task.path);
      if (!(file instanceof TFile)) return false;

      const view = this.findOpenSourceView(file.path);
      if (view) {
        const { editor } = view;
        const edit = exactLineReplaceEdit(editor.getValue(), task.line, expectedLine, replacementLine);
        if (!edit) return false;
        editor.replaceRange(edit.text, editor.offsetToPos(edit.start), editor.offsetToPos(edit.end));
        task.line = edit.line;
        return true;
      }

      let updated = false;
      await this.app.vault.process(file, content => {
        const edit = exactLineReplaceEdit(content, task.line, expectedLine, replacementLine);
        if (!edit) return content;
        updated = true;
        task.line = edit.line;
        return content.slice(0, edit.start) + edit.text + content.slice(edit.end);
      });
      return updated;
    } catch (error) {
      console.error('Day Wrap: failed to update task line', error);
      return false;
    }
  }

  async ensureParentFolders(filePath) {
    const { vault } = this.app;
    const segments = normalizePath(filePath).split('/').slice(0, -1);
    let current = '';
    for (const seg of segments) {
      current = current ? `${current}/${seg}` : seg;
      if (vault.getFolderByPath(current)) continue;
      try {
        await vault.createFolder(current);
      } catch (error) {
        if (!vault.getFolderByPath(current)) throw error;
      }
    }
  }

  async saveWrapLog(day, stats, reflection) {
    const { t } = this.getLocaleBundle();
    const logPath = normalizeNotePath(this.settings.logNotePath, DEFAULT_SETTINGS.logNotePath);
    const lines = [`## ${day}`, ''];

    const pushSection = (heading, items) => {
      if (!items.length) return;
      lines.push(`### ${heading}`);
      for (const item of items) {
        lines.push(`- ${stripMarkdown(item.cleanText || item.text)} (${item.noteName})`);
      }
      lines.push('');
    };

    pushSection(t.logHeadingDone, stats.done);
    pushSection(t.logHeadingTomorrow, stats.tomorrow);
    pushSection(t.logHeadingDefer, stats.defer);
    pushSection(t.logHeadingDrop, stats.drop);
    if (reflection) {
      lines.push(`### ${t.logHeadingNote}`);
      lines.push(reflection);
      lines.push('');
    }
    const block = lines.join('\n');

    const existing = this.app.vault.getFileByPath(logPath);
    if (existing instanceof TFile) {
      await this.app.vault.process(existing, content => {
        const sep = content.trim() ? '\n' : '';
        return `${block}${sep}${content}`;
      });
      return logPath;
    }

    await this.ensureParentFolders(logPath);
    await this.app.vault.create(logPath, block);
    return logPath;
  }
}

module.exports = DayWrapPlugin;
