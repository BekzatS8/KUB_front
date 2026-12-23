"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft, Phone, PhoneIncoming, PhoneOutgoing,
  User, FileText, Activity, PlayCircle, PhoneCall, MessageCircle, UserPlus, Hand,
  ClipboardList, History, Undo2, Merge, CalendarPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/use-toast";
import * as leadsApi from "@/src/api/leads.api";
import { getLeadCalls, initiateCall } from "@/src/api/telephony.api";
import type { TelephonyCall } from "@/src/models/telephony.model";
import { AssignLeadDialog } from "@/components/leads/assign-lead-dialog";
import { LeadBriefSection, BriefSummaryRows } from "@/components/leads/lead-brief-section";
import { LeadHistorySection } from "@/components/leads/lead-history-section";
import { ReturnLeadDialog } from "@/components/leads/return-lead-dialog";
import { MergeLeadDialog } from "@/components/leads/merge-lead-dialog";
import { LeadFunnelBlock } from "@/components/leads/lead-funnel-block";
import { useMe } from "@/lib/use-role-code";

// Full lead type as returned by backend
interface Lead {
  id: number;
  title: string;
  description: string;
  phone?: string;
  source?: string;
  messenger_transport?: string;
  messenger_chat_id?: string;
  // Все переписки лида: после объединения лидов их несколько (WhatsApp и Instagram).
  messenger_chats?: { transport: string; chat_id: string }[];
  status: string;
  created_at?: string;
  owner_id: number;
  // Имя ответственного и признак «ничей» (нет ответственного, он уволен или
  // лид припаркован на админе) — такой лид может взять себе любой сотрудник.
  owner_name?: string;
  unassigned?: boolean;
  branch_id?: number;
  branch_name?: string;
  funnel_id?: number;
  stage_id?: number;
  funnel_name?: string;
  stage_name?: string;
  is_archived?: boolean;
  // Краткая информация и передача в продажи (ТЗ «доработки CRM КУБ», п.3.1)
  brief_full_name?: string;
  brief_country?: string;
  brief_visa_type?: string;
  brief_city?: string;
  brief_age?: string;
  brief_comment?: string;
  handed_to_sales_at?: string;
  handed_to_sales_by_name?: string;
  // Только просмотр (оператору — после передачи в продажи)
  read_only?: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  new: "Новый",
  in_progress: "В работе",
  confirmed: "Подтверждён",
  converted: "Конвертирован",
  cancelled: "Отменён",
};

const STATUS_COLORS: Record<string, string> = {
  new: "bg-blue-100 text-blue-700",
  in_progress: "bg-amber-100 text-amber-700",
  confirmed: "bg-emerald-100 text-emerald-700",
  converted: "bg-purple-100 text-purple-700",
  cancelled: "bg-slate-100 text-slate-600",
};

const SOURCE_LABELS: Record<string, string> = {
  binotel: "Binotel (звонок)",
  manual: "Вручную",
  website: "Сайт",
  referral: "Реферал",
};

