"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Building2,
  Calendar,
  CalendarDays,
  IdCard,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CornerDownRight,
  FileText,
  FolderOpen,
  GitBranch,
  Globe,
  HardDrive,
  LogOut,
  Handshake,
  Mail,
  MessageCircle,
  MessageSquare,
  MessagesSquare,
  Phone,
  Rss,
  Settings,
  Target,
  UserCheck,
  Users,
  X,
} from "lucide-react";

import { AuthenticatedAvatarImage } from "@/components/authenticated-avatar-image";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getMe } from "@/src/api/auth.api";
import { getMyPermissions } from "@/src/api/permissions.api";
import { getChats } from "@/src/api/chat.api";
import { getMyNewTaskCount } from "@/src/api/tasks.api";
import { get_mail_unread_count } from "@/src/api/mail.api";
import { getSiteTicketsNewCount } from "@/src/api/site-integration.api";
import type { Auth_Login_Response } from "@/src/models/Auth.model";
import type { PermissionsMe } from "@/src/models/permissions.model";
import { getRoleName } from "@/src/models/roles.enum";
import { WAZZUP_CHILD_VISIBLE } from "@/lib/features";
import { getLogoRoute } from "@/lib/auth";
import { canAccessPath } from "@/lib/route-access";

// ── Types ──────────────────────────────────────────────────────────────────

interface NavItem {
  type: "item";
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  /** Only show for these role codes. Omit = show to all roles with permission. */
  roles?: string[];
  /** Show as greyed-out non-clickable placeholder */
  disabled?: boolean;
}

interface NavGroup {
  type: "group";
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Only show for these role codes */
  roles?: string[];
  children: NavItem[];
}

type NavEntry = NavItem | NavGroup;

// ── Master menu config ─────────────────────────────────────────────────────
//
// Role codes: admin | sales | visa | partner | hr | legal (офис-менеджер) | quality_control | management
// Какие разделы видит офис-менеджер, задаёт lib/route-access.ts (LEGAL_PREFIXES).

