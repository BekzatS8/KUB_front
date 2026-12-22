// Доступ к разделам по роли на стороне интерфейса. Бэкенд всё равно проверяет
// права на каждом запросе; здесь — чтобы прямая ссылка на закрытый раздел
// показывала «Нет доступа», а не пустую страницу с ошибками.

// Оператор колл-центра (ТЗ «доработки CRM КУБ», п.5): только лиды, мессенджер,
// звонки, календарь и свой профиль.
// "/dashboard" — страница-развилка после входа (сразу переадресует на «Лиды»).
// "/mail" — своя почта есть у каждого сотрудника (модуль «Почта», 04.12.2026).
const OPERATOR_PREFIXES = ["/dashboard", "/leads", "/whatsapp", "/whatsapp-child", "/telephony", "/calendar", "/mail", "/profile"]

// Офис-менеджер (код роли legal, бывший «Юрист»; замечание 04.12.2026): мои
// отчёты, календарь, хранилище, задачи, чат, сотрудники, оба мессенджера,
// телефония, почта и свой профиль.
const LEGAL_PREFIXES = [
  "/dashboard", "/reports/my", "/calendar", "/drive", "/tasks", "/chat", "/employees",
  "/whatsapp", "/whatsapp-child", "/telephony", "/mail", "/profile",
]

// Разделы, открытые только перечисленным ролям.
const RESTRICTED: { prefix: string; roles: string[] }[] = [
  // Лента — только у администратора и руководства, как и пункт меню. Менеджеры
  // попадали в неё через колокольчик (замечание 08.12.2026).
  { prefix: "/feed", roles: ["system_admin", "admin", "management"] },
  // Сотрудники и зарплаты — администратор, руководство, отдел кадров (п.1),
  // офис-менеджер (04.12.2026)
  { prefix: "/employees", roles: ["system_admin", "admin", "management", "hr", "legal"] },
  // Мессенджер VISARIO — не для визового отдела и МОП (замечание 30.11.2026)
  { prefix: "/whatsapp-child", roles: ["system_admin", "admin", "management", "quality_control", "partner", "legal", "operator"] },

  // Ниже — те же роли, что видят пункт в меню: по прямой ссылке открывались
  // разделы, которых у роли в меню нет (замечание 08.12.2026).
  // Аналитика — право reports.view: админ, руководство, контроль качества.
  { prefix: "/analytics", roles: ["system_admin", "admin", "management", "quality_control"] },
  // Отчёты сотрудников — как пункт меню (сопровождению — отчёты коллег по отделу).
  { prefix: "/reports/team", roles: ["system_admin", "admin", "management", "quality_control", "visa"] },
  // Обращения с сайта — право clients.view (нет у кадров).
  { prefix: "/site-tickets", roles: ["system_admin", "admin", "management"] },
  // Пользователи — админ (в «Настройках»), руководство и отдел кадров.
  { prefix: "/users", roles: ["system_admin", "admin", "management", "hr"] },
  // Настройки, филиалы и роли — только администратор.
  { prefix: "/settings", roles: ["system_admin", "admin"] },
  { prefix: "/branches", roles: ["system_admin", "admin"] },
  { prefix: "/roles", roles: ["system_admin", "admin"] },
  // Лиды, клиенты, календарь и мессенджер — всем рабочим ролям, кроме отдела
  // кадров (у кадров этих пунктов в меню нет).
  { prefix: "/deals", roles: ["system_admin", "admin", "management", "quality_control", "sales", "visa", "partner"] },
  { prefix: "/leads", roles: ["system_admin", "admin", "management", "quality_control", "sales", "visa", "partner"] },
  { prefix: "/clients", roles: ["system_admin", "admin", "management", "quality_control", "sales", "visa", "partner"] },
  { prefix: "/calendar", roles: ["system_admin", "admin", "management", "quality_control", "sales", "visa", "partner", "legal", "hr"] },
  { prefix: "/whatsapp", roles: ["system_admin", "admin", "management", "quality_control", "sales", "visa", "partner", "legal"] },
]

// Старая страница-список лидов (/leads) — только админ и руководство (оператор
// работает в ней отдельно, см. OPERATOR_PREFIXES). Остальным — воронки; карточка
// лида /leads/:id открыта всем рабочим ролям (замечание 22.12.2026).
const LEADS_LIST_ROLES = ["system_admin", "admin", "management"]

function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + "/")
}

export function canAccessPath(roleCode: string | undefined, pathname: string): boolean {
  if (!roleCode) return true // роль ещё не загрузилась — не мигаем «Нет доступа»
  if (roleCode === "operator") {
    return OPERATOR_PREFIXES.some((p) => matches(pathname, p))
  }
  if (roleCode === "legal" && !LEGAL_PREFIXES.some((p) => matches(pathname, p))) {
    return false
  }
  if (pathname === "/leads" && !LEADS_LIST_ROLES.includes(roleCode)) return false
  for (const r of RESTRICTED) {
    if (matches(pathname, r.prefix)) return r.roles.includes(roleCode)
  }
  return true
}
