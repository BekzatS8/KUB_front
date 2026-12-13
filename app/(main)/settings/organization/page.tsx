"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Building2, ImageIcon, Plus, X } from "lucide-react"
import * as OrgAPI from "@/src/api/organization.api"
import type { ExtraContacts, Organization, UpdateOrganizationRequest } from "@/src/models/organization.model"
import { getMe } from "@/src/api/auth.api"
import { AuthenticatedAvatarImage } from "@/components/authenticated-avatar-image"
import { PhotoDialog } from "@/components/shared/photo-dialog"

// Профиль организации (замечания 13.12.2026): логотип с просмотром, заменой и
// удалением; вид деятельности, руководитель, контактное лицо; несколько
// телефонов, почт и сайтов; дополнительные соцсети (ещё номера WhatsApp и т.д.).

const SOCIAL_OPTIONS = [
  { value: "whatsapp", label: "WhatsApp", placeholder: "77001234567" },
  { value: "telegram", label: "Telegram", placeholder: "@company или ссылка" },
  { value: "instagram", label: "Instagram", placeholder: "@company" },
  { value: "tiktok", label: "TikTok", placeholder: "@company" },
  { value: "facebook", label: "Facebook", placeholder: "Ссылка" },
  { value: "youtube", label: "YouTube", placeholder: "Ссылка" },
  { value: "other", label: "Другое", placeholder: "Ссылка" },
]

const emptyExtra = (): ExtraContacts => ({ phones: [], emails: [], websites: [], socials: [] })

const formFromOrg = (data: Organization): UpdateOrganizationRequest => ({
  name: data.name ?? "",
  legal_name: data.legal_name ?? "",
  bin: data.bin ?? "",
  phone: data.phone ?? "",
  email: data.email ?? "",
  address: data.address ?? "",
  website: data.website ?? "",
  whatsapp: data.whatsapp ?? "",
  telegram: data.telegram ?? "",
  instagram: data.instagram ?? "",
  tiktok: data.tiktok ?? "",
  logo_url: data.logo_url ?? "",
  activity_type: data.activity_type ?? "",
  director_name: data.director_name ?? "",
  contact_person_name: data.contact_person_name ?? "",
  contact_person_phone: data.contact_person_phone ?? "",
  extra_contacts: { ...emptyExtra(), ...(data.extra_contacts || {}) },
})

