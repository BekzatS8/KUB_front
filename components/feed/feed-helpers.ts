// Подписи и подробности событий журнала Ленты (замечания 11–14.12.2026).

export interface JournalLike {
  kind: string
  entity_type?: string
  category?: string
  entity_id?: number
  title: string
  details: Record<string, any>
}

export const KIND_LABELS: Record<string, string> = {
  document_signed: "Документ подписан",
  document_approved: "Документ проверен",
  document_sent: "Документ отправлен на подпись",
  document_revoked: "Документ отозван",
  client_created: "Новый клиент",
  client_deleted: "Клиент удалён в корзину",
  client_restored: "Клиент восстановлен",
  client_purged: "Клиент удалён окончательно",
  deal_created: "Создана сделка",
  deal_deleted: "Сделка удалена в корзину",
  deal_restored: "Сделка восстановлена",
  deal_purged: "Сделка удалена окончательно",
  employee_created: "Новый сотрудник",
  employee_fired: "Сотрудник уволен",
  employee_deleted: "Сотрудник удалён",
  user_created: "Новый пользователь",
  user_deleted: "Пользователь удалён",
  user_blocked: "Доступ закрыт",
  user_unblocked: "Доступ открыт",
  user_updated: "Изменён пользователь",
}

function money(amount: any, currency: any): string {
  const n = Number(amount)
  if (!Number.isFinite(n) || n === 0) return ""
  return `${n.toLocaleString("ru-RU")} ${currency || "KZT"}`
}

export function entityLink(e: JournalLike): string | null {
  const d = e.details || {}
  switch (e.entity_type || e.category) {
    case "client":
      return e.kind === "client_purged" ? null : `/clients/${e.entity_id}`
    case "deal":
      return d.client_id && e.kind !== "deal_purged" ? `/clients/${d.client_id}` : null
    case "employee":
      return e.kind === "employee_deleted" ? null : `/employees/${e.entity_id}`
    case "document":
      if (d.employee_id) return `/employees/${d.employee_id}`
      if (d.client_id) return `/clients/${d.client_id}`
      return null
    default:
      return null
  }
}

export function detailsLine(e: JournalLike, docTitles: Record<string, string>): string[] {
  const d = e.details || {}
  const parts: string[] = []
  switch (e.entity_type || e.category) {
    case "document":
      if (d.owner) parts.push(d.employee_id ? `Сотрудник: ${d.owner}` : `Клиент: ${d.owner}`)
      if (d.signed_by && e.kind === "document_signed") parts.push(`Подписал: ${d.signed_by}`)
      if (e.kind === "document_sent" && d.sent_via) parts.push(`Через ${d.sent_via === "email" ? "почту" : "СМС"}`)
      if (d.doc_type && e.title !== d.doc_type && docTitles[d.doc_type] && docTitles[d.doc_type] !== e.title) parts.push(docTitles[d.doc_type])
      break
    case "deal": {
      const m = money(d.amount, d.currency)
      if (m) parts.push(m)
      if (d.funnel) parts.push(`Воронка: ${d.funnel}`)
      break
    }
    case "client":
      if (d.phone) parts.push(d.phone)
      break
    case "employee":
      if (d.position) parts.push(d.position)
      break
    case "user":
      if (e.kind === "user_created") {
        if (d.role) parts.push(`Роль: ${d.role}`)
        if (d.department) parts.push(`Отдел: ${d.department}`)
      }
      for (const ch of (d.changes || []) as { field: string; from?: string; to?: string }[]) {
        if (ch.field === "Пароль") parts.push("Пароль изменён")
        else parts.push(`${ch.field}: ${ch.from || "—"} → ${ch.to || "—"}`)
      }
      break
  }
  if (d.branch) parts.push(`Филиал: ${d.branch}`)
  return parts
}
