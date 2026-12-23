"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight, ArrowUpRight, BarChart3, Building2, CheckCircle2, Download, FileSignature, Filter, Globe2,
  Loader2, Minus, Phone, PhoneMissed, RefreshCw, RotateCcw, Search, Target, TrendingUp, Trophy, UserPlus, Users, Wallet,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import { DateInput } from "@/components/ui/date-input";
import { cn } from "@/lib/utils";
import {
  type AnalyticsKPI, type AnalyticsOptions, type AnalyticsReport, type AnalyticsRow,
  get_analytics, get_analytics_options,
} from "@/src/api/analytics.api";

// Раздел «Аналитика» (04.12.2026): лиды, сделки, выручка, звонки, задачи —
// за выбранный период, по филиалам, сотрудникам, воронкам и источникам,
// со сравнением с прошлым периодом той же длины.

// Цвета серий — проверенная на дальтонизм палитра, порядок фиксированный.
const C = {
  leads: "#257de0",   // синий
  deals: "#f47230",   // оранжевый
  won: "#00b894",     // бирюзовый
  calls: "#6a4ce2",   // фиолетовый
  grid: "rgb(var(--k-border-slate-200))",
  axis: "rgb(var(--k-text-slate-400))",
};

// ── форматирование ──────────────────────────────────────────────────────
const nf = new Intl.NumberFormat("ru-RU");
// 1 лид, 2 лида, 5 лидов
function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100, b = a % 10
  if (a > 10 && a < 20) return many
  if (b === 1) return one
  if (b >= 2 && b <= 4) return few
  return many
}

