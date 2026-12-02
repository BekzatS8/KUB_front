"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Search, Users, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Chat } from "@/src/models/chat.model";
import { ChatAvatar } from "./chat-avatar";
import { formatPresence, type Person } from "./chat-utils";

export type DirectoryUser = Person & { existing_personal_chat_id?: number };

function matches(text: string, q: string) {
  return text.toLowerCase().includes(q.trim().toLowerCase());
}

function PersonRow({ p, selected, multi, onClick }: { p: Person; selected?: boolean; multi?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-gray-50", selected && "bg-blue-50 hover:bg-blue-50")}
    >
      <ChatAvatar src={p.avatar_url} name={p.name} seed={p.user_id} online={p.online} size={38} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{p.name}</span>
        <span className={cn("block truncate text-xs", p.online ? "text-green-600" : "text-gray-500")}>
          {p.online ? "в сети" : p.role_name || formatPresence(false, p.last_seen)}
        </span>
      </span>
      {multi && (
        <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", selected ? "border-blue-600 bg-blue-600 text-white" : "border-gray-300")}>
          {selected && <Check className="h-3.5 w-3.5" />}
        </span>
      )}
    </button>
  );
}

/** Новый чат: личный (выбор сотрудника) или группа (название + участники). */
export function NewChatDialog({
  open,
  onOpenChange,
  users,
  meId,
  onPersonal,
  onGroup,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  users: DirectoryUser[];
  meId: number;
  onPersonal: (u: DirectoryUser) => Promise<void> | void;
  onGroup: (name: string, memberIds: number[]) => Promise<void> | void;
}) {
  const [mode, setMode] = useState<"personal" | "group">("personal");
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) { setQ(""); setName(""); setPicked([]); setMode("personal"); setBusy(false); }
  }, [open]);

  const list = useMemo(
    () => users.filter((u) => u.user_id !== meId && (!q || matches(u.name, q) || matches(u.email || "", q))),
    [users, meId, q],
  );

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const run = async (fn: () => Promise<void> | void) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Новый чат</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1">
          {([["personal", "Личный", UserIcon], ["group", "Группа", Users]] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={cn("flex items-center justify-center gap-2 rounded-md py-1.5 text-sm font-medium", mode === key ? "bg-white shadow-sm" : "text-gray-500")}
            >
              <Icon className="h-4 w-4" />{label}
            </button>
          ))}
        </div>
        {mode === "group" && (
          <Input placeholder="Название группы" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        )}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input className="pl-9" placeholder="Поиск сотрудника" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="-mx-1 min-h-[200px] flex-1 overflow-y-auto px-1">
          {list.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">Никого не нашли</p>
          ) : (
            list.map((u) => (
              <PersonRow
                key={u.user_id}
                p={u}
                multi={mode === "group"}
                selected={picked.includes(u.user_id)}
                onClick={() => (mode === "group" ? toggle(u.user_id) : !busy && run(() => onPersonal(u)))}
              />
            ))
          )}
        </div>
        {mode === "group" && (
          <DialogFooter>
            <Button
              className="w-full"
              disabled={busy || !name.trim() || picked.length === 0}
              onClick={() => run(() => onGroup(name.trim(), picked))}
            >
              Создать группу{picked.length ? ` (${picked.length + 1})` : ""}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Добавить участников в группу. */
export function AddMembersDialog({
  open,
  onOpenChange,
  users,
  excludeIds,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  users: DirectoryUser[];
  excludeIds: number[];
  onAdd: (ids: number[]) => Promise<void> | void;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) { setQ(""); setPicked([]); setBusy(false); } }, [open]);

  const list = users.filter((u) => !excludeIds.includes(u.user_id) && (!q || matches(u.name, q)));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-md">
        <DialogHeader><DialogTitle>Добавить участников</DialogTitle></DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input className="pl-9" placeholder="Поиск сотрудника" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="-mx-1 min-h-[200px] flex-1 overflow-y-auto px-1">
          {list.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">Все сотрудники уже в группе</p>
          ) : list.map((u) => (
            <PersonRow
              key={u.user_id}
              p={u}
              multi
              selected={picked.includes(u.user_id)}
              onClick={() => setPicked((p) => (p.includes(u.user_id) ? p.filter((x) => x !== u.user_id) : [...p, u.user_id]))}
            />
          ))}
        </div>
        <DialogFooter>
          <Button
            className="w-full"
            disabled={busy || picked.length === 0}
            onClick={async () => { setBusy(true); try { await onAdd(picked); } finally { setBusy(false); } }}
          >
            Добавить{picked.length ? ` (${picked.length})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Переслать сообщение в один или несколько чатов. */
export function ForwardDialog({
  open,
  onOpenChange,
  chats,
  titleOf,
  avatarOf,
  onForward,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  chats: Chat[];
  titleOf: (c: Chat) => string;
  avatarOf: (c: Chat) => { src?: string | null; seed: number; online?: boolean };
  onForward: (chatIds: number[]) => Promise<void> | void;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) { setQ(""); setPicked([]); setBusy(false); } }, [open]);

  const list = chats.filter((c) => !q || matches(titleOf(c), q));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-md">
        <DialogHeader><DialogTitle>Переслать в…</DialogTitle></DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input className="pl-9" placeholder="Поиск чата" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="-mx-1 min-h-[200px] flex-1 overflow-y-auto px-1">
          {list.map((c) => {
            const sel = picked.includes(c.id);
            const a = avatarOf(c);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setPicked((p) => (sel ? p.filter((x) => x !== c.id) : [...p, c.id]))}
                className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-gray-50", sel && "bg-blue-50 hover:bg-blue-50")}
              >
                <ChatAvatar src={a.src} name={titleOf(c)} seed={a.seed} group={c.is_group} online={a.online} size={38} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{titleOf(c)}</span>
                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", sel ? "border-blue-600 bg-blue-600 text-white" : "border-gray-300")}>
                  {sel && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
        <DialogFooter>
          <Button
            className="w-full"
            disabled={busy || picked.length === 0}
            onClick={async () => { setBusy(true); try { await onForward(picked); } finally { setBusy(false); } }}
          >
            Переслать{picked.length > 1 ? ` в ${picked.length} чата` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
