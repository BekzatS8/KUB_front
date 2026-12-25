"use client"

import { useState, useEffect, useCallback } from "react"
import { toast } from "sonner"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { CustomSelect } from "@/components/ui/custom-select"
import { Checkbox } from "@/components/ui/checkbox"
import {
  CheckCircle,
  XCircle,
  RefreshCw,
  FileText,
  Eye,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  Trash2,
} from "lucide-react"
import { getRoleCode } from "@/lib/auth"
import { getMe } from "@/src/api/auth.api"
import * as FeedAPI from "@/src/api/feed.api"
import * as UserRequestsAPI from "@/src/api/user-requests.api"
import type { UserApprovalRequest } from "@/src/api/user-requests.api"
import type { FeedChange, FeedEvent, FeedEventType } from "@/src/models/feed.model"
import { KIND_LABELS, detailsLine, entityLink } from "@/components/feed/feed-helpers"
import { FeedChanges, changedLabels, editedAtText, eventRev, isEditRequest } from "@/components/feed/feed-changes"
import { listDocumentTypes } from "@/src/api/documents.api"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import Link from "next/link"

const EVENT_TYPE_LABELS: Record<FeedEventType, string> = {
  pending_create_lead: "Создание лида",
  pending_edit_lead: "Редактирование лида",
  pending_delete_lead: "Удаление лида",
  pending_create_deal: "Создание сделки",
  pending_edit_deal: "Редактирование сделки",
  pending_delete_deal: "Удаление сделки",
  pending_create_client: "Создание клиента",
  pending_edit_client: "Редактирование клиента",
  pending_delete_client: "Удаление клиента",
  pending_create_document: "Создание документа",
  pending_edit_document: "Редактирование документа",
  pending_delete_document: "Удаление документа",
  pending_send_document: "Отправка документа на подпись",
  pending_review_document: "Документ на проверку",
  drive_delete: "Удаление в хранилище",
  pending_site_client: "Анкета клиента с сайта",
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Ожидает",
  approved: "Одобрено",
  rejected: "Отклонено",
}

const STATUS_BADGE_CLASS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
}

const USER_ACTION_LABELS: Record<string, string> = {
  create: "Создание пользователя",
  delete: "Удаление пользователя",
  update: "Редактирование пользователя",
}

// errorText достаёт понятное сообщение из ответа API (интерцептор кладёт
// message бэкенда в Error.message).
function errorText(err: any): string {
  return (
    err?.response?.data?.message ||
    err?.message ||
    "Неизвестная ошибка"
  )
}

// uniqueReasons склеивает причины в короткий список без повторов — в массовой
// операции обычно одна и та же причина на все заявки.
function uniqueReasons(reasons: string[]): string {
  return Array.from(new Set(reasons)).slice(0, 3).join("; ")
}

function formatPayloadPreview(type: FeedEventType, payload: Record<string, any>): string {
  switch (type) {
    case "pending_create_lead":
    case "pending_edit_lead":
    case "pending_delete_lead":
      return payload.title || "Без названия"
    case "pending_create_deal":
    case "pending_edit_deal":
    case "pending_delete_deal":
      return `${Number(payload.amount || 0).toLocaleString()} ${payload.currency || "KZT"}`
    case "pending_create_client":
    case "pending_edit_client":
    case "pending_delete_client": {
      const name = [payload.last_name, payload.first_name, payload.middle_name].filter(Boolean).join(" ")
      return name || payload.name || payload.legal_profile?.company_name || "Без имени"
    }
    case "pending_create_document":
    case "pending_edit_document":
    case "pending_delete_document":
      return payload.title || (payload.doc_type ? `Тип: ${payload.doc_type}` : "Документ")
    case "pending_site_client": {
      const name = payload.name || [payload.last_name, payload.first_name, payload.middle_name].filter(Boolean).join(" ")
      const who = `${name || "Без имени"}${payload.phone ? `, ${payload.phone}` : ""}`
      if (payload.anketa_rejected) return `${who} — анкета отклонена, карточка не заведена`
      if (payload.client_id)
        return `${who} — ${payload.client_created ? "заведена карточка" : "дополнена карточка"} клиента №${payload.client_id}`
      return `${who} — одобрить, чтобы завести клиента в CRM`
    }
    case "drive_delete": {
      const names: string[] = (payload.items || []).map((i: any) => i.name).filter(Boolean)
      const what = names.length > 3 ? `${names.slice(0, 3).join(", ")} и ещё ${names.length - 3}` : names.join(", ")
      return `${what}${payload.folder ? ` — из «${payload.folder}»` : ""}. Одобрить — оставить в корзине, отклонить — восстановить`
    }
    default:
      return ""
  }
}

// ─── Единый список Ленты (замечания 14.12.2026) ───────────────────────────────

type FeedRow = {
  key: string
  source: "request" | "user_request" | "event"
  id: number
  category: string
  kind: string
  status: string
  title: string
  actor_name: string
  reviewer_name?: string
  entity_id?: number
  details: Record<string, any>
  raw?: any
  created_at: string
}

const PAGE_SIZE = 30

const CATEGORY_LABELS: Record<string, string> = {
  document: "Документы",
  client: "Клиенты",
  deal: "Сделки",
  lead: "Лиды",
  employee: "Сотрудники",
  user: "Пользователи",
  drive: "Хранилище",
}

