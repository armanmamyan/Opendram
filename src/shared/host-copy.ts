/**
 * Sentences the main process shows itself: the native menu, the deep-link
 * confirm, folder dialogs, and the sign-in window title. The renderer passes
 * its own `t()` strings when it opens a dialog.
 */
const copy = {
  "menu.file": { hy: "Ֆայլ", ru: "Файл", en: "File" },
  "menu.newRecord": { hy: "Նոր գրառում", ru: "Новая запись", en: "New record" },
  "menu.newUser": {
    hy: "Նոր օգտատեր",
    ru: "Новый пользователь",
    en: "New user",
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
  "menu.users": { hy: "Օգտատերեր", ru: "Пользователи", en: "Users" },
  "menu.wallets": { hy: "Դրամապանակներ", ru: "Кошельки", en: "Wallets" },
  "menu.transactions": { hy: "Գործարքներ", ru: "Сделки", en: "Transactions" },
  "menu.cases": { hy: "Դեպքեր", ru: "Кейсы", en: "Cases" },
  "menu.orders": {
    hy: "Հաճախորդի պատվերներ",
    ru: "Заказы клиентов",
    en: "Client orders",
  },
  "menu.rates": { hy: "ԿԲ փոխարժեքներ", ru: "Курсы ЦБ", en: "CBA rates" },
  "menu.settings": { hy: "Կարգավորումներ…", ru: "Настройки…", en: "Settings…" },
  "menu.tour": {
    hy: "Ցուցադրել շրջայցը",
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
    hy: "Հղումը խնդրում է Open Dram-ին բացել պահոցի թղթապանակ։",
    ru: "Ссылка просит Open Dram открыть папку хранилища.",
    en: "A link asked Open Dram to open a vault folder.",
  },
  "dialog.linkDetail": {
    hy: "{path}\n\nՇարունակեք միայն եթե դուք եք սկսել սա և վստահում եք թղթապանակին։ Այժմ բաց պահոցը կփակվի։",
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
