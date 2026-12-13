"use client"

/**
 * Настройки → Шаблоны документов.
 *
 * Вкладка «Документы клиентов» (замечания 13.12.2026): админ сам загружает
 * бланки Word — новый шаблон или новую редакцию встроенного, — переименовывает,
 * скрывает и раздаёт отделам; программист для нового шаблона не нужен.
 * Вкладка «Отдел кадров» — шаблоны кадровых документов (раньше были только в
 * разделе «Сотрудники»).
 */

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import {
    Download, Eye, EyeOff, FileText, Pencil, RefreshCw, RotateCcw, Upload,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import {
    downloadClientTemplate,
    listClientTemplates,
    resetClientTemplateFile,
    setTemplateDepartments,
    updateClientTemplate,
    uploadClientTemplate,
    type ClientTemplateInfo,
} from "@/src/api/documents.api"
import { DEPARTMENT_SCOPES } from "@/src/models/document-scopes"
import { HRTemplatesPanel } from "@/components/settings/hr-templates-panel"

type Tab = "clients" | "hr"

// Подписи самых нужных кодов для подсказки; остальные показываем как есть.
const KEY_HINTS: Record<string, string> = {
    CLIENT_FULL_NAME: "ФИО клиента",
    CLIENT_FIO_SHORT: "Фамилия и инициалы",
    CLIENT_IIN: "ИИН",
    CLIENT_ID_NUMBER: "№ удостоверения",
    CLIENT_PASSPORT_NUMBER: "№ паспорта",
    CLIENT_PHONE: "телефон",
    CLIENT_EMAIL: "email",
    CLIENT_ADDRESS: "адрес",
    CLIENT_BIRTH_DATE: "дата рождения",
    CONTRACT_NUMBER: "номер договора",
    CONTRACT_DATE_TEXT: "дата договора текстом",
    DOC_DATE: "дата документа",
    DOC_DATE_TEXT: "дата документа текстом",
    DEAL_TOTAL_KZT: "сумма сделки",
    DEAL_TOTAL_KZT_TEXT: "сумма прописью",
    DEAL_PREPAY_KZT: "предоплата",
    DEAL_REMAIN_KZT: "остаток",
    SIGNER_FULL_NAME: "ФИО подписанта",
    SIGNER_POSITION: "должность подписанта",
    LEGAL_COMPANY_NAME: "компания (ЮЛ)",
    LEGAL_BIN: "БИН (ЮЛ)",
}

export default function DocumentTemplatesSettingsPage() {
    const [tab, setTab] = useState<Tab>("clients")

    return (
        <div className="m-6 max-w-6xl space-y-4">
            <div>
                <h1 className="text-2xl font-bold text-slate-900">Шаблоны документов</h1>
                <p className="text-sm text-slate-600">Бланки Word, по которым CRM формирует документы клиентов и сотрудников</p>
            </div>
            <div className="inline-flex rounded-lg border bg-white p-0.5">
                {([["clients", "Документы клиентов"], ["hr", "Отдел кадров"]] as const).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => setTab(key)}
                        className={cn(
                            "rounded-md px-3 py-1 text-sm",
                            tab === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                        )}
                    >
                        {label}
                    </button>
                ))}
            </div>
            {tab === "clients" ? <ClientTemplatesTab /> : <HRTemplatesPanel embedded />}
        </div>
    )
}

