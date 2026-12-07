"use client"

import { useCallback, useEffect, useState } from "react"
import { Globe, Loader2, MessageSquareText } from "lucide-react"

import { Card } from "@/components/ui/card"
import { listClientSiteTickets, type SiteTicket } from "@/src/api/site-integration.api"
import { SiteTicketDialog, SiteTicketStatusBadge, formatTicketTime } from "./site-ticket-dialog"

// Вкладка «Обращения» в карточке клиента: обращения из личного кабинета сайта.
export function ClientSiteTickets({ clientId }: { clientId: number }) {
  const [tickets, setTickets] = useState<SiteTicket[]>([])
  const [linked, setLinked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [openId, setOpenId] = useState<number | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await listClientSiteTickets(clientId)
      setTickets(res.data ?? [])
      setLinked(Boolean(res.site_linked))
      setError("")
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || "Не удалось загрузить обращения")
    } finally {
      setLoading(false)
    }
  }, [clientId])

  useEffect(() => { load() }, [load])

  if (loading) {
    return (
      <div className="flex justify-center py-12 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    )
  }
  if (error) return <p className="py-8 text-center text-sm text-destructive">{error}</p>

  return (
    <div className="space-y-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Globe className="h-3.5 w-3.5" />
        {linked
          ? "Клиент связан с личным кабинетом на сайте kubvisa.kz: видит этапы своих сделок и ответы на обращения."
          : "Клиент пока не связан с личным кабинетом на сайте kubvisa.kz."}
      </p>
      {tickets.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground">
          <MessageSquareText className="mx-auto mb-3 h-10 w-10 opacity-40" />
          <p className="text-sm">Обращений с сайта нет</p>
        </div>
      ) : (
        tickets.map((t) => (
          <Card
            key={t.ticket_id}
            className="cursor-pointer p-4 transition-colors hover:bg-muted/40"
            onClick={() => setOpenId(t.ticket_id)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{t.subject}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{t.last_message}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <SiteTicketStatusBadge status={t.status} />
                <span className="text-[11px] text-muted-foreground">{formatTicketTime(t.last_message_at)}</span>
              </div>
            </div>
          </Card>
        ))
      )}
      <SiteTicketDialog
        ticketId={openId}
        open={openId !== null}
        onOpenChange={(o) => { if (!o) setOpenId(null) }}
        onChanged={() => load()}
        showClientLink={false}
      />
    </div>
  )
}
