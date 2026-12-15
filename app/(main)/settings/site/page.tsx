"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { CheckCircle2, Copy, Globe, KeyRound, Loader2, RefreshCw, Webhook, XCircle } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { CustomSelect } from "@/components/ui/custom-select"
import {
  getSiteEventLog,
  getSiteSettings,
  getSiteStageTitles,
  revokeSiteApiKey,
  rotateSiteApiKey,
  rotateSiteWebhookSecret,
  saveSiteSettings,
  saveSiteStageTitles,
  testSiteWebhook,
  type SiteEventLogItem,
  type SitePublicCode,
  type SiteSettings,
  type SiteStageTitle,
} from "@/src/api/site-integration.api"

const KINDS = [
  { code: "visa", label: "Заявки на визу" },
  { code: "vacancy", label: "Заявки на вакансию" },
  { code: "consultation", label: "Запросы на консультацию" },
  { code: "franchise", label: "Заявки на франшизу" },
]

const EVENT_LABELS: Record<string, string> = {
  "case.created": "Новая услуга",
  "case.stage_changed": "Смена этапа",
  "lead.status_changed": "Статус заявки",
  "ticket.replied": "Ответ на обращение",
  "ticket.status_changed": "Статус обращения",
}

function errorText(err: any, fallback: string) {
  return err?.response?.data?.message || err?.message || fallback
}

function fmt(iso?: string) {
  if (!iso) return ""
  return new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success("Скопировано")
  } catch {
    toast.error("Не удалось скопировать — выделите и скопируйте вручную")
  }
}

// Секрет, показанный один раз после создания.
function OneTimeSecret({ label, value, onClose }: { label: string; value: string; onClose: () => void }) {
  return (
    <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3">
      <p className="text-sm font-medium text-amber-900">{label}</p>
      <div className="flex gap-2">
        <Input readOnly value={value} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
        <Button variant="outline" size="icon" onClick={() => copy(value)} title="Копировать">
          <Copy className="h-4 w-4" />
        </Button>
      </div>
      <p className="text-xs text-amber-800">
        Больше он не будет показан. Передайте его разработчику сайта по защищённому каналу, не по почте.
      </p>
      <Button variant="ghost" size="sm" onClick={onClose}>Я сохранил, скрыть</Button>
    </div>
  )
}

