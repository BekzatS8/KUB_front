"use client"

// Список лидов: каждый лид — одна строка (ТЗ «Доработки Ziperion» п.1).
// Фильтры общие с канбаном и приходят сверху; сортировка — по столбцам.
// Флажки и массовые действия видит только администратор.

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { CustomSelect } from "@/components/ui/custom-select"
import { cn } from "@/lib/utils"
import { sourceLabel } from "@/lib/lead-view"
import { list_leads } from "@/src/api/leads.api"
import { listFunnelStages } from "@/src/api/funnel-stages.api"
import { LeadBulkBar } from "@/components/leads/lead-bulk-bar"
import type { FunnelOption } from "@/components/leads/bulk-leads-toolbar"

interface LeadRow {
  id: number
  title: string
  phone?: string
  source?: string
  owner_name?: string
  unassigned?: boolean
  funnel_id?: number | null
  stage_id?: number | null
  branch_name?: string
  created_at?: string
  deleted_at?: string
}

const PAGE_SIZES = [20, 50, 100]

function fmtDate(iso?: string) {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

const COLUMNS: { key: string; label: string }[] = [
  { key: "title", label: "Имя" },
  { key: "phone", label: "Телефон" },
  { key: "created_at", label: "Поступил" },
  { key: "source", label: "Источник" },
  { key: "branch", label: "Филиал" },
  { key: "stage", label: "Этап" },
  { key: "owner", label: "Ответственный" },
]

export function LeadsTable({ trash = false, params, sortBy, order, onSort, funnels, funnelId, isAdmin, refreshKey, onChanged }: {
  trash?: boolean
  /** фильтры /leads (без страницы и сортировки) */
  params: Record<string, any>
  sortBy: string
  order: "asc" | "desc"
  onSort: (sortBy: string, order: "asc" | "desc") => void
  funnels: FunnelOption[]
  funnelId?: number
  isAdmin: boolean
  refreshKey?: number
  onChanged?: () => void
}) {
  const router = useRouter()
  const [items, setItems] = useState<LeadRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(50)
  const [loading, setLoading] = useState(true)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [stageNames, setStageNames] = useState<Record<number, string>>({})
  const paramsKey = JSON.stringify(params)

  // Другая выборка — с первой страницы и без прежних отметок.
  const [shownKey, setShownKey] = useState(paramsKey)
  if (shownKey !== paramsKey) {
    setShownKey(paramsKey)
    setPage(1)
    setChecked(new Set())
  }

  const lastRequest = useRef(0)
  const load = useCallback(async (quiet = false) => {
    const request = ++lastRequest.current
    if (!quiet) setLoading(true)
    try {
      const res = await list_leads(undefined, { ...JSON.parse(paramsKey), page, size, sort_by: sortBy, order })
      if (request !== lastRequest.current) return // ответ на прежние фильтры
      const list: LeadRow[] = res?.items || []
      const count = Number(res?.pagination?.total ?? list.length)
      setItems(list)
      setTotal(count)
      if (!list.length && page > 1) setPage(Math.max(1, Math.ceil(count / size)))
    } catch (e: any) {
      if (request === lastRequest.current && !quiet) {
        toast.error(e?.response?.data?.message || "Не удалось загрузить лиды")
        setItems([])
        setTotal(0)
      }
    } finally {
      if (request === lastRequest.current) setLoading(false)
    }
  }, [paramsKey, page, size, sortBy, order])

  useEffect(() => { load() }, [load, refreshKey])

  // Новые лиды и переносы коллег — без перезагрузки страницы.
  useEffect(() => {
    const t = window.setInterval(() => { if (!document.hidden) load(true) }, 60000)
    return () => window.clearInterval(t)
  }, [load])

  const funnelIds = useMemo(
    () => Array.from(new Set(items.map((l) => Number(l.funnel_id || 0)).filter(Boolean))).sort().join(","),
    [items],
  )
  useEffect(() => {
    if (!funnelIds) return
    Promise.all(funnelIds.split(",").map((id) => listFunnelStages(Number(id)).catch(() => []))).then((lists) => {
      const map: Record<number, string> = {}
      lists.flat().forEach((s: any) => { if (s?.id) map[s.id] = s.name })
      setStageNames((prev) => ({ ...prev, ...map }))
    })
  }, [funnelIds])

  const pageChecked = items.filter((l) => checked.has(l.id)).length
  const allOnPage = items.length > 0 && pageChecked === items.length
  const toggle = (id: number) =>
    setChecked((prev) => { const n = new Set(prev); if (!n.delete(id)) n.add(id); return n })
  const togglePage = () =>
    setChecked((prev) => {
      const n = new Set(prev)
      items.forEach((l) => (allOnPage ? n.delete(l.id) : n.add(l.id)))
      return n
    })

  const sort = (key: string) => onSort(key, sortBy === key ? (order === "asc" ? "desc" : "asc") : key === "created_at" ? "desc" : "asc")
  const totalPages = Math.max(1, Math.ceil(total / size))
  const cols = COLUMNS.length + (isAdmin ? 1 : 0)
  const afterBulk = async () => { await load(); onChanged?.() }

  return (
    <Card className="mb-6 overflow-hidden">
      <CardContent className="p-0">
        {isAdmin && (
          <LeadBulkBar
            kind={trash ? "trash" : "active"} checked={checked} onCheckedChange={setChecked} total={total} params={params}
            funnels={funnels} funnelId={funnelId} onDone={afterBulk}
          />
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="bg-gray-50 text-left text-xs font-medium text-gray-500">
              <tr>
                {isAdmin && (
                  <th className="w-10 px-4 py-2">
                    <Checkbox
                      checked={allOnPage ? true : pageChecked > 0 ? "indeterminate" : false} disabled={!items.length}
                      onCheckedChange={togglePage} aria-label="Выбрать все на странице" title="Выбрать все на странице"
                    />
                  </th>
                )}
                {COLUMNS.map((c) => (
                  <th key={c.key} className="px-3 py-2" aria-sort={sortBy === c.key ? (order === "asc" ? "ascending" : "descending") : "none"}>
                    <button type="button" onClick={() => sort(c.key)} className="inline-flex items-center gap-1 font-medium hover:text-gray-900">
                      {c.label}
                      {sortBy !== c.key ? <ChevronsUpDown className="h-3.5 w-3.5 opacity-40" />
                        : order === "asc" ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={cn("divide-y", loading && items.length > 0 && "opacity-60")}>
              {!items.length ? (
                <tr>
                  <td colSpan={cols} className="py-12 text-center text-gray-500">
                    {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : trash ? "В корзине ничего не найдено" : "Лидов по этим условиям нет"}
                  </td>
                </tr>
              ) : items.map((l) => (
                <tr
                  key={l.id}
                  className={cn("hover:bg-gray-50", !trash && "cursor-pointer", checked.has(l.id) && "bg-blue-50")}
                  onClick={() => { if (!trash) router.push(`/leads/${l.id}`) }}
                >
                  {isAdmin && (
                    <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <Checkbox checked={checked.has(l.id)} onCheckedChange={() => toggle(l.id)} aria-label={`Выбрать лид ${l.id}`} />
                    </td>
                  )}
                  <td className="max-w-[260px] px-3 py-2.5">
                    <div className="truncate font-medium text-gray-900" title={l.title}>{l.title || `Лид #${l.id}`}</div>
                    <div className="text-xs text-gray-400">#{l.id}{trash && l.deleted_at ? ` · удалён ${fmtDate(l.deleted_at)}` : ""}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-gray-700">{l.phone ? `+${l.phone.replace(/^\+/, "")}` : "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-gray-600">{fmtDate(l.created_at)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-gray-700">{sourceLabel(l.source)}</td>
                  <td className="px-3 py-2.5 text-gray-700">{l.branch_name || "—"}</td>
                  <td className="px-3 py-2.5 text-gray-700">
                    <div>{(l.stage_id && stageNames[l.stage_id]) || "—"}</div>
                    {!funnelId && <div className="text-xs text-gray-400">{funnels.find((f) => f.id === Number(l.funnel_id))?.name}</div>}
                  </td>
                  <td className="px-3 py-2.5 text-gray-700">
                    {l.unassigned || !l.owner_name ? <span className="text-amber-700">Без ответственного</span> : l.owner_name}
                  </td>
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
                <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Предыдущая страница" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1 || loading}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2 text-xs text-gray-500">{page} / {totalPages}</span>
                <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Следующая страница" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages || loading}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
