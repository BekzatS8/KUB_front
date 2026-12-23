// Вид раздела «Лиды» (ТЗ «Доработки Ziperion» п.1 и 3): одна и та же выборка
// для канбана и списка; сохраняется у пользователя на сервере.

export type LeadScope = "mine" | "own" | "new" | "all"

export type LeadView = {
  mode: "kanban" | "list"
  /** 0 — все доступные воронки */
  funnel_id: number
  /** пусто — по роли: менеджеру «Мои и новые», руководству и админу «Все лиды» */
  scope: LeadScope | ""
  /** лиды конкретного сотрудника; 0 — не выбран */
  owner_id: number
  /** 0 — все доступные филиалы */
  branch_id: number
  source: string
  /** этап — только в списке: на доске этапы и так колонками */
  stage_id: number
  sort_by: string
  order: "asc" | "desc"
}

export const DEFAULT_LEAD_VIEW: LeadView = {
  mode: "kanban", funnel_id: 0, scope: "", owner_id: 0, branch_id: 0, source: "", stage_id: 0, sort_by: "created_at", order: "desc",
}

// Каналы: значение — источники лида на сервере через запятую.
export const LEAD_SOURCES = [
  { value: "", label: "Все источники" },
  { value: "website", label: "Сайт", api: "website,site,web" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "instagram", label: "Instagram" },
  { value: "telegram", label: "Telegram" },
  { value: "binotel", label: "Звонки", api: "binotel,phone" },
  { value: "manual", label: "Вручную" },
] as { value: string; label: string; api?: string }[]

export const sourceApi = (value: string) => LEAD_SOURCES.find((s) => s.value === value)?.api || value

const SOURCE_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp", telegram: "Telegram", instagram: "Instagram", website: "Сайт", site: "Сайт", web: "Сайт",
  binotel: "Звонок", phone: "Звонок", manual: "Вручную",
}
export const sourceLabel = (source?: string) => SOURCE_LABELS[(source || "").toLowerCase()] || source || "—"

/** Параметры /leads и /leads/ids для текущей выборки. */
export function leadListParams(view: LeadView, scope: LeadScope, search: string, trash: boolean): Record<string, any> {
  const p: Record<string, any> = { archive: trash ? "deleted" : "active" }
  if (!trash) p.status_group = "active"
  if (search.trim()) p.q = search.trim()
  if (view.funnel_id) p.funnel_id = view.funnel_id
  if (view.branch_id) p.branch_id = view.branch_id
  if (view.source) p.source = sourceApi(view.source)
  if (view.owner_id) p.owner_id = view.owner_id
  // Корзина — вся, без области «мои/новые».
  if (!trash) {
    if (!view.owner_id) p.owner = scope
    if (view.funnel_id && view.stage_id) p.stage_id = view.stage_id
  }
  return p
}
