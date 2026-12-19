import type { Locale } from "../schema/enums.ts";

/**
 * Every label printed on the customer instruction (Հանձնարարություն), in the
 * three document languages. The document language is chosen at export and is
 * independent of the interface and vault language.
 */
const en = {
  title: "Instruction",
  subtitle: "Customer instruction No. {no}",
  details: "Transaction details",
  address: "Address",
  taxId: "Tax ID",
  registrationNumber: "Registration No.",
  phone: "Phone",
  email: "Email",
  txId: "Transaction ID",
  txNo: "Transaction No.",
  dateTime: "Date and time",
  txType: "Transaction type",
  operator: "Operator",
  customer: "Customer",
  customerId: "Customer ID",
  document: "Identification document",
  kycAtPosting: "KYC status at posting",
  dueAt: "Execution deadline",
  notSet: "Not set",

  gives: "Customer gives",
  receives: "Customer receives",
  services: "Services",
  colNo: "#",
  colAsset: "Asset",
  colNetwork: "Network",
  colQty: "Quantity",
  colRate: "Agreed rate, {ccy}",
  colValue: "Value, {ccy}",
  colDestination: "Destination",
  colService: "Service",
  colPrice: "Price, {ccy}",
  subtotal: "Subtotal",

  payment: "Payment details",
  paymentMethod: "Payment method",
  payoutMethod: "Payout method",
  fiatAccount: "Account",
  railRef: "Payment reference",

  charges: "Fees and charges",
  exchangeCommission: "Exchange commission",
  networkCommission: "Network commission",
  otherExpenses: "Other expenses",
  reimbursement: "Reimbursable expenses",
  companyCommission: "Company commission",
  commissionPercent: "{rate}% of {base}",
  commissionFixed: "Fixed amount",
  compensation: "Total compensation",
  vat: "VAT {rate}%",
  vatOn: "on {base}",
  chargesTotal: "Total fees and charges",

  summary: "Summary",
  buyGross: "Value of crypto assets received",
  sellGross: "Gross proceeds",
  sellDeductions: "Deductions (fees and charges)",
  sellPayout: "Net payout to the customer",
  servicesTotal: "Value of services",
  feesAndCharges: "Fees and charges",
  totalPayable: "Total payable by the customer",
  exGives: "Value the customer gives",
  exReceives: "Value the customer receives",
  exDifference: "Valuation difference (gives − receives)",
  exHigherGives: "The value the customer gives is higher",
  exHigherReceives: "The value the customer receives is higher",
  exEqual: "Both sides are of equal value",
  exNote:
    "The valuation difference is shown for information only. It is not a fee and is not added to the charges.",
  exPayable: "Fees and charges payable by the customer",

  comment: "Comment",
  confirmation:
    "By signing this instruction the customer instructs the Company to carry out the transaction described above and confirms that the details stated in it are correct.",
  sigCustomer: "Customer",
  sigOperator: "Operator, on behalf of the Company",
  sigSignature: "Signature",
  sigName: "Full name",
  sigDate: "Date",

  markVoid: "VOID",
  markSuperseded: "SUPERSEDED",
  bannerVoidRow:
    "VOID. This record cancels transaction No. {no} (ID {id}). The instruction is not valid.",
  bannerVoided:
    "VOID. This transaction was cancelled by record {id}. The instruction is not valid.",
  bannerSuperseded:
    "SUPERSEDED. This transaction was replaced by corrected record {id}. This document is no longer current.",
  bannerCorrection:
    "Correction of transaction No. {no} (ID {id}). This instruction replaces the one issued before the correction.",

  footer: "Instruction No. {no} · {id}",
  page: "Page {n} of {total}",
  timeZone: "time zone {tz}",
} as const;

export type InstructionCopyKey = keyof typeof en;
export type InstructionCopy = Record<InstructionCopyKey, string>;

