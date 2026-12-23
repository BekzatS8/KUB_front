"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent, type MouseEvent } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { snapCenterToCursor } from "@dnd-kit/modifiers";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { sourceLabel } from "@/lib/lead-view";
import { Building2, User, RefreshCw, Pencil, Archive, Trash2, MessageCircle, UserPlus, Hand } from "lucide-react";
import type { FunnelStage } from "@/src/models/funnel-stages.model";
import * as FunnelStagesAPI from "@/src/api/funnel-stages.api";
import type { FunnelBoardParams } from "@/src/api/funnel-stages.api";
import { move_deal_stage } from "@/src/api/deals.api";
import { move_lead_stage } from "@/src/api/leads.api";
import { useBoardSocket } from "@/hooks/useBoardSocket";
import type {
  FunnelBoard,
  FunnelBoardColumn,
  FunnelBoardDeal,
} from "@/src/models/funnel-stages.model";

// Кэш досок, живёт на уровне модуля (переживает перемонтирование). Позволяет
// показать воронку МГНОВЕННО из кэша при возврате на страницу, а свежие данные
// подтянуть в фоне (stale-while-revalidate) — без ожидания.
// Ключ включает фильтры: у «мои лиды» и «все лиды филиала» разное содержимое,
// иначе при переключении фильтра показывалась бы чужая доска из кэша.
const boardCache = new Map<string, FunnelBoard>();

function boardCacheKey(funnelId: number, params: FunnelBoardParams): string {
  return [funnelId, params.owner || "", params.ownerId || "", params.branchId || "", (params.q || "").trim().toLowerCase(), params.source || "", params.perStage || ""].join("|");
}

const STATUS_LABELS: Record<string, string> = {
  new: "Новая",
  in_progress: "В работе",
  negotiation: "Переговоры",
  won: "Выиграна",
  lost: "Проиграна",
  cancelled: "Отменена",
};

const LEAD_STATUS_LABELS: Record<string, string> = {
  new: "Новый лид",
  in_progress: "Лид в работе",
  confirmed: "Лид подтверждён",
  cancelled: "Отказ",
};

const STATUS_CLASSNAMES: Record<string, string> = {
  new: "bg-blue-100 text-blue-800",
  in_progress: "bg-yellow-100 text-yellow-800",
  negotiation: "bg-purple-100 text-purple-800",
  won: "bg-green-100 text-green-800",
  lost: "bg-red-100 text-red-800",
  cancelled: "bg-gray-100 text-gray-800",
};

function formatAmount(amount: number, currency?: string) {
  const value = Number(amount || 0).toLocaleString("ru-RU");
  return currency ? `${value} ${currency}` : value;
}

interface DealActions {
  onEdit?: (deal: FunnelBoardDeal) => void;
  onArchive?: (deal: FunnelBoardDeal) => void;
  onDelete?: (deal: FunnelBoardDeal) => void;
  // Ответственный: «Взять себе» (ничья карточка — лид или сделка) и
  // «Назначить» (админ и руководство передают лид другому сотруднику).
  onTakeLead?: (deal: FunnelBoardDeal) => void;
  onAssignLead?: (deal: FunnelBoardDeal) => void;
  canAssignLeads?: boolean;
  canWrite?: boolean;
  isSales?: boolean;
  isAdmin?: boolean;
}

interface DealCardProps extends DealActions {
  deal: FunnelBoardDeal;
  onClick?: (deal: FunnelBoardDeal) => void;
  disabled?: boolean;
  stages?: FunnelStage[];
  currentStageId?: number;
  onMoveToStage?: (deal: FunnelBoardDeal, stageId: number) => void;
}

