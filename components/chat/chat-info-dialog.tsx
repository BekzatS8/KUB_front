"use client";

import { useRef, useState } from "react";
import { Camera, Check, LogOut, Mail, Pencil, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Chat } from "@/src/models/chat.model";
import { deleteChatAvatar, renameChat, uploadChatAvatar } from "@/src/api/chat.api";
import { ChatAvatar } from "./chat-avatar";
import { formatPresence, type Person } from "./chat-utils";

function apiError(e: any, fallback: string) {
  return e?.response?.data?.message || e?.response?.data?.error || fallback;
}

/** Карточка группы (фото, название, участники) или сотрудника. */
export function ChatInfoDialog({
  open,
  onOpenChange,
  chat,
  person,
  people,
  meId,
  canManage,
  onAddMembers,
  onRemoveMember,
  onLeave,
  onOpenPerson,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  chat: Chat | null;
  person: Person | null;
  people: Map<number, Person>;
  meId: number;
  canManage: boolean;
  onAddMembers: () => void;
  onRemoveMember: (userId: number) => void;
  onLeave: () => void;
  onOpenPerson: (userId: number) => void;
  onChanged: (patch: Partial<Chat>) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState("");

  const showGroup = !person && chat?.is_group;

  const changePhoto = async (file?: File) => {
    if (!chat || !file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Нужна картинка: PNG, JPG, WEBP или GIF");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Картинка больше 5 МБ");
      return;
    }
    setBusy(true);
    try {
      const url = await uploadChatAvatar(chat.id, file);
      onChanged({ avatar_url: url });
      toast.success("Фото группы обновлено");
    } catch (e: any) {
      toast.error(apiError(e, "Не удалось сменить фото"));
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    if (!chat) return;
    setBusy(true);
    try {
      await deleteChatAvatar(chat.id);
      onChanged({ avatar_url: "" });
    } catch (e: any) {
      toast.error(apiError(e, "Не удалось удалить фото"));
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    if (!chat) return;
    const v = name.trim();
    if (!v) return;
    setBusy(true);
    try {
      await renameChat(chat.id, v);
      onChanged({ name: v });
      setEditingName(false);
    } catch (e: any) {
      toast.error(apiError(e, "Не удалось переименовать"));
    } finally {
      setBusy(false);
    }
  };

  const members = (chat?.members || [])
    .map((id) => people.get(id) || { user_id: id, name: `Сотрудник ${id}` })
    .sort((a, b) => {
      if (a.user_id === chat?.creator_id) return -1;
      if (b.user_id === chat?.creator_id) return 1;
      if (!!a.online !== !!b.online) return a.online ? -1 : 1;
      return a.name.localeCompare(b.name, "ru");
    });
  const onlineCount = members.filter((m) => m.online || m.user_id === meId).length;

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setEditingName(false); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overflow-x-hidden sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{showGroup ? "Информация о группе" : "Информация о сотруднике"}</DialogTitle>
        </DialogHeader>

        {showGroup && chat ? (
          <div className="space-y-5">
            <div className="flex flex-col items-center gap-3">
              <div className="group relative">
                <ChatAvatar src={chat.avatar_url} name={chat.name} seed={chat.id} group size={96} />
                {canManage && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileRef.current?.click()}
                    className="absolute inset-0 flex flex-col items-center justify-center rounded-full bg-black/45 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    <Camera className="mb-1 h-6 w-6" />
                    {chat.avatar_url ? "Сменить" : "Добавить фото"}
                  </button>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; changePhoto(f); }}
                />
              </div>
              {canManage && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
                    <Camera className="mr-1.5 h-4 w-4" />{chat.avatar_url ? "Сменить фото" : "Добавить фото"}
                  </Button>
                  {chat.avatar_url && (
                    <Button size="sm" variant="ghost" disabled={busy} className="text-red-600 hover:text-red-700" onClick={removePhoto}>
                      <Trash2 className="mr-1.5 h-4 w-4" />Удалить фото
                    </Button>
                  )}
                </div>
              )}

              {editingName ? (
                <div className="flex w-full items-center gap-2">
                  <Input value={name} maxLength={100} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveName()} />
                  <Button size="icon" disabled={busy || !name.trim()} onClick={saveName}><Check className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => setEditingName(false)}><X className="h-4 w-4" /></Button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <h3 className="text-center text-lg font-semibold">{chat.name}</h3>
                  {canManage && (
                    <Button size="icon" variant="ghost" className="h-7 w-7" title="Переименовать" onClick={() => { setName(chat.name); setEditingName(true); }}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              )}
              <p className="-mt-2 text-sm text-gray-500">
                {members.length} участн{members.length % 10 === 1 && members.length % 100 !== 11 ? "ик" : "иков"}
                {onlineCount > 0 ? `, ${onlineCount} в сети` : ""}
              </p>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-sm font-medium text-gray-500">Участники</h4>
                {canManage && (
                  <Button size="sm" variant="outline" onClick={onAddMembers}>
                    <UserPlus className="mr-1.5 h-4 w-4" />Добавить
                  </Button>
                )}
              </div>
              <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
                {members.map((m) => {
                  const isOwner = m.user_id === chat.creator_id;
                  const isMe = m.user_id === meId;
                  return (
                    <div key={m.user_id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-gray-50">
                      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => onOpenPerson(m.user_id)}>
                        <ChatAvatar src={m.avatar_url} name={m.name} seed={m.user_id} online={m.online} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {m.name}{isMe && <span className="font-normal text-gray-400"> (вы)</span>}
                          </span>
                          <span className={`block truncate text-xs ${m.online ? "text-green-600" : "text-gray-500"}`}>
                            {isOwner ? "владелец · " : ""}{formatPresence(m.online, m.last_seen)}
                          </span>
                        </span>
                      </button>
                      {canManage && !isMe && !isOwner && (
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-gray-400 hover:text-red-600" title="Удалить из группы" onClick={() => onRemoveMember(m.user_id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <Button variant="outline" className="w-full text-red-600 hover:text-red-700" onClick={onLeave}>
              <LogOut className="mr-2 h-4 w-4" />Покинуть группу
            </Button>
          </div>
        ) : person ? (
          <div className="flex flex-col items-center gap-3 pb-2">
            <ChatAvatar src={person.avatar_url} name={person.name} seed={person.user_id} online={person.online} size={96} />
            <div className="text-center">
              <h3 className="text-lg font-semibold">{person.name}</h3>
              {person.role_name && <p className="text-sm text-gray-500">{person.role_name}</p>}
              <p className={`mt-1 text-sm ${person.online ? "text-green-600" : "text-gray-500"}`}>
                {formatPresence(person.online, person.last_seen)}
              </p>
            </div>
            {person.email && (
              <a href={`mailto:${person.email}`} className="flex items-center gap-2 text-sm text-blue-600 hover:underline">
                <Mail className="h-4 w-4" />{person.email}
              </a>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
