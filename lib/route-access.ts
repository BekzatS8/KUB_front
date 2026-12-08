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
]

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
  for (const r of RESTRICTED) {
    if (matches(pathname, r.prefix)) return r.roles.includes(roleCode)
  }
  return true
}
