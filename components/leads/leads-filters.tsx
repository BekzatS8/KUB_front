"use client"

// Общие фильтры раздела «Лиды» — одни и те же для канбана и списка.

import { useEffect, useMemo, useState } from "react"
import { RotateCcw, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { CustomSelect } from "@/components/ui/custom-select"
import { Input } from "@/components/ui/input"
import { ComboboxSelect } from "@/components/searchable-combobox"
import { cn } from "@/lib/utils"
import { DEFAULT_LEAD_VIEW, LEAD_SOURCES, type LeadScope, type LeadView } from "@/lib/lead-view"
import { listFunnelStages } from "@/src/api/funnel-stages.api"
import type { FunnelStage } from "@/src/models/funnel-stages.model"

const SCOPES: { value: LeadScope; label: string }[] = [
  { value: "mine", label: "Мои и новые" },
  { value: "own", label: "Мои лиды" },
  { value: "new", label: "Новые" },
  { value: "all", label: "Все лиды" },
]

export function LeadsFilters({ view, scope, onChange, search, onSearch, funnels, branches, employees, trash, showStage }: {
  view: LeadView
  scope: LeadScope
  onChange: (patch: Partial<LeadView>) => void
  search: string
  onSearch: (v: string) => void
  funnels: { id: number; name: string }[]
  /** пусто — у сотрудника один филиал, выбирать нечего */
  branches: { id: number; name: string }[]
  employees: { id: number; name: string; branchId: number | null; branchName?: string }[]
  trash?: boolean
  showStage?: boolean
}) {
  const [stages, setStages] = useState<FunnelStage[]>([])
  useEffect(() => {
    if (!showStage || !view.funnel_id) { setStages([]); return }
    let cancelled = false
    listFunnelStages(view.funnel_id)
      .then((list) => { if (!cancelled) setStages((list || []).filter((s) => s.is_active !== false && !s.is_rejection)) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [showStage, view.funnel_id])

  const employeeOptions = useMemo(() => [
    { value: "", label: "Все сотрудники" },
    ...employees
      .filter((e) => !view.branch_id || e.branchId === view.branch_id)
      .map((e) => ({ value: String(e.id), label: e.branchName && branches.length > 1 ? `${e.name} · ${e.branchName}` : e.name }))
      .sort((a, b) => a.label.localeCompare(b.label, "ru")),
  ], [employees, view.branch_id, branches.length])

  const filtered = !!(search || view.funnel_id || view.branch_id || view.source || view.owner_id || view.scope || view.stage_id)

  return (
    <Card className="mb-4">
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
            <Input placeholder="Имя, телефон или номер лида" value={search} onChange={(e) => onSearch(e.target.value)} className="pl-10" />
          </div>
          {!trash && (
            <div className="flex gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1" role="group" aria-label="Чьи лиды показать">
              {SCOPES.map((s) => (
                <button
                  key={s.value} type="button"
                  aria-pressed={!view.owner_id && scope === s.value}
                  onClick={() => onChange({ scope: s.value, owner_id: 0 })}
                  className={cn(
                    "whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors",
                    !view.owner_id && scope === s.value ? "bg-white font-medium text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
          {funnels.length > 1 && (
            <div className="lg:w-56">
              <CustomSelect
                value={view.funnel_id ? String(view.funnel_id) : ""} onChange={(v) => onChange({ funnel_id: Number(v) || 0, stage_id: 0 })}
                options={[{ value: "", label: "Все воронки" }, ...funnels.map((f) => ({ value: String(f.id), label: f.name }))]}
              />
            </div>
          )}
          {showStage && stages.length > 0 && (
            <div className="lg:w-48">
              <CustomSelect
                value={view.stage_id ? String(view.stage_id) : ""} onChange={(v) => onChange({ stage_id: Number(v) || 0 })}
                options={[{ value: "", label: "Все этапы" }, ...stages.map((s) => ({ value: String(s.id), label: s.name }))]}
              />
            </div>
          )}
          {branches.length > 1 && (
            <div className="lg:w-48">
              <CustomSelect
                value={view.branch_id ? String(view.branch_id) : ""}
                onChange={(v) => onChange({ branch_id: Number(v) || 0, owner_id: 0 })}
                options={[{ value: "", label: "Все филиалы" }, ...branches.map((b) => ({ value: String(b.id), label: b.name }))]}
              />
            </div>
          )}
          <div className="lg:w-48">
            <CustomSelect value={view.source} onChange={(v) => onChange({ source: v })} options={LEAD_SOURCES} />
          </div>
          {employees.length > 0 && (
            <div className="lg:w-64">
              <ComboboxSelect
                value={view.owner_id ? String(view.owner_id) : ""} onChange={(v) => onChange({ owner_id: Number(v) || 0 })}
                options={employeeOptions} placeholder="Все сотрудники" searchPlaceholder="Имя сотрудника…"
              />
            </div>
          )}
          {filtered && (
            <Button
              variant="ghost" size="sm" className="h-10 text-gray-600"
              onClick={() => { onSearch(""); onChange({ ...DEFAULT_LEAD_VIEW, mode: view.mode }) }}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" />Сбросить фильтры
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
