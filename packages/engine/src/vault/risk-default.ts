import type { RiskForm } from "../schema/index.ts";

const yesNo = (yes: number) => [
  { value: "yes", label: { hy: "Այո", ru: "Да", en: "Yes" }, weight: yes },
  { value: "no", label: { hy: "Ոչ", ru: "Нет", en: "No" }, weight: 0 },
];

/**
 * Shipped so a new vault can score customers on day one. It mirrors the
 * high-risk criteria CASPs in Armenia apply under the AML/CFT law (PEPs,
 * high-risk jurisdictions, unusual activity, CBA/FMC designations). Saving
 * it from Settings writes config/risk-forms/am-cdd-high-risk.yaml, which
 * then takes precedence over this copy.
 */
export const DEFAULT_RISK_FORMS: RiskForm[] = [
  {
    id: "am-cdd-high-risk",
    version: 1,
    name: {
      hy: "Հաճախորդի ռիսկի գնահատում (ՀՀ)",
      ru: "Оценка риска клиента (РА)",
      en: "Customer risk assessment (AM)",
    },
    description: {
      hy: "Բարձր ռիսկի չափանիշներ՝ ՔՀԱ, երկրի ռիսկ, միջոցների աղբյուր, անսովոր գործունեություն։",
      ru: "Критерии высокого риска: ПДЛ, страновой риск, источник средств, необычная активность.",
      en: "High-risk criteria: PEP, country risk, source of funds, unusual activity.",
    },
    appliesTo: "subject",
    active: true,
    thresholds: { medium: 20, high: 40, prohibited: 100 },
    questions: [
      {
        id: "pep",
        type: "boolean",
        required: true,
        label: {
          hy: "Հաճախորդը, նրա ընտանիքի անդամը կամ մերձավորը քաղաքականապես հայտնի անձ է՞",
          ru: "Клиент, член его семьи или близкое лицо — публичное должностное лицо?",
          en: "Is the customer, a family member or a close associate a politically exposed person?",
        },
        options: yesNo(40),
        bands: [],
      },
      {
        id: "sanctions",
        type: "boolean",
        required: true,
        prefill: "sumsub.aml_hit",
        label: {
          hy: "Հաստատված պատժամիջոցների կամ բացասական լրատվության համընկնում կա՞",
          ru: "Есть подтверждённое совпадение по санкциям или негативным СМИ?",
          en: "Is there a confirmed sanctions or adverse-media match?",
        },
        options: yesNo(100),
        bands: [],
      },
      {
        id: "country",
        type: "choice",
        required: true,
        label: {
          hy: "Բնակության կամ քաղաքացիության երկրի ռիսկը",
          ru: "Риск страны проживания или гражданства",
          en: "Country risk (residence or nationality)",
        },
        options: [
          {
            value: "standard",
            label: { hy: "Ստանդարտ", ru: "Стандартный", en: "Standard" },
            weight: 0,
          },
          {
            value: "increased",
            label: {
              hy: "FATF ուժեղացված մոնիթորինգ",
              ru: "Усиленный мониторинг FATF",
              en: "FATF increased monitoring",
            },
            weight: 25,
          },
          {
            value: "high",
            label: {
              hy: "FATF գործողությունների կոչ / չհամագործակցող",
              ru: "Призыв FATF к действию / несотрудничающая",
              en: "FATF call for action / non-cooperative",
            },
            weight: 60,
          },
        ],
        bands: [],
      },
      {
        id: "cba_designation",
        type: "boolean",
        required: true,
        label: {
          hy: "ԿԲ-ն կամ ՖՄԿ-ն հաճախորդին կամ նրա երկիրը նշել է որպես բարձր ռիսկային՞",
          ru: "ЦБ или ЦФМ отнесли клиента или его страну к высокому риску?",
          en: "Has the CBA or the FMC designated the customer or their country as high-risk?",
        },
        options: yesNo(60),
        bands: [],
      },
      {
        id: "source_of_funds",
        type: "choice",
        required: true,
        label: {
          hy: "Միջոցների աղբյուրի ապացույց",
          ru: "Подтверждение источника средств",
          en: "Source of funds evidence",
        },
        options: [
          {
            value: "documented",
            label: {
              hy: "Փաստաթղթավորված",
              ru: "Документально",
              en: "Documented",
            },
            weight: 0,
          },
          {
            value: "partial",
            label: { hy: "Մասնակի", ru: "Частично", en: "Partly documented" },
            weight: 15,
          },
          {
            value: "none",
            label: { hy: "Չկա", ru: "Нет", en: "Not documented" },
            weight: 30,
          },
        ],
        bands: [],
      },
      {
        id: "monthly_volume_amd",
        type: "number",
        required: false,
        label: {
          hy: "Սպասվող ամսական ծավալ (դրամ)",
          ru: "Ожидаемый месячный объём (драм)",
          en: "Expected monthly volume (AMD)",
        },
        options: [],
        bands: [
          { min: null, max: 5_000_000, weight: 0 },
          { min: 5_000_000, max: 20_000_000, weight: 10 },
          { min: 20_000_000, max: null, weight: 25 },
        ],
      },
      {
        id: "unusual_activity",
        type: "boolean",
        required: true,
        label: {
          hy: "Անսովոր կամ բարդ գործունեություն՝ առանց հստակ տնտեսական նպատակի՞",
          ru: "Необычная или сложная активность без явной экономической цели?",
          en: "Unusual or complex activity without a clear economic purpose?",
        },
        options: yesNo(30),
        bands: [],
      },
      {
        id: "non_face_to_face",
        type: "boolean",
        required: false,
        label: {
          hy: "Նույնականացումը կատարվել է առանց անձնական հանդիպման կամ վավերացված տեսազանգի՞",
          ru: "Идентификация без личной встречи или подтверждённого видеозвонка?",
          en: "Onboarded without face-to-face or verified video identification?",
        },
        options: yesNo(10),
        bands: [],
      },
    ],
  },
  {
    id: "eu-cdd-high-risk",
    version: 1,
    name: {
      hy: "Հաճախորդի ռիսկի գնահատում (ԵՄ MiCA)",
      ru: "Оценка риска клиента (ЕС MiCA)",
      en: "Customer risk assessment (EU MiCA)",
    },
    description: {
      hy: "Բարձր ռիսկի չափանիշներ՝ ՔՀԱ, երկրի ռիսկ, միջոցների աղբյուր, անսովոր գործունեություն (ԵՄ AML / MiCA / Ազգային իրավասու մարմին).",
      ru: "Критерии высокого риска: ПДЛ, страновой риск, источник средств, необычная активность (EU AML / MiCA / НКО).",
      en: "High-risk criteria: PEP, country risk, source of funds, unusual activity (EU AML / MiCA / NCA).",
    },
    appliesTo: "subject",
    active: true,
    thresholds: { medium: 20, high: 40, prohibited: 100 },
    questions: [
      {
        id: "pep",
        type: "boolean",
        required: true,
        label: {
          hy: "Հաճախորդը, նրա ընտանիքի անդամը կամ մերձավորը քաղաքականապես հայտնի անձ է՞",
          ru: "Клиент, член его семьи или близкое лицо — публичное должностное лицо?",
          en: "Is the customer, a family member or a close associate a politically exposed person?",
        },
        options: yesNo(40),
        bands: [],
      },
      {
        id: "sanctions",
        type: "boolean",
        required: true,
        prefill: "sumsub.aml_hit",
        label: {
          hy: "Հաստատված պատժամիջոցների կամ բացասական լրատվության համընկնում կա՞",
          ru: "Есть подтверждённое совпадение по санкциям или негативным СМИ?",
          en: "Is there a confirmed sanctions or adverse-media match?",
        },
        options: yesNo(100),
        bands: [],
      },
      {
        id: "country",
        type: "choice",
        required: true,
        label: {
          hy: "Բնակության կամ քաղաքացիության երկրի ռիսկը",
          ru: "Риск страны проживания или гражданства",
          en: "Country risk (residence or nationality)",
        },
        options: [
          {
            value: "standard",
            label: { hy: "Ստանդարտ", ru: "Стандартный", en: "Standard" },
            weight: 0,
          },
          {
            value: "increased",
            label: {
              hy: "FATF ուժեղացված մոնիթորինգ",
              ru: "Усиленный мониторинг FATF",
              en: "FATF increased monitoring",
            },
            weight: 25,
          },
          {
            value: "high",
            label: {
              hy: "FATF գործողությունների կոչ / չհամագործակցող",
              ru: "Призыв FATF к действию / несотрудничающая",
              en: "FATF call for action / non-cooperative",
            },
            weight: 60,
          },
        ],
        bands: [],
      },
      {
        id: "nca_designation",
        type: "boolean",
        required: true,
        label: {
          hy: "Ազգային իրավասու մարմինը կամ ԵՄ AML մարմինը հաճախորդին կամ նրա երկիրը նշել է որպես բարձր ռիսկային՞",
          ru: "НКО или орган ЕС по ПОД/ФТ отнесли клиента или его страну к высокому риску?",
          en: "Has an EU AML authority or the national competent authority designated the customer or their country as high-risk?",
        },
        options: yesNo(60),
        bands: [],
      },
      {
        id: "source_of_funds",
        type: "choice",
        required: true,
        label: {
          hy: "Միջոցների աղբյուրի ապացույց",
          ru: "Подтверждение источника средств",
          en: "Source of funds evidence",
        },
        options: [
          {
            value: "documented",
            label: {
              hy: "Փաստաթղթավորված",
              ru: "Документально",
              en: "Documented",
            },
            weight: 0,
          },
          {
            value: "partial",
            label: { hy: "Մասնակի", ru: "Частично", en: "Partly documented" },
            weight: 15,
          },
          {
            value: "none",
            label: { hy: "Չկա", ru: "Нет", en: "Not documented" },
            weight: 30,
          },
        ],
        bands: [],
      },
      {
        id: "monthly_volume_eur",
        type: "number",
        required: false,
        label: {
          hy: "Սպասվող ամսական ծավալ (եվրո)",
          ru: "Ожидаемый месячный объём (евро)",
          en: "Expected monthly volume (EUR)",
        },
        options: [],
        bands: [
          { min: null, max: 10_000, weight: 0 },
          { min: 10_000, max: 50_000, weight: 10 },
          { min: 50_000, max: null, weight: 25 },
        ],
      },
      {
        id: "unusual_activity",
        type: "boolean",
        required: true,
        label: {
          hy: "Անսովոր կամ բարդ գործունեություն՝ առանց հստակ տնտեսական նպատակի՞",
          ru: "Необычная или сложная активность без явной экономической цели?",
          en: "Unusual or complex activity without a clear economic purpose?",
        },
        options: yesNo(30),
        bands: [],
      },
      {
        id: "non_face_to_face",
        type: "boolean",
        required: false,
        label: {
          hy: "Նույնականացումը կատարվել է առանց անձնական հանդիպման կամ վավերացված տեսազանգի՞",
          ru: "Идентификация без личной встречи или подтверждённого видеозвонка?",
          en: "Onboarded without face-to-face or verified video identification?",
        },
        options: yesNo(10),
        bands: [],
      },
    ],
  },
  {
    id: "ge-cdd-high-risk",
    version: 1,
    name: {
      hy: "Հաճախորդի ռիսկի գնահատում (Վրաստան)",
      ru: "Оценка риска клиента (Грузия)",
      en: "Customer risk assessment (GE)",
    },
    description: {
      hy: "Բարձր ռիսկի չափանիշներ՝ ՔՀԱ, երկրի ռիսկ, միջոցների աղբյուր, անսովոր գործունեություն (ԱԲԳ / ՖՄԾ)։",
      ru: "Критерии высокого риска: ПДЛ, страновой риск, источник средств, необычная активность (НБГ / СФМ).",
      en: "High-risk criteria: PEP, country risk, source of funds, unusual activity (NBG / FMS).",
    },
    appliesTo: "subject",
    active: true,
    thresholds: { medium: 20, high: 40, prohibited: 100 },
    questions: [
      {
        id: "pep",
        type: "boolean",
        required: true,
        label: {
          hy: "Հաճախորդը, նրա ընտանիքի անդամը կամ մերձավորը քաղաքականապես հայտնի անձ է՞",
          ru: "Клиент, член его семьи или близкое лицо — публичное должностное лицо?",
          en: "Is the customer, a family member or a close associate a politically exposed person?",
        },
        options: yesNo(40),
        bands: [],
      },
      {
        id: "sanctions",
        type: "boolean",
        required: true,
        prefill: "sumsub.aml_hit",
        label: {
          hy: "Հաստատված պատժամիջոցների կամ բացասական լրատվության համընկնում կա՞",
          ru: "Есть подтверждённое совпадение по санкциям или негативным СМИ?",
          en: "Is there a confirmed sanctions or adverse-media match?",
        },
        options: yesNo(100),
        bands: [],
      },
      {
        id: "country",
        type: "choice",
        required: true,
        label: {
          hy: "Բնակության կամ քաղաքացիության երկրի ռիսկը",
          ru: "Риск страны проживания или гражданства",
          en: "Country risk (residence or nationality)",
        },
        options: [
          {
            value: "standard",
            label: { hy: "Ստանդարտ", ru: "Стандартный", en: "Standard" },
            weight: 0,
          },
          {
            value: "increased",
            label: {
              hy: "FATF ուժեղացված մոնիթորինգ",
              ru: "Усиленный мониторинг FATF",
              en: "FATF increased monitoring",
            },
            weight: 25,
          },
          {
            value: "high",
            label: {
              hy: "FATF գործողությունների կոչ / չհամագործակցող",
              ru: "Призыв FATF к действию / несотрудничающая",
              en: "FATF call for action / non-cooperative",
            },
            weight: 60,
          },
        ],
        bands: [],
      },
      {
        id: "nbg_designation",
        type: "boolean",
        required: true,
        label: {
          hy: "ԱԲԳ-ն կամ Վրաստանի ֆինանսական մոնիթորինգի ծառայությունը հաճախորդին կամ նրա երկիրը նշել է որպես բարձր ռիսկային՞",
          ru: "НБГ или Служба финансового мониторинга Грузии отнесли клиента или его страну к высокому риску?",
          en: "Has the NBG or the Financial Monitoring Service of Georgia designated the customer or their country as high-risk?",
        },
        options: yesNo(60),
        bands: [],
      },
      {
        id: "source_of_funds",
        type: "choice",
        required: true,
        label: {
          hy: "Միջոցների աղբյուրի ապացույց",
          ru: "Подтверждение источника средств",
          en: "Source of funds evidence",
        },
        options: [
          {
            value: "documented",
            label: {
              hy: "Փաստաթղթավորված",
              ru: "Документально",
              en: "Documented",
            },
            weight: 0,
          },
          {
            value: "partial",
            label: { hy: "Մասնակի", ru: "Частично", en: "Partly documented" },
            weight: 15,
          },
          {
            value: "none",
            label: { hy: "Չկա", ru: "Нет", en: "Not documented" },
            weight: 30,
          },
        ],
        bands: [],
      },
      {
        id: "monthly_volume_gel",
        type: "number",
        required: false,
        label: {
          hy: "Սպասվող ամսական ծավալ (լարի)",
          ru: "Ожидаемый месячный объём (лари)",
          en: "Expected monthly volume (GEL)",
        },
        options: [],
        bands: [
          { min: null, max: 50_000, weight: 0 },
          { min: 50_000, max: 200_000, weight: 10 },
          { min: 200_000, max: null, weight: 25 },
        ],
      },
      {
        id: "unusual_activity",
        type: "boolean",
        required: true,
        label: {
          hy: "Անսովոր կամ բարդ գործունեություն՝ առանց հստակ տնտեսական նպատակի՞",
          ru: "Необычная или сложная активность без явной экономической цели?",
          en: "Unusual or complex activity without a clear economic purpose?",
        },
        options: yesNo(30),
        bands: [],
      },
      {
        id: "non_face_to_face",
        type: "boolean",
        required: false,
        label: {
          hy: "Նույնականացումը կատարվել է առանց անձնական հանդիպման կամ վավերացված տեսազանգի՞",
          ru: "Идентификация без личной встречи или подтверждённого видеозвонка?",
          en: "Onboarded without face-to-face or verified video identification?",
        },
        options: yesNo(10),
        bands: [],
      },
    ],
  },
];
