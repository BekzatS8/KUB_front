"use client"

import { useCallback, useEffect, useState } from "react"
import { Globe, Loader2, MessageSquareText } from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { listSiteTickets, type SiteTicket } from "@/src/api/site-integration.api"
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

// Обращения клиентов из личного кабинета сайта kubvisa.kz (07.12.2026).
export default function SiteTicketsPage() {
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
    <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold">
          <Globe className="h-5 w-5" /> Обращения с сайта
        </h1>
        <p className="text-sm text-muted-foreground">
          Вопросы клиентов из личного кабинета на kubvisa.kz. Ответ уходит клиенту в кабинет.
        </p>
      </div>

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
