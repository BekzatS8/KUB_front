"use client"

// Диалоги массовых действий с лидами (21.12.2026): перенести в воронку,
// передать менеджеру, вернуть на этап.

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CustomSelect } from "@/components/ui/custom-select"
import { ComboboxSelect } from "@/components/searchable-combobox"
import { listFunnelStages } from "@/src/api/funnel-stages.api"
import { listUsers } from "@/src/api/users.api"
import type { FunnelStage } from "@/src/models/funnel-stages.model"

export type FunnelOption = { id: number; name: string }

export const workStage = (s: FunnelStage) => s.is_active !== false && !s.is_rejection && s.type !== "lost"

/** Воронка и этап: для «Перенести в воронку» и «Вернуть на этап». */
export function FunnelStageDialog({ open, title, description, funnels, fixedFunnelId, onlyWorkStages, busy, onClose, onSubmit }: {
  open: boolean
  title: string
  description?: string
  funnels: FunnelOption[]
  /** Воронка задана (вернуть на этап своей воронки) — выбираем только этап. */
  fixedFunnelId?: number
  onlyWorkStages?: boolean
  busy?: boolean
  onClose: () => void
  onSubmit: (funnelId: number, stageId: number) => void
}) {
  const [funnelId, setFunnelId] = useState("")
  const [stageId, setStageId] = useState("")
  const [stages, setStages] = useState<FunnelStage[] | null>(null)

  useEffect(() => {
    if (!open) return
    setFunnelId(fixedFunnelId ? String(fixedFunnelId) : "")
    setStageId("")
  }, [open, fixedFunnelId])

  useEffect(() => {
    setStages(null)
    setStageId("")
    if (!funnelId) return
    listFunnelStages(Number(funnelId))
      .then((list) => setStages((list || []).filter((s) => (onlyWorkStages ? workStage(s) : s.is_active !== false))))
      .catch(() => setStages([]))
  }, [funnelId, onlyWorkStages])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="space-y-3">
          {!fixedFunnelId && (
            <div className="space-y-1.5">
              <Label>Воронка</Label>
              <CustomSelect
                value={funnelId} onChange={setFunnelId} placeholder="Выберите воронку"
                options={funnels.map((f) => ({ value: String(f.id), label: f.name }))}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Этап</Label>
            <CustomSelect
              value={stageId} onChange={setStageId}
              placeholder={!funnelId ? "Сначала выберите воронку" : stages === null ? "Загрузка…" : stages.length ? "Выберите этап" : "Нет этапов"}
              options={(stages || []).map((s) => ({ value: String(s.id), label: s.name }))}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>Отмена</Button>
          <Button disabled={busy || !funnelId || !stageId} onClick={() => onSubmit(Number(funnelId), Number(stageId))}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Применить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const userName = (u: any) =>
  [u.last_name, u.first_name].filter(Boolean).join(" ").trim() || u.full_name || u.email || `#${u.id}`

/** Передать отмеченных лидов менеджеру. */
export function AssignManagerDialog({ open, count, busy, onClose, onSubmit }: {
  open: boolean
  count: number
  busy?: boolean
  onClose: () => void
  onSubmit: (userId: number) => void
}) {
  const [users, setUsers] = useState<{ value: string; label: string }[]>([])
  const [userId, setUserId] = useState("")
  useEffect(() => {
    if (!open) return
    setUserId("")
    if (users.length) return
    listUsers(1, 1000, "active")
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data ?? []
        setUsers(list
          .map((u: any) => ({ value: String(u.id), label: `${userName(u)}${u.role?.name ? ` · ${u.role.name}` : ""}` }))
          .sort((a, b) => a.label.localeCompare(b.label, "ru")))
      })
      .catch(() => setUsers([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
        <DialogHeader>
          <DialogTitle>Передать менеджеру</DialogTitle>
          <DialogDescription>Лидов: {count}. Новый ответственный получит их в работу.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label>Менеджер</Label>
          <ComboboxSelect value={userId} onChange={setUserId} options={users} placeholder="Выберите сотрудника" searchPlaceholder="Имя…" />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>Отмена</Button>
          <Button disabled={busy || !userId} onClick={() => onSubmit(Number(userId))}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Передать
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Итог массового действия одной строкой. */
export function bulkResultText(done: number, failed: { id: number; reason: string }[], what: string) {
  if (!failed.length) return `${what}: ${done}`
  const reasons = Array.from(new Set(failed.map((f) => f.reason))).join(", ")
  return `${what}: ${done}. Не получилось: ${failed.length} (${reasons}) — №${failed.slice(0, 5).map((f) => f.id).join(", №")}${failed.length > 5 ? "…" : ""}`
}