function DealCard({
  deal,
  onClick,
  disabled,
  overlay,
  onEdit,
  onArchive,
  onDelete,
  onTakeLead,
  onAssignLead,
  canAssignLeads,
  canWrite,
  isSales,
  isAdmin,
  stages,
  currentStageId,
  onMoveToStage,
}: DealCardProps & { overlay?: boolean }) {
  const isLead = deal.kind === "lead";
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${isLead ? "lead" : "deal"}-${deal.id}`,
    disabled,
  });

  // Lead cards are managed from the lead view — no deal edit/archive actions.
  const showEdit = !overlay && !isLead && canWrite && onEdit;
  const showArchive = !overlay && !isLead && canWrite && !isSales && onArchive;
  const showDelete = !overlay && !isLead && isAdmin && onDelete;
  const showAssign = !overlay && isLead && canAssignLeads && onAssignLead;
  const hasActions = showEdit || showArchive || showDelete || showAssign;
  // Ничья карточка (лид или сделка без ответственного — например, уволенного
  // сотрудника) любой сотрудник забирает себе одной кнопкой.
  const showTake = !overlay && !deal.owner_name && canWrite && onTakeLead;

  // Prevent drag/card-click from firing when interacting with action buttons.
  const stop = (e: PointerEvent | MouseEvent) => e.stopPropagation();

  // Быстрое перемещение без перетаскивания: список этапов, кроме текущего.
  // Решает боль «лид внизу длинной колонки — тащить через весь экран вверх».
  const fromStageId = currentStageId ?? deal.stage_id;
  const moveTargets = (stages || []).filter((s) => s.id !== fromStageId);
  const showMove = !overlay && !disabled && !!onMoveToStage && moveTargets.length > 0;

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => onClick?.(deal)}
      className={cn(
        "group relative rounded-md border bg-white px-2.5 py-1.5 shadow-sm select-none transition-all",
        overlay
          ? "shadow-xl ring-2 ring-blue-500 ring-offset-1 rotate-1 cursor-move scale-105"
          : "cursor-move hover:shadow-md hover:ring-2 hover:ring-blue-300 hover:ring-offset-1",
        isDragging && !overlay && "opacity-25 border-dashed border-blue-300"
      )}
    >
      {hasActions && (
        <div
          className="absolute right-1.5 top-1.5 z-10 flex gap-0.5 rounded-md border bg-white/95 p-0.5 opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
          onPointerDown={stop}
          onClick={stop}
        >
          {showAssign && (
            <button
              type="button"
              title="Назначить ответственного"
              className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
              onClick={() => onAssignLead!(deal)}
            >
              <UserPlus className="h-3.5 w-3.5" />
            </button>
          )}
          {showEdit && (
            <button
              type="button"
              title="Редактировать"
              className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
              onClick={() => onEdit!(deal)}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {showArchive && (
            <button
              type="button"
              title="Архивировать"
              className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
              onClick={() => onArchive!(deal)}
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          )}
          {showDelete && (
            <button
              type="button"
              title="Удалить"
              className="rounded p-1 text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => onDelete!(deal)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
      {/* Компактная карточка (ТЗ «доработки CRM КУБ», п.10 — «размер лидов
          уменьшить»): имя и статус в одну строку, телефон/источник/номер —
          второй строкой, ответственный — третьей. */}
      <div className="flex items-center gap-1.5 pr-1">
        {isLead ? (
          <MessageCircle className="h-3 w-3 shrink-0 text-amber-500" />
        ) : (
          <Building2 className="h-3 w-3 shrink-0 text-gray-400" />
        )}
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium leading-5 text-gray-900">
          {deal.client_name || (isLead ? `Лид #${deal.id}` : `Клиент #${deal.client_id}`)}
        </span>
        {isLead ? (
          <Badge className="h-4 shrink-0 px-1.5 text-[10px] font-medium bg-amber-100 text-amber-800">
            {LEAD_STATUS_LABELS[deal.status] || "Лид"}
          </Badge>
        ) : (
          <Badge className={cn("h-4 shrink-0 px-1.5 text-[10px] font-medium", STATUS_CLASSNAMES[deal.status] || "bg-gray-100 text-gray-800")}>
            {STATUS_LABELS[deal.status] || deal.status}
          </Badge>
        )}
      </div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-4 text-gray-500">
        {isLead ? (
          <>
            {deal.phone && <span className="truncate">+{deal.phone}</span>}
            {deal.source && (
              <span className="shrink-0 text-gray-400">
                {sourceLabel(deal.source)}
              </span>
            )}
          </>
        ) : (
          <span className="truncate font-semibold text-gray-800">
            {formatAmount(deal.amount, deal.currency)}
          </span>
        )}
        <span className="ml-auto shrink-0 font-mono text-gray-400">#{deal.id}</span>
      </div>
      <div className="flex items-center gap-1.5 text-[11px] leading-4 text-gray-400">
        <span className="shrink-0">{new Date(deal.created_at).toLocaleDateString("ru-RU")}</span>
        {deal.branch_name && <span className="truncate">{deal.branch_name}</span>}
      </div>
      {deal.owner_name ? (
        <div className="mt-0.5 flex items-center gap-1 text-[11px] leading-4 text-gray-500">
          <User className="h-3 w-3 shrink-0" />
          <span className="truncate">{deal.owner_name}</span>
        </div>
      ) : (
        (isLead || showTake) && (
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-amber-600">Не разобран</span>
            {showTake && (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-[11px] font-medium leading-4 text-white hover:bg-amber-600"
                onPointerDown={stop}
                onClick={(e) => {
                  stop(e);
                  onTakeLead!(deal);
                }}
              >
                <Hand className="h-3 w-3" />
                Взять себе
              </button>
            )}
          </div>
        )
      )}
      {showMove && (
        // Нативный <select> вместо radix-меню на каждой карточке: при сотнях
        // лидов сотни radix-компонентов роняли производительность (лаги драга,
        // промахи дропа). Нативный select почти бесплатен и работает на тач.
        <div className="mt-1 border-t pt-1" onPointerDown={stop} onClick={stop}>
          <select
            aria-label="Переместить на этап"
            title="Переместить на этап"
            value=""
            onChange={(e) => {
              const stageId = Number(e.target.value);
              if (stageId && onMoveToStage) onMoveToStage(deal, stageId);
            }}
            className="h-6 w-full cursor-pointer rounded border bg-white px-1.5 text-[11px] font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          >
            <option value="" disabled>
              На этап…
            </option>
            {moveTargets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

// Сколько карточек на этап грузить сразу и сколько добавлять по «Показать ещё».
// Без ограничения доски с тысячами лидов тормозили при открытии (15.12.2026).
const PER_STAGE_STEP = 50;

interface ColumnProps extends DealActions {
  column: FunnelBoardColumn;
  onShowMore?: () => void;
  onDealClick?: (deal: FunnelBoardDeal) => void;
  canMove: boolean;
  stages?: FunnelStage[];
  onMoveToStage?: (deal: FunnelBoardDeal, stageId: number) => void;
}

function Column({ column, onDealClick, canMove, stages, onMoveToStage, onShowMore, ...actions }: ColumnProps) {
  const stage = column.stage;
  const droppableId = stage ? `stage-${stage.id}` : "stage-none";
  const { setNodeRef, isOver } = useDroppable({
    id: droppableId,
    disabled: !canMove || !stage,
  });

  const color = stage?.color || "#94a3b8";

  return (
    <div className="flex w-64 shrink-0 flex-col rounded-lg border bg-gray-50">
      <div
        className="sticky top-0 z-10 rounded-t-lg border-b bg-gray-50 px-3 py-2"
        style={{ borderTopColor: color, borderTopWidth: 3 }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: color }}
            />
            <span className="truncate text-sm font-semibold text-gray-900">
              {stage ? stage.name : "Без этапа"}
            </span>
          </div>
          <Badge variant="outline" className="text-xs shrink-0">
            {column.count}
          </Badge>
        </div>
        <div className="mt-1 text-xs text-gray-500">
          {formatAmount(column.total_amount)}
        </div>
      </div>
      <div
        ref={setNodeRef}
        className={cn(
          // flex-1 растягивает зону сброса на всю высоту колонки (колонки
          // выровнены по высоте — items-stretch у доски), чтобы карточку можно
          // было бросить в любую колонку на любой высоте, не таща наверх.
          "flex flex-1 flex-col gap-1.5 p-1.5 transition-colors min-h-[120px]",
          isOver && "bg-blue-50"
        )}
      >
        {column.deals.length === 0 ? (
          <div className="py-6 text-center text-xs text-gray-400">
            {stage?.is_rejection ? "Отказные лиды уходят в «Отказники»" : "Нет сделок"}
          </div>
        ) : (
          column.deals.map((deal) => (
            <DealCard
              key={`${deal.kind || "deal"}-${deal.id}`}
              deal={deal}
              onClick={onDealClick}
              disabled={!canMove}
              stages={stages}
              currentStageId={stage?.id}
              onMoveToStage={onMoveToStage}
              {...actions}
            />
          ))
        )}
        {onShowMore && column.deals.length < column.count && (
          <button
            type="button"
            onClick={onShowMore}
            className="rounded-md border border-dashed bg-white py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
          >
            Показать ещё ({column.count - column.deals.length})
          </button>
        )}
      </div>
    </div>
  );
}

interface KanbanBoardProps extends DealActions {
  funnelId: number;
  canMove?: boolean;
  onDealClick?: (deal: FunnelBoardDeal) => void;
  refreshKey?: number;
  // Фильтры доски (обратная связь заказчика 17.09.2026): режим владельца,
  // конкретный менеджер и поиск лида.
  owner?: "mine" | "own" | "new" | "all";
  ownerId?: number | null;
  branchId?: number | null;
  query?: string;
  // Канал лида (binotel/whatsapp/telegram/instagram); пусто — все.
  source?: string;
}

export function KanbanBoard({
  funnelId,
  canMove = true,
  onDealClick,
  refreshKey,
  owner,
  ownerId,
  branchId,
  query,
  source,
  ...actions
}: KanbanBoardProps) {
  const [perStage, setPerStage] = useState(PER_STAGE_STEP);
  const boardParams: FunnelBoardParams = { owner, ownerId, branchId, q: query, source, perStage };
  const cacheKey = boardCacheKey(funnelId, boardParams);
  // Держим актуальные параметры в ref: фоновые обновления (WebSocket, поллинг,
  // возврат фокуса) стартуют из колбэков, созданных на старом рендере.
  const boardParamsRef = useRef<FunnelBoardParams>(boardParams);
  boardParamsRef.current = boardParams;
  const cacheKeyRef = useRef(cacheKey);
  cacheKeyRef.current = cacheKey;
  // Инициализируем из кэша — при возврате на страницу доска рисуется мгновенно.
  const [board, setBoard] = useState<FunnelBoard | null>(
    () => (funnelId ? boardCache.get(cacheKey) ?? null : null)
  );
  const [isLoading, setIsLoading] = useState(() => !(funnelId && boardCache.has(cacheKey)));
  const [activeDeal, setActiveDeal] = useState<FunnelBoardDeal | null>(null);

  // Горизонтальный скролл воронки: у высоких колонок нижняя полоса прокрутки
  // «уезжает» вниз, и до неё приходится листать страницу. Дублируем полосу
  // сверху и держим её синхронной с доской, чтобы этапы справа были доступны
  // без прокрутки вниз (обратная связь от заказчика 10.07.2026).
  const boardRef = useRef<HTMLDivElement | null>(null);
  const topScrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollWidth, setScrollWidth] = useState(0);
  const [clientWidth, setClientWidth] = useState(0);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const measure = () => {
      setScrollWidth(el.scrollWidth);
      setClientWidth(el.clientWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [board]);

  const syncFromTop = () => {
    if (boardRef.current && topScrollRef.current) {
      boardRef.current.scrollLeft = topScrollRef.current.scrollLeft;
    }
  };
  const syncFromBoard = () => {
    if (boardRef.current && topScrollRef.current) {
      topScrollRef.current.scrollLeft = boardRef.current.scrollLeft;
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const loadBoard = async () => {
    // Доска уже на экране (например, «Показать ещё») — грузим без скелетона,
    // чтобы колонки не мигали и не сбивалась прокрутка.
    if (!board) setIsLoading(true);
    try {
      const data = await FunnelStagesAPI.getFunnelBoard(funnelId, boardParamsRef.current);
      setBoard(data);
      boardCache.set(cacheKeyRef.current, data);
    } catch (err: any) {
      console.error("Error loading funnel board:", err);
      toast.error("Ошибка при загрузке воронки");
    } finally {
      setIsLoading(false);
    }
  };

  // Тихое фоновое обновление доски — без спиннера и без тоста, чтобы не
  // мигало при поллинге/возврате фокуса. Используется для «живого» режима.
  const refreshBoard = async () => {
    if (!funnelId) return;
    try {
      const data = await FunnelStagesAPI.getFunnelBoard(funnelId, boardParamsRef.current);
      setBoard(data);
      boardCache.set(cacheKeyRef.current, data);
    } catch (err) {
      console.error("Error refreshing funnel board:", err);
    }
  };

  // Первичная загрузка. Если доска уже в кэше — показываем её мгновенно
  // (она уже в state) и лишь тихо обновляем в фоне; иначе грузим со скелетоном.
  useEffect(() => {
    if (!funnelId) return;
    if (boardCache.has(cacheKey)) {
      // Доска с ЭТИМИ фильтрами уже в кэше — показываем сразу, обновляем тихо.
      setBoard(boardCache.get(cacheKey) ?? null);
      refreshBoard();
    } else {
      loadBoard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [funnelId, cacheKey]);

  // Обновления, инициированные родителем (перенос через модалку, архивация,
  // изменения на детальной странице) — тихо, без скелетона, чтобы доска не
  // мигала и перенос ощущался моментальным.
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return; // не дублируем первичную загрузку
    }
    if (funnelId) {
      refreshBoard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  // «Живой» режим доски. Основной канал — WebSocket (см. useBoardSocket ниже):
  // когда другой менеджер двигает/архивирует карточку в этой воронке, сервер
  // шлёт сигнал, и доска перечитывается моментально. Слушатели фокуса/
  // видимости и поллинг (30с) остаются страховкой на случай обрыва сокета.
  const activeDealRef = useRef<FunnelBoardDeal | null>(null);
  activeDealRef.current = activeDeal;

  // Пока идёт перенос (запрос на сервере не завершён), НЕ перечитываем доску —
  // иначе фоновое обновление (WS-эхо/поллинг) перетрёт оптимистичную карточку
  // старым состоянием сервера, и она «отскакивает» назад.
  const isMovingRef = useRef(false);

  const maybeRefreshRef = useRef<() => void>(() => {});
  maybeRefreshRef.current = () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    if (activeDealRef.current) return; // не мешаем перетаскиванию
    if (isMovingRef.current) return; // не мешаем незавершённому переносу
    refreshBoard();
  };

  // Real-time через WebSocket: по сигналу «board_changed» перечитываем доску
  // (лёгкий дебаунс, чтобы серия переносов не вызвала шквал запросов).
  const wsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useBoardSocket(funnelId || null, () => {
    if (wsDebounceRef.current) clearTimeout(wsDebounceRef.current);
    wsDebounceRef.current = setTimeout(() => maybeRefreshRef.current(), 250);
  });

  useEffect(() => {
    if (!funnelId) return;

    const maybeRefresh = () => maybeRefreshRef.current();

    const onVisibility = () => maybeRefresh();
    const onFocus = () => maybeRefresh();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(maybeRefresh, 30000);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [funnelId]);

  const allDeals = useMemo(
    () => board?.columns.flatMap((c) => c.deals) || [],
    [board]
  );

  // Card drag ids are "deal-X" / "lead-X"; parse back to kind + numeric id.
  const parseCardId = (raw: string): { kind: "deal" | "lead"; id: number } | null => {
    const m = raw.match(/^(deal|lead)-(\d+)$/);
    if (!m) return null;
    return { kind: m[1] as "deal" | "lead", id: Number(m[2]) };
  };

  const matchCard = (d: FunnelBoardDeal, kind: string, id: number) =>
    (d.kind || "deal") === kind && d.id === id;

  const handleDragStart = (event: DragStartEvent) => {
    const parsed = parseCardId(String(event.active.id));
    const deal = parsed ? allDeals.find((d) => matchCard(d, parsed.kind, parsed.id)) || null : null;
    setActiveDeal(deal);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDeal(null);
    if (!over || !board) return;

    const parsed = parseCardId(String(active.id));
    if (!parsed) return;
    const overId = String(over.id);

    // over can be either the column droppable ("stage-X") or another card
    // ("deal-X"/"lead-X") when the card is on top of the column's droppable
    // area. In both cases we resolve the target stage.
    let targetStageId: number | null = null;
    if (overId.startsWith("stage-") && overId !== "stage-none") {
      targetStageId = Number(overId.replace("stage-", ""));
    } else {
      const overParsed = parseCardId(overId);
      if (overParsed) {
        const overColumn = board.columns.find((c) =>
          c.deals.some((d) => matchCard(d, overParsed.kind, overParsed.id))
        );
        if (overColumn?.stage) targetStageId = overColumn.stage.id;
      }
    }

    if (!targetStageId) return;
    moveCardToStage(parsed.kind, parsed.id, targetStageId);
  };

  // Единая логика перемещения карточки на этап — используется и перетаскиванием,
  // и кнопкой «На этап…» на карточке (быстрый перенос без драга). Делает
  // оптимистичное обновление, зовёт API и тихо сверяется с сервером.
  const moveCardToStage = (kind: "deal" | "lead", id: number, targetStageId: number) => {
    if (!board) return;
    const sourceColumn = board.columns.find((c) =>
      c.deals.some((d) => matchCard(d, kind, id))
    );
    const deal = sourceColumn?.deals.find((d) => matchCard(d, kind, id));
    if (!deal || !sourceColumn) return;
    if (sourceColumn.stage?.id === targetStageId) return;

    const targetColumn = board.columns.find((c) => c.stage?.id === targetStageId);
    if (!targetColumn) return;

    // Derive the status the server will assign so the optimistic card badge is correct.
    let optimisticStatus = deal.status;
    if (targetColumn.stage) {
      const s = targetColumn.stage;
      if (kind === "lead") {
        optimisticStatus = s.type === "lost" ? "cancelled" : deal.status === "new" ? "in_progress" : deal.status;
      } else if (s.type === "won") {
        optimisticStatus = "won";
      } else if (s.type === "lost") {
        optimisticStatus = "lost";
      } else if (["new", "in_progress", "negotiation", "won", "lost", "cancelled"].includes(s.code)) {
        optimisticStatus = s.code;
      } else {
        optimisticStatus = "in_progress";
      }
    }

    // Optimistic move
    const previousBoard = board;
    const optimisticDeal: FunnelBoardDeal = { ...deal, stage_id: targetStageId, status: optimisticStatus };
    const newColumns = board.columns.map((col) => {
      if (col === sourceColumn) {
        // Колонка может быть показана не целиком (per_stage) — счётчик и сумму
        // правим на одну карточку, а не пересчитываем по видимым.
        const deals = col.deals.filter((d) => !matchCard(d, kind, id));
        return { ...col, deals, count: Math.max(0, col.count - 1), total_amount: col.total_amount - Number(deal.amount || 0) };
      }
      if (col === targetColumn) {
        const deals = [optimisticDeal, ...col.deals];
        return { ...col, deals, count: col.count + 1, total_amount: col.total_amount + Number(deal.amount || 0) };
      }
      return col;
    });
    setBoard({ ...board, columns: newColumns });
    isMovingRef.current = true;

    const moveRequest =
      kind === "lead"
        ? move_lead_stage({ stage_id: targetStageId }, { id })
        : move_deal_stage({ stage_id: targetStageId }, { id });

    moveRequest
      .then(async () => {
        toast.success(kind === "lead" ? "Лид перемещён" : "Сделка перемещена");
        // Тихо сверяем состояние с сервером; оптимистичная карточка уже на месте.
        await refreshBoard();
      })
      .catch((err: any) => {
        console.error("Error moving card:", err);
        toast.error(err?.response?.data?.message || err?.message || "Ошибка при перемещении");
        setBoard(previousBoard);
      })
      .finally(() => {
        isMovingRef.current = false;
      });
  };

  if (isLoading && !board) {
    return (
      <div className="flex gap-3 overflow-x-auto pb-2">
        {[...Array(4)].map((_, i) => (
          <Skeleton key={i} className="h-96 w-64 shrink-0 rounded-lg" />
        ))}
      </div>
    );
  }

  if (!board || board.columns.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-gray-500">
        <RefreshCw className="h-6 w-6" />
        <p>Для этой воронки не настроены этапы</p>
      </div>
    );
  }

  const boardStages = board.columns
    .map((c) => c.stage)
    .filter((s): s is FunnelStage => !!s);

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      {/* Дублирующая полоса прокрутки сверху — видна только когда доска шире экрана */}
      {scrollWidth > clientWidth + 1 && (
        <div
          ref={topScrollRef}
          onScroll={syncFromTop}
          className="sticky top-0 z-20 mb-1 overflow-x-auto"
          aria-hidden="true"
        >
          <div style={{ width: scrollWidth, height: 1 }} />
        </div>
      )}
      <div
        ref={boardRef}
        onScroll={syncFromBoard}
        className="flex items-stretch gap-3 overflow-auto pb-2 max-h-[75vh]"
      >
        {board.columns.map((column) => (
          <Column
            key={column.stage?.id ?? "none"}
            column={column}
            onDealClick={onDealClick}
            canMove={canMove}
            stages={boardStages}
            onMoveToStage={(deal, stageId) =>
              moveCardToStage(deal.kind === "lead" ? "lead" : "deal", deal.id, stageId)
            }
            onShowMore={() => setPerStage((n) => n + PER_STAGE_STEP * 2)}
            {...actions}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null} modifiers={[snapCenterToCursor]}>
        {activeDeal ? <DealCard deal={activeDeal} overlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}