// Настройки интеграции сайта kubvisa.kz (07.12.2026).
export default function SiteIntegrationSettingsPage() {
  const [settings, setSettings] = useState<SiteSettings | null>(null)
  const [stages, setStages] = useState<SiteStageTitle[]>([])
  const [caseCodes, setCaseCodes] = useState<SitePublicCode[]>([])
  const [leadCodes, setLeadCodes] = useState<SitePublicCode[]>([])
  const [events, setEvents] = useState<SiteEventLogItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const [newKey, setNewKey] = useState("")
  const [newSecret, setNewSecret] = useState("")
  const [webhookURL, setWebhookURL] = useState("")
  const [anketaURL, setAnketaURL] = useState("")
  const [anketaKey, setAnketaKey] = useState("")
  const [branchIDs, setBranchIDs] = useState<number[]>([])
  const [funnels, setFunnels] = useState<Record<string, number>>({})
  const [codes, setCodes] = useState<Record<number, { case_code: string; lead_code: string }>>({})
  const [busy, setBusy] = useState("")

  const applySettings = (s: SiteSettings) => {
    setSettings(s)
    setWebhookURL(s.webhook_url || "")
    setAnketaURL(s.anketa_api_url || "")
    setBranchIDs(s.branch_ids || [])
    setFunnels(s.funnels || {})
  }

  const loadEvents = () => getSiteEventLog().then(setEvents).catch(() => {})

  const applyStages = (r: { stages: SiteStageTitle[]; case_codes: SitePublicCode[]; lead_codes: SitePublicCode[] }) => {
    setStages(r.stages)
    setCaseCodes(r.case_codes)
    setLeadCodes(r.lead_codes)
    setCodes(Object.fromEntries(r.stages.map((x) => [x.stage_id, { case_code: x.case_code, lead_code: x.lead_code }])))
  }

  useEffect(() => {
    Promise.all([getSiteSettings(), getSiteStageTitles(), getSiteEventLog().catch(() => [])])
      .then(([s, st, ev]) => {
        applySettings(s)
        applyStages(st)
        setEvents(ev)
      })
      .catch((e) => setError(errorText(e, "Не удалось загрузить настройки")))
      .finally(() => setLoading(false))
  }, [])

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name)
    try {
      await fn()
    } catch (e) {
      toast.error(errorText(e, "Не удалось выполнить действие"))
    } finally {
      setBusy("")
    }
  }

  const stagesByFunnel = useMemo(() => {
    const groups: { funnel: string; items: SiteStageTitle[] }[] = []
    for (const s of stages) {
      const last = groups[groups.length - 1]
      if (last && last.funnel === s.funnel_name) last.items.push(s)
      else groups.push({ funnel: s.funnel_name, items: [s] })
    }
    return groups
  }, [stages])

  if (loading) {
    return <div className="flex justify-center py-16 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>
  }
  if (error || !settings) {
    return <p className="py-16 text-center text-sm text-destructive">{error || "Нет данных"}</p>
  }

  const codeName = (list: SitePublicCode[], code: string) => list.find((c) => c.code === code)?.name || code
  const caseOptions = (s: SiteStageTitle) => [
    { value: "", label: `Авто: ${codeName(caseCodes, s.case_effective)}` },
    ...caseCodes.map((c) => ({ value: c.code, label: c.name })),
  ]
  const leadOptions = [
    { value: "", label: "Авто" },
    ...leadCodes.map((c) => ({ value: c.code, label: c.name })),
  ]
  const setCode = (id: number, key: "case_code" | "lead_code", v: string) =>
    setCodes((prev) => ({ ...prev, [id]: { ...(prev[id] || { case_code: "", lead_code: "" }), [key]: v } }))

  const funnelOptions = [
    { value: "", label: "Общий маршрут входящих" },
    ...settings.available_funnels.map((f) => ({ value: String(f.id), label: f.name })),
  ]

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold"><Globe className="h-5 w-5" /> Сайт kubvisa.kz</h1>
        <p className="text-sm text-muted-foreground">
          Заявки и обращения с сайта попадают в CRM, а клиент в личном кабинете видит этапы своих сделок и ответы сотрудников.
        </p>
      </div>

      {/* Доступ */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><KeyRound className="h-4 w-4" /> Доступ для сайта</CardTitle>
          <CardDescription>Ключ, по которому сервер сайта обращается к CRM.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Адрес API</Label>
            <div className="flex gap-2">
              <Input readOnly value={settings.api_base_url} className="font-mono text-xs" />
              <Button variant="outline" size="icon" onClick={() => copy(settings.api_base_url)} title="Копировать"><Copy className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {settings.configured ? (
              <><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Ключ выдан: <span className="font-mono text-xs">{settings.api_key_hint}</span></>
            ) : (
              <><XCircle className="h-4 w-4 text-muted-foreground" /> Ключа нет — сайт не может обращаться к CRM</>
            )}
          </div>
          {newKey && <OneTimeSecret label="Новый ключ доступа" value={newKey} onClose={() => setNewKey("")} />}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy !== ""}
              onClick={() => {
                if (settings.configured && !confirm("Выпустить новый ключ? Старый перестанет работать сразу, сайт нужно будет перенастроить.")) return
                run("key", async () => {
                  setNewKey(await rotateSiteApiKey())
                  applySettings(await getSiteSettings())
                })
              }}
            >
              {busy === "key" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {settings.configured ? "Выпустить новый ключ" : "Создать ключ"}
            </Button>
            {settings.configured && (
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== ""}
                onClick={() => {
                  if (!confirm("Отключить доступ сайта? Заявки с сайта перестанут приходить, пока не выдадите новый ключ.")) return
                  run("revoke", async () => {
                    await revokeSiteApiKey()
                    setNewKey("")
                    applySettings(await getSiteSettings())
                    toast.success("Доступ сайта отключён")
                  })
                }}
              >
                Отключить доступ
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Анкета по ссылке */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><KeyRound className="h-4 w-4" /> Анкета по ссылке</CardTitle>
          <CardDescription>
            Кнопка «Ссылка на анкету» на странице «Клиенты» и в карточке клиента: CRM просит у сайта личную ссылку на анкету.
            Ключ выдаёт сайт; после сохранения он не показывается.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {settings.has_anketa_key
              ? <><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Ключ сохранён</>
              : <><XCircle className="h-4 w-4 text-muted-foreground" /> Ключа нет — ссылки на анкету не создаются</>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="anketa-key">{settings.has_anketa_key ? "Новый ключ от сайта" : "Ключ от сайта"}</Label>
            <div className="flex gap-2">
              <Input
                id="anketa-key"
                type="password"
                autoComplete="off"
                value={anketaKey}
                onChange={(e) => setAnketaKey(e.target.value)}
                placeholder="Вставьте ключ, который прислал сайт"
              />
              <Button
                variant="outline"
                disabled={busy !== "" || !anketaKey.trim()}
                onClick={() => run("anketa-key", async () => {
                  applySettings(await saveSiteSettings({ anketa_key: anketaKey.trim() }))
                  setAnketaKey("")
                  toast.success("Ключ сохранён")
                })}
              >
                Сохранить
              </Button>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="anketa-url">Адрес анкет на сайте</Label>
            <div className="flex gap-2">
              <Input id="anketa-url" value={anketaURL} onChange={(e) => setAnketaURL(e.target.value)} />
              <Button
                variant="outline"
                disabled={busy !== "" || anketaURL.trim() === (settings.anketa_api_url || "")}
                onClick={() => run("anketa-url", async () => {
                  applySettings(await saveSiteSettings({ anketa_api_url: anketaURL.trim() }))
                  toast.success("Адрес сохранён")
                })}
              >
                Сохранить
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* События */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Webhook className="h-4 w-4" /> События для сайта</CardTitle>
          <CardDescription>
            Куда CRM сообщает о новых услугах, смене этапа и ответах на обращения. Запросы подписываются секретом.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="webhook">Адрес вебхука</Label>
            <div className="flex gap-2">
              <Input
                id="webhook"
                value={webhookURL}
                onChange={(e) => setWebhookURL(e.target.value)}
                placeholder="https://kubvisa.kz/api/crm/webhook"
              />
              <Button
                variant="outline"
                disabled={busy !== "" || webhookURL.trim() === (settings.webhook_url || "")}
                onClick={() => run("url", async () => {
                  applySettings(await saveSiteSettings({ webhook_url: webhookURL.trim() }))
                  toast.success("Адрес сохранён")
                })}
              >
                Сохранить
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {settings.has_webhook_secret
              ? <><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Секрет подписи создан</>
              : <><XCircle className="h-4 w-4 text-muted-foreground" /> Секрета подписи нет — события не отправляются</>}
          </div>
          {newSecret && <OneTimeSecret label="Новый секрет подписи" value={newSecret} onClose={() => setNewSecret("")} />}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== ""}
              onClick={() => {
                if (settings.has_webhook_secret && !confirm("Создать новый секрет? Сайт перестанет принимать события, пока не получит новый.")) return
                run("secret", async () => {
                  setNewSecret(await rotateSiteWebhookSecret())
                  applySettings(await getSiteSettings())
                })
              }}
            >
              {settings.has_webhook_secret ? "Новый секрет" : "Создать секрет"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy !== "" || !settings.webhook_url || !settings.has_webhook_secret}
              onClick={() => run("test", async () => {
                const r = await testSiteWebhook()
                if (r.ok) toast.success(`Сайт принял проверочное событие (код ${r.http_status})`)
                else toast.error(`Сайт не принял событие: ${r.error || r.http_status}`)
              })}
            >
              {busy === "test" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Проверить вебхук
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Куда попадают заявки */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Куда попадают заявки</CardTitle>
          <CardDescription>
            Заявки приходят без ответственного в выбранный клиентом филиал — их берут себе менеджеры филиала.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>Филиалы, которые видит сайт</Label>
            <p className="text-xs text-muted-foreground">Ничего не отмечено — сайту доступны все активные филиалы.</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {settings.branches.map((b) => (
                <label key={b.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={branchIDs.includes(b.id)}
                    onCheckedChange={(v) => setBranchIDs((prev) => v ? [...prev, b.id] : prev.filter((x) => x !== b.id))}
                  />
                  {b.name} <span className="font-mono text-xs text-muted-foreground">{b.code}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Воронка по типу заявки</Label>
            <p className="text-xs text-muted-foreground">
              Общий маршрут входящих — как у заявок из мессенджеров: колл-центр, если он включён, иначе продажи.
            </p>
            {KINDS.map((k) => (
              <div key={k.code} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm">{k.label}</span>
                <CustomSelect
                  value={funnels[k.code] ? String(funnels[k.code]) : ""}
                  onChange={(v) => setFunnels((prev) => {
                    const next = { ...prev }
                    if (v) next[k.code] = Number(v)
                    else delete next[k.code]
                    return next
                  })}
                  options={funnelOptions}
                  className="w-full sm:w-72"
                />
              </div>
            ))}
          </div>
          <Button
            size="sm"
            disabled={busy !== ""}
            onClick={() => run("routing", async () => {
              applySettings(await saveSiteSettings({ branch_ids: branchIDs, funnels }))
              toast.success("Сохранено")
            })}
          >
            {busy === "routing" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Сохранить
          </Button>
        </CardContent>
      </Card>

      {/* Этапы для клиента */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Этапы, которые видит клиент</CardTitle>
          <CardDescription>
            В личном кабинете клиент видит короткий общий список этапов, а не этапы CRM. Здесь указано,
            какому этапу визы (для сделок) и какому статусу заявки (для лидов) соответствует каждый этап
            воронки. «Авто» — подбирается по названию этапа. Отказ и закрытие определяются сами.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {stagesByFunnel.map((g) => (
            <div key={g.funnel} className="space-y-2">
              <p className="text-sm font-medium">{g.funnel}</p>
              <div className="hidden text-xs text-muted-foreground sm:flex sm:gap-3">
                <span className="sm:w-48 sm:shrink-0">Этап CRM</span>
                <span className="sm:w-60">Этап визы (сделка)</span>
                <span>Статус заявки (лид)</span>
              </div>
              {g.items.map((s) => (
                <div key={s.stage_id} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <span className="text-sm text-muted-foreground sm:w-48 sm:shrink-0">{s.stage_name}</span>
                  <CustomSelect
                    value={codes[s.stage_id]?.case_code ?? ""}
                    onChange={(v) => setCode(s.stage_id, "case_code", v)}
                    options={caseOptions(s)}
                    className="w-full sm:w-60"
                  />
                  <CustomSelect
                    value={codes[s.stage_id]?.lead_code ?? ""}
                    onChange={(v) => setCode(s.stage_id, "lead_code", v)}
                    options={leadOptions}
                    className="w-full sm:w-56"
                  />
                </div>
              ))}
            </div>
          ))}
          <Button
            size="sm"
            disabled={busy !== ""}
            onClick={() => run("titles", async () => {
              const changed = stages
                .filter((s) => {
                  const c = codes[s.stage_id]
                  return c && (c.case_code !== s.case_code || c.lead_code !== s.lead_code)
                })
                .map((s) => ({ stage_id: s.stage_id, ...codes[s.stage_id] }))
              applyStages(await saveSiteStageTitles(changed))
              toast.success("Этапы сохранены")
            })}
          >
            {busy === "titles" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            Сохранить этапы
          </Button>
        </CardContent>
      </Card>

      {/* Журнал */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
          <div>
            <CardTitle className="text-base">Последние события</CardTitle>
            <CardDescription>Что CRM отправила сайту и дошло ли.</CardDescription>
          </div>
          <Button variant="ghost" size="icon" onClick={loadEvents} title="Обновить"><RefreshCw className="h-4 w-4" /></Button>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground">Событий пока не было.</p>
          ) : (
            <div className="divide-y text-sm">
              {events.slice(0, 50).map((e) => (
                <div key={e.event_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <span className="font-medium">{EVENT_LABELS[e.type] || e.type}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{e.event_id} · клиент №{e.contact_id} · {fmt(e.occurred_at)}</span>
                    {e.last_error && !e.delivered_at && (
                      <p className="truncate text-xs text-destructive" title={e.last_error}>{e.last_error}</p>
                    )}
                  </div>
                  <span className="text-xs">
                    {e.delivered_at
                      ? <span className="text-emerald-700">доставлено {fmt(e.delivered_at)}</span>
                      : e.next_attempt_at
                        ? <span className="text-amber-700">{e.attempts ? `попыток: ${e.attempts}, ` : ""}ждёт отправки</span>
                        : <span className="text-destructive">не доставлено</span>}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
