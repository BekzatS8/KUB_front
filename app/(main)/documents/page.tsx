"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import { PaginationControls } from "@/components/ui/pagination-controls"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { CustomSelect } from "@/components/ui/custom-select"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogClose,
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
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    FileText,
    Plus,
    Download,
    Trash2,
    MoreHorizontal,
    RefreshCw,
    Eye,
    Send,
    Search,
    CheckCircle,
    XCircle,
    PenTool,
    ShieldCheck,
    ChevronsUpDown,
    Check,
    Mail,
    KeyRound,
    Loader2,
    FileCheck,
    Clock,
    AlertTriangle,
    ArrowRight,
    Upload,
    Link,
    Copy,
    ExternalLink,
    MessageCircle,
    Archive,
    ArchiveRestore,
    ArrowUp,
    ArrowDown,
    History,
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
    DEPARTMENT_SCOPES,
    canViewClientDocuments,
    departmentScopeLabel,
    departmentScopesForRole,
    type DocumentDepartmentScope,
} from "@/src/models/document-scopes"
import { format } from "date-fns"
import { ru } from "date-fns/locale"
import { toast } from "sonner"
import { getCurrentUser, getCurrentCompany, setCurrentUser, getRoleCode } from "@/lib/auth"
import { getMyPermissions } from "@/src/api/permissions.api"
import { ArchiveFilter, ArchiveFilterValue } from "@/components/ui/archive-filter";
import { CollapsibleFilter } from "@/components/ui/collapsible-filter";
import * as AuthAPI from "@/src/api/auth.api"
import * as ClientAPI from "@/src/api/clients.api"
import { ComboboxSelect } from "@/components/searchable-combobox"
import { useClientSearch } from "@/lib/use-client-search"
import * as DealsAPI from "@/src/api/deals.api"
import * as FeedAPI from "@/src/api/feed.api"
import {
    getDocuments,
    getDocumentsByDeal,
    getDocumentById,
    createDocumentFromClient,
    uploadDocument,
    downloadDocument,
    deleteDocument,
    submitDocument,
    reviewDocument,
    generateSignLink,
    startSign,
    getSignHistory,
    listDocumentTypes,
} from "@/src/api/documents.api"
import type { DocumentTemplate, SignHistoryEvent } from "@/src/api/documents.api"
import type { Document, DocType, DocStatus, SignStatus } from "@/src/models/documents.model"
import { PdfViewer } from "@/components/ui/pdf-viewer-simple"
import { getBranchOptions } from "@/src/api/branches.api"
import { TemplatePreviewModal } from "@/components/template-preview-modal"
import { SendForSignatureModal } from "@/components/send-for-signature-modal"
import UploadOwnDocumentModal from "@/components/upload-own-document-modal"

// ─── Constants ───────────────────────────────────────────────────

// Отделы на странице «Документы» (замечания 13.12.2026): кадры, юристы,
// контроль качества и руководство отсюда убраны — у них свои разделы.
const DOC_MENU_SCOPES: DocumentDepartmentScope[] = ['sales', 'visa', 'partner']

// Названия типов для документов, чей шаблон скрыт или ещё не загрузился с
// сервера. Основной источник — названия шаблонов с бэкенда (typeLabel ниже):
// раньше здесь были устаревшие подписи («Договор 50/50 (рус)», «АВР KUB
// Group»), а у новых типов показывался код (замечания 13.12.2026).
const docTypeLabels: Record<string, string> = {
    contract_paid_full_ru: "Договор 100%",
    contract_paid_50_50_ru: "Договор 50% + 50%",
    contract_ukaby_30_35_35: "Договор 30% + 35% + 35%",
    contract_language_courses: "Договор на обучение",
    contract_free_ru: "Договор (бесплатный)",
    addendum_c01_extension: "Доп. соглашение С-01 (продление сроков)",
    addendum_k01_korea: "Доп. соглашение К-01 (Корея)",
    addendum_korea: "Доп. соглашение (Корея)",
    refund_application: "Заявление на возврат",
    pause_application: "Заявление на паузу",
    avr_kub_group: "АВР",
    receipt_refund_full: "Расписка о получении полного возврата",
    receipt_refund_partial: "Расписка на частичный возврат",
    cancel_appointment: "Заявление об отмене записи",
    documents_handover_act: "Акт приёма-передачи документов",
    power_of_attorney_application: "Заявление на подачу по доверенности",
    visa_questionnaire: "Визовая анкета",
    termination_transfer: "Заявление на расторжение и перенос",
    termination_waiver: "Заявление на расторжение",
    contract_ukaby_visa: "Договор (визовые услуги)",
}

// Фолбэк для окна создания, если сервер не ответил списком шаблонов.
const creatableDocTypes: { value: string; label: string }[] = Object.entries(docTypeLabels)
    .filter(([value]) => !["contract_free_ru", "addendum_korea", "visa_questionnaire", "contract_ukaby_visa"].includes(value))
    .map(([value, label]) => ({ value, label }))

const statusLabels: Record<string, string> = {
    draft: "Черновик",
    under_review: "На проверке",
    approved: "Утвержден",
    returned: "Возвращён",
    sent_for_signature: "На подписи",
    signed: "Подписан",
    cancelled: "Отменён",
    revoked: "Отозван",
}

const statusColors: Record<string, string> = {
    draft: "bg-gray-100 text-gray-800",
    under_review: "bg-yellow-100 text-yellow-800",
    approved: "bg-green-100 text-green-800",
    returned: "bg-orange-100 text-orange-800",
    sent_for_signature: "bg-indigo-100 text-indigo-800",
    signed: "bg-blue-100 text-blue-800",
    cancelled: "bg-red-100 text-red-800",
    revoked: "bg-red-100 text-red-800",
}

const signStatusLabels: Record<string, string> = {
    pending: "Ожидание",
    approved: "Подтверждено",
    expired: "Истекло",
}

const signStatusColors: Record<string, string> = {
    pending: "bg-yellow-100 text-yellow-700",
    approved: "bg-green-100 text-green-700",
    expired: "bg-red-100 text-red-700",
}

// Extra keys by doc type
function getExtraDefaults(docType: string): Record<string, any> {
    switch (docType) {
        case "contract_paid_full_ru":
            return { CONTRACT_NUMBER: "", CONTRACT_DATE_TEXT: "" }
        case "contract_paid_50_50_ru":
            return { CONTRACT_NUMBER: "", CONTRACT_DATE_TEXT: "", PREPAY_AMOUNT_NUM: "", PREPAY_AMOUNT_TEXT: "" }
        case "contract_free_ru":
            return { CONTRACT_NUMBER: "", CONTRACT_DATE_TEXT: "" }
        case "refund_application":
            return { reason_code: "", REFUND_REASON_TEXT: "", REFUND_AMOUNT_NUM: "", REFUND_AMOUNT_TEXT: "" }
        case "pause_application":
            return { reason_code: "", PAUSE_REASON_TEXT: "", PAUSE_FROM_DATE: "", PAUSE_TO_DATE: "" }
        case "avr_kub_group":
            return {}
        case "receipt_refund_full":
            return { REFUND_AMOUNT_NUM: "", REFUND_AMOUNT_TEXT: "", REFUND_DATE: "" }
        case "receipt_refund_partial":
            return { REFUND_AMOUNT_NUM: "", REFUND_AMOUNT_TEXT: "", REFUND_DATE: "" }
        case "cancel_appointment":
            return { reason_code: "", CANCEL_DATE: "" }
        case "documents_handover_act":
            return { DOCS_PRESENT: "", HANDOVER_DATE: "" }
        case "visa_questionnaire":
            return {}
        case "termination_transfer":
            return { TERMINATION_DATE: "" }
        case "termination_waiver":
            return { TERMINATION_DATE: "" }
        case "contract_language_courses":
            return { CONTRACT_NUMBER: "", CONTRACT_DATE_TEXT: "" }
        case "addendum_korea":
            return { ADDENDUM_NUMBER: "", ADDENDUM_DATE: "" }
        default:
            return {}
    }
}

// Russian labels for extra fields
function getFieldLabel(key: string): string {
    const labels: Record<string, string> = {
        CONTRACT_NUMBER: "Номер договора",
        CONTRACT_DATE_TEXT: "Дата договора",
        PREPAY_AMOUNT_NUM: "Сумма предоплаты (цифрами)",
        PREPAY_AMOUNT_TEXT: "Сумма предоплаты (текстом)",
        reason_code: "Код причины",
        REFUND_REASON_TEXT: "Причина возврата",
        REFUND_AMOUNT_NUM: "Сумма возврата (цифрами)",
        REFUND_AMOUNT_TEXT: "Сумма возврата (текстом)",
        PAUSE_REASON_TEXT: "Причина паузы",
        PAUSE_FROM_DATE: "Дата начала паузы",
        PAUSE_TO_DATE: "Дата окончания паузы",
        REFUND_DATE: "Дата возврата",
        CANCEL_DATE: "Дата отмены",
        DOCS_PRESENT: "Передаваемые документы",
        HANDOVER_DATE: "Дата передачи",
        TERMINATION_DATE: "Дата расторжения",
        ADDENDUM_NUMBER: "Номер доп. соглашения",
        ADDENDUM_DATE: "Дата доп. соглашения",
        // поля бланков 14.12.2026
        PAUSE_DAYS: "Срок паузы, календарных дней",
        PAUSE_START_DATE_TEXT: "Пауза с",
        PAUSE_END_DATE_TEXT: "Пауза по",
        COURSE_LANGUAGE: "Язык обучения",
        COURSE_NAME: "Курс / уровень",
        COURSE_HOURS: "Продолжительность, академических часов",
        COURSE_MONTHS: "Продолжительность, месяцев",
        COURSE_GROUP_SIZE: "Человек в группе, до",
        COURSE_NOTICE_HOURS: "Предупредить о переносе занятия за, часов",
        TRANSFER_AMOUNT_NUM: "Сумма переноса на новый договор, ₸",
        DESTINATION_PLACE: "Консульство / визовый центр / страна",
        APPOINTMENT_DATE_TEXT: "Дата записи",
        CANCEL_OTHER_TEXT: "Иная причина отмены",
        PAYER_FULL_NAME: "ФИО плательщика",
        PAYER_IIN: "ИИН плательщика",
        PAYER_ID_NUMBER: "Номер удостоверения плательщика",
        PAYER_ID_ISSUED_BY: "Кем выдано удостоверение",
        PAYER_ADDRESS: "Адрес плательщика",
        PAYER_PHONE: "Телефон плательщика",
        PAYMENT_AMOUNT_NUM: "Сумма оплаты, ₸",
        LENDER_FULL_NAME: "От кого получены деньги (ФИО)",
        LENDER_IIN: "ИИН того, кто дал деньги",
        CASH_AMOUNT_NUM: "Сумма наличными, ₸",
        RETURN_DATE_TEXT: "Вернуть не позднее (дата)",
        RETURN_HOUR: "Вернуть до, часов",
        RETURN_MINUTE: "Вернуть до, минут",
    }
    return labels[key] || key
}

// Check if a field is a date field
function isDateField(key: string): boolean {
    const dateFields = [
        "CONTRACT_DATE_TEXT",
        "PAUSE_FROM_DATE",
        "PAUSE_TO_DATE",
        "REFUND_DATE",
        "CANCEL_DATE",
        "HANDOVER_DATE",
        "TERMINATION_DATE",
        "ADDENDUM_DATE",
        "PAUSE_START_DATE_TEXT",
        "PAUSE_END_DATE_TEXT",
        "APPOINTMENT_DATE_TEXT",
        "RETURN_DATE_TEXT",
    ]
    return dateFields.includes(key)
}

