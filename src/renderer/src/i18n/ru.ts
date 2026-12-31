import { aiRu } from "./ai/ru";
import { kycRu } from "./kyc/ru";
import { opsRu } from "./ops/ru";
import { dealRu } from "./deal/ru";
import type { MessageKey } from "./en";

export const ru: Record<MessageKey, string> = {
  "firstRun.choose": "Как вы хотите работать?",
  "firstRun.teamHint":
    "Работайте с клиентами и сделками в общем журнале онлайн. Подключите Supabase или примите приглашение коллеги.",
  "firstRun.returning":
    "Уже в команде? Откройте сохранённое пространство или войдите",
  "workspace.step.team": "Команда",
  "workspace.teamHint":
    "Вы будете владельцем. Укажите свою почту и название команды. На следующем шаге подключите отдельный проект Supabase.",
  "workspace.details": "Данные для входа",
  "workspace.detailsHint":
    "С этой ссылкой можно войти на другом устройстве. В ней только адрес пространства, без вашей почты и пароля. Новым участникам нужно приглашение.",
  "workspace.recoveryHint":
    "Задайте новый пароль, чтобы восстановить доступ к пространству.",
  "workspace.connecting": "Настраиваем проект…",
  "workspace.close": "Закрыть пространство",
  "workspace.finish": "Перейти к обзору",
  "workspace.members": "Доступ к пространству",
  "workspace.invites": "Ожидают ответа",
  "workspace.activeMembers": "Участники",
  "workspace.linkOnce":
    "Скопируйте ссылку сейчас. Позже её нельзя будет посмотреть.",
  "workspace.dismissLink": "Закрыть без копирования",
  "workspace.removeHint":
    "Пользователь {email} потеряет доступ к пространству. Его записи останутся в журнале.",
  "workspace.error.MEMBER_NOT_FOUND":
    "Пользователь больше не в команде. Обновите список.",
  "workspace.error.WORKSPACE_SWITCHED":
    "Открыто другое пространство. Проверьте название команды и повторите попытку.",
  "workspace.error.IMPORT_NOT_FOUND":
    "Чтобы начать импорт заново, ещё раз выберите исходную папку.",
  "workspace.error.INVALID_IMPORT":
    "Выберите папку хранилища или резервной копии Open Dram.",
  "workspace.error.EVIDENCE_TRANSFER_FAILED":
    "Не удалось передать файл. Проверьте подключение и повторите попытку.",
  "workspace.guide.work":
    "После входа откройте «Клиенты» или «Сделки». Пока вы в сети, изменения коллег отображаются автоматически.",
  "workspace.newLink": "Создать ещё одно приглашение",
  "settings.pack.am": "Армения (AM-2026)",
  "settings.pack.euMica": "ЕС MiCA (EU-MICA-2026)",
  "settings.pack.ge": "Грузия (GE-2026)",
  "settings.pack.generic": "Общие требования",
  "settings.pack.personal": "Свои настройки",
  "subjects.transactionCount": "Сделки · {count}",
  "common.fileSizeKB": "{size} КБ",
  "common.invalidField": "Проверьте значение в этом поле.",
  "common.minimum": "Введите значение не меньше {min}.",
  "common.maximum": "Введите значение не больше {max}.",
  "workspace.leaveTitle": "Выйти из настройки без пароля?",
  "workspace.leaveHint":
    "Проект подключён. Можно выйти сейчас и продолжить позже на стартовом экране или в окне «Работа в команде».",
  "workspace.leaveSetup": "Выйти из настройки",
  "workspace.connectProject": "Подключить проект",
  "workspace.exitTitle": "Выйти из пространства?",
  "workspace.exitHint":
    "Чтобы снова войти на этом устройстве, понадобятся только почта и пароль.",
  "workspace.reconnecting": "Нет связи. Подключаемся…",
  "workspace.notesConflict":
    "Пока вы писали, запись изменилась. Ваш черновик выше. Скопируйте нужный текст, прежде чем вернуться к сохранённой версии ниже.",
  "workspace.discardNotes": "Удалить мой черновик и открыть сохранённый текст",
  "workspace.recordConflict":
    "Запись изменилась во время редактирования. Скопируйте свои изменения и откройте запись заново, чтобы увидеть последнюю версию.",
  "workspace.kycOperator":
    "Подтвердить результаты проверки может только владелец или специалист по комплаенсу.",
  "workspace.error.INVALID_STORED_RECORD":
    "Часть записей отсутствует или не читается. Попросите владельца проверить резервную копию.",
  "workspace.error.WORKSPACE_CHAIN_BROKEN":
    "Не удалось проверить историю записей. Перед внесением изменений попросите владельца проверить последнюю резервную копию.",
  "workspace.error.IMPORT_INCOMPLETE":
    "Загружены не все записи или файлы. Выберите то же хранилище, чтобы продолжить импорт.",
  "workspace.error.IMPORT_MANIFEST_MISMATCH":
    "Данные изменились во время импорта. Отмените незавершённый импорт и начните заново.",
  "workspace.error.INVALID_NAME":
    "Укажите название рабочего пространства длиной до 120 символов.",
  "workspace.error.WORKSPACE_REQUEST_FAILED":
    "Не удалось выполнить запрос. Проверьте подключение и повторите попытку.",
  "common.revision": "Версия {number}",
  "activity.changed": "Запись обновлена",
  "activity.subject.created": "Клиент добавлен",
  "activity.subject.updated": "Данные клиента обновлены",
  "activity.subject.closed": "Карточка клиента закрыта",
  "activity.subject.hard_deleted": "Клиент удалён",
  "activity.subject.file_attached": "Файл добавлен в карточку клиента",
  "activity.subject.file_removed": "Файл удалён из карточки клиента",
  "activity.wallet.created": "Кошелёк добавлен",
  "activity.wallet.updated": "Данные кошелька обновлены",
  "activity.case.created": "Кейс открыт",
  "activity.case.updated": "Кейс обновлён",
  "activity.order.created": "Заказ создан",
  "activity.order.updated": "Заказ обновлён",
  "activity.order.status_changed": "Статус заказа изменён",
  "activity.order.sourcing_linked": "Покупка связана с заказом",
  "activity.tx.posted": "Сделка зарегистрирована",
  "activity.tx.voided": "Сделка аннулирована",
  "activity.tx.adjusted": "Сделка исправлена",
  "activity.tx.draft_created": "Черновик сделки сохранён",
  "activity.tx.draft_deleted": "Черновик сделки удалён",
  "activity.tx.draft_updated": "Черновик сделки обновлён",
  "activity.tx.posted_on_broken_chain":
    "Сделка записана с предупреждением о целостности истории",
  "activity.link.subject_wallet.set": "Кошелёк привязан к клиенту",
  "activity.link.subject_wallet.removed": "Кошелёк отвязан от клиента",
  "activity.link.subject_tx.set": "Сделка связана с клиентом",
  "activity.link.subject_tx.removed": "Связь сделки с клиентом удалена",
  "activity.link.wallet_tx.set": "Сделка связана с кошельком",
  "activity.link.wallet_tx.removed": "Связь сделки с кошельком удалена",
  "activity.rate.recorded": "Курс записан",
  "activity.rate.removed": "Курс удалён",
  "activity.org.updated": "Настройки организации обновлены",
  "activity.vault.created": "Хранилище создано",
  "activity.vault.chain_broken": "Не удалось проверить историю сделок",
  "activity.kyc.chain_broken": "Не удалось проверить историю идентификации",
  "activity.kyc.default_method_set": "Основной способ идентификации изменён",
  "activity.kyt.added": "Добавлена проверка сделки",
  "activity.kyt.overridden": "Результат проверки сделки изменён",
  "activity.kyt.removed": "Проверка сделки удалена",
  "activity.kyt.sumsub_scored": "Sumsub оценил риск сделки",
  "activity.risk.assessed": "Риск оценён",
  "activity.risk_form.created": "Анкета оценки риска создана",
  "activity.risk_form.updated": "Анкета оценки риска обновлена",
  "activity.pack.changed": "Юрисдикция изменена",
  "activity.pack.customized": "Дополнительные поля обновлены",
  "activity.pack.overridden": "Настройки полей изменены",
  "activity.seed.installed": "Примеры добавлены",
  "activity.seed.removed": "Примеры удалены",
  "activity.workspace.imported":
    "Хранилище импортировано в рабочее пространство",
  "workspace.step.connect": "Подключение",
  "workspace.step.password": "Пароль",
  "workspace.step.invite": "Приглашения",
  "workspace.openProjects": "Открыть Supabase",
  "workspace.openKeys": "Открыть API-ключи",
  "workspace.tokenPrivacy":
    "Open Dram не сохраняет токен. После настройки отзовите его в Supabase.",
  "workspace.revokePat": "Теперь можно отозвать токен настройки в Supabase.",
  "workspace.upgradeHint":
    "Open Dram обновит базу данных, настройки входа и функцию рабочего пространства в этом проекте Supabase.",
  "workspace.recoverHint":
    "Укажите текущий проект Supabase и почту владельца. Open Dram обновит настройки проекта, затем вы сможете задать новый пароль.",
  "workspace.error.INVALID_SCOPED_PAT":
    "Введите персональный токен с префиксом sbp_fc. Создайте его в Supabase только для этого проекта.",
  "workspace.error.PAT_REJECTED":
    "Supabase отклонил токен доступа. Скопируйте его целиком или создайте новый для этого проекта.",
  "workspace.error.PAT_PERMISSION_DENIED":
    "Supabase запретил доступ. Проверьте, что для токена выбран нужный проект, а у токена и вашей учётной записи есть все указанные ниже права.",
  "workspace.openTokens": "Открыть токены доступа",
  "workspace.projectUrl":
    "Вставьте адрес проекта из окна «Connect» или введите ID проекта из 20 букв.",
  "workspace.error.AUTH_UNAVAILABLE":
    "Вход временно недоступен. Повторите попытку через несколько минут.",
  "workspace.error.AUTH_ADMIN_FAILED":
    "Не удалось создать ссылку. Проверьте адрес почты и настройки входа в проект.",
  "workspace.error.VAULT_NOT_FOUND":
    "Выберите папку хранилища с файлом vault.yaml.",
  "workspace.error.IMPORT_HAS_UNRESOLVED_RECORDS":
    "Некоторые файлы или связи относятся к отсутствующим записям. Проверьте исходное хранилище и повторите попытку.",
  "workspace.team": "Команда и приглашения",
  "workspace.start": "Создать команду или присоединиться",
  "workspace.createHint":
    "Для владельца. Подключите отдельный проект Supabase, задайте пароль и пригласите коллег.",
  "workspace.joinHint":
    "Вставьте ссылку для приглашения или восстановления доступа и задайте новый пароль. Аккаунт Supabase не нужен.",
  "workspace.signInHint":
    "Для участников. Введите почту и пароль от пространства.",
  "workspace.switch": "Открыть другое пространство",
  "workspace.tools": "Импорт, резервная копия и обновление",
  "workspace.importHint":
    "Импортируйте локальное хранилище до первых изменений в новом пространстве. Сохраните исходную папку как резервную копию.",
  "workspace.activeHint":
    "Команда работает в общем журнале. Пока вы в сети, изменения отображаются автоматически.",
  "workspace.connected": "{name} · {role} · Общие данные",
  "workspace.ownerEmail": "Почта владельца",
  "workspace.keyHint":
    "Скопируйте публичный ключ в Settings → API Keys. Не вводите секретный ключ (sb_secret_…).",
  "workspace.tokenHint":
    "Ограничьте токен этим проектом и укажите срок действия. Для каждого разрешения ниже выберите «Read and write».",
  "workspace.seatHint":
    "Учитывайте и себя. Каждое приглашение тоже занимает место. Лимит можно изменить позже.",
  "workspace.activate": "Задать пароль и войти",
  "workspace.activateHint":
    "Проект подключён. Задайте пароль владельца. Затем можно пригласить коллег.",
  "workspace.resume": "Завершение подключения",
  "workspace.passwordSaved":
    "Supabase сохранил пароль. Попробуйте снова открыть рабочее пространство. Повторно вводить пароль не нужно.",
  "workspace.leavePendingTitle": "Выйти до открытия рабочего пространства?",
  "workspace.leavePendingHint":
    "Пароль сохранён. Продолжить можно позже, но, возможно, придётся снова вставить токен доступа.",
  "workspace.error.PASSWORD_WEAK":
    "Supabase отклонил пароль. Выберите более надёжный пароль с учётом требований проекта.",
  "workspace.error.PASSWORD_UNCHANGED":
    "Это ваш текущий пароль. Чтобы продолжить, выберите другой.",
  "workspace.error.ACTIVATION_DENIED":
    "Рабочее пространство отклонило сеанс. Перед повторной попыткой проверьте журналы Edge Function проекта.",
  "workspace.error.ACTIVATION_FUNCTION":
    "Функция рабочего пространства отсутствует или не запустилась. Владелец проекта может развернуть её заново через Open Dram.",
  "workspace.error.WORKSPACE_INITIALIZATION_FAILED":
    "Не удалось создать журнал рабочего пространства. Оставьте это окно открытым. Владельцу нужно выбрать «Обновить настройки проекта» в последней версии Open Dram, затем повторить попытку.",
  "workspace.error.ACTIVATION_FAILED":
    "Не удалось подключиться к рабочему пространству. Если ошибка повторится, попросите владельца проверить журналы Edge Function в Supabase.",
  "workspace.newPassword": "Новый пароль для входа",
  "workspace.ready":
    "Теперь можно пригласить коллег. Если нужно перенести локальное хранилище, импортируйте его до первого изменения в журнале.",
  "workspace.access.owner":
    "Владелец управляет участниками и настройками и может создать копию всех записей.",
  "workspace.access.compliance":
    "Может проверять клиентов, оценивать риски и корректировать сделки.",
  "workspace.access.operator":
    "Может добавлять клиентов и проводить сделки после одобрения KYC.",
  "workspace.inviteHint":
    "Укажите почту и роль коллеги. Отправьте ссылку самостоятельно. Open Dram не рассылает письма.",
  "workspace.refresh": "Обновить список",
  "workspace.revoke": "Отозвать приглашение",
  "workspace.copyFailed": "Выделите и скопируйте ссылку вручную.",
  "workspace.guide.connect":
    "Владелец подключает отдельный проект Supabase и задаёт пароль. Импортируйте локальное хранилище до первых изменений.",
  "workspace.guide.invite":
    "В разделе «Команда и приглашения» укажите почту и роль коллеги. Создайте ссылку и передайте её лично.",
  "workspace.guide.join":
    "Откройте ссылку в Open Dram или выберите «Присоединиться по ссылке», вставьте её и задайте пароль.",
  "workspace.error.OWNER_NOT_FOUND": "Укажите почту действующего владельца.",
  "workspace.error.WORKSPACE_SETUP_REQUIRED":
    "Сначала настройте проект или проверьте его ID.",
  "workspace.error.MIGRATION_CHECK_FAILED":
    "Не удалось загрузить историю миграций. Проверьте ID проекта и разрешение «Migrations» у токена.",
  "workspace.error.MIGRATION_FAILED":
    "Не удалось обновить базу. Проверьте права на миграции в Supabase.",
  "workspace.error.AUTH_CONFIG_FAILED":
    "Не удалось обновить настройки входа. Проверьте оба разрешения — «Auth config» и «Project settings».",
  "workspace.error.FUNCTION_DEPLOY_FAILED":
    "Не удалось развернуть функции. Проверьте права на Edge Functions и повторите попытку.",
  "workspace.error.BOOTSTRAP_SECRET_FAILED":
    "Не удалось начать настройку. Проверьте разрешение «Edge function secrets» у токена.",
  "workspace.error.BOOTSTRAP_FAILED":
    "Настройка не завершена. Проверьте почту владельца и повторите попытку.",
  "workspace.error.SETUP_EXPIRED":
    "Запрос на настройку больше не действует. Начните заново. Каждый запрос действует до пяти минут.",
  "workspace.error.INVALID_WORKSPACE_SETTINGS":
    "Укажите название команды и хотя бы одно место.",
  "workspace.sumsubKeys":
    "Ключи Sumsub хранятся в облачном проекте команды. Подключением управляет владелец.",
  "help.ai.other": "Grok и другие инструменты",
  "workspace.provider": "Облачный провайдер",
  "workspace.neon.project": "ID проекта Neon",
  "workspace.neon.origin": "Адрес пространства Neon",
  "workspace.neon.token": "API-ключ проекта Neon",
  "workspace.neon.setupHint":
    "Используйте отдельный проект Neon. Open Dram покажет основную ветку и установит базу, закрытое хранилище и функцию входа.",
  "workspace.error.NEON_SETUP_FAILED":
    "Open Dram не удалось завершить настройку проекта Neon. Проверьте ключ проекта и повторите попытку.",
  "workspace.error.NEON_UNSUPPORTED_SCHEMA":
    "В этом пространстве Neon используется другая версия схемы данных. Установите соответствующую версию Open Dram.",
  "workspace.error.INVALID_EMAIL": "Проверьте адрес электронной почты.",
  "workspace.error.SIGN_IN_REQUIRED": "Войдите в рабочее пространство снова.",
  "workspace.error.NEON_INVALID_ORIGIN":
    "Введите адрес пространства, который передал владелец.",
  "workspace.error.NEON_STORAGE_UNAVAILABLE":
    "Объектное хранилище недоступно в этой ветке. Проверьте регион проекта и права API-ключа.",
  "workspace.error.NEON_BUCKET_NOT_PRIVATE":
    "Сделайте бакет вложений закрытым в Neon и повторите попытку.",
  "workspace.error.NEON_DATABASE_UNAVAILABLE":
    "Open Dram не удалось найти базу данных в основной ветке или подключиться к ней.",
  "workspace.error.NEON_FUNCTION_UNAVAILABLE":
    "Функция пространства не запустилась. Проверьте развёртывание в Neon и попробуйте снова.",
  "workspace.error.NEON_WORKSPACE_EXISTS":
    "В этом проекте уже есть пространство. Войдите или обновите его настройки.",
  "workspace.error.NEON_PROJECT_IN_USE":
    "Выберите отдельный проект Neon для Open Dram.",
  "workspace.error.WORKSPACE_AUTH_RATE_LIMIT":
    "Слишком много попыток входа. Повторите через несколько минут.",
  "workspace.import": "Импортировать хранилище",
  "workspace.imported": "Хранилище теперь доступно в этом пространстве.",
  "workspace.backup": "Сохранить резервную копию",
  "workspace.backedUp": "Резервная копия сохранена в {path}.",
  "workspace.cancelImport": "Отменить подготовленный импорт",
  "workspace.importCancelled": "Подготовленный импорт удалён.",
  "workspace.error.IMPORT_REQUIRES_EMPTY_WORKSPACE":
    "Импортируйте в новое пространство до внесения изменений.",
  "workspace.error.IMPORT_ALREADY_IN_PROGRESS":
    "Выберите исходное хранилище для продолжения или отмените подготовленный импорт.",
  "workspace.error.WORKSPACE_CHANGED":
    "Пространство изменилось. Обновите данные и попробуйте снова.",
  "workspace.ai.hint":
    "Выберите записи для локальной рабочей папки. ИИ может править тексты и создавать предложения. Проверьте изменения здесь перед публикацией. Храните папку как копию данных пространства.",
  "workspace.ai.group": "Тип записи",
  "workspace.ai.create": "Создать рабочую папку ({count})",
  "workspace.ai.review": "Проверить правки и предложения",
  "workspace.ai.noChanges": "Нет изменений для проверки.",
  "workspace.ai.before": "До",
  "workspace.ai.after": "После",
  "workspace.ai.apply": "Применить проверенные изменения",
  "workspace.ai.applied": "Применено изменений ({count}).",
  "workspace.error.AI_FRONTMATTER_CHANGED":
    "Поля записи изменились в рабочей папке. Восстановите их и редактируйте только текст.",
  "workspace.error.AI_FOLDER_REQUIRED":
    "Сначала создайте рабочую папку для этого пространства.",
  "workspace.archived": "Архив исходного хранилища",
  "workspace.error.INVALID_SETUP_CREDENTIALS":
    "Используйте данные доступа выбранного облачного провайдера.",
  "workspace.error.INVALID_PASSWORD": "Минимум 12 символов, максимум 72 байта.",
  "workspace.error.COMPLIANCE_REQUIRED":
    "Для этого действия требуется роль Комплаенс или Владелец.",
  "workspace.error.OWNER_REQUIRED": "Это действие доступно только владельцу.",
  "workspace.error.CHOOSE_EVIDENCE_FILE":
    "Выберите вложение через диалог выбора файлов.",
  "workspace.error.FILE_TOO_LARGE":
    "Вложения пространства могут занимать до 50 МБ.",
  "workspace.error.EVIDENCE_HASH_MISMATCH":
    "Вложение отсутствует или отличается от оригинала. Проверьте источник и повторите попытку.",
  "workspace.error.DEDICATED_PROJECT_REQUIRED":
    "Выберите отдельный проект Supabase для Open Dram.",
  "workspace.error.INVALID_PROJECT_KEY":
    "Введите ключ sb_publishable_ для этого проекта. Сверьте адрес и ключ в окне «Connect» в Supabase.",
  "workspace.error.NOT_FOUND":
    "Open Dram не настроен в этом проекте Supabase. Проверьте проект или попросите владельца завершить настройку.",
  "workspace.title": "Работа в команде",
  "workspace.description":
    "Работайте с общими записями онлайн. Подключите проект Supabase или присоединитесь к команде по ссылке. Локальные записи попадут в общее пространство только при импорте.",
  "workspace.setupHint":
    "Используйте отдельный проект Supabase. Open Dram настроит базу, развернёт функции и отключит открытую регистрацию. Присоединиться можно будет только по приглашению.",
  "workspace.manage": "Управление пространством",
  "workspace.create": "Создать пространство",
  "workspace.join": "Присоединиться по ссылке",
  "workspace.signIn": "Войти в пространство",
  "workspace.signIn.to": "Вход в «{name}»",
  "workspace.signIn.submit": "Войти",
  "workspace.signIn.chooseHint":
    "Выберите пространство, сохранённое на этом устройстве.",
  "workspace.signIn.locateHint":
    "Это устройство ещё не знает ваше пространство. На устройстве, где вы уже вошли, откройте страницу команды и нажмите «Скопировать ссылку для входа» или попросите ссылку у коллеги. Она нужна только один раз.",
  "workspace.signIn.manualHint":
    "Введите данные проекта, в котором размещено пространство.",
  "workspace.signIn.verify": "Это пространство вашей команды?",
  "workspace.signIn.verifyHint":
    "Ваша почта и пароль будут отправлены на этот адрес. Продолжайте, только если ссылку прислал коллега, которому вы доверяете.",
  "workspace.signIn.passwordHint": "Введите почту и пароль от пространства.",
  "workspace.signIn.link": "Ссылка для входа",
  "workspace.signIn.copyLink": "Скопировать ссылку для входа",
  "workspace.signIn.badLink":
    "Это не ссылка для входа в Open Dram. Скопируйте ссылку целиком и вставьте снова.",
  "workspace.signIn.manual": "Ввести данные подключения вручную",
  "workspace.signIn.another": "Другое пространство",
  "workspace.signIn.forgotHint":
    "Введите почту для входа в рабочее пространство. Если адрес зарегистрирован, мы отправим письмо для сброса пароля.",
  "workspace.forgot": "Сброс пароля",
  "workspace.forgot.link": "Забыли пароль?",
  "workspace.forgot.submit": "Отправить письмо",
  "workspace.forgot.otherHint":
    "Письмо не пришло или почта недоступна? Попросите у владельца ссылку для восстановления. Если владелец вы, доступ можно восстановить с помощью токена Supabase.",
  "workspace.forgot.haveLink": "У меня есть ссылка для восстановления",
  "workspace.resetPassword": "Задать новый пароль",
  "workspace.resetEmail.title": "Проверьте почту",
  "workspace.resetEmail.hint":
    "Если адрес {email} зарегистрирован, мы отправили письмо для сброса пароля. В течение часа введите код из письма или откройте ссылку из него на этом компьютере.",
  "workspace.resetEmail.label": "Код или ссылка из письма",
  "workspace.resetEmail.wait": "Повторная отправка через {seconds} с",
  "workspace.resetEmail.resend": "Отправить письмо ещё раз",
  "workspace.resetEmail.resent": "Проверьте почту и откройте последнее письмо.",
  "workspace.resetMode": "Письма для сброса пароля",
  "workspace.resetMode.hint":
    "Выберите, что получают участники после «Забыли пароль?». Изменится письмо для сброса в вашем проекте Supabase.",
  "workspace.resetMode.code": "Отправлять код",
  "workspace.resetMode.code.hint":
    "Участники вводят одноразовый код в Open Dram. Нужен собственный SMTP, настроенный в проекте Supabase.",
  "workspace.resetMode.link": "Отправлять ссылку",
  "workspace.resetMode.link.hint":
    "Участники открывают ссылку на своём компьютере или вставляют её в Open Dram. Работает со встроенной почтой Supabase и возвращает стандартное письмо Supabase.",
  "workspace.resetMode.apply": "Применить",
  "workspace.resetMode.code.applied": "Теперь письма для сброса содержат код.",
  "workspace.resetMode.link.applied":
    "Теперь письма для сброса содержат ссылку.",
  "workspace.resetPassword.submit": "Сменить пароль и войти",
  "workspace.confirmPassword": "Повторите новый пароль",
  "workspace.error.PASSWORD_MISMATCH":
    "Пароли не совпадают. Попробуйте ещё раз.",
  "workspace.error.RESET_LINK_INVALID":
    "Ссылка для сброса неполная, устарела, уже использована или относится к другому запросу. Вернитесь назад и отправьте новую.",
  "workspace.error.RESET_CODE_INVALID":
    "Код неверный или устарел. Проверьте последнее письмо или запросите новое.",
  "workspace.error.RESET_ENTRY_INVALID":
    "Введите код из письма или вставьте ссылку целиком.",
  "workspace.error.RESET_CODES_NEED_SMTP":
    "Для отправки кодов нужен собственный SMTP. Настройте его в проекте Supabase и повторите попытку.",
  "workspace.error.RESET_CODES_UNAVAILABLE":
    "Supabase оставил своё стандартное письмо, поэтому включить коды в этом проекте пока нельзя. Проверьте, что собственный SMTP включён.",
  "workspace.error.RESET_EMAIL_LIMIT":
    "Слишком много запросов на сброс пароля. Повторите позже или попросите у владельца ссылку для восстановления.",
  "workspace.error.RESET_EMAIL_UNAVAILABLE":
    "Проект не смог отправить письмо. Попросите у владельца ссылку для восстановления. Чтобы письма доходили до всей команды, владелец может настроить свой SMTP в Supabase.",
  "workspace.forget": "Забыть это пространство",
  "workspace.forgetTitle": "Забыть «{name}» на этом устройстве?",
  "workspace.forgetHint":
    "С этого устройства будут удалены адрес, почта и сохранённый вход. Само пространство и его записи останутся. Чтобы снова войти здесь, понадобится ссылка для входа.",
  "workspace.signOut": "Выйти",
  "workspace.upgrade": "Обновить настройки проекта",
  "workspace.upgraded": "Проект пространства обновлён.",
  "workspace.recover": "Восстановить доступ владельца",
  "workspace.open": "Открыть",
  "workspace.link": "Ссылка приглашения или восстановления",
  "workspace.project": "Адрес или ID проекта",
  "workspace.publishableKey": "Публичный API-ключ",
  "workspace.token": "Персональный токен доступа (PAT)",
  "workspace.email": "Электронная почта",
  "workspace.name": "Название команды",
  "workspace.seats": "Лимит мест",
  "workspace.password": "Пароль",
  "workspace.failed":
    "Open Dram не смог выполнить запрос. Проверьте проект и попробуйте снова.",
  "workspace.role": "Роль",
  "workspace.role.owner": "Владелец",
  "workspace.role.compliance": "Комплаенс",
  "workspace.role.operator": "Оператор",
  "workspace.saveSeats": "Сохранить лимит",
  "workspace.reset": "Создать ссылку для восстановления",
  "workspace.remove": "Отозвать доступ",
  "workspace.pending": "Приглашение ожидает принятия",
  "workspace.invite": "Создать ссылку приглашения",
  "workspace.share": "Передайте одноразовую ссылку лично получателю {email}.",
  "workspace.error.WORKSPACE_UNREACHABLE":
    "Проект недоступен. Проверьте подключение и состояние проекта.",
  "workspace.error.LAST_OWNER":
    "Последний владелец должен сохранить доступ. Сначала назначьте другого владельца.",
  "workspace.error.SEAT_LIMIT_REACHED":
    "Свободных мест нет. Увеличьте лимит ниже или отмените неиспользованное приглашение.",
  "workspace.error.SEATS_OCCUPIED":
    "Лимит должен покрывать активных участников и ожидающие приглашения.",
  "workspace.error.INVITE_PENDING":
    "Для этого адреса уже есть приглашение. Если ссылка потеряна, сначала отмените старое приглашение.",
  "workspace.error.INVITE_INVALID":
    "Приглашение недоступно. Попросите владельца создать новую ссылку.",
  "workspace.error.MEMBER_EXISTS": "У этого адреса уже есть доступ.",
  "workspace.error.MEMBERSHIP_REQUIRED":
    "У этой учётной записи больше нет доступа к пространству.",
  "workspace.error.WORKSPACE_AUTH_FAILED":
    "Войти не удалось. Проверьте почту и пароль. Если вы открыли приглашение, попросите новую ссылку.",
  "workspace.error.WORKSPACE_EXISTS":
    "В проекте уже есть пространство. Войдите или обновите настройки.",
  "shortcuts.title": "Сочетания клавиш",
  "shortcuts.hint":
    "Нажмите на сочетание, затем нажмите Command (Mac) или Ctrl (Windows) вместе с буквой, цифрой или запятой. При необходимости добавьте Shift. Изменения сохраняются автоматически.",
  "shortcuts.newRecord": "Новая запись на текущей странице",
  "shortcuts.openVault": "Открыть хранилище",
  "shortcuts.closeVault": "Закрыть хранилище",
  "shortcuts.edit": "Изменить сочетание",
  "shortcuts.clear": "Очистить",
  "shortcuts.recording": "Нажмите клавиши…",
  "shortcuts.unassigned": "Не назначено",
  "shortcuts.saved": "Сочетание сохранено.",
  "shortcuts.saveError": "Не удалось сохранить сочетание. Повторите попытку.",
  "shortcuts.invalid":
    "Используйте Command на Mac или Ctrl на Windows с буквой, цифрой или запятой. Можно добавить Shift.",
  "shortcuts.reserved":
    "Это сочетание зарезервировано для стандартных системных действий.",
  "shortcuts.conflict": "Уже используется:",
  "shortcuts.cancelHint": "Нажмите Escape для отмены.",
  "shortcuts.platformHint": "Command на Mac · Ctrl на Windows",
  "shortcuts.reset": "Сбросить настройки",
  "desktop.createAnother": "Создать ещё после сохранения",
  "desktop.created": "Создано: {name}",

  "desktop.workspace": "Рабочее пространство",
  "desktop.details": "Данные записи",
  "desktop.expand": "Открыть полностью",
  "desktop.unsavedTitle": "Отменить несохранённые изменения?",
  "desktop.unsavedBody":
    "Изменения не сохранены. Вернитесь к редактированию или отмените их, чтобы продолжить.",
  "desktop.discard": "Отменить изменения",
  "desktop.identityDetails": "Личные и контактные данные",
  "desktop.complianceDetails": "Комплаенс и риск",
  "desktop.themeHint":
    "Выберите светлую, тёмную или системную тему. Настройка сохраняется автоматически.",
  "desktop.overviewHint": "Обзор вашего локального рабочего пространства.",
  "desktop.recordCount": "Записей: {count}",
  "desktop.allUsers": "Все клиенты",
  "app.name": "Open Dram",
  "app.offline": "Офлайн",
  "app.local": "Локальное хранилище",
  "app.signInAgain": "Войти снова",
  "app.signedInAs": "Вы вошли как {email}",
  "app.free": "Бесплатно",

  "nav.dashboard": "Обзор",
  "nav.subjects": "Клиенты",
  "nav.wallets": "Кошельки",
  "nav.transactions": "Сделки",
  "nav.cases": "Кейсы",
  "nav.exports": "Экспорт",
  "nav.settings": "Настройки",
  "nav.help": "Помощь",
  "settings.help.description":
    "Тур по продукту, руководства, модель данных, нормативные ссылки и сведения о приложении.",
  "settings.help.open": "Открыть помощь",

  "common.new": "Новый",
  "common.save": "Сохранить",
  "common.edit": "Редактировать",
  "common.cancel": "Отмена",
  "common.close": "Закрыть",
  "common.back": "Назад",
  "common.next": "Далее",
  "common.done": "Готово",
  "common.search": "Поиск",
  "common.searchPlaceholder": "Искать клиентов, кошельки, сделки…",
  "common.palette": "Палитра команд",
  "common.loading": "Загрузка…",
  "common.noResults": "Ничего не найдено.",
  "common.fix": "Исправить",
  "common.remove": "Удалить",
  "common.attach": "Привязать",
  "common.detach": "Отвязать",
  "common.reveal": "Показать в папке",
  "common.open": "Открыть",
  "common.status": "Статус",
  "common.risk": "Риск",
  "common.kind": "Тип",
  "common.created": "Создано",
  "common.updated": "Обновлено",
  "common.notes": "Заметки",
  "common.all": "Все",
  "common.optional": "необязательно",
  "common.required": "Это поле обязательно.",
  "common.copy": "Копировать",
  "common.copied": "Скопировано",
  "common.errorTitle": "Есть проблема",
  "common.retry": "Повторить",
  "common.reason": "Причина",
  "common.confirm": "Подтвердить",
  "common.yes": "Да",
  "common.no": "Нет",

  "firstRun.language": "Выберите язык",
  "firstRun.languageHint": "Его можно изменить позже в настройках.",
  "firstRun.telemetryNotice":
    "Open Dram отправляет анонимные отчёты об использовании и ошибках без ваших записей. Отключить их можно в разделе «Настройки» → «Конфиденциальность».",
  "firstRun.signIn.title": "Войдите в Open Dram",
  "firstRun.signIn.body":
    "Приложение бесплатное. Аккаунт хранит ваш план и позволит перейти на платный позже. Ваша книга остаётся в папке на этом компьютере.",
  "firstRun.signIn.button": "Войти",
  "firstRun.signUp.button": "Создать аккаунт",
  "firstRun.signIn.dev":
    "Вход разработчика (провайдер идентификации не настроен)",
  "firstRun.signIn.working": "Ожидаем окно входа…",
  "firstRun.signIn.error": "Вход не завершён: {error}",
  "firstRun.vault.title": "Работать на этом компьютере",
  "firstRun.vault.body":
    "Записи хранятся в выбранной папке на компьютере. Можно работать без интернета.",
  "firstRun.vault.create": "Создать новое хранилище",
  "firstRun.vault.open": "Открыть существующую папку",
  "firstRun.vault.recent": "Недавние",
  "firstRun.org.title": "Назовите вашу компанию",
  "firstRun.org.name": "Отображаемое имя",
  "firstRun.org.legal": "Юридическое название",
  "firstRun.org.folder": "Имя папки",
  "firstRun.org.where": "Расположение",
  "firstRun.org.choose": "Выбрать…",
  "firstRun.org.timezone": "Часовой пояс",
  "firstRun.org.jurisdiction": "Пакет юрисдикции",
  "firstRun.org.seed":
    "Установить демо-данные (3 клиента, 4 кошелька, 8 сделок, 2 черновика), чтобы тур показывал реальные экраны",
  "firstRun.org.createButton": "Создать хранилище",
  "firstRun.account.title": "Создайте локальную учётную запись",
  "firstRun.account.hint":
    "Вы будете указаны оператором в сделках, которые вносите в это хранилище.",
  "firstRun.account.firstName": "Имя",
  "firstRun.account.lastName": "Фамилия",
  "firstRun.account.role": "Роль",
  "firstRun.creating": "Создание…",

  "dashboard.title": "Обзор",
  "dashboard.subjects": "Клиенты",
  "dashboard.incompleteKyc": "Неполный KYC",
  "dashboard.txThisMonth": "Сделок в этом месяце",
  "dashboard.unlinkedWallets": "Кошельки без владельца",
  "dashboard.drafts": "Черновики",
  "dashboard.openCases": "Открытые кейсы",
  "dashboard.recent": "Недавняя активность",
  "dashboard.addTx": "Добавить сделку",
  "dashboard.newSubject": "Новый клиент",
  "dashboard.empty":
    "Пока нет активности. Добавьте первого клиента или сделку.",
  "dashboard.chainBroken":
    "Цепочка сделок нарушена на {id}. Файлы были изменены вне приложения. Проведение работает, но проверьте папку.",

  "subjects.title": "Клиенты",
  "subjects.description":
    "Ваша KYC-книга: люди и компании, которых вы обслуживаете.",
  "subjects.empty":
    "Пока нет клиентов. Добавьте первого человека или компанию.",
  "subjects.new": "Новый клиент",
  "subjects.col.name": "Имя",
  "subjects.col.kyc": "KYC",
  "subjects.col.wallets": "Кошельки",
  "subjects.col.txs": "Сделки",
  "subjects.col.files": "Файлы",
  "subjects.tab.overview": "Обзор",
  "subjects.tab.files": "KYC-файлы",
  "subjects.tab.wallets": "Кошельки",
  "subjects.tab.transactions": "Сделки",
  "subjects.tab.notes": "Заметки",
  "subjects.files.drop": "Перетащите документы сюда или",
  "subjects.files.pick": "выберите файлы",
  "subjects.files.empty": "Документы не прикреплены.",
  "subjects.files.kind": "Тип документа",
  "subjects.wallets.empty": "Кошельки не привязаны.",
  "subjects.wallets.attach": "Привязать кошелёк",
  "subjects.wallets.createInline": "Создать новый кошелёк",
  "subjects.closeSubject": "Закрыть клиента",
  "subjects.closeConfirm":
    "Закрыть этого клиента? Он останется в книге со статусом «закрыт».",
  "subjects.notesHint":
    "Свободный текст: источник средств, комментарии. ИИ-инструменты могут редактировать этот раздел.",
  "subjects.otherFields": "Прочие поля",
  "subjects.form.kind": "Тип",
  "subjects.form.displayName": "Отображаемое имя",
  "subjects.form.legalName": "Юридическое название",
  "subjects.form.firstName": "Имя",
  "subjects.form.lastName": "Фамилия",
  "subjects.form.patronymic": "Отчество (если есть)",
  "subjects.form.patronymicHint":
    "Укажите отчество, если оно есть в ваших документах.",
  "subjects.form.dob": "Дата рождения",
  "subjects.form.nationality": "Гражданство",
  "subjects.form.residency": "Резидентство",
  "subjects.form.docType": "Тип документа",
  "subjects.form.docNumber": "Номер документа",
  "subjects.form.docCountry": "Страна документа",
  "subjects.form.docExpires": "Срок документа",
  "subjects.form.email": "Эл. почта",
  "subjects.form.phone": "Телефон",
  "subjects.form.address": "Адрес",
  "subjects.form.taxId": "ИНН",
  "subjects.form.registrationNumber": "Регистрационный номер",
  "subjects.form.risk": "Риск",
  "subjects.form.kycLevel": "Уровень KYC",
  "subjects.form.kycStatus": "Статус KYC",
  "subjects.form.status": "Статус",
  "subjects.form.expiresAt": "Срок пересмотра KYC",

  "wallets.title": "Кошельки",
  "wallets.description":
    "Кошельки организации хранятся отдельно от кошельков клиентов. Кошельки клиента видны и на его странице.",
  "wallets.new": "Новый кошелёк",
  "wallets.col.address": "Адрес",
  "wallets.col.chain": "Сеть",
  "wallets.col.label": "Метка",
  "wallets.col.subjects": "Клиенты",
  "wallets.col.screening": "Скрининг",
  "wallets.unscreened": "Не проверен",
  "wallets.tab.subjects": "Клиенты",
  "wallets.subjects.empty": "Этот кошелёк пока не привязан к клиенту.",
  "wallets.subjects.attach": "Привязать клиента",
  "wallets.form.chain": "Сеть",
  "wallets.form.network": "Сеть (network)",
  "wallets.form.address": "Адрес",
  "wallets.form.addressHint":
    "Хранится как введён. Один адрес в двух сетях = два кошелька.",
  "wallets.form.label": "Метка",
  "wallets.form.addressType": "Тип адреса",
  "wallets.shared": "Общий",
  "wallets.search": "Поиск по адресу, метке или клиенту",
  "wallets.owner.organization": "Организация",
  "wallets.owner.customer": "Клиенты",
  "wallets.owner.unassigned": "Без владельца",
  "wallets.owner.organization.one": "Кошелёк организации",
  "wallets.owner.customer.one": "Кошелёк клиента",
  "wallets.owner.unassigned.one": "Владелец не указан",
  "wallets.owner.organization.hint":
    "Собственные адреса организации: казначейские, операционные и расчётные.",
  "wallets.owner.customer.hint":
    "Кошельки, принадлежащие клиентам. Каждый виден и на странице своего клиента.",
  "wallets.owner.unassigned.hint":
    "У этих кошельков пока нет владельца. Привяжите каждый к клиенту или отметьте как кошелёк организации.",
  "wallets.owner.organization.empty":
    "Кошельков организации пока нет. Добавьте адреса, которыми пользуется организация.",
  "wallets.owner.customer.empty":
    "Кошельков клиентов пока нет. Добавьте здесь или на странице клиента.",
  "wallets.owner.unassigned.empty": "У всех кошельков есть владелец.",
  "wallets.form.owner": "Чей это кошелёк?",
  "wallets.form.ownerOrganizationHint":
    "Собственный адрес организации. Он не привязывается к клиенту.",
  "wallets.form.ownerCustomerHint":
    "Адрес клиента. Он появится на странице этого клиента.",
  "wallets.form.ownerLocked":
    "Кошелёк привязан к клиенту. Чтобы сделать его кошельком организации, сначала отвяжите его.",
  "wallets.form.customer": "Клиент",
  "wallets.form.customerHint":
    "Кошелёк будет привязан к этому клиенту как к владельцу.",
  "wallets.form.customerLater": "Выбрать позже",
  "wallets.markOrganization": "Отметить как кошелёк организации",
  "tx.form.walletsOther": "Другие кошельки",
  "subjects.search": "Поиск по имени, документу, телефону или адресу кошелька",
  "tx.search": "Поиск по хешу, активу, клиенту или заметке",
  "tx.filter.from": "С",
  "tx.filter.to": "По",
  "tx.filter.clearDates": "Сбросить даты",
  "tx.form.startedAt": "Дата начала (необязательно)",
  "tx.form.endedAt": "Дата окончания (необязательно)",
  "tx.form.periodHint":
    "Заполните, если сделка заняла больше одного шага: когда началась и когда завершилась.",
  "tx.form.periodOrder": "Дата окончания не может быть раньше даты начала.",
  "tx.detail.period": "Начало → окончание",
  "update.required":
    "Этот журнал сохранён более новой версией Open Dram. Обновите приложение, чтобы открыть его.",
  "update.downloading": "Загружается обновление {version}… {percent}%",
  "update.ready": "Обновление {version} готово.",
  "update.install": "Перезапустить и установить",
  "update.failed": "Не удалось загрузить обновление автоматически.",
  "update.download": "Скачать с сайта",

  "tx.title": "Сделки",
  "tx.description":
    "Проведённые строки только добавляются и связаны хеш-цепочкой. Исправления создают новую строку.",
  "tx.empty": "Пока нет сделок. Проведите первую.",
  "tx.new": "Новая сделка",
  "tx.col.booked": "Дата",
  "tx.col.direction": "Направление",
  "tx.col.asset": "Актив",
  "tx.col.qty": "Кол-во",
  "tx.col.price": "Цена",
  "tx.col.notional": "Объём",
  "tx.col.subject": "Клиент",
  "tx.col.settlement": "Расчёт",
  "tx.col.fee": "Комиссия",
  "tx.col.wallets": "Кошельки",
  "tx.drafts": "Черновики",
  "tx.form.bookedAt": "Дата и время",
  "tx.form.direction": "Направление",
  "tx.form.kind": "Тип",
  "tx.form.asset": "Актив",
  "tx.form.qty": "Количество",
  "tx.form.price": "Цена",
  "tx.form.quoteCcy": "Валюта",
  "tx.form.notional": "Объём",
  "tx.form.notionalHint":
    "Вычисляется как количество × цена, если не задать вручную.",
  "tx.form.assetOut": "Исходящий актив",
  "tx.form.qtyOut": "Исходящее количество",
  "tx.form.fee": "Комиссия",
  "tx.form.provided": "Полученные средства",
  "tx.form.disbursed": "Выданные средства",
  "tx.form.feeBlock": "Плата за услугу",
  "tx.form.amount": "Сумма",
  "tx.form.decimals": "Знаки",
  "tx.form.rail": "Канал",
  "tx.form.railRef": "Номер канала",
  "tx.form.accountRef": "Ссылка на счёт",
  "tx.form.fxRate": "Курс",
  "tx.form.fxSource": "Источник курса",
  "tx.form.sourceOfFunds": "Источник средств",
  "tx.form.feeType": "Тип комиссии",
  "tx.form.feeSide": "Сторона комиссии",
  "tx.form.feeIncluded": "Включена в полученную сумму",
  "tx.form.vat": "НДС применяется",
  "tx.form.vatRate": "Ставка НДС (bps)",
  "tx.form.vatAmount": "Сумма НДС",
  "tx.form.feeQuote": "Id тарифа",
  "tx.form.settlement": "Расчёт",
  "tx.form.serviceType": "Тип услуги",
  "tx.form.venue": "Площадка",
  "tx.form.onChain": "В блокчейне",
  "tx.form.txRef": "Хеш или ссылка",
  "tx.form.primarySubject": "Основной клиент",
  "tx.form.primarySubjectHint": "Обязателен, кроме внутренних сделок.",
  "tx.form.counterparty": "Контрагент",
  "tx.form.fromWallet": "С кошелька",
  "tx.form.toWallet": "На кошелёк",
  "tx.form.note": "Заметка",
  "tx.form.saveDraft": "Сохранить черновик",
  "tx.form.post": "Провести",
  "tx.form.postHint":
    "Проведение проверяет, связывает клиента и кошельки и добавляет строку в хеш-цепочку.",
  "tx.form.pickSubject": "Выберите клиента…",
  "tx.form.pickWallet": "Выберите кошелёк…",
  "tx.form.none": "Нет",
  "tx.detail.void": "Отменить",
  "tx.detail.adjust": "Скорректировать",
  "tx.detail.voidTitle": "Отменить сделку?",
  "tx.detail.voidBody":
    "Добавляется сторнирующая строка. Оригинал остаётся в книге.",
  "tx.detail.adjustTitle": "Корректировка сделки",
  "tx.detail.adjustBody":
    "Исправленные значения записываются новой строкой корректировки со ссылкой на эту.",
  "tx.detail.replaced": "Заменена {id}",
  "tx.detail.replaces": "Заменяет {id}",
  "tx.detail.hash": "Хеш",
  "tx.detail.prevHash": "Предыдущий хеш",
  "tx.detail.draft": "Черновик — ещё не проведён",
  "tx.detail.deleteDraft": "Удалить черновик",
  "tx.detail.editDraft": "Редактировать черновик",
  "tx.detail.attachSubject": "Привязать клиента",
  "tx.detail.attachWallet": "Привязать кошелёк",
  "tx.status.draft": "Черновик",
  "tx.status.posted": "Проведена",
  "tx.status.void": "Отменена",
  "tx.status.adjustment": "Корректировка",

  "cases.title": "Кейсы",
  "cases.description":
    "Отклонённые KYC и сделки, не прошедшие проверку, автоматически открывают здесь кейс. Кейс можно открыть и вручную.",
  "cases.empty": "Кейсов нет. Откройте, когда что-то требует проверки.",
  "cases.new": "Новый кейс",
  "cases.form.title": "Заголовок",
  "cases.form.kind": "Тип",
  "cases.form.status": "Статус",
  "cases.form.subject": "Клиент",
  "cases.form.wallet": "Кошелёк",
  "cases.form.tx": "Сделка",
  "cases.openFor": "Открытые кейсы ({count})",
  "cases.col.title": "Заголовок",
  "cases.col.opened": "Открыт",

  "exports.title": "Экспорт",
  "exports.description":
    "Ваши XLSX, PDF и Markdown-пакеты. Ничего никуда не отправляется.",
  "exports.from": "С",
  "exports.to": "По",
  "exports.scope": "Охват",
  "exports.scope.all": "Всё хранилище",
  "exports.scope.subject": "Один клиент",
  "exports.includeSeed": "Включить демо-строки",
  "exports.xlsx": "Экспорт XLSX",
  "exports.pdf": "Экспорт PDF-сводки",
  "exports.md": "Экспорт Markdown-пакета",
  "exports.done": "Сохранено: {path}",
  "exports.rows":
    "{subjects} клиентов · {wallets} кошельков · {transactions} сделок · {links} связей",
  "exports.folder": "Открыть папку экспорта",

  "settings.title": "Настройки",
  "settings.general": "Основные",
  "settings.group.personal": "Личные",
  "settings.compliance": "Комплаенс",
  "settings.vault.short": "Хранилище",
  "settings.org": "Организация",
  "settings.org.displayName": "Отображаемое имя",
  "settings.org.legalName": "Юридическое название",
  "settings.org.locale": "Язык",
  "settings.org.timezone": "Часовой пояс",
  "settings.naming": "Названия",
  "settings.naming.subject": "Клиент",
  "settings.naming.subjects": "Клиенты",
  "settings.naming.wallet": "Кошелёк",
  "settings.naming.wallets": "Кошельки",
  "settings.naming.transaction": "Сделка",
  "settings.naming.transactions": "Сделки",
  "settings.naming.case": "Кейс",
  "settings.naming.cases": "Кейсы",
  "settings.naming.kyc": "KYC",
  "settings.naming.hint":
    "Переименуйте сущности в интерфейсе. Формат файлов не меняется.",
  "settings.jurisdiction": "Юрисдикция",
  "settings.jurisdiction.hint": "Смена пакета не переписывает историю.",
  "settings.jurisdiction.switch": "Сменить пакет",
  "settings.jurisdiction.revealPack": "Открыть config/pack.yaml",
  "settings.jurisdiction.fields": "Настройка полей",
  "settings.jurisdiction.show": "Показывать",
  "settings.jurisdiction.required": "Обязательное",
  "settings.jurisdiction.exports": "Профиль экспорта",
  "settings.jurisdiction.customize": "Настроить требования",
  "settings.jurisdiction.customizeHint":
    "Выберите, какие поля показывать и делать обязательными, и добавьте свои. Это только для пакета Custom.",
  "settings.pack.title": "Свои требования",
  "settings.pack.builtin": "Встроенные поля",
  "settings.pack.custom": "Ваши поля",
  "settings.pack.alwaysRequired": "Всегда обязательно",
  "settings.pack.addField": "Добавить поле",
  "settings.pack.remove": "Удалить",
  "settings.pack.removeHint":
    "Удаление поля не стирает уже записанные значения. Они остаются, пока вы их не измените.",
  "settings.pack.labelHy": "Название на армянском",
  "settings.pack.labelRu": "Название на русском",
  "settings.pack.labelEn": "Название на английском",
  "settings.pack.appliesTo": "Относится к",
  "settings.pack.type": "Тип",
  "settings.pack.type.string": "Текст",
  "settings.pack.type.decimal": "Число",
  "settings.pack.type.date": "Дата",
  "settings.pack.type.boolean": "Да / Нет",
  "settings.pack.type.enum": "Список",
  "settings.pack.options": "Варианты",
  "settings.pack.optionsHint": "Один вариант на строку",
  "settings.pack.advanced": "Дополнительно",
  "settings.pack.key": "Ключ",
  "settings.pack.keyHint": "Используется в файле. Только буквы и цифры.",
  "settings.pack.empty": "Дополнительных полей пока нет.",
  "settings.appearance": "Внешний вид",
  "settings.theme.system": "Как в системе",
  "settings.theme.light": "Светлая",
  "settings.theme.dark": "Тёмная",
  "settings.vault": "Расположение хранилища",
  "settings.vault.reveal": "Показать в папке",
  "settings.vault.close": "Закрыть хранилище",
  "settings.vault.switch": "Открыть другое хранилище",
  "settings.account": "Аккаунт",
  "settings.account.guest": "Гость",
  "settings.account.registered": "Зарегистрированный аккаунт",
  "settings.account.guestHint":
    "Пользуйтесь приложением без аккаунта. Чтобы создать аккаунт, настройте пространство в собственном проекте Supabase. Локальное хранилище останется на этом компьютере.",
  "settings.account.guestHintNeon":
    "Пользуйтесь приложением без аккаунта. Чтобы создать аккаунт, настройте пространство в собственном проекте Supabase или Neon. Локальное хранилище останется на этом компьютере.",
  "auth.returningUser":
    "Вы уже использовали аккаунт на этом компьютере. Войдите снова или продолжайте работать с локальным хранилищем без входа.",
  "auth.continueWithoutAccount": "Продолжить без входа",
  "settings.account.signOut": "Выйти",
  "settings.account.signOutHint":
    "Хранилище остаётся на этом компьютере. Войдите снова, чтобы использовать облачные функции.",
  "settings.encryption": "Шифрование",
  "settings.encryption.body":
    "Пароль хранилища появится в одном из следующих выпусков.",
  "settings.privacy": "Конфиденциальность",
  "settings.privacy.telemetry":
    "Отправлять анонимные отчёты об использовании и ошибках",
  "settings.privacy.hint":
    "Помогает исправлять сбои и решать, что делать дальше. Отчёты содержат версию приложения, систему, язык, какие функции использовались, коды ошибок и шаги настройки. Они никогда не содержат ваши записи, имена, адреса, суммы, пути к файлам или текст ошибок.",
  "settings.privacy.off":
    "При отключении также удаляются ещё не отправленные отчёты.",
  "settings.privacy.learnMore": "Что отправляется",

  "help.title": "Помощь",
  "help.tour": "Показать тур",
  "help.dataModel": "Модель данных",
  "help.ai": "Использование с ИИ-инструментами",
  "help.regulation": "Нормативные ссылки",
  "help.regulation.body":
    "Официальные ссылки на Закон «О криптоактивах» и регламенты ЦБ. Это приложение не отправляет данные в Центральный банк.",
  "help.about": "О приложении",
  "help.removeSeed": "Удалить демо-данные",
  "help.removeSeedConfirm":
    "Удалить демо-данные? Удаляются только строки с пометкой «демо». Ваши строки не затрагиваются.",
  "help.seedRemoved": "Демо-данные удалены.",
  "help.installSeed": "Установить демо-данные",
  "help.ai.body1":
    "Приложение заблокировано. Не направляйте агента на установленное приложение.",
  "help.ai.body2":
    "Направьте агента на папку хранилища. AGENTS.md, CLAUDE.md и локальный навык подхватываются в Claude Code, Codex, Cursor, Copilot, Gemini CLI и Grok.",
  "help.ai.allowed":
    "Разрешено: создавать и обновлять описание клиента (Markdown), предлагать новые записи файлом в proposals/.",
  "help.ai.forbidden":
    "Запрещено: менять hash / prevHash, удалять audit/, править .index/, править установку приложения.",
  "help.ai.openHelp": "Открыть HELP/USING-WITH-AI.md",
  "help.ai.openSkill": "Открыть навык",
  "help.ai.applyProposal": "Применить",
  "help.ai.dismissProposal": "Отклонить",
  "help.ai.proposals": "Ожидающие предложения",
  "help.ai.proposalsEmpty": "Папка proposals/ пуста.",
  "help.ai.proposalsHint":
    "Агент пишет JSON-файл в proposals/. Примените его здесь — файл переносится в proposals/applied/.",
  "help.ai.applied": "Предложение применено.",
  "help.ai.dismissed": "Предложение отклонено.",
  "help.ai.invalidProposal": "Некорректное предложение",
  "help.about.engine": "Движок",
  "help.about.schema": "Формат хранилища",
  "help.about.electron": "Electron",
  "help.about.app": "Версия приложения",
  "help.about.update": "Проверить обновления",
  "help.about.updateReady":
    "Обновление {version} готово — перезапустите для установки",
  "help.about.updateNone": "У вас последняя версия.",

  "auth.expired":
    "Сессия завершилась. Хранилище продолжает работать; войдите снова для облачных функций.",
  "auth.offline":
    "Офлайн. Хранилище продолжает работать; облачные функции вернутся при подключении.",

  "comingSoon.title": "Скоро",
  "comingSoon.body":
    "Облачные планы, места и проверки уже в пути. Всё, что вы используете сегодня, остаётся бесплатным.",
  "comingSoon.notify": "Сообщить, когда будет готово",

  "attach.title": "Привязать",
  "attach.subjectToWallet": "Привязать клиента к этому кошельку",
  "attach.walletToSubject": "Привязать кошелёк к этому клиенту",
  "attach.subjectToTx": "Привязать клиента к этой сделке",
  "attach.walletToTx": "Привязать кошелёк к этой сделке",
  "attach.role": "Роль",
  "attach.side": "Сторона",
  "attach.search": "Введите для поиска…",

  "palette.goto": "Перейти",
  "palette.actions": "Действия",
  "palette.recent": "Результаты",

  "tour.step1.title": "Текущий журнал",
  "tour.step1.body":
    "Здесь видно, какой журнал открыт. Нажмите на название, чтобы сменить хранилище.",
  "tour.step2.title": "Клиенты",
  "tour.step2.body": "Ваша KYC-книга: люди и компании.",
  "tour.step3.title": "Демо-клиент",
  "tour.step3.body": "Файлы и кошельки — во вкладках клиента.",
  "tour.step4.title": "Привяжите второй кошелёк",
  "tour.step4.body": "Один человек может контролировать много адресов.",
  "tour.step5.title": "Сделки",
  "tour.step5.body": "Отфильтруйте книгу по этому человеку.",
  "tour.step6.title": "Одна сделка",
  "tour.step6.body": "Клиент и кошельки от/на, в хеш-цепочке после проведения.",
  "tour.step7.title": "Экспорт",
  "tour.step7.body": "XLSX, PDF и Markdown-пакеты в exports/.",
  "tour.step8.title": "С ИИ-инструментами",
  "tour.step8.body":
    "Как Claude, Codex или Grok могут читать и предлагать правки файлов хранилища.",
  "tour.step9.title": "Работайте вместе",
  "tour.step9.body":
    "Подключите Supabase или откройте приглашение коллеги. Здесь же владелец приглашает участников и управляет доступом.",
  "tour.next": "Далее",
  "tour.prev": "Назад",
  "tour.done": "Готово",
  "tour.progress": "{current} из {total}",

  "auth.err.NOT_CONFIGURED": "В этой сборке вход не настроен.",
  "auth.err.REFRESH_EXPIRED": "Срок входа истёк. Войдите снова.",
  "auth.err.STATE_MISMATCH": "Не удалось подтвердить вход. Попробуйте ещё раз.",

  "dialog.pickCreate": "Выберите, где создать хранилище",
  "dialog.pickOpen": "Открыть папку хранилища",
  "dialog.createHere": "Создать здесь",
  "dialog.attach": "Прикрепить документы",

  "help.regulation.law": "Закон о криптоактивах (ЗО-159-Н) — arlis.am",
  "help.regulation.amendments":
    "Поправки ЗО-515-Н (переходный перечень) — arlis.am",
  "help.regulation.package": "Пакет ЦБ: положения 7/01, 7/02, 7/04, 7/05",
  "help.regulation.r701": "Положение 7/01 — регистрация и лицензирование CASP",
  "help.regulation.r702": "Положение 7/02 — минимальный совокупный капитал",
  "help.regulation.decision12":
    "Решение совета 12-Н — учёт сделок (переходный период)",
  "help.regulation.statement": "Заявление ЦБ о переходном периоде",
  "help.regulation.aml": "Закон о ПОД/ФТ (PDF на английском)",
  "help.ai.claudeHint": "# сначала прочитайте AGENTS.md",
  "help.ai.grokOpen": "Откройте папку хранилища как рабочую область.",
  "help.ai.grokAvoid": "Не открывайте папку установки приложения.",
  "help.dataModel.hint":
    "Ключи на диске остаются стабильными (например, taxId). Меняются только подписи, видимость и обязательность. Поля неизвестной страны живут в extras.",
  "help.about.api": "API",
  "help.about.node": "Node",
  "help.about.chrome": "Chrome",
  "help.about.dev": "dev",

  "tx.form.vatShort": "НДС",
  "tx.form.noteSourcing": "Ликвидность по заказу клиента №{no}",
  "tx.form.noteDelivery": "Поставка по заказу клиента №{no}",

  "engine.crashed":
    "Движок перезапустился. Если повторяется, закройте и откройте хранилище снова.",
  "desktop.back": "Назад",
  "desktop.forward": "Вперёд",
  "switcher.label": "Сменить хранилище или пространство",
  "switcher.local": "На этом компьютере",
  "switcher.vaults": "Хранилища на этом компьютере",
  "switcher.workspaces": "Командные пространства",
  "switcher.openFolder": "Открыть папку хранилища…",
  "switcher.start": "Все хранилища и пространства",
  "firstRun.recentWorkspace": "Командное пространство",
  "setup.resume.title": "Завершите настройку «{name}»",
  "setup.resume.connect":
    "Данные команды и проект сохранены. Чтобы продолжить, вставьте токен доступа Supabase.",
  "setup.resume.activate":
    "Проект подключён. Задайте пароль владельца, чтобы открыть пространство.",
  "setup.resume.continue": "Продолжить настройку",
  "setup.resume.discard": "Отменить",
  "workspace.resumeExpired":
    "Ссылка активации истекла или уже использована. Вставьте токен доступа ещё раз, чтобы получить новую. Данные команды и проекта сохранены.",
  "vault.delete.action": "Удалить хранилище…",
  "vault.delete.title": "Удалить «{name}»?",
  "vault.delete.body":
    "Папка хранилища будет перемещена в Корзину. Её можно восстановить оттуда, пока Корзина не очищена.",
  "vault.delete.bodyUpload":
    "Сначала Open Dram загрузит это хранилище в командное пространство «{workspace}», затем переместит папку в Корзину. Если загрузка не завершится, ничего не удалится.",
  "vault.delete.bodyArchived":
    "Это хранилище уже загрузили в командное пространство, поэтому изменения с тех пор загрузить нельзя. Папка будет перемещена в Корзину, откуда её можно восстановить.",
  "vault.delete.open":
    "Это хранилище сейчас открыто. Сначала оно будет закрыто.",
  "vault.delete.confirm": "Удалить хранилище",
  "vault.delete.confirmUpload": "Загрузить и удалить",
  "vault.delete.uploading": "Загрузка…",
  "vault.delete.deleting": "Удаление…",
  "vault.delete.done": "«{name}» перемещено в Корзину.",
  "vault.delete.doneUpload":
    "«{name}» загружено в {workspace} и перемещено в Корзину.",
  "vault.delete.blocked":
    "В «{name}» есть изменения, которые командное пространство не может принять: у команды уже есть более новые записи. Ничего не удалено. Сделайте резервную копию папки или оставьте её.",
  "vault.delete.signIn":
    "Сначала войдите в «{workspace}» на этом компьютере, чтобы загрузить хранилище. Ничего не удалено.",
  ...kycRu,
  ...opsRu,
  ...dealRu,
  ...aiRu,
  "deeplink.opened": "Хранилище открыто по ссылке.",
};