const MENU: NavEntry[] = [
  // ── Flat items ────────────────────────────────────────────────────────────
  {
    // Лента — инструмент админа/руководства: заявки на подтверждение и события.
    // У менеджеров скрыта (ТЗ п.6.1)
    type: "item", title: "Лента", href: "/feed", icon: Rss,
    permission: "feed.view",
    roles: ["admin", "management"],
  },
  {
    type: "item", title: "Аналитика", href: "/analytics", icon: BarChart3,
    permission: "reports.view",
  },
  {
    // Личные отчёты-таблицы сотрудника (ТЗ п.3) — замена Excel на Яндекс.Диске.
    // Руководству тоже открыто создание отчётов (обратная связь 20.07.2026).
    type: "item", title: "Мои отчёты", href: "/reports/my", icon: ClipboardList,
    roles: ["sales", "visa", "partner", "quality_control", "hr", "legal", "management", "admin"],
  },
  {
    // Отчёты всех сотрудников — руководству/админу/КК (ТЗ п.3); визовому
    // отделу — отчёты коллег по отделу, с правкой (замечание 30.11.2026).
    type: "item", title: "Отчёты сотрудников", href: "/reports/team", icon: ClipboardList,
    roles: ["admin", "management", "quality_control", "visa"],
  },
  {
    // Воронка лидов (ранее называлась «Сделки»). Единственный вход в лиды для
    // всех — отделы продаж/визовый/партнёрский, КК, руководство и админ. Бэкенд
    // сам отдаёт только воронки отдела (funnel_service.List), а админу — все,
    // поэтому список ролей здесь не нужен: хватает funnels.view, которого нет
    // только у кадров и юристов (обратная связь 14.07.2026).
    type: "item", title: "Лиды", href: "/leads", icon: Target,
    permission: "funnels.view",
  },
  {
    // Сделки — отдельный раздел (ТЗ «Доработки Ziperion» п.1).
    type: "item", title: "Сделки", href: "/deals", icon: Handshake,
    permission: "deals.view",
  },
  {
    // Оператор колл-центра работает со списком лидов без воронок отделов:
    // новые нераспределённые и свои (ТЗ «доработки CRM КУБ», п.5).
    type: "item", title: "Лиды", href: "/leads", icon: Target,
    permission: "leads.view",
    roles: ["operator"],
  },
  {
    // Встречи с клиентами в виде календаря (ТЗ «доработки CRM КУБ», п.6).
    // Заполняют обычно операторы и МОП.
    type: "item", title: "Календарь", href: "/calendar", icon: CalendarDays,
    roles: ["operator", "sales", "visa", "partner", "management", "admin", "quality_control", "legal", "hr"],
  },
  {
    type: "item", title: "Клиенты", href: "/clients", icon: Users,
    permission: "clients.view",
  },
  {
    // Обращения клиентов из личного кабинета сайта kubvisa.kz (07.12.2026).
    // Только админ (ТЗ «Доработки Ziperion» п.6).
    type: "item", title: "Обращения с сайта", href: "/site-tickets", icon: Globe,
    permission: "clients.view",
    roles: ["admin"],
  },
  {
    type: "item", title: "Документы", href: "/documents", icon: FileText,
    permission: "documents.view",
  },
  {
    // Без permission — виден всем: администратор управляет хранилищем, а
    // остальные видят в нём только то, к чему им открыли доступ.
    type: "item", title: "Хранилище", href: "/drive", icon: HardDrive,
  },
  {
    type: "item", title: "Задачи", href: "/tasks", icon: Calendar,
    permission: "tasks.view",
  },
  // Раздел «Сотрудники» — кадровые карточки, документы и подписание
  // (ТЗ «доработки CRM КУБ», п.1–2): администратор, руководство, отдел кадров.
  {
    type: "item", title: "Сотрудники", href: "/employees", icon: IdCard,
    roles: ["admin", "hr", "legal"],
  },
  // Учётные записи CRM для отдела кадров (просмотр и блокировка).
  {
    type: "item", title: "Пользователи", href: "/users", icon: UserCheck,
    permission: "users.view",
    roles: ["hr"],
  },
  {
    type: "item", title: "Табель сотрудников", href: "/hr/timesheet", icon: ClipboardList,
    permission: "users.view",
    roles: ["hr"],
    disabled: true,
  },
  {
    type: "item", title: "Чат", href: "/chat", icon: MessageSquare,
    permission: "chat.view",
  },
  // Два аккаунта Wazzup работают одновременно, у каждого свои номера.
  // Дочерний пока скрыт (lib/features.ts) — тогда пункт один, без подписи.
  ...(WAZZUP_CHILD_VISIBLE
    ? ([
        {
          type: "item", title: "Мессенджер", href: "/whatsapp", icon: MessageCircle,
          permission: "messenger.view",
        },
        {
          type: "item", title: "Мессенджер 2", href: "/whatsapp-child", icon: MessageCircle,
          permission: "messenger.view",
          // Визовому отделу и МОП не нужен (замечание 30.11.2026).
          roles: ["admin", "management", "quality_control", "partner", "legal", "operator"],
        },
      ] as NavEntry[])
    : ([
        {
          type: "item", title: "Мессенджер", href: "/whatsapp", icon: MessageCircle,
          permission: "messenger.view",
        },
      ] as NavEntry[])),
  {
    type: "item", title: "Телефония", href: "/telephony", icon: Phone,
    permission: "telephony.view",
  },
  // Модуль «Почта» (04.12.2026): свой ящик у каждого сотрудника.
  {
    type: "item", title: "Почта", href: "/mail", icon: Mail,
  },

  // Разделы по отделам (Отдел продаж / Визовый / Партнёрский / Кадры /
  // Юридический / Контроль качества / Руководство) убраны: они дублировали
  // плоские пункты меню через ?department=..., а лиды админ и так видит все
  // (обратная связь 14.07.2026).
  {
    type: "group", title: "Настройки", icon: Settings,
    roles: ["admin"],
    children: [
      { type: "item", title: "Организация", href: "/settings/organization", icon: Settings, permission: "branches.view" },
      { type: "item", title: "Филиалы", href: "/branches", icon: Building2, permission: "branches.view" },
      // Воронки, этапы и переходы — одна страница с вкладками
      { type: "item", title: "Воронки", href: "/settings/funnels", icon: GitBranch, permission: "funnels.view" },
      // шаблоны клиентских и кадровых документов, раскладка по отделам
      { type: "item", title: "Шаблоны документов", href: "/settings/document-templates", icon: FileText, permission: "documents.update" },
      // Привязка каналов Wazzup к филиалам (разделение лидов по филиалам)
      { type: "item", title: "Каналы мессенджера", href: "/settings/messenger-channels", icon: MessageCircle, permission: "messenger.view" },
      // Интеграция сайта kubvisa.kz: ключ доступа, вебхук, тексты этапов
      { type: "item", title: "Сайт kubvisa.kz", href: "/settings/site", icon: Globe, permission: "branches.view" },
      { type: "item", title: "Пользователи", href: "/users", icon: UserCheck, permission: "users.view" },
    ],
  },
];

