import type { Locale } from "../schema/enums.ts";

/**
 * Every engine failure is an EngineError with a stable `code`, an optional
 * `field`, and human sentences in hy / ru / en. The UI never sees Zod dumps.
 */
export const ERROR_MESSAGES = {
  VAULT_NOT_OPEN: {
    hy: "Պահոցը բաց չէ։ Նախ ընտրեք թղթապանակ։",
    ru: "Хранилище не открыто. Сначала выберите папку.",
    en: "No vault is open. Pick a folder first.",
  },
  VAULT_NOT_FOUND: {
    hy: "Այս թղթապանակում vault.yaml չկա։",
    ru: "В этой папке нет vault.yaml.",
    en: "This folder has no vault.yaml.",
  },
  VAULT_EXISTS: {
    hy: "Այս թղթապանակում արդեն պահոց կա։",
    ru: "В этой папке уже есть хранилище.",
    en: "This folder already contains a vault.",
  },
  VAULT_LOCKED: {
    hy: "Պահոցը բաց է մեկ այլ պատուհանում։",
    ru: "Хранилище уже открыто в другом окне.",
    en: "This vault is open in another window.",
  },
  VAULT_NEWER_THAN_ENGINE: {
    hy: "Պահոցի ձևաչափը նոր է այս հավելվածից։ Թարմացրեք հավելվածը։",
    ru: "Формат хранилища новее приложения. Обновите приложение.",
    en: "This vault was saved by a newer version. Update the app.",
  },
  VAULT_CORRUPT: {
    hy: "Պահոցի ֆայլը հնարավոր չէ կարդալ։",
    ru: "Не удалось прочитать файл хранилища.",
    en: "A vault file could not be read.",
  },
  NOT_FOUND: {
    hy: "Գրառումը չի գտնվել։",
    ru: "Запись не найдена.",
    en: "Record not found.",
  },
  VALIDATION: {
    hy: "Դաշտը լրացված է սխալ։",
    ru: "Поле заполнено неверно.",
    en: "This field is not valid.",
  },
  REQUIRED: {
    hy: "Այս դաշտը պարտադիր է։",
    ru: "Это поле обязательно.",
    en: "This field is required.",
  },
  TX_NEEDS_SUBJECT: {
    hy: "Գործարքը պետք է ունենա հաճախորդ, բացի ներքին գործարքներից։",
    ru: "У сделки должен быть клиент, кроме внутренних сделок.",
    en: "A posted transaction needs a primary subject unless its kind is internal.",
  },
  TX_ALREADY_POSTED: {
    hy: "Գործարքն արդեն հաստատված է և չի կարող փոխվել։",
    ru: "Сделка уже проведена и не может быть изменена.",
    en: "This transaction is already posted and cannot be edited in place.",
  },
  TX_NOT_POSTED: {
    hy: "Միայն հաստատված գործարքը կարելի է չեղարկել կամ ճշգրտել։",
    ru: "Отменить или скорректировать можно только проведённую сделку.",
    en: "Only a posted transaction can be voided or adjusted.",
  },
  TX_ALREADY_REPLACED: {
    hy: "Այս գործարքն արդեն չեղարկված կամ ճշգրտված է։",
    ru: "Эта сделка уже отменена или скорректирована.",
    en: "This transaction was already voided or adjusted.",
  },
  SUBJECT_HAS_TRANSACTIONS: {
    hy: "Հաճախորդն ունի գործարքներ և կարող է միայն փակվել։",
    ru: "У клиента есть сделки, его можно только закрыть.",
    en: "This subject has transactions and can only be closed, not deleted.",
  },
  LINK_EXISTS: {
    hy: "Այս կապն արդեն կա։",
    ru: "Эта связь уже существует.",
    en: "This link already exists.",
  },
  FILE_NOT_FOUND: {
    hy: "Ֆայլը չի գտնվել։",
    ru: "Файл не найден.",
    en: "File not found.",
  },
  SEED_NOT_INSTALLED: {
    hy: "Փորձնական տվյալները տեղադրված չեն։",
    ru: "Демо-данные не установлены.",
    en: "The sample desk is not installed.",
  },
  SEED_ALREADY_INSTALLED: {
    hy: "Փորձնական տվյալներն արդեն տեղադրված են։",
    ru: "Демо-данные уже установлены.",
    en: "The sample desk is already installed.",
  },
  HASH_CHAIN_BROKEN: {
    hy: "Գործարքների շղթան խախտված է։ Ֆայլերը փոխվել են հավելվածից դուրս։",
    ru: "Цепочка сделок нарушена. Файлы были изменены вне приложения.",
    en: "The transaction hash chain is broken. Files were edited outside the app.",
  },
  WALLET_HAS_CUSTOMERS: {
    hy: "Այս դրամապանակը կցված է հաճախորդի։ Նախ անջատեք այն հաճախորդից, ապա նշեք որպես կազմակերպության դրամապանակ։",
    ru: "Этот кошелёк привязан к клиенту. Сначала отвяжите его, затем отметьте как кошелёк организации.",
    en: "This wallet is attached to a customer. Detach it first, then mark it as an organization wallet.",
  },
  WALLET_IS_ORGANIZATION: {
    hy: "Սա կազմակերպության դրամապանակ է և չի կարող կցվել հաճախորդի։",
    ru: "Это кошелёк организации, его нельзя привязать к клиенту.",
    en: "This is an organization wallet, so it cannot be attached to a customer.",
  },
  KYC_NOT_APPROVED: {
    hy: "Հաճախորդի KYC-ն հաստատված չէ։ Գործարքը հնարավոր չէ հաստատել։",
    ru: "KYC клиента не одобрен. Провести сделку нельзя.",
    en: "This user's KYC is not approved, so the transaction cannot be booked.",
  },
  KYC_OVERRIDE_FORBIDDEN: {
    hy: "KYC-ն կարող է շրջանցել միայն համապատասխանության պատասխանատուն կամ սեփականատերը։",
    ru: "Обойти KYC может только комплаенс или владелец.",
    en: "Only compliance or the owner can override KYC.",
  },
  KYC_REASON_REQUIRED: {
    hy: "Նշեք պատճառը։",
    ru: "Укажите причину.",
    en: "A reason is required.",
  },
  KYC_PROVIDER_NOT_CONNECTED: {
    hy: "Sumsub-ը միացված չէ։ Միացրեք այն Կարգավորումներում։",
    ru: "Sumsub не подключён. Подключите его в Настройках.",
    en: "Sumsub is not connected. Connect it in Settings.",
  },
  KYC_CHAIN_BROKEN: {
    hy: "KYC իրադարձությունների շղթան խախտված է։ Ֆայլերը փոխվել են հավելվածից դուրս։",
    ru: "Цепочка событий KYC нарушена. Файлы были изменены вне приложения.",
    en: "The KYC event chain is broken. Files were edited outside the app.",
  },
  RATE_MISSING: {
    hy: "Այս օրվա համար ԿԲ հաշվարկային փոխարժեք մուտքագրված չէ։ Ավելացրեք այն «Փոխարժեքներ» էջում։",
    ru: "Расчётный курс ЦБ на эту дату не введён. Добавьте его на странице «Курсы».",
    en: "No CBA calculation rate is entered for this date. Add it on the Rates page.",
  },
  KYT_NO_APPLICANT: {
    hy: "Հաճախորդը Sumsub-ում դիմորդ չունի։ Նախ սկսեք Sumsub KYC-ն։",
    ru: "У клиента нет заявителя в Sumsub. Сначала запустите KYC через Sumsub.",
    en: "This user has no Sumsub applicant. Start Sumsub KYC for them first.",
  },
  RISK_FORM_INVALID: {
    hy: "Ռիսկի ձևը սխալ է կազմված։",
    ru: "Форма оценки риска составлена неверно.",
    en: "This risk form is not valid.",
  },
  ORDER_TRANSITION_INVALID: {
    hy: "Ընթացիկ գործարքը հնարավոր չէ տեղափոխել այս կարգավիճակին։",
    ru: "Заказ нельзя перевести в этот статус.",
    en: "This order cannot move to that status.",
  },
  UNKNOWN_OP: {
    hy: "Անհայտ գործողություն։",
    ru: "Неизвестная операция.",
    en: "Unknown operation.",
  },
  PACK_NOT_FOUND: {
    hy: "Երթևեկելի փաթեթը չի գտնվել։",
    ru: "Пакет юрисдикции не найден.",
    en: "Jurisdiction pack not found.",
  },
  PACK_INVALID: {
    hy: "Փաթեթի ֆայլը սխալ է։",
    ru: "Файл пакета повреждён.",
    en: "Jurisdiction pack file is invalid.",
  },
  COMING_SOON: {
    hy: "Շուտով։",
    ru: "Скоро.",
    en: "Coming soon.",
  },
  INTERNAL: {
    hy: "Անսպասելի սխալ։",
    ru: "Непредвиденная ошибка.",
    en: "Unexpected error.",
  },
} as const satisfies Record<string, Record<Locale, string>>;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

