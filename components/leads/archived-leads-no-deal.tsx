"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Archive, ChevronLeft, ChevronRight, Undo2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { list_leads, unarchive_lead } from "@/src/api/leads.api"
import { listFunnelStages } from "@/src/api/funnel-stages.api"

// Архивные лиды без сделки (разовая услуга без договора): этап с автоархивом,
// например «Выполнена» у визового отдела, уводит такой лид в архив, а в
// архиве списка были только сделки (замечание 21.12.2026).

interface ArchivedLead {
  id: number
  title: string
  phone?: string
  owner_name?: string
  funnel_id?: number | null
  stage_id?: number | null
  funnel_name?: string
  stage_name?: string
  archived_at?: string
  archive_reason?: string
}

const PAGE_SIZE = 20

function formatDate(iso?: string) {
  if (!iso) return "—"
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("ru-RU")
}

export function ArchivedLeadsNoDeal({ search, funnels = [] }: { search?: string; funnels?: { id: number; name: string }[] }) {
  const [items, setItems] = useState<ArchivedLead[]>([])
  const [stageNames, setStageNames] = useState<Record<number, string>>({})
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, any> = { archive: "archived", no_deal: 1, page, size: PAGE_SIZE, sort_by: "created_at", order: "desc" }
      if (search?.trim()) params.q = search.trim()
      const res = await list_leads(undefined, params)
      const list: ArchivedLead[] = Array.isArray(res) ? res : res?.items || []
      setItems(list)
      setTotal(Number(res?.pagination?.total ?? list.length))
    } catch {
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => { setPage(1) }, [search])

  // Список лидов не отдаёт названия этапов — берём их из воронок.
  useEffect(() => {
    const ids = Array.from(new Set(items.map((l) => Number(l.funnel_id || 0)).filter((id) => id > 0)))
    if (ids.length === 0) return
    Promise.all(ids.map((id) => listFunnelStages(id).catch(() => [])))
      .then((lists) => {
        const map: Record<number, string> = {}
        lists.flat().forEach((s: any) => { if (s?.id) map[s.id] = s.name })
        setStageNames((prev) => ({ ...prev, ...map }))
      })
  }, [items])
  const funnelName = (l: ArchivedLead) => l.funnel_name || funnels.find((f) => f.id === Number(l.funnel_id))?.name || ""
  const stageName = (l: ArchivedLead) => l.stage_name || (l.stage_id ? stageNames[l.stage_id] : "") || ""
  const showOwner = items.some((l) => l.owner_name)
  useEffect(() => { load() }, [load])

  const restore = async (lead: ArchivedLead) => {
    try {
      await unarchive_lead(undefined, { id: lead.id })
      toast.success("Лид возвращён из архива")
      load()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Не удалось вернуть лид")
    }
  }

  if (!loading && total === 0) return null
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <Card className="mt-3">
      <CardHeader className="p-3 pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Archive className="h-4 w-4 text-muted-foreground" />
          Лиды без сделки в архиве <span className="text-sm font-normal text-muted-foreground">· {total}</span>
        </CardTitle>
        <p className="text-xs text-muted-foreground">Разовые услуги без договора: лид ушёл в архив с завершающего этапа воронки.</p>
      </CardHeader>
      <CardContent className="px-3 pb-3 pt-0">
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/40 text-left text-[13px]">
              <tr>
                <th className="px-3 py-2 font-semibold">Лид</th>
                <th className="px-3 py-2 font-semibold">Воронка · этап</th>
                {showOwner && <th className="px-3 py-2 font-semibold">Ответственный</th>}
                <th className="px-3 py-2 font-semibold">В архиве с</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr><td colSpan={5} className="h-16 text-center text-muted-foreground">Загрузка…</td></tr>
              ) : items.map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="px-3 py-2">
                    <Link href={`/leads/${l.id}`} className="font-medium text-primary hover:underline">{l.title || `Лид #${l.id}`}</Link>
                    <div className="text-xs text-muted-foreground">#{l.id}{l.phone ? ` · ${l.phone}` : ""}</div>
                  </td>
                  <td className="px-3 py-2">{[funnelName(l), stageName(l)].filter(Boolean).join(" · ") || "—"}</td>
                  {showOwner && <td className="px-3 py-2">{l.owner_name || "—"}</td>}
                  <td className="px-3 py-2 whitespace-nowrap">{formatDate(l.archived_at)}</td>
                  <td className="px-3 py-2 text-right">
                    <Button variant="ghost" size="sm" className="h-7" onClick={() => restore(l)} title="Вернуть из архива">
                      <Undo2 className="mr-1 h-4 w-4" />Вернуть
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 pt-2 text-sm">
            <Button variant="outline" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span>{page} / {pages}</span>
            <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
