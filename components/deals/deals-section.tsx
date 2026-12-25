"use client";

import { useState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { User } from "@/src/models/users.model";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CustomSelect } from "@/components/ui/custom-select";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Handshake,
  Plus,
  Search,
  Phone,
  Mail,
  Building,
  Calendar,
  FileText,
  CheckCircle,
  Clock,
  AlertTriangle,
  Edit,
  Trash2,
  RefreshCw,
  Eye,
  Archive,
  ArchiveRestore,
  ChevronUp,
  ChevronsUpDown,
  Check,
  ArrowUp,
  ArrowDown,
  LayoutGrid,
  List,
  UserX,
} from "lucide-react";
import { getCurrentUser, getCurrentCompany, hasPermission, getRoleCode } from "@/lib/auth";
import { ArchiveFilter, ArchiveFilterValue } from "@/components/ui/archive-filter";
import { CollapsibleFilter } from "@/components/ui/collapsible-filter";
import { getMe } from "@/src/api/auth.api";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ru } from "date-fns/locale";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import * as ClientAPI from "@/src/api/clients.api"; // Import all as ClientAPI
import * as BranchesAPI from "@/src/api/branches.api";
import * as FeedAPI from "@/src/api/feed.api";
import type { PendingEdit } from "@/src/models/feed.model";
import { PendingEditNotice, loadPendingEdit, submitResultText, withPendingChanges } from "@/components/feed/pending-edit";
import * as FunnelsAPI from "@/src/api/funnels.api";
import { getMyPermissions } from "@/src/api/permissions.api";
import { KanbanBoard } from "@/components/deals/kanban-board";
import { LazyMount } from "@/components/ui/lazy-mount";
import { AssignLeadDialog } from "@/components/leads/assign-lead-dialog";
import { RejectedLeads } from "@/components/leads/rejected-leads";
import { LeadsTable } from "@/components/leads/leads-table";
import { LeadsFilters } from "@/components/leads/leads-filters";
import { DEFAULT_LEAD_VIEW, leadListParams, sourceApi, type LeadScope, type LeadView } from "@/lib/lead-view";
import { useViewSettings } from "@/hooks/useViewSettings";
import { take_lead } from "@/src/api/leads.api";
import { take_deal } from "@/src/api/deals.api";
import type { Funnel } from "@/src/models/funnels.model";
import type { FunnelBoardDeal } from "@/src/models/funnel-stages.model";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { ArchivedLeadsNoDeal } from "@/components/leads/archived-leads-no-deal";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { ComboboxSelect } from "@/components/searchable-combobox";

// Права на воронки и список воронок с прошлого открытия страницы. Без этого
// страница стартовала в режиме «Сделки» и переключалась на «Лиды» только после
// ответа сервера — было видно мелькание (замечание 16.12.2026).
let funnelsViewCache: { canView: boolean; canViewDeals: boolean; funnels: Funnel[] } | null = null;

// Поиск по лидам живёт до перезагрузки вкладки: вернулись из карточки лида —
// выборка на месте. На сервере не хранится.
let lastLeadSearch = "";

