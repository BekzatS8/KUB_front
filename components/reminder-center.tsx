"use client";

/**
 * Всплывающие напоминания о встречах и задачах (замечание 03.12.2026).
 *
 * Когда наступает время встречи или срабатывает напоминание / срок задачи,
 * по центру экрана появляется окно, как у будильника. Пока сотрудник не
 * ответит, работать в CRM нельзя: окно не закрывается кликом мимо и Esc.
 * Ответы: «Напомнить через 1 мин», «ОК» (больше не напоминать), «Перенести»
 * (встречу — на другое время, задачу — напомнить в выбранное время).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { format, isToday, isTomorrow } from "date-fns";
import { ru } from "date-fns/locale";
import { AlarmClock, BellRing, CalendarClock, CalendarDays, Check, ExternalLink, ListTodo, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { playNotificationSound } from "@/lib/notification-sound";
import { useMe } from "@/lib/use-role-code";
import {
  dismiss_reminder,
  get_due_reminders,
  reschedule_reminder,
  snooze_reminder,
  type ReminderItem,
} from "@/src/api/reminders.api";

const POLL_MS = 30_000;
const RING_MS = 20_000;

// Открыто ли окно напоминания — чтобы окно «задачи висят» не всплывало поверх.
let reminderOpen = false;
export function isReminderOpen() {
  return reminderOpen;
}

const key = (it: ReminderItem) => `${it.kind}:${it.id}:${it.trigger_at}`;

function whenText(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const day = isToday(d) ? "сегодня" : isTomorrow(d) ? "завтра" : format(d, "d MMMM", { locale: ru });
  return `${day} в ${format(d, "HH:mm")}`;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function errorText(err: any, fallback: string) {
  return err?.response?.data?.message || err?.response?.data?.error || fallback;
}

export function ReminderCenter() {
  const router = useRouter();
  // ОКК только смотрит — переносить встречи не может (отложить и ОК — можно).
  const { roleCode } = useMe();
  const canMove = roleCode !== "quality_control";
  const [queue, setQueue] = useState<ReminderItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  // Ответили, но сервер ещё не прислал свежий список — не показываем снова.
  const handled = useRef<Set<string>>(new Set());
  const queueRef = useRef<ReminderItem[]>([]);
  queueRef.current = queue;

  const current = queue[0];
  reminderOpen = !!current;

  const poll = useCallback(async () => {
    try {
      const items = await get_due_reminders();
      const fresh = items.filter((it) => !handled.current.has(key(it)));
      const had = new Set(queueRef.current.map(key));
      const added = fresh.filter((it) => !had.has(key(it)));
      // Порядок держим стабильным: текущее окно не подменяется на лету.
      setQueue((prev) => {
        const keep = prev.filter((p) => fresh.some((f) => key(f) === key(p)));
        return [...keep, ...fresh.filter((f) => !keep.some((p) => key(p) === key(f)))];
      });
      if (added.length > 0) playNotificationSound("task");
    } catch {
      // сеть / вход — подождём следующего опроса
    }
  }, []);

  useEffect(() => {
    poll();
    const timer = setInterval(poll, POLL_MS);
    const onFocus = () => document.visibilityState === "visible" && poll();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [poll]);

  // Как будильник: пока окно открыто, сигнал повторяется.
  useEffect(() => {
    if (!current) return;
    const t = setInterval(() => playNotificationSound("task"), RING_MS);
    return () => clearInterval(t);
  }, [current]);

  // Новое окно — сбрасываем форму переноса.
  useEffect(() => {
    setMoving(false);
    setError("");
    if (!current) return;
    const base = new Date(Date.now() + (current.kind === "meeting" ? 60 : 15) * 60_000);
    base.setSeconds(0, 0);
    setDate(`${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`);
    setTime(`${pad(base.getHours())}:${pad(base.getMinutes())}`);
  }, [current ? key(current) : ""]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = (it: ReminderItem) => {
    handled.current.add(key(it));
    setQueue((prev) => prev.filter((p) => key(p) !== key(it)));
    // Отложенное снова придёт с сервера, когда подойдёт время.
    setTimeout(() => handled.current.delete(key(it)), 45_000);
  };

  const act = async (fn: () => Promise<void>, fallback: string, after?: () => void) => {
    if (!current) return;
    const it = current;
    setBusy(true);
    setError("");
    try {
      await fn();
      done(it);
      after?.();
    } catch (err: any) {
      setError(errorText(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const snooze = () => current && act(() => snooze_reminder(current, 1), "Не удалось отложить напоминание");
  const dismiss = () => current && act(() => dismiss_reminder(current), "Не удалось закрыть напоминание");
  const reschedule = () => {
    if (!current) return;
    const at = new Date(`${date}T${time}:00`);
    if (!date || !time || isNaN(at.getTime())) {
      setError("Укажите дату и время");
      return;
    }
    if (at.getTime() <= Date.now()) {
      setError("Выберите время позже текущего");
      return;
    }
    act(() => reschedule_reminder(current, at), "Не удалось перенести");
  };

  const openTarget = () => {
    if (!current) return;
    const href = current.lead_id
      ? `/leads/${current.lead_id}`
      : current.kind === "meeting"
        ? "/calendar"
        : "/tasks";
    act(() => dismiss_reminder(current), "Не удалось закрыть напоминание", () => router.push(href));
  };

  if (!current) return null;

  const isMeeting = current.kind === "meeting";
  const Icon = isMeeting ? CalendarDays : ListTodo;
  const heading = isMeeting ? "Время встречи" : current.reason === "due" ? "Срок задачи" : "Напоминание о задаче";
  const when = isMeeting
    ? `${whenText(current.starts_at)}${current.ends_at ? ` – ${format(new Date(current.ends_at), "HH:mm")}` : ""}`
    : current.reason === "due"
      ? `срок ${whenText(current.due_date)}`
      : `напоминание ${whenText(current.trigger_at)}${current.due_date ? `, срок ${whenText(current.due_date)}` : ""}`;

  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent
        hideCloseButton
        className="max-w-md"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BellRing className="h-5 w-5 animate-pulse text-red-500" />
            {heading}
            {queue.length > 1 && <span className="text-sm font-normal text-muted-foreground">(ещё {queue.length - 1})</span>}
          </DialogTitle>
          <DialogDescription>Ответьте на напоминание, чтобы продолжить работу.</DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border bg-white p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold text-slate-900">{current.title}</p>
              <p className="mt-0.5 text-sm text-slate-600">{when}</p>
              {current.lead_title && <p className="mt-1 truncate text-sm text-slate-500">Лид: {current.lead_title}</p>}
              {current.description && (
                <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-slate-600">{current.description}</p>
              )}
            </div>
          </div>
          {(current.lead_id || !isMeeting) && (
            <button
              type="button"
              onClick={openTarget}
              disabled={busy}
              className="mt-3 inline-flex items-center gap-1 text-sm text-blue-600 hover:underline disabled:opacity-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {current.lead_id ? "ОК и открыть лид" : "ОК и открыть задачи"}
            </button>
          )}
        </div>

        {moving && (
          <div className="space-y-2 rounded-xl border bg-white p-3">
            <p className="text-sm font-medium">
              {isMeeting ? "Перенести встречу на" : "Напомнить о задаче"}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Дата" />
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Время" />
            </div>
            {isMeeting && (
              <p className="text-xs text-muted-foreground">Встреча переедет в календаре, длительность сохранится.</p>
            )}
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => { setMoving(false); setError(""); }} disabled={busy}>
                Отмена
              </Button>
              <Button size="sm" onClick={reschedule} disabled={busy}>
                {busy ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CalendarClock className="mr-2 h-4 w-4" />}
                Перенести
              </Button>
            </div>
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        {!moving && (
          <div className={`grid gap-2 ${canMove ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            <Button variant="outline" onClick={snooze} disabled={busy}>
              <AlarmClock className="mr-2 h-4 w-4" />
              Через 1 мин
            </Button>
            {canMove && (
              <Button variant="outline" onClick={() => { setMoving(true); setError(""); }} disabled={busy}>
                <CalendarClock className="mr-2 h-4 w-4" />
                Перенести
              </Button>
            )}
            <Button onClick={dismiss} disabled={busy}>
              <Check className="mr-2 h-4 w-4" />
              ОК
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
