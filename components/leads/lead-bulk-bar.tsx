"use client"

// Массовые действия с лидами — только администратор (ТЗ «Доработки Ziperion»
// п.2). Выбор не сбрасывается при переходе по страницам; «Выбрать все» берёт
// все результаты фильтра. Перед каждым действием — подтверждение с точным
// количеством лидов.

import { useState } from "react"
import { toast } from "sonner"
import { ArchiveRestore, ArrowRightLeft, Hand, Loader2, Trash2, UserPlus, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { bulk_leads, list_lead_ids, type LeadBulkAction } from "@/src/api/leads.api"
import { AssignManagerDialog, FunnelStageDialog, bulkResultText, type FunnelOption } from "@/components/leads/bulk-leads-toolbar"

const CHUNK = 100

type Confirm = { action: LeadBulkAction; title: string; text: string; button: string; done: string; danger?: boolean }

const CONFIRMS: Record<string, Confirm> = {
  reject: { action: "reject", title: "Перенести в отказ", text: "Лиды уйдут в «Отказники». Оттуда их можно восстановить.", button: "Перенести в отказ", done: "В отказниках" },
  delete: { action: "delete", title: "Удалить выбранные", text: "Лиды уйдут в «Корзину». Оттуда их можно восстановить.", button: "Удалить в корзину", done: "В корзине", danger: true },
  restore: { action: "restore", title: "Восстановить", text: "Лиды вернутся в общий список на этап «Новые», без ответственного.", button: "Восстановить", done: "Восстановлено" },
  purge: { action: "purge", title: "Удалить окончательно", text: "Лиды удалятся навсегда. Восстановить их будет нельзя.", button: "Удалить окончательно", done: "Удалено окончательно", danger: true },
  take: { action: "take", title: "Забрать себе", text: "Вы станете ответственным за эти лиды.", button: "Забрать себе", done: "Теперь ваши" },
}

export function LeadBulkBar({ kind, checked, onCheckedChange, total, params, funnels, funnelId, onDone }: {
  kind: "active" | "rejected" | "trash"
  checked: Set<number>
  onCheckedChange: (ids: Set<number>) => void
  /** сколько лидов подходит под фильтр */
  total: number
  /** фильтры списка — для «выбрать все результаты» */
  params: Record<string, any>
  funnels: FunnelOption[]
  funnelId?: number
  onDone: () => void | Promise<void>
}) {
  const [dlg, setDlg] = useState<Confirm | "stage" | "assign" | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const n = checked.size

  const selectAll = async () => {
    setBusy(true)
    try {
      onCheckedChange(new Set(await list_lead_ids(params)))
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Не удалось выбрать лиды")
    } finally {
      setBusy(false)
    }
  }

  const run = async (action: LeadBulkAction, what: string, extra: { funnel_id?: number; stage_id?: number; user_id?: number } = {}) => {
    const ids = Array.from(checked)
    if (!ids.length) return
    setBusy(true)
    setProgress(0)
    let done = 0
    const failed: { id: number; reason: string }[] = []
    try {
      for (let i = 0; i < ids.length; i += CHUNK) {
        const res = await bulk_leads(ids.slice(i, i + CHUNK), action, extra)
        done += res.done
        failed.push(...res.failed)
        setProgress(Math.min(ids.length, i + CHUNK))
      }
      const text = bulkResultText(done, failed, what)
      if (failed.length) toast.warning(text)
      else toast.success(text)
      onCheckedChange(new Set())
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.message || "Не получилось"
      toast.error(done ? `${msg}. До ошибки обработано: ${done} из ${ids.length}` : msg)
    } finally {
      setDlg(null)
      setBusy(false)
      await onDone()
    }
  }

  if (n === 0) return null
  const confirm = dlg && typeof dlg === "object" ? dlg : null
  const btn = (key: string, label: string, Icon: typeof Hand, cls = "") => (
    <Button size="sm" variant="outline" className={`h-8 ${cls}`} disabled={busy} onClick={() => setDlg(CONFIRMS[key])}>
      <Icon className="mr-1.5 h-4 w-4" />{label}
    </Button>
  )

  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-blue-50 px-4 py-2 md:px-5">
      <span className="text-sm font-medium text-slate-700">Выбрано: {n}</span>
      {n < total && (
        <button type="button" className="text-sm font-medium text-blue-700 hover:underline" disabled={busy} onClick={selectAll}>
          Выбрать все результаты ({total})
        </button>
      )}
      {kind !== "active" && btn("restore", "Восстановить", ArchiveRestore, "text-green-700")}
      {kind !== "trash" && (
        <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => setDlg("stage")}>
          <ArrowRightLeft className="mr-1.5 h-4 w-4" />Перенести на этап
        </Button>
      )}
      {kind === "active" && (
        <>
          {btn("reject", "Перенести в отказ", UserX)}
          <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => setDlg("assign")}>
            <UserPlus className="mr-1.5 h-4 w-4" />Передать менеджеру
          </Button>
          {btn("take", "Забрать себе", Hand)}
        </>
      )}
      {kind === "trash"
        ? btn("purge", "Удалить окончательно", Trash2, "text-red-600")
        : btn("delete", "Удалить выбранные", Trash2, "text-red-600")}
      {busy && (
        <span className="flex items-center gap-1.5 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />{progress > 0 && `${progress} из ${n}`}
        </span>
      )}
      <button type="button" className="ml-auto text-sm text-slate-500 hover:text-slate-800" disabled={busy} onClick={() => onCheckedChange(new Set())}>
        Снять выбор
      </button>

      <FunnelStageDialog
        open={dlg === "stage"} title="Перенести на этап" description={`Будет перенесено лидов: ${n}`}
        funnels={funnels} initialFunnelId={funnelId} submitLabel={`Перенести (${n})`} busy={busy} onClose={() => setDlg(null)}
        onSubmit={(funnel, stageId) => run("move_funnel", "Перенесено", { funnel_id: funnel, stage_id: stageId })}
      />
      <AssignManagerDialog
        open={dlg === "assign"} count={n} busy={busy} onClose={() => setDlg(null)}
        onSubmit={(userId) => run("assign", "Передано", { user_id: userId })}
      />
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && !busy && setDlg(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title} — лидов: {n}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Отмена</AlertDialogCancel>
            <AlertDialogAction
              className={confirm?.danger ? "bg-red-600 hover:bg-red-700" : ""} disabled={busy}
              onClick={(e) => { e.preventDefault(); if (confirm) run(confirm.action, confirm.done) }}
            >
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{confirm?.button} ({n})
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
