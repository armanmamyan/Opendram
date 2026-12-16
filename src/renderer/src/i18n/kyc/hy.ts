import type { kycEn } from "./en";

export const kycHy: Record<keyof typeof kycEn, string> = {
  "settings.kyc.sumsub.title": "Ինտեգրումներ · Sumsub",
  "settings.kyc.sumsub.empty":
    "Օգտատերեր կարելի է ստեղծել նաև ձեռքով KYC-ով։ Միացրեք Sumsub-ը՝ հաճախորդին ստուգման հղումներ ուղարկելու համար։",
  "settings.kyc.sumsub.connect": "Միացնել Sumsub-ը",
  "settings.kyc.sumsub.showMe": "Ցույց տալ ինչպես",
  "settings.kyc.sumsub.displayName": "Անվանում",
  "settings.kyc.sumsub.environment": "Միջավայր",
  "settings.kyc.sumsub.appToken": "App token",
  "settings.kyc.sumsub.appSecret": "Գաղտնի բանալի",
  "settings.kyc.sumsub.levelName": "Level-ի անվանում",
  "settings.kyc.sumsub.levelHint":
    "Sumsub level-ի ճշգրիտ անվանումը՝ մեծատառ-փոքրատառի տարբերությամբ։ Բոլոր նոր օգտատերերի համար օգտագործվում է մեկ level։",
  "settings.kyc.sumsub.keysHint":
    "Բանալիները գաղտնագրված են այս համակարգչի keychain-ում։ Դրանք երբեք չեն գրվում պահոցի թղթապանակում կամ մատյանում։",
  "settings.kyc.sumsub.default":
    "Sumsub-ը դարձնել նոր օգտատերերի կանխադրված եղանակ",
  "settings.kyc.sumsub.save": "Ստուգել և միացնել",
  "settings.kyc.sumsub.rotateTitle": "Փոխել Sumsub բանալիները",
  "settings.kyc.sumsub.token": "Token",
  "settings.kyc.sumsub.level": "Level",
  "settings.kyc.sumsub.lastTest": "Վերջին ստուգում",
  "settings.kyc.sumsub.testOk": "Հաջող · {when}",
  "settings.kyc.sumsub.testFail": "Անհաջող · {when}",
  "settings.kyc.sumsub.test": "Ստուգել",
  "settings.kyc.sumsub.rotate": "Փոխել բանալիները",
  "settings.kyc.sumsub.disconnect": "Անջատել",
  "settings.kyc.sumsub.disconnectBody":
    "Նոր օգտատերերը կանցնեն ձեռքով KYC-ի։ Բանալիները գաղտնագրված մնում են այս համակարգչում, մինչև դրանք փոխեք, իսկ առկա KYC գրառումները պահպանվում են։",
  "settings.kyc.sumsub.reconnect": "Կրկին միացնել",
  "settings.kyc.sumsub.disabled": "Անջատված է",
  "settings.kyc.sumsub.active": "Միացված է",
  "settings.kyc.sumsub.webhook":
    "Այս հավելվածը հանրային վեբ հասցե չունի, ուստի Sumsub-ը չի կարող հետ կանչել այն։ Երբ հաճախորդն ավարտի, բացեք օգտատիրոջ էջը և սեղմեք «Թարմացնել կարգավիճակը»։",
  "settings.kyc.sumsub.keysMissing":
    "Այս միացման բանալիները այս համակարգչում չեն։ Օգտագործեք «Փոխել բանալիները»՝ դրանք այստեղ մուտքագրելու համար։",
  "settings.kyc.sumsub.noKeychain":
    "Այս համակարգչում համակարգային keychain հասանելի չէ, ուստի Sumsub բանալիները չեն կարող ապահով պահվել։",
  "settings.kyc.default.title": "KYC-ի կանխադրված եղանակ",
  "settings.kyc.default.hint":
    "Կիրառվում է յուրաքանչյուր նոր օգտատիրոջ համար։ Ձեռքով KYC-ն և «Ստեղծել առանց KYC»-ն միշտ հասանելի են նոր օգտատիրոջ ձևում։",
  "settings.kyc.default.sumsubDisabled": "Նախ միացրեք Sumsub-ը",
  "settings.kyc.role.title": "Դերը այս համակարգչում",
  "settings.kyc.role.hint":
    "Օպերատորը չի կարող գործարք գրանցել, քանի դեռ օգտատիրոջ KYC-ն հաստատված չէ։ Համապատասխանության պատասխանատուն և սեփականատերը կարող են հաստատել գրավոր պատճառով, որը գրանցվում է KYC մատյանում։",

  "kyc.method.sumsub.hint":
    "Ստեղծել օգտատիրոջը և Sumsub հղում՝ հաճախորդին ուղարկելու համար։",
  "kyc.method.manual.hint": "Փաստաթղթի ստուգումը գրանցեք ինքներդ՝ նույն ձևում։",
  "kyc.method.skip.hint":
    "Ստեղծել միայն օգտատիրոջը։ KYC-ն կարող է սկսվել ավելի ուշ, գործարքները կողպված են։",

  "kyc.err.SUMSUB_AUTH":
    "Token-ը մերժվեց։ Բացեք Կարգավորումները և ստուգեք Sumsub բանալիները։",
  "kyc.err.SUMSUB_LEVEL":
    "Sumsub-ը չգիտի «{level}» level-ը։ Ստուգեք level-ի անվանումը Կարգավորումներում։",
  "kyc.err.SUMSUB_DUPLICATE": "Sumsub-ում այս օգտատիրոջ համար արդեն դիմորդ կա։",
  "kyc.err.SUMSUB_NOT_FOUND": "Sumsub-ը չգտավ այս դիմորդին։",
  "kyc.err.SUMSUB_RATE_LIMIT":
    "Sumsub-ը սահմանափակում է հարցումները։ Փորձեք մեկ րոպեից։",
  "kyc.err.SUMSUB_TIMEOUT": "Sumsub-ը ժամանակին չպատասխանեց։",
  "kyc.err.SUMSUB_NETWORK": "Sumsub-ին միանալ չհաջողվեց։ Ստուգեք ինտերնետը։",
  "kyc.err.SUMSUB_REJECTED": "Sumsub-ը մերժեց հարցումը։",
  "kyc.err.SUMSUB_ENV_MISMATCH":
    "Այս token-ը մյուս միջավայրից է։ Փոխեք Sandbox / Production ընտրությունը։",
  "kyc.err.SUMSUB_KEYS_MISSING":
    "Sumsub բանալիները այս համակարգչում չեն։ Փոխեք բանալիները Կարգավորումներում։",
  "kyc.err.SECRETS_UNAVAILABLE":
    "Այս համակարգչի keychain-ը հասանելի չէ, ուստի Sumsub-ն այստեղ հնարավոր չէ օգտագործել։",
  "kyc.err.NOT_CONNECTED": "Sumsub-ը միացված չէ։",
  "kyc.err.VALIDATION": "Լրացրեք token-ը, գաղտնի բանալին և level-ի անվանումը։",
  "kyc.err.generic": "Ինչ-որ բան սխալ գնաց։",

  "kyc.new.type": "Տեսակ",
  "kyc.new.section": "KYC",
  "kyc.new.createLink": "Ստեղծել և ստանալ հղում",
  "kyc.new.createManual": "Ստեղծել և պահել KYC-ն",
  "kyc.new.createOnly": "Ստեղծել օգտատեր",
  "kyc.new.withoutKyc": "Ստեղծել առանց KYC",
  "kyc.new.useManual": "Փոխարենը ձեռքով KYC",
  "kyc.new.useSumsub": "Փոխարենը Sumsub հղում",
  "kyc.new.skipNote":
    "Ստեղծվում է միայն օգտատերը։ Գործարքները կողպված են մինչև KYC-ի հաստատումը։",
  "kyc.recap.connection": "Միացում",
  "kyc.recap.level": "Level",
  "kyc.recap.sends": "Sumsub-ին ուղարկվում է որպես հուշում",
  "kyc.recap.none":
    "Դեռ ոչինչ․ ավելացրեք էլ․ փոստ կամ հեռախոս, որ Sumsub-ը նախալրացնի",
  "kyc.recap.ttl":
    "Հղումը գործում է 30 րոպե։ Նորը կարող եք ստանալ օգտատիրոջ էջից։",

  "kyc.manual.title": "Ձեռքով KYC",
  "kyc.manual.status": "Որոշում",
  "kyc.manual.aml": "AML ստուգում",
  "kyc.manual.docType": "Փաստաթղթի տեսակ",
  "kyc.manual.docCountry": "Փաստաթղթի երկիր",
  "kyc.manual.docValidUntil": "Վավեր է մինչև",
  "kyc.manual.nameOnDoc": "Անունը փաստաթղթում",
  "kyc.manual.dobOnDoc": "Ծննդյան ամսաթիվը փաստաթղթում",
  "kyc.manual.reason": "Պատճառ",
  "kyc.manual.reasonHint": "Պարտադիր է մերժելիս։",
  "kyc.manual.save": "Պահել ձեռքով KYC-ն",

  "kyc.panel.title": "KYC",
  "kyc.panel.none": "KYC գրառում դեռ չկա։",
  "kyc.panel.method": "Եղանակ",
  "kyc.panel.level": "Level",
  "kyc.panel.link": "Ստուգման հղում",
  "kyc.panel.copy": "Պատճենել հղումը",
  "kyc.panel.copied": "Հղումը պատճենված է",
  "kyc.panel.expires": "Ժամկետը՝ {when}",
  "kyc.panel.expired": "Հղման ժամկետն անցել է",
  "kyc.panel.fetch": "Թարմացնել կարգավիճակը",
  "kyc.panel.newLink": "Ստանալ նոր հղում",
  "kyc.panel.retry": "Կրկնել Sumsub-ը",
  "kyc.panel.startSumsub": "Սկսել Sumsub-ը",
  "kyc.panel.useManual": "Փոխարենը ձեռքով",
  "kyc.panel.override": "Հաստատել շրջանցմամբ…",
  "kyc.panel.overridden": "հաստատված (շրջանցմամբ)",
  "kyc.panel.overrideReason": "Շրջանցման պատճառ՝ {reason}",
  "kyc.panel.lastFetched": "Վերջին թարմացում՝ {when}",
  "kyc.panel.fetchHint":
    "Desktop-ում webhook չկա։ Հաճախորդի ավարտից հետո սեղմեք «Թարմացնել կարգավիճակը»։",
  "kyc.panel.history": "KYC պատմություն",
  "kyc.panel.doc": "Փաստաթուղթ",
  "kyc.panel.aml": "AML",
  "kyc.panel.verifiedAt": "KYC-ն հաստատվել է",
  "kyc.panel.fetched": "Կարգավիճակը թարմացվեց Sumsub-ից։",
  "kyc.banner.linked":
    "Sumsub հղումը պատրաստ է։ Պատճենեք և ուղարկեք հաճախորդին։",
  "kyc.banner.failed":
    "Օգտատերը պահված է։ Sumsub-ը չսկսվեց։ Կրկնեք հղումը կամ ավարտեք KYC-ն ձեռքով։",
  "kyc.banner.manual": "Ձեռքով KYC-ն պահված է — {status}",

  "kyc.event.applicant.created": "Ստեղծվեց KYC գրառում",
  "kyc.event.applicant.link_issued": "Հղումը տրամադրվեց",
  "kyc.event.applicant.status_changed": "Կարգավիճակը փոխվեց",
  "kyc.event.applicant.fetched": "Ստացվեց Sumsub-ից",
  "kyc.event.applicant.manual_override": "Շրջանցում",
  "kyc.event.provider.fetch_requested": "Հարցում Sumsub-ին",
  "kyc.event.provider.connected": "Sumsub-ը միացվեց",
  "kyc.event.provider.disabled": "Sumsub-ն անջատվեց",
  "kyc.event.provider.tested": "Միացումը ստուգվեց",

  "kyc.override.title": "Հաստատել KYC-ն շրջանցմամբ",
  "kyc.override.body":
    "Սա հաստատում է {name}-ին այսուհետ։ Գրանցվում է որպես շրջանցում, ոչ թե Sumsub-ի արդյունք, և հաջորդ գործարքը կրկին չի պահանջի։",
  "kyc.override.reasonCode": "Պատճառի տեսակ",
  "kyc.override.reason": "Ինչու է այս անձը հաստատվում",
  "kyc.override.confirm": "Հաստատել շրջանցմամբ",
  "kyc.override.forbidden":
    "Շրջանցել կարող է միայն համապատասխանության պատասխանատուն կամ սեփականատերը։ Այս համակարգչի դերը օպերատոր է։",

  "kyc.gate.locked":
    "KYC-ն հաստատված չէ ({status})։ Այս օգտատիրոջ համար գործարք դեռ հնարավոր չէ։",
  "kyc.gate.operator":
    "Խնդրեք համապատասխանության պատասխանատուին հաստատել օգտատիրոջը կամ ավարտեք KYC-ն նրա էջում։",
  "kyc.gate.override": "Շրջանցել KYC-ն գործարքի համար",
  "kyc.gate.openUser": "Բացել օգտատիրոջը",

  "subjects.filter.kyc": "KYC",
  "subjects.filter.kycAll": "Ցանկացած KYC",

  "help.kycTour": "KYC և Sumsub շրջայց",
  "help.kycGuides": "KYC ուղեցույցներ",
  "help.kycGuides.hint":
    "Դիագրամներով ամբողջական ուղեցույցները բացվում են Open Dram կայքում՝ ձեր լեզվով։",
  "help.guide.kyc-overview": "KYC-ն Open Dram-ում",
  "help.guide.sumsub-byok": "Միացնել Sumsub-ը ձեր բանալիներով",
  "help.guide.kyc-new-user": "Ստեղծել օգտատեր KYC-ով",
  "help.guide.kyc-booking-gate": "Գործարքներ և KYC շրջանցում",
  "help.guide.kyc-reference": "KYC տվյալների տեղեկատու",

  "tour.kyc.title": "KYC յուրաքանչյուր օգտատիրոջ վրա",
  "tour.kyc.body":
    "Յուրաքանչյուր օգտատեր ունի KYC նշան։ Գործարք հնարավոր չէ, քանի դեռ այն «Հաստատված» չէ։ Օգնություն → KYC և Sumsub շրջայցը ցույց է տալիս ամբողջ ընթացքը։",
  "tourKyc.step1.title": "Միացրեք Sumsub-ը մեկ անգամ",
  "tourKyc.step1.body":
    "Տեղադրեք ձեր Sumsub app token-ը, գաղտնի բանալին և level-ի անվանումը։ Open Dram-ը ստուգում է դրանք և պահում այս համակարգչի keychain-ում։",
  "tourKyc.step2.title": "Ընտրեք կանխադրված եղանակը",
  "tourKyc.step2.body":
    "Sumsub հղում, ձեռքով KYC կամ առանց KYC։ Նոր օգտատիրոջ ձևն այն կիրառում է ինքնաբերաբար՝ առանց եղանակի ընտրության քայլի։",
  "tourKyc.step3.title": "Ով է աշխատում",
  "tourKyc.step3.body":
    "Օպերատորը չի կարող գործարք գրանցել մինչև KYC-ի հաստատումը։ Համապատասխանության պատասխանատուն և սեփականատերը կարող են հաստատել գրավոր պատճառով։",
  "tourKyc.step4.title": "Նոր օգտատեր․ նախ անձ կամ ընկերություն",
  "tourKyc.step4.body":
    "Ընտրեք տեսակը, լրացրեք տվյալները և սեղմեք Ստեղծել։ Եթե կանխադրվածը Sumsub-ն է, հղումը պատրաստ կլինի օգտատիրոջ էջում։",
  "tourKyc.step5.title": "Միշտ երկու այլընտրանք",
  "tourKyc.step5.body":
    "«Ստեղծել առանց KYC»-ն պահում է միայն օգտատիրոջը։ «Փոխարենը ձեռքով KYC»-ն նույն ձևում բացում է ձեռքով դաշտերը։",
  "tourKyc.step6.title": "Օգտատիրոջ KYC վահանակը",
  "tourKyc.step6.body":
    "Նշանը փոխվում է՝ հղումն ուղարկված → սպասման մեջ → հաստատված, պետք են փաստաթղթեր կամ մերժված։ Պատճենեք հղումը, թարմացրեք կարգավիճակը կամ ավարտեք ձեռքով։",
  "tourKyc.step7.title": "Գործարքը կողպված է մինչև հաստատումը",
  "tourKyc.step7.body":
    "Օպերատորը տեսնում է կողպեք։ Համապատասխանության պատասխանատուն կարող է շրջանցել պատճառով․ նախ գրանցվում է KYC իրադարձությունը, հետո՝ գործարքը։",
  "tourKyc.step8.title": "Կարդացեք ամբողջական ուղեցույցը",
  "tourKyc.step8.body":
    "Բոլոր քայլերը, սխալների դեպքերը և դիագրամները կայքի KYC ուղեցույցներում են։",
  "tourKyc.openGuide": "Բացել ամբողջական ուղեցույցը",
};
