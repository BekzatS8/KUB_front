"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { RoleBasedSidebar } from "@/components/role-based-sidebar";
import { TaskNotifications } from "@/components/task-notifications";
import { ReminderCenter } from "@/components/reminder-center";
import { NotificationSounds } from "@/components/notification-sounds";
import { FeedBell } from "@/components/feed-bell";
import { getLogoRoute } from "@/lib/auth";
import { useRoleCode } from "@/lib/use-role-code";
import { useApplySavedTheme } from "@/hooks/useNightMode";
import { canAccessPath } from "@/lib/route-access";
import { ShieldX } from "lucide-react";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  // Чат и почта занимают всю высоту: прокручиваются их колонки, а не страница.
  const isChatPage = pathname === "/chat" || pathname === "/mail";
  const roleCode = useRoleCode();
  useApplySavedTheme();

  // Закрываем мобильное меню при переходе на другую страницу.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <div className="flex h-[100dvh] bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/20">
      <RoleBasedSidebar mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />

      {/* Затемнение под drawer на мобильном/планшете */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Мобильная/планшетная верхняя панель с кнопкой-гамбургером (<lg) */}
        <header className="flex items-center gap-3 border-b border-slate-200/60 bg-white/80 px-3 py-2 backdrop-blur lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-slate-700 transition-colors hover:bg-slate-100"
            aria-label="Открыть меню"
          >
            <Menu className="h-5 w-5" />
          </button>
          {/* Логотип ведёт на «Лиды» (у кадров и юристов — их стартовая). */}
          <Link href={getLogoRoute(roleCode)} title="Лиды">
            <img
              src="/ziperion-logo.png"
              alt="Ziperion Business Platform"
              className="h-7 w-auto max-w-[150px] object-contain"
            />
          </Link>
        </header>

        {/* В чате прокручивается только окно переписки, а не вся страница */}
        <main
          className={`custom-scrollbar relative flex-1 bg-gradient-to-br from-transparent to-white/50 ${
            isChatPage ? "min-h-0 overflow-hidden" : "overflow-y-auto"
          }`}
        >
          <div className={isChatPage ? "h-full p-2 pr-14 sm:p-3 sm:pr-16 lg:p-4 lg:pr-16" : "min-h-full p-3 sm:p-4 lg:p-6"}>
            {canAccessPath(roleCode, pathname || "") ? (
              children
            ) : (
              // Прямая ссылка на закрытый для роли раздел (ТЗ «доработки CRM КУБ», п.5)
              <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
                <ShieldX className="mb-3 h-12 w-12 text-slate-300" />
                <h1 className="text-lg font-semibold text-slate-800">Нет доступа</h1>
                <p className="mt-1 text-sm text-slate-500">Этот раздел недоступен для вашей роли.</p>
                <Link href={getLogoRoute(roleCode)} className="mt-4 text-sm font-medium text-blue-600 hover:underline">
                  На главную
                </Link>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Назойливые напоминания о задачах (ТЗ п.4.1) */}
      <TaskNotifications />
      {/* Будильник: время встречи / напоминание и срок задачи (замечание 03.12.2026) */}
      <ReminderCenter />
      {/* Звуковые сигналы: новые лиды, сообщения мессенджера/чата, задачи */}
      <NotificationSounds />
      {/* Колокольчик Ленты заявок: непросмотренные заявки на одобрение + звук */}
      <FeedBell />
    </div>
  );
}