// ── Группы меню (25.12.2026) ─────────────────────────────────────────────────
// Плоский список вырос почти до двадцати строк, поэтому пункты MENU собраны в
// группы — у всех ролей. Права и роли пунктов при этом не меняются.

const MENU_GROUPS: { title: string; icon: NavGroup["icon"]; hrefs: string[] }[] = [
  { title: "Аналитика и отчёты", icon: BarChart3, hrefs: ["/analytics", "/reports/my", "/reports/team"] },
  { title: "Продажи", icon: Handshake, hrefs: ["/leads", "/deals", "/clients", "/site-tickets"] },
  { title: "Планирование", icon: CalendarDays, hrefs: ["/calendar", "/tasks"] },
  // «Пользователи» и «Табель» здесь только у кадров; у админа «Пользователи» — в «Настройках».
  { title: "Документооборот", icon: FolderOpen, hrefs: ["/documents", "/drive", "/employees", "/users", "/hr/timesheet"] },
  { title: "Коммуникации", icon: MessagesSquare, hrefs: ["/chat", "/whatsapp", "/whatsapp-child", "/telephony", "/mail"] },
];

function buildMenu(roleCode: string): NavEntry[] {
  const own = MENU.filter((e) => !e.roles || e.roles.includes(roleCode));
  const items = own.filter((e): e is NavItem => e.type === "item");
  const grouped = new Set(MENU_GROUPS.flatMap((g) => g.hrefs));
  return [
    // Пункт, который не разложили по группам, остаётся на виду, а не пропадает.
    ...items.filter((i) => !grouped.has(i.href)),
    ...MENU_GROUPS.map((g): NavGroup => ({
      type: "group",
      title: g.title,
      icon: g.icon,
      children: g.hrefs.flatMap((h) => items.filter((i) => i.href === h)),
    })),
    ...own.filter((e) => e.type === "group"),
  ];
}

// Какие группы раскрыты, браузер помнит между перезагрузками.
const OPEN_GROUPS_KEY = "kub:menu-open-groups";

