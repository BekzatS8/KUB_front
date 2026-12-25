"use client"

import { Clock } from "lucide-react"
import { getOwnPendingEdit } from "@/src/api/feed.api"
import type { FeedChange, FeedSubmitResult, PendingEdit } from "@/src/models/feed.model"

/** Своя неодобренная правка записи. Ошибку не показываем: без неё форма просто
 *  откроется с текущими данными, а сервер всё равно объединит правки. */
export async function loadPendingEdit(type: string, resourceId: number | string): Promise<PendingEdit | null> {
  try {
    return await getOwnPendingEdit(type, resourceId)
  } catch {
    return null
  }
}

/** Накладывает отправленные изменения на данные формы. */
export function withPendingChanges<T extends Record<string, any>>(form: T, changes: FeedChange[]): T {
  const next: Record<string, any> = { ...form }
  for (const ch of changes) {
    if (ch.field.startsWith("legal_profile.")) {
      next.legal_profile = { ...(next.legal_profile || {}), [ch.field.slice("legal_profile.".length)]: ch.new }
    } else {
      next[ch.field] = ch.new
    }
  }
  return next as T
}

/** Сообщение сотруднику после отправки правки или запроса на удаление. */
export function submitResultText(result: FeedSubmitResult | undefined, created: string, isDelete = false): string {
  switch (result) {
    case "updated":
      return "Ваша заявка обновлена: в Ленте по-прежнему одна заявка, но с новыми данными."
    case "exists":
      return isDelete ? "Запрос на удаление уже отправлен и ждёт решения." : "Эта правка уже отправлена и ждёт подтверждения."
    case "unchanged":
      return "Вы ничего не изменили — заявка не отправлена."
    case "withdrawn":
      return "Вы вернули прежние данные — заявка снята."
    default:
      return created
  }
}

export function PendingEditNotice({ pending }: { pending: PendingEdit | null }) {
  if (!pending) return null
  const d = new Date(pending.created_at)
  const time = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
  const when = d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString("ru-RU")} ${time}`
  const labels = pending.changes.filter((c) => !c.mirror).map((c) => c.label)
  return (
    <div className="flex gap-2 rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-sm text-yellow-900">
      <Clock className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-medium">Изменения от {when} ждут подтверждения</p>
        <p className="text-xs">
          Они уже внесены в форму{labels.length ? `: ${labels.join(", ")}` : ""}. Новая правка дополнит эту же заявку.
        </p>
      </div>
    </div>
  )
}
