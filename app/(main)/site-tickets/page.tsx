"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Globe, Loader2, MessageSquareText, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  SITE_REQUEST_KINDS, listSiteLeadRequests, listSiteTickets, type SiteLeadRequest, type SiteTicket,
} from "@/src/api/site-integration.api"
import {
  SiteTicketDialog,
  SiteTicketStatusBadge,
  formatTicketTime,
} from "@/components/site-tickets/site-ticket-dialog"

const FILTERS = [
  { value: "open", label: "Открытые" },
  { value: "new", label: "Ждут ответа" },
  { value: "in_progress", label: "В работе" },
  { value: "answered", label: "Ответ дан" },
  { value: "closed", label: "Закрытые" },
  { value: "", label: "Все" },
]

const PAGE_SIZE = 30

// Обращения с сайта kubvisa.kz: вопросы клиентов из личного кабинета
// (07.12.2026) и заявки с форм сайта (13.12.2026). Заявка создаёт лид, а
// клиент в «Клиентах» появляется только после подписания договора.
export default function SiteTicketsPage() {
  const [view, setView] = useState<"requests" | "tickets">("requests")
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold">
          <Globe className="h-5 w-5" /> Обращения с сайта
        </h1>
        <p className="text-sm text-muted-foreground">
          {view === "requests"
            ? "Заявки с форм kubvisa.kz. По каждой создан лид; клиентом человек станет после подписания договора."
            : "Вопросы клиентов из личного кабинета на kubvisa.kz. Ответ уходит клиенту в кабинет."}
        </p>
      </div>
      <div className="inline-flex rounded-lg border bg-white p-0.5">
        {([["requests", "Заявки с сайта"], ["tickets", "Вопросы из кабинета"]] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setView(key)}
            className={cn("rounded-md px-3 py-1 text-sm", view === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "requests" ? <SiteRequestsList /> : <SiteTicketsList />}
    </div>
  )
}

function SiteRequestsList() {
  const [q, setQ] = useState("")
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<SiteLeadRequest[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    const t = setTimeout(() => { setQuery(q.trim()); setPage(1) }, 350)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listSiteLeadRequests({ q: query || undefined, page, size: PAGE_SIZE })
      .then((res) => { if (!cancelled) { setRows(res.data ?? []); setTotal(res.total ?? 0); setError("") } })
      .catch((e: any) => { if (!cancelled) setError(e?.response?.data?.message || e?.message || "Не удалось загрузить заявки") })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [query, page])

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-3">
      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input className="h-9 pl-8" placeholder="Имя, телефон или лид" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {loading ? (
        <div className="flex justify-center py-16 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-destructive">{error}</p>
      ) : rows.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground">
          <MessageSquareText className="mx-auto mb-3 h-10 w-10 opacity-40" />
          <p className="text-sm">Заявок нет</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs text-slate-600">
                <th className="px-3 py-2 font-semibold">Дата</th>
                <th className="px-3 py-2 font-semibold">Имя</th>
                <th className="px-3 py-2 font-semibold">Тип</th>
                <th className="px-3 py-2 font-semibold">Страна / город</th>
                <th className="px-3 py-2 font-semibold">Филиал</th>
                <th className="px-3 py-2 font-semibold">Этап</th>
                <th className="px-3 py-2 font-semibold">Лид</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-b-0 hover:bg-slate-50/60">
                  <td className="whitespace-nowrap px-3 py-1.5 text-xs text-muted-foreground">{formatTicketTime(r.created_at)}</td>
                  <td className="px-3 py-1.5">
                    <div className="font-medium">{r.full_name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{r.phone}</div>
                  </td>
                  <td className="px-3 py-1.5 text-xs">
                    {SITE_REQUEST_KINDS[r.kind] || r.kind || "—"}
                    {r.possible_duplicate && <Badge variant="outline" className="ml-1 px-1 py-0 text-[10px] text-amber-700">возможен дубль</Badge>}
                  </td>
                  <td className="px-3 py-1.5 text-xs">{[r.country, r.city].filter(Boolean).join(", ") || "—"}</td>
                  <td className="px-3 py-1.5 text-xs">{r.branch_name || "—"}</td>
                  <td className="px-3 py-1.5 text-xs">
                    {r.status_name || "—"}
                    {r.has_deal && <Badge className="ml-1 bg-emerald-100 px-1 py-0 text-[10px] text-emerald-800">договор</Badge>}
                  </td>
                  <td className="px-3 py-1.5 text-xs">
                    {r.lead_id ? <Link href={`/leads/${r.lead_id}`} className="text-blue-600 hover:underline">#{r.lead_id}</Link> : "—"}
                    {r.client_id && r.has_deal && (
                      <> · <Link href={`/clients/${r.client_id}`} className="text-blue-600 hover:underline">клиент</Link></>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Назад</Button>
          <span className="text-sm text-muted-foreground">{page} из {pages}</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Вперёд</Button>
        </div>
      )}
    </div>
  )
}

function SiteTicketsList() {
  const [filter, setFilter] = useState("open")
  const [page, setPage] = useState(1)
  const [tickets, setTickets] = useState<SiteTicket[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [openId, setOpenId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await listSiteTickets({ status: filter || undefined, page, size: PAGE_SIZE })
      setTickets(res.data ?? [])
      setTotal(res.total ?? 0)
      setError("")
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || "Не удалось загрузить обращения")
    } finally {
      setLoading(false)
    }
  }, [filter, page])

  useEffect(() => { load() }, [load])

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.value || "all"}
            onClick={() => { setFilter(f.value); setPage(1) }}
            className={cn(
              "rounded-full border px-3 py-1 text-sm transition-colors",
              filter === f.value ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-destructive">{error}</p>
      ) : tickets.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground">
          <MessageSquareText className="mx-auto mb-3 h-10 w-10 opacity-40" />
          <p className="text-sm">Обращений нет</p>
        </div>
      ) : (
        <div className="space-y-2">
          {tickets.map((t) => (
            <Card
              key={t.ticket_id}
              className={cn(
                "cursor-pointer p-3 transition-colors hover:bg-muted/40 md:p-4",
                t.status === "new" && "border-amber-300",
              )}
              onClick={() => setOpenId(t.ticket_id)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{t.subject}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.contact_name || `Клиент №${t.contact_id}`} · № {t.site_ticket_id}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{t.last_message}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <SiteTicketStatusBadge status={t.status} />
                  <span className="text-[11px] text-muted-foreground">{formatTicketTime(t.last_message_at)}</span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Назад</Button>
          <span className="text-sm text-muted-foreground">{page} из {pages}</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Вперёд</Button>
        </div>
      )}

      <SiteTicketDialog
        ticketId={openId}
        open={openId !== null}
        onOpenChange={(o) => { if (!o) setOpenId(null) }}
        onChanged={() => {
          load()
          window.dispatchEvent(new CustomEvent("kub:site-tickets-changed"))
        }}
      />
    </div>
  )
}