// Раздел «Лиды» (канбан, список, отказники, корзина) и раздел «Сделки» — один
// компонент: карточки сделок на доске используют те же окна правки и архива.
export function DealsSection({ section }: { section: "leads" | "deals" }) {
  const isLeadsSection = section === "leads";

  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [statusGroupFilter, setStatusGroupFilter] = useState("all");
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilterValue>("active");
  const [branchFilter, setBranchFilter] = useState<number | undefined>(undefined);
  const [availableBranches, setAvailableBranches] = useState<{ id: number, name: string }[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [amountMin, setAmountMin] = useState("");
  const [amountMax, setAmountMax] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [deals, setDeals] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(!isLeadsSection);
  const [error, setError] = useState("");
  const [user, setUser] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [canWrite, setCanWrite] = useState(false);

  // Check if user has elevated role (leadership, control, system_admin)
  const isElevatedRole = () => {
    const roleCode = getRoleCode(user);
    // getRoleCode отдаёт нормализованные коды (leadership → management,
    // control → quality_control); старые оставлены на всякий случай.
    return roleCode === 'management' || roleCode === 'quality_control' || roleCode === 'system_admin'
      || roleCode === 'leadership' || roleCode === 'control';
  };
  const [clients, setClients] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  // Серверный поиск лида в выпадашке: null = показываем стартовый список,
  // массив = результаты поиска по всей БД (?q=). Так находятся ВСЕ лиды, а не
  // только загруженная в память тысяча.
  const [leadSearchResults, setLeadSearchResults] = useState<any[] | null>(null);
  const [leadSearchLoading, setLeadSearchLoading] = useState(false);
  const leadSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Серверный поиск клиента: в памяти страницы только первые 100 клиентов
  // (больше сервер за раз не отдаёт), остальных выпадашка не находила.
  const [clientSearchResults, setClientSearchResults] = useState<any[] | null>(null);
  const [clientSearchLoading, setClientSearchLoading] = useState(false);
  const clientSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Kanban view state
  // Вид раздела «Лиды»: режим, воронка, область, филиал, источник, сортировка —
  // у пользователя на сервере (ТЗ «Доработки Ziperion» п.3).
  const { view: leadView, ready: leadViewReady, update: updateLeadView } = useViewSettings<LeadView>("leads", DEFAULT_LEAD_VIEW);
  const [leadTab, setLeadTab] = useState<"leads" | "rejected" | "trash">("leads");
  const [boardSearchInput, setBoardSearchInput] = useState(() => (isLeadsSection ? lastLeadSearch : ""));
  const [boardSearch, setBoardSearch] = useState(() => (isLeadsSection ? lastLeadSearch.trim() : ""));
  const [funnelsLoaded, setFunnelsLoaded] = useState(() => funnelsViewCache !== null);
  // Фильтры раздела «Сделки» — тоже у пользователя (строка параметров адреса).
  const { view: dealsView, ready: dealsViewReady, update: updateDealsView } = useViewSettings<{ query: string }>("deals", { query: "" });
  const dealsRestored = useRef(false);
  const [canViewFunnels, setCanViewFunnels] = useState(() => funnelsViewCache?.canView ?? false);
  // Роли визового/партнёрского отдела видят канбан (funnels.view), но НЕ имеют
  // deals.view — список сделок им отдаёт 403. Держим флаг, чтобы не грузить
  // сделки и не показывать «Access forbidden» (обратная связь 10.07.2026).
  const [canViewDeals, setCanViewDeals] = useState(() => funnelsViewCache?.canViewDeals ?? true);
  const [funnels, setFunnels] = useState<Funnel[]>(() => funnelsViewCache?.funnels ?? []);
  const [selectedFunnelId, setSelectedFunnelId] = useState<number | null>(() => funnelsViewCache?.funnels[0]?.id ?? null);
  const [kanbanRefreshKey, setKanbanRefreshKey] = useState(0);

  // Dialog states
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [isStatusDialogOpen, setIsStatusDialogOpen] = useState(false);
  const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
  const [isUnarchiveDialogOpen, setIsUnarchiveDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [dealToArchive, setDealToArchive] = useState<any>(null);
  const [dealToDelete, setDealToDelete] = useState<any>(null);

  // Current deal states
  const [currentDeal, setCurrentDeal] = useState<any>(null);
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);

  // Stage move from modal
  const [modalStages, setModalStages] = useState<any[]>([]);
  const [modalMoveStageId, setModalMoveStageId] = useState<string>("");
  const [isMovingStage, setIsMovingStage] = useState(false);

  // Form states
  const [newDeal, setNewDeal] = useState({
    lead_id: 0,
    client_id: 0,
    client_type: "individual",
    owner_id: 0,
    funnel_id: 0,
    amount: 0,
    currency: "KZT",
    status: "new",
  });

  const [editDeal, setEditDeal] = useState({
    lead_id: 0,
    client_id: 0,
    client_type: "individual",
    owner_id: 0,
    amount: 0,
    currency: "KZT",
    status: "new",
  });

  const extractList = (res: any): any[] => {
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.items)) return res.items;
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res?.data?.items)) return res.data.items;
    if (Array.isArray(res?.data?.data)) return res.data.data;
    return [];
  };

  // Fetch branches for elevated roles
  useEffect(() => {
    if (isElevatedRole()) {
      const fetchBranches = async () => {
        setBranchesLoading(true);
        try {
          const res = await BranchesAPI.listBranches();
          const branchesData = Array.isArray(res) ? res : (res as any)?.data || [];
          setAvailableBranches(branchesData.map((b: any) => ({ id: b.id, name: b.name })));
        } catch (e) {
          console.error("Failed to load branches", e);
        } finally {
          setBranchesLoading(false);
        }
      };
      fetchBranches();
    }
  }, [user]);

  // Fetch funnels + funnel permission for the kanban view
  useEffect(() => {
    if (!user) return;
    const loadFunnelsData = async () => {
      try {
        const permissionData = await getMyPermissions();
        const canView = Boolean(permissionData?.scopes?.["funnels.view"]);
        const canDeals = Boolean(permissionData?.scopes?.["deals.view"]);
        setCanViewFunnels(canView);
        setCanViewDeals(canDeals);
        if (!canView) {
          funnelsViewCache = { canView, canViewDeals: canDeals, funnels: [] };
          return;
        }

        const funnelData = await FunnelsAPI.listFunnels();
        const activeFunnels = (funnelData || []).filter((f) => f.is_active);
        const list = activeFunnels.length ? activeFunnels : funnelData || [];
        setFunnels(list);
        funnelsViewCache = { canView, canViewDeals: canDeals, funnels: list };

        if (list.length > 0) {
          setSelectedFunnelId((prev) => prev ?? list[0].id);
        }
      } catch (err) {
        console.error("Error loading funnels for kanban view:", err);
        setCanViewFunnels(false);
      } finally {
        setFunnelsLoaded(true);
      }
    };
    loadFunnelsData();
  }, [user]);

  // Fetch user data like sidebar does
  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const userData = await getMe();
        setUser(userData);
        // Use role.id and map it to role name like the sidebar does
        const userRole = getRoleCode(userData);
        const hasWriteAccess = userData && hasPermission(userRole, ["deals:write"]);
        setCanWrite(hasWriteAccess);
      } catch (error) {
        console.error("Failed to fetch user data", error);
        // Fallback to localStorage
        const localUser = getCurrentUser();
        setUser(localUser);
        const userRole = getRoleCode(localUser);
        setCanWrite(!!(localUser && hasPermission(userRole, ["deals:write"])));
      }
    };

    fetchUserData();
  }, []);

  const [statusUpdate, setStatusUpdate] = useState({
    to: "",
    comment: "",
  });

  // ─── Status transition rules ────────────────────────────────
  const FINAL_STATUSES = ["won", "lost", "cancelled"];

  const allowedTransitions: Record<string, string[]> = {
    new: ["in_progress", "negotiation", "won", "lost", "cancelled"],
    in_progress: ["negotiation", "won", "lost", "cancelled"],
    negotiation: ["won", "lost", "cancelled"],
    // won, lost, cancelled are final — no transitions
  };

  const statusLabelMap: Record<string, string> = {
    new: "Новая",
    in_progress: "В работе",
    negotiation: "Переговоры",
    won: "Выиграна",
    lost: "Проиграна",
    cancelled: "Отменена",
  };

  const isFinalStatus = (status: string) => FINAL_STATUSES.includes(status);

  const getTransitionOptions = (currentStatus: string) => {
    const allowed = allowedTransitions[currentStatus] || [];
    return allowed.map((s) => ({ value: s, label: statusLabelMap[s] || s }));
  };

  // Pagination & Search params
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const currentPage = Number(searchParams.get('page')) || 1;
  const limit = 15;
  const [totalDeals, setTotalDeals] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  // Initialize filter states from URL
  useEffect(() => {
    setStatusFilter(searchParams.get('status') || 'all');
    setStatusGroupFilter(searchParams.get('status_group') || 'all');
    setArchiveFilter((searchParams.get('archive') as ArchiveFilterValue) || 'active');
    setAmountMin(searchParams.get('amount_min') || '');
    setAmountMax(searchParams.get('amount_max') || '');
    setCurrencyFilter(searchParams.get('currency') || '');
    setClientFilter(searchParams.get('client_id') || '');
    const branchId = Number(searchParams.get('branch_id') || 0);
    setBranchFilter(branchId > 0 ? branchId : undefined);
    setSortBy(searchParams.get('sort_by') || 'created_at');
    setSortOrder((searchParams.get('order') as 'asc' | 'desc') || 'desc');
  }, [searchParams]);

  // Update URL when filters change
  const updateURL = () => {
    if (isLeadsSection || !dealsRestored.current) return;
    const params = new URLSearchParams();
    if (currentPage > 1) params.set('page', currentPage.toString());
    if (searchTerm) params.set('q', searchTerm);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (statusGroupFilter !== 'all') params.set('status_group', statusGroupFilter);
    if (archiveFilter !== 'active') params.set('archive', archiveFilter);
    if (amountMin) params.set('amount_min', amountMin);
    if (amountMax) params.set('amount_max', amountMax);
    if (currencyFilter) params.set('currency', currencyFilter);
    if (clientFilter) params.set('client_id', clientFilter);
    if (branchFilter) params.set('branch_id', String(branchFilter));
    params.set('sort_by', sortBy);
    params.set('order', sortOrder);
    router.push(`${pathname}?${params.toString()}`);
    // Запоминаем фильтры и сортировку; страницу, поиск, архив и клиента — нет.
    const saved = new URLSearchParams(params);
    ["page", "q", "archive", "client_id"].forEach((k) => saved.delete(k));
    if (saved.toString() !== dealsView.query) updateDealsView({ query: saved.toString() });
  };

  // Открыли «Сделки» без параметров в адресе — возвращаем прошлые фильтры.
  useEffect(() => {
    if (isLeadsSection || !dealsViewReady || dealsRestored.current) return;
    dealsRestored.current = true;
    if (!searchParams.toString() && dealsView.query) router.replace(`${pathname}?${dealsView.query}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealsViewReady]);

  // Reset filters
  const resetFilters = () => {
    setStatusFilter('all');
    setStatusGroupFilter('all');
    setAmountMin('');
    setAmountMax('');
    setCurrencyFilter('');
    setClientFilter('');
    setBranchFilter(undefined);
    setSortBy('created_at');
    setSortOrder('desc');
    setSearchTerm('');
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
  }, [statusFilter, statusGroupFilter, archiveFilter, amountMin, amountMax, currencyFilter, clientFilter, sortBy, sortOrder, branchFilter]);

  const fetchDeals = async () => {
    if (isLeadsSection) return; // раздел «Лиды» список сделок не показывает
    // У ролей без deals.view (визовый/партнёрский отдел) списка сделок нет —
    // они работают в канбане лидов. Не дёргаем /deals, чтобы не ловить 403.
    if (!canViewDeals) {
      setDeals([]);
      setTotalDeals(0);
      setTotalPages(1);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const { list_deals, list_my_deals } = await import("@/src/api/deals.api");
      const params: any = { page: currentPage, size: limit };
      if (searchTerm) params.q = searchTerm;
      if (statusFilter !== "all") params.status = statusFilter;
      if (statusGroupFilter !== "all") params.status_group = statusGroupFilter;
      if (archiveFilter !== "active") params.archive = archiveFilter;
      if (amountMin) params.amount_min = amountMin;
      if (amountMax) params.amount_max = amountMax;
      if (currencyFilter) params.currency = currencyFilter;
      if (clientFilter) params.client_id = clientFilter;
      if (branchFilter) params.branch_id = branchFilter;
      params.sort_by = sortBy;
      params.order = sortOrder;

      // Get current user data directly to ensure we have the latest role
      const currentUser = getCurrentUser();
      const userRole = getRoleCode(currentUser) || getRoleCode(user);

      console.log('User role check:', {
        currentUser,
        currentUserRole: getRoleCode(currentUser),
        currentUserRoleId: currentUser?.role_id,
        stateUserRole: getRoleCode(user),
        stateUserId: user?.role_id,
        userRole
      });

      // Все роли используют ролевой эндпоинт /deals (ListForRole). Для sales это
      // сделки своего отдела+филиала (ScopeKindBranch), а не все сделки компании.
      const effectiveView = 'all';

      console.log('fetchDeals called:', {
        userRole,
        currentUserRole: getRoleCode(currentUser),
        stateUserRole: getRoleCode(user),
        effectiveView,
        endpoint: effectiveView === "all" ? '/deals' : '/deals/my'
      });

      // Use effectiveView as finalView (no extra safeguard needed)
      const finalView = effectiveView;

      const res = finalView === "all"
        ? await list_deals(undefined, params)
        : await list_my_deals(undefined, params);
      let data;
      if (res?.items && Array.isArray(res.items)) {
        data = res.items;
      } else if (Array.isArray(res)) {
        data = res;
      } else if (res?.data && Array.isArray(res.data)) {
        data = res.data;
      } else {
        data = [];
      }
      let total = res?.pagination?.total || res?.total || data.length;
      let totalPagesFromBackend = res?.pagination?.total_pages || Math.ceil(total / limit);

      setDeals(data);
      setTotalDeals(total);
      setTotalPages(totalPagesFromBackend);
    } catch (err: any) {
      console.error("Error loading deals:", err);
      // 403 = у роли нет доступа к списку сделок (визовый/партнёрский отдел).
      // Это не ошибка страницы — они видят канбан лидов, поэтому просто
      // очищаем список без блокирующего баннера «Access forbidden».
      const isForbidden =
        err?.response?.status === 403 ||
        err?.status === 403 ||
        /forbidden|permission/i.test(err?.message || "");
      if (isForbidden) {
        setCanViewDeals(false);
        setDeals([]);
        setTotalDeals(0);
        setTotalPages(1);
      } else {
        setError(err?.message || "Ошибка при загрузке сделок");
        toast.error("Ошибка при загрузке сделок");
      }
    } finally {
      setIsLoading(false);
    }
  };

  // ComboboxSelect вынесен на уровень модуля (см. ниже) — иначе он
  // пересоздавался каждый рендер и выпадашка «схлопывалась» при серверном
  // поиске (каждое нажатие меняет state → ремоунт).

  const handlePageChange = (page: number) => {
    const params = new URLSearchParams(searchParams);
    params.set('page', page.toString());
    router.push(`${pathname}?${params.toString()}`);
  };

  // Fetch meta data (dictionaries) on component mount
  useEffect(() => {
    const loadMeta = async () => {
      try {
        console.log('=== LOAD META START ===');
        let userData = getCurrentUser();
        const companyData = getCurrentCompany();
        
        console.log('loadMeta - userData:', userData);
        console.log('loadMeta - companyData:', companyData);

        // Temporary fix: if user data is missing but token exists, try to get user data
        if (!userData) {
          console.log('User data is null, checking for token...');
          const token = localStorage.getItem("auth_token");
          console.log('Token exists:', !!token);
          if (token && companyData) {
            // Create minimal user data from company data
            const tempUser = {
              id: companyData.id.toString(),
              full_name: companyData.name,
              email: companyData.email || '',
              phone: companyData.phone || '',
              role: { id: 10, code: 'sales', legacy_name: 'sales' },
              company_name: companyData.name,
              role_id: 10,
              is_verified: true,
              status: 'active'
            };
            userData = tempUser; // Use this data for API calls
          }
        }

        if (!userData) {
          // router.push("/auth/login"); // Temporarily disabled to test redirect issue
          console.log("User data missing, but continuing anyway for testing");
          return;
        }

        console.log("User data found, proceeding with API calls...");
        setUser(userData);
        setCompany(companyData);

        // Load clients (for dropdown)
        try {
          // Клиенты — общая база (сервер отдаёт менеджеру всех клиентов), поэтому
          // берём общий список: сужение до «своих» прятало клиентов из выпадашки
          // и не давало создать сделку. На 403 ниже есть откат к listMyClients.
          const res = await ClientAPI.listClients({ page: 1, size: 1000 });
          console.log('Clients API response:', res);
          const clientsData = extractList(res);
          setClients(clientsData);
          console.log('Clients loaded:', clientsData.length);
        } catch (err: any) {
          console.error("Error loading clients:", err);
          console.error("Client error details:", {
            message: err?.message,
            status: err?.response?.status,
            statusText: err?.response?.statusText,
            data: err?.response?.data
          });
          // Fallback to listMyClients if listClients fails
          try {
            console.log('Falling back to listMyClients');
            const res = await ClientAPI.listMyClients({ page: 1, size: 1000 });
            console.log('Fallback clients API response:', res);
            const clientsData = extractList(res);
            setClients(clientsData);
            console.log('Clients loaded via fallback:', clientsData.length);
          } catch (fallbackErr: any) {
            console.error("Fallback also failed:", fallbackErr);
            console.error("Fallback error details:", {
              message: fallbackErr?.message,
              status: fallbackErr?.response?.status,
              statusText: fallbackErr?.response?.statusText,
              data: fallbackErr?.response?.data
            });
          }
        }

        // Load leads (for dropdown)
        try {
          console.log('=== DEALS PAGE: Starting leads load ===');
          const { list_leads, list_my_leads } = await import("@/src/api/leads.api");
          
          // Get current user to determine which API to use
          const currentUser = getCurrentUser();
          console.log('Deals page - loading leads for user:', currentUser?.role);
          console.log('Current user object:', currentUser);
          
          // Лиды берём общим списком: сервер сам режет выдачу по scope (менеджеру
          // — лиды его филиала и отдела). Раньше здесь звали list_my_leads, и
          // выпадашка была пуста — входящие лиды висят на админе интеграции,
          // своих у менеджера нет. list_my_leads остаётся запасным вариантом на
          // случай 403.
          let leadsRes;
          try {
            leadsRes = await list_leads(undefined, { page: 1, size: 1000, status_group: "active" });
          } catch (leadsError: any) {
            if (leadsError?.response?.status === 403) {
              console.log('list_leads returned 403, falling back to list_my_leads');
              leadsRes = await list_my_leads(undefined, { page: 1, size: 1000, status_group: "active" });
            } else {
              throw leadsError;
            }
          }
            
          const leadsData = extractList(leadsRes);
          console.log('Processed leads data:', leadsData);
          console.log('Leads data type:', Array.isArray(leadsData) ? 'array' : typeof leadsData);
          console.log('Leads data length:', leadsData.length);
          
          setLeads(leadsData);
          console.log('Leads loaded:', leadsData.length, 'leads');
          console.log('=== DEALS PAGE: Leads load completed ===');
        } catch (err) {
          console.error("Error loading leads:", err);
        }

        // Список «Ответственный»: пытаемся загрузить ВСЕХ сотрудников — админу/
        // руководству нужно уметь назначить сделку на любого. Раньше это
        // гейтилось по точному коду роли ("system_admin"/"leadership"), и из-за
        // расхождения кода/гонки загрузки роли админ видел ТОЛЬКО СЕБЯ. Теперь
        // просто пробуем listUsers(); нет доступа (403 у sales/visa/partner) —
        // остаётся текущий пользователь (они и так назначают сделку на себя).
        const currentUserForDropdown = userData ? {
          id: typeof userData.id === 'string' ? parseInt(userData.id) : userData.id,
          full_name: userData.full_name || userData.company_name || '',
          first_name: userData.first_name || '',
          last_name: userData.last_name || '',
          middle_name: userData.middle_name || '',
          company_name: userData.company_name || '',
          email: userData.email,
          role: userData.role
        } : null;
        try {
          const { listUsers } = await import("@/src/api/users.api");
          // Без limit сервер отдаёт только первых 10 — остальных сотрудников
          // не было ни в фильтре доски, ни в выборе ответственного.
          const res = await listUsers(1, 1000);
          const usersData = extractList(res);
          if (Array.isArray(usersData) && usersData.length > 0) {
            setUsers(usersData);
          } else if (currentUserForDropdown) {
            setUsers([currentUserForDropdown]);
          }
        } catch (err: any) {
          // Нет права users.view — показываем только текущего пользователя.
          if (currentUserForDropdown) setUsers([currentUserForDropdown]);
        }

      } catch (error) {
        console.error("Error in loadMeta:", error);
      }
    };

    loadMeta();
  }, [router]);

  // Fetch deals on params change
  useEffect(() => {
    // Only fetch deals if we have a user
    if (user) {
      fetchDeals();
    }
  }, [currentPage, statusFilter, statusGroupFilter, archiveFilter, amountMin, amountMax, currencyFilter, clientFilter, branchFilter, sortBy, sortOrder, user]);

  // Update URL when filters change
  useEffect(() => {
    updateURL();
  }, [statusFilter, statusGroupFilter, archiveFilter, amountMin, amountMax, currencyFilter, clientFilter, branchFilter, sortBy, sortOrder]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      // Only fetch if user is loaded
      if (user) {
        fetchDeals();
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchTerm, user]);

  // Reset new deal form
  const resetNewDealForm = () => {
    setNewDeal({
      lead_id: 0,
      client_id: 0,
      client_type: "individual",
      owner_id: user?.id ? parseInt(user.id) : 0,
      funnel_id: selectedFunnelId || 0,
      amount: 0,
      currency: "KZT",
      status: "new",
    });
  };

  // Refresh leads function
  const refreshLeads = async () => {
    console.log('=== MANUAL LEADS REFRESH ===');
    try {
      const { list_leads, list_my_leads } = await import("@/src/api/leads.api");
      
      const currentUser = getCurrentUser();
      console.log('Manual refresh - current user role:', currentUser?.role);
      
      // Все менеджеры видят общий пул лидов (обратная связь 24.07.2026):
      // тянем list_leads для всех, чтобы в выпадашке были все лиды, а не только
      // свои. list_my_leads остаётся запасным вариантом на случай 403.
      let leadsRes;
      try {
        leadsRes = await list_leads(undefined, { page: 1, size: 1000, status_group: "active" });
      } catch (leadsErr: any) {
        if (leadsErr?.response?.status === 403 || leadsErr?.status === 403) {
          console.log('MANUAL REFRESH: list_leads 403 — fallback to list_my_leads');
          leadsRes = await list_my_leads(undefined, { page: 1, size: 1000, status_group: "active" });
        } else {
          throw leadsErr;
        }
      }
        
      const leadsData = extractList(leadsRes);
      console.log('Manual refresh - leads loaded:', leadsData.length);
      setLeads(leadsData);
    } catch (err) {
      console.error("Manual refresh error:", err);
    }
  };

  // Open create dialog
  const openCreateDialog = () => {
    resetNewDealForm();
    setIsCreateDialogOpen(true);
    // Debug: check current state when opening dialog
    console.log('=== OPENING CREATE DIALOG ===');
    console.log('Current clients state:', clients);
    console.log('Current users state:', users);
    console.log('Current leads state:', leads);
    console.log('Clients length:', clients.length);
    console.log('Users length:', users.length);
    console.log('Leads length:', leads.length);
    console.log('=== OPENING CREATE DIALOG END ===');
    
    // Debug: manually refresh leads when opening dialog
    console.log('Opening create dialog - refreshing leads...');
    refreshLeads();
  };

  // Своя правка этой сделки, которая ещё ждёт подтверждения (руководство).
  const [pendingEdit, setPendingEdit] = useState<PendingEdit | null>(null);

  // Open edit dialog
  const openEditDialog = async (deal: any) => {
    // Источник может быть карточкой канбан-доски (FunnelBoardDeal), в которой нет
    // поля prepayment и части других — из-за этого взнос показывался как 0.
    // Догружаем полную сделку по id, чтобы форма всегда была с корректными данными.
    let full = deal;
    if (deal?.id) {
      try {
        const { get_deal } = await import("@/src/api/deals.api");
        const res = await get_deal(undefined, { id: deal.id });
        full = res?.data || res || deal;
      } catch {
        full = deal;
      }
    }
    const dealClient = clients.find(c => String(c.id) === String(full.client_id));
    const pending = getRoleCode(user) === 'management' && deal?.id ? await loadPendingEdit('pending_edit_deal', deal.id) : null;
    setPendingEdit(pending);
    setCurrentDeal(full);
    setEditDeal(withPendingChanges({
      lead_id: full.lead_id || 0,
      client_id: full.client_id || 0,
      client_type: full.client_type || getClientType(dealClient) || "individual",
      owner_id: full.owner_id || (user?.id ? parseInt(user.id) : 0),
      amount: Number(full.amount) || 0,
      prepayment: Number(full.prepayment) || 0,
      currency: full.currency || "KZT",
      status: full.status || "new",
    } as any, pending?.changes || []));
    setIsEditDialogOpen(true);
  };

  // Open view dialog
  const openViewDialog = (deal: any) => {
    setCurrentDeal(deal);
    setModalMoveStageId("");
    setModalStages([]);
    setIsViewDialogOpen(true);
    if (deal?.funnel_id) {
      import("@/src/api/funnel-stages.api").then(({ listFunnelStages }) => {
        listFunnelStages(deal.funnel_id).then((stages) => {
          setModalStages(stages || []);
        }).catch(() => {});
      });
    }
  };

  const handleModalMoveStage = async () => {
    if (!currentDeal?.id || !modalMoveStageId) return;
    setIsMovingStage(true);
    try {
      const { move_deal_stage } = await import("@/src/api/deals.api");
      await move_deal_stage({ stage_id: Number(modalMoveStageId) }, { id: currentDeal.id });
      toast.success("Сделка перемещена на новый этап");
      setIsViewDialogOpen(false);
      setKanbanRefreshKey((k) => k + 1);
      fetchDeals();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Ошибка при перемещении");
    } finally {
      setIsMovingStage(false);
    }
  };

  // Open status update dialog
  const openStatusDialog = (deal: any) => {
    setSelectedDealId(deal.id);
    setCurrentDeal(deal);
    setStatusUpdate({
      to: "",
      comment: "",
    });
    setIsStatusDialogOpen(true);
  };

  const handleArchiveDeal = async () => {
    if (!dealToArchive) return;
    try {
      const { archive_deal } = await import("@/src/api/deals.api");
      await archive_deal(undefined, { id: dealToArchive.id });
      toast.success("Сделка успешно заархивирована");
      setKanbanRefreshKey((k) => k + 1);
      await fetchDeals();
    } catch (err: any) {
      console.error("Ошибка архивации сделки:", err);
      toast.error(err?.message || "Ошибка при архивации");
    } finally {
      setIsArchiveDialogOpen(false);
      setDealToArchive(null);
    }
  };

  const handleUnarchiveDeal = async () => {
    if (!dealToArchive) return;
    try {
      const { unarchive_deal } = await import("@/src/api/deals.api");
      await unarchive_deal(undefined, { id: dealToArchive.id });
      toast.success("Сделка успешно разархивирована");
      await fetchDeals();
    } catch (err: any) {
      console.error("Ошибка разархивации сделки:", err);
      toast.error(err?.message || "Ошибка при разархивации");
    } finally {
      setIsUnarchiveDialogOpen(false);
      setDealToArchive(null);
    }
  };

  const isAdmin = getRoleCode(user) === 'system_admin';
  const isSales = getRoleCode(user) === 'sales';
  const isManagement = getRoleCode(user) === 'management';

  // Ответственный за лид на доске: «Взять себе» и «Назначить» (админ/руководство).
  const [assignLeadCard, setAssignLeadCard] = useState<FunnelBoardDeal | null>(null);
  const takeLeadFromBoard = async (deal: FunnelBoardDeal) => {
    const isLead = deal.kind === "lead";
    try {
      await (isLead ? take_lead(deal.id) : take_deal(deal.id));
      toast.success(isLead ? `Лид #${deal.id} теперь ваш` : `Сделка #${deal.id} теперь ваша`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Не удалось взять в работу");
    } finally {
      setKanbanRefreshKey((k) => k + 1);
    }
  };

  // Роли, которые по умолчанию смотрят всё — те же, что и на бэкенде
  // (resolveBoardFilter → boardDefaultsToOwnCards).
  const seesAllCardsByDefault = isAdmin || isManagement || getRoleCode(user) === 'quality_control';

  // Сохранённый вид сверяем с текущими правами: воронка, филиал или сотрудник,
  // которых больше нет в доступе, не применяются.
  const leadBranches = getRoleCode(user) === "management" ? [] : seesAllCardsByDefault ? availableBranches : [];
  const leadScope: LeadScope = leadView.scope || (seesAllCardsByDefault ? "all" : "mine");
  const lv: LeadView = {
    ...leadView,
    funnel_id: funnels.some((f) => f.id === leadView.funnel_id) ? leadView.funnel_id : 0,
    branch_id: seesAllCardsByDefault && !isManagement ? leadView.branch_id : 0,
    owner_id: seesAllCardsByDefault ? leadView.owner_id : 0,
  };
  const shownFunnels = lv.funnel_id ? funnels.filter((f) => f.id === lv.funnel_id) : funnels;
  const leadParams = leadListParams(lv, leadScope, boardSearch, leadTab === "trash");
  const funnelOptions = funnels.map((f) => ({ id: f.id, name: f.name }));
  // Пока не известны роль, воронки и сохранённый вид — заготовка, без мелькания.
  const leadsReady = leadViewReady && funnelsLoaded && !!user;

  // Дебаунс поиска по доске: без него каждый символ — запрос на сервер.
  useEffect(() => {
    lastLeadSearch = isLeadsSection ? boardSearchInput : lastLeadSearch;
    const t = setTimeout(() => setBoardSearch(boardSearchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [boardSearchInput]);

  // Get status badge
  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { label: string; className: string }> = {
      new: { label: "Новая", className: "bg-blue-100 text-blue-800" },
      in_progress: { label: "В работе", className: "bg-yellow-100 text-yellow-800" },
      negotiation: { label: "Переговоры", className: "bg-purple-100 text-purple-800" },
      won: { label: "Выиграна", className: "bg-green-100 text-green-800" },
      lost: { label: "Проиграна", className: "bg-red-100 text-red-800" },
      cancelled: { label: "Отменена", className: "bg-gray-100 text-gray-800" },
    };

    const config = statusConfig[status] || { label: status, className: "bg-gray-100 text-gray-700" };
    return (
      <Badge className={`${config.className} text-xs`}>
        {config.label}
      </Badge>
    );
  };

  // Get status color for progress
  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      new: "bg-blue-500",
      in_progress: "bg-yellow-500",
      won: "bg-green-500",
      lost: "bg-red-500",
      cancelled: "bg-gray-500",
    };
    return colors[status] || "bg-blue-500";
  };

  // Handle create deal
  const handleCreateDeal = async () => {
    // Лид больше НЕ обязателен: клиент «с улицы» / давний клиент без лида —
    // сделку всё равно можно создать (обратная связь заказчика 21.07.2026).
    if (!newDeal.client_id) {
      toast.error("Выберите клиента");
      return;
    }
    if (!newDeal.amount || newDeal.amount <= 0) {
      toast.error("Введите сумму больше 0");
      return;
    }

    const payload = {
      lead_id: newDeal.lead_id ? Number(newDeal.lead_id) : undefined,
      client_id: Number(newDeal.client_id),
      client_type: newDeal.client_type || "individual",
      owner_id: newDeal.owner_id ? Number(newDeal.owner_id) : undefined,
      funnel_id: newDeal.funnel_id ? Number(newDeal.funnel_id) : undefined,
      amount: Number(newDeal.amount),
      prepayment: Number((newDeal as any).prepayment || 0),
      currency: newDeal.currency || "KZT",
      status: newDeal.status || "new",
    };

    // Отдел продаж управляет сделками напрямую (без подтверждения админа)
    try {
      setIsLoading(true);
      const { create_deal } = await import("@/src/api/deals.api");
      const res = await create_deal(payload as any);
      const createdDeal = res?.data || res;
      setDeals(prev => [createdDeal, ...prev]);
      resetNewDealForm();
      toast.success("Сделка успешно создана");
    } catch (err: any) {
      console.error("Error creating deal:", err);
      const errorMsg = err?.response?.data?.message || err?.message || "Ошибка при создании сделки";
      if (err?.response?.status === 409) {
        toast.error("Этот лид уже имеет связанную сделку. Выберите другой лид.");
      } else {
        toast.error(errorMsg);
      }
    } finally {
      setIsCreateDialogOpen(false);
      setIsLoading(false);
    }
  };

  // Handle update deal
  const handleUpdateDeal = async () => {
    if (!currentDeal?.id) return;

    const payload = {
      lead_id: editDeal.lead_id ? Number(editDeal.lead_id) : undefined,
      client_id: editDeal.client_id ? Number(editDeal.client_id) : undefined,
      client_type: editDeal.client_type || "individual",
      owner_id: editDeal.owner_id ? Number(editDeal.owner_id) : undefined,
      amount: Number(editDeal.amount),
      prepayment: Number((editDeal as any).prepayment || 0),
      currency: editDeal.currency || "KZT",
      status: editDeal.status || "new",
    };

    // Руководство редактирует сделки только с подтверждением админа (заявка в ленту)
    if (getRoleCode(user) === 'management') {
      if (isLoading) return;
      try {
        setIsLoading(true);
        const { result } = await FeedAPI.createFeedEvent({
          type: 'pending_edit_deal',
          payload,
          resource_id: currentDeal.id,
          based_on: pendingEdit?.id,
        });
        if (result === 'unchanged') {
          toast.info(submitResultText(result, ""));
          return; // форма остаётся открытой
        }
        toast.success(submitResultText(result, "Запрос на редактирование сделки отправлен администратору на подтверждение"));
        setIsEditDialogOpen(false);
        setCurrentDeal(null);
      } catch (err: any) {
        toast.error(err?.response?.data?.message || err?.message || "Ошибка отправки запроса");
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Остальные роли (ОП) редактируют сделки напрямую
    try {
      setIsLoading(true);
      const { update_deal } = await import("@/src/api/deals.api");
      await update_deal(payload as any, { id: currentDeal.id });
      setDeals(prev => prev.map(deal =>
        deal.id === currentDeal.id ? { ...deal, ...payload } : deal
      ));
      setCurrentDeal(null);
      setKanbanRefreshKey((k) => k + 1);
      toast.success("Сделка успешно обновлена");
    } catch (err: any) {
      console.error("Error updating deal:", err);
      toast.error(err?.message || "Ошибка при обновлении сделки");
    } finally {
      setIsEditDialogOpen(false);
      setIsLoading(false);
    }
  };

  // Handle delete deal
  const handleDeleteDeal = async (dealId: string, dealInfo?: { amount?: number; currency?: string }) => {
    // Руководство удаляет сделки только с подтверждением админа (заявка в ленту)
    if (getRoleCode(user) === 'management') {
      try {
        const { result } = await FeedAPI.createFeedEvent({
          type: 'pending_delete_deal',
          payload: { amount: dealInfo?.amount ?? 0, currency: dealInfo?.currency ?? 'KZT' },
          resource_id: Number(dealId),
        });
        toast.success(submitResultText(result, "Запрос на удаление сделки отправлен администратору на подтверждение", true));
      } catch (err: any) {
        toast.error(err?.response?.data?.message || err?.message || "Ошибка отправки запроса");
      }
      return;
    }

    try {
      setIsLoading(true);
      const { delete_deal } = await import("@/src/api/deals.api");

      await delete_deal(undefined, { id: dealId });

      // Update local state
      setDeals(prev => prev.filter(deal => deal.id !== dealId));
      setKanbanRefreshKey((k) => k + 1);
      toast.success("Сделка успешно удалена");
    } catch (err: any) {
      console.error("Error deleting deal:", err);
      const errorMsg = err?.response?.data?.message || err?.message || 'Unknown error';
      if (errorMsg.includes('foreign key') || errorMsg.includes('constraint') || errorMsg.includes('violates') || err?.response?.status === 500) {
        toast.error("Невозможно удалить сделку, так как она связана с другими записями (документы, задачи). Сначала удалите связанные записи или используйте архивацию.");
      } else {
        toast.error(`Ошибка при удалении сделки: ${errorMsg}`);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Handle status update
  const handleStatusUpdate = async () => {
    if (!selectedDealId || !statusUpdate.to) return;

    try {
      setIsLoading(true);
      const { update_deal_status } = await import("@/src/api/deals.api");

      const payload: { to: string; comment?: string } = {
        to: statusUpdate.to,
      };
      if (statusUpdate.comment?.trim()) {
        payload.comment = statusUpdate.comment.trim();
      }

      await update_deal_status(payload as any, { id: selectedDealId });

      setSelectedDealId(null);
      setStatusUpdate({ to: "", comment: "" });
      toast.success("Статус сделки обновлен");

      // Re-fetch deals to pick up the new status from the server
      await fetchDeals();
    } catch (err: any) {
      console.error("Error updating deal status:", err);
      toast.error(err?.message || "Ошибка при обновлении статуса");
    } finally {
      setIsStatusDialogOpen(false);
      setIsLoading(false);
    }
  };

  // Handle refresh
  const handleRefresh = async () => {
    // Get current user data directly
    const currentUser = getCurrentUser();
    const userRole = currentUser?.role || user?.role;
    
    console.log('handleRefresh called:', { 
      userRole,
      currentUserRole: currentUser?.role,
      stateUserRole: user?.role,
      userLoaded: !!(currentUser || user)
    });
    
    // Ensure user is loaded before refreshing
    if (!currentUser && !user) {
      console.log('User not loaded, skipping refresh');
      return;
    }
    
    fetchDeals();
    // Refresh meta if needed
    try {
      const userData = getCurrentUser();
      if (userData) {
        const roleCode = getRoleCode(userData);
        const res = roleCode === "system_admin" || roleCode === "leadership"
          ? await ClientAPI.listClients({ page: 1, size: 1000 })
          : await ClientAPI.listMyClients({ page: 1, size: 1000 });
        const clientsData = extractList(res);
        setClients(clientsData);
      }
      toast.success("Данные обновлены");
    } catch (err) {
      console.error(err);
    }
  };

  const getCleanText = (value: unknown) => {
    if (value === null || value === undefined) return "";
    return String(value).trim();
  };

  const getClientType = (client?: Record<string, any>) => {
    return getCleanText(client?.client_type) || "individual";
  };

  const getClientDisplayName = (client?: Record<string, any>) => {
    if (!client) return "";

    if (getClientType(client) === "legal") {
      return (
        getCleanText(client.legal_profile?.company_name) ||
        getCleanText(client.name) ||
        getCleanText(client.display_name) ||
        getCleanText(client.contact_info) ||
        getCleanText(client.email) ||
        getCleanText(client.id)
      );
    }

    const nameParts = [
      client.individual_profile?.last_name || client.last_name,
      client.individual_profile?.first_name || client.first_name,
      client.individual_profile?.middle_name || client.middle_name,
    ].map(getCleanText).filter(Boolean);

    if (nameParts.length) return nameParts.join(" ");

    return (
      getCleanText(client.display_name) ||
      getCleanText(client.name) ||
      getCleanText(client.email) ||
      getCleanText(client.phone) ||
      getCleanText(client.id)
    );
  };

  const getClientSearchValue = (client: Record<string, any>) => [
    getClientDisplayName(client),
    client.display_name,
    client.name,
    client.legal_profile?.company_name,
    client.legal_profile?.contact_person_name,
    client.individual_profile?.last_name,
    client.individual_profile?.first_name,
    client.individual_profile?.middle_name,
    client.last_name,
    client.first_name,
    client.middle_name,
    client.bin_iin,
    client.legal_profile?.bin,
    client.iin,
    client.individual_profile?.iin,
    client.phone,
    client.primary_phone,
    client.email,
    client.primary_email,
  ].map(getCleanText).filter(Boolean).join(" ");

  const getClientOptions = (clientType?: string) => clients
    .filter((client) => !clientType || getClientType(client) === clientType)
    .map((client) => ({
      value: client.id.toString(),
      label: getClientDisplayName(client),
      searchValue: getClientSearchValue(client),
    }));

  const handleClientSearch = (query: string, clientType?: string) => {
    if (clientSearchTimer.current) clearTimeout(clientSearchTimer.current);
    const term = query.trim();
    if (!term) {
      setClientSearchResults(null);
      setClientSearchLoading(false);
      return;
    }
    setClientSearchLoading(true);
    clientSearchTimer.current = setTimeout(async () => {
      try {
        const params = { page: 1, size: 50, q: term, ...(clientType ? { client_type: clientType } : {}) };
        let res;
        try {
          res = await ClientAPI.listClients(params);
        } catch {
          res = await ClientAPI.listMyClients(params);
        }
        setClientSearchResults(extractList(res));
      } catch (err) {
        console.error("Client search error:", err);
        setClientSearchResults([]);
      } finally {
        setClientSearchLoading(false);
      }
    }, 300);
  };

  // Опции выпадашки клиента: результаты серверного поиска (если ищем) либо
  // стартовый список; выбранный клиент всегда в списке — иначе в кнопке не
  // будет его имени.
  const getClientPickerOptions = (clientType: string | undefined, selectedId: number | string | undefined) => {
    const opts = clientSearchResults
      ? clientSearchResults
          .filter((client) => !clientType || getClientType(client) === clientType)
          .map((client) => ({
            value: client.id.toString(),
            label: getClientDisplayName(client),
            searchValue: getClientSearchValue(client),
          }))
      : getClientOptions(clientType);
    const sel = String(selectedId || "");
    // Во время поиска — только найденные: выбранный клиент, не подходящий под
    // запрос, в результатах не показываем (его имя остаётся в кнопке).
    if (!clientSearchResults && sel && sel !== "0" && !opts.some((o) => o.value === sel)) {
      const c = clients.find((x) => String(x.id) === sel);
      if (c) opts.unshift({ value: sel, label: getClientDisplayName(c), searchValue: getClientSearchValue(c) });
    }
    return opts;
  };

  // Клиент, найденный поиском, запоминаем в общем списке — чтобы его имя
  // показывалось в кнопке, карточке и таблице.
  const rememberClient = (value: string) => {
    const found = (clientSearchResults || []).find((c) => String(c.id) === value);
    if (found && !clients.some((c) => String(c.id) === value)) {
      setClients((prev) => [...prev, found]);
    }
  };

  // Get client name by ID
  const getClientName = (clientId: number, serverName?: string) => {
    const client = clients.find(c => String(c.id) === String(clientId));
    return client ? getClientDisplayName(client) : (serverName || `Клиент #${clientId}`);
  };

  const getUserDisplayName = (u?: Partial<User> & Record<string, any>) => {
    if (!u) return "";

    const fullName = getCleanText(u.full_name || u.fullName);
    if (fullName) return fullName;

    const nameParts = [
      u.last_name || u.lastName,
      u.first_name || u.firstName,
      u.middle_name || u.middleName,
    ].map(getCleanText).filter(Boolean);

    if (nameParts.length) return nameParts.join(" ");

    return (
      getCleanText(u.company_name || u.legacy?.company_name) ||
      getCleanText(u.email) ||
      getCleanText(u.id)
    );
  };

  const getUserSearchValue = (u: Partial<User> & Record<string, any>) => [
    getUserDisplayName(u),
    u.email,
    u.company_name,
    u.legacy?.company_name,
  ].map(getCleanText).filter(Boolean).join(" ");

  const getUserLabel = (userId: number) => {
    const u = users.find(user => String(user.id) === String(userId));
    return u ? getUserDisplayName(u) : `Пользователь #${userId}`;
  };

  // Get lead title by ID
  const getLeadTitle = (leadId: number) => {
    const lead = leads.find(l => l.id === leadId);
    return lead ? lead.title : `Лид #${leadId}`;
  };

  // Опция лида для выпадающего списка. Лиды из Instagram часто имеют
  // одинаковый заголовок «Лид из Instagram» без телефона, из-за чего в
  // списке их невозможно было различить. Добавляем телефон/имя клиента
  // (если есть) и #id, а также расширенное значение для поиска.
  const getLeadOption = (lead: any) => {
    const base = lead.title || `Лид #${lead.id}`;
    const phone = lead.phone ? `+${String(lead.phone).replace(/^\+/, "")}` : "";
    // Не дублируем телефон в подписи, если он уже есть в заголовке
    // («Лид из WhatsApp +7708…»). Иначе показываем телефон или имя клиента.
    const extra = phone && !base.includes(phone) ? phone : (lead.client_name || "");
    const label = [base, extra].filter(Boolean).join(" · ") + ` · #${lead.id}`;
    // В поиск кладём всё, что может ввести пользователь: телефон, имя, текст
    // первого сообщения (description), источник и #id.
    const searchValue = [base, phone, lead.client_name, lead.description, lead.source, `#${lead.id}`]
      .filter(Boolean)
      .join(" ");
    return { value: lead.id.toString(), label, searchValue };
  };

  // Серверный поиск лида по всей БД (debounce 300мс). Пустой запрос —
  // возвращаемся к стартовому списку. Поиск идёт по title/description/phone
  // на бэке (?q=), поэтому находит любого лида, а не только загруженного.
  const handleLeadSearch = (query: string) => {
    if (leadSearchTimer.current) clearTimeout(leadSearchTimer.current);
    const term = query.trim();
    if (!term) {
      setLeadSearchResults(null);
      setLeadSearchLoading(false);
      return;
    }
    setLeadSearchLoading(true);
    leadSearchTimer.current = setTimeout(async () => {
      try {
        const { list_leads, list_my_leads } = await import("@/src/api/leads.api");
        const params = { page: 1, size: 50, status_group: "active", q: term };
        let res;
        try {
          res = await list_leads(undefined, params);
        } catch (e: any) {
          if (e?.response?.status === 403) {
            res = await list_my_leads(undefined, params);
          } else {
            throw e;
          }
        }
        setLeadSearchResults(extractList(res));
      } catch (err) {
        console.error("Lead search error:", err);
        setLeadSearchResults([]);
      } finally {
        setLeadSearchLoading(false);
      }
    }, 300);
  };

  // Опции для выпадашки лида: результаты серверного поиска (если ищем) либо
  // стартовый список. Без поиска выбранный лид всегда в списке; во время
  // поиска — только найденные (подпись выбранного кнопка помнит сама).
  const getLeadPickerOptions = (selectedId: number) => {
    const source = leadSearchResults ?? leads;
    const opts = source.slice(0, 100).map(getLeadOption);
    if (!leadSearchResults && selectedId && !opts.some((o) => o.value === String(selectedId))) {
      const sel = leads.find((l) => l.id === selectedId);
      if (sel) opts.unshift(getLeadOption(sel));
    }
    return opts;
  };

  // Calculate statistics
  const stats = {
    total: totalDeals,
    totalValue: deals.reduce((sum, deal) => sum + (Number(deal.amount) || 0), 0),
    active: deals.filter(d => !["won", "lost", "cancelled"].includes(d.status)).length,
    won: deals.filter(d => d.status === "won").length,
  };

  if (isLoading && (!deals || deals.length === 0)) {
    return (
      <>
        <Skeleton className="h-8 w-48 mb-4" />
        <Skeleton className="h-4 w-64 mb-8" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-12 mb-6" />
        <Skeleton className="h-96" />
      </>
    );
  }

  return (
    <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between m-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            {!isLeadsSection ? "Сделки" : leadTab === "rejected" ? "Отказники" : leadTab === "trash" ? "Корзина лидов" : "Лиды"}
          </h1>
          <p className="text-gray-600">
            {!isLeadsSection
              ? "Список сделок с клиентами"
              : leadTab === "rejected"
                ? "Лиды, ушедшие в отказ"
                : leadTab === "trash"
                  ? "Удалённые лиды — их можно восстановить"
                  : lv.mode === "list" ? "Каждый лид — одна строка" : "Карточки по этапам воронки"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isLeadsSection && (
            <div className="flex items-center rounded-md border bg-white p-0.5" role="group" aria-label="Вид">
              {([["kanban", "Канбан", LayoutGrid], ["list", "Список", List]] as const).map(([mode, label, Icon]) => (
                <Button
                  key={mode}
                  variant={leadTab === "leads" && lv.mode === mode ? "default" : "ghost"}
                  size="sm"
                  className="h-8"
                  onClick={() => {
                    setLeadTab("leads");
                    updateLeadView({ mode });
                  }}
                >
                  <Icon className="h-4 w-4 mr-1.5" />
                  {label}
                </Button>
              ))}
            </div>
          )}
          {/* Отказники — админ и руководство; корзина — только админ. */}
          {isLeadsSection && (isAdmin || isManagement) && (
            <Button
              variant={leadTab === "rejected" ? "default" : "outline"}
              size="sm"
              className="h-8"
              onClick={() => setLeadTab("rejected")}
            >
              <UserX className="h-4 w-4 mr-1.5" />
              Отказники
            </Button>
          )}
          {isLeadsSection && isAdmin && (
            <Button
              variant={leadTab === "trash" ? "default" : "outline"}
              size="sm"
              className="h-8"
              onClick={() => setLeadTab("trash")}
            >
              <Trash2 className="h-4 w-4 mr-1.5" />
              Корзина
            </Button>
          )}
          {!isLeadsSection && isElevatedRole() && (
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => {
                setStatusFilter("all");
                setStatusGroupFilter("all");
                setArchiveFilter("archived");
              }}
            >
              <Archive className="h-4 w-4 mr-1.5" />
              Архив
            </Button>
          )}
          <Button
            variant="outline"
            size="icon"
            onClick={isLeadsSection ? () => setKanbanRefreshKey((k) => k + 1) : handleRefresh}
            disabled={isLoading}
            aria-label="Обновить"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
          </Button>
          {canWrite && (
            <Button onClick={openCreateDialog}>
              <Plus className="h-4 w-4 mr-2" />
              Новая сделка
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-700">{error}</p>
        </div>
      )}

      {/* Сводка по сделкам — только админу и руководству. */}
      {!isLeadsSection && (isAdmin || isManagement) && (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold text-blue-600">
                  {stats.total}
                </div>
                <p className="text-sm text-gray-600">Всего сделок</p>
              </div>
              <Handshake className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold text-green-600">
                  {stats.totalValue.toLocaleString()} ₸
                </div>
                <p className="text-sm text-gray-600">Общая стоимость</p>
              </div>
              <Building className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold text-purple-600">
                  {stats.active}
                </div>
                <p className="text-sm text-gray-600">Активных</p>
              </div>
              <CheckCircle className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold text-orange-600">
                  {stats.won}
                </div>
                <p className="text-sm text-gray-600">Выиграно</p>
              </div>
              <FileText className="h-8 w-8 text-orange-600" />
            </div>
          </CardContent>
        </Card>
      </div>
      )}

      {/* Общие фильтры канбана, списка и корзины. */}
      {isLeadsSection && leadsReady && leadTab !== "rejected" && (
        <LeadsFilters
          view={lv}
          scope={leadScope}
          onChange={updateLeadView}
          search={boardSearchInput}
          onSearch={setBoardSearchInput}
          funnels={funnelOptions}
          branches={leadBranches}
          employees={seesAllCardsByDefault ? users.map((u: any) => ({
            id: Number(u.id),
            name: getUserDisplayName(u),
            branchId: u.branch?.id ?? u.branch_id ?? null,
            branchName: u.branch?.name,
          })) : []}
          trash={leadTab === "trash"}
          showStage={leadTab === "leads" && lv.mode === "list"}
        />
      )}

      {/* Kanban view: все доступные воронки вертикальным списком (ТЗ п.1.3) */}
      {isLeadsSection && leadsReady && leadTab === "leads" && lv.mode === "kanban" && (
        canViewFunnels && shownFunnels.length > 0 ? (
          shownFunnels.map((funnel, funnelIndex) => (
            <Card key={funnel.id} className="mb-6">
              <CardHeader>
                <CardTitle>{funnel.name}</CardTitle>
                <CardDescription>
                  Перетащите карточку, чтобы изменить этап
                </CardDescription>
              </CardHeader>
              <CardContent>
                <LazyMount eager={funnelIndex === 0}>
                <KanbanBoard
                  funnelId={funnel.id}
                  canMove={canWrite}
                  onDealClick={(deal: FunnelBoardDeal) => {
                    // Лид, переданный в другой отдел, — это сделка: открываем
                    // его карточку (или карточку клиента), а не окошко сделки
                    // (замечание 02.12.2026).
                    if (deal.kind === "lead") {
                      router.push(`/leads/${deal.id}`);
                    } else if (deal.lead_id) {
                      router.push(`/leads/${deal.lead_id}`);
                    } else if (deal.client_id) {
                      router.push(`/clients/${deal.client_id}`);
                    } else {
                      openViewDialog(deal);
                    }
                  }}
                  refreshKey={kanbanRefreshKey}
                  owner={leadScope}
                  ownerId={lv.owner_id || null}
                  branchId={lv.branch_id || null}
                  query={boardSearch}
                  source={sourceApi(lv.source)}
                  canWrite={canWrite}
                  isSales={isSales}
                  isAdmin={isAdmin}
                  onEdit={(deal: FunnelBoardDeal) => openEditDialog(deal)}
                  onTakeLead={takeLeadFromBoard}
                  onAssignLead={(deal: FunnelBoardDeal) => setAssignLeadCard(deal)}
                  canAssignLeads={isAdmin || isManagement}
                  onArchive={(deal: FunnelBoardDeal) => {
                    setDealToArchive(deal);
                    setIsArchiveDialogOpen(true);
                  }}
                  onDelete={(deal: FunnelBoardDeal) => {
                    setDealToDelete(deal);
                    setIsDeleteDialogOpen(true);
                  }}
                />
                </LazyMount>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="mb-6">
            <CardContent className="py-8">
              <p className="text-sm text-gray-500">Нет доступных воронок</p>
            </CardContent>
          </Card>
        )
      )}

      <AssignLeadDialog
        leadId={assignLeadCard?.id ?? null}
        leadTitle={assignLeadCard?.client_name || (assignLeadCard ? `Лид #${assignLeadCard.id}` : undefined)}
        currentOwnerId={assignLeadCard?.owner_name ? assignLeadCard.owner_id : undefined}
        open={!!assignLeadCard}
        onClose={() => setAssignLeadCard(null)}
        onAssigned={() => setKanbanRefreshKey((k) => k + 1)}
      />

      {isLeadsSection && leadTab === "rejected" && (isAdmin || isManagement) && <RejectedLeads funnels={funnelOptions} />}
      {isLeadsSection && leadsReady && leadTab !== "rejected" && (leadTab === "trash" ? isAdmin : lv.mode === "list") && (
        <LeadsTable
          key={leadTab}
          trash={leadTab === "trash"}
          params={leadParams}
          sortBy={lv.sort_by}
          order={lv.order}
          onSort={(sort_by, order) => updateLeadView({ sort_by, order })}
          funnels={funnelOptions}
          funnelId={lv.funnel_id || undefined}
          isAdmin={isAdmin}
          refreshKey={kanbanRefreshKey}
        />
      )}
      {isLeadsSection && !leadsReady && (
        <Card>
          <CardContent className="space-y-3 p-6">
            <div className="h-5 w-48 animate-pulse rounded bg-gray-100" />
            <div className="flex gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-64 w-64 shrink-0 animate-pulse rounded-lg bg-gray-100" />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      {!isLeadsSection && (
      <>
      <CollapsibleFilter defaultOpen={false}>
        <Card className="overflow-visible">
          <CardContent className="p-4 overflow-visible">
            <div className="flex flex-col gap-4 overflow-visible">
              {/* Primary filters row */}
              <div className="flex flex-col lg:flex-row gap-4 overflow-visible">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Поиск по клиенту, ИИН/БИН, телефону, email, сумме..."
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
                      { value: "all", label: "Все статусы" },
                      { value: "new", label: "Новая" },
                      { value: "in_progress", label: "В работе" },
                      { value: "negotiation", label: "Переговоры" },
                      { value: "won", label: "Выиграна" },
                      { value: "lost", label: "Проиграна" },
                      { value: "cancelled", label: "Отменена" },
                    ]}
                  />
                </div>
                <div className="w-full sm:w-48 overflow-visible">
                  <CustomSelect
                    value={statusGroupFilter}
                    onChange={setStatusGroupFilter}
                    placeholder="Группа статусов"
                    className="w-full"
                    options={[
                      { value: "all", label: "Все группы" },
                      { value: "active", label: "Активные" },
                      { value: "completed", label: "Завершенные" },
                      { value: "closed", label: "Закрытые" },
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
                <div className="w-full sm:w-48 overflow-visible">
                  <div className="flex gap-2">
                    <CustomSelect
                      value={sortBy}
                      onChange={setSortBy}
                      placeholder="Сортировка"
                      options={[
                        { value: "created_at", label: "Дата создания" },
                        { value: "amount", label: "Сумма" },
                        { value: "status", label: "Статус" },
                        { value: "client_name", label: "Имя клиента" },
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
              {/* Secondary filters row */}
              <div className="flex flex-col lg:flex-row gap-4 overflow-visible">
                <div className="w-full sm:w-32 overflow-visible">
                  <Input
                    placeholder="Сумма от"
                    type="number"
                    value={amountMin}
                    onChange={(e) => setAmountMin(e.target.value)}
                    className="w-full"
                  />
                </div>
                <div className="w-full sm:w-32 overflow-visible">
                  <Input
                    placeholder="Сумма до"
                    type="number"
                    value={amountMax}
                    onChange={(e) => setAmountMax(e.target.value)}
                    className="w-full"
                  />
                </div>
                <div className="w-full sm:w-40 overflow-visible">
                  <CustomSelect
                    value={currencyFilter}
                    onChange={setCurrencyFilter}
                    placeholder="Валюта"
                    className="w-full"
                    options={[
                      { value: "", label: "Все валюты" },
                      { value: "KZT", label: "KZT" },
                      { value: "USD", label: "USD" },
                      { value: "EUR", label: "EUR" },
                      { value: "RUB", label: "RUB" },
                    ]}
                  />
                </div>
                <div className="w-full sm:w-48 overflow-visible">
                  <ComboboxSelect
                    value={clientFilter}
                    onChange={(value) => {
                      rememberClient(value);
                      setClientFilter(value);
                    }}
                    placeholder="Клиент"
                    searchPlaceholder="Имя, телефон, ИИН..."
                    emptyText="Клиент не найден"
                    options={getClientPickerOptions(undefined, clientFilter)}
                    onSearchChange={(q) => handleClientSearch(q)}
                    loading={clientSearchLoading}
                  />
                </div>
                {/* Branch filter - only for elevated roles */}
                {isElevatedRole() && (
                  <div className="w-full sm:w-48 overflow-visible">
                    <CustomSelect
                      value={branchFilter ? String(branchFilter) : ""}
                      onChange={(val) => setBranchFilter(val ? Number(val) : undefined)}
                      placeholder={branchesLoading ? "Загрузка..." : "Филиал"}
                      disabled={branchesLoading}
                      options={[
                        { value: "", label: "Все филиалы" },
                        ...availableBranches.map(branch => ({
                          value: String(branch.id),
                          label: branch.name
                        }))
                      ]}
                    />
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </CollapsibleFilter>

      {/* Deals Table */}
      <Card>
        <CardHeader>
          <CardTitle>Список сделок</CardTitle>
          <CardDescription>
            {deals?.length ? `Найдено ${deals.length} сделок` : "Сделки не найдены"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-md border">
            <Table className="w-full min-w-[1120px] table-fixed">
              {/* 9 колонок: ID, Клиент, Лид, Сумма, Взнос/Остаток, Ответственный,
                  Статус, Дата, Действия. «Валюта» убрана из таблицы (сделки почти
                  все в тенге; замечания 10.11.2026) — в карточке и форме осталась. Раньше col для «Действия» отсутствовал —
                  колонка выпадала за ширину таблицы (белый фон, съехавшие иконки). */}
              <colgroup>
                <col className="w-[5%]" />
                <col className="w-[14%]" />
                <col className="w-[10%]" />
                <col className="w-[9%]" />
                <col className="w-[8%]" />
                <col className="w-[11%]" />
                <col className="w-[12%]" />
                <col className="w-[11%]" />
                <col className="w-[9%]" />
                <col className="w-[11%]" />
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">ID</TableHead>
                  <TableHead className="px-4">Клиент</TableHead>
                  <TableHead className="px-4">Лид</TableHead>
                  <TableHead className="px-4">Филиал</TableHead>
                  <TableHead className="px-4">Сумма</TableHead>
                  <TableHead className="px-4">Взнос / Остаток</TableHead>
                  <TableHead className="px-4">Ответственный</TableHead>
                  <TableHead className="px-4">Статус</TableHead>
                  <TableHead className="px-4">Дата</TableHead>
                  <TableHead className="px-2 text-right">Действия</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(!deals || deals.length === 0) ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-8 text-gray-500">
                      Нет сделок
                    </TableCell>
                  </TableRow>
                ) : (
                  deals.map((deal) => {
                    const isArchived = deal.archived || deal.is_archived;
                    return (
                      <TableRow key={deal.id} className={isArchived ? "bg-gray-200" : ""}>
                        <TableCell className="px-4 align-top font-mono text-sm">#{deal.id}</TableCell>
                        <TableCell className="px-4 align-top">
                          <div className="break-words leading-5 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                            {deal.client_id ? getClientName(deal.client_id, (deal as any).client_name) : "Без клиента"}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 align-top">
                          <div className="break-words leading-5 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                            {deal.lead_id ? (
                              <Link href={`/leads/${deal.lead_id}`} className="text-blue-600 hover:underline">
                                {getLeadTitle(deal.lead_id)}
                              </Link>
                            ) : "Без лида"}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 align-top text-sm">
                          {(deal as any).branch_name || "—"}
                        </TableCell>
                        <TableCell className="px-4 align-top">
                          <div className="font-medium">
                            {Number(deal.amount || 0).toLocaleString()}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 align-top">
                          <div className="text-sm whitespace-nowrap">
                            <span className="font-medium">{Number((deal as any).prepayment || 0).toLocaleString()}</span>
                            <span className="text-muted-foreground"> / {Math.max(0, Number(deal.amount || 0) - Number((deal as any).prepayment || 0)).toLocaleString()}</span>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 align-top">
                          <div className="break-words text-sm leading-5 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
                            {(deal as any).owner_name || (deal.owner_id ? getUserLabel(Number(deal.owner_id)) : "—")}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 align-top">
                          <div className="flex flex-col items-start gap-1">
                            {getStatusBadge(deal.status)}
                            {isArchived && (
                              <Badge className="bg-gray-100 text-gray-800 text-xs">Архив</Badge>
                            )}
                            <div className="w-full max-w-24">
                              <Progress
                                value={
                                  deal.status === "new" ? 20 :
                                    deal.status === "in_progress" ? 50 :
                                      deal.status === "won" ? 100 :
                                        deal.status === "lost" ? 100 :
                                          deal.status === "cancelled" ? 100 : 10
                                }
                                className={`h-2 ${getStatusColor(deal.status)}`}
                              />
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 align-top">
                          {deal.created_at ? (
                            <div className="flex items-center whitespace-nowrap text-sm">
                              <Calendar className="mr-1 h-3 w-3 shrink-0 text-gray-400" />
                              {format(new Date(deal.created_at), "dd.MM.yyyy", { locale: ru })}
                            </div>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell className="px-2 align-middle whitespace-nowrap">
                          <div className="flex flex-nowrap items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openViewDialog(deal)}
                              title="Просмотр"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {canWrite && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => openEditDialog(deal)}
                                title="Редактировать"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                            )}
                            {canWrite && !isFinalStatus(deal.status) && !isArchived && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => openStatusDialog(deal)}
                                title="Изменить статус"
                              >
                                <RefreshCw className="h-4 w-4" />
                              </Button>
                            )}
                            {/* Восстановление из корзины (ТЗ п.7.1) */}
                            {isAdmin && archiveFilter === "deleted" && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-50"
                                onClick={async () => {
                                  try {
                                    const { restore_deal } = await import("@/src/api/deals.api");
                                    await restore_deal(undefined, { id: deal.id });
                                    toast.success("Сделка восстановлена из корзины");
                                    fetchDeals();
                                  } catch (err: any) {
                                    toast.error(err?.message || "Не удалось восстановить сделку");
                                  }
                                }}
                                title="Восстановить из корзины"
                              >
                                <ArchiveRestore className="h-4 w-4" />
                              </Button>
                            )}
                            {canWrite && !isSales && (isArchived ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-50"
                                onClick={() => {
                                  setDealToArchive(deal);
                                  setIsUnarchiveDialogOpen(true);
                                }}
                                title="Разархивировать"
                              >
                                <ArchiveRestore className="h-4 w-4" />
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                                onClick={() => {
                                  setDealToArchive(deal);
                                  setIsArchiveDialogOpen(true);
                                }}
                                title="В архив"
                              >
                                <Archive className="h-4 w-4" />
                              </Button>
                            ))}
                            {(isAdmin || isManagement) && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                                    title={isManagement ? "Удалить (с подтверждением админа)" : "Удалить"}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Удалить сделку?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      {isManagement
                                        ? "Запрос на удаление сделки будет отправлен администратору на подтверждение."
                                        : "Запись будет удалена без возможности восстановления."}
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Отмена</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => handleDeleteDeal(deal.id, { amount: Number(deal.amount), currency: deal.currency })}
                                      className="bg-red-600 hover:bg-red-700"
                                    >
                                      {isManagement ? "Отправить на подтверждение" : "Удалить"}
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>

        {totalPages > 1 && (
          <div className="pb-4">
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={handlePageChange}
              isLoading={isLoading}
            />
          </div>
        )}
      </Card >
      {/* Архив: лиды без сделки (разовая услуга) — отдельным блоком (21.12.2026). */}
      {(archiveFilter === "archived" || archiveFilter === "all") && <ArchivedLeadsNoDeal search={searchTerm} funnels={funnels} />}
      </>
      )}

      {/* Create Deal Dialog */}
      < Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen} >
        <DialogContent className="w-[calc(100vw-1rem)] max-w-3xl max-h-[calc(100dvh-1rem)] overflow-y-auto touch-pan-y p-4 sm:p-6 [-webkit-overflow-scrolling:touch]">
          <DialogHeader>
            <DialogTitle>Создать новую сделку</DialogTitle>
            <DialogDescription>
              Заполните информацию о новой сделке
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {canViewFunnels && funnels.length > 0 && (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="new_funnel_id">Воронка</Label>
                <CustomSelect
                  value={newDeal.funnel_id ? String(newDeal.funnel_id) : ""}
                  onChange={(value) => setNewDeal({ ...newDeal, funnel_id: Number(value) || 0 })}
                  placeholder="Выберите воронку (необязательно)"
                  options={[
                    { value: "", label: "Без воронки" },
                    ...funnels.map((f) => ({ value: String(f.id), label: f.name })),
                  ]}
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="lead_id">Лид <span className="text-gray-400 text-xs font-normal">(необязательно)</span></Label>
              <ComboboxSelect
                value={newDeal.lead_id?.toString() || ""}
                onChange={(value) =>
                  setNewDeal({ ...newDeal, lead_id: parseInt(value) || 0 })
                }
                placeholder="Без лида (клиент «с улицы»)"
                searchPlaceholder="Поиск лида..."
                emptyText="Лид не найден"
                options={getLeadPickerOptions(newDeal.lead_id)}
                onSearchChange={handleLeadSearch}
                loading={leadSearchLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="client_type">Тип клиента</Label>
              <CustomSelect
                value={newDeal.client_type}
                onChange={(value) =>
                  setNewDeal({ ...newDeal, client_type: value, client_id: 0 })
                }
                placeholder="Выберите тип клиента"
                options={[
                  { value: "individual", label: "Физическое лицо" },
                  { value: "legal", label: "Юридическое лицо" },
                ]}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="client_id">Клиент <span className="text-red-500">*</span></Label>
              <ComboboxSelect
                value={newDeal.client_id?.toString() || ""}
                onChange={(value) => {
                  rememberClient(value);
                  const clientId = parseInt(value) || 0;
                  setNewDeal({
                    ...newDeal,
                    client_id: clientId,
                  });
                }}
                placeholder="Выберите клиента"
                searchPlaceholder="Имя, телефон, ИИН..."
                emptyText="Клиент не найден"
                options={getClientPickerOptions(newDeal.client_type, newDeal.client_id)}
                onSearchChange={(q) => handleClientSearch(q, newDeal.client_type)}
                loading={clientSearchLoading}
              />
              {!newDeal.client_id && (
                <p className="text-xs text-red-500">Выберите клиента для продолжения</p>
              )}
              {clients.length === 0 && (
                <p className="text-xs text-amber-600">Сначала создайте клиента в разделе Клиенты</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="owner_id">Ответственный</Label>
              <ComboboxSelect
                value={newDeal.owner_id?.toString() || ""}
                onChange={(value) =>
                  setNewDeal({ ...newDeal, owner_id: parseInt(value) || 0 })
                }
                placeholder="Выберите ответственного"
                searchPlaceholder="Поиск сотрудника..."
                options={users.map((u) => ({
                  value: u.id.toString(),
                  label: getUserDisplayName(u),
                  searchValue: getUserSearchValue(u),
                }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="amount">Сумма *</Label>
              <Input
                id="amount"
                type="number"
                placeholder="0"
                // 0 не показываем: иначе цифры дописываются к нулю («05000»).
                value={newDeal.amount || ""}
                onChange={(e) =>
                  setNewDeal({ ...newDeal, amount: Number(e.target.value) })
                }
              />
            </div>

            {/* Первоначальный взнос и остаток (ТЗ п.2.5) */}
            <div className="space-y-2">
              <Label htmlFor="prepayment">Первоначальный взнос</Label>
              <Input
                id="prepayment"
                type="number"
                placeholder="0"
                value={(newDeal as any).prepayment || ""}
                onChange={(e) =>
                  setNewDeal({ ...newDeal, prepayment: Number(e.target.value) } as any)
                }
              />
              {Number(newDeal.amount) > 0 && (
                <p className="text-xs text-muted-foreground">
                  Остаток:{" "}
                  {Math.max(0, Number(newDeal.amount) - Number((newDeal as any).prepayment || 0)).toLocaleString("ru-RU")}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="currency">Валюта *</Label>
              <CustomSelect
                value={newDeal.currency}
                onChange={(value) =>
                  setNewDeal({ ...newDeal, currency: value })
                }
                placeholder="Выберите валюту"
                options={[
                  { value: "KZT", label: "Тенге (KZT)" },
                  { value: "USD", label: "Доллар (USD)" },
                  { value: "EUR", label: "Евро (EUR)" },
                  { value: "RUB", label: "Рубль (RUB)" },
                ]}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="status">Статус *</Label>
              <CustomSelect
                value={newDeal.status}
                onChange={(value) =>
                  setNewDeal({ ...newDeal, status: value })
                }
                placeholder="Выберите статус"
                options={[
                  { value: "new", label: "Новая" },
                  { value: "in_progress", label: "В работе" },
                  { value: "negotiation", label: "Переговоры" },
                  { value: "won", label: "Выиграна" },
                  { value: "lost", label: "Проиграна" },
                  { value: "cancelled", label: "Отменена" },
                ]}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Отмена</Button></DialogClose>
            <Button onClick={handleCreateDeal} disabled={isLoading || !newDeal.client_id}>
              {isLoading ? (
                <>
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  Создание...
                </>
              ) : (
                "Создать"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog >

      {/* Edit Deal Dialog */}
      < Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen} >
        <DialogContent className="w-[calc(100vw-1rem)] max-w-3xl max-h-[calc(100dvh-1rem)] overflow-y-auto touch-pan-y p-4 sm:p-6 [-webkit-overflow-scrolling:touch]">
          <DialogHeader>
            <DialogTitle>Редактировать сделку #{currentDeal?.id}</DialogTitle>
            <DialogDescription>
              Обновите информацию о сделке
            </DialogDescription>
          </DialogHeader>
          <PendingEditNotice pending={pendingEdit} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit_lead_id">Лид</Label>
              <ComboboxSelect
                value={editDeal.lead_id?.toString() || ""}
                onChange={(value) =>
                  setEditDeal({ ...editDeal, lead_id: parseInt(value) || 0 })
                }
                placeholder="Выберите лид"
                searchPlaceholder="Поиск лида..."
                emptyText="Лид не найден"
                options={getLeadPickerOptions(editDeal.lead_id)}
                onSearchChange={handleLeadSearch}
                loading={leadSearchLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit_client_type">Тип клиента</Label>
              <CustomSelect
                value={editDeal.client_type}
                onChange={(value) =>
                  setEditDeal({ ...editDeal, client_type: value, client_id: 0 })
                }
                placeholder="Выберите тип клиента"
                options={[
                  { value: "individual", label: "Физическое лицо" },
                  { value: "legal", label: "Юридическое лицо" },
                ]}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit_client_id">Клиент</Label>
              <ComboboxSelect
                value={editDeal.client_id?.toString() || ""}
                onChange={(value) => {
                  rememberClient(value);
                  const clientId = parseInt(value) || 0;
                  setEditDeal({
                    ...editDeal,
                    client_id: clientId,
                  });
                }}
                placeholder="Выберите клиента"
                searchPlaceholder="Имя, телефон, ИИН..."
                emptyText="Клиент не найден"
                options={getClientPickerOptions(editDeal.client_type, editDeal.client_id)}
                onSearchChange={(q) => handleClientSearch(q, editDeal.client_type)}
                loading={clientSearchLoading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit_owner_id">Ответственный</Label>
              <ComboboxSelect
                value={editDeal.owner_id?.toString() || ""}
                onChange={(value) =>
                  setEditDeal({ ...editDeal, owner_id: parseInt(value) || 0 })
                }
                placeholder="Выберите ответственного"
                searchPlaceholder="Поиск сотрудника..."
                options={users.map((u) => ({
                  value: u.id.toString(),
                  label: getUserDisplayName(u),
                  searchValue: getUserSearchValue(u),
                }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit_amount">Сумма *</Label>
              <Input
                id="edit_amount"
                type="number"
                placeholder="0"
                value={editDeal.amount || ""}
                onChange={(e) =>
                  setEditDeal({ ...editDeal, amount: Number(e.target.value) })
                }
              />
            </div>

            {/* Первоначальный взнос и остаток (ТЗ п.2.5) */}
            <div className="space-y-2">
              <Label htmlFor="edit_prepayment">Первоначальный взнос</Label>
              <Input
                id="edit_prepayment"
                type="number"
                placeholder="0"
                value={(editDeal as any).prepayment || ""}
                onChange={(e) =>
                  setEditDeal({ ...editDeal, prepayment: Number(e.target.value) } as any)
                }
              />
              {Number(editDeal.amount) > 0 && (
                <p className="text-xs text-muted-foreground">
                  Остаток:{" "}
                  {Math.max(0, Number(editDeal.amount) - Number((editDeal as any).prepayment || 0)).toLocaleString("ru-RU")}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit_currency">Валюта *</Label>
              <CustomSelect
                value={editDeal.currency}
                onChange={(value) =>
                  setEditDeal({ ...editDeal, currency: value })
                }
                placeholder="Выберите валюту"
                options={[
                  { value: "KZT", label: "Тенге (KZT)" },
                  { value: "USD", label: "Доллар (USD)" },
                  { value: "EUR", label: "Евро (EUR)" },
                  { value: "RUB", label: "Рубль (RUB)" },
                ]}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit_status">Статус *</Label>
              <CustomSelect
                value={editDeal.status}
                onChange={(value) =>
                  setEditDeal({ ...editDeal, status: value })
                }
                placeholder="Выберите статус"
                options={[
                  { value: "new", label: "Новая" },
                  { value: "in_progress", label: "В работе" },
                  { value: "negotiation", label: "Переговоры" },
                  { value: "won", label: "Выиграна" },
                  { value: "lost", label: "Проиграна" },
                  { value: "cancelled", label: "Отменена" },
                ]}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
              Отмена
            </Button>
            <Button onClick={handleUpdateDeal} disabled={isLoading}>
              {isLoading ? "Обновление..." : isManagement ? "Отправить на подтверждение" : "Обновить сделку"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog >

      {/* View Deal Dialog */}
      < Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen} >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Сделка #{currentDeal?.id}</DialogTitle>
            <DialogDescription>
              Подробная информация о сделке
            </DialogDescription>
          </DialogHeader>
          {currentDeal && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm text-gray-500">ID</Label>
                  <p className="font-medium">#{currentDeal.id}</p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">Статус</Label>
                  <div className="mt-1">
                    {getStatusBadge(currentDeal.status)}
                  </div>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">Клиент</Label>
                  <p className="font-medium">
                    {currentDeal.client_id ? getClientName(currentDeal.client_id, (currentDeal as any).client_name) : "Без клиента"}
                  </p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">Лид</Label>
                  <p className="font-medium">
                    {/* Ссылка на карточку лида (замечания 13.11.2026: «нет перехода к лиду») */}
                    {currentDeal.lead_id ? (
                      <Link href={`/leads/${currentDeal.lead_id}`} className="text-blue-600 hover:underline">
                        {getLeadTitle(currentDeal.lead_id)}
                      </Link>
                    ) : "Без лида"}
                  </p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">Сумма</Label>
                  <p className="font-medium">
                    {Number(currentDeal.amount || 0).toLocaleString()} {currentDeal.currency}
                  </p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">Ответственный</Label>
                  <p className="font-medium">
                    {getUserLabel(currentDeal.owner_id)}
                  </p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">Дата создания</Label>
                  <p className="font-medium">
                    {currentDeal.created_at ? format(new Date(currentDeal.created_at), "dd.MM.yyyy HH:mm", { locale: ru }) : "-"}
                  </p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">Дата обновления</Label>
                  <p className="font-medium">
                    {currentDeal.updated_at ? format(new Date(currentDeal.updated_at), "dd.MM.yyyy HH:mm", { locale: ru }) : "-"}
                  </p>
                </div>
              </div>

              {canWrite && modalStages.length > 0 && (
                <div className="border-t pt-4 space-y-3">
                  <Label className="text-sm font-semibold">Перенести на этап</Label>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <CustomSelect
                        value={modalMoveStageId}
                        onChange={setModalMoveStageId}
                        placeholder="Выберите этап"
                        options={modalStages
                          .filter((s) => s.id !== currentDeal.stage_id)
                          .map((s) => ({ value: String(s.id), label: s.name }))}
                      />
                    </div>
                    <Button
                      onClick={handleModalMoveStage}
                      disabled={!modalMoveStageId || isMovingStage}
                      size="sm"
                    >
                      {isMovingStage ? "..." : "Перенести"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setIsViewDialogOpen(false)}>
              Закрыть
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog >

      {/* Status Update Dialog */}
      < Dialog open={isStatusDialogOpen} onOpenChange={setIsStatusDialogOpen} >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Изменить статус сделки #{selectedDealId}</DialogTitle>
            <DialogDescription>
              Выберите новый статус из доступных переходов
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {/* Current status indicator */}
            {currentDeal && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-gray-50 border">
                <span className="text-sm text-gray-500">Текущий статус:</span>
                {getStatusBadge(currentDeal.status)}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="status">Новый статус <span className="text-red-500">*</span></Label>
              {currentDeal && getTransitionOptions(currentDeal.status).length > 0 ? (
                <CustomSelect
                  value={statusUpdate.to}
                  onChange={(value) =>
                    setStatusUpdate({ ...statusUpdate, to: value })
                  }
                  placeholder="Выберите статус"
                  options={getTransitionOptions(currentDeal.status)}
                />
              ) : (
                <p className="text-sm text-gray-500 italic">Нет доступных переходов для текущего статуса.</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="comment">Комментарий (необязательно)</Label>
              <Textarea
                id="comment"
                placeholder="Напишите комментарий..."
                value={statusUpdate.comment}
                onChange={(e) =>
                  setStatusUpdate({ ...statusUpdate, comment: e.target.value })
                }
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsStatusDialogOpen(false)}>
              Отмена
            </Button>
            <Button
              onClick={handleStatusUpdate}
              disabled={!statusUpdate.to || isLoading}
            >
              {isLoading ? "Обновление..." : "Обновить статус"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog >

      <AlertDialog open={isArchiveDialogOpen} onOpenChange={setIsArchiveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Архивировать сделку?</AlertDialogTitle>
            <AlertDialogDescription>
              Запись будет перемещена в архив. Её можно восстановить позже.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={handleArchiveDeal}>Архивировать</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isUnarchiveDialogOpen} onOpenChange={setIsUnarchiveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Разархивировать сделку?</AlertDialogTitle>
            <AlertDialogDescription>
              Запись будет возвращена из архива в активный список.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={handleUnarchiveDeal}>Разархивировать</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить сделку?</AlertDialogTitle>
            <AlertDialogDescription>
              {isManagement
                ? "Запрос на удаление сделки будет отправлен администратору на подтверждение."
                : "Запись будет удалена без возможности восстановления."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (dealToDelete) handleDeleteDeal(dealToDelete.id, { amount: Number(dealToDelete.amount), currency: dealToDelete.currency });
                setDealToDelete(null);
              }}
              className="bg-red-600 hover:bg-red-700"
            >
              {isManagement ? "Отправить на подтверждение" : "Удалить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