function extractList<T = any>(response: any): T[] {
    if (Array.isArray(response)) return response
    if (Array.isArray(response?.items)) return response.items
    if (Array.isArray(response?.data)) return response.data
    if (Array.isArray(response?.data?.items)) return response.data.items
    if (Array.isArray(response?.data?.data)) return response.data.data
    return []
}

function getTotalFromResponse(response: any, fallbackLength: number): number {
    return response?.pagination?.total ?? response?.total ?? response?.data?.pagination?.total ?? response?.data?.total ?? fallbackLength
}

function getTotalPagesFromResponse(response: any, total: number, pageSize: number): number {
    return response?.pagination?.total_pages ?? response?.data?.pagination?.total_pages ?? Math.ceil(total / pageSize)
}

// ─── Role helper ─────────────────────────────────────────────────

// ─── Sign-history helpers ─────────────────────────────────────────

const SIGN_HISTORY_EVENT_LABELS: Record<string, string> = {
    session_created:        "Сессия подписания открыта",
    session_verified:       "Идентификация подтверждена",
    session_signed:         "Подписано через сессию",
    confirmation_sent:      "Код подтверждения отправлен",
    confirmation_approved:  "Код подтверждён",
    confirmation_rejected:  "Код отклонён",
    document_signed:        "Документ подписан",
}

function signHistoryEventLabel(type: string): string {
    return SIGN_HISTORY_EVENT_LABELS[type] ?? type
}

// ─── Main Page ───────────────────────────────────────────────────