function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("ru-KZ", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatDuration(seconds?: number): string {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// ─── Call status helpers ─────────────────────────────────────────────────────

const CALL_STATUS_LABELS: Record<string, string> = {
  incoming: "Входящий",
  outgoing: "Исходящий",
  missed: "Пропущен",
  answered: "Отвечен",
  completed: "Завершён",
  failed: "Ошибка",
  unknown: "Неизвестно",
};

const CALL_STATUS_COLORS: Record<string, string> = {
  answered: "bg-emerald-100 text-emerald-700",
  completed: "bg-emerald-100 text-emerald-700",
  missed: "bg-rose-100 text-rose-700",
  failed: "bg-rose-100 text-rose-700",
};

// ─── Calls section ───────────────────────────────────────────────────────────

function CallsSection({ leadId }: { leadId: number }) {
  const [calls, setCalls] = useState<TelephonyCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await getLeadCalls(leadId, 50);
        setCalls(res.items || []);
      } catch (err: any) {
        setError(err.message || "Не удалось загрузить звонки");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [leadId]);

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="p-3">
            <div className="flex items-center gap-3">
              <Skeleton className="w-4 h-4 rounded-full" />
              <div className="flex-1 space-y-1">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64" />
              </div>
            </div>
          </Card>
        ))}
      </div>
    );
  }

  if (error) return <p className="text-sm text-destructive text-center py-8">{error}</p>;

  if (calls.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <Phone className="w-10 h-10 mx-auto mb-3 opacity-40" />
        <p className="text-sm">Нет звонков по этому лиду</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {calls.map((call) => (
        <Card key={call.id} className="p-3">
          <div className="flex items-center gap-3">
            {call.direction === "inbound" ? (
              <PhoneIncoming className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <PhoneOutgoing className="w-4 h-4 text-blue-500 shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium font-mono">
                  {call.phone || call.normalized_phone || "Неизвестный"}
                </span>
                <span
                  className={`text-xs px-1.5 py-0.5 rounded ${
                    CALL_STATUS_COLORS[call.status] ?? "bg-slate-100 text-slate-600"
                  }`}
                >
                  {CALL_STATUS_LABELS[call.status] ?? call.status}
                </span>
              </div>
              <div className="text-xs text-muted-foreground flex gap-3 mt-0.5">
                <span>{formatDateTime(call.started_at)}</span>
                {call.duration_seconds != null && (
                  <span>{formatDuration(call.duration_seconds)}</span>
                )}
                {call.manager_name && <span>{call.manager_name}</span>}
              </div>
            </div>
            {call.recording_url && (
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" asChild>
                <a href={call.recording_url} target="_blank" rel="noopener noreferrer">
                  <PlayCircle className="w-4 h-4" />
                </a>
              </Button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

// ─── Overview section ─────────────────────────────────────────────────────────

// Иконка мессенджера под тип источника: у WhatsApp / Instagram / Telegram —
// своя фирменная иконка и цвет; для прочих — универсальная (зелёный чат).
const MESSENGER_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  telegram: "Telegram",
  tgapi: "Telegram",
};

function MessengerIcon({ source, className = "w-3.5 h-3.5" }: { source?: string; className?: string }) {
  const s = (source || "").toLowerCase();
  if (s.includes("whatsapp")) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={`${className} text-[#25D366]`} aria-hidden="true">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.885-9.885 9.885M20.52 3.449C18.24 1.245 15.24 0 12.045 0 5.463 0 .103 5.36.1 11.945c0 2.096.546 4.142 1.588 5.945L0 24l6.335-1.652a11.882 11.882 0 005.71 1.454h.006c6.585 0 11.946-5.36 11.949-11.945a11.9 11.9 0 00-3.48-8.418z" />
      </svg>
    );
  }
  if (s.includes("telegram")) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={`${className} text-[#229ED9]`} aria-hidden="true">
        <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
      </svg>
    );
  }
  if (s.includes("instagram")) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={`${className} text-[#E4405F]`} aria-hidden="true">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
      </svg>
    );
  }
  return <MessageCircle className={`${className} text-green-600`} />;
}

function OverviewSection({
  lead,
  onCall,
  calling,
  canCall,
  onChanged,
  showFunnel,
  canMoveBetweenDepartments,
}: {
  lead: Lead;
  onCall: () => void;
  calling: boolean;
  canCall: boolean;
  onChanged: () => void;
  showFunnel: boolean;
  canMoveBetweenDepartments: boolean;
}) {
  // Переписки лида: кнопка по телефону открывает WhatsApp, остальные
  // переписки (Instagram, Telegram, второй номер) — отдельными кнопками.
  const phoneDigits = (lead.phone || "").replace(/\D/g, "");
  const allChats = lead.messenger_chats?.length
    ? lead.messenger_chats
    : lead.messenger_chat_id
      ? [{ transport: lead.messenger_transport || lead.source || "whatsapp", chat_id: lead.messenger_chat_id }]
      : [];
  const phoneTransport =
    allChats.some((c) => c.transport === "whatsapp") || lead.source === "instagram" || lead.source === "telegram" || !lead.source
      ? "whatsapp"
      : lead.source;
  const otherChats = allChats.filter(
    (c) =>
      !(
        phoneDigits.length >= 10 &&
        c.transport === "whatsapp" &&
        c.chat_id.replace(/\D/g, "").slice(-10) === phoneDigits.slice(-10)
      ),
  );

  return (
    <div className="space-y-4">
      {/* Title + status */}
      <Card className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold">{lead.title}</h2>
            {lead.description && (
              <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">
                {lead.description}
              </p>
            )}
          </div>
          <Badge
            className={`shrink-0 ${STATUS_COLORS[lead.status] ?? "bg-slate-100 text-slate-600"}`}
          >
            {STATUS_LABELS[lead.status] ?? lead.status}
          </Badge>
        </div>
      </Card>

      {/* Details */}
      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <Activity className="w-4 h-4 text-muted-foreground" /> Информация
        </h3>
        <div className="space-y-2">
          {lead.phone && (
            <div className="flex items-center justify-between">
              <div className="flex flex-col sm:grid sm:grid-cols-[140px_1fr] gap-1 sm:gap-2 py-1 flex-1">
                <span className="text-sm text-muted-foreground">Телефон</span>
                <span className="text-sm font-medium font-mono">{lead.phone}</span>
              </div>
              <div className="flex items-center gap-2">
                {/* Открыть переписку с лидом сразу в нашем мессенджере (Wazzup),
                    без ручного поиска (обратная связь заказчика 21.07.2026). */}
                <a
                  href={`/whatsapp?transport=${phoneTransport}&phone=${phoneDigits}`}
                  className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-sm text-foreground hover:bg-muted"
                  title="Открыть переписку в мессенджере"
                >
                  <MessengerIcon source={phoneTransport} />
                  Открыть в мессенджере
                </a>
                {canCall && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1"
                    onClick={onCall}
                    disabled={calling}
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    {calling ? "Звонок…" : "Позвонить"}
                  </Button>
                )}
              </div>
            </div>
          )}
          {/* Лиды из Telegram/Instagram приходят без телефона — переписку
              открываем по external_chat_id, так же как WhatsApp по номеру
              (обратная связь заказчика 23.07.2026). */}
          {/* После объединения лидов (WhatsApp + Instagram) — кнопка на каждую
              переписку (замечание заказчика 20.11.2026). */}
          {otherChats.length > 0 && (
            <div className="flex items-center justify-between gap-2 py-1">
              <span className="text-sm text-muted-foreground">Переписка</span>
              <div className="flex flex-wrap justify-end gap-2">
                {otherChats.map((c) => (
                  <a
                    key={`${c.transport}:${c.chat_id}`}
                    href={`/whatsapp?transport=${c.transport || lead.source || "whatsapp"}&chat_id=${encodeURIComponent(c.chat_id)}`}
                    className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-sm text-foreground hover:bg-muted"
                    title="Открыть переписку в мессенджере"
                  >
                    <MessengerIcon source={c.transport || lead.source} />
                    {otherChats.length > 1 || lead.phone ? MESSENGER_LABELS[c.transport] ?? "Открыть в мессенджере" : "Открыть в мессенджере"}
                  </a>
                ))}
              </div>
            </div>
          )}
          {lead.source && (
            <div className="flex flex-col sm:grid sm:grid-cols-[140px_1fr] gap-1 sm:gap-2 py-1">
              <span className="text-sm text-muted-foreground">Источник</span>
              <span className="text-sm font-medium">
                {SOURCE_LABELS[lead.source] ?? lead.source}
              </span>
            </div>
          )}
          {lead.branch_name && (
            <div className="flex flex-col sm:grid sm:grid-cols-[140px_1fr] gap-1 sm:gap-2 py-1">
              <span className="text-sm text-muted-foreground">Филиал</span>
              <span className="text-sm font-medium">{lead.branch_name}</span>
            </div>
          )}
          <div className="flex flex-col sm:grid sm:grid-cols-[140px_1fr] gap-1 sm:gap-2 py-1">
            <span className="text-sm text-muted-foreground">Создан</span>
            <span className="text-sm font-medium">{formatDateTime(lead.created_at)}</span>
          </div>
          <LeadOwnerRow lead={lead} onChanged={onChanged} />
          {/* Заполненная «Краткая информация» (п.3.1) */}
          <BriefSummaryRows lead={lead} />
        </div>
      </Card>

      {/* Блок «Воронка» (п.3.4): текущая воронка и этап, перевод между
          этапами своей воронки; перенос в воронку другого отдела — только
          руководство и админ. У оператора воронок нет. */}
      {showFunnel && (
        <LeadFunnelBlock lead={lead} canMoveBetweenDepartments={canMoveBetweenDepartments} onMoved={onChanged} />
      )}
    </div>
  );
}