const num = (n: number) => nf.format(Math.round(n || 0));
const money = (n: number) => `${nf.format(Math.round(n || 0))} ₸`;
function moneyShort(n: number): string {
  const a = Math.abs(n);
  // неразрывные пробелы: «2 млн ₸» не разъезжается на две строки
  if (a >= 1e9) return `${(n / 1e9).toFixed(1).replace(".0", "")} млрд ₸`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(1).replace(".0", "")} млн ₸`;
  if (a >= 1e3) return `${Math.round(n / 1e3)} тыс ₸`;
  return `${Math.round(n)} ₸`;
}
const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
const pctText = (v: number) => `${v.toFixed(v >= 10 || v === 0 ? 0 : 1)}%`;
function duration(sec: number): string {
  if (!sec) return "0 мин";
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h > 0 ? `${h} ч ${m} мин` : `${m} мин`;
}
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ru = (s: string) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };
const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
function bucketLabel(date: string, group: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (group === "month") return `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`;
  return `${pad(d)}.${pad(m)}`;
}

const SOURCE_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp", instagram: "Instagram", telegram: "Telegram", binotel: "Звонки",
  manual: "Вручную", website: "Сайт", tiktok: "TikTok", wazzup: "Мессенджер", unknown: "Не указан",
};
const sourceLabel = (s: string) => SOURCE_LABELS[s] ?? s;

// ── периоды ─────────────────────────────────────────────────────────────
type PresetId = "today" | "7d" | "30d" | "month" | "prev_month" | "quarter" | "year" | "custom";
const PRESETS: { id: PresetId; label: string }[] = [
  { id: "today", label: "Сегодня" },
  { id: "7d", label: "7 дней" },
  { id: "30d", label: "30 дней" },
  { id: "month", label: "Этот месяц" },
  { id: "prev_month", label: "Прошлый месяц" },
  { id: "quarter", label: "Квартал" },
  { id: "year", label: "Год" },
  { id: "custom", label: "Свой период" },
];
function presetRange(id: PresetId): { from: string; to: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const back = (days: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
  switch (id) {
    case "today": return { from: iso(today), to: iso(today) };
    case "7d": return { from: iso(back(6)), to: iso(today) };
    case "30d": return { from: iso(back(29)), to: iso(today) };
    case "prev_month": {
      const f = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const t = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: iso(f), to: iso(t) };
    }
    case "quarter": {
      const q = Math.floor(today.getMonth() / 3) * 3;
      return { from: iso(new Date(today.getFullYear(), q, 1)), to: iso(today) };
    }
    case "year": return { from: iso(new Date(today.getFullYear(), 0, 1)), to: iso(today) };
    default: return { from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today) };
  }
}

// ── мелкие компоненты ───────────────────────────────────────────────────

function Delta({ cur, prev, invert = false }: { cur: number; prev: number; invert?: boolean }) {
  if (!prev && !cur) return <span className="text-xs text-slate-400">—</span>;
  if (!prev) return <span className="text-xs font-medium text-slate-500">новое</span>;
  const d = ((cur - prev) / prev) * 100;
  const flat = Math.abs(d) < 0.5;
  const good = invert ? d < 0 : d > 0;
  const Icon = flat ? Minus : d > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-semibold",
      flat ? "text-slate-500" : good ? "text-emerald-600" : "text-red-600")}>
      <Icon className="h-3.5 w-3.5" />{flat ? "0%" : `${Math.abs(d) >= 100 ? Math.round(Math.abs(d)) : Math.abs(d).toFixed(1).replace(".0", "")}%`}
    </span>
  );
}

function Kpi({ icon: Icon, title, value, sub, cur, prev, invert, tone = "blue" }: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  value: string;
  sub?: React.ReactNode;
  cur?: number;
  prev?: number;
  invert?: boolean;
  tone?: "blue" | "emerald" | "amber" | "violet" | "rose" | "slate";
}) {
  const tones: Record<string, string> = {
    blue: "bg-blue-50 text-blue-600", emerald: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600",
    violet: "bg-violet-50 text-violet-600", rose: "bg-rose-50 text-rose-600", slate: "bg-slate-100 text-slate-600",
  };
  return (
    <Card className="flex flex-col gap-2 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{title}</span>
        <span className={cn("rounded-lg p-1.5", tones[tone])}><Icon className="h-4 w-4" /></span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-xl font-bold tracking-tight whitespace-nowrap text-slate-900 tabular-nums sm:text-2xl">{value}</span>
        {cur !== undefined && prev !== undefined && <Delta cur={cur} prev={prev} invert={invert} />}
      </div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </Card>
  );
}

function Section({ title, hint, icon: Icon, actions, children, className }: {
  title: string; hint?: string; icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <Card className={cn("p-4 sm:p-5", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            {Icon && <Icon className="h-4 w-4 text-slate-400" />}{title}
          </h2>
          {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
        </div>
        {actions}
      </div>
      {children}
    </Card>
  );
}

function Empty({ text = "Нет данных за выбранный период" }: { text?: string }) {
  return <p className="py-8 text-center text-sm text-slate-400">{text}</p>;
}

function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />{i.label}
        </span>
      ))}
    </div>
  );
}

// Подсказка графика: значения — цветом текста, цвет серии — маркером.
function ChartTip({ active, payload, label, group, format }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-slate-800">{group === "week" ? `Неделя с ${label}` : label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-semibold text-slate-900 tabular-nums">{format ? format(p.value) : num(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

// Горизонтальная полоска доли (в строках таблиц и списков).
function ShareBar({ value, max, color = C.leads }: { value: number; max: number; color?: string }) {
  const w = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full" style={{ width: `${w}%`, background: color }} />
    </div>
  );
}

// ── таблица по сотрудникам / филиалам ───────────────────────────────────

type ColKey = keyof AnalyticsRow | "conv" | "win_rate" | "avg_check" | "answer_rate";
interface Col { key: ColKey; label: string; hint?: string; value: (r: AnalyticsRow) => number; render: (r: AnalyticsRow) => React.ReactNode }

const conv = (r: AnalyticsRow) => pct(r.leads_converted, r.leads);
const winRate = (r: AnalyticsRow) => pct(r.deals_won, r.deals);
const avgCheck = (r: AnalyticsRow) => (r.deals_won > 0 ? r.won_amount / r.deals_won : 0);
const answerRate = (r: AnalyticsRow) => pct(r.calls_answered, r.calls);

function buildCols(withHanded: boolean, callsOn: boolean): Col[] {
  const cols: Col[] = [
    { key: "leads", label: "Лиды", hint: "Лидов создано за период", value: (r) => r.leads, render: (r) => num(r.leads) },
    { key: "conv", label: "Конв.", hint: "Доля лидов, дошедших до сделки", value: conv, render: (r) => (r.leads ? pctText(conv(r)) : "—") },
    { key: "deals", label: "Сделки", value: (r) => r.deals, render: (r) => num(r.deals) },
    { key: "deals_won", label: "Выиграно", value: (r) => r.deals_won, render: (r) => num(r.deals_won) },
    { key: "win_rate", label: "% побед", hint: "Доля выигранных сделок", value: winRate, render: (r) => (r.deals ? pctText(winRate(r)) : "—") },
    { key: "won_amount", label: "Выручка", hint: "Сумма выигранных сделок", value: (r) => r.won_amount, render: (r) => <span className="font-semibold text-slate-900">{moneyShort(r.won_amount)}</span> },
    { key: "avg_check", label: "Ср. чек", value: avgCheck, render: (r) => (r.deals_won ? moneyShort(avgCheck(r)) : "—") },
  ];
  if (withHanded) cols.splice(2, 0, { key: "leads_handed", label: "Передано", hint: "Передал лидов из колл-центра в продажи", value: (r) => r.leads_handed, render: (r) => num(r.leads_handed) });
  if (callsOn) {
    cols.push(
      { key: "calls", label: "Звонки", value: (r) => r.calls, render: (r) => num(r.calls) },
      { key: "answer_rate", label: "Отвечено", hint: "Доля звонков с разговором", value: answerRate, render: (r) => (r.calls ? pctText(answerRate(r)) : "—") },
      { key: "calls_missed", label: "Пропущ.", hint: "Пропущенные входящие", value: (r) => r.calls_missed, render: (r) => (r.calls_missed ? <span className="text-red-600">{num(r.calls_missed)}</span> : "0") },
      { key: "call_seconds", label: "Разговоры", value: (r) => r.call_seconds, render: (r) => duration(r.call_seconds) },
      { key: "tasks_done", label: "Задачи ✓", hint: "Задач выполнено (из созданных за период)", value: (r) => r.tasks_done, render: (r) => num(r.tasks_done) },
      { key: "tasks_overdue", label: "Просроч.", hint: "Задачи не выполнены, срок прошёл", value: (r) => r.tasks_overdue, render: (r) => (r.tasks_overdue ? <span className="text-red-600">{num(r.tasks_overdue)}</span> : "0") },
    );
  }
  return cols;
}

function exportCsv(name: string, rows: AnalyticsRow[], cols: Col[], firstCol: string, extra?: (r: AnalyticsRow) => string[]) {
  const head = [firstCol, ...(extra ? ["Роль", "Филиал"] : []), ...cols.map((c) => c.label)];
  const lines = rows.map((r) => [r.name, ...(extra ? extra(r) : []), ...cols.map((c) => {
    const v = c.value(r);
    return ["conv", "win_rate", "answer_rate"].includes(c.key as string) ? v.toFixed(1) : String(Math.round(v));
  })]);
  const csv = [head, ...lines].map((l) => l.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function RowsTable({ rows, cols, firstCol, showMeta, search, onPick }: {
  rows: AnalyticsRow[]; cols: Col[]; firstCol: string; showMeta?: boolean; search?: string; onPick?: (r: AnalyticsRow) => void;
}) {
  const [sort, setSort] = useState<{ key: ColKey; dir: 1 | -1 }>({ key: "won_amount", dir: -1 });
  const shown = useMemo(() => {
    const q = (search ?? "").trim().toLowerCase();
    const col = cols.find((c) => c.key === sort.key) ?? cols[0];
    return rows
      .filter((r) => !q || r.name.toLowerCase().includes(q) || (r.branch ?? "").toLowerCase().includes(q))
      .sort((a, b) => {
        if ((a.id === 0) !== (b.id === 0)) return a.id === 0 ? 1 : -1;
        return (col.value(a) - col.value(b)) * sort.dir || a.name.localeCompare(b.name, "ru");
      });
  }, [rows, cols, sort, search]);
  const maxWon = Math.max(0, ...rows.map((r) => r.won_amount));
  const total = useMemo(() => rows.reduce((acc, r) => {
    (Object.keys(r) as (keyof AnalyticsRow)[]).forEach((k) => { if (typeof r[k] === "number" && k !== "id") (acc as any)[k] = ((acc as any)[k] || 0) + (r[k] as number); });
    return acc;
  }, { id: -1, name: "Итого" } as AnalyticsRow), [rows]);

  if (rows.length === 0) return <Empty />;
  return (
    <div className="custom-scrollbar -mx-4 overflow-x-auto sm:-mx-5">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
            <th className="sticky left-0 z-10 bg-white px-4 py-2 font-medium sm:px-5">{firstCol}</th>
            {cols.map((c) => (
              <th key={c.key} title={c.hint} className="px-2 py-2 text-right font-medium whitespace-nowrap">
                <button
                  className={cn("inline-flex items-center gap-0.5 hover:text-slate-900", sort.key === c.key && "text-blue-600")}
                  onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? (s.dir === 1 ? -1 : 1) : -1 }))}
                >
                  {c.label}{sort.key === c.key && (sort.dir === -1 ? " ↓" : " ↑")}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((r, i) => (
            <tr
              key={r.id}
              className={cn("border-b border-slate-50 hover:bg-slate-50/80", onPick && r.id > 0 && "cursor-pointer")}
              onClick={() => onPick && r.id > 0 && onPick(r)}
              title={onPick && r.id > 0 ? "Показать аналитику только по этой строке" : undefined}
            >
              <td className="sticky left-0 z-10 bg-white px-4 py-2 sm:px-5">
                <div className="flex min-w-[180px] items-center gap-2">
                  <span className={cn("w-5 shrink-0 text-center text-xs font-semibold",
                    sort.key === "won_amount" && sort.dir === -1 && i < 3 && r.won_amount > 0 ? "text-amber-500" : "text-slate-300")}>
                    {r.id === 0 ? "" : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate font-medium", r.id === 0 ? "text-slate-500 italic" : "text-slate-900")}>{r.name}</p>
                    {showMeta && (r.role || r.branch) && <p className="truncate text-[11px] text-slate-400">{[r.role, r.branch].filter(Boolean).join(" · ")}</p>}
                    {maxWon > 0 && <div className="mt-1 w-28"><ShareBar value={r.won_amount} max={maxWon} color={C.won} /></div>}
                  </div>
                </div>
              </td>
              {cols.map((c) => <td key={c.key} className="px-2 py-2 text-right whitespace-nowrap text-slate-700 tabular-nums">{c.render(r)}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-200 bg-slate-50/60 font-semibold">
            <td className="sticky left-0 z-10 bg-slate-50 px-4 py-2 text-slate-900 sm:px-5">Итого</td>
            {cols.map((c) => <td key={c.key} className="px-2 py-2 text-right whitespace-nowrap text-slate-900 tabular-nums">{c.render(total)}</td>)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

// ── страница ────────────────────────────────────────────────────────────

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export default function AnalyticsPage() {
  const [preset, setPreset] = useState<PresetId>("month");
  const [range, setRange] = useState(() => presetRange("month"));
  const [branchId, setBranchId] = useState("");
  const [userId, setUserId] = useState("");
  const [funnelId, setFunnelId] = useState("");
  const [source, setSource] = useState("");
  const [group, setGroup] = useState("");
  const [options, setOptions] = useState<AnalyticsOptions | null>(null);
  const [data, setData] = useState<AnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [chartTab, setChartTab] = useState<"flow" | "money" | "calls">("flow");
  const [empSearch, setEmpSearch] = useState("");

  useEffect(() => {
    get_analytics_options().then(setOptions).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    if (!range.from || !range.to) return;
    setLoading(true);
    setError("");
    try {
      const res = await get_analytics({
        from: range.from, to: range.to,
        branch_id: branchId ? Number(branchId) : undefined,
        user_id: userId ? Number(userId) : undefined,
        funnel_id: funnelId ? Number(funnelId) : undefined,
        source: source || undefined,
        group: group || undefined,
      });
      setData(res);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? e?.message ?? "Не удалось загрузить аналитику");
    } finally {
      setLoading(false);
    }
  }, [range, branchId, userId, funnelId, source, group]);

  useEffect(() => { load(); }, [load]);

  const pickPreset = (id: PresetId) => {
    setPreset(id);
    if (id !== "custom") setRange(presetRange(id));
  };
  const resetFilters = () => {
    setBranchId(""); setUserId(""); setFunnelId(""); setSource(""); setGroup("");
    pickPreset("month");
  };
  const hasFilters = !!(branchId || userId || funnelId || source || group || preset !== "month");

  const userOptions = useMemo(() => {
    const list = (options?.users ?? []).filter((u) => !branchId || u.branch_id === Number(branchId));
    return [{ value: "", label: "Все сотрудники" }, ...list.map((u) => ({ value: String(u.id), label: u.role ? `${u.name} · ${u.role}` : u.name }))];
  }, [options, branchId]);

  const k: AnalyticsKPI | undefined = data?.kpi;
  const p: AnalyticsKPI | undefined = data?.prev_kpi;
  const callsOn = !data?.partial_filters;
  const series = useMemo(() => (data?.series ?? []).map((s) => ({ ...s, label: bucketLabel(s.date, data!.group) })), [data]);
  const empCols = useMemo(() => buildCols((data?.employees ?? []).some((r) => r.leads_handed > 0), callsOn), [data, callsOn]);
  const branchCols = useMemo(() => buildCols(false, callsOn).filter((c) => !["tasks_done", "tasks_overdue"].includes(c.key as string)), [callsOn]);
  const maxSource = Math.max(0, ...(data?.sources ?? []).map((s) => s.leads));
  const maxCountry = Math.max(0, ...(data?.countries ?? []).map((s) => s.count));
  const heatMax = Math.max(0, ...(data?.heatmap ?? []).flat());

  const selectCls = "h-9 min-w-[150px] text-sm";

  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      {/* Заголовок */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><BarChart3 className="h-6 w-6 text-blue-600" />Аналитика</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {data ? <>Период {ru(data.from)} — {ru(data.to)}; сравнение с {ru(data.prev_from)} — {ru(data.prev_to)}</> : "Лиды, сделки, выручка, звонки и работа сотрудников"}
          </p>
        </div>
        <div className="flex gap-2">
          {hasFilters && <Button variant="outline" size="sm" onClick={resetFilters}><RotateCcw className="mr-1.5 h-4 w-4" />Сбросить</Button>}
          <Button variant="outline" size="sm" onClick={load} disabled={loading}><RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} /></Button>
        </div>
      </div>

      {/* Фильтры */}
      <Card className="space-y-3 p-3 sm:p-4">
        <div className="custom-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {PRESETS.map((pr) => (
            <button
              key={pr.id} onClick={() => pickPreset(pr.id)}
              className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                preset === pr.id ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50")}
            >{pr.label}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {preset === "custom" && (
            <div className="flex items-center gap-2">
              <div className="w-40"><DateInput value={range.from} onChange={(v) => v && setRange((r) => ({ ...r, from: v }))} /></div>
              <span className="text-slate-400">—</span>
              <div className="w-40"><DateInput value={range.to} onChange={(v) => v && setRange((r) => ({ ...r, to: v }))} /></div>
            </div>
          )}
          <Filter className="hidden h-4 w-4 text-slate-400 sm:block" />
          {/* Руководству сервер отдаёт только свой филиал — выбирать нечего. */}
          {(options?.branches ?? []).length === 1 ? (
            <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700">{options!.branches[0].name}</span>
          ) : (
            <CustomSelect
              value={branchId} triggerClassName={selectCls}
              onChange={(v) => { setBranchId(v); setUserId(""); }}
              options={[{ value: "", label: "Все филиалы" }, ...(options?.branches ?? []).map((b) => ({ value: String(b.id), label: b.name }))]}
            />
          )}
          <CustomSelect value={userId} triggerClassName={cn(selectCls, "min-w-[190px]")} dropdownWidth={300} onChange={setUserId} options={userOptions} />
          <CustomSelect
            value={funnelId} triggerClassName={selectCls} onChange={setFunnelId}
            options={[{ value: "", label: "Все воронки" }, ...(options?.funnels ?? []).map((f) => ({ value: String(f.id), label: f.name }))]}
          />
          <CustomSelect
            value={source} triggerClassName={selectCls} onChange={setSource}
            options={[{ value: "", label: "Все источники" }, ...(options?.sources ?? []).map((s) => ({ value: s, label: sourceLabel(s) }))]}
          />
          <CustomSelect
            value={group} triggerClassName={cn(selectCls, "min-w-[130px]")} onChange={setGroup}
            options={[{ value: "", label: "Шаг: авто" }, { value: "day", label: "По дням" }, { value: "week", label: "По неделям" }, { value: "month", label: "По месяцам" }]}
          />
        </div>
        {data?.partial_filters && (
          <p className="text-xs text-amber-700">Выбраны воронка или источник: звонки, задачи, клиенты и документы к ним не привязаны и не показываются.</p>
        )}
      </Card>

      {error && <Card className="border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</Card>}

      {!data && loading ? (
        <div className="flex h-64 items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-slate-400" /></div>
      ) : data && k && p ? (
        <div className={cn("space-y-4 transition-opacity", loading && "opacity-60")}>
          {/* Ключевые показатели */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi icon={UserPlus} title="Новые лиды" value={num(k.leads)} cur={k.leads} prev={p.leads}
              sub={<>отказ {num(k.leads_lost)} · {k.leads_handed > 0 ? `передано в продажи ${num(k.leads_handed)}` : `было ${num(p.leads)}`}</>} />
            <Kpi icon={Target} title="Конверсия в сделку" tone="amber" value={pctText(pct(k.leads_converted, k.leads))}
              cur={pct(k.leads_converted, k.leads)} prev={pct(p.leads_converted, p.leads)}
              sub={<>{num(k.leads_converted)} из {num(k.leads)} {plural(k.leads, "лида", "лидов", "лидов")}</>} />
            <Kpi icon={Trophy} title="Выиграно сделок" tone="emerald" value={num(k.deals_won)} cur={k.deals_won} prev={p.deals_won}
              sub={<>из {num(k.deals)} · побед {pctText(pct(k.deals_won, k.deals))} · проиграно {num(k.deals_lost)}</>} />
            <Kpi icon={Wallet} title="Выручка" tone="emerald" value={moneyShort(k.won_amount)} cur={k.won_amount} prev={p.won_amount}
              sub={<>в работе {moneyShort(Math.max(0, k.deals_amount - k.won_amount))}</>} />
            <Kpi icon={TrendingUp} title="Средний чек" tone="violet" value={k.deals_won ? moneyShort(k.won_amount / k.deals_won) : "—"}
              cur={k.deals_won ? k.won_amount / k.deals_won : 0} prev={p.deals_won ? p.won_amount / p.deals_won : 0}
              sub={<>предоплаты {moneyShort(k.prepayment)}</>} />
            {callsOn ? (
              <Kpi icon={Phone} title="Звонки" tone="blue" value={num(k.calls)} cur={k.calls} prev={p.calls}
                sub={<>отвечено {pctText(pct(k.calls_answered, k.calls))} · {duration(k.call_seconds)}</>} />
            ) : (
              <Kpi icon={Target} title="Сделок открыто" tone="slate" value={num(k.deals)} cur={k.deals} prev={p.deals} sub={<>сумма {moneyShort(k.deals_amount)}</>} />
            )}
          </div>
          {callsOn && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi icon={PhoneMissed} title="Пропущенные звонки" tone="rose" value={num(k.calls_missed)} cur={k.calls_missed} prev={p.calls_missed} invert
                sub={<>входящих {num(k.calls_inbound)} · исходящих {num(k.calls_outbound)}</>} />
              <Kpi icon={CheckCircle2} title="Задачи выполнены" tone="emerald" value={num(k.tasks_done)} cur={k.tasks_done} prev={p.tasks_done}
                sub={<>создано {num(k.tasks_created)} · <span className={k.tasks_overdue ? "text-red-600" : ""}>просрочено {num(k.tasks_overdue)}</span></>} />
              <Kpi icon={Users} title="Новые клиенты" tone="blue" value={num(k.clients_new)} cur={k.clients_new} prev={p.clients_new} sub={<>было {num(p.clients_new)}</>} />
              <Kpi icon={FileSignature} title="Подписано документов" tone="violet" value={num(k.docs_signed)} cur={k.docs_signed} prev={p.docs_signed} sub={<>было {num(p.docs_signed)}</>} />
            </div>
          )}

          {/* Динамика */}
          <Section
            title="Динамика" icon={TrendingUp}
            hint={data.group === "day" ? "По дням" : data.group === "week" ? "По неделям (с понедельника)" : "По месяцам"}
            actions={
              <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
                {([["flow", "Лиды и сделки"], ["money", "Выручка"], ...(callsOn ? [["calls", "Звонки"]] : [])] as [typeof chartTab, string][]).map(([id, label]) => (
                  <button key={id} onClick={() => setChartTab(id)}
                    className={cn("rounded-md px-3 py-1 font-medium", chartTab === id ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50")}>{label}</button>
                ))}
              </div>
            }
          >
            {series.length === 0 ? <Empty /> : (
              <>
                {chartTab === "flow" && <div className="mb-2"><Legend items={[{ color: C.leads, label: "Лиды" }, { color: C.deals, label: "Сделки" }, { color: C.won, label: "Выиграно" }]} /></div>}
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    {chartTab === "flow" ? (
                      <LineChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                        <CartesianGrid stroke={C.grid} vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.axis }} tickLine={false} axisLine={false} minTickGap={16} />
                        <YAxis tick={{ fontSize: 11, fill: C.axis }} tickLine={false} axisLine={false} allowDecimals={false} />
                        <Tooltip content={<ChartTip group={data.group} />} />
                        <Line type="monotone" dataKey="leads" name="Лиды" stroke={C.leads} strokeWidth={2} dot={series.length < 40 ? { r: 3 } : false} activeDot={{ r: 5 }} />
                        <Line type="monotone" dataKey="deals" name="Сделки" stroke={C.deals} strokeWidth={2} dot={series.length < 40 ? { r: 3 } : false} activeDot={{ r: 5 }} />
                        <Line type="monotone" dataKey="won" name="Выиграно" stroke={C.won} strokeWidth={2} dot={series.length < 40 ? { r: 3 } : false} activeDot={{ r: 5 }} />
                      </LineChart>
                    ) : chartTab === "money" ? (
                      <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                        <CartesianGrid stroke={C.grid} vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.axis }} tickLine={false} axisLine={false} minTickGap={16} />
                        <YAxis tick={{ fontSize: 11, fill: C.axis }} tickLine={false} axisLine={false} tickFormatter={(v) => moneyShort(v).replace(" ₸", "")} width={60} />
                        <Tooltip cursor={{ fill: "rgb(var(--k-bg-slate-100))" }} content={<ChartTip group={data.group} format={money} />} />
                        <Bar dataKey="won_amount" name="Выручка" fill={C.won} radius={[4, 4, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    ) : (
                      <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                        <CartesianGrid stroke={C.grid} vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.axis }} tickLine={false} axisLine={false} minTickGap={16} />
                        <YAxis tick={{ fontSize: 11, fill: C.axis }} tickLine={false} axisLine={false} allowDecimals={false} />
                        <Tooltip cursor={{ fill: "rgb(var(--k-bg-slate-100))" }} content={<ChartTip group={data.group} />} />
                        <Bar dataKey="calls" name="Звонки" fill={C.calls} radius={[4, 4, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </Section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Источники */}
            <Section title="Источники лидов" icon={Globe2} hint="Откуда пришли лиды и сколько из них принесли деньги">
              {data.sources.length === 0 ? <Empty /> : (
                <div className="space-y-3">
                  {data.sources.map((s) => (
                    <div key={s.source}>
                      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                        <button className="font-medium text-slate-800 hover:text-blue-600" onClick={() => setSource(source === s.source ? "" : s.source)} title="Показать только этот источник">
                          {sourceLabel(s.source)}
                        </button>
                        <span className="text-xs text-slate-500 tabular-nums">
                          <span className="font-semibold text-slate-900">{num(s.leads)}</span> {plural(s.leads, "лид", "лида", "лидов")} · конв. {pctText(pct(s.converted, s.leads))} · выиграно {num(s.won)} · {moneyShort(s.won_amount)}
                        </span>
                      </div>
                      <ShareBar value={s.leads} max={maxSource} />
                    </div>
                  ))}
                </div>
              )}
            </Section>

            {/* Направления */}
            <Section title="Популярные направления" icon={Globe2} hint="Страна из брифа лида, топ-10">
              {data.countries.length === 0 ? <Empty text="В лидах за период страна не указана" /> : (
                <div className="space-y-2.5">
                  {data.countries.map((c) => (
                    <div key={c.name} className="grid grid-cols-[120px_1fr_44px] items-center gap-3 text-sm">
                      <span className="truncate text-slate-700">{c.name}</span>
                      <ShareBar value={c.count} max={maxCountry} color={C.deals} />
                      <span className="text-right font-semibold text-slate-900 tabular-nums">{num(c.count)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </div>

          {/* Воронки */}
          <Section title="Воронки" icon={Target} hint="Где сейчас лиды и сделки, появившиеся за период">
            {data.funnels.every((f) => f.stages.every((s) => !s.leads && !s.deals)) ? <Empty /> : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {data.funnels.filter((f) => f.stages.some((s) => s.leads || s.deals)).map((f) => {
                  const max = Math.max(1, ...f.stages.map((s) => s.leads + s.deals));
                  const total = f.stages.reduce((a, s) => a + s.leads + s.deals, 0);
                  return (
                    <div key={f.funnel_id}>
                      <div className="mb-2 flex items-baseline justify-between">
                        <h3 className="text-sm font-semibold text-slate-800">{f.name}</h3>
                        <span className="text-xs text-slate-500">{num(total)} {plural(total, "карточка", "карточки", "карточек")}</span>
                      </div>
                      <div className="space-y-1.5">
                        {f.stages.map((s) => {
                          const n = s.leads + s.deals;
                          const color = s.type === "won" ? C.won : s.type === "lost" ? "#94a3b8" : s.color || C.leads;
                          return (
                            <div key={s.stage_id} className="grid grid-cols-[minmax(110px,160px)_1fr_auto] items-center gap-3 text-sm"
                              title={`${s.name}: лидов ${s.leads}, сделок ${s.deals}`}>
                              <span className="truncate text-slate-700">{s.name}</span>
                              <div className="h-6 overflow-hidden rounded-md bg-slate-50">
                                <div className="flex h-full items-center rounded-md px-2 text-[11px] font-semibold text-white"
                                  style={{ width: `${n ? Math.max(4, (n / max) * 100) : 0}%`, background: color }}>
                                  {n > 0 && (n / max) > 0.18 ? num(n) : ""}
                                </div>
                              </div>
                              <span className="w-24 text-right text-xs text-slate-500 tabular-nums">
                                <span className="font-semibold text-slate-900">{num(n)}</span>{total ? ` · ${pctText(pct(n, total))}` : ""}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          {/* Сотрудники */}
          <Section
            title="Сотрудники" icon={Users}
            hint="Лиды и сделки — по ответственному; звонки — кто говорил; нажмите на строку, чтобы отфильтровать по сотруднику"
            actions={
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input className="h-8 w-44 pl-7 text-xs" placeholder="Найти сотрудника" value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} />
                </div>
                <Button variant="outline" size="sm" onClick={() => exportCsv(`аналитика-сотрудники-${data.from}_${data.to}.csv`, data.employees, empCols, "Сотрудник", (r) => [r.role ?? "", r.branch ?? ""])}>
                  <Download className="mr-1.5 h-3.5 w-3.5" />Excel
                </Button>
              </div>
            }
          >
            <RowsTable rows={data.employees} cols={empCols} firstCol="Сотрудник" showMeta search={empSearch}
              onPick={(r) => { setUserId(String(r.id)); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
          </Section>

          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            {/* Филиалы */}
            <Section
              title="Филиалы" icon={Building2} hint="Нажмите на филиал, чтобы смотреть только его"
              actions={
                <Button variant="outline" size="sm" onClick={() => exportCsv(`аналитика-филиалы-${data.from}_${data.to}.csv`, data.branches, branchCols, "Филиал")}>
                  <Download className="mr-1.5 h-3.5 w-3.5" />Excel
                </Button>
              }
            >
              <RowsTable rows={data.branches} cols={branchCols} firstCol="Филиал"
                onPick={(r) => { setBranchId(String(r.id)); setUserId(""); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
            </Section>

            {/* Когда пишут и звонят */}
            <Section title="Когда приходят лиды" icon={BarChart3} hint="По дням недели и часам (время Астаны)">
              {heatMax === 0 ? <Empty /> : (
                <div className="custom-scrollbar overflow-x-auto">
                  <div className="min-w-[520px]">
                    <div className="grid grid-cols-[28px_repeat(24,1fr)] gap-[2px] text-[10px] text-slate-400">
                      <span />
                      {Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center">{h % 3 === 0 ? h : ""}</span>)}
                      {data.heatmap.map((row, d) => (
                        <div key={d} className="contents">
                          <span className="flex items-center text-slate-500">{WEEKDAYS[d]}</span>
                          {row.map((n, h) => (
                            <div key={h} className="aspect-square rounded-[3px]"
                              title={`${WEEKDAYS[d]}, ${pad(h)}:00–${pad(h)}:59 — лидов: ${n}`}
                              style={{ background: n ? `rgba(37,125,224,${0.12 + 0.88 * (n / heatMax)})` : "rgb(var(--k-bg-slate-100))" }} />
                          ))}
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-slate-500">
                      меньше
                      {[0.12, 0.34, 0.56, 0.78, 1].map((a) => <span key={a} className="h-2.5 w-2.5 rounded-[2px]" style={{ background: `rgba(37,125,224,${a})` }} />)}
                      больше
                    </div>
                  </div>
                </div>
              )}
            </Section>
          </div>

          <p className="pb-2 text-center text-[11px] text-slate-400">
            Лиды и сделки считаются по дате создания: показано, сколько их появилось за период и чем они закончились к сегодняшнему дню. Суммы — в тенге.
          </p>
        </div>
      ) : null}
    </div>
  );
}
