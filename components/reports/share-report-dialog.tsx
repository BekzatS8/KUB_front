"use client";

// Обмен отчётами (21.12.2026): админ копирует или передаёт отчёт любого
// сотрудника другому сотруднику.

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { ComboboxSelect } from "@/components/searchable-combobox";
import { listUsers } from "@/src/api/users.api";
import { shareReportTable } from "@/src/api/reports-table.api";
import { cn } from "@/lib/utils";

type Target = { id: number; title: string; user_id?: number };

const userName = (u: any) =>
  [u.last_name, u.first_name].filter(Boolean).join(" ").trim() || u.full_name || u.email || `#${u.id}`;

export function ShareReportDialog({ report, onClose, onDone }: {
  report: Target | null;
  onClose: () => void;
  /** mode=move — отчёт ушёл от текущего владельца. */
  onDone?: (mode: "copy" | "move") => void;
}) {
  const [users, setUsers] = useState<{ value: string; label: string }[]>([]);
  const [userId, setUserId] = useState("");
  const [mode, setMode] = useState<"copy" | "move">("copy");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!report) return;
    setUserId("");
    setMode("copy");
    if (users.length) return;
    listUsers(1, 1000, "active")
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data ?? [];
        setUsers(list
          .map((u: any) => ({ value: String(u.id), label: `${userName(u)}${u.email ? ` · ${u.email}` : ""}` }))
          .sort((a, b) => a.label.localeCompare(b.label, "ru")));
      })
      .catch(() => toast.error("Не удалось загрузить сотрудников"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report]);

  const options = users.filter((u) => mode === "copy" || u.value !== String(report?.user_id ?? ""));

  const submit = async () => {
    if (!report || !userId) return;
    setBusy(true);
    try {
      const res = await shareReportTable(report.id, Number(userId), mode);
      toast.success(mode === "copy" ? `Копия отчёта отправлена: ${res.user_name}` : `Отчёт передан: ${res.user_name}`);
      onDone?.(mode);
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Не получилось");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!report} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
        <DialogHeader>
          <DialogTitle>Отправить отчёт сотруднику</DialogTitle>
          <DialogDescription>«{report?.title}»</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {([
              ["copy", "Копировать", "Копия появится у сотрудника, оригинал остаётся", Copy],
              ["move", "Передать", "Отчёт уйдёт к сотруднику целиком", Send],
            ] as const).map(([m, title, hint, Icon]) => (
              <button
                key={m} type="button" onClick={() => setMode(m)}
                className={cn("rounded-lg border p-3 text-left transition-colors",
                  mode === m ? "border-blue-500 bg-blue-50" : "border-slate-200 hover:bg-slate-50")}
              >
                <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900"><Icon className="h-4 w-4" />{title}</div>
                <p className="mt-1 text-xs text-slate-500">{hint}</p>
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label>Кому</Label>
            <ComboboxSelect
              value={userId} onChange={setUserId} options={options}
              placeholder="Выберите сотрудника" searchPlaceholder="Имя или почта…" emptyText="Никого не нашли"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>Отмена</Button>
          <Button disabled={busy || !userId} onClick={submit}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "copy" ? "Копировать" : "Передать"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
