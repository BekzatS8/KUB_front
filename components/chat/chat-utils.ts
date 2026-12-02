// Общие помощники мессенджера внутреннего чата (02.12.2026).

import { format, isToday, isYesterday } from "date-fns";
import { ru } from "date-fns/locale";

export type Person = {
  user_id: number;
  name: string;
  avatar_url?: string | null;
  role_name?: string;
  email?: string;
  online?: boolean;
  last_seen?: string;
};

/** Короткое имя: в КУБ ФИО идёт как «Фамилия Имя Отчество» — берём имя. */
export function shortName(name?: string) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  return parts[1] || parts[0] || "";
}

export function initials(name?: string) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0]).join("") || "?").toUpperCase();
}

function validDate(v?: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime()) || d.getFullYear() < 2000) return null;
  return d;
}

/** Время в списке чатов: сегодня — 14:20, вчера — «вчера», раньше — 12.11. */
export function formatListTime(v?: string | null) {
  const d = validDate(v);
  if (!d) return "";
  if (isToday(d)) return format(d, "HH:mm");
  if (isYesterday(d)) return "вчера";
  if (d.getFullYear() === new Date().getFullYear()) return format(d, "dd.MM");
  return format(d, "dd.MM.yy");
}

export function formatTime(v?: string | null) {
  const d = validDate(v);
  return d ? format(d, "HH:mm") : "";
}

export function formatDayLabel(d: Date) {
  if (isToday(d)) return "Сегодня";
  if (isYesterday(d)) return "Вчера";
  return format(d, d.getFullYear() === new Date().getFullYear() ? "d MMMM" : "d MMMM yyyy", { locale: ru });
}

/** «в сети» / «был(а) в сети 5 мин назад» / «был(а) вчера в 14:20». */
export function formatPresence(online?: boolean, lastSeen?: string | null) {
  if (online) return "в сети";
  const d = validDate(lastSeen);
  if (!d) return "не в сети";
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "был(а) только что";
  if (mins < 60) return `был(а) ${mins} мин назад`;
  if (isToday(d)) return `был(а) сегодня в ${format(d, "HH:mm")}`;
  if (isYesterday(d)) return `был(а) вчера в ${format(d, "HH:mm")}`;
  return `был(а) ${format(d, "d MMMM в HH:mm", { locale: ru })}`;
}

export function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
