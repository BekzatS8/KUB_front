"use client"

// Список лидов для админа (замечания 21.12.2026): отметить лиды по одному,
// несколько или все и перенести в другую воронку, удалить, забрать себе или
// передать менеджеру. Корзина — восстановить, удалить навсегда, очистить.

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  ArchiveRestore, ArrowRightLeft, ChevronLeft, ChevronRight, Hand, List, Loader2, RefreshCw, Search, Trash2, UserPlus,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { CustomSelect } from "@/components/ui/custom-select"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { cn } from "@/lib/utils"
import { bulk_leads, empty_leads_trash, list_leads, type LeadBulkAction } from "@/src/api/leads.api"
import { listFunnelStages } from "@/src/api/funnel-stages.api"
import { AssignManagerDialog, FunnelStageDialog, bulkResultText, type FunnelOption } from "@/components/leads/bulk-leads-toolbar"

interface LeadRow {
  id: number
  title: string
  phone?: string
  owner_id?: number
  owner_name?: string
  unassigned?: boolean
  funnel_id?: number | null
  stage_id?: number | null
  funnel_name?: string
  stage_name?: string
  status?: string
  branch_name?: string
  created_at?: string
  deleted_at?: string
  is_archived?: boolean
}

const PAGE_SIZES = [20, 50, 100]
const STATUS_LABELS: Record<string, string> = { new: "Новый", in_progress: "В работе", converted: "Сделка", cancelled: "Отказ" }

function fmtDate(iso?: string) {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("ru-RU")
}

const errText = (e: any, fb: string) => e?.response?.data?.message || e?.message || fb

type Dlg = "funnel" | "assign" | "delete" | "purge" | "empty" | null