export default function OrganizationSettingsPage() {
  const [org, setOrg] = useState<Organization | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [logoOpen, setLogoOpen] = useState(false)
  const [logoBusy, setLogoBusy] = useState(false)
  const [form, setForm] = useState<UpdateOrganizationRequest>(formFromOrg({ id: 0, name: "" }))

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      try {
        const [data, me] = await Promise.all([OrgAPI.getOrganization(), getMe()])
        setOrg(data)
        setForm(formFromOrg(data))
        setIsAdmin((me as any)?.role?.id === 50)
      } catch (err) {
        console.error("Failed to load organization:", err)
        toast.error("Ошибка при загрузке данных организации")
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  const extra = form.extra_contacts || emptyExtra()
  const setExtra = (patch: Partial<ExtraContacts>) => setForm((f) => ({ ...f, extra_contacts: { ...extra, ...patch } }))

  const handleSave = async () => {
    if (!isAdmin) return
    setIsSaving(true)
    try {
      const updated = await OrgAPI.updateOrganization(form)
      setOrg(updated)
      setForm(formFromOrg(updated))
      toast.success("Данные организации сохранены")
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Ошибка при сохранении")
    } finally {
      setIsSaving(false)
    }
  }

  const uploadLogo = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Логотип — не больше 5 МБ")
      return
    }
    setLogoBusy(true)
    try {
      setOrg(await OrgAPI.uploadOrganizationLogo(file))
      toast.success("Логотип обновлён")
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Не удалось загрузить логотип")
    } finally {
      setLogoBusy(false)
    }
  }

  const deleteLogo = async () => {
    if (!window.confirm("Удалить логотип?")) return
    setLogoBusy(true)
    try {
      setOrg(await OrgAPI.deleteOrganizationLogo())
      toast.success("Логотип удалён")
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Не удалось удалить логотип")
    } finally {
      setLogoBusy(false)
    }
  }

  const field = (id: keyof UpdateOrganizationRequest, label: string, placeholder?: string) => (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-gray-500">{label}</Label>
      <Input
        id={id}
        className="h-9"
        placeholder={placeholder ?? ""}
        value={(form[id] as string) ?? ""}
        onChange={(e) => setForm({ ...form, [id]: e.target.value })}
        disabled={!isAdmin}
      />
    </div>
  )

  // Список дополнительных значений (телефоны, почты, сайты)
  const listEditor = (key: "phones" | "emails" | "websites", label: string, placeholder: string) => (
    <div className="space-y-1.5">
      {extra[key].map((v, i) => (
        <div key={i} className="flex gap-2">
          <Input
            className="h-9"
            value={v}
            placeholder={placeholder}
            disabled={!isAdmin}
            onChange={(e) => setExtra({ [key]: extra[key].map((x, j) => (j === i ? e.target.value : x)) } as Partial<ExtraContacts>)}
          />
          {isAdmin && (
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" title="Убрать"
              onClick={() => setExtra({ [key]: extra[key].filter((_, j) => j !== i) } as Partial<ExtraContacts>)}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      ))}
      {isAdmin && extra[key].length < 10 && (
        <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs"
          onClick={() => setExtra({ [key]: [...extra[key], ""] } as Partial<ExtraContacts>)}>
          <Plus className="h-3.5 w-3.5" />{label}
        </Button>
      )}
    </div>
  )

  if (isLoading) {
    return (
      <div className="m-6 space-y-4 animate-pulse">
        <div className="h-8 w-64 bg-gray-200 rounded" />
        <div className="h-96 bg-gray-200 rounded" />
      </div>
    )
  }

  const logoSrc = org?.has_logo ? `${OrgAPI.ORG_LOGO_PATH}?v=${encodeURIComponent(org.updated_at || "")}` : null

  return (
    <div className="m-6 max-w-4xl space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600">
          <Building2 className="h-6 w-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Организация</h1>
          <p className="text-sm text-gray-500">Реквизиты и контакты вашей компании</p>
        </div>
      </div>

      {!isAdmin && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-700">
          Редактирование доступно только администратору.
        </div>
      )}

      <Card>
        <CardHeader className="p-4 pb-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle className="text-base">Основная информация</CardTitle>
              <CardDescription>Название, реквизиты и руководитель</CardDescription>
            </div>
            <button
              type="button"
              onClick={() => setLogoOpen(true)}
              title="Логотип — нажмите, чтобы открыть"
              className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white p-1 transition hover:ring-2 hover:ring-blue-200"
            >
              {logoSrc ? (
                <AuthenticatedAvatarImage src={logoSrc} alt="Логотип" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="flex flex-col items-center text-xs text-gray-400">
                  <ImageIcon className="mb-0.5 h-5 w-5" />
                  {isAdmin ? "Загрузить логотип" : "Нет логотипа"}
                </span>
              )}
            </button>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 p-4 pt-0 md:grid-cols-2">
          {field("name", "Название (отображаемое)", "KUB Travel")}
          {field("legal_name", "Юридическое название", "ТОО «...»")}
          {field("bin", "БИН", "123456789012")}
          {field("activity_type", "Вид деятельности", "Визовые и туристические услуги")}
          {field("director_name", "ФИО руководителя", "Фамилия Имя Отчество")}
          {field("address", "Адрес", "г. Алматы, ул. ...")}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-base">Контакты</CardTitle>
          <CardDescription>Контактное лицо, телефоны, почта и сайты</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 p-4 pt-0">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {field("contact_person_name", "Контактное лицо — ФИО", "Фамилия Имя")}
            {field("contact_person_phone", "Контактное лицо — телефон", "+7 (700) 000-00-00")}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="space-y-1.5">
              {field("phone", "Телефоны", "+7 (700) 000-00-00")}
              {listEditor("phones", "Ещё телефон", "+7 (700) 000-00-00")}
            </div>
            <div className="space-y-1.5">
              {field("email", "Email", "info@company.kz")}
              {listEditor("emails", "Ещё email", "sales@company.kz")}
            </div>
            <div className="space-y-1.5">
              {field("website", "Сайты", "https://company.kz")}
              {listEditor("websites", "Ещё сайт", "https://...")}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-base">Социальные сети</CardTitle>
          <CardDescription>Основные аккаунты и дополнительные (ещё номера WhatsApp, Telegram, Instagram…)</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 p-4 pt-0">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {field("whatsapp", "WhatsApp", "77001234567")}
            {field("telegram", "Telegram", "@company")}
            {field("instagram", "Instagram", "@company")}
            {field("tiktok", "TikTok", "@company")}
          </div>
          <div className="space-y-1.5">
            {extra.socials.map((s, i) => {
              const opt = SOCIAL_OPTIONS.find((o) => o.value === s.network)
              return (
                <div key={i} className="flex gap-2">
                  <select
                    className="h-9 w-36 shrink-0 rounded-md border bg-white px-2 text-sm"
                    value={s.network}
                    disabled={!isAdmin}
                    onChange={(e) => setExtra({ socials: extra.socials.map((x, j) => (j === i ? { ...x, network: e.target.value } : x)) })}
                  >
                    {SOCIAL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  <Input
                    className="h-9"
                    value={s.value}
                    placeholder={opt?.placeholder}
                    disabled={!isAdmin}
                    onChange={(e) => setExtra({ socials: extra.socials.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })}
                  />
                  {isAdmin && (
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" title="Убрать"
                      onClick={() => setExtra({ socials: extra.socials.filter((_, j) => j !== i) })}>
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              )
            })}
            {isAdmin && extra.socials.length < 20 && (
              <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs"
                onClick={() => setExtra({ socials: [...extra.socials, { network: "whatsapp", value: "" }] })}>
                <Plus className="h-3.5 w-3.5" />Добавить аккаунт
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {isAdmin && (
        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? "Сохранение..." : "Сохранить изменения"}
          </Button>
        </div>
      )}

      <PhotoDialog
        open={logoOpen}
        onOpenChange={setLogoOpen}
        title="Логотип организации"
        src={logoSrc}
        fallback="Нет логотипа"
        accept="image/jpeg,image/png,image/webp,image/svg+xml"
        hint={isAdmin ? "JPG, PNG, WEBP или SVG, до 5 МБ" : undefined}
        canEdit={isAdmin}
        busy={logoBusy}
        onUpload={uploadLogo}
        onDelete={deleteLogo}
      />
    </div>
  )
}
