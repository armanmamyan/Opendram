import { aiHy } from "./ai/hy";
import { kycHy } from "./kyc/hy";
import { opsHy } from "./ops/hy";
import { dealHy } from "./deal/hy";
import type { MessageKey } from "./en";

export const hy: Record<MessageKey, string> = {
  "firstRun.choose": "Ինչպե՞ս եք ուզում աշխատել",
  "firstRun.teamHint":
    "Թիմով աշխատեք նույն մատյանում։ Միացրեք Supabase-ը կամ միացեք թիմին հրավերի հղումով։",
  "firstRun.returning":
    "Արդեն թիմի անդա՞մ եք։ Բացեք ձեր թիմի մատյանը կամ մուտք գործեք։",
  "workspace.step.team": "Թիմ",
  "workspace.teamHint":
    "Դուք կլինեք թիմի ղեկավարը։ Նշեք ձեր էլ․ հասցեն և թիմի անունը։ Հաջորդ քայլում կմիացնեք Supabase-ի առանձին նախագիծ։",
  "workspace.details": "Մուտքի տվյալներ",
  "workspace.detailsHint":
    "Այս հղումով կարող եք մուտք գործել մեկ այլ սարքից։ Հղման մեջ միայն մատյանի հասցեն է՝ առանց ձեր էլ․ հասցեի ու գաղտնաբառի։ Նոր անդամներին հրավեր է պետք։",
  "workspace.recoveryHint":
    "Նոր գաղտնաբառ սահմանեք՝ թիմի մատյանը կրկին բացելու համար։",
  "workspace.connecting": "Կարգավորում ենք նախագիծը…",
  "workspace.close": "Փակել թիմի մատյանը",
  "workspace.finish": "Անցնել ամփոփմանը",
  "workspace.members": "Մուտքի իրավունքներ",
  "workspace.invites": "Չընդունված հրավերներ",
  "workspace.activeMembers": "Թիմի անդամներ",
  "workspace.linkOnce": "Հղումը պատճենեք հիմա։ Հետո այն այլևս չի երևա։",
  "workspace.dismissLink": "Փակել առանց պատճենելու",
  "workspace.removeHint":
    "{email} հասցեով օգտվողն այլևս չի կարողանա բացել թիմի մատյանը։ Նրա գրառումները կպահպանվեն։",
  "workspace.error.MEMBER_NOT_FOUND":
    "Այս օգտվողն այլևս թիմի անդամ չէ։ Թարմացրեք ցանկը։",
  "workspace.error.WORKSPACE_SWITCHED":
    "Այլ թիմի մատյան է բացվել։ Ստուգեք թիմի անունն ու նորից փորձեք։",
  "workspace.error.IMPORT_NOT_FOUND":
    "Ներմուծումը նորից սկսելու համար կրկին ընտրեք սկզբնական թղթապանակը։",
  "workspace.error.INVALID_IMPORT":
    "Ընտրեք Open Dram-ի պահոցի կամ պահուստային պատճենի թղթապանակը։",
  "workspace.error.EVIDENCE_TRANSFER_FAILED":
    "Ֆայլը չփոխանցվեց։ Ստուգեք ինտերնետ կապն ու նորից փորձեք։",
  "workspace.guide.work":
    "Միանալուց հետո «Հաճախորդներ» և «Գործարքներ» բաժիններում կտեսնեք թիմի գրառումները։ Ինտերնետ կապի դեպքում փոփոխությունները կերևան ինքնաբերաբար։",
  "workspace.newLink": "Ստեղծել ևս մեկ հրավեր",
  "settings.pack.am": "Հայաստան (AM-2026)",
  "settings.pack.euMica": "ԵՄ MiCA (EU-MICA-2026)",
  "settings.pack.ge": "Վրաստան (GE-2026)",
  "settings.pack.generic": "Ընդհանուր",
  "settings.pack.personal": "Իմ կարգավորումները",
  "subjects.transactionCount": "Գործարքներ՝ {count}",
  "common.fileSizeKB": "{size} ԿԲ",
  "common.invalidField": "Ստուգեք այս դաշտի արժեքը։",
  "common.minimum": "Նշեք առնվազն {min}։",
  "common.maximum": "Նշեք առավելագույնը {max}։",
  "workspace.leaveTitle":
    "Դադարեցնե՞լ կարգավորումն առանց գաղտնաբառ սահմանելու։",
  "workspace.leaveHint":
    "Նախագիծն արդեն միացված է։ Կարող եք հիմա դուրս գալ և ավելի ուշ շարունակել մեկնարկային էկրանից կամ «Թիմային աշխատանք» պատուհանից։",
  "workspace.leaveSetup": "Դադարեցնել",
  "workspace.connectProject": "Միացնել նախագիծը",
  "workspace.exitTitle": "Դո՞ւրս գալ թիմի մատյանից։",
  "workspace.exitHint":
    "Այս սարքում կրկին մուտք գործելու համար պետք կլինեն միայն ձեր էլ․ հասցեն ու գաղտնաբառը։",
  "workspace.reconnecting": "Կապն ընդհատվեց։ Նորից ենք միանում…",
  "workspace.notesConflict":
    "Մեկ ուրիշը փոխել է նշումները։ Վերևում ձեր սևագիրն է, ներքևում՝ վերջին պահպանված տարբերակը։ Նախ պատճենեք այն, ինչ ուզում եք պահել։",
  "workspace.discardNotes": "Ջնջել սևագիրը և բացել վերջին տարբերակը",
  "workspace.recordConflict":
    "Մեկ ուրիշը փոխել է այս գրառումը։ Պատճենեք ձեր փոփոխությունները, ապա նորից բացեք գրառումը։",
  "workspace.kycOperator":
    "Ստուգման արդյունքները կարող է հաստատել միայն թիմի ղեկավարը կամ համապատասխանության մասնագետը։",
  "workspace.error.INVALID_STORED_RECORD":
    "Որոշ գրառումներ բացակայում են կամ չեն բացվում։ Խնդրեք թիմի ղեկավարին ստուգել պահուստային պատճենը։",
  "workspace.error.WORKSPACE_CHAIN_BROKEN":
    "Չհաջողվեց ստուգել գրառումների պատմությունը։ Փոփոխություններ անելուց առաջ խնդրեք թիմի ղեկավարին ստուգել վերջին պահուստային պատճենը։",
  "workspace.error.IMPORT_INCOMPLETE":
    "Որոշ գրառումներ կամ ֆայլեր չեն ներմուծվել։ Ընտրեք նույն պահոցը՝ ներմուծումը շարունակելու համար։",
  "workspace.error.IMPORT_MANIFEST_MISMATCH":
    "Ներմուծման ընթացքում պահոցի տվյալները փոխվել են։ Չեղարկեք ներմուծումը և սկսեք նորից։",
  "workspace.error.INVALID_NAME": "Նշեք թիմի անունը՝ մինչև 120 նիշ։",
  "workspace.error.WORKSPACE_REQUEST_FAILED":
    "Հարցումը չհաջողվեց։ Ստուգեք ինտերնետ կապը և կրկին փորձեք։",
  "common.revision": "Տարբերակ {number}",
  "activity.changed": "Գրառումը թարմացվեց",
  "activity.subject.created": "Հաճախորդն ավելացվեց",
  "activity.subject.updated": "Հաճախորդի տվյալները թարմացվեցին",
  "activity.subject.closed": "Հաճախորդի քարտը փակվեց",
  "activity.subject.hard_deleted": "Հաճախորդի տվյալները ջնջվեցին",
  "activity.subject.file_attached": "Ֆայլը կցվեց հաճախորդի քարտին",
  "activity.subject.file_removed": "Ֆայլը հեռացվեց հաճախորդի քարտից",
  "activity.wallet.created": "Դրամապանակն ավելացվեց",
  "activity.wallet.updated": "Դրամապանակի տվյալները թարմացվեցին",
  "activity.case.created": "Դեպքը գրանցվեց",
  "activity.case.updated": "Դեպքի տվյալները թարմացվեցին",
  "activity.order.created": "Ընթացիկ գործարքը գրանցվեց",
  "activity.order.updated": "Ընթացիկ գործարքը թարմացվեց",
  "activity.order.status_changed": "Ընթացիկ գործարքի կարգավիճակը փոխվեց",
  "activity.order.sourcing_linked": "Գնումը կապվեց ընթացիկ գործարքի հետ",
  "activity.tx.posted": "Գործարքը գրանցվեց",
  "activity.tx.voided": "Գործարքը չեղարկվեց",
  "activity.tx.adjusted": "Գործարքը շտկվեց",
  "activity.tx.draft_created": "Գործարքի սևագիրը պահպանվեց",
  "activity.tx.draft_deleted": "Գործարքի սևագիրը ջնջվեց",
  "activity.tx.draft_updated": "Գործարքի սևագիրը թարմացվեց",
  "activity.tx.posted_on_broken_chain":
    "Գործարքը գրանցվեց պատմության ստուգման մասին զգուշացմամբ",
  "activity.link.subject_wallet.set": "Դրամապանակը կապվեց հաճախորդի հետ",
  "activity.link.subject_wallet.removed":
    "Դրամապանակն անջատվեց հաճախորդի քարտից",
  "activity.link.subject_tx.set": "Գործարքը կապվեց հաճախորդի հետ",
  "activity.link.subject_tx.removed": "Գործարքն անջատվեց հաճախորդի քարտից",
  "activity.link.wallet_tx.set": "Գործարքը կապվեց դրամապանակի հետ",
  "activity.link.wallet_tx.removed": "Գործարքն անջատվեց դրամապանակից",
  "activity.rate.recorded": "Փոխարժեքը գրանցվեց",
  "activity.rate.removed": "Փոխարժեքը ջնջվեց",
  "activity.org.updated": "Կազմակերպության կարգավորումները փոխվեցին",
  "activity.vault.created": "Պահոցը ստեղծվեց",
  "activity.vault.chain_broken": "Չհաջողվեց ստուգել գործարքների պատմությունը",
  "activity.kyc.chain_broken": "Չհաջողվեց ստուգել նույնականացման պատմությունը",
  "activity.kyc.default_method_set": "Նույնականացման հիմնական եղանակը փոխվեց",
  "activity.kyt.added": "Գործարքի ստուգումն ավելացվեց",
  "activity.kyt.overridden": "Գործարքի ստուգման արդյունքը փոխվեց",
  "activity.kyt.removed": "Գործարքի ստուգումը հեռացվեց",
  "activity.kyt.sumsub_scored": "Sumsub-ը գնահատեց գործարքի ռիսկը",
  "activity.risk.assessed": "Ռիսկը գնահատվեց",
  "activity.risk_form.created": "Ռիսկի գնահատման հարցաթերթը ստեղծվեց",
  "activity.risk_form.updated": "Ռիսկի գնահատման հարցաթերթը թարմացվեց",
  "activity.pack.changed": "Երկրի կարգավորումները փոխվեցին",
  "activity.pack.customized": "Լրացուցիչ դաշտերը թարմացվեցին",
  "activity.pack.overridden": "Դաշտերի կարգավորումները փոխվեցին",
  "activity.seed.installed": "Օրինակները բեռնվեցին",
  "activity.seed.removed": "Օրինակները ջնջվեցին",
  "activity.workspace.imported": "Տվյալները ներմուծվեցին թիմի մատյան",
  "workspace.step.connect": "Միացում",
  "workspace.step.password": "Գաղտնաբառ",
  "workspace.step.invite": "Հրավերներ",
  "workspace.openProjects": "Բացել Supabase-ը",
  "workspace.openKeys": "Բացել API բանալիները",
  "workspace.tokenPrivacy":
    "Open Dram-ը չի պահում թոքենը։ Կարգավորումն ավարտելուց հետո չեղարկեք այն Supabase-ում։",
  "workspace.revokePat":
    "Այժմ կարող եք Supabase-ում չեղարկել կարգավորման համար ստեղծած թոքենը։",
  "workspace.upgradeHint":
    "Open Dram-ը ձեր թիմի Supabase նախագծում կթարմացնի տվյալների բազան, մուտքի կարգավորումներն ու Edge Function-ը։",
  "workspace.recoverHint":
    "Ընտրեք թիմի գործող Supabase նախագիծը և նշեք ղեկավարի էլ․ հասցեն։ Open Dram-ը կթարմացնի նախագծի կարգավորումները, ապա կկարողանաք նոր գաղտնաբառ սահմանել։",
  "workspace.error.INVALID_SCOPED_PAT":
    "Supabase-ում միայն այս նախագծի համար ստեղծեք անձնական մուտքի թոքեն։ Այն սկսվում է sbp_fc-ով։",
  "workspace.error.PAT_REJECTED":
    "Supabase-ը չընդունեց թոքենը։ Պատճենեք այն ամբողջությամբ կամ այս նախագծի համար նորը ստեղծեք։",
  "workspace.error.PAT_PERMISSION_DENIED":
    "Supabase-ը մերժեց հարցումը։ Ստուգեք՝ ճիշտ նախագի՞ծն եք ընտրել։ Ստորև նշված թույլտվությունները պետք է ունենան և՛ ձեր հաշիվը, և՛ թոքենը։",
  "workspace.openTokens": "Բացել թոքենների էջը",
  "workspace.projectUrl":
    "«Connect» բաժնից պատճենեք նախագծի հասցեն կամ մուտքագրեք նախագծի 20 տառից բաղկացած ID-ն։",
  "workspace.error.AUTH_UNAVAILABLE":
    "Այս պահին հնարավոր չէ մուտք գործել։ Մի քանի րոպեից կրկին փորձեք։",
  "workspace.error.AUTH_ADMIN_FAILED":
    "Չհաջողվեց ստեղծել հղումը։ Ստուգեք էլ․ հասցեն և նախագծի մուտքի կարգավորումները։",
  "workspace.error.VAULT_NOT_FOUND":
    "Ընտրեք այն թղթապանակը, որտեղ պահված է vault.yaml ֆայլը։",
  "workspace.error.IMPORT_HAS_UNRESOLVED_RECORDS":
    "Որոշ ֆայլերի կամ հղումների հետ կապված գրառումները բացակայում են։ Ստուգեք սկզբնական պահոցը և նորից փորձեք։",
  "workspace.team": "Թիմ և հրավերներ",
  "workspace.start": "Ստեղծել թիմ կամ միանալ հրավերով",
  "workspace.createHint":
    "Միացրեք Supabase-ի առանձին նախագիծ, սահմանեք գաղտնաբառ ու հրավիրեք գործընկերներին։",
  "workspace.joinHint":
    "Տեղադրեք հրավերի կամ մուտքը վերականգնելու հղումը։ Ընտրեք նոր գաղտնաբառ։ Supabase-ի հաշիվ պետք չէ։",
  "workspace.signInHint":
    "Թիմի անդամների համար։ Նշեք ձեր էլ․ հասցեն և թիմի մատյանի գաղտնաբառը։",
  "workspace.switch": "Բացել այլ թիմի մատյան",
  "workspace.tools": "Ներմուծում, պահուստավորում և թարմացում",
  "workspace.importHint":
    "Տեղական պահոցը կարող եք ներմուծել միայն դատարկ մատյանում։ Սկզբնական թղթապանակը պահեք որպես պահուստային պատճեն։",
  "workspace.activeHint":
    "Թիմն աշխատում է նույն մատյանում։ Ինտերնետ կապի դեպքում փոփոխությունները կերևան ինքնաբերաբար։",
  "workspace.connected": "{name} · {role} · Թիմի մատյան",
  "workspace.ownerEmail": "Ձեր էլ․ հասցեն",
  "workspace.keyHint":
    "Բացեք Settings → API Keys և պատճենեք հանրային բանալին։ Գաղտնի բանալին (sb_secret_…) այստեղ մի՛ մուտքագրեք։",
  "workspace.tokenHint":
    "Թոքեն ստեղծելիս ընտրեք միայն այս նախագիծը և նշեք թոքենի գործողության ժամկետը։ Ստորև նշված բոլոր բաժիններում ընտրեք «Read and write»։",
  "workspace.seatHint":
    "Հաշվեք նաև ձեզ։ Յուրաքանչյուր հրավերի համար մեկ տեղ է պահվում։ Տեղերի քանակը կարող եք փոխել հետո։",
  "workspace.activate": "Սահմանել գաղտնաբառ և մուտք գործել",
  "workspace.activateHint":
    "Նախագիծը միացված է։ Ընտրեք գաղտնաբառ ձեր թիմի մատյանի համար։ Հետո կկարողանաք հրավիրել գործընկերներին։",
  "workspace.resume": "Ավարտել միացումը",
  "workspace.passwordSaved":
    "Supabase-ը պահել է ձեր գաղտնաբառը։ Կրկին փորձեք բացել թիմի մատյանը։ Գաղտնաբառը նորից մուտքագրելու կարիք չկա։",
  "workspace.leavePendingTitle": "Դուրս գա՞լ մինչև մատյանի բացվելը։",
  "workspace.leavePendingHint":
    "Գաղտնաբառը պահպանվել է։ Կարող եք ավելի ուշ շարունակել, բայց հնարավոր է՝ պետք լինի նորից տեղադրել մուտքի թոքենը։",
  "workspace.error.PASSWORD_WEAK":
    "Supabase-ը չընդունեց գաղտնաբառը։ Ընտրեք ավելի բարդ գաղտնաբառ, որը համապատասխանում է նախագծի պահանջներին։",
  "workspace.error.PASSWORD_UNCHANGED":
    "Սա ձեր գործող գաղտնաբառն է։ Շարունակելու համար այլ գաղտնաբառ ընտրեք։",
  "workspace.error.ACTIVATION_DENIED":
    "Չհաջողվեց հաստատել ձեր մուտքը։ Կրկին փորձելուց առաջ ստուգեք նախագծի Edge Function-ի գրանցումները։",
  "workspace.error.ACTIVATION_FUNCTION":
    "Թիմի մատյանի գործառույթը բացակայում է կամ չի գործարկվել։ Նախագծի ղեկավարը կարող է այն նորից տեղադրել Open Dram-ից։",
  "workspace.error.WORKSPACE_INITIALIZATION_FAILED":
    "Չհաջողվեց ստեղծել թիմի մատյանը։ Այս պատուհանը բաց թողեք։ Նախագծի ղեկավարը կարող է Open Dram-ի վերջին տարբերակում ընտրել «Թարմացնել նախագծի կարգավորումը», ապա կրկին փորձել։",
  "workspace.error.ACTIVATION_FAILED":
    "Չհաջողվեց միանալ թիմի մատյանին։ Եթե խնդիրը կրկնվի, խնդրեք նախագծի ղեկավարին Supabase-ում ստուգել Edge Function-ի գրանցումները։",
  "workspace.newPassword": "Նոր գաղտնաբառ",
  "workspace.ready":
    "Արդեն կարող եք հրավիրել գործընկերներին։ Եթե ուզում եք ներմուծել տեղական պահոցը, արեք դա նախքան թիմի առաջին գրառումը։",
  "workspace.access.owner":
    "Թիմի ղեկավարը կարող է անդամներ ավելացնել կամ հեռացնել, փոխել կարգավորումները և պատճենել բոլոր տվյալները։",
  "workspace.access.compliance":
    "Կարող է ստուգել հաճախորդների ինքնությունը, գնահատել ռիսկերը և ուղղել գործարքները։",
  "workspace.access.operator":
    "Կարող է ավելացնել հաճախորդներ և գրանցել գործարքներ՝ հաճախորդի ինքնությունը հաստատելուց հետո։",
  "workspace.inviteHint":
    "Նշեք գործընկերոջ էլ․ հասցեն ու դերը։ Հրավերի հղումը պետք է ուղարկեք ինքներդ։ Open Dram-ը նամակ չի ուղարկում։",
  "workspace.refresh": "Թարմացնել ցանկը",
  "workspace.revoke": "Չեղարկել հրավերը",
  "workspace.copyFailed": "Ընտրեք հղումը և պատճենեք այն ձեռքով։",
  "workspace.guide.connect":
    "Թիմի ղեկավարը միացնում է Supabase-ի առանձին նախագիծ և սահմանում գաղտնաբառ։ Տեղական պահոցը պետք է ներմուծել նախքան տվյալները փոխելը։",
  "workspace.guide.invite":
    "«Թիմ և հրավերներ» բաժնում նշեք գործընկերոջ էլ․ հասցեն ու դերը։ Ստեղծեք հղումը և ուղարկեք միայն նրան։",
  "workspace.guide.join":
    "Բացեք հղումը Open Dram-ում կամ ընտրեք «Միանալ հղումով», տեղադրեք հղումը և սահմանեք գաղտնաբառ։",
  "workspace.error.OWNER_NOT_FOUND": "Նշեք թիմի ղեկավարի էլ․ հասցեն։",
  "workspace.error.WORKSPACE_SETUP_REQUIRED":
    "Նախ կարգավորեք նախագիծը կամ ստուգեք նախագծի ID-ն։",
  "workspace.error.MIGRATION_CHECK_FAILED":
    "Չհաջողվեց ստանալ բազայի փոփոխությունների պատմությունը։ Ստուգեք նախագծի ID-ն և թոքենի «Migrations» թույլտվությունը։",
  "workspace.error.MIGRATION_FAILED":
    "Չհաջողվեց թարմացնել բազան։ Ստուգեք բազան փոխելու թույլտվությունները Supabase-ում։",
  "workspace.error.AUTH_CONFIG_FAILED":
    "Չհաջողվեց փոխել մուտքի կարգավորումները։ Ստուգեք «Auth config» և «Project settings» թույլտվությունները։",
  "workspace.error.FUNCTION_DEPLOY_FAILED":
    "Չհաջողվեց տեղադրել գործառույթները։ Ստուգեք Edge Functions-ի թույլտվությունները և նորից փորձեք։",
  "workspace.error.BOOTSTRAP_SECRET_FAILED":
    "Չհաջողվեց սկսել կարգավորումը։ Ստուգեք թոքենի «Edge function secrets» թույլտվությունը։",
  "workspace.error.BOOTSTRAP_FAILED":
    "Չհաջողվեց ավարտել կարգավորումը։ Ստուգեք ղեկավարի էլ․ հասցեն և կրկին փորձեք։",
  "workspace.error.SETUP_EXPIRED":
    "Կարգավորման հարցումն այլևս վավեր չէ։ Սկսեք նորից։ Յուրաքանչյուր հարցում գործում է մինչև 5 րոպե։",
  "workspace.error.INVALID_WORKSPACE_SETTINGS":
    "Նշեք թիմի անունը և առնվազն մեկ տեղ։",
  "workspace.sumsubKeys":
    "Sumsub-ի բանալիները պահվում են թիմի ամպային նախագծում։ Միացումը կարող է կառավարել միայն թիմի ղեկավարը։",
  "help.ai.other": "Grok և այլ գործիքներ",
  "workspace.provider": "Ամպային ծառայություն",
  "workspace.neon.project": "Neon նախագծի ID",
  "workspace.neon.origin": "Թիմի մատյանի հասցեն Neon-ում",
  "workspace.neon.token": "Neon-ի նախագծային API բանալի",
  "workspace.neon.setupHint":
    "Օգտագործեք առանձին Neon նախագիծ։ Open Dram-ը կցուցադրի լռելյայն ճյուղը, ապա կտեղադրի տվյալների բազան, մասնավոր պահեստը և մուտքի գործառույթը։",
  "workspace.error.NEON_SETUP_FAILED":
    "Open Dram-ը չկարողացավ ավարտել Neon նախագծի կարգավորումը։ Ստուգեք նախագծի բանալին և փորձեք կրկին։",
  "workspace.error.NEON_UNSUPPORTED_SCHEMA":
    "Neon-ի այս աշխատատարածքն օգտագործում է տվյալների սխեմայի այլ տարբերակ։ Տեղադրեք Open Dram-ի համապատասխան տարբերակը։",
  "workspace.error.INVALID_EMAIL":
    "Ստուգեք էլ․ հասցեն։ Օրինակ՝ name@example.com։",
  "workspace.error.SIGN_IN_REQUIRED":
    "Կրկին մուտք գործեք՝ թիմի մատյանը բացելու համար։",
  "workspace.error.NEON_INVALID_ORIGIN":
    "Մուտքագրեք թիմի ղեկավարից ստացած հասցեն։",
  "workspace.error.NEON_STORAGE_UNAVAILABLE":
    "Օբյեկտների պահեստը հասանելի չէ այս ճյուղում։ Ստուգեք նախագծի տարածաշրջանը և API բանալու թույլտվությունները։",
  "workspace.error.NEON_BUCKET_NOT_PRIVATE":
    "Neon-ում ապացույցների պահոցը դարձրեք մասնավոր և փորձեք կրկին։",
  "workspace.error.NEON_DATABASE_UNAVAILABLE":
    "Open Dram-ը չկարողացավ գտնել լռելյայն ճյուղի տվյալների բազան կամ միանալ դրան։",
  "workspace.error.NEON_FUNCTION_UNAVAILABLE":
    "Աշխատատարածքի գործառույթը չի պատրաստվել։ Ստուգեք տեղակայումը Neon-ում և փորձեք կրկին։",
  "workspace.error.NEON_WORKSPACE_EXISTS":
    "Այս նախագծին արդեն մատյան է միացված։ Մուտք գործեք կամ թարմացրեք կարգավորումները։",
  "workspace.error.NEON_PROJECT_IN_USE":
    "Open Dram-ի համար ընտրեք առանձին Neon նախագիծ։",
  "workspace.error.WORKSPACE_AUTH_RATE_LIMIT":
    "Մուտքի չափազանց շատ փորձեր։ Կրկին փորձեք մի քանի րոպեից։",
  "workspace.import": "Ներմուծել տեղական պահոցը",
  "workspace.imported": "Տվյալները ներմուծվեցին թիմի մատյան։",
  "workspace.backup": "Ստեղծել պահուստային պատճեն",
  "workspace.backedUp": "Պահուստային պատճենը պահպանվեց այստեղ՝ {path}։",
  "workspace.cancelImport": "Չեղարկել անավարտ ներմուծումը",
  "workspace.importCancelled": "Անավարտ ներմուծումը չեղարկվեց։",
  "workspace.error.IMPORT_REQUIRES_EMPTY_WORKSPACE":
    "Այս մատյանում արդեն գրառումներ կան։ Պահոցը ներմուծելու համար նոր մատյան ստեղծեք։",
  "workspace.error.IMPORT_ALREADY_IN_PROGRESS":
    "Շարունակելու համար ընտրեք սկզբնական պահոցը կամ չեղարկեք ներմուծումը։",
  "workspace.error.WORKSPACE_CHANGED":
    "Տարածքը փոխվել է։ Թարմացրեք և կրկին փորձեք։",
  "workspace.ai.hint":
    "Ընտրեք, թե որ գրառումները պատճենել այս համակարգչում։ ԱԲ գործիքները կարող են խմբագրել նկարագրությունները և առաջարկել փոփոխություններ։ Ստուգեք դրանք նախքան թիմին հասանելի դարձնելը։",
  "workspace.ai.group": "Գրառման տեսակ",
  "workspace.ai.create": "Ստեղծել աշխատանքային թղթապանակ ({count})",
  "workspace.ai.review": "Ստուգել փոփոխություններն ու առաջարկները",
  "workspace.ai.noChanges": "Ստուգման ենթակա փոփոխություններ չկան։",
  "workspace.ai.before": "Նախկինը",
  "workspace.ai.after": "Նորը",
  "workspace.ai.apply": "Կիրառել ստուգված փոփոխությունները",
  "workspace.ai.applied": "Կիրառված փոփոխություններ ({count})։",
  "workspace.error.AI_FRONTMATTER_CHANGED":
    "Աշխատանքային թղթապանակում գրառման դաշտերը փոխվել են։ Վերականգնեք դրանք և խմբագրեք միայն պատմությունը։",
  "workspace.error.AI_FOLDER_REQUIRED":
    "Նախ ստեղծեք աշխատանքային թղթապանակ այս մատյանի համար։",
  "workspace.archived": "Արխիվացված սկզբնական պահոց",
  "workspace.error.INVALID_SETUP_CREDENTIALS":
    "Ստուգեք՝ արդյոք մուտքի բանալիները ճիշտ նախագծից եք պատճենել։",
  "workspace.error.INVALID_PASSWORD":
    "Գաղտնաբառը պետք է պարունակի առնվազն 12 նիշ և չգերազանցի 72 բայթը։",
  "workspace.error.COMPLIANCE_REQUIRED":
    "Այս գործողությունը կարող է կատարել թիմի ղեկավարը կամ համապատասխանության մասնագետը։",
  "workspace.error.OWNER_REQUIRED":
    "Այս գործողությունը կարող է կատարել միայն թիմի ղեկավարը։",
  "workspace.error.CHOOSE_EVIDENCE_FILE": "Ընտրեք կցորդը ֆայլերի ընտրիչով։",
  "workspace.error.FILE_TOO_LARGE":
    "Տարածքի կցորդները կարող են լինել մինչև 50 ՄԲ։",
  "workspace.error.EVIDENCE_HASH_MISMATCH":
    "Կցորդը բացակայում է կամ տարբերվում է սկզբնականից։ Ստուգեք սկզբնաղբյուրը և կրկին փորձեք։",
  "workspace.error.DEDICATED_PROJECT_REQUIRED":
    "Ընտրեք առանձին Supabase նախագիծ Open Dram-ի համար։",
  "workspace.error.INVALID_PROJECT_KEY":
    "Մուտքագրեք այս նախագծի հանրային բանալին (sb_publishable_…)։ Նախագծի հասցեն և բանալին կարող եք ստուգել Supabase-ի «Connect» բաժնում։",
  "workspace.error.NOT_FOUND":
    "Այս նախագծում Open Dram-ը դեռ կարգավորված չէ։ Ստուգեք նախագծի ID-ն կամ դիմեք թիմի ղեկավարին։",
  "workspace.title": "Թիմային աշխատանք",
  "workspace.description":
    "Թիմի անդամները նույն մատյանում են գրանցում հաճախորդներին ու գործարքները։ Ձեր համակարգչի տվյալները թիմին հասանելի կլինեն միայն այն դեպքում, եթե ինքներդ ներմուծեք դրանք։",
  "workspace.setupHint":
    "Supabase-ում ընտրեք առանձին նախագիծ։ Open Dram-ը կկարգավորի բազան, կտեղադրի անհրաժեշտ գործառույթները և կանջատի ազատ գրանցումը։ Թիմին կմիանան միայն հրավիրված անձինք։",
  "workspace.manage": "Կառավարել թիմի մատյանը",
  "workspace.create": "Ստեղծել թիմի մատյան",
  "workspace.join": "Միանալ հղումով",
  "workspace.signIn": "Բացել թիմի մատյանը",
  "workspace.signIn.to": "Մուտք՝ «{name}»",
  "workspace.signIn.submit": "Մուտք գործել",
  "workspace.signIn.chooseHint": "Ընտրեք այս սարքում պահված մատյանը։",
  "workspace.signIn.locateHint":
    "Այս սարքում ձեր թիմի մատյանը դեռ պահված չէ։ Այն սարքում, որտեղ արդեն մուտք եք գործել, բացեք թիմի էջը և սեղմեք «Պատճենել մուտքի հղումը» կամ հղումը խնդրեք գործընկերոջից։ Այն պետք է միայն մեկ անգամ։",
  "workspace.signIn.manualHint":
    "Մուտքագրեք այն նախագծի տվյալները, որտեղ պահվում է մատյանը։",
  "workspace.signIn.verify": "Սա ձեր թիմի մատյա՞նն է",
  "workspace.signIn.verifyHint":
    "Ձեր էլ․ հասցեն ու գաղտնաբառը կուղարկվեն այս հասցեին։ Շարունակեք միայն այն դեպքում, եթե հղումը ստացել եք ձեր վստահելի գործընկերոջից։",
  "workspace.signIn.passwordHint":
    "Նշեք ձեր էլ․ հասցեն և թիմի մատյանի գաղտնաբառը։",
  "workspace.signIn.link": "Մուտքի հղում",
  "workspace.signIn.copyLink": "Պատճենել մուտքի հղումը",
  "workspace.signIn.badLink":
    "Սա Open Dram-ի մուտքի հղում չէ։ Պատճենեք ամբողջ հղումը և նորից տեղադրեք։",
  "workspace.signIn.manual": "Ձեռքով մուտքագրել միացման տվյալները",
  "workspace.signIn.another": "Այլ թիմի մատյան",
  "workspace.signIn.forgotHint":
    "Նշեք թիմի մատյանի ձեր էլ․ հասցեն։ Եթե այն գրանցված է, կուղարկենք գաղտնաբառի վերականգնման նամակ։",
  "workspace.forgot": "Վերականգնել գաղտնաբառը",
  "workspace.forgot.link": "Մոռացե՞լ եք գաղտնաբառը",
  "workspace.forgot.submit": "Ուղարկել վերականգնման նամակ",
  "workspace.forgot.otherHint":
    "Նամակը չի՞ եկել, կամ փոստը հասանելի չէ՞։ Թիմի ղեկավարից խնդրեք մուտքը վերականգնելու հղում։ Եթե դուք եք ղեկավարը, կարող եք մուտքը վերականգնել Supabase-ի թոքենով։",
  "workspace.forgot.haveLink": "Ունեմ վերականգնման հղում",
  "workspace.resetPassword": "Սահմանել նոր գաղտնաբառ",
  "workspace.resetEmail.title": "Ստուգեք ձեր էլ․ փոստը",
  "workspace.resetEmail.hint":
    "Եթե {email} հասցեն գրանցված է, ուղարկել ենք վերականգնման նամակ։ Մեկ ժամվա ընթացքում մուտքագրեք նամակի կոդը կամ բացեք նամակի հղումն այս համակարգչում։",
  "workspace.resetEmail.label": "Նամակի կոդը կամ հղումը",
  "workspace.resetEmail.wait": "Կրկին ուղարկել {seconds} վրկ անց",
  "workspace.resetEmail.resend": "Կրկին ուղարկել նամակը",
  "workspace.resetEmail.resent": "Ստուգեք ձեր էլ․ փոստը և բացեք վերջին նամակը։",
  "workspace.resetMode": "Գաղտնաբառի վերականգնման նամակներ",
  "workspace.resetMode.hint":
    "Ընտրեք, թե ինչ են ստանում թիմի անդամները «Մոռացե՞լ եք գաղտնաբառը» գործողությունից հետո։ Փոխվում է ձեր Supabase նախագծի վերականգնման նամակը։",
  "workspace.resetMode.code": "Ուղարկել կոդ",
  "workspace.resetMode.code.hint":
    "Անդամները Open Dram-ում մուտքագրում են մեկանգամյա կոդ։ Պահանջում է Supabase-ի նախագծում կարգավորված սեփական SMTP։",
  "workspace.resetMode.link": "Ուղարկել հղում",
  "workspace.resetMode.link.hint":
    "Անդամները բացում են հղումն իրենց համակարգչում կամ տեղադրում այն Open Dram-ում։ Աշխատում է Supabase-ի ներկառուցված փոստով և վերականգնում է Supabase-ի ստանդարտ նամակը։",
  "workspace.resetMode.apply": "Կիրառել",
  "workspace.resetMode.code.applied":
    "Վերականգնման նամակներն այժմ պարունակում են կոդ։",
  "workspace.resetMode.link.applied":
    "Վերականգնման նամակներն այժմ պարունակում են հղում։",
  "workspace.resetPassword.submit": "Փոխել գաղտնաբառը և մուտք գործել",
  "workspace.confirmPassword": "Կրկնեք նոր գաղտնաբառը",
  "workspace.error.PASSWORD_MISMATCH":
    "Գաղտնաբառերը չեն համընկնում։ Փորձեք կրկին։",
  "workspace.error.RESET_LINK_INVALID":
    "Հղումը թերի է, ժամկետանց, արդեն օգտագործված կամ այլ հարցման է վերաբերում։ Վերադարձեք և նորն ուղարկեք։",
  "workspace.error.RESET_CODE_INVALID":
    "Կոդը սխալ է կամ ժամկետանց։ Ստուգեք վերջին նամակը կամ խնդրեք նորը։",
  "workspace.error.RESET_ENTRY_INVALID":
    "Մուտքագրեք նամակի կոդը կամ տեղադրեք ամբողջ հղումը։",
  "workspace.error.RESET_CODES_NEED_SMTP":
    "Կոդեր ուղարկելու համար անհրաժեշտ է սեփական SMTP։ Կարգավորեք այն Supabase-ի նախագծում և նորից փորձեք։",
  "workspace.error.RESET_CODES_UNAVAILABLE":
    "Supabase-ը պահպանել է իր ստանդարտ նամակը, ուստի այս նախագծում կոդերը դեռ հնարավոր չէ միացնել։ Ստուգեք, որ սեփական SMTP-ն միացված է։",
  "workspace.error.RESET_EMAIL_LIMIT":
    "Վերականգնման չափազանց շատ հարցումներ։ Փորձեք ավելի ուշ կամ թիմի ղեկավարից խնդրեք վերականգնման հղում։",
  "workspace.error.RESET_EMAIL_UNAVAILABLE":
    "Նախագիծը չկարողացավ նամակ ուղարկել։ Թիմի ղեկավարից խնդրեք վերականգնման հղում։ Որպեսզի նամակները հասնեն ամբողջ թիմին, ղեկավարը կարող է Supabase-ում սեփական SMTP կարգավորել։",
  "workspace.forget": "Մոռանալ այս մատյանը",
  "workspace.forgetTitle": "Մոռանա՞լ «{name}» մատյանն այս սարքում",
  "workspace.forgetHint":
    "Այս սարքից կջնջվեն մատյանի հասցեն, ձեր էլ․ հասցեն և պահված մուտքը։ Թիմի մատյանն ու գրառումները կմնան անփոփոխ։ Այստեղ կրկին մուտք գործելու համար մուտքի հղում պետք կլինի։",
  "workspace.signOut": "Դուրս գալ",
  "workspace.upgrade": "Թարմացնել նախագծի կարգավորումը",
  "workspace.upgraded": "Աշխատանքային նախագիծը թարմացվեց։",
  "workspace.recover": "Վերականգնել ղեկավարի մուտքը",
  "workspace.open": "Բացել",
  "workspace.link": "Հրավերի կամ վերականգնման հղում",
  "workspace.project": "Նախագծի հասցե կամ ID",
  "workspace.publishableKey": "Հանրային API բանալի",
  "workspace.token": "Անձնական մուտքի թոքեն (PAT)",
  "workspace.email": "Էլ․ հասցե",
  "workspace.name": "Թիմի անուն",
  "workspace.seats": "Տեղերի քանակ",
  "workspace.password": "Գաղտնաբառ",
  "workspace.failed":
    "Open Dram-ը չկարողացավ կատարել հարցումը։ Ստուգեք նախագիծը և կրկին փորձեք։",
  "workspace.role": "Դեր",
  "workspace.role.owner": "Թիմի ղեկավար",
  "workspace.role.compliance": "Համապատասխանության մասնագետ",
  "workspace.role.operator": "Օպերատոր",
  "workspace.saveSeats": "Պահպանել",
  "workspace.reset": "Ստեղծել մուտքի վերականգնման հղում",
  "workspace.remove": "Զրկել մուտքի իրավունքից",
  "workspace.pending": "Հրավերը դեռ չեն ընդունել",
  "workspace.invite": "Ստեղծել հրավերի հղում",
  "workspace.share":
    "Այս հղումը մեկանգամյա է։ Ուղարկեք այն միայն այս հասցեով՝ {email}։",
  "workspace.error.WORKSPACE_UNREACHABLE":
    "Նախագիծը հասանելի չէ։ Ստուգեք կապը և նախագծի կարգավիճակը։",
  "workspace.error.LAST_OWNER": "Նախ թիմի մեկ այլ անդամի ղեկավար նշանակեք։",
  "workspace.error.SEAT_LIMIT_REACHED":
    "Ազատ տեղ չկա։ Ավելացրեք տեղերի քանակը կամ չեղարկեք չօգտագործված հրավերը։",
  "workspace.error.SEATS_OCCUPIED":
    "Սահմանաչափը պետք է ներառի ակտիվ մասնակիցներին և սպասող հրավերները։",
  "workspace.error.INVITE_PENDING":
    "Այս հասցեի համար արդեն հրավեր կա։ Եթե հղումը կորել է, նախ չեղարկեք նախկին հրավերը։",
  "workspace.error.INVITE_INVALID":
    "Հղումը սխալ է կամ այլևս չի գործում։ Թիմի ղեկավարից նոր հղում խնդրեք։",
  "workspace.error.MEMBER_EXISTS": "Այս էլ․ հասցեով արդեն միացել են թիմին։",
  "workspace.error.MEMBERSHIP_REQUIRED":
    "Այս հաշվով այլևս չեք կարող բացել թիմի մատյանը։",
  "workspace.error.WORKSPACE_AUTH_FAILED":
    "Մուտքը չհաջողվեց։ Ստուգեք էլ․ հասցեն ու գաղտնաբառը։ Եթե օգտվում եք հրավերից, խնդրեք նոր հղում։",
  "workspace.error.WORKSPACE_EXISTS":
    "Այս նախագծին արդեն մատյան է միացված։ Մուտք գործեք կամ թարմացրեք նախագծի կարգավորումները։",
  "shortcuts.title": "Ստեղների համակցություններ",
  "shortcuts.hint":
    "Ընտրեք գործողությունը։ Սեղմած պահեք Command-ը (Mac) կամ Ctrl-ը (Windows) և սեղմեք տառ, թիվ կամ ստորակետ։ Կարող եք նաև սեղմած պահել Shift-ը։",
  "shortcuts.newRecord": "Նոր գրառում ընթացիկ էջում",
  "shortcuts.openVault": "Բացել պահոցը",
  "shortcuts.closeVault": "Փակել պահոցը",
  "shortcuts.edit": "Փոխել համակցությունը",
  "shortcuts.clear": "Մաքրել",
  "shortcuts.recording": "Սեղմեք ստեղները…",
  "shortcuts.unassigned": "Նշանակված չէ",
  "shortcuts.saved": "Համակցությունը պահպանվեց։",
  "shortcuts.saveError": "Չհաջողվեց պահպանել համակցությունը։ Փորձեք նորից։",
  "shortcuts.invalid":
    "Օգտագործեք Command՝ Mac-ում կամ Ctrl՝ Windows-ում՝ տառի, թվի կամ ստորակետի հետ։ Կարող եք ավելացնել Shift։",
  "shortcuts.reserved": "Այս համակցությունն օգտագործում է համակարգը։",
  "shortcuts.conflict": "Արդեն օգտագործվում է՝",
  "shortcuts.cancelHint": "Չեղարկելու համար սեղմեք Escape։",
  "shortcuts.platformHint": "Command՝ Mac-ում · Ctrl՝ Windows-ում",
  "shortcuts.reset": "Վերականգնել սկզբնականը",
  "desktop.createAnother": "Պահպանելուց հետո ստեղծել ևս մեկը",
  "desktop.created": "Ավելացվեց՝ {name}",

  "desktop.workspace": "Աշխատանքային տարածք",
  "desktop.details": "Գրառման տվյալներ",
  "desktop.expand": "Բացել ամբողջությամբ",
  "desktop.unsavedTitle": "Անտեսե՞լ փոփոխությունները։",
  "desktop.unsavedBody":
    "Դեռ չեք պահպանել փոփոխությունները։ Եթե շարունակեք, դրանք կկորչեն։",
  "desktop.discard": "Չեղարկել փոփոխությունները",
  "desktop.identityDetails": "Անձնական և կոնտակտային տվյալներ",
  "desktop.complianceDetails": "Համապատասխանություն և ռիսկ",
  "desktop.themeHint":
    "Ընտրեք բաց կամ մուգ տեսքը։ «Ըստ համակարգի» տարբերակն ընտրելու դեպքում տեսքը կփոխվի համակարգի հետ միասին։",
  "desktop.overviewHint": "Այս համակարգչում պահված գրառումների ամփոփումը։",
  "desktop.recordCount": "Գրառումներ՝ {count}",
  "desktop.allUsers": "Բոլոր հաճախորդները",
  "app.name": "Open Dram",
  "app.offline": "Անցանց",
  "app.local": "Տեղական պահոց",
  "app.signInAgain": "Կրկին մուտք գործել",
  "app.signedInAs": "Ձեր հաշիվը՝ {email}",
  "app.free": "Անվճար",

  "nav.dashboard": "Ամփոփում",
  "nav.subjects": "Հաճախորդներ",
  "nav.wallets": "Դրամապանակներ",
  "nav.transactions": "Գործարքներ",
  "nav.cases": "Դեպքեր",
  "nav.exports": "Արտահանում",
  "nav.settings": "Կարգավորումներ",
  "nav.help": "Օգնություն",
  "settings.help.description":
    "Հավելվածի ծանոթացում, ուղեցույցներ, տվյալների մոդել, իրավական հղումներ և հավելվածի տվյալներ։",
  "settings.help.open": "Բացել օգնությունը",

  "common.new": "Նոր",
  "common.save": "Պահպանել",
  "common.edit": "Խմբագրել",
  "common.cancel": "Չեղարկել",
  "common.close": "Փակել",
  "common.back": "Հետ",
  "common.next": "Հաջորդը",
  "common.done": "Պատրաստ է",
  "common.search": "Որոնել",
  "common.searchPlaceholder": "Որոնել հաճախորդ, դրամապանակ կամ գործարք…",
  "common.palette": "Հրամանների վահանակ",
  "common.loading": "Բեռնվում է…",
  "common.noResults": "Ոչինչ չի գտնվել։",
  "common.fix": "Ուղղել",
  "common.remove": "Հեռացնել",
  "common.attach": "Կցել",
  "common.detach": "Անջատել",
  "common.reveal": "Ցույց տալ թղթապանակում",
  "common.open": "Բացել",
  "common.status": "Կարգավիճակ",
  "common.risk": "Ռիսկ",
  "common.kind": "Տեսակ",
  "common.created": "Ստեղծվել է",
  "common.updated": "Թարմացվել է",
  "common.notes": "Նշումներ",
  "common.all": "Բոլորը",
  "common.optional": "ըստ ցանկության",
  "common.required": "Այս դաշտը պարտադիր է։",
  "common.copy": "Պատճենել",
  "common.copied": "Պատճենվեց",
  "common.errorTitle": "Չհաջողվեց ավարտել գործողությունը",
  "common.retry": "Փորձել կրկին",
  "common.reason": "Պատճառ",
  "common.confirm": "Հաստատել",
  "common.yes": "Այո",
  "common.no": "Ոչ",

  "firstRun.language": "Ընտրեք լեզուն",
  "firstRun.languageHint":
    "Լեզուն կարող եք փոխել նաև «Կարգավորումներ» բաժնում։",
  "firstRun.telemetryNotice":
    "Open Dram-ն անանուն տվյալներ է ուղարկում հավելվածի օգտագործման և սխալների մասին։ Ձեր գրառումները չեն ներառվում։ Սա կարող եք անջատել «Կարգավորումներ» → «Գաղտնիություն» բաժնում։",
  "firstRun.signIn.title": "Մուտք գործեք Open Dram",
  "firstRun.signIn.body":
    "Open Dram-ն անվճար է։ Հաշվում պահվում են ձեր բաժանորդագրության տվյալները։ Տեղական մատյանը մնում է այս համակարգչում։",
  "firstRun.signIn.button": "Մուտք գործել",
  "firstRun.signUp.button": "Ստեղծել հաշիվ",
  "firstRun.signIn.dev": "Մուտք մշակողների համար",
  "firstRun.signIn.working": "Սպասում ենք մուտքի պատուհանին…",
  "firstRun.signIn.error": "Մուտքը չավարտվեց՝ {error}",
  "firstRun.vault.title": "Աշխատել այս համակարգչում",
  "firstRun.vault.body":
    "Գրառումները պահվում են ձեր ընտրած թղթապանակում։ Կարող եք աշխատել նաև առանց ինտերնետի։",
  "firstRun.vault.create": "Ստեղծել տեղական պահոց",
  "firstRun.vault.open": "Բացել պահոցի թղթապանակը",
  "firstRun.vault.recent": "Վերջերս բացված պահոցներ",
  "firstRun.org.title": "Կազմակերպության տվյալները",
  "firstRun.org.name": "Ցուցադրվող անուն",
  "firstRun.org.legal": "Իրավաբանական անվանում",
  "firstRun.org.folder": "Թղթապանակի անուն",
  "firstRun.org.where": "Որտե՞ղ պահել",
  "firstRun.org.choose": "Ընտրել…",
  "firstRun.org.timezone": "Ժամային գոտի",
  "firstRun.org.jurisdiction": "Ո՞ր պահանջները կիրառել",
  "firstRun.org.seed":
    "Ավելացնել փորձնական տվյալներ՝ 3 հաճախորդ, 4 դրամապանակ, 8 գործարք և 2 սևագիր։ Հետո կարող եք հեռացնել դրանք։",
  "firstRun.org.createButton": "Ստեղծել պահոց",
  "firstRun.account.title": "Ստեղծեք տեղական հաշիվ",
  "firstRun.account.hint":
    "Այս պահոցում ձեր մուտքագրած գործարքներում դուք կնշվեք որպես Օպերատոր։",
  "firstRun.account.firstName": "Անուն",
  "firstRun.account.lastName": "Ազգանուն",
  "firstRun.account.role": "Դեր",
  "firstRun.creating": "Ստեղծվում է…",

  "dashboard.title": "Ամփոփում",
  "dashboard.subjects": "Հաճախորդներ",
  "dashboard.incompleteKyc": "Անավարտ ստուգումներ (KYC)",
  "dashboard.txThisMonth": "Այս ամսվա գործարքները",
  "dashboard.unlinkedWallets": "Դրամապանակներ առանց սեփականատիրոջ",
  "dashboard.drafts": "Սևագրեր",
  "dashboard.openCases": "Բաց դեպքեր",
  "dashboard.recent": "Վերջին գործողություններ",
  "dashboard.addTx": "Ավելացնել գործարք",
  "dashboard.newSubject": "Նոր հաճախորդ",
  "dashboard.empty":
    "Ավելացրեք առաջին հաճախորդին կամ գրանցեք գործարք։ Վերջին գործողությունները կերևան այստեղ։",
  "dashboard.chainBroken":
    "Գործարքների շղթան խախտվել է {id} գրառման մոտ։ Հնարավոր է՝ որևէ ֆայլ փոխվել է հավելվածից դուրս։ Ստուգեք պահոցի ֆայլերը։",

  "subjects.title": "Հաճախորդներ",
  "subjects.description":
    "Գտեք հաճախորդին և ստուգեք՝ արդյոք նրա ինքնությունը հաստատված է։",
  "subjects.empty":
    "Հաճախորդների ցանկը դատարկ է։ Ավելացրեք անձ կամ ընկերություն։",
  "subjects.new": "Նոր հաճախորդ",
  "subjects.col.name": "Անուն",
  "subjects.col.kyc": "KYC",
  "subjects.col.wallets": "Դրամապ.",
  "subjects.col.txs": "Գործ.",
  "subjects.col.files": "Ֆայլեր",
  "subjects.tab.overview": "Ընդհանուր",
  "subjects.tab.files": "Փաստաթղթեր",
  "subjects.tab.wallets": "Դրամապանակներ",
  "subjects.tab.transactions": "Գործարքներ",
  "subjects.tab.notes": "Նշումներ",
  "subjects.files.drop": "Քաշեք փաստաթղթերն այստեղ կամ",
  "subjects.files.pick": "ընտրեք ֆայլեր",
  "subjects.files.empty": "Փաստաթուղթ կցված չէ։",
  "subjects.files.kind": "Փաստաթղթի տեսակ",
  "subjects.wallets.empty": "Դրամապանակ կցված չէ։",
  "subjects.wallets.attach": "Կցել դրամապանակ",
  "subjects.wallets.createInline": "Ստեղծել նոր դրամապանակ",
  "subjects.closeSubject": "Փակել հաճախորդի քարտը",
  "subjects.closeConfirm":
    "Փակե՞լ հաճախորդի քարտը։ Տվյալները կմնան մատյանում՝ «Փակված» կարգավիճակով։",
  "subjects.notesHint":
    "Այստեղ կարող եք նշել, թե որտեղից են հաճախորդի միջոցները, կամ ավելացնել այլ մանրամասներ։ ԱԲ գործիքները կարող են խմբագրել այս բաժինը։",
  "subjects.otherFields": "Այլ դաշտեր",
  "subjects.form.kind": "Տեսակ",
  "subjects.form.displayName": "Ցուցադրվող անուն",
  "subjects.form.legalName": "Իրավաբանական անվանում",
  "subjects.form.firstName": "Անուն",
  "subjects.form.lastName": "Ազգանուն",
  "subjects.form.patronymic": "Հայրանուն (եթե առկա է)",
  "subjects.form.patronymicHint":
    "Լրացրեք միայն այն դեպքում, երբ հայրանունը նշված է հաճախորդի փաստաթղթում։",
  "subjects.form.dob": "Ծննդյան ամսաթիվ",
  "subjects.form.nationality": "Քաղաքացիություն",
  "subjects.form.residency": "Ռեզիդենտություն",
  "subjects.form.docType": "Փաստաթղթի տեսակ",
  "subjects.form.docNumber": "Փաստաթղթի համար",
  "subjects.form.docCountry": "Փաստաթուղթը տված երկիրը",
  "subjects.form.docExpires": "Վավեր է մինչև",
  "subjects.form.email": "Էլ․ հասցե",
  "subjects.form.phone": "Հեռախոս",
  "subjects.form.address": "Հասցե",
  "subjects.form.taxId": "ՀՎՀՀ",
  "subjects.form.registrationNumber": "Գրանցման համար",
  "subjects.form.risk": "Ռիսկ",
  "subjects.form.kycLevel": "Ստուգման մակարդակ",
  "subjects.form.kycStatus": "Ստուգման կարգավիճակ",
  "subjects.form.status": "Կարգավիճակ",
  "subjects.form.expiresAt": "Հաջորդ ստուգման ամսաթիվ",

  "wallets.title": "Դրամապանակներ",
  "wallets.description":
    "Կազմակերպության դրամապանակները պահվում են հաճախորդների դրամապանակներից առանձին։ Հաճախորդի դրամապանակները երևում են նաև նրա էջում։",
  "wallets.new": "Նոր դրամապանակ",
  "wallets.col.address": "Հասցե",
  "wallets.col.chain": "Շղթա",
  "wallets.col.label": "Պիտակ",
  "wallets.col.subjects": "Հաճախորդներ",
  "wallets.col.screening": "Ստուգում",
  "wallets.unscreened": "Չստուգված",
  "wallets.tab.subjects": "Հաճախորդներ",
  "wallets.subjects.empty": "Այս դրամապանակին դեռ հաճախորդ կցված չէ։",
  "wallets.subjects.attach": "Կցել հաճախորդ",
  "wallets.form.chain": "Շղթա",
  "wallets.form.network": "Ցանց",
  "wallets.form.address": "Հասցե",
  "wallets.form.addressHint":
    "Նույն հասցեն տարբեր ցանցերում ավելացնելու դեպքում յուրաքանչյուր ցանցի համար առանձին դրամապանակ կստեղծվի։",
  "wallets.form.label": "Պիտակ",
  "wallets.form.addressType": "Հասցեի տեսակ",
  "wallets.shared": "Համատեղ",
  "wallets.search": "Որոնել ըստ հասցեի, պիտակի կամ հաճախորդի",
  "wallets.owner.organization": "Կազմակերպություն",
  "wallets.owner.customer": "Հաճախորդներ",
  "wallets.owner.unassigned": "Առանց սեփականատիրոջ",
  "wallets.owner.organization.one": "Կազմակերպության դրամապանակ",
  "wallets.owner.customer.one": "Հաճախորդի դրամապանակ",
  "wallets.owner.unassigned.one": "Սեփականատերը նշված չէ",
  "wallets.owner.organization.hint":
    "Ձեր կազմակերպության սեփական հասցեները՝ գանձապետական, գործառնական և հաշվարկային։",
  "wallets.owner.customer.hint":
    "Հաճախորդներին պատկանող դրամապանակներ։ Յուրաքանչյուրը երևում է նաև իր հաճախորդի էջում։",
  "wallets.owner.unassigned.hint":
    "Այս դրամապանակների սեփականատերը դեռ նշված չէ։ Կցեք հաճախորդի կամ նշեք որպես կազմակերպության դրամապանակ։",
  "wallets.owner.organization.empty":
    "Կազմակերպության դրամապանակներ դեռ չկան։ Ավելացրեք այն հասցեները, որոնցով աշխատում է ձեր կազմակերպությունը։",
  "wallets.owner.customer.empty":
    "Հաճախորդների դրամապանակներ դեռ չկան։ Ավելացրեք այստեղ կամ հաճախորդի էջում։",
  "wallets.owner.unassigned.empty": "Բոլոր դրամապանակներն ունեն սեփականատեր։",
  "wallets.form.owner": "Ո՞ւմ դրամապանակն է",
  "wallets.form.ownerOrganizationHint":
    "Ձեր կազմակերպության սեփական հասցեն։ Այն չի կցվում հաճախորդի։",
  "wallets.form.ownerCustomerHint":
    "Հաճախորդի հասցե։ Այն կերևա այդ հաճախորդի էջում։",
  "wallets.form.ownerLocked":
    "Դրամապանակը կցված է հաճախորդի։ Կազմակերպության դրամապանակ դարձնելու համար նախ անջատեք այն հաճախորդից։",
  "wallets.form.customer": "Հաճախորդ",
  "wallets.form.customerHint":
    "Դրամապանակը կկցվի այս հաճախորդին որպես սեփականատիրոջ։",
  "wallets.form.customerLater": "Ընտրել ավելի ուշ",
  "wallets.markOrganization": "Նշել որպես կազմակերպության դրամապանակ",
  "tx.form.walletsOther": "Այլ դրամապանակներ",
  "subjects.search":
    "Որոնել ըստ անվան, փաստաթղթի, հեռախոսի կամ դրամապանակի հասցեի",
  "tx.search": "Որոնել ըստ հեշի, ակտիվի, հաճախորդի կամ նշման",
  "tx.filter.from": "Սկսած",
  "tx.filter.to": "Մինչև",
  "tx.filter.clearDates": "Մաքրել ամսաթվերը",
  "tx.form.startedAt": "Սկզբի ամսաթիվ (ըստ ցանկության)",
  "tx.form.endedAt": "Ավարտի ամսաթիվ (ըստ ցանկության)",
  "tx.form.periodHint":
    "Լրացրեք, եթե գործարքը մեկ քայլով չի ավարտվել՝ երբ է սկսվել և երբ է ավարտվել։",
  "tx.form.periodOrder": "Ավարտի ամսաթիվը չի կարող սկզբի ամսաթվից շուտ լինել։",
  "tx.detail.period": "Սկիզբ → ավարտ",
  "update.required":
    "Այս մատյանը պահվել է Open Dram-ի ավելի նոր տարբերակով։ Այն բացելու համար թարմացրեք հավելվածը։",
  "update.downloading": "Ներբեռնվում է {version} թարմացումը… {percent}%",
  "update.ready": "{version} թարմացումը պատրաստ է։",
  "update.install": "Վերագործարկել և տեղադրել",
  "update.failed": "Թարմացումը չհաջողվեց ինքնաբերաբար ներբեռնել։",
  "update.download": "Ներբեռնել կայքից",

  "tx.title": "Գործարքներ",
  "tx.description":
    "Հաստատված գործարքը մնում է մատյանում։ Եթե սխալ եք նկատել, կարող եք ուղղում գրանցել կամ չեղարկել գործարքը։",
  "tx.empty": "Դեռ գործարք չկա։ Գրանցեք առաջին գործարքը։",
  "tx.new": "Նոր գործարք",
  "tx.col.booked": "Ամսաթիվ",
  "tx.col.direction": "Ուղղություն",
  "tx.col.asset": "Ակտիվ",
  "tx.col.qty": "Քանակ",
  "tx.col.price": "Գին",
  "tx.col.notional": "Ծավալ",
  "tx.col.subject": "Հաճախորդ",
  "tx.col.settlement": "Հաշվարկ",
  "tx.col.fee": "Միջնորդավճար",
  "tx.col.wallets": "Դրամապանակներ",
  "tx.drafts": "Սևագրեր",
  "tx.form.bookedAt": "Ամսաթիվ և ժամ",
  "tx.form.direction": "Ուղղություն",
  "tx.form.kind": "Տեսակ",
  "tx.form.asset": "Ակտիվ",
  "tx.form.qty": "Քանակ",
  "tx.form.price": "Գին",
  "tx.form.quoteCcy": "Արժույթ",
  "tx.form.notional": "Ծավալ",
  "tx.form.notionalHint":
    "Գումարը հաշվարկվում է ինքնաբերաբար՝ քանակ × գին։ Անհրաժեշտության դեպքում փոխեք այն։",
  "tx.form.assetOut": "Ելքային ակտիվ",
  "tx.form.qtyOut": "Ելքային քանակ",
  "tx.form.fee": "Միջնորդավճար",
  "tx.form.provided": "Հաճախորդից ստացված",
  "tx.form.disbursed": "Հաճախորդին տրամադրված",
  "tx.form.feeBlock": "Ծառայության վճար",
  "tx.form.amount": "Գումար",
  "tx.form.decimals": "Տասնորդական նիշերի քանակ",
  "tx.form.rail": "Վճարման եղանակ",
  "tx.form.railRef": "Վճարման համար",
  "tx.form.accountRef": "Հաշվի համար",
  "tx.form.fxRate": "Փոխարժեք",
  "tx.form.fxSource": "Փոխարժեքի աղբյուր",
  "tx.form.sourceOfFunds": "Միջոցների ծագում",
  "tx.form.feeType": "Վճարի տեսակ",
  "tx.form.feeSide": "Ո՞վ է վճարում միջնորդավճարը",
  "tx.form.feeIncluded": "Ներառված է ստացված գումարում",
  "tx.form.vat": "ԱԱՀ-ն կիրառվում է",
  "tx.form.vatRate": "ԱԱՀ-ի դրույքաչափը (բազիսային կետ)",
  "tx.form.vatAmount": "ԱԱՀ-ի գումարը",
  "tx.form.feeQuote": "Սակագնի կոդ",
  "tx.form.settlement": "Հաշվարկ",
  "tx.form.serviceType": "Ծառայության տեսակ",
  "tx.form.venue": "Հարթակ",
  "tx.form.onChain": "Բլոկչեյնում",
  "tx.form.txRef": "Գործարքի հեշ կամ հղում",
  "tx.form.primarySubject": "Հիմնական հաճախորդ",
  "tx.form.primarySubjectHint":
    "Ընտրեք հաճախորդին։ Միայն ներքին գործարքների դեպքում կարող եք այս դաշտը դատարկ թողնել։",
  "tx.form.counterparty": "Մյուս կողմը",
  "tx.form.fromWallet": "Ուղարկողի դրամապանակ",
  "tx.form.toWallet": "Ստացողի դրամապանակ",
  "tx.form.note": "Նշում",
  "tx.form.saveDraft": "Պահել սևագիր",
  "tx.form.post": "Հաստատել",
  "tx.form.postHint":
    "Հաստատելուց հետո գործարքը կգրանցվի մատյանում։ Հետագա ուղղումները կպահվեն առանձին։",
  "tx.form.pickSubject": "Ընտրեք հաճախորդ…",
  "tx.form.pickWallet": "Ընտրեք դրամապանակ…",
  "tx.form.none": "Ոչ մեկը",
  "tx.detail.void": "Չեղարկել",
  "tx.detail.adjust": "Ճշգրտել",
  "tx.detail.voidTitle": "Չեղարկե՞լ այս գործարքը։",
  "tx.detail.voidBody":
    "Մատյանում կավելանա հակադարձ գործարք։ Սկզբնական գործարքը կպահպանվի։",
  "tx.detail.adjustTitle": "Ճշգրտել գործարքը",
  "tx.detail.adjustBody":
    "Մուտքագրեք ճիշտ տվյալները։ Ուղղումը կպահվի առանձին՝ սկզբնական գործարքի հղումով։",
  "tx.detail.replaced": "Փոխարինվել է {id}-ով",
  "tx.detail.replaces": "Փոխարինում է {id}-ը",
  "tx.detail.hash": "Հեշ",
  "tx.detail.prevHash": "Նախորդ հեշ",
  "tx.detail.draft": "Սևագիր — դեռ հաստատված չէ",
  "tx.detail.deleteDraft": "Ջնջել սևագիրը",
  "tx.detail.editDraft": "Խմբագրել սևագիրը",
  "tx.detail.attachSubject": "Կցել հաճախորդ",
  "tx.detail.attachWallet": "Կցել դրամապանակ",
  "tx.status.draft": "Սևագիր",
  "tx.status.posted": "Հաստատված",
  "tx.status.void": "Չեղարկված",
  "tx.status.adjustment": "Ճշգրտում",

  "cases.title": "Դեպքեր",
  "cases.description":
    "Մերժված KYC-ները և ստուգումը չանցած գործարքներն այստեղ ինքնաբերաբար դեպք են բացում։ Դեպք կարող եք բացել նաև ձեռքով։",
  "cases.empty":
    "Բաց դեպքեր չկան։ Եթե որևէ գործարք կամ հաճախորդ լրացուցիչ ստուգման կարիք ունի, բացեք նոր դեպք։",
  "cases.new": "Նոր դեպք",
  "cases.form.title": "Վերնագիր",
  "cases.form.kind": "Տեսակ",
  "cases.form.status": "Կարգավիճակ",
  "cases.form.subject": "Հաճախորդ",
  "cases.form.wallet": "Դրամապանակ",
  "cases.form.tx": "Գործարք",
  "cases.openFor": "Բաց դեպքեր ({count})",
  "cases.col.title": "Վերնագիր",
  "cases.col.opened": "Բացվել է",

  "exports.title": "Արտահանում",
  "exports.description":
    "Ընտրեք ժամանակահատվածը և պահեք հաշվետվությունը XLSX, PDF կամ Markdown ձևաչափով։",
  "exports.from": "Սկսած",
  "exports.to": "Մինչև",
  "exports.scope": "Ինչ ներառել",
  "exports.scope.all": "Ամբողջ պահոցը",
  "exports.scope.subject": "Մեկ հաճախորդ",
  "exports.includeSeed": "Ներառել փորձնական տվյալները",
  "exports.xlsx": "Արտահանել XLSX",
  "exports.pdf": "Արտահանել PDF ամփոփում",
  "exports.md": "Արտահանել Markdown փաթեթ",
  "exports.done": "Պահպանվել է՝ {path}",
  "exports.rows":
    "{subjects} հաճախորդ · {wallets} դրամապանակ · {transactions} գործարք · {links} կապ",
  "exports.folder": "Բացել արտահանումների թղթապանակը",

  "settings.title": "Կարգավորումներ",
  "settings.general": "Ընդհանուր",
  "settings.group.personal": "Անձնական",
  "settings.compliance": "Համապատասխանություն",
  "settings.vault.short": "Պահոց",
  "settings.org": "Կազմակերպություն",
  "settings.org.displayName": "Ցուցադրվող անուն",
  "settings.org.legalName": "Իրավաբանական անվանում",
  "settings.org.locale": "Լեզու",
  "settings.org.timezone": "Ժամային գոտի",
  "settings.naming": "Բաժինների անվանումներ",
  "settings.naming.subject": "Հաճախորդ",
  "settings.naming.subjects": "Հաճախորդներ",
  "settings.naming.wallet": "Դրամապանակ",
  "settings.naming.wallets": "Դրամապանակներ",
  "settings.naming.transaction": "Գործարք",
  "settings.naming.transactions": "Գործարքներ",
  "settings.naming.case": "Դեպք",
  "settings.naming.cases": "Դեպքեր",
  "settings.naming.kyc": "KYC",
  "settings.naming.hint":
    "Այստեղ կարող եք փոխել բաժինների անվանումները։ Ֆայլերի ձևաչափը կմնա նույնը։",
  "settings.jurisdiction": "Տեղական պահանջներ",
  "settings.jurisdiction.hint":
    "Ընտրեք, թե որ պահանջները կիրառել նոր գրառումների համար։ Նախկին գրառումները չեն փոխվի։",
  "settings.jurisdiction.switch": "Փոխել փաթեթը",
  "settings.jurisdiction.revealPack": "Բացել config/pack.yaml",
  "settings.jurisdiction.fields": "Դաշտերի կարգավորում",
  "settings.jurisdiction.show": "Ցույց տալ",
  "settings.jurisdiction.required": "Պարտադիր",
  "settings.jurisdiction.exports": "Արտահանման պրոֆիլ",
  "settings.jurisdiction.customize": "Հարմարեցնել պահանջները",
  "settings.jurisdiction.customizeHint":
    "Ընտրեք տեսանելի և պարտադիր դաշտերը կամ ավելացրեք ձեր դաշտերը։",
  "settings.pack.title": "Հատուկ պահանջներ",
  "settings.pack.builtin": "Ներկառուցված դաշտեր",
  "settings.pack.custom": "Ձեր դաշտերը",
  "settings.pack.alwaysRequired": "Միշտ պարտադիր",
  "settings.pack.addField": "Ավելացնել դաշտ",
  "settings.pack.remove": "Հեռացնել",
  "settings.pack.removeHint":
    "Եթե հեռացնեք դաշտը, նախկին գրառումներում լրացված տվյալները կպահպանվեն։",
  "settings.pack.labelHy": "Հայերեն անվանում",
  "settings.pack.labelRu": "Ռուսերեն անվանում",
  "settings.pack.labelEn": "Անգլերեն անվանում",
  "settings.pack.appliesTo": "Վերաբերում է",
  "settings.pack.type": "Տեսակ",
  "settings.pack.type.string": "Տեքստ",
  "settings.pack.type.decimal": "Թիվ",
  "settings.pack.type.date": "Ամսաթիվ",
  "settings.pack.type.boolean": "Այո / Ոչ",
  "settings.pack.type.enum": "Ցանկ",
  "settings.pack.options": "Տարբերակներ",
  "settings.pack.optionsHint": "Մեկ տարբերակ յուրաքանչյուր տողում",
  "settings.pack.advanced": "Լրացուցիչ",
  "settings.pack.key": "Բանալի",
  "settings.pack.keyHint": "Օգտագործվում է ֆայլում։ Միայն տառեր և թվեր։",
  "settings.pack.empty": "Լրացուցիչ դաշտեր դեռ չկան։",
  "settings.appearance": "Տեսք",
  "settings.theme.system": "Ըստ համակարգի",
  "settings.theme.light": "Բաց",
  "settings.theme.dark": "Մուգ",
  "settings.vault": "Պահոցի թղթապանակը",
  "settings.vault.reveal": "Ցույց տալ թղթապանակում",
  "settings.vault.close": "Փակել պահոցը",
  "settings.vault.switch": "Բացել այլ պահոց",
  "settings.account": "Հաշիվ",
  "settings.account.guest": "Հյուր",
  "settings.account.registered": "Գրանցված հաշիվ",
  "settings.account.guestHint":
    "Տեղական պահոցի համար հաշիվ պետք չէ։ Հաշիվ ստեղծելու համար ստեղծեք թիմի մատյան Supabase-ի ձեր նախագծում։",
  "settings.account.guestHintNeon":
    "Տեղական պահոցի համար հաշիվ պետք չէ։ Հաշիվ ստեղծելու համար ստեղծեք թիմի մատյան Supabase-ի կամ Neon-ի ձեր նախագծում։",
  "auth.returningUser":
    "Այս համակարգչում արդեն մուտք եք գործել։ Կարող եք նորից մուտք գործել կամ առանց հաշվի բացել տեղական պահոցը։",
  "auth.continueWithoutAccount": "Շարունակել առանց մուտք գործելու",
  "settings.account.signOut": "Ելք",
  "settings.account.signOutHint":
    "Հաշվից դուրս գալուց հետո տեղական պահոցը կմնա այս համակարգչում։",
  "settings.encryption": "Գաղտնագրում",
  "settings.encryption.body":
    "Հաջորդ տարբերակներում կկարողանաք պաշտպանել պահոցը գաղտնաբառով։",
  "settings.privacy": "Գաղտնիություն",
  "settings.privacy.telemetry":
    "Ուղարկել անանուն հաշվետվություններ օգտագործման և սխալների մասին",
  "settings.privacy.hint":
    "Օգնում է շտկել խափանումները և որոշել՝ ինչ մշակել հաջորդիվ։ Հաշվետվությունները ներառում են հավելվածի տարբերակը, համակարգը, լեզուն, օգտագործված գործառույթները, սխալների կոդերը և կարգավորման քայլերը։ Դրանք երբեք չեն ներառում ձեր գրառումները, անունները, հասցեները, գումարները, ֆայլերի ուղիները կամ սխալների տեքստը։",
  "settings.privacy.off":
    "Անջատելիս դեռ չուղարկված հաշվետվությունները նույնպես ջնջվում են։",
  "settings.privacy.learnMore": "Ինչ է ուղարկվում",

  "help.title": "Օգնություն",
  "help.tour": "Ծանոթանալ հավելվածին",
  "help.dataModel": "Տվյալների մոդել",
  "help.ai": "Օգտագործել ԱԲ գործիքների հետ",
  "help.regulation": "Օրենքներ և կանոնակարգեր",
  "help.regulation.body":
    "Պաշտոնական հղումներ «Կրիպտոակտիվների մասին» օրենքին և ԿԲ կանոնակարգերին։ Այս հավելվածը տվյալներ չի ուղարկում Կենտրոնական բանկին։",
  "help.about": "Հավելվածի մասին",
  "help.removeSeed": "Հեռացնել փորձնական տվյալները",
  "help.removeSeedConfirm":
    "Հեռացնե՞լ փորձնական տվյալները։ Ձեր ավելացրած գրառումները կպահպանվեն։",
  "help.seedRemoved": "Փորձնական տվյալները հեռացվեցին։",
  "help.installSeed": "Ավելացնել փորձնական տվյալներ",
  "help.ai.body1":
    "ԱԲ գործիքով բացեք տվյալների պահոցը։ Հավելվածի տեղադրման թղթապանակը մի՛ փոփոխեք։",
  "help.ai.body2":
    "Claude Code-ը, Codex-ը, Cursor-ը, Copilot-ը, Gemini CLI-ն և Grok-ը կարող են կարդալ պահոցի AGENTS.md և CLAUDE.md ֆայլերի հրահանգները։",
  "help.ai.allowed":
    "Կարող եք խմբագրել հաճախորդի նկարագրությունը (Markdown) կամ նոր գրառում առաջարկել՝ ֆայլ ավելացնելով proposals/ թղթապանակում։",
  "help.ai.forbidden":
    "Մի՛ փոխեք hash և prevHash դաշտերը, .index/ թղթապանակը կամ հավելվածի ֆայլերը։ Մի՛ ջնջեք audit/ թղթապանակը։",
  "help.ai.openHelp": "Բացել HELP/USING-WITH-AI.md",
  "help.ai.openSkill": "Բացել հմտությունը",
  "help.ai.applyProposal": "Կիրառել",
  "help.ai.dismissProposal": "Մերժել",
  "help.ai.proposals": "Սպասող առաջարկներ",
  "help.ai.proposalsEmpty": "proposals/ թղթապանակը դատարկ է։",
  "help.ai.proposalsHint":
    "ԱԲ գործիքն առաջարկը պահում է proposals/ թղթապանակում՝ որպես JSON ֆայլ։ Երբ ընդունեք առաջարկը, ֆայլը կտեղափոխվի proposals/applied/։",
  "help.ai.applied": "Առաջարկը կիրառվեց։",
  "help.ai.dismissed": "Առաջարկը մերժվեց։",
  "help.ai.invalidProposal": "Անվավեր առաջարկ",
  "help.about.engine": "Շարժիչ",
  "help.about.schema": "Պահոցի ձևաչափ",
  "help.about.electron": "Electron",
  "help.about.app": "Հավելվածի տարբերակ",
  "help.about.update": "Ստուգել թարմացումները",
  "help.about.updateReady":
    "Թարմացում {version}-ը պատրաստ է — վերագործարկեք տեղադրելու համար",
  "help.about.updateNone": "Դուք օգտագործում եք վերջին տարբերակը։",

  "auth.expired":
    "Նորից մուտք գործեք՝ առցանց ծառայություններից օգտվելու համար։ Տեղական պահոցը հասանելի է նաև առանց մուտք գործելու։",
  "auth.offline":
    "Ինտերնետ կապ չկա։ Կարող եք շարունակել աշխատել տեղական պահոցում։",

  "comingSoon.title": "Շուտով",
  "comingSoon.body":
    "Հոսթինգի պլանները, հաճախորդներն ու ստուգումները ճանապարհին են։ Այն, ինչ այսօր օգտագործում եք, մնում է անվճար։",
  "comingSoon.notify": "Տեղեկացնել, երբ պատրաստ լինի",

  "attach.title": "Կցել",
  "attach.subjectToWallet": "Կցել հաճախորդ այս դրամապանակին",
  "attach.walletToSubject": "Կցել դրամապանակ այս հաճախորդին",
  "attach.subjectToTx": "Կցել հաճախորդ այս գործարքին",
  "attach.walletToTx": "Կցել դրամապանակ այս գործարքին",
  "attach.role": "Դեր",
  "attach.side": "Կողմ",
  "attach.search": "Որոնելու համար սկսեք գրել…",

  "palette.goto": "Անցնել",
  "palette.actions": "Գործողություններ",
  "palette.recent": "Արդյունքներ",

  "tour.step1.title": "Ձեր մատյանը",
  "tour.step1.body":
    "Այստեղ տեսնում եք, թե որ մատյանն է բաց։ Սեղմեք անվան վրա՝ այլ պահոց բացելու համար։",
  "tour.step2.title": "Հաճախորդներ",
  "tour.step2.body":
    "Այստեղ կգտնեք ֆիզիկական անձանց և ընկերությունների տվյալները։",
  "tour.step3.title": "Հաճախորդի քարտը",
  "tour.step3.body":
    "Հաճախորդի քարտում բացեք փաստաթղթերի կամ դրամապանակների բաժինը։",
  "tour.step4.title": "Հաճախորդի դրամապանակները",
  "tour.step4.body": "Նույն հաճախորդին կարող եք մի քանի դրամապանակ կցել։",
  "tour.step5.title": "Գործարքներ",
  "tour.step5.body": "Ընտրեք հաճախորդին՝ միայն նրա գործարքները տեսնելու համար։",
  "tour.step6.title": "Գործարքի մանրամասները",
  "tour.step6.body":
    "Այստեղ երևում են գործարքի կողմերը, դրամապանակներն ու հաստատման տվյալները։",
  "tour.step7.title": "Արտահանում",
  "tour.step7.body":
    "Ընտրեք ժամանակահատվածը և ստեղծեք XLSX, PDF կամ Markdown հաշվետվություն։",
  "tour.step8.title": "ԱԲ գործիքներ",
  "tour.step8.body":
    "Այստեղ կգտնեք հրահանգներ, թե ինչպես Claude-ի, Codex-ի կամ Grok-ի օգնությամբ ստուգել տվյալներն ու առաջարկել փոփոխություններ։",
  "tour.step9.title": "Աշխատեք թիմով",
  "tour.step9.body":
    "Այստեղ կարող եք միացնել Supabase-ը կամ միանալ թիմին հրավերի հղումով։ Թիմի ղեկավարը կարող է հրավիրել գործընկերներին և փոխել նրանց իրավունքները։",
  "tour.next": "Առաջ",
  "tour.prev": "Հետ",
  "tour.done": "Պատրաստ է",
  "tour.progress": "{current}/{total}",

  "auth.err.NOT_CONFIGURED":
    "Այս տարբերակում մուտք գործելու հնարավորությունը միացված չէ։",
  "auth.err.REFRESH_EXPIRED": "Մուտքի ժամկետն ավարտվել է։ Կրկին մուտք գործեք։",
  "auth.err.STATE_MISMATCH": "Մուտքը հնարավոր չեղավ ստուգել։ Կրկին փորձեք։",

  "dialog.pickCreate": "Ընտրեք, թե որտեղ ստեղծել պահոցը",
  "dialog.pickOpen": "Բացել պահոցի թղթապանակ",
  "dialog.createHere": "Ստեղծել այստեղ",
  "dialog.attach": "Կցել փաստաթղթեր",

  "help.regulation.law": "Կրիպտոակտիվների մասին օրենք (ՀՕ-159-Ն) — arlis.am",
  "help.regulation.amendments":
    "Փոփոխություններ ՀՕ-515-Ն (անցումային ցանկ) — arlis.am",
  "help.regulation.package": "ԿԲ փաթեթ՝ կանոնակարգեր 7/01, 7/02, 7/04, 7/05",
  "help.regulation.r701": "Կանոնակարգ 7/01 — CASP-երի գրանցում և լիցենզավորում",
  "help.regulation.r702": "Կանոնակարգ 7/02 — նվազագույն ընդհանուր կապիտալ",
  "help.regulation.decision12":
    "Խորհրդի որոշում 12-Ն — գործարքների գրառումներ (անցումային շրջան)",
  "help.regulation.statement": "ԿԲ հայտարարություն անցումային շրջանի մասին",
  "help.regulation.aml": "ՓԼ/ԱՖ օրենք (անգլերեն PDF)",
  "help.ai.claudeHint": "# նախ կարդացեք AGENTS.md-ը",
  "help.ai.grokOpen": "Բացեք պահոցի թղթապանակը որպես աշխատանքային տարածք։",
  "help.ai.grokAvoid": "Մի բացեք հավելվածի տեղադրման թղթապանակը։",
  "help.dataModel.hint":
    "Դաշտի անվանումը փոխելիս ֆայլում դրա կոդը (օրինակ՝ taxId) մնում է նույնը։ Լրացուցիչ դաշտերը պահվում են extras բաժնում։",
  "help.about.api": "API",
  "help.about.node": "Node",
  "help.about.chrome": "Chrome",
  "help.about.dev": "dev",

  "tx.form.vatShort": "ԱԱՀ",
  "tx.form.noteSourcing": "Ակտիվի գնում՝ №{no} ընթացիկ գործարքի համար",
  "tx.form.noteDelivery":
    "Ակտիվի փոխանցում հաճախորդին՝ №{no} ընթացիկ գործարքի համար",

  "engine.crashed":
    "Տվյալների մշակման ծառայությունը վերագործարկվեց։ Եթե խնդիրը կրկնվի, փակեք ու նորից բացեք պահոցը։",
  "desktop.back": "Հետ",
  "desktop.forward": "Առաջ",
  "switcher.label": "Փոխել պահոցը կամ թիմի մատյանը",
  "switcher.local": "Այս համակարգչում",
  "switcher.vaults": "Պահոցներ այս համակարգչում",
  "switcher.workspaces": "Թիմի մատյաններ",
  "switcher.openFolder": "Բացել պահոցի թղթապանակը…",
  "switcher.start": "Բոլոր պահոցներն ու մատյանները",
  "firstRun.recentWorkspace": "Թիմի մատյան",
  "setup.resume.title": "Ավարտեք «{name}»-ի կարգավորումը",
  "setup.resume.connect":
    "Թիմի տվյալներն ու նախագիծը պահպանված են։ Շարունակելու համար տեղադրեք Supabase-ի մուտքի թոքենը։",
  "setup.resume.activate":
    "Նախագիծն արդեն միացված է։ Սահմանեք սեփականատիրոջ գաղտնաբառը՝ մատյանը բացելու համար։",
  "setup.resume.continue": "Շարունակել կարգավորումը",
  "setup.resume.discard": "Չեղարկել",
  "workspace.resumeExpired":
    "Ակտիվացման հղումը ժամկետանց է կամ արդեն օգտագործվել է։ Նոր հղում ստանալու համար կրկին տեղադրեք մուտքի թոքենը։ Թիմի և նախագծի տվյալները պահպանված են։",
  "vault.delete.action": "Ջնջել պահոցը…",
  "vault.delete.title": "Ջնջե՞լ «{name}»-ը",
  "vault.delete.body":
    "Պահոցի թղթապանակը կտեղափոխվի Աղբարկղ։ Այնտեղից կարող եք այն վերականգնել, քանի դեռ Աղբարկղը դատարկված չէ։",
  "vault.delete.bodyUpload":
    "Open Dram-ը նախ կվերբեռնի այս պահոցը «{workspace}» թիմի մատյան, ապա թղթապանակը կտեղափոխի Աղբարկղ։ Եթե վերբեռնումը չավարտվի, ոչինչ չի ջնջվի։",
  "vault.delete.bodyArchived":
    "Այս պահոցն արդեն վերբեռնվել է թիմի մատյան, ուստի դրանից հետո կատարված փոփոխությունները հնարավոր չէ վերբեռնել։ Թղթապանակը կտեղափոխվի Աղբարկղ, որտեղից կարող եք այն վերականգնել։",
  "vault.delete.open": "Այս պահոցը հիմա բաց է։ Այն նախ կփակվի։",
  "vault.delete.confirm": "Ջնջել պահոցը",
  "vault.delete.confirmUpload": "Վերբեռնել և ջնջել",
  "vault.delete.uploading": "Վերբեռնվում է…",
  "vault.delete.deleting": "Ջնջվում է…",
  "vault.delete.done": "«{name}»-ը տեղափոխվեց Աղբարկղ։",
  "vault.delete.doneUpload":
    "«{name}»-ը վերբեռնվեց {workspace} և տեղափոխվեց Աղբարկղ։",
  "vault.delete.blocked":
    "«{name}»-ում կան փոփոխություններ, որոնք թիմի մատյանը չի կարող ընդունել, քանի որ թիմն արդեն ունի ավելի նոր գրառումներ։ Ոչինչ չի ջնջվել։ Պահուստավորեք թղթապանակը կամ պահեք այն։",
  "vault.delete.signIn":
    "Նախ մուտք գործեք «{workspace}» այս համակարգչում, որպեսզի պահոցը հնարավոր լինի վերբեռնել։ Ոչինչ չի ջնջվել։",
  ...kycHy,
  ...opsHy,
  ...dealHy,
  ...aiHy,
  "deeplink.opened": "Պահոցը բացվեց հղումից։",
};