// canDelete — удалить и корзина только у админа; руководство переносит и передаёт (22.12.2026).
export function AdminLeadsList({ funnels, canDelete = true }: { funnels: FunnelOption[]; canDelete?: boolean }) {
  const [trash, setTrash] = useState(false)
  const [items, setItems] = useState<LeadRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(50)
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const [funnelFilter, setFunnelFilter] = useState("")
  const [archive, setArchive] = useState<"active" | "archived" | "all">("active")
  const [loading, setLoading] = useState(true)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [stageNames, setStageNames] = useState<Record<number, string>>({})
  const [dlg, setDlg] = useState<Dlg>(null)

  useEffect(() => {
    const t = setTimeout(() => { setPage(1); setSearch(query.trim()) }, 350)
    return () => clearTimeout(t)
  }, [query])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, any> = { page, size, sort_by: "created_at", order: "desc", archive: trash ? "deleted" : archive }
      if (search) params.q = search
      if (funnelFilter && !trash) params.funnel_id = funnelFilter
      const res = await list_leads(undefined, params)
      const list: LeadRow[] = Array.isArray(res) ? res : res?.items || []
      setItems(list)
      setTotal(Number(res?.pagination?.total ?? list.length))
    } catch (e: any) {
      toast.error(errText(e, "Не удалось загрузить лиды"))
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [page, size, search, funnelFilter, archive, trash])

  useEffect(() => { load() }, [load])
  useEffect(() => { setChecked(new Set()) }, [page, size, search, funnelFilter, archive, trash])

  // Названия этапов — из воронок (список их не отдаёт).
  useEffect(() => {
    const ids = Array.from(new Set(items.map((l) => Number(l.funnel_id || 0)).filter((id) => id > 0)))
    if (!ids.length) return
    Promise.all(ids.map((id) => listFunnelStages(id).catch(() => [])))
      .then((lists) => {
        const map: Record<number, string> = {}
        lists.flat().forEach((s: any) => { if (s?.id) map[s.id] = s.name })
        setStageNames((prev) => ({ ...prev, ...map }))
      })
  }, [items])

  const funnelName = (l: LeadRow) => l.funnel_name || funnels.find((f) => f.id === Number(l.funnel_id))?.name || ""
  const stageName = (l: LeadRow) => l.stage_name || (l.stage_id ? stageNames[l.stage_id] : "") || ""

  const allChecked = items.length > 0 && items.every((l) => checked.has(l.id))
  const toggle = (id: number) => setChecked((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(items.map((l) => l.id)))

  const run = async (action: LeadBulkAction, what: string, extra: { funnel_id?: number; stage_id?: number; user_id?: number } = {}) => {
    const ids = Array.from(checked)
    if (!ids.length) return
    setBusy(true)
    try {
      const res = await bulk_leads(ids, action, extra)
      const text = bulkResultText(res.done, res.failed, what)
      if (res.failed.length) toast.warning(text)
      else toast.success(text)
      setDlg(null)
      setChecked(new Set())
      await load()
    } catch (e: any) {
      toast.error(errText(e, "Не получилось"))
    } finally {
      setBusy(false)
    }
  }

  const emptyTrash = async () => {
    setBusy(true)
    try {
      const res = await empty_leads_trash()
      toast.success(`Корзина очищена: удалено ${res.deleted}` + (res.failed ? `, не удалось ${res.failed}` : ""))
      setDlg(null)
      setPage(1)
      await load()
    } catch (e: any) {
      toast.error(errText(e, "Не удалось очистить корзину"))
    } finally {
      setBusy(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / size))
  const n = checked.size

  return (
    <Card className="mb-6 overflow-hidden">
      <CardContent className="p-0">
        <div className="flex flex-col gap-3 border-b p-4 md:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto flex items-center gap-2">
              {trash ? <Trash2 className="h-5 w-5 text-red-500" /> : <List className="h-5 w-5 text-blue-600" />}
              <h2 className="text-lg font-semibold text-gray-900">{trash ? "Корзина лидов" : "Список лидов"}</h2>
              {!loading && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{total}</span>}
            </div>
            {trash && total > 0 && (
              <Button size="sm" variant="destructive" disabled={busy} onClick={() => setDlg("empty")}>Очистить корзину</Button>
            )}
            {canDelete && (
              <Button size="sm" variant={trash ? "default" : "outline"} onClick={() => { setTrash((v) => !v); setPage(1) }}>
                <Trash2 className="mr-1.5 h-4 w-4" />{trash ? "К лидам" : "Корзина"}
              </Button>
            )}
            <Button size="icon" variant="outline" className="h-9 w-9" onClick={load} disabled={loading} title="Обновить">
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            </Button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Номер лида, имя или телефон" className="pl-9" />
            </div>
            {!trash && (
              <>
                <div className="w-full sm:w-56">
                  <CustomSelect
                    value={funnelFilter} onChange={(v) => { setFunnelFilter(v); setPage(1) }} placeholder="Все воронки"
                    options={[{ value: "", label: "Все воронки" }, ...funnels.map((f) => ({ value: String(f.id), label: f.name }))]}
                  />
                </div>
                <div className="w-full sm:w-40">
                  <CustomSelect
                    value={archive} onChange={(v) => { setArchive(v as "active" | "archived" | "all"); setPage(1) }}
                    options={[{ value: "active", label: "Активные" }, { value: "archived", label: "В архиве" }, { value: "all", label: "Все" }]}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {n > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b bg-blue-50/70 px-4 py-2 md:px-5">
            <span className="text-sm font-medium text-slate-700">Отмечено: {n}</span>
            {trash ? (
              <>
                <Button size="sm" variant="outline" className="h-8 text-green-700" disabled={busy} onClick={() => run("restore", "Восстановлено")}>
                  <ArchiveRestore className="mr-1.5 h-4 w-4" />Восстановить
                </Button>
                <Button size="sm" variant="outline" className="h-8 text-red-600" disabled={busy} onClick={() => setDlg("purge")}>
                  <Trash2 className="mr-1.5 h-4 w-4" />Удалить навсегда
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => setDlg("funnel")}>
                  <ArrowRightLeft className="mr-1.5 h-4 w-4" />В другую воронку
                </Button>
                <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => setDlg("assign")}>
                  <UserPlus className="mr-1.5 h-4 w-4" />Передать менеджеру
                </Button>
                <Button size="sm" variant="outline" className="h-8" disabled={busy} onClick={() => run("take", "Теперь ваши")}>
                  <Hand className="mr-1.5 h-4 w-4" />Забрать себе
                </Button>
                {canDelete && (
                  <Button size="sm" variant="outline" className="h-8 text-red-600" disabled={busy} onClick={() => setDlg("delete")}>
                    <Trash2 className="mr-1.5 h-4 w-4" />Удалить
                  </Button>
                )}
              </>
            )}
            {busy && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
            <button className="ml-auto text-sm text-slate-500 hover:text-slate-800" onClick={() => setChecked(new Set())}>Снять отметку</button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-gray-50 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
              <tr>
                <th className="w-10 px-4 py-2">
                  <Checkbox
                    checked={allChecked ? true : n > 0 ? "indeterminate" : false} disabled={!items.length}
                    onCheckedChange={toggleAll} title="Отметить все на странице"
                  />
                </th>
                <th className="px-2 py-2">Лид</th>
                <th className="px-2 py-2">Воронка · этап</th>
                <th className="px-2 py-2">Ответственный</th>
                <th className="px-2 py-2">Филиал</th>
                <th className="px-2 py-2">{trash ? "Удалён" : "Создан"}</th>
              </tr>
            </thead>
            <tbody className={cn("divide-y", loading && items.length > 0 && "opacity-60")}>
              {loading && !items.length ? (
                <tr><td colSpan={6} className="py-12 text-center text-gray-400"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>
              ) : !items.length ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-500">
                    {trash ? "Корзина пуста" : search || funnelFilter ? "Ничего не найдено" : "Лидов нет"}
                  </td>
                </tr>
              ) : items.map((l) => (
                <tr key={l.id} className={cn("hover:bg-gray-50", checked.has(l.id) && "bg-blue-50/50")}>
                  <td className="px-4 py-2.5 align-top"><Checkbox checked={checked.has(l.id)} onCheckedChange={() => toggle(l.id)} /></td>
                  <td className="px-2 py-2.5 align-top">
                    {trash ? (
                      <span className="font-medium text-gray-900">{l.title || `Лид #${l.id}`}</span>
                    ) : (
                      <Link href={`/leads/${l.id}`} className="font-medium text-blue-700 hover:underline">{l.title || `Лид #${l.id}`}</Link>
                    )}
                    <div className="text-xs text-gray-500">
                      #{l.id}{l.phone ? ` · ${l.phone}` : ""}
                      {l.status && STATUS_LABELS[l.status] && (
                        <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{STATUS_LABELS[l.status]}</span>
                      )}
                      {l.is_archived && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-700">архив</span>}
                    </div>
                  </td>
                  <td className="px-2 py-2.5 align-top text-gray-700">{[funnelName(l), stageName(l)].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-2 py-2.5 align-top text-gray-700">
                    {l.unassigned || !l.owner_name ? <span className="text-amber-700">Без ответственного</span> : l.owner_name}
                  </td>
                  <td className="px-2 py-2.5 align-top text-gray-700">{l.branch_name || "—"}</td>
                  <td className="px-2 py-2.5 align-top whitespace-nowrap text-gray-600">{fmtDate(trash ? l.deleted_at || l.created_at : l.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-sm text-gray-600 md:px-5">
            <div className="flex items-center gap-2">
              <span>{(page - 1) * size + 1}–{Math.min(total, page * size)} из {total}</span>
              <div className="w-24">
                <CustomSelect
                  value={String(size)} onChange={(v) => { setSize(Number(v)); setPage(1) }}
                  options={PAGE_SIZES.map((s) => ({ value: String(s), label: `по ${s}` }))}
                />
              </div>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1 || loading}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2 text-xs text-gray-500">{page} / {totalPages}</span>
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages || loading}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>

      <FunnelStageDialog
        open={dlg === "funnel"} title="Перенести в другую воронку" description={`Лидов: ${n}`}
        funnels={funnels} busy={busy} onClose={() => setDlg(null)}
        onSubmit={(funnelId, stageId) => run("move_funnel", "Перенесено", { funnel_id: funnelId, stage_id: stageId })}
      />
      <AssignManagerDialog
        open={dlg === "assign"} count={n} busy={busy} onClose={() => setDlg(null)}
        onSubmit={(userId) => run("assign", "Передано", { user_id: userId })}
      />

      <AlertDialog open={dlg === "delete" || dlg === "purge" || dlg === "empty"} onOpenChange={(o) => !o && !busy && setDlg(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dlg === "delete" ? `Удалить лидов: ${n}?` : dlg === "purge" ? `Удалить навсегда лидов: ${n}?` : `Очистить корзину (${total})?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dlg === "delete"
                ? "Лиды уйдут в корзину. Оттуда их можно восстановить."
                : "Лиды удалятся окончательно, восстановить их будет нельзя."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Отмена</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700" disabled={busy}
              onClick={(e) => {
                e.preventDefault()
                if (dlg === "delete") run("delete", "В корзине")
                else if (dlg === "purge") run("purge", "Удалено навсегда")
                else emptyTrash()
              }}
            >
              {dlg === "delete" ? "Удалить" : dlg === "purge" ? "Удалить навсегда" : "Очистить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