const hy: InstructionCopy = {
  title: "Հանձնարարություն",
  subtitle: "Հաճախորդի հանձնարարություն № {no}",
  details: "Գործարքի տվյալներ",
  address: "Հասցե",
  taxId: "ՀՎՀՀ",
  registrationNumber: "Գրանցման համար",
  phone: "Հեռախոս",
  email: "Էլ. փոստ",
  txId: "Գործարքի նույնացուցիչ",
  txNo: "Գործարքի համար",
  dateTime: "Ամսաթիվ և ժամ",
  txType: "Գործարքի տեսակ",
  operator: "Օպերատոր",
  customer: "Հաճախորդ",
  customerId: "Հաճախորդի նույնացուցիչ",
  document: "Նույնականացման փաստաթուղթ",
  kycAtPosting: "Ուսումնասիրության կարգավիճակը ձևակերպման պահին",
  dueAt: "Կատարման վերջնաժամկետ",
  notSet: "Սահմանված չէ",

  gives: "Հաճախորդը տրամադրում է",
  receives: "Հաճախորդը ստանում է",
  services: "Ծառայություններ",
  colNo: "#",
  colAsset: "Ակտիվ",
  colNetwork: "Ցանց",
  colQty: "Քանակ",
  colRate: "Համաձայնեցված փոխարժեք, {ccy}",
  colValue: "Արժեք, {ccy}",
  colDestination: "Ստացման հասցե կամ հաշիվ",
  colService: "Ծառայություն",
  colPrice: "Գին, {ccy}",
  subtotal: "Ընդամենը",

  payment: "Վճարման տվյալներ",
  paymentMethod: "Վճարման եղանակ",
  payoutMethod: "Վճարման (հատուցման) եղանակ",
  fiatAccount: "Հաշիվ",
  railRef: "Վճարման տեղեկանիշ",

  charges: "Վճարներ և միջնորդավճարներ",
  exchangeCommission: "Փոխանակման հարթակի միջնորդավճար",
  networkCommission: "Ցանցի միջնորդավճար",
  otherExpenses: "Այլ ծախսեր",
  reimbursement: "Փոխհատուցվող ծախսեր",
  companyCommission: "Ընկերության միջնորդավճար",
  commissionPercent: "{rate}%՝ {base} գումարից",
  commissionFixed: "Ֆիքսված գումար",
  compensation: "Ընդհանուր վարձատրություն",
  vat: "ԱԱՀ {rate}%",
  vatOn: "{base} գումարից",
  chargesTotal: "Ընդամենը վճարներ և միջնորդավճարներ",

  summary: "Ամփոփում",
  buyGross: "Ստացվող կրիպտոակտիվների արժեքը",
  sellGross: "Համախառն հասույթ",
  sellDeductions: "Պահումներ (վճարներ և միջնորդավճարներ)",
  sellPayout: "Հաճախորդին վճարվող զուտ գումար",
  servicesTotal: "Ծառայությունների արժեքը",
  feesAndCharges: "Վճարներ և միջնորդավճարներ",
  totalPayable: "Հաճախորդի կողմից վճարման ենթակա ընդհանուր գումար",
  exGives: "Հաճախորդի տրամադրվող ակտիվների արժեքը",
  exReceives: "Հաճախորդի ստացվող ակտիվների արժեքը",
  exDifference: "Արժեքների տարբերություն (տրամադրվող − ստացվող)",
  exHigherGives: "Հաճախորդի տրամադրվող ակտիվների արժեքն ավելի բարձր է",
  exHigherReceives: "Հաճախորդի ստացվող ակտիվների արժեքն ավելի բարձր է",
  exEqual: "Կողմերի արժեքները հավասար են",
  exNote:
    "Արժեքների տարբերությունը ներկայացված է տեղեկատվական նպատակով։ Այն միջնորդավճար չէ և չի ավելացվում վճարներին։",
  exPayable: "Հաճախորդի կողմից վճարման ենթակա վճարներ և միջնորդավճարներ",

  comment: "Մեկնաբանություն",
  confirmation:
    "Ստորագրելով սույն հանձնարարությունը՝ հաճախորդը հանձնարարում է Ընկերությանը կատարել վերը նկարագրված գործարքը և հաստատում է նշված տվյալների ճշտությունը։",
  sigCustomer: "Հաճախորդ",
  sigOperator: "Օպերատոր՝ Ընկերության անունից",
  sigSignature: "Ստորագրություն",
  sigName: "Անուն, ազգանուն",
  sigDate: "Ամսաթիվ",

  markVoid: "ՉԵՂԱՐԿՎԱԾ",
  markSuperseded: "ՓՈԽԱՐԻՆՎԱԾ",
  bannerVoidRow:
    "ՉԵՂԱՐԿՎԱԾ։ Սույն գրառումը չեղարկում է № {no} գործարքը (նույնացուցիչ՝ {id})։ Հանձնարարությունն ուժ չունի։",
  bannerVoided:
    "ՉԵՂԱՐԿՎԱԾ։ Գործարքը չեղարկվել է {id} գրառմամբ։ Հանձնարարությունն ուժ չունի։",
  bannerSuperseded:
    "ՓՈԽԱՐԻՆՎԱԾ։ Գործարքը փոխարինվել է {id} ուղղված գրառմամբ։ Սույն փաստաթուղթն այլևս արդիական չէ։",
  bannerCorrection:
    "№ {no} գործարքի ուղղում (նույնացուցիչ՝ {id})։ Սույն հանձնարարությունը փոխարինում է մինչև ուղղումը տրված հանձնարարությանը։",

  footer: "Հանձնարարություն № {no} · {id}",
  page: "Էջ {n} / {total}",
  timeZone: "ժամային գոտի՝ {tz}",
};