export interface EngineFailure {
  ok: false;
  code: ErrorCode;
  field: string | null;
  messageHy: string;
  messageRu: string;
  messageEn: string;
  detail?: string;
}

export class EngineError extends Error {
  readonly code: ErrorCode;
  readonly field: string | null;
  readonly detail: string | undefined;

  constructor(
    code: ErrorCode,
    options: { field?: string | null; detail?: string } = {},
  ) {
    super(
      `${code}${options.field ? ` (${options.field})` : ""}${options.detail ? `: ${options.detail}` : ""}`,
    );
    this.name = "EngineError";
    this.code = code;
    this.field = options.field ?? null;
    this.detail = options.detail;
  }

  toFailure(): EngineFailure {
    const m = ERROR_MESSAGES[this.code];
    const failure: EngineFailure = {
      ok: false,
      code: this.code,
      field: this.field,
      messageHy: m.hy,
      messageRu: m.ru,
      messageEn: m.en,
    };
    if (this.detail) failure.detail = this.detail;
    return failure;
  }

  static fromUnknown(err: unknown): EngineError {
    if (err instanceof EngineError) return err;
    const detail = err instanceof Error ? err.message : String(err);
    return new EngineError("INTERNAL", { detail });
  }
}

export function messageFor(code: ErrorCode, locale: Locale): string {
  return ERROR_MESSAGES[code][locale];
}