export default function DocumentsPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const pathname = usePathname()

    const [documents, setDocuments] = useState<Document[]>([])
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [docTypeFilter, setDocTypeFilter] = useState("");
    const [dealIdFilter, setDealIdFilter] = useState("");
    const [clientIdFilter, setClientIdFilter] = useState("");
    const [clientTypeFilter, setClientTypeFilter] = useState("");
    const [archiveFilter, setArchiveFilter] = useState<ArchiveFilterValue>("active");
    const [sortBy, setSortBy] = useState("created_at");
    const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
    const [totalDocuments, setTotalDocuments] = useState(0)
    const [totalPages, setTotalPages] = useState(0)
    const [loading, setLoading] = useState(true)
    const [actionLoading, setActionLoading] = useState(false)

    const [clients, setClients] = useState<any[]>([])
    const [deals, setDeals] = useState<any[]>([])
    const [currentUser, setCurrentUserState] = useState<any>(null)
    const [freshUserData, setFreshUserData] = useState<any>(null)
    const [isReadOnly, setIsReadOnly] = useState(false)
    const [myPermissions, setMyPermissions] = useState<Set<string>>(new Set())
    const [selectedDealId, setSelectedDealId] = useState<number | null>(null)
    
    // Get fresh user data or fallback to state
    const user = freshUserData || currentUser;
    // Поиск клиента в форме документа идёт на сервере по всей базе: в
    // загруженном списке только первые 100 клиентов (16.11.2026).
    const clientSearch = useClientSearch({ mine: user ? getRoleCode(user) === 'sales' : false });

    const [uploadOwnOpen, setUploadOwnOpen] = useState(false)
    const [legalOnlyMode, setLegalOnlyMode] = useState(false)
    const roleCode = getRoleCode(user)
    const isHR = roleCode === 'hr'
    const isLegal = roleCode === 'legal'
    // ОКК (отдел контроля качества): создание документа уходит на одобрение
    // администратору через Ленту (feed_events), а не напрямую.
    const isQC = roleCode === 'quality_control'
    // Загрузка своих документов/отчётов доступна каждому отделу в свой scope
    // (ТЗ п.2.1/3); у КК создание уходит на одобрение через Ленту
    // «Загрузить документ» — в разделы отделов, их видит только админ.
    const canUploadOwn = roleCode === 'system_admin'

    // Разделы документов (ТЗ п.2.1): «Документы отдела» — общие файлы отдела
    // (шаблоны, прайсы, регламенты), «Документы клиентов» — договоры по сделкам
    // (scope 'deal'). Раньше отдел переключался только через ?department= из
    // меню; теперь это вкладки на самой странице (обратная связь 14.07.2026).
    const availableDeptScopes = departmentScopesForRole(roleCode)
    const showsClientDocs = canViewClientDocuments(roleCode)

    // ?department= из старых ссылок/закладок продолжает открывать нужный отдел
    const departmentParam = searchParams.get('department')
    const initialDeptScope =
        (availableDeptScopes.find((s) => s === departmentParam) ?? availableDeptScopes[0]) ?? null

    // Открываемся на документах отдела: там шаблоны, с которых начинается работа
    // («выбрал шаблон → создал документ клиенту»). Раньше дефолтом были документы
    // клиентов, потому что вкладка отдела была пустой — теперь в ней шаблоны.
    const [docSection, setDocSection] = useState<'department' | 'client'>('department')
    const [deptScope, setDeptScope] = useState<DocumentDepartmentScope | null>(null)

    // Роль приезжает асинхронно (getMe), поэтому начальное значение выставляем,
    // как только список отделов стал известен, и больше не трогаем — иначе
    // собьём выбор пользователя.
    useEffect(() => {
        if (deptScope === null && initialDeptScope) setDeptScope(initialDeptScope)
    }, [initialDeptScope, deptScope])

    // Ролям без scope 'deal' (кадры, юристы, партнёрский, КК) вкладка клиентов
    // недоступна — сервер вернул бы 403. Считаем раздел, а не правим состояние
    // эффектом: пока роль не загрузилась, showsClientDocs === false, и эффект
    // сбросил бы выбор всем ещё до того, как роль стала известна.
    const effectiveSection: 'department' | 'client' = showsClientDocs ? (availableDeptScopes.length ? docSection : 'client') : 'department'

    // Итоговый scope для запроса: сервер сам проверит, что он разрешён роли.
    const departmentScope = effectiveSection === 'client' ? 'deal' : deptScope

    // Шаблоны отдела: по ним генерируются документы клиентов. Раскладку по
    // отделам задаёт админ в Настройках (таблица document_template_departments).
    const [templates, setTemplates] = useState<DocumentTemplate[]>([])
    // Названия всех шаблонов: тип документа в списках показываем названием
    // шаблона, а не кодом (замечания 13.12.2026).
    const [typeTitles, setTypeTitles] = useState<Record<string, string>>({})
    useEffect(() => {
        listDocumentTypes()
            .then((list) => setTypeTitles(Object.fromEntries((list || []).map((t) => [t.doc_type, t.title_ru]))))
            .catch(() => {})
    }, [])
    const typeLabel = (code?: string | null) => (code ? typeTitles[code] || docTypeLabels[code] || code : "")
    // Фильтр по филиалам в документах клиентов
    const [branchOptions, setBranchOptions] = useState<{ id: number; name: string }[]>([])
    const [branchFilter, setBranchFilter] = useState("")
    useEffect(() => { getBranchOptions().then(setBranchOptions).catch(() => setBranchOptions([])) }, [])
    const [templatesLoading, setTemplatesLoading] = useState(false)
    // шаблон, открытый в предпросмотре
    const [previewTpl, setPreviewTpl] = useState<DocumentTemplate | null>(null)
    const [templateQuery, setTemplateQuery] = useState("")

    useEffect(() => {
        if (effectiveSection !== 'department' || !deptScope) return
        let cancelled = false
        setTemplatesLoading(true)
        listDocumentTypes(deptScope)
            .then((list) => { if (!cancelled) setTemplates(list) })
            .catch((err: any) => {
                if (cancelled) return
                setTemplates([])
                toast.error(err?.message || 'Не удалось загрузить шаблоны отдела')
            })
            .finally(() => { if (!cancelled) setTemplatesLoading(false) })
        return () => { cancelled = true }
    }, [effectiveSection, deptScope])

    // Типы для СОЗДАНИЯ берём из бэкенда — те же шаблоны и НАЗВАНИЯ (title_ru),
    // что и на странице «Шаблоны документов», отфильтрованные по отделу
    // пользователя (Настройки → Шаблоны документов). Раньше в модалке был
    // отдельный ЗАХАРДКОЖЕННЫЙ список с другими подписями — они расходились с
    // реальными шаблонами. Фолбэк на старый список, если бэкенд не ответил.
    const [createTemplates, setCreateTemplates] = useState<DocumentTemplate[] | null>(null)
    useEffect(() => {
        const scope = deptScope || initialDeptScope
        if (!scope) return
        let cancelled = false
        listDocumentTypes(scope)
            .then((list) => { if (!cancelled) setCreateTemplates(list || []) })
            .catch(() => { if (!cancelled) setCreateTemplates(null) })
        return () => { cancelled = true }
    }, [deptScope, initialDeptScope])

    const creatableForRole: { value: string; label: string }[] =
        (createTemplates && createTemplates.length > 0)
            ? createTemplates.map((t) => ({ value: t.doc_type, label: t.title_ru }))
            : creatableDocTypes

    // Role-based fallback when permissions API hasn't loaded yet
    const docPermFallback: Record<string, string[]> = {
        system_admin: ['documents.view','documents.create','documents.update','documents.delete','documents.send','documents.download'],
        // management: добавлять/редактировать/отправлять свои документы; скачивание запрещено (см. матрицу ролей)
        management: ['documents.view','documents.create','documents.update','documents.send'],
        // quality_control (ОКК): работает со своими документами своего отдела —
        // просмотр, скачивание, отправка, архив/сабмит. Создание (documents.create)
        // НЕ выдаётся: новый документ создаётся через одобрение администратора.
        quality_control: ['documents.view','documents.update','documents.send','documents.download'],
        // sales: только просмотр + отправка (backend: documents.view, documents.send)
        sales: ['documents.view','documents.send'],
        visa: ['documents.view','documents.send'],
        partner: ['documents.view'],
        // hr/legal: полный набор включая отправку на подпись (backend имеет documents.send)
        hr: ['documents.view','documents.create','documents.update','documents.send','documents.download'],
        legal: ['documents.view','documents.create','documents.update','documents.send','documents.download'],
    }
    const docPermSet: Set<string> = myPermissions.size > 0
        ? myPermissions
        : new Set(docPermFallback[getRoleCode(user) || ''] || [])
    // ОКК не имеет documents.create (создание идёт через одобрение), но кнопка
    // «Создать документ» ему показывается — submit роутится в Ленту на одобрение.
    const canCreateDocs = docPermSet.has('documents.create') || isQC
    const canDownloadDocs = docPermSet.has('documents.download')
    const canSendDocs = docPermSet.has('documents.send')
    const canUpdateDocs = docPermSet.has('documents.update')
    // Ревью (утвердить/вернуть) — ТОЛЬКО ревьюеры по роли (админ/руководство/ОКК).
    // МОП (sales/visa/partner) НЕ утверждает свои документы — он отправляет на
    // проверку, а одобряет админ через Ленту (обратная связь 02.09.2026).
    const canReviewDocs = ['system_admin', 'management', 'quality_control'].includes(roleCode || '')
    
    // Fetch fresh user data on mount
    useEffect(() => {
        const fetchFreshUserData = async () => {
            try {
                const [userData, permData] = await Promise.all([
                    AuthAPI.getMe(),
                    getMyPermissions().catch(() => null),
                ]);

                const transformedUser = {
                    id: String(userData.id),
                    full_name: userData.full_name,
                    email: userData.email,
                    phone: userData.phone,
                    role: userData.role || { id: 0, code: '', legacy_name: '' },
                    branch: userData.branch || null,
                    is_active: userData.is_active,
                    is_verified: userData.is_verified,
                    telegram: userData.telegram || { chat_id: 0, notify_tasks: false },
                    legacy: userData.legacy || { company_name: '', bin_iin: '' },
                    first_name: (userData as any).first_name,
                    last_name: (userData as any).last_name,
                    middle_name: (userData as any).middle_name,
                    position: (userData as any).position,
                    role_id: userData.role?.id,
                    company_name: userData.legacy?.company_name,
                    bin_iin: userData.legacy?.bin_iin,
                    telegram_chat_id: userData.telegram?.chat_id,
                    notify_tasks_telegram: userData.telegram?.notify_tasks,
                    status: 'active'
                };

                setFreshUserData(transformedUser);
                setCurrentUser(transformedUser);
                setCurrentUserState(transformedUser);

                if (permData?.permissions?.length) {
                    setMyPermissions(new Set(permData.permissions.map((p) => p.action)));
                }
            } catch (error) {
                console.error('Failed to fetch fresh user data in documents:', error);
            }
        };

        fetchFreshUserData();
    }, []); // Run once on mount

    // ─── Create form state ──────────────────────────────────────

    const [isCreateOpen, setIsCreateOpen] = useState(false)
    const [createForm, setCreateForm] = useState({
        client_id: "",
        client_type: "" as string,
        deal_id: "",
        doc_type: "contract_paid_full_ru" as string,
        extra: {} as Record<string, any>,
    })
    const [createError, setCreateError] = useState<string | null>(null)
    const [filteredDeals, setFilteredDeals] = useState<any[]>([])
    const [loadingDeals, setLoadingDeals] = useState(false)

    // ─── Details / View ─────────────────────────────────────────

    const [isDetailsOpen, setIsDetailsOpen] = useState(false)
    const [selectedDoc, setSelectedDoc] = useState<Document | null>(null)
    const [signHistory, setSignHistory] = useState<SignHistoryEvent[]>([])
    const [signHistoryLoading, setSignHistoryLoading] = useState(false)
    const [signHistoryError, setSignHistoryError] = useState<string | null>(null)

    // ─── Delete ─────────────────────────────────────────────────

    const [isDeleteOpen, setIsDeleteOpen] = useState(false)
    const [deleteId, setDeleteId] = useState<number | null>(null)

    // ─── Review ─────────────────────────────────────────────────

    const [isReviewOpen, setIsReviewOpen] = useState(false)
    const [reviewDoc, setReviewDoc] = useState<Document | null>(null)

    // ─── Send for signing (link-based) ────────────────────────────

    const [isSignDialogOpen, setIsSignDialogOpen] = useState(false);
    const [signingDoc, setSigningDoc] = useState<Document | null>(null);
    const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
    const [isUnarchiveDialogOpen, setIsUnarchiveDialogOpen] = useState(false);
    const [docToArchive, setDocToArchive] = useState<Document | null>(null);
    const [signLinkDoc, setSignLinkDoc] = useState<Document | null>(null);
    const [isSignLinkOpen, setIsSignLinkOpen] = useState(false);
    const [signLinkUrl, setSignLinkUrl] = useState("")
    const [signLinkLoading, setSignLinkLoading] = useState(false)
    const [signEmail, setSignEmail] = useState("")

    // ─── New Send for Signature Modal (with channel selection) ───────

    const [isNewSignModalOpen, setIsNewSignModalOpen] = useState(false)
    const [newSignDoc, setNewSignDoc] = useState<Document | null>(null)

    // ─── PDF Viewer ─────────────────────────────────────────────

    const [isPdfViewerOpen, setIsPdfViewerOpen] = useState(false)
    const [selectedPdfDoc, setSelectedPdfDoc] = useState<Document | null>(null)

    // ─── Pagination ─────────────────────────────────────────────

    const currentPage = Number(searchParams.get("page")) || 1
    const size = 15

    // Initialize filter states from URL
    useEffect(() => {
        setStatusFilter(searchParams.get('status') || '');
        setDocTypeFilter(searchParams.get('doc_type') || '');
        setDealIdFilter(searchParams.get('deal_id') || '');
        setClientIdFilter(searchParams.get('client_id') || '');
        setClientTypeFilter(searchParams.get('client_type') || '');
        setSortBy(searchParams.get('sort_by') || 'created_at');
        setSortOrder((searchParams.get('order') as 'asc' | 'desc') || 'desc');
    }, [searchParams]);

    // Update URL when filters change
    const updateURL = () => {
        const params = new URLSearchParams();
        if (currentPage > 1) params.set('page', currentPage.toString());
        if (searchTerm) params.set('q', searchTerm);
        if (statusFilter) params.set('status', statusFilter);
        if (docTypeFilter) params.set('doc_type', docTypeFilter);
        if (dealIdFilter) params.set('deal_id', dealIdFilter);
        if (clientIdFilter) params.set('client_id', clientIdFilter);
        if (clientTypeFilter) params.set('client_type', clientTypeFilter);
        if (archiveFilter !== 'active') params.set('archive', archiveFilter);
        params.set('sort_by', sortBy);
        params.set('order', sortOrder);
        router.push(`${pathname}?${params.toString()}`);
    };

    // Reset filters
    const resetFilters = () => {
        setSearchTerm('');
        setStatusFilter('');
        setDocTypeFilter('');
        setDealIdFilter('');
        setClientIdFilter('');
        setClientTypeFilter('');
        setBranchFilter('');
        setSortBy('created_at');
        setSortOrder('desc');
        setArchiveFilter('active');
        router.push(pathname);
    };

    // Reset page to 1 when filters change
    useEffect(() => {
        if (currentPage > 1) {
            const params = new URLSearchParams(searchParams);
            params.set('page', '1');
            router.push(`${pathname}?${params.toString()}`);
        }
    }, [statusFilter, docTypeFilter, dealIdFilter, clientIdFilter, clientTypeFilter, branchFilter, archiveFilter, sortBy, sortOrder]);

    // ─── Fetch Documents ─────────────────────────────────────────

    const fetchDocuments = async () => {
        setLoading(true)
        try {
            // Все роли используют общий эндпоинт: бэкенд сам изолирует документы
            // по отделам (sales видит scope 'sales'+'deal' и т.д., ТЗ п.2.1/2.2)
            const params: any = { page: currentPage, size: size }
            if (searchTerm) params.q = searchTerm
            if (statusFilter) params.status = statusFilter
            if (docTypeFilter) params.doc_type = docTypeFilter
            if (dealIdFilter) params.deal_id = dealIdFilter
            if (clientIdFilter) params.client_id = clientIdFilter
            if (clientTypeFilter) params.client_type = clientTypeFilter
            if (branchFilter && effectiveSection === 'client') params.branch_id = branchFilter
            if (archiveFilter !== "active") params.archive = archiveFilter
            params.sort_by = sortBy
            params.order = sortOrder
            // When admin opens a department group (e.g. ?department=hr), scope-filter to that dept
            if (departmentScope) params.scope = departmentScope
            // Legal "Документы юристов" mode: show only docs created by legal staff
            if (isLegal && legalOnlyMode) params.creator_role_id = 90

            const res = await getDocuments(params)
            let data = extractList<any>(res)
            let total = getTotalFromResponse(res, data.length)
            const totalPagesFromBackend = getTotalPagesFromResponse(res, total, size)

            setDocuments(data)
            setTotalDocuments(total)
            setTotalPages(totalPagesFromBackend)
        } catch (err: any) {
            console.error("Error loading documents:", err)
            toast.error(err?.message || "Ошибка при загрузке документов")
        } finally {
            setLoading(false)
        }
    }

    // ─── Handlers ────────────────────────────────────────────────

    const uploadInputRef = useRef<HTMLInputElement>(null)

    const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            // Handle file selection
        }
    }

    // docType задан — открываем генерацию сразу по выбранному шаблону
    // (карточка на вкладке «Документы отдела»)
    // Поля загруженного из настроек бланка, которых CRM не знает, — менеджер
    // вводит их сам (замечания 13.12.2026).
    const askExtra = (docType: string): Record<string, string> => {
        const tpl = [...templates, ...(createTemplates || [])].find((t) => t.doc_type === docType)
        return Object.fromEntries((tpl?.ask_keys || []).map((k) => [k, ""]))
    }

    const openCreate = (docType?: string) => {
        const dt = docType || "contract_paid_full_ru"
        setCreateForm({
            client_id: "",
            client_type: "",
            deal_id: selectedDealId?.toString() || "",
            doc_type: dt,
            extra: askExtra(dt),
        })
        setCreateError(null)
        setIsCreateOpen(true)
    }

    // Lazy-load sign history when details dialog opens for a document
    useEffect(() => {
        if (!isDetailsOpen || !selectedDoc) {
            setSignHistory([])
            setSignHistoryError(null)
            return
        }
        const id = selectedDoc.id
        setSignHistory([])
        setSignHistoryLoading(true)
        setSignHistoryError(null)
        getSignHistory(id)
            .then((data) => setSignHistory(data.events ?? []))
            .catch((e: any) => {
                if (e?.response?.status === 403) {
                    setSignHistory([]) // silently swallow — no access
                } else {
                    setSignHistoryError("Не удалось загрузить историю подписания")
                }
            })
            .finally(() => setSignHistoryLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDetailsOpen, selectedDoc?.id])

    const handleViewFile = async (doc: Document) => {
        setSelectedPdfDoc(doc)
        setIsPdfViewerOpen(true)
    }

    const handleDownload = async (doc: Document) => {
        try {
            // Подписанный документ → скачивается подписанный PDF (бэкенд отдаёт его
            // для format=pdf, если статус signed). Раньше blob получали, но НЕ
            // сохраняли — кнопка «скачивала» пустоту.
            const blob = await downloadDocument(doc.id)
            const url = URL.createObjectURL(blob)
            const a = document.createElement("a")
            a.href = url
            a.download = `${typeLabel(doc.doc_type)}_${doc.id}.pdf`
            document.body.appendChild(a)
            a.click()
            a.remove()
            URL.revokeObjectURL(url)
            toast.success("Документ скачан")
        } catch (err: any) {
            toast.error(err?.message || "Ошибка при скачивании документа")
        }
    }

    const triggerUploadForDoc = (doc: Document) => {
        setSelectedDoc(doc)
        if (uploadInputRef.current) {
            uploadInputRef.current.click()
        }
    }

    const handleSubmit = async (doc: Document) => {
        setActionLoading(true)
        try {
            // Заявку в Ленту («на проверку») создаёт БЭКЕНД в Submit по роли из JWT
            // (для не-ревьюеров) — надёжно, не зависит от прав/логики фронта.
            await submitDocument(doc.id)
            toast.success("Документ отправлен на проверку")
            await fetchDocuments()
        } catch (err: any) {
            console.error("Error submitting:", err)
            toast.error(err?.message || "Ошибка при отправке на ревью")
        } finally {
            setActionLoading(false)
        }
    }

    const handlePageChange = (page: number) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set("page", page.toString())
        router.push(`${pathname}?${params.toString()}`)
    }

    const handleDocTypeChange = (value: string) => {
        setCreateForm({ ...createForm, doc_type: value, extra: askExtra(value) })
    }

    const handleExtraChange = (key: string, value: any) => {
        setCreateForm({ ...createForm, extra: { ...createForm.extra, [key]: value }})
    }

    const handleCreate = async () => {
        if (!createForm.client_id || !createForm.deal_id || !createForm.client_type) {
            setCreateError("Необходимо выбрать клиента и сделку")
            return
        }

        setActionLoading(true)
        setCreateError(null)
        try {
            // ОКК не создаёт документ напрямую — запрос уходит на одобрение
            // администратору в Ленту; документ создаётся после approve.
            if (isQC) {
                await FeedAPI.createFeedEvent({
                    type: 'pending_create_document',
                    payload: {
                        client_id: Number(createForm.client_id),
                        client_type: createForm.client_type,
                        deal_id: Number(createForm.deal_id),
                        doc_type: createForm.doc_type,
                        extra: createForm.extra,
                    },
                })
                toast.success("Запрос на создание документа отправлен администратору на одобрение")
                setIsCreateOpen(false)
                return
            }
            await createDocumentFromClient({
                client_id: Number(createForm.client_id),
                client_type: createForm.client_type,
                deal_id: Number(createForm.deal_id),
                doc_type: createForm.doc_type,
                extra: createForm.extra,
            })
            toast.success("Документ успешно создан")
            setIsCreateOpen(false)
            await fetchDocuments()
        } catch (err: any) {
            console.error("Error creating document:", err)
            setCreateError(err?.message || "Ошибка при создании документа")
        } finally {
            setActionLoading(false)
        }
    }

    const handleDeleteConfirm = async () => {
        if (!deleteId) return
        setActionLoading(true)
        try {
            // HR не удаляет напрямую — запрос уходит администратору в Ленту.
            if (canRequestDocDelete) {
                const doc = documents.find((d) => d.id === deleteId)
                await FeedAPI.createFeedEvent({
                    type: 'pending_delete_document',
                    resource_id: deleteId,
                    payload: {
                        doc_id: deleteId,
                        doc_type: doc?.doc_type,
                        title: doc?.title,
                        scope: doc?.scope,
                    },
                })
                toast.success("Запрос на удаление документа отправлен администратору на одобрение")
                setIsDeleteOpen(false)
                setDeleteId(null)
                setActionLoading(false)
                return
            }
            await deleteDocument(deleteId)
            toast.success("Документ успешно удален")
            await fetchDocuments()
        } catch (err: any) {
            console.error("Delete error:", err)
            const errorMsg = err?.response?.data?.message || err?.message || 'Unknown error'
            if (errorMsg.includes('foreign key') || errorMsg.includes('constraint') || errorMsg.includes('violates') || err?.response?.status === 500) {
                toast.error("Невозможно удалить документ, так как он связан с другими записями. Сначала удалите связанные записи или используйте архивацию.")
            } else {
                toast.error(`Ошибка при удалении документа: ${errorMsg}`)
            }
        } finally {
            setActionLoading(false)
            setIsDeleteOpen(false)
            setDeleteId(null)
        }
    }

    const handleArchiveDocument = async () => {
        if (!docToArchive) return;
        try {
            const { archiveDocument } = await import("@/src/api/documents.api");
            await archiveDocument(docToArchive.id);
            toast.success("Документ успешно заархивирован");
            await fetchDocuments();
        } catch (err: any) {
            console.error("Archive error:", err);
            toast.error(err?.message || "Ошибка при архивации документа");
        } finally {
            setIsArchiveDialogOpen(false);
            setDocToArchive(null);
        }
    };

    const handleUnarchiveDocument = async () => {
        if (!docToArchive) return;
        try {
            const { unarchiveDocument } = await import("@/src/api/documents.api");
            await unarchiveDocument(docToArchive.id);
            toast.success("Документ успешно разархивирован");
            await fetchDocuments();
        } catch (err: any) {
            console.error("Unarchive error:", err);
            toast.error(err?.message || "Ошибка при разархивации документа");
        } finally {
            setIsUnarchiveDialogOpen(false);
            setDocToArchive(null);
        }
    };

    // admin role code from backend is 'admin'; normalizeRoleCode maps it to 'system_admin'
    const isAdmin = getRoleCode(user) === 'system_admin' || docPermSet.has('documents.delete');
    // HR не может удалять документы напрямую (нет documents.delete) — заявка на
    // удаление уходит администратору в Ленту (pending_delete_document), документ
    // удаляется после approve. Кнопка «Удалить» при этом показывается.
    const canRequestDocDelete = isHR && !isAdmin;
    const canDeleteDocs = isAdmin || canRequestDocDelete;

    // ─── Load data on mount and when filters change ───────────────

    useEffect(() => {
        if (user) {
            fetchDocuments()
        }
        // Зависим от СТАБИЛЬНЫХ значений (id + роль), а не от объекта user —
        // иначе смена ссылки объекта дёргала повторные запросы и список
        // «мигал» (появлялся/исчезал). Роль в deps нужна, чтобы перечитать
        // список, когда она приезжает асинхронно (getMe) и меняется scope.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentPage, statusFilter, docTypeFilter, dealIdFilter, clientIdFilter, clientTypeFilter, branchFilter, archiveFilter, sortBy, sortOrder, user?.id, getRoleCode(user), departmentScope, legalOnlyMode])

    // Update URL when filters change
    useEffect(() => {
        updateURL();
    }, [statusFilter, docTypeFilter, dealIdFilter, clientIdFilter, clientTypeFilter, archiveFilter, sortBy, sortOrder]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (user) {
                fetchDocuments()
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [searchTerm, user])

    // ─── Load deals and clients for table display ───────────────────

    useEffect(() => {
        const loadDealsAndClients = async () => {
            if (!user) return;

            try {
                const userRole = getRoleCode(user);
                
                // Load deals
                const dealsFetchFn = userRole === 'sales' ? DealsAPI.list_my_deals : DealsAPI.list_deals;
                const dealsRes = await dealsFetchFn(undefined, { page: 1, size: 1000 });
                const dealsData = extractList<any>(dealsRes);
                setDeals(dealsData);

                // Load clients
                const clientsFetchFn = userRole === 'sales' ? ClientAPI.listMyClients : ClientAPI.listClients;
                const clientsRes = await clientsFetchFn({ page: 1, size: 1000 });
                const clientsData = extractList<any>(clientsRes);
                setClients(clientsData);
            } catch (err: any) {
                console.error("Error loading deals and clients:", err);
            }
        };

        loadDealsAndClients();
    }, [user]);

    // ─── Load clients for create dialog ────────────────────────────

    useEffect(() => {
        const loadClientsForCreate = async () => {
            if (!isCreateOpen || !user) return
            
            try {
                const userRole = getRoleCode(user);
                const fetchFn = userRole === 'sales' ? ClientAPI.listMyClients : ClientAPI.listClients;
                const res = await fetchFn({ page: 1, size: 1000 });
                const data = extractList<any>(res);
                setClients(data);
            } catch (err: any) {
                console.error("Error loading clients for create dialog:", err);
                toast.error("Ошибка при загрузке клиентов");
            }
        };

        loadClientsForCreate();
    }, [isCreateOpen, user])

    // ─── Load deals filtered by client ─────────────────────────────

    const loadDealsForClient = async (clientId: string, clientType: string) => {
        if (!clientId || !clientType) {
            setFilteredDeals([])
            return
        }

        setLoadingDeals(true)
        try {
            const userRole = getRoleCode(user);
            const fetchFn = userRole === 'sales' ? DealsAPI.list_my_deals : DealsAPI.list_deals;
            
            const params = { 
                client_id: Number(clientId), 
                client_type: clientType,
                status_group: 'all'
            };
            
            const res = await fetchFn(undefined, params);
            const data = extractList<any>(res);
            
            setFilteredDeals(data);
        } catch (err: any) {
            console.error("Error loading deals for client:", err);
            setFilteredDeals([]);
        } finally {
            setLoadingDeals(false)
        }
    }

    // ─── Review (approve / return) ──────────────────────────────

    const handleReview = async (action: "approve" | "return") => {
        if (!reviewDoc) return
        setActionLoading(true)
        try {
            const res = await reviewDocument(reviewDoc.id, action)
            if (action === "approve" && res?.sent_to_client) {
                toast.success("Документ утверждён и отправлен клиенту на подпись")
            } else {
                toast.success(action === "approve" ? "Документ утверждён" : "Документ возвращён")
            }
            if (res?.feed_errors?.length) {
                toast.error("Документ утверждён, но отправить клиенту не удалось: " + res.feed_errors.join("; ") + ". Заявка осталась в Ленте.")
            }
            setIsReviewOpen(false)
            setReviewDoc(null)
            await fetchDocuments()
        } catch (err: any) {
            console.error("Error reviewing:", err)
            toast.error(err?.message || "Ошибка при ревью")
        } finally {
            setActionLoading(false)
        }
    }

    // ─── Send for signing (generate link) ─────────────────────────

    /** Ensure any URL uses https:// protocol */
    const enforceHttps = (url: string): string => {
        return url.replace(/^http:\/\//i, 'https://')
    }

    /** Get the base app URL, always over HTTPS */
    const getSecureBaseUrl = (): string => {
        // 1. Prefer explicit env variable
        const envUrl = process.env.NEXT_PUBLIC_APP_URL
        if (envUrl) return enforceHttps(envUrl.replace(/\/$/, ''))
        // 2. Fallback to window.location.origin, enforcing https
        if (typeof window !== 'undefined') {
            return enforceHttps(window.location.origin)
        }
        return 'https://89.35.124.133:4000'
    }

    const handleSendForSign = async (doc: Document) => {
        setSignLinkDoc(doc)
        setSignLinkUrl("")
        
        // Try to get client email for pre-filling
        let clientEmail = ""
        if (doc.client_id) {
            const client = clients.find(c => c.id?.toString() === doc.client_id?.toString())
            if (client?.email) {
                clientEmail = client.email
            } else if (client?.legal_profile?.contact_person_email) {
                clientEmail = client.legal_profile.contact_person_email
            }
        }
        setSignEmail(clientEmail)
        
        setIsSignLinkOpen(true)
        setSignLinkLoading(true)
        try {
            const res = await generateSignLink(doc.id)
            // Always enforce HTTPS on the generated link
            const rawUrl = res?.url || `${getSecureBaseUrl()}/public/sign/${res?.token}`
            const publicUrl = enforceHttps(rawUrl)
            setSignLinkUrl(publicUrl)
            toast.success("Ссылка для подписи сгенерирована")
        } catch (err: any) {
            console.error("Error generating sign link:", err)
            toast.error(err?.message || "Ошибка генерации ссылки подписания")
        } finally {
            setSignLinkLoading(false)
        }
    }

    const handleCopySignLink = () => {
        if (!signLinkUrl) return
        navigator.clipboard.writeText(signLinkUrl)
        toast.success("Ссылка скопирована в буфер обмена")
    }

    const handleShareWhatsApp = () => {
        if (!signLinkUrl) return
        const text = encodeURIComponent(`Пожалуйста, подпишите документ по ссылке: ${signLinkUrl}`)
        window.open(`https://wa.me/?text=${text}`, "_blank")
    }

    const handleShareTelegram = () => {
        if (!signLinkUrl) return
        const text = encodeURIComponent(`Пожалуйста, подпишите документ по ссылке: ${signLinkUrl}`)
        window.open(`https://t.me/share/url?url=${encodeURIComponent(signLinkUrl)}&text=${text}`, "_blank")
    }

    const handleSendEmailSign = async () => {
        if (!signLinkDoc || !signEmail) {
            toast.error("Введите email адрес")
            return
        }

        setSignLinkLoading(true)
        try {
            await startSign(signLinkDoc.id, signEmail)
            toast.success("Письмо с ссылкой для подписи отправлено на " + signEmail)
            setIsSignLinkOpen(false)
            setSignEmail("")
            await fetchDocuments()
        } catch (err: any) {
            console.error("Error sending email for signing:", err)
            toast.error(err?.message || "Ошибка отправки письма")
        } finally {
            setSignLinkLoading(false)
        }
    }

    // ─── New Send for Signature Handler (with channel selection) ───────

    const handleNewSendForSign = (doc: Document) => {
        setNewSignDoc(doc)
        setIsNewSignModalOpen(true)
    }

    const handleNewSignSuccess = async () => {
        await fetchDocuments()
    }

    // ─── Details ────────────────────────────────────────────────

    const handleShowDetails = async (id: number) => {
        try {
            const doc = await getDocumentById(id)
            setSelectedDoc(doc)
            setIsDetailsOpen(true)
        } catch (err: any) {
            console.error("Error loading details:", err)
            toast.error(err?.message || "Ошибка при загрузке деталей")
        }
    }

    // ─── Helpers ────────────────────────────────────────────────

    const getClientLabel = (clientId: number | string) => {
        const clientIdStr = clientId?.toString();
        console.log('Looking for client with ID:', clientIdStr, 'in clients:', clients);
        
        const c = clients.find((cl) => {
            const clIdStr = cl.id?.toString();
            console.log('Comparing:', clIdStr, 'with:', clientIdStr, 'match:', clIdStr === clientIdStr);
            return clIdStr === clientIdStr;
        });
        
        if (!c) {
            console.log('Client not found for ID:', clientIdStr);
            return `Клиент #${clientIdStr}`;
        }
        
        // Prioritize name field, then first_name + last_name
        const displayName = c.name || (c.first_name ? `${c.first_name} ${c.last_name || ""}`.trim() : `Клиент #${clientIdStr}`);
        console.log('Client display name:', displayName, 'client data:', c);
        return displayName;
    }

    // Get client through deal relationship
    const getClientFromDeal = (dealId: number | string) => {
        const dealIdStr = dealId?.toString();
        console.log('Looking for deal with ID:', dealIdStr, 'in deals:', deals);
        
        const deal = deals.find((d) => {
            const dIdStr = d.id?.toString();
            console.log('Comparing deal ID:', dIdStr, 'with:', dealIdStr, 'match:', dIdStr === dealIdStr);
            return dIdStr === dealIdStr;
        });
        
        if (!deal) {
            console.log('Deal not found for ID:', dealIdStr);
            return "—";
        }
        
        console.log('Found deal:', deal);
        
        // Try to get client from deal's client_id
        if (deal.client_id) {
            console.log('Deal has client_id:', deal.client_id);
            return getClientLabel(deal.client_id);
        }
        
        // If no client_id in deal, try to find client by matching logic
        console.log('Deal has no client_id, searching by other means...');
        return "Клиент через сделку";
    }

    const getDealLabel = (dealId: number) => {
        const d = deals.find((dl) => dl.id?.toString() === dealId?.toString())
        if (!d) return `Сделка #${dealId}`
        return d.amount ? `${Number(d.amount).toLocaleString()} ₸ (#${d.id})` : `Сделка #${d.id}`
    }

    const clientLabel = (c: any) =>
        c.first_name ? `${c.first_name} ${c.last_name || ""}`.trim() : (c.display_name || c.name || `#${c.id}`)
    const toClientOption = (c: any) => ({
        value: c.id.toString(),
        label: clientLabel(c),
        searchValue: [clientLabel(c), c.name, c.display_name, c.phone, c.primary_phone, c.bin_iin, c.iin]
            .filter(Boolean).join(" "),
    })
    // Во время поиска — найденные на сервере, иначе загруженный список.
    const clientOptions = (clientSearch.results ?? clients).map(toClientOption)
    // Клиент мог прийти из поиска, а не из загруженного списка.
    const findClient = (id: string) =>
        clients.find((c) => c.id.toString() === id) ||
        (clientSearch.results || []).find((c) => c.id.toString() === id)

    const dealOptions = deals.map((d) => ({
        value: d.id.toString(),
        label: d.amount ? `${Number(d.amount).toLocaleString()} ₸ (#${d.id})` : `Сделка #${d.id}`,
    }))

    // ─── Stats ──────────────────────────────────────────────────

    const stats = {
        total: totalDocuments,
        draft: documents.filter((d) => d.status === "draft").length,
        underReview: documents.filter((d) => d.status === "under_review").length,
        signed: documents.filter((d) => d.status === "signed").length,
    }

    // ─── Skeleton ───────────────────────────────────────────────

    if (loading && documents.length === 0) {
        return (
            <>
                <Skeleton className="h-8 w-48 mb-4 m-6" />
                <Skeleton className="h-4 w-64 mb-8 ml-6" />
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 mx-6">
                    {[...Array(4)].map((_, i) => (
                        <Skeleton key={i} className="h-24" />
                    ))}
                </div>
                <Skeleton className="h-96 mx-6" />
            </>
        )
    }

    // ─── Render ─────────────────────────────────────────────────

    return (
        <>
            {/* Hidden file input for per-row uploads */}
            <input
                type="file"
                ref={uploadInputRef}
                className="hidden"
                accept=".pdf,.docx,.doc,.xlsx,.xls"
                onChange={handleFileSelected}
            />
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between m-6 gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900">
                        {effectiveSection === 'client'
                            ? (roleCode === 'management' ? 'Документы на подписание' : 'Документы клиентов')
                            : deptScope
                                ? `Документы — ${departmentScopeLabel(deptScope)}`
                                : 'Документы'}
                    </h1>
                    <p className="text-gray-600">
                        {effectiveSection === 'client'
                            ? (roleCode === 'management' ? 'Документы клиентов вашего филиала, которые проверяют и подписывают' : 'Договоры и расписки по клиентам и сделкам')
                            : 'Общие документы отдела: шаблоны, прайсы, регламенты'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="icon" onClick={fetchDocuments} disabled={loading}>
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                    </Button>
                    {canCreateDocs && !isHR && (
                        <Button onClick={() => openCreate()}>
                            <Plus className="h-4 w-4 mr-2" />
                            Создать документ
                        </Button>
                    )}
                    {canUploadOwn && (
                        <Button onClick={() => setUploadOwnOpen(true)} variant="outline">
                            <Upload className="w-4 h-4 mr-2" />
                            Загрузить документ
                        </Button>
                    )}
                </div>
            </div>

            {/* Разделы: общие документы отдела vs документы по клиентам (ТЗ п.2.1).
                Вкладку клиентов показываем только ролям, которым сервер отдаёт
                scope 'deal' — остальным она вернула бы 403. */}
            {showsClientDocs && availableDeptScopes.length > 0 && (
                <div className="mx-6 mb-4 flex w-fit rounded-md border overflow-hidden">
                    {([
                        { key: 'department', label: 'Документы отдела' },
                        { key: 'client', label: 'Документы клиентов' },
                    ] as const).map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setDocSection(tab.key)}
                            className={cn(
                                "px-4 py-2 text-sm font-medium transition-colors",
                                effectiveSection === tab.key
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-background text-muted-foreground hover:bg-muted"
                            )}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            )}

            {/* Выбор отдела — только тем, кому доступен не один (админ/руководство) */}
            {effectiveSection === 'department' && availableDeptScopes.filter((s) => DOC_MENU_SCOPES.includes(s)).length > 1 && (
                <div className="mx-6 mb-4 flex flex-wrap gap-2">
                    {DEPARTMENT_SCOPES.filter((d) => availableDeptScopes.includes(d.scope) && DOC_MENU_SCOPES.includes(d.scope)).map((d) => (
                        <button
                            key={d.scope}
                            type="button"
                            onClick={() => setDeptScope(d.scope)}
                            className={cn(
                                "rounded-lg border px-3 py-1.5 text-sm transition-colors",
                                deptScope === d.scope
                                    ? "border-blue-600 bg-blue-50 text-blue-700"
                                    : "bg-white hover:bg-slate-50"
                            )}
                        >
                            {d.label}
                        </button>
                    ))}
                </div>
            )}

            {/* Legal-only quick-filter tabs */}
            {isLegal && (
                <div className="mx-6 mb-4 flex gap-2">
                    <Button
                        variant={!legalOnlyMode ? "default" : "outline"}
                        size="sm"
                        onClick={() => setLegalOnlyMode(false)}
                    >
                        Все документы
                    </Button>
                    <Button
                        variant={legalOnlyMode ? "default" : "outline"}
                        size="sm"
                        onClick={() => setLegalOnlyMode(true)}
                    >
                        Документы юристов
                    </Button>
                </div>
            )}

            {/* Шаблоны отдела: по ним генерируется документ клиента. Раскладку
                по отделам админ задаёт в Настройках → Шаблоны документов. */}
            {effectiveSection === 'department' && (
                <Card className="mx-6 mb-6">
                    <CardHeader>
                        <CardTitle>Шаблоны документов</CardTitle>
                        <CardDescription>
                            Выберите шаблон — данные клиента подставятся автоматически, и получится
                            готовый документ. Он попадёт во вкладку «Документы клиентов».
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {templatesLoading ? (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                {[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 rounded-md" />)}
                            </div>
                        ) : templates.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-center">
                                <FileText className="mb-3 h-10 w-10 text-gray-300" />
                                <p className="font-medium text-gray-500">
                                    У этого отдела пока нет шаблонов
                                </p>
                                <p className="mt-1 max-w-md text-sm text-gray-400">
                                    {isAdmin
                                        ? 'Назначьте шаблоны отделу в Настройках → Шаблоны документов.'
                                        : 'Попросите администратора назначить шаблоны вашему отделу.'}
                                </p>
                            </div>
                        ) : (
                            <>
                                {templates.length > 9 && (
                                    <div className="relative mb-3 w-full sm:w-72">
                                        <Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
                                        <Input
                                            className="h-8 pl-8 text-sm"
                                            placeholder="Найти шаблон"
                                            value={templateQuery}
                                            onChange={(e) => setTemplateQuery(e.target.value)}
                                        />
                                    </div>
                                )}
                                {/* Компактный список (замечание 07.12.2026: карточки были слишком
                                    крупными): одна строка на шаблон — название, «Создать» и глаз. */}
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                                    {templates
                                        .filter((tpl) => !templateQuery.trim() || tpl.title_ru.toLowerCase().includes(templateQuery.trim().toLowerCase()))
                                        .map((tpl) => (
                                        <div
                                            key={tpl.doc_type}
                                            className="group flex items-center gap-2 rounded-md border bg-white px-2.5 py-1.5 transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                                        >
                                            <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                                            <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-tight text-slate-800" title={tpl.title_ru}>
                                                {tpl.title_ru}
                                            </span>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="h-7 w-7 shrink-0 p-0 text-slate-500 hover:text-blue-700"
                                                onClick={() => setPreviewTpl(tpl)}
                                                title="Предпросмотр бланка"
                                                aria-label={`Предпросмотр: ${tpl.title_ru}`}
                                            >
                                                <Eye className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                size="sm"
                                                className="h-7 shrink-0 px-2.5 text-xs"
                                                disabled={!canCreateDocs}
                                                onClick={() => openCreate(tpl.doc_type)}
                                                title={canCreateDocs ? 'Создать документ по шаблону' : 'Нет прав на создание документов'}
                                            >
                                                <Plus className="mr-1 h-3.5 w-3.5" />
                                                Создать
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* На вкладке отдела у продаж, сопровождения, админа и руководства —
                только шаблоны (замечания 13.12.2026): список документов, фильтры и
                счётчики — на вкладке «Документы клиентов». У остальных отделов
                вкладки клиентов нет, и здесь остаются их загруженные документы. */}
            {(effectiveSection === 'client' || !showsClientDocs) && (<>
            {/* Филиалы — быстрый фильтр документов клиентов */}
            {effectiveSection === 'client' && roleCode !== 'management' && branchOptions.length > 1 && (
                <div className="mx-6 mb-3 flex flex-wrap gap-2">
                    {[{ id: 0, name: 'Все филиалы' }, ...branchOptions].map((b) => {
                        const value = b.id ? String(b.id) : ''
                        return (
                            <button
                                key={b.id}
                                type="button"
                                onClick={() => setBranchFilter(value)}
                                className={cn(
                                    "rounded-lg border px-3 py-1 text-sm transition-colors",
                                    branchFilter === value
                                        ? "border-blue-600 bg-blue-50 text-blue-700"
                                        : "bg-white hover:bg-slate-50"
                                )}
                            >
                                {b.name}
                            </button>
                        )
                    })}
                </div>
            )}

            {/* Filters */}
            <div className="mx-6 mb-6">
                <CollapsibleFilter defaultOpen={false}>
                    <Card className="overflow-visible">
                        <CardContent className="p-4 overflow-visible">
                            <div className="space-y-4 overflow-visible">
                                {/* First row: Primary filters */}
                                <div className="flex flex-col lg:flex-row gap-4 overflow-visible">
                                    <div className="flex-1">
                                        <div className="relative">
                                            <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                                            <Input
                                                placeholder="Поиск по типу документа, имени файла, сделке, клиенту..."
                                                value={searchTerm}
                                                onChange={(e) => setSearchTerm(e.target.value)}
                                                className="pl-10"
                                            />
                                        </div>
                                    </div>
                                    <div className="w-full sm:w-48 overflow-visible">
                                        <CustomSelect
                                            value={statusFilter}
                                            onChange={setStatusFilter}
                                            placeholder="Статус"
                                            className="w-full"
                                            options={[
                                                { value: "", label: "Все статусы" },
                                                { value: "draft", label: "Черновик" },
                                                { value: "under_review", label: "На проверке" },
                                                { value: "approved", label: "Утвержден" },
                                                { value: "returned", label: "Возвращён" },
                                                { value: "signed", label: "Подписан" },
                                            ]}
                                        />
                                    </div>
                                    <div className="w-full sm:w-48 overflow-visible">
                                        <CustomSelect
                                            value={docTypeFilter}
                                            onChange={setDocTypeFilter}
                                            placeholder="Тип документа"
                                            className="w-full"
                                            options={[
                                                { value: "", label: "Все типы" },
                                                ...(Object.keys(typeTitles).length
                                                    ? Object.entries(typeTitles).map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'ru'))
                                                    : creatableDocTypes)
                                            ]}
                                        />
                                    </div>
                                    <div className="w-full sm:w-48 overflow-visible">
                                        <ArchiveFilter
                                            value={archiveFilter}
                                            onChange={setArchiveFilter}
                                            showTrash={isAdmin}
                                        />
                                    </div>
                                </div>
                                {/* Second row: Secondary filters */}
                                <div className="flex flex-col lg:flex-row gap-4 overflow-visible">
                                    <div className="w-full sm:w-48 overflow-visible">
                                        <Input
                                            placeholder="ID сделки"
                                            value={dealIdFilter}
                                            onChange={(e) => setDealIdFilter(e.target.value)}
                                            className="w-full"
                                        />
                                    </div>
                                    <div className="w-full sm:w-48 overflow-visible">
                                        {/* Раньше — поле «ID клиента»: искать по имени было нельзя. */}
                                        <ComboboxSelect
                                            value={clientIdFilter}
                                            onChange={(val) => {
                                                const found = findClient(val)
                                                if (found && !clients.some((c) => c.id.toString() === val)) {
                                                    setClients((prev) => [...prev, found])
                                                }
                                                setClientIdFilter(val)
                                            }}
                                            options={[
                                                { value: "", label: "Все клиенты" },
                                                // Фильтр из ссылки на клиента не из загруженной сотни.
                                                ...(clientIdFilter && !clientSearch.results && !clientOptions.some((o) => o.value === clientIdFilter)
                                                    ? [{ value: clientIdFilter, label: `Клиент #${clientIdFilter}` }]
                                                    : []),
                                                ...clientOptions,
                                            ]}
                                            placeholder="Клиент"
                                            searchPlaceholder="Имя, телефон, ИИН..."
                                            emptyText="Клиент не найден"
                                            onSearchChange={(q) => clientSearch.search(q)}
                                            loading={clientSearch.loading}
                                        />
                                    </div>
                                    <div className="w-full sm:w-48 overflow-visible">
                                        <CustomSelect
                                            value={clientTypeFilter}
                                            onChange={setClientTypeFilter}
                                            placeholder="Тип клиента"
                                            className="w-full"
                                            options={[
                                                { value: "", label: "Все типы" },
                                                { value: "individual", label: "Физическое лицо" },
                                                { value: "legal", label: "Юридическое лицо" },
                                            ]}
                                        />
                                    </div>
                                    <div className="w-full sm:w-48 overflow-visible">
                                        <div className="flex gap-2">
                                            <CustomSelect
                                                value={sortBy}
                                                onChange={setSortBy}
                                                placeholder="Сортировка"
                                                options={[
                                                    { value: "created_at", label: "Дата создания" },
                                                    { value: "status", label: "Статус" },
                                                    { value: "doc_type", label: "Тип документа" },
                                                    { value: "name", label: "Имя" },
                                                ]}
                                                className="flex-1"
                                            />
                                            <Button
                                                variant="outline"
                                                size="icon"
                                                onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                                            >
                                                {sortOrder === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="w-full sm:w-auto">
                                        <Button variant="outline" onClick={resetFilters}>
                                            Сбросить
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </CollapsibleFilter>
            </div>

            {/* «Фильтр по сделке» для менеджеров убран (ТЗ п.2.3) — бэкенд
                сам отдаёт менеджеру документы его отдела и его сделок */}

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 mx-6">
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <div className="text-2xl font-bold text-blue-600">{stats.total}</div>
                                <p className="text-sm text-gray-600">Всего</p>
                            </div>
                            <FileText className="h-8 w-8 text-blue-600" />
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <div className="text-2xl font-bold text-gray-600">{stats.draft}</div>
                                <p className="text-sm text-gray-600">Черновики</p>
                            </div>
                            <Clock className="h-8 w-8 text-gray-500" />
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <div className="text-2xl font-bold text-yellow-600">{stats.underReview}</div>
                                <p className="text-sm text-gray-600">На проверке</p>
                            </div>
                            <AlertTriangle className="h-8 w-8 text-yellow-500" />
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <div className="text-2xl font-bold text-green-600">{stats.signed}</div>
                                <p className="text-sm text-gray-600">Подписано</p>
                            </div>
                            <FileCheck className="h-8 w-8 text-green-600" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* HR banner */}
            {isHR && (
                <div className="mb-4 mx-6 rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
                    Генерация HR-документов (найм, кадровый учёт, приказы) — в разработке
                </div>
            )}

            {/* Documents Table. На вкладке отдела остаётся под шаблонами: у
                кадров, юристов, партнёрского и КК вкладки клиентов нет, и это
                единственное место, где видны их загруженные документы. */}
            <Card className="mx-6 mb-6">
                <CardHeader>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <CardTitle>
                                {effectiveSection === 'department'
                                    ? 'Загруженные документы отдела'
                                    : 'Список документов'}
                            </CardTitle>
                            <CardDescription>
                                {documents.length > 0
                                    ? `Найдено ${totalDocuments} документов`
                                    : "Документов не найдено"}
                            </CardDescription>
                        </div>
                        <div className="w-full sm:w-48">
                            <ArchiveFilter
                                value={archiveFilter}
                                onChange={setArchiveFilter}
                                showTrash={isAdmin}
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {!documents || documents.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 text-center">
                            <FileText className="h-12 w-12 text-gray-300 mb-4" />
                            {effectiveSection === 'department' ? (
                                <>
                                    <p className="text-gray-500 font-medium text-lg">
                                        В этом отделе пока нет общих документов
                                    </p>
                                    <p className="mt-1 max-w-md text-sm text-gray-400">
                                        Сюда загружают файлы для всего отдела — шаблоны, прайсы, регламенты.
                                        Договоры и расписки по клиентам лежат во вкладке «Документы клиентов».
                                    </p>
                                    {canUploadOwn && (
                                        <Button className="mt-4" variant="outline" onClick={() => setUploadOwnOpen(true)}>
                                            <Upload className="mr-2 h-4 w-4" />
                                            Загрузить документ
                                        </Button>
                                    )}
                                </>
                            ) : (
                                <>
                                    <p className="text-gray-500 font-medium text-lg">Документов не найдено</p>
                                    <p className="text-sm text-gray-400 mt-1">Создайте первый документ из шаблона</p>
                                </>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-hidden rounded-md border">
                            {/* Ширина по содержимому (замечание 02.12.2026): короткие колонки
                                (ID, статусы, дата, действия) ужимаются по тексту — w-[1%] + nowrap,
                                текстовые делят остаток. Фиксированные ширины давали прокрутку вбок
                                и пустоту в «Типе». */}
                            <Table className="w-full min-w-[820px]">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-[1%] whitespace-nowrap px-3">ID</TableHead>
                                        <TableHead className="min-w-[90px] px-3">Тип</TableHead>
                                        <TableHead className="min-w-[90px] px-3">Клиент</TableHead>
                                        <TableHead className="min-w-[80px] px-3">Сделка</TableHead>
                                        <TableHead className="min-w-[110px] px-3">Ответственный</TableHead>
                                        <TableHead className="w-[1%] whitespace-nowrap px-3">Статус</TableHead>
                                        <TableHead className="w-[1%] whitespace-nowrap px-3">Подписание</TableHead>
                                        <TableHead className="w-[1%] whitespace-nowrap px-3">Дата</TableHead>
                                        <TableHead className="w-[1%] whitespace-nowrap px-3 text-right">Действия</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {documents.map((doc) => {
                                        const canSubmit = doc.status === "draft"
                                        const canReview = doc.status === "under_review"
                                        const canSign = doc.status === "approved"
                                        const canArchive = canUpdateDocs
                                        const isArchived = doc.is_archived

                                        return (
                                            <TableRow key={doc.id} className={doc.is_archived ? "bg-gray-200" : ""}>
                                                <TableCell className="px-3 align-top font-mono text-sm">{doc.id}</TableCell>
                                                <TableCell className="px-3 align-top">
                                                    <div className="break-words leading-5 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                                                        {(doc.scope === 'hr' || doc.scope === 'legal') && doc.title
                                                            ? doc.title
                                                            : typeLabel(doc.doc_type)}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-3 align-top text-sm">
                                                    <div className="break-words leading-5 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                                                        {(() => {
                                                            // Имя из бэкенда (резолвится в SQL по клиенту документа/сделки)
                                                            // надёжнее клиентского поиска: массивы deals/clients на фронте
                                                            // сужены (list_my_* у МОП) и не содержат чужих сущностей.
                                                            if (doc.client_name) {
                                                                return doc.client_name;
                                                            }
                                                            if (doc.client_id) {
                                                                return getClientLabel(doc.client_id);
                                                            }
                                                            if (doc.deal_id) {
                                                                return getClientFromDeal(doc.deal_id);
                                                            }
                                                            return "—";
                                                        })()}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-3 align-top text-sm">
                                                    <div className="break-words leading-5 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                                                        {doc.deal_id
                                                            ? (doc.deal_amount != null
                                                                ? `${Number(doc.deal_amount).toLocaleString()} ₸ (#${doc.deal_id})`
                                                                : getDealLabel(doc.deal_id))
                                                            : "—"}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-3 align-top text-sm">
                                                    <div className="break-words leading-5 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                                                        {doc.owner_name || "—"}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-3 align-top">
                                                    <div className="flex flex-col items-start gap-1">
                                                        <Badge className={`${statusColors[doc.status] || "bg-gray-100 text-gray-700"} whitespace-nowrap text-xs`}>
                                                            {statusLabels[doc.status] || doc.status}
                                                        </Badge>
                                                        {isArchived && (
                                                            <Badge className="bg-gray-100 text-gray-800 text-xs">Архив</Badge>
                                                        )}
                                                        {isAdmin && doc.is_hidden && (
                                                            <Badge className="bg-slate-700 text-white text-xs">Скрытый</Badge>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-3 align-top">
                                                    {doc.status === "signed" ? (
                                                        <Badge className="bg-green-100 text-green-800 text-xs">
                                                            Подписан
                                                        </Badge>
                                                    ) : doc.sign_status ? (
                                                        <Badge className={`${signStatusColors[doc.sign_status] || "bg-gray-100 text-gray-700"} text-xs`}>
                                                            {signStatusLabels[doc.sign_status] || doc.sign_status}
                                                        </Badge>
                                                    ) : (
                                                        <span className="text-gray-400 text-xs">—</span>
                                                    )}
                                                </TableCell>
                                                <TableCell className="px-3 align-top text-sm whitespace-nowrap">
                                                    {format(new Date(doc.created_at), "dd.MM.yyyy", { locale: ru })}
                                                </TableCell>
                                                <TableCell className="px-3 align-top text-right">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" className="h-8 w-8 p-0">
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuItem onClick={() => handleShowDetails(doc.id)}>
                                                                <FileText className="h-4 w-4 mr-2" />
                                                                Детали
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleViewFile(doc)}>
                                                                <Eye className="h-4 w-4 mr-2" />
                                                                Просмотр
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleDownload(doc)} disabled={!canDownloadDocs}>
                                                                <Download className="h-4 w-4 mr-2" />
                                                                Скачать PDF
                                                            </DropdownMenuItem>
                                                            {canUpdateDocs && (
                                                                <DropdownMenuItem onClick={() => triggerUploadForDoc(doc)}>
                                                                    <Upload className="h-4 w-4 mr-2" />
                                                                    Загрузить файл
                                                                </DropdownMenuItem>
                                                            )}
                                                            <DropdownMenuSeparator />

                                                            {/* Lifecycle actions. Submit доступен и создателю (documents.create),
                                                                не только documents.update — бэкенд разрешает submit по create. */}
                                                            {(canCreateDocs || canUpdateDocs) && canSubmit && (
                                                                <DropdownMenuItem onClick={() => handleSubmit(doc)}>
                                                                    <Send className="h-4 w-4 mr-2" />
                                                                    Отправить на проверку
                                                                </DropdownMenuItem>
                                                            )}
                                                            {canReviewDocs && canReview && (
                                                                <DropdownMenuItem onClick={() => { setReviewDoc(doc); setIsReviewOpen(true) }}>
                                                                    <ShieldCheck className="h-4 w-4 mr-2" />
                                                                    Ревью
                                                                </DropdownMenuItem>
                                                            )}
                                                            {canSendDocs && canSign && (
                                                                <DropdownMenuItem onClick={() => handleNewSendForSign(doc)}>
                                                                    <Send className="h-4 w-4 mr-2" />
                                                                    Отправить на подпись
                                                                </DropdownMenuItem>
                                                            )}

                                                            {/* Восстановление из корзины (ТЗ п.7.1) */}
                                                            {isAdmin && archiveFilter === "deleted" && (
                                                                <>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        onClick={async () => {
                                                                            try {
                                                                                const { restoreDocument } = await import("@/src/api/documents.api")
                                                                                await restoreDocument(doc.id)
                                                                                toast.success("Документ восстановлен из корзины")
                                                                                fetchDocuments()
                                                                            } catch (err: any) {
                                                                                toast.error(err?.message || "Не удалось восстановить документ")
                                                                            }
                                                                        }}
                                                                    >
                                                                        <ArchiveRestore className="h-4 w-4 mr-2" />
                                                                        Восстановить из корзины
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                            {canArchive && (
                                                                <>
                                                                    <DropdownMenuSeparator />
                                                                    {isArchived ? (
                                                                        <DropdownMenuItem onClick={() => { setDocToArchive(doc); setIsUnarchiveDialogOpen(true); }}>
                                                                            <ArchiveRestore className="h-4 w-4 mr-2" />
                                                                            Разархивировать
                                                                        </DropdownMenuItem>
                                                                    ) : (
                                                                        <DropdownMenuItem onClick={() => { setDocToArchive(doc); setIsArchiveDialogOpen(true); }}>
                                                                            <Archive className="h-4 w-4 mr-2" />
                                                                            Архивировать
                                                                        </DropdownMenuItem>
                                                                    )}
                                                                </>
                                                            )}
                                                            {/* Удаление — отдельный блок (не зависит от права архивации).
                                                                Админ удаляет любой документ, включая подписанный. */}
                                                            {canDeleteDocs && (
                                                                <>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        onClick={() => { setDeleteId(doc.id); setIsDeleteOpen(true) }}
                                                                        className="text-red-600"
                                                                    >
                                                                        <Trash2 className="h-4 w-4 mr-2" />
                                                                        {canRequestDocDelete ? "Удалить (запрос админу)" : "Удалить"}
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                        )
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
                {totalPages > 1 && (
                    <div className="pb-4">
                        <PaginationControls
                            currentPage={currentPage}
                            totalPages={totalPages}
                            onPageChange={handlePageChange}
                            isLoading={loading}
                        />
                    </div>
                )}
            </Card>
            </>)}

            {/* ── Create Document Dialog ─────────────────────────────── */}
            <Dialog open={isCreateOpen} onOpenChange={(open) => {
                setIsCreateOpen(open)
                if (!open) {
                    setFilteredDeals([])
                    setCreateError(null)
                }
            }}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Создать документ</DialogTitle>
                        <DialogDescription>
                            Генерация документа из шаблона на основе данных клиента и сделки.
                        </DialogDescription>
                    </DialogHeader>
                    
                    {/* Error display */}
                    {createError && (
                        <div className="rounded-md border border-red-200 bg-red-50 p-4">
                            <div className="flex">
                                <div className="flex-shrink-0">
                                    <XCircle className="h-5 w-5 text-red-400" />
                                </div>
                                <div className="ml-3">
                                    <h3 className="text-sm font-medium text-red-800">
                                        Ошибка создания документа
                                    </h3>
                                    <div className="mt-2 text-sm text-red-700">
                                        <p>{createError}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Клиент <span className="text-red-500">*</span></Label>
                            <ComboboxSelect
                                value={createForm.client_id}
                                onChange={(val) => {
                                    const selectedClient = findClient(val);
                                    // Найденного поиском запоминаем — для имени в таблице и карточке.
                                    if (selectedClient && !clients.some((c) => c.id.toString() === val)) {
                                        setClients((prev) => [...prev, selectedClient]);
                                    }
                                    const clientType = selectedClient?.client_type || "individual";
                                    setCreateForm({ 
                                        ...createForm, 
                                        client_id: val, 
                                        client_type: clientType,
                                        deal_id: "" 
                                    });
                                    setFilteredDeals([]);
                                    if (val && clientType) {
                                        loadDealsForClient(val, clientType);
                                    }
                                }}
                                options={clientOptions}
                                placeholder="Выберите клиента"
                                searchPlaceholder="Имя, телефон, ИИН..."
                                emptyText="Клиент не найден"
                                onSearchChange={(q) => clientSearch.search(q)}
                                loading={clientSearch.loading}
                            />
                            {!createForm.client_id && (
                                <p className="text-xs text-red-500">Выберите клиента</p>
                            )}
                        </div>
                        <div className="space-y-2">
                            <Label>Сделка <span className="text-red-500">*</span></Label>
                            <ComboboxSelect
                                value={createForm.deal_id}
                                onChange={(val) => setCreateForm({ ...createForm, deal_id: val })}
                                options={filteredDeals.map((d) => ({
                                    value: d.id.toString(),
                                    label: d.amount ? `${Number(d.amount).toLocaleString()} ₸ (#${d.id})` : `Сделка #${d.id}`,
                                }))}
                                placeholder="Выберите сделку"
                                searchPlaceholder="Поиск сделки..."
                                disabled={!createForm.client_id || loadingDeals}
                            />
                            {createForm.client_id && !loadingDeals && filteredDeals.length === 0 && (
                                <p className="text-xs text-orange-500">У клиента нет подходящих сделок</p>
                            )}
                            {!createForm.deal_id && createForm.client_id && filteredDeals.length > 0 && (
                                <p className="text-xs text-red-500">Выберите сделку</p>
                            )}
                        </div>
                        <div className="space-y-2 md:col-span-2">
                            <Label>Тип документа</Label>
                            <CustomSelect
                                value={createForm.doc_type}
                                onChange={handleDocTypeChange}
                                placeholder="Выберите тип"
                                options={creatableForRole}
                            />
                        </div>

                        {/* Extra fields based on doc_type */}
                        {Object.keys(createForm.extra).length > 0 && (
                            <div className="md:col-span-2 border-t pt-4 mt-2">
                                <Label className="text-sm font-semibold text-gray-700 mb-3 block">
                                    Дополнительные поля
                                </Label>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {Object.entries(createForm.extra).map(([key, val]) => (
                                        <div key={key} className="space-y-1">
                                            <Label className="text-xs text-gray-500">{getFieldLabel(key)}</Label>
                                            {isDateField(key) ? (
                                                <Input
                                                    type="date"
                                                    value={val || ""}
                                                    onChange={(e) => handleExtraChange(key, e.target.value)}
                                                />
                                            ) : (
                                                <Input
                                                    value={val || ""}
                                                    onChange={(e) => handleExtraChange(key, e.target.value)}
                                                    placeholder={getFieldLabel(key)}
                                                />
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="ghost">Отмена</Button>
                        </DialogClose>
                        <Button
                            onClick={handleCreate}
                            disabled={actionLoading || !createForm.client_id || !createForm.deal_id || filteredDeals.length === 0}
                        >
                            {actionLoading ? (
                                <>
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    Генерация...
                                </>
                            ) : (
                                "Сгенерировать"
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Details Dialog ──────────────────────────────────────── */}
            <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Документ #{selectedDoc?.id}</DialogTitle>
                        <DialogDescription>Подробная информация</DialogDescription>
                    </DialogHeader>
                    {selectedDoc && (
                        <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <Label className="text-sm text-gray-500">Тип</Label>
                                    <p className="font-medium">{typeLabel(selectedDoc.doc_type)}</p>
                                </div>
                                <div>
                                    <Label className="text-sm text-gray-500">Статус</Label>
                                    <div className="mt-1">
                                        <Badge className={`${statusColors[selectedDoc.status] || "bg-gray-100"} text-xs`}>
                                            {statusLabels[selectedDoc.status] || selectedDoc.status}
                                        </Badge>
                                    </div>
                                </div>
                                <div>
                                    <Label className="text-sm text-gray-500">ID Сделки</Label>
                                    <p className="font-medium">{selectedDoc.deal_id
                                        ? (selectedDoc.deal_amount != null
                                            ? `${Number(selectedDoc.deal_amount).toLocaleString()} ₸ (#${selectedDoc.deal_id})`
                                            : getDealLabel(selectedDoc.deal_id))
                                        : "—"}</p>
                                </div>
                                <div>
                                    <Label className="text-sm text-gray-500">Клиент</Label>
                                    <p className="font-medium">{selectedDoc.client_name || (selectedDoc.client_id ? getClientLabel(selectedDoc.client_id) : (selectedDoc.deal_id ? getClientFromDeal(selectedDoc.deal_id) : "—"))}</p>
                                </div>
                                <div>
                                    <Label className="text-sm text-gray-500">Дата создания</Label>
                                    <p className="font-medium">
                                        {format(new Date(selectedDoc.created_at), "dd.MM.yyyy HH:mm", { locale: ru })}
                                    </p>
                                </div>
                                {(selectedDoc.sign_status || selectedDoc.status === "signed") && (
                                    <div>
                                        <Label className="text-sm text-gray-500">Подписание</Label>
                                        <div className="mt-1">
                                            {selectedDoc.status === "signed" ? (
                                                <Badge className="bg-green-100 text-green-800 text-xs">
                                                    Подписан
                                                </Badge>
                                            ) : (
                                                <Badge className={`${signStatusColors[selectedDoc.sign_status!] || "bg-gray-100"} text-xs`}>
                                                    {signStatusLabels[selectedDoc.sign_status!] || selectedDoc.sign_status}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                            {selectedDoc.file_path_pdf && (
                                <div>
                                    <Label className="text-sm text-gray-500">PDF файл</Label>
                                    <p className="text-xs text-gray-600 break-all">{selectedDoc.file_path_pdf}</p>
                                </div>
                            )}
                            {selectedDoc.file_path_docx && (
                                <div>
                                    <Label className="text-sm text-gray-500">DOCX файл</Label>
                                    <p className="text-xs text-gray-600 break-all">{selectedDoc.file_path_docx}</p>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── История подписания ─────────────────────────── */}
                    <div className="mt-4 border-t pt-4">
                        <div className="flex items-center gap-2 mb-3">
                            <History className="h-4 w-4 text-gray-500" />
                            <span className="text-sm font-semibold text-gray-700">История подписания</span>
                        </div>
                        {signHistoryLoading && (
                            <p className="text-sm text-muted-foreground flex items-center gap-2">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Загрузка...
                            </p>
                        )}
                        {!signHistoryLoading && signHistoryError && (
                            <p className="text-sm text-muted-foreground">{signHistoryError}</p>
                        )}
                        {!signHistoryLoading && !signHistoryError && signHistory.length === 0 && (
                            <p className="text-sm text-muted-foreground">Документ ещё не отправлялся на подписание</p>
                        )}
                        {!signHistoryLoading && !signHistoryError && signHistory.length > 0 && (
                            <ol className="space-y-2">
                                {signHistory.map((evt, idx) => (
                                    <li key={idx} className="flex gap-3 text-sm">
                                        <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-blue-400 mt-1.5" />
                                        <div className="min-w-0">
                                            <span className="font-medium text-gray-800">
                                                {signHistoryEventLabel(evt.type)}
                                            </span>
                                            {evt.channel && (
                                                <span className="ml-1 text-gray-500">· {evt.channel.toUpperCase()}</span>
                                            )}
                                            {evt.by && (
                                                <span className="ml-1 text-gray-500">· {evt.by}</span>
                                            )}
                                            {evt.method && (
                                                <span className="ml-1 text-gray-500">· {evt.method}</span>
                                            )}
                                            <p className="text-xs text-gray-400">
                                                {format(new Date(evt.at), "dd.MM.yyyy HH:mm:ss", { locale: ru })}
                                                {evt.ip && <span> · IP: {evt.ip}</span>}
                                                {evt.status && <span> · {evt.status}</span>}
                                            </p>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </div>

                    <DialogFooter className="flex gap-2">
                        {selectedDoc && (
                            <>
                                <Button variant="outline" onClick={() => handleViewFile(selectedDoc)}>
                                    <Eye className="h-4 w-4 mr-2" />
                                    Просмотр
                                </Button>
                                <Button variant="outline" onClick={() => handleDownload(selectedDoc)}>
                                    <Download className="h-4 w-4 mr-2" />
                                    Скачать
                                </Button>
                            </>
                        )}
                        <Button onClick={() => setIsDetailsOpen(false)}>Закрыть</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Delete Dialog ───────────────────────────────────────── */}
            <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{canRequestDocDelete ? "Запросить удаление документа?" : "Удалить документ?"}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {canRequestDocDelete
                                ? "Запрос на удаление будет отправлен администратору на одобрение. Документ удалится только после подтверждения."
                                : "Это действие нельзя отменить. Если данные в документе неверны — удалите его и создайте новый."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Отмена</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteConfirm} className="bg-red-600 hover:bg-red-700">
                            {canRequestDocDelete ? "Отправить запрос" : "Удалить"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* ── Review Dialog ───────────────────────────────────────── */}
            <Dialog open={isReviewOpen} onOpenChange={setIsReviewOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Ревью документа #{reviewDoc?.id}</DialogTitle>
                        <DialogDescription>
                            Утвердите или верните документ на доработку.
                        </DialogDescription>
                    </DialogHeader>
                    {reviewDoc && (
                        <div className="space-y-3">
                            <div className="flex items-center gap-2">
                                <span className="text-sm text-gray-500">Тип:</span>
                                <span className="font-medium">{typeLabel(reviewDoc.doc_type)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-sm text-gray-500">Текущий статус:</span>
                                <Badge className={`${statusColors[reviewDoc.status] || "bg-gray-100"} text-xs`}>
                                    {statusLabels[reviewDoc.status] || reviewDoc.status}
                                </Badge>
                            </div>
                        </div>
                    )}
                    <DialogFooter className="flex gap-2">
                        <DialogClose asChild>
                            <Button variant="ghost">Отмена</Button>
                        </DialogClose>
                        <Button
                            variant="outline"
                            onClick={() => handleReview("return")}
                            disabled={actionLoading}
                            className="border-orange-300 text-orange-700 hover:bg-orange-50"
                        >
                            <XCircle className="h-4 w-4 mr-2" />
                            Вернуть
                        </Button>
                        <Button
                            onClick={() => handleReview("approve")}
                            disabled={actionLoading}
                            className="bg-green-600 hover:bg-green-700"
                        >
                            {actionLoading ? (
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            ) : (
                                <CheckCircle className="h-4 w-4 mr-2" />
                            )}
                            Утвердить
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── Send for Signing Dialog (Link-based & Email) ────────────────── */}
            <Dialog open={isSignLinkOpen} onOpenChange={setIsSignLinkOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            <div className="flex items-center gap-2">
                                <Link className="h-5 w-5 text-blue-600" />
                                Отправить на подпись
                            </div>
                        </DialogTitle>
                        <DialogDescription>
                            Документ #{signLinkDoc?.id} — {signLinkDoc ? typeLabel(signLinkDoc.doc_type) : ""}
                        </DialogDescription>
                    </DialogHeader>

                    {signLinkLoading ? (
                        <div className="flex flex-col items-center justify-center py-10 gap-3">
                            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                            <p className="text-sm text-gray-500">Генерация ссылки для подписи...</p>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            {/* Email input */}
                            <div className="space-y-2">
                                <Label htmlFor="sign-email">Email клиента</Label>
                                <div className="flex items-center gap-2">
                                    <Mail className="h-4 w-4 text-gray-400" />
                                    <Input
                                        id="sign-email"
                                        type="email"
                                        placeholder="client@example.com"
                                        value={signEmail}
                                        onChange={(e) => setSignEmail(e.target.value)}
                                        className="flex-1"
                                    />
                                </div>
                                <p className="text-xs text-gray-500">
                                    Отправить письмо со ссылкой для подписи на указанный email
                                </p>
                            </div>

                            {/* Send email button */}
                            <Button
                                onClick={handleSendEmailSign}
                                disabled={!signEmail || signLinkLoading}
                                className="w-full"
                            >
                                {signLinkLoading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        Отправка...
                                    </>
                                ) : (
                                    <>
                                        <Send className="h-4 w-4 mr-2" />
                                        Отправить на email
                                    </>
                                )}
                            </Button>

                            <div className="relative">
                                <div className="absolute inset-0 flex items-center">
                                    <span className="w-full border-t" />
                                </div>
                                <div className="relative flex justify-center text-xs uppercase">
                                    <span className="bg-background px-2 text-muted-foreground">Или поделиться ссылкой</span>
                                </div>
                            </div>

                            {signLinkUrl ? (
                                <>
                                    {/* Link display */}
                                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                                        <p className="text-xs text-blue-700 font-medium mb-2">Ссылка для клиента:</p>
                                        <div className="flex items-center gap-2">
                                            <Input
                                                readOnly
                                                value={signLinkUrl}
                                                className="bg-white text-sm font-mono"
                                            />
                                            <Button
                                                variant="outline"
                                                size="icon"
                                                onClick={handleCopySignLink}
                                                title="Копировать"
                                            >
                                                <Copy className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Quick share buttons */}
                                    <div className="space-y-2">
                                        <p className="text-xs text-gray-500 font-medium">Быстрая отправка:</p>
                                        <div className="grid grid-cols-2 gap-2">
                                            <Button
                                                variant="outline"
                                                onClick={handleShareWhatsApp}
                                                className="border-green-200 text-green-700 hover:bg-green-50 h-11"
                                            >
                                                <MessageCircle className="h-4 w-4 mr-2" />
                                                WhatsApp
                                            </Button>
                                            <Button
                                                variant="outline"
                                                onClick={handleShareTelegram}
                                                className="border-blue-200 text-blue-700 hover:bg-blue-50 h-11"
                                            >
                                                <Send className="h-4 w-4 mr-2" />
                                                Telegram
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Info */}
                                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                                        <div className="flex items-start gap-2">
                                            <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                                            <div className="text-xs text-gray-600">
                                                <p>Клиент откроет ссылку, просмотрит документ и поставит графическую подпись.</p>
                                                <p className="mt-1">После подписания вы получите <strong>уведомление в Telegram</strong>, а статус документа изменится автоматически.</p>
                                            </div>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center">
                                    <XCircle className="h-8 w-8 text-red-400 mx-auto mb-2" />
                                    <p className="text-sm text-red-700">Не удалось сгенерировать ссылку</p>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => signLinkDoc && handleSendForSign(signLinkDoc)}
                                        className="mt-3"
                                    >
                                        <RefreshCw className="h-4 w-4 mr-2" />
                                        Повторить
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}

                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setIsSignLinkOpen(false)}>Закрыть</Button>
                        {signLinkUrl && (
                            <Button onClick={handleCopySignLink}>
                                <Copy className="h-4 w-4 mr-2" />
                                Копировать ссылку
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── PDF Viewer Dialog ───────────────────────────────────── */}
            <PdfViewer
                isOpen={isPdfViewerOpen}
                onClose={() => setIsPdfViewerOpen(false)}
                documentId={selectedPdfDoc?.id || 0}
                documentName={selectedPdfDoc ? typeLabel(selectedPdfDoc.doc_type) : undefined}
            />

            {/* ── New Send for Signature Modal (with channel selection) ──── */}
            <SendForSignatureModal
                open={isNewSignModalOpen}
                onOpenChange={setIsNewSignModalOpen}
                document={newSignDoc}
                onSuccess={handleNewSignSuccess}
                docTypeLabel={newSignDoc ? typeLabel(newSignDoc.doc_type) : undefined}
                requiresApproval={!isAdmin}
            />

            {/* ── Archive Dialog ─────────────────────────────────────────── */}
            <AlertDialog open={isArchiveDialogOpen} onOpenChange={setIsArchiveDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Архивировать документ?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Документ будет перемещен в архив. Вы сможете восстановить его позже.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Отмена</AlertDialogCancel>
                        <AlertDialogAction onClick={handleArchiveDocument}>
                            Архивировать
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* ── Unarchive Dialog ───────────────────────────────────────── */}
            <AlertDialog open={isUnarchiveDialogOpen} onOpenChange={setIsUnarchiveDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Разархивировать документ?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Документ будет восстановлен из архива и снова станет доступен.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Отмена</AlertDialogCancel>
                        <AlertDialogAction onClick={handleUnarchiveDocument}>
                            Разархивировать
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <TemplatePreviewModal
                open={!!previewTpl}
                onClose={() => setPreviewTpl(null)}
                docType={previewTpl?.doc_type ?? null}
                title={previewTpl?.title_ru}
            />

            {/* Отдел загрузки: у обычной роли он один, админ и руководство
                выбирают явно — раньше их документы молча падали в 'management' */}
            <UploadOwnDocumentModal
                open={uploadOwnOpen}
                onClose={() => setUploadOwnOpen(false)}
                onSuccess={() => { setUploadOwnOpen(false); fetchDocuments() }}
                scopes={availableDeptScopes}
                defaultScope={deptScope ?? availableDeptScopes[0] ?? 'management'}
            />
        </>
    )
}