function readOpenGroups(): string[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(OPEN_GROUPS_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

// ── Fallback permissions derived from MENU (used when /permissions/me fails) ─

function deriveFallbackActions(roleCode: string): string[] {
  const actions = new Set<string>();
  for (const entry of MENU) {
    if (entry.roles && !entry.roles.includes(roleCode)) continue;
    if (entry.type === "item") {
      if (entry.permission) actions.add(entry.permission);
    } else {
      for (const child of entry.children) {
        if (child.roles && !child.roles.includes(roleCode)) continue;
        if (child.permission) actions.add(child.permission);
      }
    }
  }
  return Array.from(actions);
}

// ── Role helpers ─────────────────────────────────────────────────────────────

function normalizeRoleCode(code?: string): string {
  const normalized = String(code || "").trim().toLowerCase();
  const mapping: Record<string, string> = {
    admin_staff: "admin",
    system_admin: "admin",
    leadership: "management",
    manager: "management",
    audit: "quality_control",
    control: "quality_control",
  };
  return mapping[normalized] || normalized;
}

function roleCodeFromUser(user: Auth_Login_Response["user"] | null): string {
  const byCode = normalizeRoleCode(user?.role?.code);
  if (byCode) return byCode;
  const byID: Record<number, string> = {
    10: "sales",
    30: "quality_control",
    40: "management",
    50: "admin",
    60: "visa",
    70: "partner",
    80: "hr",
    90: "legal",
    95: "operator",
  };
  return byID[user?.role?.id || 0] || "";
}


function getUserInitials(user: Auth_Login_Response["user"] | null): string {
  const source = user?.full_name || user?.legacy?.company_name || user?.email || "U";
  const parts = source.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || "U") + (parts[1]?.[0] || "");
}

// ── Active state helpers ──────────────────────────────────────────────────────

function parseHref(href: string): { path: string; dept: string | null } {
  try {
    const url = new URL(href, "http://x");
    return { path: url.pathname, dept: url.searchParams.get("department") };
  } catch {
    return { path: href, dept: null };
  }
}

// ── Sidebar ───────────────────────────────────────────────────────────────────

export function RoleBasedSidebar({
  mobileOpen = false,
  onMobileClose,
}: {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
} = {}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [user, setUser] = useState<Auth_Login_Response["user"] | null>(null);
  const [permissions, setPermissions] = useState<PermissionsMe | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [currentDept, setCurrentDept] = useState<string | null>(null);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [taskNewCount, setTaskNewCount] = useState(0);
  const [mailUnreadCount, setMailUnreadCount] = useState(0);
  const [siteTicketCount, setSiteTicketCount] = useState(0);
  const pathname = usePathname();

  // Track department query param reactively
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setCurrentDept(params.get("department"));
    }
  }, [pathname]);

  // Load user + permissions
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      try {
        const [userData, permData] = await Promise.all([
          getMe(),
          getMyPermissions().catch(() => null),
        ]);
        if (cancelled) return;
        setUser(userData);
        setPermissions(permData);
      } catch {
        // handled below with isLoading fallback
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  // Fetch total unread chat count once user is loaded
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getChats()
      .then((chats) => {
        if (cancelled) return;
        const total = (Array.isArray(chats) ? chats : []).reduce(
          (sum, c) => sum + (c.unread_count || 0),
          0
        );
        setChatUnreadCount(total);
      })
      .catch(() => {});
    // Живой счётчик: его присылают страница чата и поллер уведомлений,
    // так цифра уходит сразу после прочтения, без перезагрузки страницы.
    const onChatUnread = (e: Event) => {
      const count = Number((e as CustomEvent).detail?.count);
      if (!cancelled && Number.isFinite(count)) setChatUnreadCount(count);
    };
    window.addEventListener("kub:chat-unread", onChatUnread);
    return () => {
      cancelled = true;
      window.removeEventListener("kub:chat-unread", onChatUnread);
    };
  }, [user]);

  // Fetch new task count assigned to current user
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    getMyNewTaskCount(user.id)
      .then((count) => { if (!cancelled) setTaskNewCount(count); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user]);

  // Непрочитанные во «Входящих» почты: раз в минуту и сразу со страницы почты.
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const load = () => {
      if (document.hidden) return;
      get_mail_unread_count()
        .then((n) => { if (!cancelled) setMailUnreadCount(n); })
        .catch(() => {});
    };
    load();
    const t = setInterval(load, 60000);
    const onMail = (e: Event) => {
      const count = Number((e as CustomEvent).detail?.count);
      if (!cancelled && Number.isFinite(count)) setMailUnreadCount(count);
    };
    window.addEventListener("kub:mail-unread", onMail);
    return () => {
      cancelled = true;
      clearInterval(t);
      window.removeEventListener("kub:mail-unread", onMail);
    };
  }, [user]);

  // Обращения с сайта, ждущие ответа: при входе, раз в 2 минуты и после
  // ответа в разделе «Обращения с сайта».
  const canSiteTickets = roleCodeFromUser(user) === "admin";
  useEffect(() => {
    if (!user?.id || !canSiteTickets) return;
    let cancelled = false;
    const refresh = () => {
      getSiteTicketsNewCount()
        .then((n) => { if (!cancelled) setSiteTicketCount(n); })
        .catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, 120_000);
    window.addEventListener("kub:site-tickets-changed", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("kub:site-tickets-changed", refresh);
    };
  }, [user, canSiteTickets]);

  // Live-обновление бейджа «Задачи» от поллера уведомлений (ТЗ п.4.1)
  useEffect(() => {
    const onCount = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (typeof detail?.count === "number") setTaskNewCount(detail.count);
    };
    window.addEventListener("kub:task-open-count", onCount);
    return () => window.removeEventListener("kub:task-open-count", onCount);
  }, []);

  const roleCode = roleCodeFromUser(user);
  const menu = useMemo(() => buildMenu(roleCode), [roleCode]);

  const permissionSet = useMemo<Set<string>>(() => {
    if (permissions?.permissions?.length) {
      return new Set(permissions.permissions.map((p) => p.action));
    }
    return new Set(deriveFallbackActions(roleCode));
  }, [permissions, roleCode]);

  // ── Visibility helpers ───────────────────────────────────────────────────

  function canSeeItem(item: NavItem): boolean {
    if (item.roles && !item.roles.includes(roleCode)) return false;
    if (item.permission && !permissionSet.has(item.permission)) return false;
    // Оператору — только его разделы (лиды, мессенджер, звонки, календарь):
    // пункты без права (например, «Хранилище») ему не показываем.
    if (!canAccessPath(roleCode, parseHref(item.href).path)) return false;
    return true;
  }

  function visibleChildrenOf(group: NavGroup): NavItem[] {
    return group.children.filter(canSeeItem);
  }

  function canSeeGroup(group: NavGroup): boolean {
    if (group.roles && !group.roles.includes(roleCode)) return false;
    return visibleChildrenOf(group).length > 0;
  }

  // Группа из одного доступного пункта — лишнее нажатие: показываем сам пункт.
  const visibleMenu = menu.flatMap((entry): NavEntry[] => {
    if (entry.type !== "group") return [entry];
    const children = visibleChildrenOf(entry);
    return children.length === 1 ? children : [entry];
  });

  function unreadOf(href: string): number {
    switch (href) {
      case "/chat": return chatUnreadCount;
      case "/tasks": return taskNewCount;
      case "/site-tickets": return siteTicketCount;
      case "/mail": return mailUnreadCount;
      default: return 0;
    }
  }

  // ── Active state ─────────────────────────────────────────────────────────

  function isItemActive(href: string): boolean {
    const { path, dept } = parseHref(href);
    if (dept) {
      return pathname === path && currentDept === dept;
    }
    return pathname === path || pathname.startsWith(path + "/");
  }

  // ── Auto-expand groups containing the current route ──────────────────────

  useEffect(() => {
    setOpenGroups((prev) => new Set([...prev, ...readOpenGroups()]));
  }, []);

  useEffect(() => {
    if (!user) return;
    const toOpen: string[] = [];
    for (const entry of menu) {
      if (entry.type !== "group") continue;
      const hasActive = entry.children.some((child) => {
        const { path, dept } = parseHref(child.href);
        if (dept) return pathname === path && currentDept === dept;
        return pathname === path || pathname.startsWith(path + "/");
      });
      if (hasActive) toOpen.push(entry.title);
    }
    if (toOpen.length > 0) {
      setOpenGroups((prev) => new Set([...prev, ...toOpen]));
    }
  }, [pathname, currentDept, user, menu]);

  function saveOpenGroups(next: Set<string>) {
    setOpenGroups(next);
    try {
      window.localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify([...next]));
    } catch {
      // хранилище недоступно — меню просто не запомнит выбор
    }
  }

  function toggleGroup(title: string) {
    const next = new Set(openGroups);
    if (next.has(title)) next.delete(title);
    else next.add(title);
    saveOpenGroups(next);
  }

  const handleLogout = () => {
    window.localStorage.removeItem("auth_token");
    window.localStorage.removeItem("refresh_token");
    window.localStorage.removeItem("current_user");
    window.localStorage.removeItem("current_company");
    window.location.href = "/auth/login";
  };

  // ── Loading skeleton ──────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className={cn(
        "fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-64 flex-col border-r border-slate-200/60 bg-white shadow-soft transition-transform duration-300",
        "lg:sticky lg:top-0 lg:z-30 lg:translate-x-0",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
      )}>
        <div className="border-b border-slate-200/60 p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-5 w-24" />
          </div>
        </div>
        <div className="border-b border-slate-200/60 p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        </div>
        <nav className="flex-1 space-y-1.5 p-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-lg" />
          ))}
        </nav>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div
      className={cn(
        // Мобильные/планшеты (<lg): выезжающая панель (drawer) поверх контента.
        // Десктоп (lg+): обычная прилипшая колонка, сворачиваемая по ширине.
        "fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-64 flex-col border-r border-slate-200/60 bg-white shadow-soft transition-transform duration-300",
        "lg:sticky lg:top-0 lg:z-30 lg:translate-x-0 lg:transition-all",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        isCollapsed ? "lg:w-16" : "lg:w-64"
      )}
    >
      {/* ── Header ── */}
      <div className="border-b border-slate-200/60 p-4">
        <div className="flex items-center justify-between">
          {/* На мобильном сайдбар всегда полноширинный (w-64) — логотип показываем,
              когда не свёрнут на десктопе ИЛИ мы на мобильном drawer. */}
          <div className={cn("flex items-center gap-3", isCollapsed && "lg:hidden")}>
            {/* Логотип Ziperion Business Platform. Файл лежит в
                KUB_front/public/ziperion-logo.png */}
            {/* Логотип ведёт на «Лиды» (у кадров и юристов — их стартовая). */}
            <Link href={getLogoRoute(roleCode)} title="Лиды" onClick={onMobileClose}>
              <img
                src="/ziperion-logo.png"
                alt="Ziperion Business Platform"
                className="h-9 w-auto max-w-[180px] object-contain"
              />
            </Link>
          </div>
          {/* Мобильный: кнопка закрытия drawer */}
          <button
            onClick={onMobileClose}
            className="rounded-lg p-2 transition-colors hover:bg-slate-100 lg:hidden"
            aria-label="Закрыть меню"
          >
            <X className="h-5 w-5 text-slate-600" />
          </button>
          {/* Десктоп: сворачивание по ширине */}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden rounded-lg p-2 transition-colors hover:bg-slate-100 lg:inline-flex"
            aria-label={isCollapsed ? "Развернуть меню" : "Свернуть меню"}
          >
            {isCollapsed
              ? <ChevronRight className="h-4 w-4 text-slate-600" />
              : <ChevronLeft className="h-4 w-4 text-slate-600" />}
          </button>
        </div>
      </div>

      {/* ── User profile ── */}
      {!isCollapsed && (
        <div className="border-b border-slate-200/60 p-4">
          <Link href="/profile" className="block rounded-lg p-2 transition-colors hover:bg-slate-50">
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10 shadow-md">
                <AuthenticatedAvatarImage
                  src={(user as any).avatar_url || (user as any).avatar?.url}
                  alt={user.full_name || user.email}
                  className="h-full w-full object-cover"
                />
                <AvatarFallback className="bg-blue-600 text-sm font-bold text-white">
                  {getUserInitials(user)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {user.full_name || user.legacy?.company_name || user.email}
                </p>
                <p className="truncate text-xs text-slate-500">{user.email}</p>
                <p className="mt-0.5 truncate text-xs font-semibold text-blue-600">
                  {getRoleName(user.role.id)}
                </p>
              </div>
            </div>
          </Link>
        </div>
      )}

      {/* ── Navigation ── */}
      {/* min-h-0 — иначе на телефоне список не сжимается и не листается, а
          «Выйти» и «Настройки → Пользователи» уходят за край экрана
          (замечания заказчика 10.11.2026). */}
      <nav className="custom-scrollbar min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-3 [-webkit-overflow-scrolling:touch]">
        {visibleMenu.map((entry) => {
          // ── Flat item ──
          if (entry.type === "item") {
            if (!canSeeItem(entry)) return null;
            const active = isItemActive(entry.href);

            if (entry.disabled) {
              return (
                <div
                  key={`item-${entry.href}-${entry.title}`}
                  title={isCollapsed ? `${entry.title} (в разработке)` : undefined}
                  className={cn(
                    "flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium opacity-40",
                    isCollapsed && "justify-center px-2"
                  )}
                >
                  <entry.icon className="h-5 w-5 shrink-0 text-slate-400" />
                  {!isCollapsed && (
                    <span className="min-w-0 flex-1 truncate text-slate-400">{entry.title}</span>
                  )}
                  {!isCollapsed && (
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-400">
                      скоро
                    </span>
                  )}
                </div>
              );
            }

            const unread = unreadOf(entry.href);

            return (
              <Link
                key={`item-${entry.href}-${entry.title}`}
                href={entry.href}
                title={isCollapsed ? entry.title : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-blue-600 text-white shadow-md"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                  isCollapsed && "justify-center px-2"
                )}
              >
                <span className="relative shrink-0">
                  <entry.icon className={cn("h-5 w-5", active ? "text-white" : "text-slate-500")} />
                  {isCollapsed && unread > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-2 w-2 rounded-full bg-red-500" />
                  )}
                </span>
                {!isCollapsed && <span className="min-w-0 flex-1 truncate">{entry.title}</span>}
                {!isCollapsed && unread > 0 && (
                  <span className="shrink-0 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Link>
            );
          }

          // ── Group ──
          if (!canSeeGroup(entry)) return null;
          const children = visibleChildrenOf(entry);
          const isOpen = openGroups.has(entry.title);
          const groupHasActive = children.some((c) => isItemActive(c.href));
          const groupUnread = children.reduce((sum, c) => sum + unreadOf(c.href), 0);

          // Свёрнутая колонка: нажатие на значок разворачивает меню на этой группе.
          if (isCollapsed) {
            return (
              <button
                key={`group-${entry.title}`}
                type="button"
                title={entry.title}
                aria-label={entry.title}
                onClick={() => {
                  setIsCollapsed(false);
                  saveOpenGroups(new Set([...openGroups, entry.title]));
                }}
                className={cn(
                  "flex w-full justify-center rounded-lg px-2 py-2.5",
                  groupHasActive ? "bg-blue-50" : "hover:bg-slate-100"
                )}
              >
                <span className="relative shrink-0">
                  <entry.icon
                    className={cn("h-5 w-5", groupHasActive ? "text-blue-600" : "text-slate-500")}
                  />
                  {groupUnread > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-2 w-2 rounded-full bg-red-500" />
                  )}
                </span>
              </button>
            );
          }

          return (
            <div key={`group-${entry.title}`}>
              {/* Group header button */}
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(entry.title)}
                className={cn(
                  "flex w-full items-center rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                  // Раскрытую группу не подсвечиваем: в ней уже выделен сам пункт.
                  groupHasActive && !isOpen
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-800 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <entry.icon
                    className={cn("h-5 w-5 shrink-0", groupHasActive && !isOpen ? "text-blue-600" : "text-slate-500")}
                  />
                  <span className="min-w-0 truncate">{entry.title}</span>
                </div>
                {/* Свёрнутая группа показывает сумму непрочитанного внутри */}
                {!isOpen && groupUnread > 0 && (
                  <span className="ml-1 shrink-0 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                    {groupUnread > 99 ? "99+" : groupUnread}
                  </span>
                )}
                <ChevronDown
                  className={cn(
                    "ml-1 h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200",
                    isOpen && "rotate-180"
                  )}
                />
              </button>

              {/* Group children */}
              {isOpen && (
                <div className="mb-1 ml-3 mt-0.5 space-y-0.5">
                  {children.map((child) => {
                    const childActive = isItemActive(child.href);
                    const childUnread = unreadOf(child.href);

                    if (child.disabled) {
                      return (
                        <div
                          key={`child-${child.href}-${child.title}`}
                          title="В разработке"
                          className="flex cursor-not-allowed items-center gap-2 rounded-md px-2 py-1.5 text-sm opacity-40"
                        >
                          <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 flex-1 truncate text-slate-400">{child.title}</span>
                          <span className="shrink-0 rounded bg-slate-100 px-1 text-[10px] text-slate-400">
                            скоро
                          </span>
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={`child-${child.href}-${child.title}`}
                        href={child.href}
                        className={cn(
                          "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                          childActive
                            ? "bg-blue-600 font-medium text-white"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        )}
                      >
                        <CornerDownRight
                          className={cn("h-3.5 w-3.5 shrink-0", childActive ? "text-white" : "text-slate-400")}
                        />
                        <span className="min-w-0 flex-1 truncate">{child.title}</span>
                        {childUnread > 0 && (
                          <span className="shrink-0 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                            {childUnread > 99 ? "99+" : childUnread}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* ── Logout ── (shrink-0 + отступ под «полоску» iPhone — кнопка всегда видна) */}
      <div className="shrink-0 border-t border-slate-200/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          onClick={handleLogout}
          title="Выйти"
          className={cn(
            "flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-red-600 transition-colors hover:bg-red-50 hover:text-red-700",
            isCollapsed && "justify-center px-2"
          )}
        >
          <LogOut className="h-4 w-4" />
          {!isCollapsed && <span>Выйти</span>}
        </button>
      </div>
    </div>
  );
}