const ru: InstructionCopy = {
  title: "Поручение",
  subtitle: "Поручение клиента № {no}",
  details: "Данные операции",
  address: "Адрес",
  taxId: "ИНН",
  registrationNumber: "Регистрационный номер",
  phone: "Телефон",
  email: "Эл. почта",
  txId: "Идентификатор операции",
  txNo: "Номер операции",
  dateTime: "Дата и время",
  txType: "Вид операции",
  operator: "Оператор",
  customer: "Клиент",
  customerId: "Идентификатор клиента",
  document: "Документ, удостоверяющий личность",
  kycAtPosting: "Статус проверки клиента на момент операции",
  dueAt: "Срок исполнения",
  notSet: "Не установлен",

  gives: "Клиент передаёт",
  receives: "Клиент получает",
  services: "Услуги",
  colNo: "№",
  colAsset: "Актив",
  colNetwork: "Сеть",
  colQty: "Количество",
  colRate: "Согласованный курс, {ccy}",
  colValue: "Стоимость, {ccy}",
  colDestination: "Адрес или счёт зачисления",
  colService: "Услуга",
  colPrice: "Цена, {ccy}",
  subtotal: "Итого",

  payment: "Платёжные реквизиты",
  paymentMethod: "Способ оплаты",
  payoutMethod: "Способ выплаты",
  fiatAccount: "Счёт",
  railRef: "Референс платежа",

  charges: "Комиссии и расходы",
  exchangeCommission: "Комиссия биржи",
  networkCommission: "Комиссия сети",
  otherExpenses: "Прочие расходы",
  reimbursement: "Возмещаемые расходы",
  companyCommission: "Комиссия компании",
  commissionPercent: "{rate}% от {base}",
  commissionFixed: "Фиксированная сумма",
  compensation: "Общее вознаграждение",
  vat: "НДС {rate}%",
  vatOn: "с суммы {base}",
  chargesTotal: "Итого комиссии и расходы",

  summary: "Итоги",
  buyGross: "Стоимость получаемых криптоактивов",
  sellGross: "Валовая выручка",
  sellDeductions: "Удержания (комиссии и расходы)",
  sellPayout: "Сумма к выплате клиенту (нетто)",
  servicesTotal: "Стоимость услуг",
  feesAndCharges: "Комиссии и расходы",
  totalPayable: "Итого к оплате клиентом",
  exGives: "Стоимость активов, передаваемых клиентом",
  exReceives: "Стоимость активов, получаемых клиентом",
  exDifference: "Разница в стоимости (передаваемое − получаемое)",
  exHigherGives: "Стоимость активов, передаваемых клиентом, выше",
  exHigherReceives: "Стоимость активов, получаемых клиентом, выше",
  exEqual: "Стоимость обеих сторон равна",
  exNote:
    "Разница в стоимости указана для сведения. Она не является комиссией и не включается в расходы.",
  exPayable: "Комиссии и расходы к оплате клиентом",

  comment: "Комментарий",
  confirmation:
    "Подписывая настоящее поручение, клиент поручает Компании провести описанную выше операцию и подтверждает правильность указанных в нём сведений.",
  sigCustomer: "Клиент",
  sigOperator: "Оператор от имени Компании",
  sigSignature: "Подпись",
  sigName: "Ф. И. О.",
  sigDate: "Дата",

  markVoid: "АННУЛИРОВАНО",
  markSuperseded: "ЗАМЕНЕНО",
  bannerVoidRow:
    "АННУЛИРОВАНО. Настоящая запись аннулирует операцию № {no} (идентификатор {id}). Поручение недействительно.",
  bannerVoided:
    "АННУЛИРОВАНО. Операция аннулирована записью {id}. Поручение недействительно.",
  bannerSuperseded:
    "ЗАМЕНЕНО. Операция заменена исправленной записью {id}. Настоящий документ утратил актуальность.",
  bannerCorrection:
    "Исправление операции № {no} (идентификатор {id}). Настоящее поручение заменяет поручение, оформленное до исправления.",

  footer: "Поручение № {no} · {id}",
  page: "Стр. {n} из {total}",
  timeZone: "часовой пояс {tz}",
};

const COPY: Record<Locale, InstructionCopy> = { en, hy, ru };

export function instructionCopy(locale: Locale): InstructionCopy {
  return COPY[locale];
}

type EnumMap = Record<string, string>;