const CATEGORY_CLASS: Record<string, string> = {
  document: "bg-indigo-50 text-indigo-700 border-indigo-200",
  client: "bg-teal-50 text-teal-700 border-teal-200",
  deal: "bg-purple-50 text-purple-700 border-purple-200",
  lead: "bg-blue-50 text-blue-700 border-blue-200",
  employee: "bg-amber-50 text-amber-700 border-amber-200",
  user: "bg-orange-50 text-orange-700 border-orange-200",
  drive: "bg-slate-50 text-slate-700 border-slate-200",
}

function rowAction(r: FeedRow): string {
  if (r.source === "request") return EVENT_TYPE_LABELS[r.kind as FeedEventType] || r.kind
  if (r.source === "user_request") return USER_ACTION_LABELS[r.raw?.action] || "Заявка по пользователю"
  return KIND_LABELS[r.kind] || r.kind
}

function rowLink(r: FeedRow): string | null {
  if (r.source === "event") return entityLink(r)
  // Анкета с сайта: карточки клиента ещё нет, в записи — номер лида.
  // После одобрения в записи есть номер карточки — ведём на клиента.
  if (r.source === "request" && r.kind === "pending_site_client") {
    const clientId = r.raw?.payload?.client_id
    if (clientId) return `/clients/${clientId}`
    return r.entity_id ? `/leads/${r.entity_id}` : null
  }
  if (r.source === "request" && r.category === "client" && r.entity_id && !r.kind.includes("delete"))
    return `/clients/${r.entity_id}`
  return null
}

