import type { kycEn } from "./en";

export const kycRu: Record<keyof typeof kycEn, string> = {
  "settings.kyc.sumsub.title": "Интеграции · Sumsub",
  "settings.kyc.sumsub.empty":
    "Клиентов можно создавать и с ручным KYC. Подключите Sumsub, чтобы выдавать клиентам ссылки на проверку.",
  "settings.kyc.sumsub.connect": "Подключить Sumsub",
  "settings.kyc.sumsub.showMe": "Показать, как это работает",
  "settings.kyc.sumsub.displayName": "Название",
  "settings.kyc.sumsub.environment": "Среда",
  "settings.kyc.sumsub.appToken": "Токен приложения",
  "settings.kyc.sumsub.appSecret": "Секретный ключ",
  "settings.kyc.sumsub.levelName": "Название уровня",
  "settings.kyc.sumsub.levelHint":
    "Точное название уровня в Sumsub, с учётом регистра. Один уровень используется для всех новых клиентов.",
  "settings.kyc.sumsub.keysHint":
    "Ключи зашифрованы в системной связке ключей этого компьютера. Они никогда не записываются в папку хранилища или в журнал.",
  "settings.kyc.sumsub.default":
    "Сделать Sumsub способом по умолчанию для новых клиентов",
  "settings.kyc.sumsub.save": "Проверить и подключить",
  "settings.kyc.sumsub.rotateTitle": "Заменить ключи Sumsub",
  "settings.kyc.sumsub.token": "Токен",
  "settings.kyc.sumsub.level": "Уровень",
  "settings.kyc.sumsub.lastTest": "Последняя проверка",
  "settings.kyc.sumsub.testOk": "Успешно · {when}",
  "settings.kyc.sumsub.testFail": "Ошибка · {when}",
  "settings.kyc.sumsub.test": "Проверить",
  "settings.kyc.sumsub.rotate": "Заменить ключи",
  "settings.kyc.sumsub.disconnect": "Отключить",
  "settings.kyc.sumsub.disconnectBody":
    "Новые клиенты перейдут на ручной KYC. Ключи остаются зашифрованными на этом компьютере, пока вы их не замените, а существующие записи KYC сохраняются.",
  "settings.kyc.sumsub.reconnect": "Подключить снова",
  "settings.kyc.sumsub.disabled": "Отключено",
  "settings.kyc.sumsub.active": "Подключено",
  "settings.kyc.sumsub.webhook":
    "У приложения нет публичного веб-адреса, поэтому Sumsub не может отправить ему уведомление. Когда клиент закончит, откройте клиента и нажмите «Обновить статус».",
  "settings.kyc.sumsub.keysMissing":
    "Ключей этого подключения нет на этом компьютере. Нажмите «Заменить ключи», чтобы ввести их здесь.",
  "settings.kyc.sumsub.noKeychain":
    "На этом компьютере нет системной связки ключей, поэтому ключи Sumsub нельзя безопасно сохранить.",
  "settings.kyc.default.title": "Способ KYC по умолчанию",
  "settings.kyc.default.hint":
    "Применяется к каждому новому клиенту. Ручной KYC и «Создать без KYC» всегда доступны в форме нового клиента.",
  "settings.kyc.default.sumsubDisabled": "Сначала подключите Sumsub",
  "settings.kyc.role.title": "Роль на этом компьютере",
  "settings.kyc.role.hint":
    "Оператор не может провести сделку, пока KYC клиента не одобрен. Комплаенс и владелец могут одобрить с письменной причиной, которая записывается в журнал KYC.",
  "settings.localUser.title": "Локальная учётная запись",
  "settings.localUser.hint":
    "Указывается оператором в новых сделках этого хранилища. Роль определяет, что вы можете одобрять.",
  "settings.localUser.setup":
    "В этом хранилище ещё нет локальной учётной записи. Добавьте её, чтобы новые сделки указывали вас оператором.",
  "settings.localUser.saved": "Учётная запись сохранена",

  "kyc.method.sumsub.hint":
    "Создать клиента и ссылку Sumsub, которую нужно отправить клиенту.",
  "kyc.method.manual.hint":
    "Записать проверку документа самостоятельно, в той же форме.",
  "kyc.method.skip.hint":
    "Создать только клиента. KYC можно начать позже, сделки заблокированы.",

  "kyc.err.SUMSUB_AUTH":
    "Токен отклонён. Откройте Настройки и проверьте ключи Sumsub.",
  "kyc.err.SUMSUB_LEVEL":
    "Sumsub не знает уровень «{level}». Проверьте название уровня в Настройках.",
  "kyc.err.SUMSUB_DUPLICATE": "В Sumsub уже есть заявитель для этого клиента.",
  "kyc.err.SUMSUB_NOT_FOUND": "Sumsub не нашёл этого заявителя.",
  "kyc.err.SUMSUB_RATE_LIMIT":
    "Sumsub ограничивает запросы. Повторите через минуту.",
  "kyc.err.SUMSUB_TIMEOUT": "Sumsub не ответил вовремя.",
  "kyc.err.SUMSUB_NETWORK":
    "Не удалось связаться с Sumsub. Проверьте интернет.",
  "kyc.err.SUMSUB_REJECTED": "Sumsub отклонил запрос.",
  "kyc.err.SUMSUB_ENV_MISMATCH":
    "Этот токен от другой среды. Переключите Sandbox / Production.",
  "kyc.err.SUMSUB_KEYS_MISSING":
    "Ключей Sumsub нет на этом компьютере. Замените ключи в Настройках.",
  "kyc.err.SECRETS_UNAVAILABLE":
    "Связка ключей этого компьютера недоступна, поэтому Sumsub здесь использовать нельзя.",
  "kyc.err.NOT_CONNECTED": "Sumsub не подключён.",
  "kyc.err.VALIDATION": "Заполните токен, секретный ключ и название уровня.",
  "kyc.err.generic": "Что-то пошло не так.",

  "kyc.new.type": "Кто это?",
  "kyc.new.section": "KYC",
  "kyc.new.createLink": "Создать и получить ссылку",
  "kyc.new.createManual": "Создать и сохранить KYC",
  "kyc.new.createOnly": "Создать клиента",
  "kyc.new.withoutKyc": "Создать без KYC",
  "kyc.new.useManual": "Вместо этого ручной KYC",
  "kyc.new.useSumsub": "Вместо этого ссылка Sumsub",
  "kyc.new.skipNote":
    "Создаётся только клиент. Сделки заблокированы, пока KYC не одобрен.",
  "kyc.recap.connection": "Подключение",
  "kyc.recap.level": "Уровень",
  "kyc.recap.sends": "Передаётся в Sumsub как подсказка",
  "kyc.recap.none":
    "Пока ничего — добавьте email или телефон, чтобы Sumsub заполнил их заранее",
  "kyc.recap.ttl":
    "Ссылка действует 30 минут. Новую можно выдать на странице клиента.",

  "kyc.manual.title": "Ручной KYC",
  "kyc.manual.status": "Решение",
  "kyc.manual.aml": "AML-проверка",
  "kyc.manual.docType": "Тип документа",
  "kyc.manual.docCountry": "Страна документа",
  "kyc.manual.docValidUntil": "Действителен до",
  "kyc.manual.nameOnDoc": "Имя в документе",
  "kyc.manual.dobOnDoc": "Дата рождения в документе",
  "kyc.manual.reason": "Причина",
  "kyc.manual.reasonHint": "Обязательно при отказе.",
  "kyc.manual.save": "Сохранить ручной KYC",

  "kyc.panel.title": "KYC",
  "kyc.panel.none": "Записей KYC пока нет.",
  "kyc.panel.method": "Способ",
  "kyc.panel.level": "Уровень",
  "kyc.panel.link": "Ссылка на проверку",
  "kyc.panel.copy": "Копировать ссылку",
  "kyc.panel.copied": "Ссылка скопирована",
  "kyc.panel.expires": "Истекает {when}",
  "kyc.panel.expired": "Срок ссылки истёк",
  "kyc.panel.fetch": "Обновить статус",
  "kyc.panel.newLink": "Выдать новую ссылку",
  "kyc.panel.retry": "Повторить Sumsub",
  "kyc.panel.startSumsub": "Запустить Sumsub",
  "kyc.panel.useManual": "Вместо этого вручную",
  "kyc.panel.override": "Одобрить с переопределением…",
  "kyc.panel.overridden": "одобрен (переопределён)",
  "kyc.panel.overrideReason": "Причина переопределения: {reason}",
  "kyc.panel.lastFetched": "Последнее обновление {when}",
  "kyc.panel.fetchHint":
    "На десктопе нет вебхука. Нажмите «Обновить статус», когда клиент закончит.",
  "kyc.panel.history": "История KYC",
  "kyc.panel.doc": "Документ",
  "kyc.panel.aml": "AML",
  "kyc.panel.verifiedAt": "KYC одобрен",
  "kyc.panel.fetched": "Статус обновлён из Sumsub.",
  "kyc.banner.linked":
    "Ссылка Sumsub готова. Скопируйте её и отправьте клиенту.",
  "kyc.banner.failed":
    "Клиент сохранён. Sumsub не запустился. Повторите ссылку или завершите KYC вручную.",
  "kyc.banner.manual": "Ручной KYC сохранён — {status}",

  "kyc.event.applicant.created": "Создана запись KYC",
  "kyc.event.applicant.link_issued": "Выдана ссылка",
  "kyc.event.applicant.status_changed": "Статус изменён",
  "kyc.event.applicant.fetched": "Получено из Sumsub",
  "kyc.event.applicant.manual_override": "Переопределение",
  "kyc.event.provider.fetch_requested": "Запрос в Sumsub",
  "kyc.event.provider.connected": "Sumsub подключён",
  "kyc.event.provider.disabled": "Sumsub отключён",
  "kyc.event.provider.tested": "Подключение проверено",

  "kyc.override.title": "Одобрить KYC с переопределением",
  "kyc.override.body":
    "Это одобряет {name} с этого момента. Записывается как переопределение, а не как результат Sumsub, и следующая сделка не потребует повторного одобрения.",
  "kyc.override.reasonCode": "Тип причины",
  "kyc.override.reason": "Почему этот человек одобрен?",
  "kyc.override.confirm": "Одобрить с переопределением",
  "kyc.override.forbidden":
    "Переопределять может только комплаенс или владелец. Роль на этом компьютере — оператор.",

  "kyc.gate.locked":
    "KYC не одобрен ({status}). Сделку с этим клиентом пока провести нельзя.",
  "kyc.gate.operator":
    "Попросите комплаенс одобрить клиента или завершите KYC на его странице.",
  "kyc.gate.override": "Переопределить KYC для сделки",
  "kyc.gate.openUser": "Открыть клиента",

  "subjects.filter.kyc": "KYC",
  "subjects.filter.kycAll": "Любой KYC",

  "help.kycTour": "Тур по KYC и Sumsub",
  "help.kycGuides": "Руководства по KYC",
  "help.kycGuides.hint":
    "Полные руководства со схемами открываются на сайте Open Dram, на вашем языке.",
  "help.guide.kyc-overview": "KYC в Open Dram",
  "help.guide.sumsub-byok": "Подключение Sumsub со своими ключами",
  "help.guide.kyc-new-user": "Создание клиента с KYC",
  "help.guide.kyc-booking-gate": "Сделки и переопределение KYC",
  "help.guide.kyc-reference": "Справочник данных KYC",

  "tour.kyc.title": "KYC у каждого клиента",
  "tour.kyc.body":
    "У каждого клиента есть отметка KYC. Сделку нельзя провести, пока там не написано «Одобрен». Помощь → Тур по KYC и Sumsub показывает весь процесс.",
  "tourKyc.step1.title": "Подключите Sumsub один раз",
  "tourKyc.step1.body":
    "Вставьте свой app token Sumsub, секретный ключ и название уровня. Open Dram проверит их и сохранит в связке ключей этого компьютера.",
  "tourKyc.step2.title": "Выберите способ по умолчанию",
  "tourKyc.step2.body":
    "Ссылка Sumsub, ручной KYC или без KYC. Форма нового клиента применяет его сама — выбирать способ каждый раз не нужно.",
  "tourKyc.step3.title": "Кто работает за этим компьютером",
  "tourKyc.step3.body":
    "Оператор не может провести сделку, пока KYC не одобрен. Комплаенс и владелец могут одобрить с письменной причиной.",
  "tourKyc.step4.title": "Новый клиент: сначала человек или компания",
  "tourKyc.step4.body":
    "Выберите тип, заполните данные и нажмите «Создать». Если по умолчанию Sumsub, ссылка будет готова на странице клиента.",
  "tourKyc.step5.title": "Всегда два запасных пути",
  "tourKyc.step5.body":
    "«Создать без KYC» сохраняет только клиента. «Вместо этого ручной KYC» открывает ручные поля в той же форме.",
  "tourKyc.step6.title": "Панель KYC клиента",
  "tourKyc.step6.body":
    "Отметка меняется: ссылка отправлена → ожидает → одобрен, нужны документы или отказ. Скопируйте ссылку, обновите статус или завершите вручную.",
  "tourKyc.step7.title": "Сделка заблокирована до одобрения",
  "tourKyc.step7.body":
    "Оператор видит замок. Комплаенс может переопределить с причиной: сначала записывается событие KYC, затем сделка.",
  "tourKyc.step8.title": "Прочитайте полное руководство",
  "tourKyc.step8.body":
    "Все шаги, случаи ошибок и схемы — в руководствах по KYC на сайте.",
  "tourKyc.openGuide": "Открыть полное руководство",
};
