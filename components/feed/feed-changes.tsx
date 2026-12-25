"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, ArrowRight } from "lucide-react"
import { getFeedEventChanges } from "@/src/api/feed.api"
import type { FeedChange, FeedEvent } from "@/src/models/feed.model"

const EDIT_TYPES = ["pending_edit_client", "pending_edit_lead", "pending_edit_deal"]
export const isEditRequest = (type: string) => EDIT_TYPES.includes(type)

/** Версия заявки на экране: сервер откажет, если автор успел её изменить. */
export const eventRev = (event: Pick<FeedEvent, "payload">) => Number(event.payload?._rev || 0)

/** «Изменено: Телефон, Адрес прописки» для строки Ленты. */
export function changedLabels(payload: Record<string, any> | undefined): string {
  const labels = ((payload?._changes || []) as FeedChange[]).filter((c) => !c.mirror).map((c) => c.label)
  if (!labels.length) return ""
  const shown = labels.slice(0, 5).join(", ")
  return `Изменено: ${shown}${labels.length > 5 ? ` и ещё ${labels.length - 5}` : ""}`
}

/** «обновлена в 11:17» — сотрудник дополнил заявку после отправки. */
export function editedAtText(payload: Record<string, any> | undefined): string {
  if (!payload?._edited_at) return ""
  const d = new Date(payload._edited_at)
  const time = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
  return d.toDateString() === new Date().toDateString() ? `обновлена в ${time}` : `обновлена ${d.toLocaleDateString("ru-RU")} в ${time}`
}

/** Список «было → стало» в окне «Детали». */
export function FeedChanges({ event }: { event: FeedEvent }) {
  const [changes, setChanges] = useState<FeedChange[] | null>(null)
  const [error, setError] = useState("")
  const rev = eventRev(event)

  useEffect(() => {
    let alive = true
    setChanges(null)
    setError("")
    getFeedEventChanges(event.id)
      .then((list) => { if (alive) setChanges(list.filter((c) => !c.mirror)) })
      .catch((err) => { if (alive) setError(err?.message || "Не удалось загрузить изменения") })
    return () => { alive = false }
  }, [event.id, event.status, rev])

  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!changes) return <p className="text-sm text-slate-500">Загружаем изменения…</p>
  if (!changes.length) {
    return (
      <p className="rounded-lg border bg-slate-50 px-3 py-2 text-sm text-slate-600">
        {event.status === "pending"
          ? "Данные заявки совпадают с карточкой — менять нечего."
          : "Это старая заявка: список изменений для неё не сохранялся."}
      </p>
    )
  }
  const conflicts = changes.filter((c) => c.now_text !== undefined)
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-slate-700">Что изменится</p>
      {conflicts.length > 0 && (
        <div className="flex gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>После отправки заявки эти поля уже изменили: {conflicts.map((c) => c.label).join(", ")}.</p>
        </div>
      )}
      <div className="divide-y rounded-lg border text-sm">
        {changes.map((c) => (
          <div key={c.field} className="grid gap-x-3 gap-y-0.5 px-3 py-2 sm:grid-cols-[170px_1fr]">
            <span className="text-slate-500">{c.label}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2">
                <span className="break-words text-slate-500 line-through decoration-slate-300">{c.old_text || "пусто"}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="break-words font-medium text-slate-900">{c.new_text || "пусто"}</span>
              </div>
              {c.now_text !== undefined && <p className="text-xs text-orange-700">Сейчас в карточке: {c.now_text || "пусто"}</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