function ClientTemplatesTab() {
    const [items, setItems] = useState<ClientTemplateInfo[]>([])
    const [knownKeys, setKnownKeys] = useState<string[]>([])
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState<string | null>(null)
    const [showHidden, setShowHidden] = useState(false)
    // новый шаблон
    const [newFile, setNewFile] = useState<File | null>(null)
    const [newTitle, setNewTitle] = useState("")
    const [newScopes, setNewScopes] = useState<string[]>(["sales"])
    const [fileKey, setFileKey] = useState(0)
    // новая редакция существующего
    const versionInput = useRef<HTMLInputElement | null>(null)
    const [versionFor, setVersionFor] = useState<ClientTemplateInfo | null>(null)
    // переименование
    const [renaming, setRenaming] = useState<ClientTemplateInfo | null>(null)
    const [renameValue, setRenameValue] = useState("")
    const [showKeys, setShowKeys] = useState(false)

    const errText = (err: any) => err?.response?.data?.message || err?.response?.data?.error || err?.message || "Ошибка"

    const load = () => {
        setLoading(true)
        listClientTemplates()
            .then((r) => { setItems(r.items); setKnownKeys(r.known_keys) })
            .catch((err) => toast.error(errText(err) || "Не удалось загрузить шаблоны"))
            .finally(() => setLoading(false))
    }
    useEffect(load, [])

    const visible = useMemo(
        () => items.filter((t) => showHidden || !t.hidden).sort((a, b) => Number(a.hidden) - Number(b.hidden)),
        [items, showHidden]
    )
    const hiddenCount = items.filter((t) => t.hidden).length
    const unassigned = items.filter((t) => !t.hidden && !t.departments?.length).length

    const run = async (code: string, fn: () => Promise<unknown>, ok: string) => {
        setBusy(code)
        try {
            await fn()
            toast.success(ok)
            load()
        } catch (err) {
            toast.error(errText(err))
        } finally {
            setBusy(null)
        }
    }

    const toggleDept = async (tpl: ClientTemplateInfo, scope: string, checked: boolean) => {
        const current = tpl.departments || []
        const next = checked ? [...current, scope] : current.filter((s) => s !== scope)
        setItems((prev) => prev.map((t) => (t.code === tpl.code ? { ...t, departments: next } : t)))
        setBusy(tpl.code)
        try {
            await setTemplateDepartments(tpl.code, next)
        } catch (err) {
            setItems((prev) => prev.map((t) => (t.code === tpl.code ? { ...t, departments: current } : t)))
            toast.error(errText(err))
        } finally {
            setBusy(null)
        }
    }

    const uploadNew = async () => {
        if (!newFile) return
        await run("__new", () => uploadClientTemplate(newFile, { title: newTitle.trim(), scopes: newScopes }), "Шаблон добавлен")
        setNewFile(null)
        setNewTitle("")
        setFileKey((k) => k + 1)
    }

    const download = async (t: ClientTemplateInfo) => {
        try {
            const blob = await downloadClientTemplate(t.code)
            const a = document.createElement("a")
            a.href = URL.createObjectURL(blob)
            a.download = t.original_name || `${t.title}.docx`
            a.click()
            setTimeout(() => URL.revokeObjectURL(a.href), 2000)
        } catch (err) {
            toast.error(errText(err))
        }
    }

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-base">Добавить шаблон</CardTitle>
                    <CardDescription>
                        Бланк Word (.docx), в который вписаны коды полей в двойных фигурных скобках — например{" "}
                        <code className="rounded bg-slate-100 px-1 text-xs">{"{{CLIENT_FULL_NAME}}"}</code>.{" "}
                        <button type="button" className="text-blue-600 hover:underline" onClick={() => setShowKeys((v) => !v)}>
                            {showKeys ? "Скрыть коды" : "Какие коды есть"}
                        </button>
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 p-4 pt-0">
                    {showKeys && (
                        <div className="max-h-56 overflow-y-auto rounded-md border bg-slate-50 p-2">
                            <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3">
                                {knownKeys.map((k) => (
                                    <div key={k} className="flex items-center gap-1.5 text-xs">
                                        <code className="rounded bg-white px-1 py-0.5">{`{{${k}}}`}</code>
                                        {KEY_HINTS[k] && <span className="text-slate-500">{KEY_HINTS[k]}</span>}
                                    </div>
                                ))}
                            </div>
                            <p className="mt-2 text-xs text-slate-500">
                                Коды, которых нет в списке, менеджер заполнит сам в окне создания документа.
                            </p>
                        </div>
                    )}
                    <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
                        <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Файл</Label>
                            <Input key={fileKey} type="file" className="h-9"
                                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                onChange={(e) => {
                                    const f = e.target.files?.[0] || null
                                    setNewFile(f)
                                    if (f && !newTitle) setNewTitle(f.name.replace(/\.docx$/i, ""))
                                }} />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Название</Label>
                            <Input className="h-9" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Например: Договор 50% + 50%" />
                        </div>
                        <Button size="sm" className="h-9 gap-1.5" onClick={uploadNew} disabled={!newFile || busy === "__new"}>
                            <Upload className="h-4 w-4" />{busy === "__new" ? "Загрузка…" : "Добавить"}
                        </Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                        <span className="text-xs text-muted-foreground">Отделы:</span>
                        {DEPARTMENT_SCOPES.map((d) => (
                            <label key={d.scope} className="flex items-center gap-1.5">
                                <Checkbox
                                    checked={newScopes.includes(d.scope)}
                                    onCheckedChange={(v) => setNewScopes((p) => (v === true ? [...p, d.scope] : p.filter((s) => s !== d.scope)))}
                                />
                                <span className="text-xs">{d.label}</span>
                            </label>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {unassigned > 0 && !loading && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    Шаблонов без отдела: {unassigned}. Их не видит ни один отдел.
                </div>
            )}

            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4 p-4 pb-2">
                    <div>
                        <CardTitle className="text-base">Шаблоны и отделы</CardTitle>
                        <CardDescription>Отметьте, какому отделу доступен шаблон. Изменения сохраняются сразу.</CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        {hiddenCount > 0 && (
                            <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setShowHidden((v) => !v)}>
                                {showHidden ? "Не показывать скрытые" : `Скрытые (${hiddenCount})`}
                            </Button>
                        )}
                        <Button variant="outline" size="icon" className="h-8 w-8" onClick={load} disabled={loading} title="Обновить">
                            <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                    <input
                        ref={versionInput}
                        type="file"
                        className="hidden"
                        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        onChange={(e) => {
                            const f = e.target.files?.[0]
                            e.target.value = ""
                            const t = versionFor
                            if (f && t) run(t.code, () => uploadClientTemplate(f, { code: t.code }), "Новая редакция загружена")
                        }}
                    />
                    {loading ? (
                        <div className="space-y-1.5">
                            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-9 w-full rounded" />)}
                        </div>
                    ) : visible.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-10 text-center">
                            <FileText className="mb-2 h-8 w-8 text-gray-300" />
                            <p className="text-sm text-gray-500">Шаблоны не найдены</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto rounded-md border">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b bg-slate-50">
                                        <th className="min-w-[260px] px-3 py-2 text-left text-xs font-semibold text-slate-600">Шаблон</th>
                                        {DEPARTMENT_SCOPES.map((d) => (
                                            <th key={d.scope} className="min-w-[72px] px-1 py-2 text-center text-[11px] font-semibold leading-tight text-slate-600">
                                                {d.label}
                                            </th>
                                        ))}
                                        <th className="w-[150px] px-2 py-2" />
                                    </tr>
                                </thead>
                                <tbody>
                                    {visible.map((t) => (
                                        <tr key={t.code} className={cn("border-b last:border-b-0 hover:bg-slate-50/50", t.hidden && "opacity-50")}>
                                            <td className="px-3 py-1.5">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-medium text-slate-900">{t.title}</span>
                                                    {t.custom && <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">добавлен</Badge>}
                                                    {!t.custom && t.uploaded && <Badge className="bg-blue-50 px-1.5 py-0 text-[10px] text-blue-700">новая редакция</Badge>}
                                                    {t.hidden && <Badge variant="outline" className="px-1.5 py-0 text-[10px]">скрыт</Badge>}
                                                </div>
                                                {t.unknown_keys && t.unknown_keys.length > 0 && (
                                                    <p className="text-[11px] text-amber-700" title={t.unknown_keys.join(", ")}>
                                                        Заполняет менеджер: {t.unknown_keys.slice(0, 4).join(", ")}{t.unknown_keys.length > 4 ? ` и ещё ${t.unknown_keys.length - 4}` : ""}
                                                    </p>
                                                )}
                                            </td>
                                            {DEPARTMENT_SCOPES.map((d) => (
                                                <td key={d.scope} className="px-1 py-1.5 text-center">
                                                    <Checkbox
                                                        checked={t.departments?.includes(d.scope) ?? false}
                                                        disabled={busy === t.code}
                                                        onCheckedChange={(v) => toggleDept(t, d.scope, v === true)}
                                                        aria-label={`${t.title} — ${d.label}`}
                                                    />
                                                </td>
                                            ))}
                                            <td className="whitespace-nowrap px-2 py-1.5 text-right">
                                                <Button variant="ghost" size="icon" className="h-7 w-7" title="Скачать бланк" onClick={() => download(t)}>
                                                    <Download className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-7 w-7" title="Загрузить новую редакцию" disabled={busy === t.code}
                                                    onClick={() => { setVersionFor(t); versionInput.current?.click() }}>
                                                    <Upload className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-7 w-7" title="Переименовать"
                                                    onClick={() => { setRenaming(t); setRenameValue(t.title) }}>
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-7 w-7" title={t.hidden ? "Показать" : "Скрыть"} disabled={busy === t.code}
                                                    onClick={() => run(t.code, () => updateClientTemplate(t.code, { hidden: !t.hidden }), t.hidden ? "Шаблон снова доступен" : "Шаблон скрыт")}>
                                                    {t.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                                                </Button>
                                                {t.builtin && t.uploaded && (
                                                    <Button variant="ghost" size="icon" className="h-7 w-7" title="Вернуть исходный бланк" disabled={busy === t.code}
                                                        onClick={() => {
                                                            if (window.confirm(`Вернуть «${t.title}» к исходному бланку?`))
                                                                run(t.code, () => resetClientTemplateFile(t.code), "Исходный бланк возвращён")
                                                        }}>
                                                        <RotateCcw className="h-3.5 w-3.5" />
                                                    </Button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={!!renaming} onOpenChange={(v) => !v && setRenaming(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Название шаблона</DialogTitle>
                        <DialogDescription>
                            Так шаблон называется в списках и в окне создания документа.
                            {renaming?.builtin_title && renaming.builtin_title !== renaming.title && ` Исходное название: «${renaming.builtin_title}».`}
                        </DialogDescription>
                    </DialogHeader>
                    <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} maxLength={200} />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setRenaming(null)}>Отмена</Button>
                        <Button
                            disabled={!renameValue.trim() || busy === renaming?.code}
                            onClick={async () => {
                                const t = renaming
                                if (!t) return
                                await run(t.code, () => updateClientTemplate(t.code, { title: renameValue.trim() }), "Название сохранено")
                                setRenaming(null)
                            }}
                        >
                            Сохранить
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