function pageWindow(page: number, pages: number): (number | "…")[] {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages))
  const list = Array.from(set).sort((a, b) => a - b)
  const out: (number | "…")[] = []
  list.forEach((p, i) => {
    if (i > 0 && p - (list[i - 1] as number) > 1) out.push("…")
    out.push(p)
  })
  return out
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function FeedPage() {
  const [user, setUser] = useState<any>(null)
  const [rows, setRows] = useState<FeedRow[]>([])
  const [total, setTotal] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)
  const [canSeeEvents, setCanSeeEvents] = useState(false)
  // Удаление из ленты — только админ (21.12.2026): отмеченные строки (key).
  const [canDelete, setCanDelete] = useState(false)
  const [delKeys, setDelKeys] = useState<Set<string>>(new Set())
  const [confirmDel, setConfirmDel] = useState<"selected" | "all" | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)

  // Фильтры
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("")
  const [source, setSource] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [docTitles, setDocTitles] = useState<Record<string, string>>({})

  const [selectedEvent, setSelectedEvent] = useState<FeedEvent | null>(null)
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false)
  const [eventToReject, setEventToReject] = useState<FeedEvent | null>(null)
  const [rejectReason, setRejectReason] = useState("")
  const [isProcessing, setIsProcessing] = useState(false)
  // Массовый выбор заявок (#3): отдельные наборы id для feed-событий и
  // пользовательских заявок, т.к. это разные сущности с разными endpoint'ами.
  const [selectedFeedIds, setSelectedFeedIds] = useState<Set<string>>(new Set())
  // Поля заявки, которые после её отправки уже изменил кто-то ещё.
  const [conflict, setConflict] = useState<{ event: FeedEvent; fields: FeedChange[] } | null>(null)
  const [selectedUserIds, setSelectedUserIds] = useState<Set<number>>(new Set())
  const [bulkProcessing, setBulkProcessing] = useState(false)
  const [isBulkRejectOpen, setIsBulkRejectOpen] = useState(false)
  const [bulkRejectReason, setBulkRejectReason] = useState("")

  const [selectedUserRequest, setSelectedUserRequest] = useState<UserApprovalRequest | null>(null)
  const [isUserRequestDetailOpen, setIsUserRequestDetailOpen] = useState(false)
  const [isUserRejectDialogOpen, setIsUserRejectDialogOpen] = useState(false)
  const [userRequestToReject, setUserRequestToReject] = useState<UserApprovalRequest | null>(null)
  const [userRejectReason, setUserRejectReason] = useState("")

  const roleCode = getRoleCode(user)
  const isAdmin = roleCode === "system_admin"
  // Одобряют/отклоняют заявки ленты админ И руководство (бэкенд тоже это требует,
  // обратная связь 09.09.2026). Остальные видят лишь свои заявки без кнопок.
  const isElevated = isAdmin || roleCode === "management"

  useEffect(() => {
    getMe().then(setUser).catch(() => {})
    listDocumentTypes()
      .then((list) => {
        const map: Record<string, string> = {}
        for (const t of list || []) if (t.doc_type && t.title_ru) map[t.doc_type] = t.title_ru
        setDocTitles(map)
      })
      .catch(() => {})
  }, [])

  // Поиск — с задержкой, чтобы не дёргать сервер на каждую букву.
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 350)
    return () => clearTimeout(t)
  }, [query])

  const fetchPage = useCallback(async (p: number) => {
    setIsLoading(true)
    try {
      const res = await FeedAPI.listFeedAll({
        page: p, size: PAGE_SIZE,
        q: search || undefined,
        category: category || undefined,
        source: source || undefined,
        status: statusFilter || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      })
      setRows((res.data || []) as FeedRow[])
      setTotal(res.total || 0)
      setPendingCount(res.pending || 0)
      setCanSeeEvents(!!res.can_see_events)
      setCanDelete(!!res.can_delete)
      setPage(p)
      setDelKeys(new Set())
      setSelectedFeedIds(new Set())
      setSelectedUserIds(new Set())
    } catch (err: any) {
      toast.error(errorText(err))
    } finally {
      setIsLoading(false)
    }
  }, [search, category, source, statusFilter, dateFrom, dateTo])

  // Любой фильтр — с первой страницы.
  useEffect(() => { fetchPage(1) }, [fetchPage])

  const reload = () => fetchPage(page)

  const resetFilters = () => {
    setQuery(""); setSearch(""); setCategory(""); setSource(""); setStatusFilter(""); setDateFrom(""); setDateTo("")
  }
  const hasFilters = !!(search || category || source || statusFilter || dateFrom || dateTo)

  // Заявки текущей страницы в формате окон подробностей.
  const events: FeedEvent[] = rows.filter((r) => r.source === "request").map((r) => r.raw as FeedEvent)
  const userRequests: UserApprovalRequest[] = rows.filter((r) => r.source === "user_request").map((r) => r.raw as UserApprovalRequest)

  // ── Handlers ─────────────────────────────────────────────────────────────────
  const handleApprove = async (event: FeedEvent, force = false) => {
    setIsProcessing(true)
    try {
      await FeedAPI.approveFeedEvent(event.id, { rev: eventRev(event), force })
      toast.success("Запрос одобрен и выполнен")
      setConflict(null)
      reload()
      setIsDetailOpen(false)
    } catch (err: any) {
      const code = err?.response?.data?.error_code
      if (code === "FEED_FIELDS_CHANGED") {
        setIsDetailOpen(false) // иначе предупреждение окажется под окном «Детали»
        setConflict({ event, fields: err.response.data.details || [] })
        return
      }
      if (code === "FEED_EVENT_STALE") {
        setConflict(null)
        setIsDetailOpen(false)
        reload()
      }
      toast.error(err?.message || "Ошибка при одобрении")
    } finally {
      setIsProcessing(false)
    }
  }

  const openRejectDialog = (event: FeedEvent) => {
    setEventToReject(event)
    setRejectReason("")
    setIsRejectDialogOpen(true)
  }

  const handleReject = async () => {
    if (!eventToReject) return
    setIsProcessing(true)
    try {
      await FeedAPI.rejectFeedEvent(eventToReject.id, rejectReason || undefined, eventRev(eventToReject))
      toast.success("Запрос отклонён")
      reload()
      setIsDetailOpen(false)
    } catch (err: any) {
      if (err?.response?.data?.error_code === "FEED_EVENT_STALE") {
        setIsDetailOpen(false)
        reload()
      }
      toast.error(err?.message || "Ошибка при отклонении")
    } finally {
      setIsProcessing(false)
      setIsRejectDialogOpen(false)
      setEventToReject(null)
    }
  }

  const handleApproveUserRequest = async (req: UserApprovalRequest) => {
    setIsProcessing(true)
    try {
      await UserRequestsAPI.approveUserRequest(req.id)
      toast.success("Заявка одобрена и выполнена")
      reload()
      setIsUserRequestDetailOpen(false)
    } catch (err: any) {
      toast.error(err?.message || "Ошибка при одобрении")
    } finally {
      setIsProcessing(false)
    }
  }

  const handleRejectUserRequest = async () => {
    if (!userRequestToReject) return
    setIsProcessing(true)
    try {
      await UserRequestsAPI.rejectUserRequest(userRequestToReject.id, userRejectReason || undefined)
      toast.success("Заявка отклонена")
      reload()
      setIsUserRequestDetailOpen(false)
    } catch (err: any) {
      toast.error(err?.message || "Ошибка при отклонении")
    } finally {
      setIsProcessing(false)
      setIsUserRejectDialogOpen(false)
      setUserRequestToReject(null)
      setUserRejectReason("")
    }
  }

  // ── Массовый выбор и действия (#3) — в пределах текущей страницы ─────────────
  const pendingFeedIds = events.filter((e) => e.status === "pending").map((e) => e.id)
  const pendingUserIds = isAdmin ? userRequests.filter((r) => r.status === "pending").map((r) => r.id) : []
  const totalSelected = selectedFeedIds.size + selectedUserIds.size
  const totalPending = pendingFeedIds.length + pendingUserIds.length
  const allSelected = totalPending > 0 && totalSelected === totalPending

  const toggleFeedSelected = (id: string) =>
    setSelectedFeedIds((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  const toggleUserSelected = (id: number) =>
    setSelectedUserIds((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  const clearSelection = () => {
    setSelectedFeedIds(new Set())
    setSelectedUserIds(new Set())
  }
  const toggleSelectAll = () => {
    if (allSelected) {
      clearSelection()
    } else {
      setSelectedFeedIds(new Set(pendingFeedIds))
      setSelectedUserIds(new Set(pendingUserIds))
    }
  }

  // ── Удаление из ленты (админ) ──
  const deletableRows = rows.filter((r) => r.status !== "pending")
  const allMarked = rows.length > 0 && deletableRows.every((r) => delKeys.has(r.key)) && (totalPending === 0 || allSelected)
  const toggleDelKey = (key: string) =>
    setDelKeys((prev) => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  const toggleMarkAll = () => {
    if (allMarked) {
      setDelKeys(new Set())
      clearSelection()
    } else {
      setDelKeys(new Set(deletableRows.map((r) => r.key)))
      setSelectedFeedIds(new Set(pendingFeedIds))
      setSelectedUserIds(new Set(pendingUserIds))
    }
  }
  const doDeleteFromFeed = async () => {
    if (!confirmDel) return
    setDeleting(true)
    try {
      const res = confirmDel === "all"
        ? await FeedAPI.clearFeed()
        : await FeedAPI.hideFeedItems(rows.filter((r) => delKeys.has(r.key)).map((r) => ({ source: r.source, id: Number(r.id) })))
      toast.success(`Удалено из ленты: ${res.hidden}` + (res.skipped_pending ? ` · ожидающие решения заявки оставлены: ${res.skipped_pending}` : ""))
      setConfirmDel(null)
      fetchPage(confirmDel === "all" ? 1 : page)
    } catch (err: any) {
      toast.error(errorText(err))
    } finally {
      setDeleting(false)
    }
  }

  const handleBulkApprove = async () => {
    if (totalSelected === 0) return
    setBulkProcessing(true)
    let ok = 0
    const errors: string[] = []
    try {
      // От старых к новым: если по одной записи несколько заявок, последней
      // применяется самая свежая.
      const ordered = events.filter((e) => selectedFeedIds.has(e.id)).sort((a, b) => Number(a.id) - Number(b.id))
      for (const e of ordered) {
        try { await FeedAPI.approveFeedEvent(e.id, { rev: eventRev(e) }); ok++ } catch (err: any) { errors.push(errorText(err)) }
      }
      for (const id of selectedUserIds) {
        try { await UserRequestsAPI.approveUserRequest(id); ok++ } catch (err: any) { errors.push(errorText(err)) }
      }
      // Причина отказа обязана быть видна: раньше показывался только счётчик
      // «с ошибкой: N», и админ не знал, что чинить.
      if (errors.length) {
        toast.error(`Одобрено: ${ok}, с ошибкой: ${errors.length}`, { description: uniqueReasons(errors) })
      } else {
        toast.success(`Одобрено: ${ok}`)
      }
      clearSelection()
      reload()
    } finally {
      setBulkProcessing(false)
    }
  }

  const handleBulkReject = async () => {
    if (totalSelected === 0) return
    setBulkProcessing(true)
    let ok = 0
    let failed = 0
    const reason = bulkRejectReason.trim() || undefined
    const errors: string[] = []
    try {
      for (const e of events.filter((ev) => selectedFeedIds.has(ev.id))) {
        try { await FeedAPI.rejectFeedEvent(e.id, reason, eventRev(e)); ok++ } catch (err: any) { failed++; errors.push(errorText(err)) }
      }
      for (const id of selectedUserIds) {
        try { await UserRequestsAPI.rejectUserRequest(id, reason); ok++ } catch (err: any) { failed++; errors.push(errorText(err)) }
      }
      if (failed) {
        toast.error(`Отклонено: ${ok}, с ошибкой: ${failed}`, { description: uniqueReasons(errors) })
      } else {
        toast.success(`Отклонено: ${ok}`)
      }
      clearSelection()
      setIsBulkRejectOpen(false)
      setBulkRejectReason("")
      reload()
    } finally {
      setBulkProcessing(false)
    }
  }

  const openDetails = (r: FeedRow) => {
    if (r.source === "request") { setSelectedEvent(r.raw as FeedEvent); setIsDetailOpen(true) }
    else if (r.source === "user_request") { setSelectedUserRequest(r.raw as UserApprovalRequest); setIsUserRequestDetailOpen(true) }
  }

  const rowTitle = (r: FeedRow): string => {
    if (r.source === "request") return formatPayloadPreview(r.kind as FeedEventType, r.raw?.payload || {})
    if (r.source === "event" && r.category === "document" && docTitles[r.title]) return docTitles[r.title]
    return r.title
  }

  const rowDetails = (r: FeedRow): string[] => {
    if (r.source === "event") return detailsLine(r, docTitles)
    const parts: string[] = []
    if (r.source === "request" && r.category === "document" && r.raw?.payload?.doc_type)
      parts.push(docTitles[r.raw.payload.doc_type] || r.raw.payload.doc_type)
    if (r.source === "request" && r.kind === "pending_site_client" && r.raw?.payload?.lead_id)
      parts.push(`Лид №${r.raw.payload.lead_id}`)
    if (r.source === "request" && isEditRequest(r.kind)) {
      const changed = changedLabels(r.raw?.payload)
      if (changed) parts.push(changed)
    }
    if (r.raw?.reject_reason) parts.push(`Причина отказа: ${r.raw.reject_reason}`)
    return parts
  }

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const categoryOptions = [
    { value: "", label: "Все категории" },
    ...Object.entries(CATEGORY_LABELS)
      .filter(([k]) => canSeeEvents || k !== "employee")
      .map(([value, label]) => ({ value, label })),
  ]
  const statusOptions = [
    { value: "", label: "Все статусы" },
    { value: "pending", label: "Ожидают подтверждения" },
    { value: "approved", label: "Одобренные" },
    { value: "rejected", label: "Отклонённые" },
    ...(canSeeEvents ? [{ value: "done", label: "Выполненные действия" }] : []),
  ]

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <>
      <div className="space-y-4 m-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Лента событий</h1>
            <p className="text-slate-500 text-sm mt-0.5">
              {canSeeEvents
                ? "Всё, что происходит в CRM: заявки на одобрение, документы, клиенты, сделки, сотрудники, пользователи"
                : "Ваши запросы на подтверждение"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => { setStatusFilter("pending"); setSource("") }}
                className="rounded-full border border-yellow-200 bg-yellow-100 px-3 py-1 text-sm font-medium text-yellow-800 hover:bg-yellow-200"
              >
                {pendingCount} ожидает подтверждения
              </button>
            )}
            <Button variant="outline" size="icon" onClick={reload} disabled={isLoading}>
              <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {/* Фильтры */}
        <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск: клиент, сотрудник, документ, автор…"
              className="pl-8 h-9"
            />
          </div>
          <div className="w-44">
            <CustomSelect value={category} onChange={setCategory} placeholder="Категория" options={categoryOptions} />
          </div>
          {canSeeEvents && (
            <div className="w-48">
              <CustomSelect
                value={source}
                onChange={setSource}
                placeholder="Тип"
                options={[
                  { value: "", label: "Заявки и события" },
                  { value: "request", label: "Только заявки" },
                  { value: "event", label: "Только события" },
                ]}
              />
            </div>
          )}
          <div className="w-52">
            <CustomSelect value={statusFilter} onChange={setStatusFilter} placeholder="Статус" options={statusOptions} />
          </div>
          <div className="flex items-center gap-1.5 text-sm text-slate-500">
            <span>с</span>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9 w-[150px]" />
            <span>по</span>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9 w-[150px]" />
          </div>
          {hasFilters && (
            <Button variant="ghost" size="sm" className="h-9 text-slate-500" onClick={resetFilters}>
              <X className="h-4 w-4 mr-1" /> Сбросить
            </Button>
          )}
        </div>

        {/* Админ: отметить записи, удалить из ленты, очистить ленту (21.12.2026). */}
        {canDelete && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-slate-50 px-4 py-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Checkbox checked={allMarked} disabled={!rows.length} onCheckedChange={toggleMarkAll} />
              <span className="text-sm text-slate-600">{allMarked ? "Снять отметку" : "Отметить всё на странице"}</span>
            </label>
            {(delKeys.size > 0 || totalSelected > 0) && (
              <button className="text-sm text-slate-500 hover:text-slate-800" onClick={() => { setDelKeys(new Set()); clearSelection() }}>
                Снять отметку
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              {totalSelected > 0 && (
                <>
                  <span className="text-sm text-slate-600">Заявок: {totalSelected}</span>
                  <Button size="sm" className="bg-green-600 hover:bg-green-700" disabled={bulkProcessing} onClick={handleBulkApprove}>Одобрить</Button>
                  <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50" disabled={bulkProcessing} onClick={() => setIsBulkRejectOpen(true)}>Отклонить</Button>
                </>
              )}
              <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50" disabled={delKeys.size === 0} onClick={() => setConfirmDel("selected")}>
                <Trash2 className="h-4 w-4 mr-1" /> Удалить из ленты{delKeys.size > 0 ? ` (${delKeys.size})` : ""}
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setConfirmDel("all")}>Очистить ленту</Button>
            </div>
          </div>
        )}

        {/* Массовые действия (#3): выбрать ожидающие на странице и одобрить
            или отклонить одной кнопкой. */}
        {!canDelete && isElevated && totalPending > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-slate-50 px-4 py-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <Checkbox checked={allSelected} onCheckedChange={toggleSelectAll} />
              <span className="text-sm text-slate-600">
                {allSelected ? "Снять выделение" : "Выбрать все ожидающие на странице"} ({totalPending})
              </span>
            </label>
            {totalSelected > 0 && (
              <div className="flex items-center gap-2 sm:ml-auto">
                <span className="text-sm font-medium text-slate-700">Выбрано: {totalSelected}</span>
                <Button size="sm" className="bg-green-600 hover:bg-green-700" disabled={bulkProcessing} onClick={handleBulkApprove}>
                  Одобрить
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50"
                  disabled={bulkProcessing}
                  onClick={() => setIsBulkRejectOpen(true)}
                >
                  Отклонить
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Список */}
        <Card>
          <CardContent className="p-0">
            <Table className="min-w-[980px]">
              <TableHeader>
                <TableRow>
                  {(isElevated || canDelete) && <TableHead className="w-8" />}
                  <TableHead className="w-[120px]">Когда</TableHead>
                  <TableHead className="w-[130px]">Категория</TableHead>
                  <TableHead>Что сделано</TableHead>
                  <TableHead className="w-[200px]">Кто</TableHead>
                  <TableHead className="w-[150px] text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && !rows.length ? (
                  [...Array(8)].map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={isElevated || canDelete ? 6 : 5}><Skeleton className="h-8 w-full" /></TableCell>
                    </TableRow>
                  ))
                ) : !rows.length ? (
                  <TableRow>
                    <TableCell colSpan={isElevated || canDelete ? 6 : 5} className="py-14 text-center">
                      <FileText className="h-10 w-10 text-slate-200 mx-auto mb-3" />
                      <p className="text-slate-500 font-medium">Ничего не найдено</p>
                      <p className="text-slate-400 text-sm mt-1">
                        {hasFilters ? "Попробуйте изменить фильтры или поиск" : "Событий пока нет"}
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((r) => {
                    const href = rowLink(r)
                    const title = rowTitle(r)
                    const lines = rowDetails(r)
                    const isRequest = r.source !== "event"
                    const canAct = r.status === "pending" && (r.source === "request" ? isElevated : r.source === "user_request" && isAdmin)
                    const d = new Date(r.created_at)
                    return (
                      <TableRow key={r.key} className={`${isLoading ? "opacity-60" : ""} ${r.status === "pending" ? "bg-yellow-50/60" : ""}`}>
                        {(isElevated || canDelete) && (
                          <TableCell className="align-top">
                            {canAct ? (
                              r.source === "request" ? (
                                <Checkbox checked={selectedFeedIds.has(r.raw.id)} onCheckedChange={() => toggleFeedSelected(r.raw.id)} />
                              ) : (
                                <Checkbox checked={selectedUserIds.has(r.raw.id)} onCheckedChange={() => toggleUserSelected(r.raw.id)} />
                              )
                            ) : canDelete && r.status !== "pending" ? (
                              <Checkbox checked={delKeys.has(r.key)} onCheckedChange={() => toggleDelKey(r.key)} />
                            ) : null}
                          </TableCell>
                        )}
                        <TableCell className="align-top whitespace-nowrap text-xs text-slate-600">
                          <div className="font-medium text-slate-800">{d.toLocaleDateString("ru-RU")}</div>
                          <div>{d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</div>
                        </TableCell>
                        <TableCell className="align-top">
                          <span className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${CATEGORY_CLASS[r.category] || CATEGORY_CLASS.drive}`}>
                            {CATEGORY_LABELS[r.category] || r.category}
                          </span>
                        </TableCell>
                        <TableCell className="align-top">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-semibold text-slate-900">{rowAction(r)}</span>
                            {isRequest && (
                              <Badge className={`text-[11px] px-1.5 py-0 ${STATUS_BADGE_CLASS[r.status]}`}>
                                {r.status === "pending" ? "Заявка ожидает" : STATUS_LABELS[r.status]}
                              </Badge>
                            )}
                            {r.source === "request" && r.status === "pending" && editedAtText(r.raw?.payload) && (
                              <span className="text-[11px] text-slate-500">{editedAtText(r.raw?.payload)}</span>
                            )}
                          </div>
                          <div className="mt-0.5 text-sm">
                            {href ? (
                              <Link href={href} className="text-blue-700 hover:underline">{title || "—"}</Link>
                            ) : (
                              <span className="text-slate-700">{title || "—"}</span>
                            )}
                          </div>
                          {lines.length > 0 && <p className="mt-0.5 text-xs text-slate-500">{lines.join(" · ")}</p>}
                        </TableCell>
                        <TableCell className="align-top text-xs text-slate-600">
                          <div className="text-slate-800">
                            {r.actor_name || (r.kind === "document_signed" ? "Клиент / сотрудник" : "Система")}
                          </div>
                          {isRequest && r.reviewer_name && r.status !== "pending" && (
                            <div>{r.status === "approved" ? "Одобрил" : "Отклонил"}: {r.reviewer_name}</div>
                          )}
                        </TableCell>
                        <TableCell className="align-top text-right">
                          {isRequest && (
                            <div className="flex justify-end gap-1">
                              {canAct && (
                                <>
                                  <Button
                                    size="icon" variant="ghost" title="Одобрить"
                                    className="h-8 w-8 text-green-600 hover:bg-green-50"
                                    disabled={isProcessing}
                                    onClick={() => r.source === "request" ? handleApprove(r.raw) : handleApproveUserRequest(r.raw)}
                                  >
                                    <CheckCircle className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    size="icon" variant="ghost" title="Отклонить"
                                    className="h-8 w-8 text-red-600 hover:bg-red-50"
                                    disabled={isProcessing}
                                    onClick={() => {
                                      if (r.source === "request") openRejectDialog(r.raw)
                                      else { setUserRequestToReject(r.raw); setUserRejectReason(""); setIsUserRejectDialogOpen(true) }
                                    }}
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                              <Button size="sm" variant="outline" className="h-8" onClick={() => openDetails(r)}>
                                <Eye className="h-3.5 w-3.5 mr-1" /> Детали
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Страницы */}
        {total > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-slate-600">
            <span>
              Показано {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} из {total}
            </span>
            {pages > 1 && (
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-8 w-8" disabled={page <= 1 || isLoading} onClick={() => fetchPage(page - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                {pageWindow(page, pages).map((p, i) =>
                  p === "…" ? (
                    <span key={`gap-${i}`} className="px-1 text-slate-400">…</span>
                  ) : (
                    <Button
                      key={p}
                      variant={p === page ? "default" : "outline"}
                      size="sm"
                      className="h-8 min-w-8 px-2"
                      disabled={isLoading}
                      onClick={() => fetchPage(p)}
                    >
                      {p}
                    </Button>
                  )
                )}
                <Button variant="outline" size="icon" className="h-8 w-8" disabled={page >= pages || isLoading} onClick={() => fetchPage(page + 1)}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <AlertDialog open={!!conflict} onOpenChange={(open) => { if (!open) setConflict(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Эти данные уже изменили</AlertDialogTitle>
            <AlertDialogDescription>
              После отправки заявки в карточке поменяли те же поля. Если одобрить, останутся значения из заявки.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="divide-y rounded-lg border text-sm">
            {conflict?.fields.map((f) => (
              <div key={f.field} className="px-3 py-2">
                <p className="font-medium text-slate-900">{f.label}</p>
                <p className="text-slate-600">Сейчас: {f.now_text || "пусто"}</p>
                <p className="text-slate-600">В заявке: {f.new_text || "пусто"}</p>
              </div>
            ))}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              disabled={isProcessing}
              onClick={(e) => { e.preventDefault(); if (conflict) handleApprove(conflict.event, true) }}
            >
              Всё равно одобрить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Feed event detail dialog ─────────────────────────────────────────── */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedEvent && EVENT_TYPE_LABELS[selectedEvent.type]}</DialogTitle>
          </DialogHeader>
          {selectedEvent && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge className={STATUS_BADGE_CLASS[selectedEvent.status]}>
                  {STATUS_LABELS[selectedEvent.status]}
                </Badge>
                {selectedEvent.resource_id && (
                  <Badge variant="outline">ID записи: {selectedEvent.resource_id}</Badge>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-slate-500">Автор запроса</p>
                  <p className="font-medium">{selectedEvent.requestor_name || `#${selectedEvent.requestor_id}`}</p>
                </div>
                <div>
                  <p className="text-slate-500">Дата создания</p>
                  <p className="font-medium">{new Date(selectedEvent.created_at).toLocaleString("ru-RU")}</p>
                </div>
                {selectedEvent.admin_name && selectedEvent.status !== "pending" && (
                  <div>
                    <p className="text-slate-500">{selectedEvent.status === "approved" ? "Одобрил" : "Отклонил"}</p>
                    <p className="font-medium">{selectedEvent.admin_name}</p>
                  </div>
                )}
                {selectedEvent.reject_reason && (
                  <div className="col-span-2">
                    <p className="text-red-500">Причина отказа</p>
                    <p className="font-medium">{selectedEvent.reject_reason}</p>
                  </div>
                )}
              </div>
              {selectedEvent.type === "pending_site_client" ? (
                <div>
                  <p className="text-sm font-semibold text-slate-700 mb-2">Анкета клиента</p>
                  <p className="text-xs text-slate-500 mb-2">
                    Одобрить — клиент появится в разделе «Клиенты» с этими данными (если карточка с таким ИИН, телефоном или почтой уже есть — она дополнится анкетой).
                    {selectedEvent.payload?.lead_id ? ` Лид №${selectedEvent.payload.lead_id} уже создан.` : ""}
                  </p>
                  <div className="rounded-lg border divide-y text-sm">
                    {[
                      ["ФИО", selectedEvent.payload?.name],
                      ["Телефон", selectedEvent.payload?.phone],
                      ["Почта", selectedEvent.payload?.email],
                      ...((selectedEvent.payload?.fields || []) as { label: string; value: string }[])
                        .filter((f) => f.label !== "Отчество")
                        .map((f) => [f.label, f.value]),
                    ]
                      .filter(([, v]) => v)
                      .map(([label, value]) => (
                        <div key={String(label)} className="grid grid-cols-[180px_1fr] gap-3 px-3 py-1.5">
                          <span className="text-slate-500">{label}</span>
                          <span className="text-slate-900 whitespace-pre-wrap break-words">{String(value)}</span>
                        </div>
                      ))}
                  </div>
                </div>
              ) : isEditRequest(selectedEvent.type) ? (
                <FeedChanges event={selectedEvent} />
              ) : (
              <div>
                <p className="text-sm font-semibold text-slate-700 mb-2">Данные запроса</p>
                <div className="bg-slate-50 rounded-lg p-3 text-xs font-mono overflow-auto max-h-64">
                  {Object.entries(selectedEvent.payload).map(([key, value]) => {
                    if (value === null || value === undefined || value === "") return null
                    if (typeof value === "object") return null
                    return (
                      <div key={key} className="flex gap-2 py-0.5">
                        <span className="text-slate-500 shrink-0">{key}:</span>
                        <span className="text-slate-900 break-all">{String(value)}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
              )}
              {isElevated && selectedEvent.status === "pending" && (
                <div className="flex gap-2 pt-2 border-t">
                  <Button
                    className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                    onClick={() => handleApprove(selectedEvent)}
                    disabled={isProcessing}
                  >
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Одобрить и выполнить
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1"
                    onClick={() => openRejectDialog(selectedEvent)}
                    disabled={isProcessing}
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    Отклонить
                  </Button>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDetailOpen(false)}>Закрыть</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Feed event reject dialog ─────────────────────────────────────────── */}
      <AlertDialog open={isRejectDialogOpen} onOpenChange={setIsRejectDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Отклонить запрос?</AlertDialogTitle>
            <AlertDialogDescription>
              Укажите причину отклонения (необязательно).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label htmlFor="reject-reason">Причина отказа</Label>
            <Textarea
              id="reject-reason"
              placeholder="Укажите причину отклонения..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="mt-1"
              rows={3}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={handleReject} className="bg-red-600 hover:bg-red-700" disabled={isProcessing}>
              Отклонить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Массовое отклонение (#3): одна причина на все выбранные заявки. */}
      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && !deleting && setConfirmDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmDel === "all" ? "Очистить ленту?" : `Удалить из ленты: ${delKeys.size}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDel === "all"
                ? "Из ленты уйдут все события и рассмотренные заявки. Заявки, которые ждут решения, останутся."
                : "Отмеченные записи пропадут из ленты у всех."}{" "}
              Сами документы, клиенты, сделки и сотрудники не удаляются.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Отмена</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" disabled={deleting} onClick={(e) => { e.preventDefault(); doDeleteFromFeed() }}>
              {confirmDel === "all" ? "Очистить" : "Удалить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isBulkRejectOpen} onOpenChange={setIsBulkRejectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Отклонить выбранные ({totalSelected})?</AlertDialogTitle>
            <AlertDialogDescription>
              Причина будет применена ко всем выбранным заявкам (необязательно).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label htmlFor="bulk-reject-reason">Причина отказа</Label>
            <Textarea
              id="bulk-reject-reason"
              placeholder="Укажите причину отклонения..."
              value={bulkRejectReason}
              onChange={(e) => setBulkRejectReason(e.target.value)}
              className="mt-1"
              rows={3}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkProcessing}>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkReject} className="bg-red-600 hover:bg-red-700" disabled={bulkProcessing}>
              Отклонить {totalSelected}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── User request detail dialog ───────────────────────────────────────── */}
      <Dialog open={isUserRequestDetailOpen} onOpenChange={setIsUserRequestDetailOpen}>
        <DialogContent className="max-w-xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedUserRequest && (USER_ACTION_LABELS[selectedUserRequest.action] || selectedUserRequest.action)}
            </DialogTitle>
          </DialogHeader>
          {selectedUserRequest && (
            <div className="space-y-4">
              <Badge className={STATUS_BADGE_CLASS[selectedUserRequest.status]}>
                {STATUS_LABELS[selectedUserRequest.status]}
              </Badge>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {isAdmin && (
                  <div>
                    <p className="text-slate-500">Автор запроса</p>
                    <p className="font-medium">{selectedUserRequest.requester_name || `#${selectedUserRequest.requester_id}`}</p>
                  </div>
                )}
                <div>
                  <p className="text-slate-500">Дата создания</p>
                  <p className="font-medium">{new Date(selectedUserRequest.created_at).toLocaleString("ru-RU")}</p>
                </div>
                {selectedUserRequest.target_user_name && (
                  <div>
                    <p className="text-slate-500">Пользователь</p>
                    <p className="font-medium">{selectedUserRequest.target_user_name}</p>
                  </div>
                )}
                {selectedUserRequest.reviewer_name && selectedUserRequest.status !== "pending" && (
                  <div>
                    <p className="text-slate-500">{selectedUserRequest.status === "approved" ? "Одобрил" : "Отклонил"}</p>
                    <p className="font-medium">{selectedUserRequest.reviewer_name}</p>
                  </div>
                )}
                {selectedUserRequest.reject_reason && (
                  <div className="col-span-2">
                    <p className="text-red-500">Причина отказа</p>
                    <p className="font-medium">{selectedUserRequest.reject_reason}</p>
                  </div>
                )}
              </div>
              {selectedUserRequest.request_data && (
                <div>
                  <p className="text-sm font-semibold text-slate-700 mb-2">Данные запроса</p>
                  {selectedUserRequest.action === "update" && (selectedUserRequest.request_data as any).before
                    ? (() => {
                        const after = selectedUserRequest.request_data as Record<string, any>
                        const before = after.before as Record<string, any>
                        const FIELD_LABELS: Record<string, string> = {
                          first_name: "Имя",
                          last_name: "Фамилия",
                          middle_name: "Отчество",
                          phone: "Телефон",
                          address: "Адрес",
                          extra_info: "Доп. информация",
                          bin_iin: "ИИН/БИН",
                        }
                        const changedRows = Object.entries(FIELD_LABELS).filter(([key]) => {
                          const oldVal = before[key] || ""
                          const newVal = after[key] || ""
                          return newVal !== "" && oldVal !== newVal
                        })
                        if (changedRows.length === 0) return (
                          <p className="text-xs text-slate-400">Нет изменений</p>
                        )
                        return (
                          <div className="rounded-lg border overflow-hidden text-sm">
                            <div className="grid grid-cols-3 bg-slate-100 px-3 py-2 font-medium text-slate-600 text-xs">
                              <div>Поле</div>
                              <div>Было</div>
                              <div>Стало</div>
                            </div>
                            {changedRows.map(([key, label]) => (
                              <div key={key} className="grid grid-cols-3 border-t px-3 py-2 text-xs">
                                <div className="text-slate-500 font-medium">{label}</div>
                                <div className="text-red-500">{before[key] || <span className="text-slate-300 italic">пусто</span>}</div>
                                <div className="text-green-700 font-medium">{after[key]}</div>
                              </div>
                            ))}
                          </div>
                        )
                      })()
                    : (
                      <div className="bg-slate-50 rounded-lg p-3 text-xs font-mono overflow-auto max-h-48">
                        {Object.entries(selectedUserRequest.request_data).map(([key, value]) => {
                          if (key === "password_hash" || key === "before" || value === null || value === undefined || value === "") return null
                          if (typeof value === "object") return null
                          return (
                            <div key={key} className="flex gap-2 py-0.5">
                              <span className="text-slate-500 shrink-0">{key}:</span>
                              <span className="text-slate-900 break-all">{String(value)}</span>
                            </div>
                          )
                        })}
                      </div>
                    )
                  }
                </div>
              )}
              {isAdmin && selectedUserRequest.status === "pending" && (
                <div className="flex gap-2 pt-2 border-t">
                  <Button
                    className="flex-1 bg-green-600 hover:bg-green-700 text-white"
                    onClick={() => handleApproveUserRequest(selectedUserRequest)}
                    disabled={isProcessing}
                  >
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Одобрить и выполнить
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1"
                    onClick={() => {
                      setUserRequestToReject(selectedUserRequest)
                      setUserRejectReason("")
                      setIsUserRejectDialogOpen(true)
                    }}
                    disabled={isProcessing}
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    Отклонить
                  </Button>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsUserRequestDetailOpen(false)}>Закрыть</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── User request reject dialog ───────────────────────────────────────── */}
      <AlertDialog open={isUserRejectDialogOpen} onOpenChange={setIsUserRejectDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Отклонить заявку?</AlertDialogTitle>
            <AlertDialogDescription>Укажите причину отклонения (необязательно).</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label htmlFor="user-reject-reason">Причина отказа</Label>
            <Textarea
              id="user-reject-reason"
              placeholder="Укажите причину отклонения..."
              value={userRejectReason}
              onChange={(e) => setUserRejectReason(e.target.value)}
              className="mt-1"
              rows={3}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={handleRejectUserRequest} className="bg-red-600 hover:bg-red-700" disabled={isProcessing}>
              Отклонить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </>
  )
}