/** Enum values printed on the instruction. */
const ENUMS: Record<Locale, Record<string, EnumMap>> = {
  en: {
    dealType: {
      buy: "Purchase of crypto assets",
      sell: "Sale of crypto assets",
      exchange: "Exchange of crypto assets",
      consultancy: "Consulting services",
    },
    kycStatus: {
      not_started: "Not started",
      link_issued: "Verification link issued",
      pending: "Pending",
      need_docs: "Documents requested",
      approved: "Approved",
      rejected: "Rejected",
      expired: "Expired",
      overridden: "Approved by exception",
    },
    kycLevel: {
      none: "no due diligence",
      simplified: "simplified due diligence",
      standard: "standard due diligence",
      enhanced: "enhanced due diligence",
    },
    docType: {
      passport: "Passport",
      id_card: "ID card",
      residence: "Residence permit",
      registration: "State registration certificate",
      other: "Document",
    },
    destination: {
      customer_account: "Customer account",
      company_account: "Company account",
      customer_wallet: "Customer wallet",
      company_wallet: "Company wallet",
    },
    method: {
      bank_transfer: "Bank transfer",
      cash_desk: "Cash",
      card: "Payment card",
      crypto_in: "Crypto assets",
      stablecoin: "Stablecoin",
      other: "Other",
      onchain: "On-chain transfer",
      internal_ledger: "Internal ledger transfer",
    },
  },
  hy: {
    dealType: {
      buy: "Կրիպտոակտիվների գնում",
      sell: "Կրիպտոակտիվների վաճառք",
      exchange: "Կրիպտոակտիվների փոխանակում",
      consultancy: "Խորհրդատվական ծառայություններ",
    },
    kycStatus: {
      not_started: "Չի սկսվել",
      link_issued: "Նույնականացման հղումը տրամադրված է",
      pending: "Ընթացքի մեջ է",
      need_docs: "Պահանջվում են փաստաթղթեր",
      approved: "Հաստատված",
      rejected: "Մերժված",
      expired: "Ժամկետանց",
      overridden: "Հաստատված՝ բացառության կարգով",
    },
    kycLevel: {
      none: "ուսումնասիրություն չի իրականացվել",
      simplified: "պարզեցված ուսումնասիրություն",
      standard: "ստանդարտ ուսումնասիրություն",
      enhanced: "ուժեղացված ուսումնասիրություն",
    },
    docType: {
      passport: "Անձնագիր",
      id_card: "Նույնականացման քարտ",
      residence: "Կացության քարտ",
      registration: "Պետական գրանցման վկայական",
      other: "Փաստաթուղթ",
    },
    destination: {
      customer_account: "Հաճախորդի հաշիվ",
      company_account: "Ընկերության հաշիվ",
      customer_wallet: "Հաճախորդի դրամապանակ",
      company_wallet: "Ընկերության դրամապանակ",
    },
    method: {
      bank_transfer: "Բանկային փոխանցում",
      cash_desk: "Կանխիկ",
      card: "Վճարային քարտ",
      crypto_in: "Կրիպտոակտիվներ",
      stablecoin: "Կայուն արժույթ (stablecoin)",
      other: "Այլ",
      onchain: "Փոխանցում բլոկչեյնով",
      internal_ledger: "Ներքին հաշվառման փոխանցում",
    },
  },
  ru: {
    dealType: {
      buy: "Покупка криптоактивов",
      sell: "Продажа криптоактивов",
      exchange: "Обмен криптоактивов",
      consultancy: "Консультационные услуги",
    },
    kycStatus: {
      not_started: "Не начата",
      link_issued: "Ссылка для идентификации выдана",
      pending: "На рассмотрении",
      need_docs: "Запрошены документы",
      approved: "Подтверждена",
      rejected: "Отклонена",
      expired: "Срок истёк",
      overridden: "Подтверждена в порядке исключения",
    },
    kycLevel: {
      none: "проверка не проводилась",
      simplified: "упрощённая проверка",
      standard: "стандартная проверка",
      enhanced: "усиленная проверка",
    },
    docType: {
      passport: "Паспорт",
      id_card: "ID-карта",
      residence: "Вид на жительство",
      registration: "Свидетельство о государственной регистрации",
      other: "Документ",
    },
    destination: {
      customer_account: "Счёт клиента",
      company_account: "Счёт компании",
      customer_wallet: "Кошелёк клиента",
      company_wallet: "Кошелёк компании",
    },
    method: {
      bank_transfer: "Банковский перевод",
      cash_desk: "Наличные",
      card: "Платёжная карта",
      crypto_in: "Криптоактивы",
      stablecoin: "Стейблкоин",
      other: "Другое",
      onchain: "Перевод в блокчейне",
      internal_ledger: "Внутренний перевод",
    },
  },
};

export function instructionEnum(
  locale: Locale,
  group:
    | "dealType"
    | "kycStatus"
    | "kycLevel"
    | "docType"
    | "destination"
    | "method",
  value: string,
): string {
  return ENUMS[locale][group]?.[value] ?? value;
}

/** Every enum group and value, for completeness tests. */
export function instructionEnumTable(locale: Locale) {
  return ENUMS[locale];
}
