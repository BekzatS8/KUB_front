"use client"

// Журнал событий Ленты (замечания 11.12.2026): что произошло в CRM —
// подписанные и проверенные документы, новые и удалённые клиенты, сделки,
// сотрудники, пользователи (создан, удалён, доступ закрыт, сменили роль,
// отдел, филиал). Переписка, звонки, задачи и лиды сюда не попадают.

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Briefcase, FileCheck2, FileText, Loader2, RefreshCw, Search, UserCog, UserRound, Users,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { listActivity, type ActivityEvent, type ActivityGroup } from "@/src/api/feed.api"
import { listDocumentTypes } from "@/src/api/documents.api"

const PAGE_SIZE = 50

const GROUPS: { value: ActivityGroup; label: string }[] = [
  { value: "", label: "Все события" },
  { value: "document", label: "Документы" },
  { value: "client", label: "Клиенты" },
  { value: "deal", label: "Сделки" },
  { value: "employee", label: "Сотрудники" },
  { value: "user", label: "Пользователи" },
]

const KIND_LABELS: Record<string, string> = {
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

function kindTone(kind: string): string {
  if (kind.endsWith("_signed") || kind.endsWith("_approved") || kind.endsWith("_created") || kind.endsWith("_unblocked") || kind.endsWith("_restored"))
    return "bg-green-100 text-green-700"
  if (kind.endsWith("_deleted") || kind.endsWith("_purged") || kind.endsWith("_blocked") || kind.endsWith("_revoked") || kind.endsWith("_fired"))
    return "bg-red-100 text-red-700"
  return "bg-blue-100 text-blue-700"
}

function EntityIcon({ type }: { type: string }) {
  const cls = "h-4 w-4"
  switch (type) {
    case "document": return <FileCheck2 className={cls} />
    case "client": return <UserRound className={cls} />
    case "deal": return <Briefcase className={cls} />
    case "employee": return <Users className={cls} />
    case "user": return <UserCog className={cls} />
    default: return <FileText className={cls} />
  }
}

function money(amount: any, currency: any): string {
  const n = Number(amount)
  if (!Number.isFinite(n) || n === 0) return ""
  return `${n.toLocaleString("ru-RU")} ${currency || "KZT"}`
}

function entityLink(e: ActivityEvent): string | null {
  const d = e.details || {}
  switch (e.entity_type) {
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

function detailsLine(e: ActivityEvent, docTitles: Record<string, string>): string[] {
  const d = e.details || {}
  const parts: string[] = []
  switch (e.entity_type) {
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

function dayLabel(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const y = new Date(); y.setDate(today.getDate() - 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  if (same(d, today)) return "Сегодня"
  if (same(d, y)) return "Вчера"
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })
}

export function ActivityLog() {
  const [group, setGroup] = useState<ActivityGroup>("")
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<ActivityEvent[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState("")
  const [docTitles, setDocTitles] = useState<Record<string, string>>({})

  useEffect(() => {
    listDocumentTypes()
      .then((list) => {
        const map: Record<string, string> = {}
        for (const t of list || []) if (t.doc_type && t.title_ru) map[t.doc_type] = t.title_ru
        setDocTitles(map)
      })
      .catch(() => {})
  }, [])

  // Поиск — с небольшой задержкой, чтобы не дёргать сервер на каждую букву.
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 350)
    return () => clearTimeout(t)
  }, [query])

  const load = useCallback(async (nextPage: number) => {
    nextPage === 1 ? setLoading(true) : setLoadingMore(true)
    setError("")
    try {
      const res = await listActivity({ group, q: search || undefined, page: nextPage, size: PAGE_SIZE })
      setItems((prev) => (nextPage === 1 ? res.data || [] : [...prev, ...(res.data || [])]))
      setTotal(res.total || 0)
      setPage(nextPage)
    } catch (err: any) {
      setError(err?.response?.data?.message || "Не удалось загрузить журнал событий")
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [group, search])

  useEffect(() => { load(1) }, [load])

  const days = useMemo(() => {
    const out: { label: string; items: ActivityEvent[] }[] = []
    for (const it of items) {
      const label = dayLabel(it.created_at)
      if (!out.length || out[out.length - 1].label !== label) out.push({ label, items: [] })
      out[out.length - 1].items.push(it)
    }
    return out
  }, [items])

  const titleOf = (e: ActivityEvent) =>
    e.entity_type === "document" && docTitles[e.title] ? docTitles[e.title] : e.title

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex flex-wrap gap-1.5">
          {GROUPS.map((g) => (
            <button
              key={g.value || "all"}
              type="button"
              onClick={() => setGroup(g.value)}
              className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                group === g.value ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 lg:ml-auto">
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Клиент, сотрудник, документ…"
              className="pl-8 h-9"
            />
          </div>
          <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={() => load(1)} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
        </div>
      ) : error ? (
        <Card className="border-dashed"><CardContent className="py-10 text-center text-sm text-red-600">{error}</CardContent></Card>
      ) : !items.length ? (
        <Card className="border-dashed">
          <CardContent className="py-14 text-center">
            <FileText className="h-10 w-10 text-slate-200 mx-auto mb-3" />
            <p className="text-slate-500 font-medium">Событий пока нет</p>
            <p className="text-slate-400 text-sm mt-1">Здесь появятся подписанные документы, новые клиенты, сделки, сотрудники и изменения пользователей</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          <p className="text-xs text-slate-500">Всего событий: {total}</p>
          {days.map((day) => (
            <section key={day.label}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{day.label}</h3>
              <Card>
                <CardContent className="p-0 divide-y">
                  {day.items.map((e) => {
                    const href = entityLink(e)
                    const lines = detailsLine(e, docTitles)
                    return (
                      <div key={e.id} className="flex items-start gap-3 px-4 py-2.5">
                        <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${kindTone(e.kind)}`}>
                          <EntityIcon type={e.entity_type} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="text-sm font-semibold text-slate-900">{KIND_LABELS[e.kind] || e.kind}</span>
                            {href ? (
                              <Link href={href} className="text-sm text-blue-700 hover:underline truncate">{titleOf(e)}</Link>
                            ) : (
                              <span className="text-sm text-slate-700 truncate">{titleOf(e)}</span>
                            )}
                          </div>
                          {lines.length > 0 && (
                            <p className="mt-0.5 text-xs text-slate-500">{lines.join(" · ")}</p>
                          )}
                        </div>
                        <div className="shrink-0 text-right text-xs text-slate-500">
                          <div>{new Date(e.created_at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</div>
                          <div className="max-w-[180px] truncate">
                            {e.actor_name || (e.kind === "document_signed" ? "клиент / сотрудник" : "система")}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>
            </section>
          ))}
          {items.length < total && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => load(page + 1)} disabled={loadingMore}>
                {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Показать ещё ({total - items.length})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
