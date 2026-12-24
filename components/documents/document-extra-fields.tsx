"use client"

import * as React from "react"
import { Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { DocumentTemplate } from "@/src/api/documents.api"

// Поля, куда пишут текст в несколько строк: на всю ширину окна, растут вниз.
const MULTILINE_KEYS = ["DESTINATION_PLACE", "PAUSE_REASON_TEXT", "REFUND_REASON_TEXT", "CANCEL_OTHER_TEXT"]
// Сколько своих строк помещается в акт (строки 11–20 бланка).
const MAX_EXTRA_DOCS = 10

function parseList<T>(raw?: string): T[] {
  try {
    const v = JSON.parse(raw || "[]")
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function GrowingTextarea({ className, value, ...props }: React.ComponentProps<"textarea">) {
  const ref = React.useRef<HTMLTextAreaElement>(null)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return <Textarea ref={ref} rows={2} value={value} className={cn("min-h-[64px] resize-none overflow-hidden", className)} {...props} />
}

interface Props {
  template?: DocumentTemplate
  extra: Record<string, string>
  onChange: (patch: Record<string, string>) => void
  fieldLabel: (key: string) => string
  isDateField: (key: string) => boolean
}

/**
 * Дополнительные поля бланка в окне «Создать документ»: обычные поля, готовые
 * причины с галочками и строки акта (замечания 23.12.2026).
 */
export function DocumentExtraFields({ template, extra, onChange, fieldLabel, isDateField }: Props) {
  const reasons = template?.reasons
  const checklist = template?.checklist ?? []
  const fields = Object.keys(extra).filter((k) => template?.ask_keys?.includes(k) && k !== reasons?.text_key)
  if (fields.length === 0 && !reasons && checklist.length === 0) return null

  const codes = parseList<string>(extra.reason_codes)
  const otherChosen = !!reasons && codes.includes(reasons.other)
  const present = parseList<number>(extra.DOCS_PRESENT)
  const extraDocs = parseList<string>(extra.DOCS_EXTRA)

  const toggleReason = (code: string, on: boolean) => {
    const patch: Record<string, string> = {
      reason_codes: JSON.stringify(on ? [...codes, code] : codes.filter((c) => c !== code)),
    }
    // сняли «иное» — своя причина в документ не идёт
    if (!on && reasons && code === reasons.other) patch[reasons.text_key] = ""
    onChange(patch)
  }
  const setPresent = (items: number[]) => onChange({ DOCS_PRESENT: JSON.stringify(items) })
  const setExtraDocs = (items: string[]) => onChange({ DOCS_EXTRA: JSON.stringify(items) })

  return (
    <div className="space-y-4 border-t pt-4 mt-2 md:col-span-2">
      {fields.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {fields.map((key) => {
            const multiline = MULTILINE_KEYS.includes(key)
            const id = `extra_${key}`
            return (
              <div key={key} className={cn("space-y-1", multiline && "md:col-span-2")}>
                <Label htmlFor={id} className="text-xs text-gray-500">{fieldLabel(key)}</Label>
                {multiline ? (
                  <GrowingTextarea id={id} value={extra[key] || ""} placeholder={fieldLabel(key)}
                    onChange={(e) => onChange({ [key]: e.target.value })} />
                ) : (
                  <Input id={id} type={isDateField(key) ? "date" : "text"} value={extra[key] || ""}
                    placeholder={isDateField(key) ? undefined : fieldLabel(key)}
                    onChange={(e) => onChange({ [key]: e.target.value })} />
                )}
              </div>
            )
          })}
        </div>
      )}

      {reasons && (
        <div className="space-y-2">
          <Label className="block text-sm font-semibold text-gray-700">Причина (можно отметить несколько)</Label>
          <div className="space-y-1">
            {reasons.items.map((r) => (
              <label key={r.code} className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-slate-100">
                <Checkbox className="mt-0.5 rounded-[4px]" checked={codes.includes(r.code)} onCheckedChange={(v) => toggleReason(r.code, v === true)} />
                <span>{r.label}</span>
              </label>
            ))}
          </div>
          {otherChosen && (
            <GrowingTextarea aria-label={fieldLabel(reasons.text_key)} autoFocus value={extra[reasons.text_key] || ""}
              placeholder="Напишите свою причину" onChange={(e) => onChange({ [reasons.text_key]: e.target.value })} />
          )}
        </div>
      )}

      {checklist.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-sm font-semibold text-gray-700">Что передаём клиенту</Label>
            <Button type="button" variant="ghost" size="sm"
              onClick={() => setPresent(present.length === checklist.length ? [] : checklist.map((_, i) => i + 1))}>
              {present.length === checklist.length ? "Снять все" : "Отметить все"}
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-x-4 gap-y-1 md:grid-cols-2">
            {checklist.map((name, i) => (
              <label key={name} className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-slate-100">
                <Checkbox className="mt-0.5 rounded-[4px]" checked={present.includes(i + 1)}
                  onCheckedChange={(v) => setPresent(v === true ? [...present, i + 1].sort((a, b) => a - b) : present.filter((n) => n !== i + 1))} />
                <span>{name}</span>
              </label>
            ))}
          </div>
          {extraDocs.map((name, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input value={name} autoFocus={!name} placeholder="Название документа или услуги" aria-label={`Дополнительная строка ${i + 1}`}
                onChange={(e) => setExtraDocs(extraDocs.map((v, j) => (j === i ? e.target.value : v)))} />
              <Button type="button" variant="ghost" size="icon" title="Убрать строку" onClick={() => setExtraDocs(extraDocs.filter((_, j) => j !== i))}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {extraDocs.length < MAX_EXTRA_DOCS && (
            <Button type="button" variant="outline" size="sm" onClick={() => setExtraDocs([...extraDocs, ""])}>
              <Plus className="mr-1.5 h-4 w-4" />
              Добавить строку
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
