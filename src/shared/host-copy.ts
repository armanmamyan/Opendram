/**
 * Sentences the main process shows itself: the native menu, the deep-link
 * confirm, folder dialogs, and the sign-in window title. The renderer passes
 * its own `t()` strings when it opens a dialog.
 */
const copy = {
  "menu.undo": { hy: "Հետարկել", ru: "Отменить", en: "Undo" },
  "menu.redo": { hy: "Վերականգնել", ru: "Повторить", en: "Redo" },
  "menu.cut": { hy: "Կտրել", ru: "Вырезать", en: "Cut" },
  "menu.copy": { hy: "Պատճենել", ru: "Копировать", en: "Copy" },
  "menu.paste": { hy: "Տեղադրել", ru: "Вставить", en: "Paste" },
  "menu.selectAll": {
    hy: "Ընտրել բոլորը",
    ru: "Выделить всё",
    en: "Select all",
  },
  "menu.zoomIn": { hy: "Խոշորացնել", ru: "Увеличить", en: "Zoom in" },
  "menu.zoomOut": { hy: "Փոքրացնել", ru: "Уменьшить", en: "Zoom out" },
  "menu.resetZoom": {
    hy: "Իրական չափ",
    ru: "Исходный масштаб",
    en: "Actual size",
  },
  "menu.togglefullscreen": {
    hy: "Ամբողջ էկրանով",
    ru: "Полноэкранный режим",
    en: "Toggle full screen",
  },
  "menu.help": { hy: "Օգնություն", ru: "Помощь", en: "Help" },
  "menu.windowMenu": { hy: "Պատուհան", ru: "Окно", en: "Window" },
  "menu.close": {
    hy: "Փակել պատուհանը",
    ru: "Закрыть окно",
    en: "Close window",
  },
  "menu.quit": {
    hy: "Դուրս գալ Open Dram-ից",
    ru: "Выйти из Open Dram",
    en: "Quit Open Dram",
  },
  "menu.about": {
    hy: "Open Dram-ի մասին",
    ru: "Об Open Dram",
    en: "About Open Dram",
  },
  "menu.hide": {
    hy: "Թաքցնել Open Dram-ը",
    ru: "Скрыть Open Dram",
    en: "Hide Open Dram",
  },
  "menu.file": { hy: "Ֆայլ", ru: "Файл", en: "File" },
  "menu.newRecord": { hy: "Նոր գրառում", ru: "Новая запись", en: "New record" },
  "menu.newUser": {
    hy: "Նոր հաճախորդ",
    ru: "Новый клиент",
    en: "New customer",
  },
  "menu.openVault": {
    hy: "Բացել պահոցը…",
    ru: "Открыть хранилище…",
    en: "Open vault…",
  },
  "menu.closeVault": {
    hy: "Փակել պահոցը",
    ru: "Закрыть хранилище",
    en: "Close vault",
  },
  "menu.edit": { hy: "Խմբագրել", ru: "Правка", en: "Edit" },
  "menu.view": { hy: "Տեսք", ru: "Вид", en: "View" },
  "menu.palette": {
    hy: "Հրամանների վահանակ",
    ru: "Палитра команд",
    en: "Command palette",
  },
  "menu.users": { hy: "Հաճախորդներ", ru: "Клиенты", en: "Customers" },
  "menu.wallets": { hy: "Դրամապանակներ", ru: "Кошельки", en: "Wallets" },
  "menu.transactions": { hy: "Գործարքներ", ru: "Сделки", en: "Transactions" },
  "menu.cases": { hy: "Դեպքեր", ru: "Кейсы", en: "Cases" },
  "menu.orders": {
    hy: "Ընթացիկ գործարքներ",
    ru: "Заказы клиентов",
    en: "Client orders",
  },
  "menu.rates": { hy: "ԿԲ փոխարժեքներ", ru: "Курсы ЦБ", en: "CBA rates" },
  "menu.settings": { hy: "Կարգավորումներ…", ru: "Настройки…", en: "Settings…" },
  "menu.tour": {
    hy: "Ծանոթանալ հավելվածին",
    ru: "Показать обзор",
    en: "Show product tour",
  },
  "menu.ai": {
    hy: "ԱԲ գործիքների հետ",
    ru: "С ИИ-инструментами",
    en: "Use with AI tools",
  },
  "menu.law": {
    hy: "Կրիպտոակտիվների մասին օրենք (arlis.am)",
    ru: "Закон о криптоактивах (arlis.am)",
    en: "Law on Crypto-Assets (arlis.am)",
  },
  "menu.inspect": {
    hy: "Ստուգել տարրը",
    ru: "Просмотреть элемент",
    en: "Inspect Element",
  },
  "dialog.openVault": {
    hy: "Բացել պահոցը",
    ru: "Открыть хранилище",
    en: "Open vault",
  },
  "dialog.neonSetup": {
    en: "Apply Open Dram workspace setup to this Neon project?",
    hy: "Կիրառե՞լ Open Dram-ի աշխատատարածքի կարգավորումները Neon-ի այս նախագծում։",
    ru: "Применить настройки пространства Open Dram в этом проекте Neon?",
  },
  "dialog.neonApply": {
    en: "Apply setup",
    hy: "Կիրառել կարգավորումները",
    ru: "Применить настройки",
  },
  "dialog.cancel": { hy: "Չեղարկել", ru: "Отмена", en: "Cancel" },
  "dialog.linkTitle": {
    hy: "Բացել պահոցը հղումից",
    ru: "Открыть хранилище по ссылке",
    en: "Open vault from link",
  },
  "dialog.linkMessage": {
    hy: "Բացե՞լ հղման մեջ նշված պահոցի թղթապանակը։",
    ru: "Ссылка просит Open Dram открыть папку хранилища.",
    en: "A link asked Open Dram to open a vault folder.",
  },
  "dialog.linkDetail": {
    hy: "{path}\n\nՇարունակեք միայն այն դեպքում, եթե ինքներդ եք բացել հղումը և վստահում եք դրա աղբյուրին։ Ընթացիկ պահոցը կփակվի։",
    ru: "{path}\n\nПродолжайте, только если это начали вы и доверяете папке. Сейчас открытое хранилище будет закрыто.",
    en: "{path}\n\nOnly continue if you started this and trust the folder. The vault that is open now will be closed.",
  },
  "dialog.pickCreate": {
    hy: "Ընտրեք, թե որտեղ ստեղծել պահոցը",
    ru: "Выберите, где создать хранилище",
    en: "Choose where to create the vault",
  },
  "dialog.pickOpen": {
    hy: "Բացել պահոցի թղթապանակ",
    ru: "Открыть папку хранилища",
    en: "Open a vault folder",
  },
  "dialog.createHere": {
    hy: "Ստեղծել այստեղ",
    ru: "Создать здесь",
    en: "Create here",
  },
  "dialog.open": { hy: "Բացել", ru: "Открыть", en: "Open" },
  "dialog.attach": {
    hy: "Կցել փաստաթղթեր",
    ru: "Прикрепить документы",
    en: "Attach documents",
  },
  "ai.runTitle": {
    hy: "Փոխե՞լ, թե ինչ է գործարկվում",
    ru: "Изменить, что запускается?",
    en: "Change what runs?",
  },
  "ai.runMessage": {
    hy: "{name} մատակարարը կօգտագործի այս կարգավորումները։",
    ru: "Провайдер {name} будет использовать эти настройки.",
    en: "The {name} provider will use these settings.",
  },
  "ai.runDetail": {
    hy: "{settings}\n\nԱյս ծրագիրը կաշխատի ձեր համակարգչի իրավունքներով։ Շարունակեք, միայն եթե ինքներդ եք մուտքագրել սա։",
    ru: "{settings}\n\nПрограмма будет работать с вашими правами на этом компьютере. Продолжайте, только если вы ввели это сами.",
    en: "{settings}\n\nThe program runs with your rights on this computer. Continue only if you typed this yourself.",
  },
  "ai.runConfirm": {
    hy: "Օգտագործել",
    ru: "Использовать",
    en: "Use these settings",
  },
  "auth.signInTitle": {
    hy: "Մուտք — Open Dram",
    ru: "Вход — Open Dram",
    en: "Sign in — Open Dram",
  },
  "auth.signUpTitle": {
    hy: "Ստեղծել հաշիվ — Open Dram",
    ru: "Создать аккаунт — Open Dram",
    en: "Create account — Open Dram",
  },
} as const;

export type HostCopyKey = keyof typeof copy;

export function hostCopy(
  locale: string | null | undefined,
  key: HostCopyKey,
  vars?: Record<string, string | number>,
): string {
  const lang = locale === "hy" || locale === "ru" ? locale : "en";
  let out: string = copy[key][lang];
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      out = out.split(`{${name}}`).join(String(value));
    }
  }
  return out;
}
