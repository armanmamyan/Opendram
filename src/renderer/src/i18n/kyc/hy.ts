import type { kycEn } from "./en";

export const kycHy: Record<keyof typeof kycEn, string> = {
  "settings.kyc.sumsub.title": "Ինտեգրումներ · Sumsub",
  "settings.kyc.sumsub.empty":
    "Կարող եք ինքներդ ստուգել փաստաթղթերը կամ միացնել Sumsub-ը և հաճախորդին ուղարկել ստուգման հղում։",
  "settings.kyc.sumsub.connect": "Միացնել Sumsub-ը",
  "settings.kyc.sumsub.showMe": "Ինչպե՞ս միացնել",
  "settings.kyc.sumsub.displayName": "Անվանում",
  "settings.kyc.sumsub.environment": "Միջավայր",
  "settings.kyc.sumsub.appToken": "Հավելվածի մուտքի բանալի",
  "settings.kyc.sumsub.appSecret": "Գաղտնի բանալի",
  "settings.kyc.sumsub.levelName": "Ստուգման մակարդակի անուն",
  "settings.kyc.sumsub.levelHint":
    "Պատճենեք անունը Sumsub-ից՝ պահպանելով մեծատառերն ու փոքրատառերը։ Այս մակարդակը կկիրառվի բոլոր նոր հաճախորդների համար։",
  "settings.kyc.sumsub.keysHint":
    "Բանալիները պահվում են այս համակարգչի պաշտպանված պահոցում։ Դրանք չեն գրանցվում մատյանում կամ պահոցի ֆայլերում։",
  "settings.kyc.sumsub.default": "Նոր հաճախորդներին ստուգել Sumsub-ով",
  "settings.kyc.sumsub.save": "Ստուգել և միացնել",
  "settings.kyc.sumsub.rotateTitle": "Փոխել Sumsub բանալիները",
  "settings.kyc.sumsub.token": "Մուտքի բանալի",
  "settings.kyc.sumsub.level": "Ստուգման մակարդակ",
  "settings.kyc.sumsub.lastTest": "Վերջին ստուգում",
  "settings.kyc.sumsub.testOk": "Հաջող · {when}",
  "settings.kyc.sumsub.testFail": "Անհաջող · {when}",
  "settings.kyc.sumsub.test": "Ստուգել",
  "settings.kyc.sumsub.rotate": "Փոխել բանալիները",
  "settings.kyc.sumsub.disconnect": "Անջատել",
  "settings.kyc.sumsub.disconnectBody":
    "Անջատելուց հետո նոր հաճախորդների փաստաթղթերը պետք է ստուգեք ինքներդ։ Նախկին ստուգումների արդյունքները կպահպանվեն։",
  "settings.kyc.sumsub.reconnect": "Կրկին միացնել",
  "settings.kyc.sumsub.disabled": "Անջատված է",
  "settings.kyc.sumsub.active": "Միացված է",
  "settings.kyc.sumsub.webhook":
    "Երբ հաճախորդն ավարտի ստուգումը, բացեք նրա քարտը և սեղմեք «Թարմացնել կարգավիճակը»։",
  "settings.kyc.sumsub.keysMissing":
    "Այս միացման բանալիները այս համակարգչում չեն։ Օգտագործեք «Փոխել բանալիները»՝ դրանք այստեղ մուտքագրելու համար։",
  "settings.kyc.sumsub.noKeychain":
    "Այս համակարգչում հնարավոր չէ ապահով պահել Sumsub-ի բանալիները։",
  "settings.kyc.default.title": "Ինչպե՞ս ստուգել նոր հաճախորդներին",
  "settings.kyc.default.hint":
    "Ընտրեք հիմնական եղանակը։ Յուրաքանչյուր հաճախորդի համար այն կարող եք փոխել տվյալները լրացնելիս։",
  "settings.kyc.default.sumsubDisabled": "Նախ միացրեք Sumsub-ը",
  "settings.kyc.role.title": "Դերը այս համակարգչում",
  "settings.kyc.role.hint":
    "Օպերատորը կարող է գրանցել գործարք միայն հաճախորդի ինքնությունը հաստատելուց հետո։ Ղեկավարը կամ համապատասխանության մասնագետը կարող է բացառություն անել՝ գրավոր նշելով պատճառը։",
  "settings.localUser.title": "Տեղական հաշիվ",
  "settings.localUser.hint":
    "Նշվում է որպես Օպերատոր այս պահոցի նոր գործարքներում։ Դերը որոշում է, թե ինչ կարող եք հաստատել։",
  "settings.localUser.setup":
    "Այս պահոցը դեռ տեղական հաշիվ չունի։ Ավելացրեք այն, որպեսզի նոր գործարքներում դուք նշվեք որպես Օպերատոր։",
  "settings.localUser.saved": "Հաշիվը պահպանված է",

  "kyc.method.sumsub.hint":
    "Հաճախորդի տվյալները պահպանելուց հետո կստանաք ստուգման հղում։ Ուղարկեք այն հաճախորդին։",
  "kyc.method.manual.hint": "Ինքներդ ստուգեք փաստաթուղթը և գրանցեք արդյունքը։",
  "kyc.method.skip.hint":
    "Պահպանեք հաճախորդի տվյալները հիմա։ Գործարք գրանցելու համար նախ ավարտեք ստուգումը։",

  "kyc.err.SUMSUB_AUTH":
    "Sumsub-ը չընդունեց մուտքի բանալին։ Ստուգեք այն «Կարգավորումներ» բաժնում։",
  "kyc.err.SUMSUB_LEVEL":
    "Sumsub-ում «{level}» անունով ստուգման մակարդակ չկա։ Ստուգեք անվանումը «Կարգավորումներ» բաժնում։",
  "kyc.err.SUMSUB_DUPLICATE": "Sumsub-ում այս հաճախորդի համար արդեն դիմորդ կա։",
  "kyc.err.SUMSUB_NOT_FOUND": "Sumsub-ը չգտավ այս դիմորդին։",
  "kyc.err.SUMSUB_RATE_LIMIT":
    "Sumsub-ը սահմանափակում է հարցումները։ Փորձեք մեկ րոպեից։",
  "kyc.err.SUMSUB_TIMEOUT": "Sumsub-ը ժամանակին չպատասխանեց։",
  "kyc.err.SUMSUB_NETWORK": "Sumsub-ին միանալ չհաջողվեց։ Ստուգեք ինտերնետը։",
  "kyc.err.SUMSUB_REJECTED": "Sumsub-ը մերժեց հարցումը։",
  "kyc.err.SUMSUB_ENV_MISMATCH":
    "Բանալին այլ միջավայրի համար է։ Ստուգեք՝ փորձնակա՞ն, թե՞ աշխատանքային միջավայրն եք ընտրել։",
  "kyc.err.SUMSUB_KEYS_MISSING":
    "Sumsub բանալիները այս համակարգչում չեն։ Փոխեք բանալիները Կարգավորումներում։",
  "kyc.err.SECRETS_UNAVAILABLE":
    "Բանալիների պաշտպանված պահոցն անհասանելի է։ Փորձեք ավելի ուշ։",
  "kyc.err.NOT_CONNECTED": "Sumsub-ը միացված չէ։",
  "kyc.err.VALIDATION":
    "Մուտքագրեք մուտքի բանալին, գաղտնի բանալին և ստուգման մակարդակի անունը։",
  "kyc.err.generic": "Ստուգումը չհաջողվեց։ Կրկին փորձեք։",

  "kyc.new.type": "Տեսակ",
  "kyc.new.section": "Ինքնության ստուգում",
  "kyc.new.createLink": "Պահպանել և ստանալ հղումը",
  "kyc.new.createManual": "Պահպանել տվյալներն ու ստուգման արդյունքը",
  "kyc.new.createOnly": "Ավելացնել հաճախորդ",
  "kyc.new.withoutKyc": "Ավելացնել և ստուգել ավելի ուշ",
  "kyc.new.useManual": "Ստուգել ինքնուրույն",
  "kyc.new.useSumsub": "Ստանալ Sumsub-ի հղում",
  "kyc.new.skipNote":
    "Հաճախորդի տվյալները կպահպանվեն։ Գործարք գրանցելու համար նախ հաստատեք նրա ինքնությունը։",
  "kyc.recap.connection": "Միացում",
  "kyc.recap.level": "Ստուգման մակարդակ",
  "kyc.recap.sends": "Տվյալներ, որոնք կուղարկվեն Sumsub-ին",
  "kyc.recap.none":
    "Եթե նշեք էլ․ հասցե կամ հեռախոսահամար, Sumsub-ն այն կլրացնի ավտոմատ։",
  "kyc.recap.ttl":
    "Հղումը գործում է 30 րոպե։ Նորը կարող եք ստանալ հաճախորդի էջից։",

  "kyc.manual.title": "Փաստաթղթի ստուգում",
  "kyc.manual.status": "Որոշում",
  "kyc.manual.aml": "AML ստուգում",
  "kyc.manual.docType": "Փաստաթղթի տեսակ",
  "kyc.manual.docCountry": "Փաստաթուղթը տված երկիրը",
  "kyc.manual.docValidUntil": "Վավեր է մինչև",
  "kyc.manual.nameOnDoc": "Անունը փաստաթղթում",
  "kyc.manual.dobOnDoc": "Ծննդյան ամսաթիվը փաստաթղթում",
  "kyc.manual.reason": "Պատճառ",
  "kyc.manual.reasonHint": "Եթե մերժում եք, նշեք պատճառը։",
  "kyc.manual.save": "Պահպանել ստուգման արդյունքը",

  "kyc.panel.title": "Ինքնության ստուգում",
  "kyc.panel.none": "Հաճախորդի ինքնությունը դեռ չեք ստուգել։",
  "kyc.panel.method": "Եղանակ",
  "kyc.panel.level": "Ստուգման մակարդակ",
  "kyc.panel.link": "Ստուգման հղում",
  "kyc.panel.copy": "Պատճենել հղումը",
  "kyc.panel.copied": "Հղումը պատճենված է",
  "kyc.panel.expires": "Վավեր է մինչև {when}",
  "kyc.panel.expired": "Հղման ժամկետն անցել է",
  "kyc.panel.fetch": "Թարմացնել կարգավիճակը",
  "kyc.panel.newLink": "Ստանալ նոր հղում",
  "kyc.panel.retry": "Կրկին փորձել Sumsub-ով",
  "kyc.panel.startSumsub": "Սկսել ստուգումը Sumsub-ով",
  "kyc.panel.useManual": "Ստուգել ինքնուրույն",
  "kyc.panel.override": "Հաստատել բացառության կարգով",
  "kyc.panel.overridden": "Հաստատվել է բացառության կարգով",
  "kyc.panel.overrideReason": "Բացառության պատճառը՝ {reason}",
  "kyc.panel.lastFetched": "Վերջին թարմացում՝ {when}",
  "kyc.panel.fetchHint":
    "Sumsub-ի արդյունքն ինքնուրույն չի թարմացվում։ Երբ հաճախորդն ավարտի ստուգումը, սեղմեք «Թարմացնել կարգավիճակը»։",
  "kyc.panel.history": "Ստուգումների պատմություն",
  "kyc.panel.doc": "Փաստաթուղթ",
  "kyc.panel.aml": "AML",
  "kyc.panel.verifiedAt": "Ինքնությունը հաստատվել է",
  "kyc.panel.fetched": "Կարգավիճակը թարմացվեց Sumsub-ից։",
  "kyc.banner.linked":
    "Sumsub հղումը պատրաստ է։ Պատճենեք և ուղարկեք հաճախորդին։",
  "kyc.banner.failed":
    "Հաճախորդի տվյալները պահպանվեցին, բայց Sumsub-ի հղումը չստեղծվեց։ Փորձեք նորից կամ ինքներդ ստուգեք փաստաթղթերը։",
  "kyc.banner.manual": "Ստուգման արդյունքը պահպանվեց՝ {status}։",

  "kyc.event.applicant.created": "Ստուգումը սկսվեց",
  "kyc.event.applicant.link_issued": "Ստեղծվեց ստուգման հղումը",
  "kyc.event.applicant.status_changed": "Կարգավիճակը փոխվեց",
  "kyc.event.applicant.fetched": "Ստուգման արդյունքը ստացվեց Sumsub-ից",
  "kyc.event.applicant.manual_override": "Հաստատվեց բացառության կարգով",
  "kyc.event.provider.fetch_requested": "Հարցում Sumsub-ին",
  "kyc.event.provider.connected": "Sumsub-ը միացվեց",
  "kyc.event.provider.disabled": "Sumsub-ն անջատվեց",
  "kyc.event.provider.tested": "Միացումը ստուգվեց",

  "kyc.override.title": "Հաստատել ինքնությունը բացառության կարգով",
  "kyc.override.body":
    "Հաճախորդի ({name}) ինքնությունը կհամարվի հաստատված նաև հետագա գործարքների համար։ Մատյանում կգրանցվեն ձեր որոշումն ու պատճառը։",
  "kyc.override.reasonCode": "Պատճառի տեսակ",
  "kyc.override.reason": "Ինչո՞ւ եք հաստատում հաճախորդի ինքնությունը",
  "kyc.override.confirm": "Հաստատել բացառության կարգով",
  "kyc.override.forbidden":
    "Միայն ղեկավարն ու համապատասխանության մասնագետը կարող են բացառություն անել։ Դուք մուտք եք գործել որպես օպերատոր։",

  "kyc.gate.locked":
    "Գործարք գրանցելու համար նախ հաստատեք հաճախորդի ինքնությունը։ Ստուգման կարգավիճակը՝ {status}։",
  "kyc.gate.operator":
    "Ավարտեք ստուգումը հաճախորդի էջում կամ դիմեք համապատասխանության մասնագետին։",
  "kyc.gate.override": "Հաստատել բացառության կարգով",
  "kyc.gate.openUser": "Բացել հաճախորդի քարտը",

  "subjects.filter.kyc": "KYC",
  "subjects.filter.kycAll": "Բոլոր կարգավիճակները",

  "help.kycTour": "Ինչպես ստուգել հաճախորդի ինքնությունը",
  "help.kycGuides": "Ինքնության ստուգման ուղեցույցներ",
  "help.kycGuides.hint":
    "Դիագրամներով ամբողջական ուղեցույցները բացվում են Open Dram կայքում՝ ձեր լեզվով։",
  "help.guide.kyc-overview": "KYC-ն Open Dram-ում",
  "help.guide.sumsub-byok": "Միացնել Sumsub-ը ձեր բանալիներով",
  "help.guide.kyc-new-user": "Ինչպես ավելացնել և ստուգել հաճախորդին",
  "help.guide.kyc-booking-gate":
    "Երբ կարելի է գործարք գրանցել բացառության կարգով",
  "help.guide.kyc-reference": "KYC տվյալների տեղեկատու",

  "tour.kyc.title": "Հաճախորդի ինքնության ստուգում",
  "tour.kyc.body":
    "Հաճախորդի անվան կողքին երևում է ստուգման կարգավիճակը։ Գործարք գրանցելու համար նախ հաստատեք նրա ինքնությունը։",
  "tourKyc.step1.title": "Միացրեք Sumsub-ը մեկ անգամ",
  "tourKyc.step1.body":
    "Մուտքագրեք Sumsub-ի մուտքի և գաղտնի բանալիները։ Նշեք ստուգման մակարդակի անունը և ստուգեք կապը։",
  "tourKyc.step2.title": "Ինչպե՞ս եք ստուգելու նոր հաճախորդներին",
  "tourKyc.step2.body":
    "Ընտրեք՝ ինչպես եք ստուգելու նոր հաճախորդներին։ Յուրաքանչյուր հաճախորդի համար կարող եք առանձին փոխել ընտրությունը։",
  "tourKyc.step3.title": "Ո՞վ ինչ կարող է անել",
  "tourKyc.step3.body":
    "Օպերատորը գրանցում է գործարքը ստուգումից հետո։ Ղեկավարը կամ համապատասխանության մասնագետը կարող է բացառություն անել՝ նշելով պատճառը։",
  "tourKyc.step4.title": "Ավելացրեք հաճախորդին",
  "tourKyc.step4.body":
    "Ընտրեք անձ կամ ընկերություն և լրացրեք տվյալները։ Եթե ընտրել եք Sumsub-ը, ստուգման հղումը կգտնեք հաճախորդի քարտում։",
  "tourKyc.step5.title": "Ինչպես փոխել ստուգման եղանակը",
  "tourKyc.step5.body":
    "Կարող եք ինքներդ ստուգել փաստաթուղթը կամ պահպանել տվյալները և ստուգումն ավարտել ավելի ուշ։",
  "tourKyc.step6.title": "Ստուգման արդյունքը",
  "tourKyc.step6.body":
    "Պատճենեք հղումն ու ուղարկեք հաճախորդին։ Երբ նա ավարտի ստուգումը, թարմացրեք կարգավիճակը։",
  "tourKyc.step7.title": "Երբ կարելի է գործարք գրանցել",
  "tourKyc.step7.body":
    "Եթե ստուգումը դեռ չի ավարտվել, օպերատորը չի կարող գրանցել գործարքը։ Բացառության դեպքում մատյանում նախ գրանցվում է հաստատման պատճառը, ապա՝ գործարքը։",
  "tourKyc.step8.title": "Կարդացեք ամբողջական ուղեցույցը",
  "tourKyc.step8.body":
    "Բոլոր քայլերը, սխալների դեպքերը և դիագրամները կայքի KYC ուղեցույցներում են։",
  "tourKyc.openGuide": "Բացել ամբողջական ուղեցույցը",
};
