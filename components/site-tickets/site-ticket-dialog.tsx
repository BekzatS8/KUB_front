"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Loader2, Send, User } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { CustomSelect } from "@/components/ui/custom-select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import {
  SITE_TICKET_STATUS_LABELS,
  getSiteTicket,
  replySiteTicket,
  setSiteTicketStatus,
  type SiteTicket,
  type SiteTicketStatus,
} from "@/src/api/site-integration.api"

export const SITE_TICKET_STATUS_CLASS: Record<SiteTicketStatus, string> = {
  new: "bg-amber-100 text-amber-800",
  in_progress: "bg-sky-100 text-sky-800",
  answered: "bg-emerald-100 text-emerald-800",
  closed: "bg-slate-100 text-slate-600",
}

export function SiteTicketStatusBadge({ status }: { status: SiteTicketStatus }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", SITE_TICKET_STATUS_CLASS[status])}>
      {SITE_TICKET_STATUS_LABELS[status] ?? status}
    </span>
  )
}

export function formatTicketTime(iso?: string): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

const STATUS_OPTIONS = (Object.keys(SITE_TICKET_STATUS_LABELS) as SiteTicketStatus[]).map((s) => ({
  value: s,
  label: SITE_TICKET_STATUS_LABELS[s],
}))

function errorText(err: any, fallback: string) {
  return err?.response?.data?.message || err?.message || fallback
}

// Переписка по обращению клиента с сайта: история, ответ, смена статуса.
export function SiteTicketDialog({
  ticketId,
  open,
  onOpenChange,
  onChanged,
  showClientLink = true,
}: {
  ticketId: number | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged?: (ticket: SiteTicket) => void
  showClientLink?: boolean
}) {
  const [ticket, setTicket] = useState<SiteTicket | null>(null)
  const [loading, setLoading] = useState(false)
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open || !ticketId) return
    let cancelled = false
    setLoading(true)
    setText("")
    getSiteTicket(ticketId)
      .then((t) => { if (!cancelled) setTicket(t) })
      .catch((e) => toast.error(errorText(e, "Не удалось открыть обращение")))
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [open, ticketId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" })
  }, [ticket?.messages?.length])

  const apply = (t: SiteTicket) => {
    setTicket(t)
    onChanged?.(t)
  }

  const send = async (status?: SiteTicketStatus) => {
    if (!ticket || !text.trim()) return
    setSending(true)
    try {
      apply(await replySiteTicket(ticket.ticket_id, text.trim(), status))
      setText("")
      toast.success("Ответ отправлен — клиент увидит его в личном кабинете")
    } catch (e) {
      toast.error(errorText(e, "Не удалось отправить ответ"))
    } finally {
      setSending(false)
    }
  }

  const changeStatus = async (status: string) => {
    if (!ticket || status === ticket.status) return
    try {
      apply(await setSiteTicketStatus(ticket.ticket_id, status as SiteTicketStatus))
    } catch (e) {
      toast.error(errorText(e, "Не удалось изменить статус"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100vw-2rem)] max-w-2xl flex-col gap-3">
        <DialogHeader>
          <DialogTitle className="pr-6 text-base">{ticket?.subject || "Обращение с сайта"}</DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {ticket && (
                <>
                  <span>№ {ticket.site_ticket_id}</span>
                  {showClientLink && (
                    <Link href={`/clients/${ticket.contact_id}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                      <User className="h-3 w-3" />
                      {ticket.contact_name || `Клиент №${ticket.contact_id}`}
                    </Link>
                  )}
                  <span>создано {formatTicketTime(ticket.created_at)}</span>
                </>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>

        {loading || !ticket ? (
          <div className="flex justify-center py-10 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Статус</span>
              <CustomSelect
                value={ticket.status}
                onChange={changeStatus}
                options={STATUS_OPTIONS}
                className="w-40"
              />
            </div>

            <div className="min-h-[160px] flex-1 space-y-2 overflow-y-auto rounded-md border bg-muted/30 p-3">
              {(ticket.messages ?? []).map((m) => (
                <div key={m.id} className={cn("flex", m.author === "staff" ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-lg px-3 py-2 text-sm shadow-sm",
                      m.author === "staff" ? "bg-primary text-primary-foreground" : "bg-background",
                    )}
                  >
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                    <p className={cn("mt-1 text-[11px]", m.author === "staff" ? "text-primary-foreground/70" : "text-muted-foreground")}>
                      {m.author === "staff" ? (m.author_name || "Сотрудник") : "Клиент"} · {formatTicketTime(m.created_at)}
                    </p>
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            <div className="space-y-2">
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Ответ клиенту — он увидит его в личном кабинете на сайте"
                rows={3}
                maxLength={10000}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send()
                }}
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" size="sm" disabled={sending || !text.trim()} onClick={() => send("closed")}>
                  Ответить и закрыть
                </Button>
                <Button size="sm" disabled={sending || !text.trim()} onClick={() => send()}>
                  {sending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
                  Ответить
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