// LeadOwnerRow — ответственный за лид. «Взять себе» — любому, кто работает с
// лидами, пока лид ничей; «Назначить» — админу и руководству (передать лид
// другому сотруднику); «Передать» — ответственному за свой лид (замечание
// 03.12.2026).
function LeadOwnerRow({ lead, onChanged }: { lead: Lead; onChanged: () => void }) {
  const { toast } = useToast();
  const router = useRouter();
  const [assignOpen, setAssignOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [taking, setTaking] = useState(false);
  const { id: myId, roleCode } = useMe();
  const canAssign = ["system_admin", "management"].includes(roleCode);
  const worksWithLeads = ["system_admin", "management", "sales", "visa", "partner", "operator"].includes(roleCode);
  const isMine = !!myId && lead.owner_id === myId;
  const canTake = worksWithLeads && !isMine && !!lead.unassigned && !lead.is_archived && !lead.read_only;
  const canTransfer = canAssign || (worksWithLeads && isMine && !lead.unassigned && !lead.read_only);
  // «Вернуть лид» (п.3.2): ответственный сам, руководство и админ — пока у
  // лида есть ответственный. Причина обязательна.
  const hasOwner = !!lead.owner_id && !lead.unassigned;
  const canReturn = hasOwner && !lead.is_archived && !lead.read_only && (isMine || canAssign);

  const take = async () => {
    setTaking(true);
    try {
      await leadsApi.take_lead(lead.id);
      toast({ title: "Лид ваш", description: "Вы назначены ответственным" });
      onChanged();
    } catch (err: any) {
      toast({
        title: "Не удалось взять лид",
        description: err?.response?.data?.message ?? err?.message ?? "Ошибка",
        variant: "destructive",
      });
      onChanged();
    } finally {
      setTaking(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 py-1 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-1 flex-col sm:grid sm:grid-cols-[140px_1fr] gap-1 sm:gap-2">
        <span className="text-sm text-muted-foreground">Ответственный</span>
        {lead.owner_id && lead.owner_name && !lead.unassigned ? (
          <span className="text-sm font-medium">
            {lead.owner_name}
            {isMine && <span className="ml-1 text-xs text-muted-foreground">(вы)</span>}
          </span>
        ) : (
          <span className="text-sm font-medium text-amber-600">
            Не назначен
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {canTake && (
          <Button size="sm" className="h-7 gap-1" onClick={take} disabled={taking}>
            <Hand className="w-3.5 h-3.5" />
            {taking ? "Берём…" : "Взять себе"}
          </Button>
        )}
        {canTransfer && !lead.is_archived && (
          <Button size="sm" variant="outline" className="h-7 gap-1" onClick={() => setAssignOpen(true)}>
            <UserPlus className="w-3.5 h-3.5" />
            {lead.unassigned ? "Назначить" : canAssign ? "Передать" : "Передать лид"}
          </Button>
        )}
        {canReturn && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1"
            onClick={() => setReturnOpen(true)}
            title="Снять ответственного и вернуть лид в общую очередь"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Вернуть лид
          </Button>
        )}
      </div>
      {canReturn && (
        <ReturnLeadDialog
          leadId={lead.id}
          open={returnOpen}
          onClose={() => setReturnOpen(false)}
          onReturned={onChanged}
        />
      )}
      {canTransfer && (
        <AssignLeadDialog
          leadId={lead.id}
          leadTitle={lead.title}
          currentOwnerId={lead.unassigned ? undefined : lead.owner_id}
          open={assignOpen}
          onClose={() => setAssignOpen(false)}
          // Передав свой лид, сотрудник может перестать его видеть — уводим к
          // воронке (список лидов — только админу и руководству, 22.12.2026).
          onAssigned={canAssign ? onChanged : () => router.push("/leads")}
        />
      )}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

type SectionKey = "overview" | "calls" | "brief" | "history";

// «Краткая информация» — под «Обзор» и «Звонки» (ТЗ «доработки CRM КУБ», п.3.1).
const NAV_ITEMS: { key: SectionKey; label: string; icon: React.ReactNode }[] = [
  { key: "overview", label: "Обзор", icon: <FileText className="w-4 h-4" /> },
  { key: "calls", label: "Звонки", icon: <Phone className="w-4 h-4" /> },
  { key: "brief", label: "Краткая информация", icon: <ClipboardList className="w-4 h-4" /> },
  { key: "history", label: "История", icon: <History className="w-4 h-4" /> },
];

const SECTION_TITLES: Record<SectionKey, string> = {
  overview: "Обзор",
  calls: "Звонки",
  brief: "Краткая информация",
  history: "История изменений",
};

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();

  const [lead, setLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<SectionKey>("overview");
  const [calling, setCalling] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const { roleCode } = useMe();
  const isOperator = roleCode === "operator";
  const isElevated = roleCode === "system_admin" || roleCode === "management";

  const reloadLead = useCallback(() => {
    if (!id) return;
    setHistoryKey((k) => k + 1);
    leadsApi
      .get_lead(undefined, { id })
      .then((data) => setLead(data))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    leadsApi
      .get_lead(undefined, { id })
      .then((data) => setLead(data))
      .catch((err: any) => {
        // Лид объединён с другим — открываем основной (старые ссылки из
        // мессенджера и уведомлений, замечание 20.11.2026).
        const target = Number(err?.response?.data?.details?.merged_into_id);
        if (target > 0) {
          router.replace(`/leads/${target}`);
          return;
        }
        setLead(null);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const handleCall = useCallback(async () => {
    if (!lead?.phone) return;
    setCalling(true);
    try {
      await initiateCall(lead.phone);
      toast({ title: "Звонок инициирован", description: `Набираем ${lead.phone}` });
    } catch (err: any) {
      toast({
        title: "Ошибка звонка",
        description: err?.response?.data?.error ?? err?.message ?? "Неизвестная ошибка",
        variant: "destructive",
      });
    } finally {
      setCalling(false);
    }
  }, [lead?.phone, toast]);

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="p-6 text-center text-muted-foreground">
        <p className="mb-4">Лид не найден</p>
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Назад
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4 max-w-5xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold truncate">{lead.title}</h1>
          <p className="text-sm text-muted-foreground">Лид #{lead.id}</p>
        </div>
        {lead.is_archived && (
          <Badge variant="outline" className="text-slate-500">Архив</Badge>
        )}
        {/* Встреча с клиентом в календаре (п.6) */}
        {!lead.is_archived && !lead.read_only && roleCode !== "quality_control" && (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => router.push(`/calendar?lead_id=${lead.id}&new=1`)}>
            <CalendarPlus className="h-4 w-4" />
            Назначить встречу
          </Button>
        )}
        {/* «Объединить лиды» (п.3.3): лид Instagram с лидом WhatsApp/Telegram и наоборот */}
        {!lead.is_archived && !lead.read_only && roleCode !== "quality_control" && (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setMergeOpen(true)}>
            <Merge className="h-4 w-4" />
            Объединить лиды
          </Button>
        )}
      </div>
      <MergeLeadDialog
        lead={lead}
        open={mergeOpen}
        onClose={() => setMergeOpen(false)}
        onMerged={reloadLead}
      />

      <div className="flex gap-6">
        {/* Sidebar nav */}
        <div className="w-52 shrink-0">
          <Card className="p-3">
            <div className="flex items-center gap-2 mb-3 px-1">
              <User className="w-5 h-5 text-muted-foreground" />
              <span className="text-sm font-medium truncate">#{lead.id}</span>
            </div>
            <Badge
              className={`w-full justify-center mb-3 ${STATUS_COLORS[lead.status] ?? "bg-slate-100 text-slate-600"}`}
            >
              {STATUS_LABELS[lead.status] ?? lead.status}
            </Badge>
            {lead.phone && (
              <p className="text-xs text-muted-foreground truncate px-1 mb-2 font-mono">
                {lead.phone}
              </p>
            )}
            <Separator className="my-2" />
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.key}
                  onClick={() => setActiveSection(item.key)}
                  className={`flex items-center gap-2 px-3 py-2 text-left text-sm rounded-md transition-colors ${
                    activeSection === item.key
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>
          </Card>
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-semibold mb-4">{SECTION_TITLES[activeSection]}</h2>

          {activeSection === "overview" && (
            <OverviewSection
              lead={lead}
              onCall={handleCall}
              calling={calling}
              canCall={!!lead.phone}
              onChanged={reloadLead}
              showFunnel={!isOperator}
              canMoveBetweenDepartments={isElevated}
            />
          )}
          {activeSection === "calls" && <CallsSection leadId={lead.id} />}
          {activeSection === "brief" && (
            <LeadBriefSection lead={lead} canHandToSales={isOperator || isElevated} onChanged={reloadLead} />
          )}
          {activeSection === "history" && <LeadHistorySection leadId={lead.id} reloadKey={historyKey} />}
        </div>
      </div>
    </div>
  );
}
