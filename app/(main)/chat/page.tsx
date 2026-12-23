"use client";

// Внутренний мессенджер (переделка 02.12.2026): список чатов, переписка с
// ответами, пересылкой, реакциями, правкой/удалением, закрепами, отметками,
// фото в окне приложения, «в сети», «печатает…» и живыми счётчиками.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowLeft, ChevronDown, Info, Loader2, LogOut, MessageCircle, MoreVertical, Plus, Search, Trash2, UserPlus, X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { getCurrentUser, getRoleCode } from "@/lib/auth";
import api from "@/src/api/index";
import {
  addMembers, createGroupChat, createPersonalChat, deleteChat, deleteMessage, editMessage, getChats, getMessages, getPins,
  leaveChat, markAsRead, pinMessage, reactToMessage, removeMember, removeReaction, searchMessages, sendMessage,
  unpinMessage, uploadAttachment,
} from "@/src/api/chat.api";
import type { Chat, ChatParticipantLite, ChatPin, Message, MessageAttachment } from "@/src/models/chat.model";
import { useChatSocket } from "@/hooks/useChatSocket";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { ImageLightbox, kindLabel } from "@/components/chat/chat-media";
import { MessageBubble, type MessageActions } from "@/components/chat/message-bubble";
import { ChatComposer, getDraft, type ComposerHandle } from "@/components/chat/chat-composer";
import { ChatInfoDialog } from "@/components/chat/chat-info-dialog";
import { AddMembersDialog, ForwardDialog, NewChatDialog, type DirectoryUser } from "@/components/chat/chat-pickers";
import { formatDayLabel, formatListTime, formatPresence, sameDay, shortName, type Person } from "@/components/chat/chat-utils";

const PAGE = 50;
const POLL_MS = 10_000;
const GROUP_GAP_MS = 5 * 60_000;

function apiError(e: any, fallback: string) {
  return e?.response?.data?.message || e?.response?.data?.error || fallback;
}

function toPerson(p: ChatParticipantLite & { avatar_url?: string | null }): Person {
  return {
    user_id: p.user_id,
    name: p.display_name || `Сотрудник ${p.user_id}`,
    role_name: p.role_name,
    email: p.email,
    online: p.online,
    last_seen: p.last_seen,
    avatar_url: p.avatar_url,
  };
}

function normalize(m: Message): Message {
  return { ...m, attachments: m.attachments || [], reactions: m.reactions || [] };
}

function upsertSorted(list: Message[], incoming: Message[]): Message[] {
  const map = new Map<number, Message>();
  for (const m of list) map.set(m.id, m);
  for (const m of incoming) map.set(m.id, { ...map.get(m.id), ...normalize(m) });
  const real = [...map.values()].filter((m) => m.id > 0).sort((a, b) => a.id - b.id);
  const temp = [...map.values()].filter((m) => m.id <= 0);
  return [...real, ...temp];
}

// правка текста — и в самом сообщении, и в цитатах ответов на него
function applyEdit(list: Message[], id: number, text: string, editedAt?: string | null): Message[] {
  return list.map((x) => {
    if (x.id === id) return { ...x, text, edited_at: editedAt || new Date().toISOString() };
    if (x.reply_to?.id === id) return { ...x, reply_to: { ...x.reply_to, text } };
    return x;
  });
}

function lastTime(c: Chat) {
  const t = new Date(c.last_message_at || c.created_at || 0).getTime();
  return isNaN(t) || t < 946684800000 ? new Date(c.created_at || 0).getTime() || 0 : t;
}

type Confirm = { title: string; text: string; action: string; run: () => Promise<void> | void } | null;

export default function ChatPage() {
  const [meId, setMeId] = useState(0);
  const [isSysAdmin, setIsSysAdmin] = useState(false);

  const [chats, setChats] = useState<Chat[]>([]);
  const [chatsLoading, setChatsLoading] = useState(true);
  const [chatQuery, setChatQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [directory, setDirectory] = useState<DirectoryUser[]>([]);

  const [messages, setMessages] = useState<Message[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [unreadFromId, setUnreadFromId] = useState<number | null>(null);
  const [pins, setPins] = useState<ChatPin[]>([]);
  const [pinIdx, setPinIdx] = useState(0);
  const [typing, setTyping] = useState<Record<number, number>>({});
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [newBelow, setNewBelow] = useState(0);
  const [dragging, setDragging] = useState(false);

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [deleteMsg, setDeleteMsg] = useState<Message | null>(null);
  const [lightbox, setLightbox] = useState<{ images: MessageAttachment[]; index: number } | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoPersonId, setInfoPersonId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<ComposerHandle>(null);
  const stickRef = useRef(true);
  const pendingScroll = useRef<null | "bottom" | "unread" | { prevHeight: number; prevTop: number }>(null);
  const messagesRef = useRef<Message[]>([]);
  const selectedRef = useRef<number | null>(null);
  const meRef = useRef(0);
  const loadSeq = useRef(0);
  const olderBusy = useRef(false);
  const lastTypingSent = useRef(0);
  messagesRef.current = messages;
  selectedRef.current = selectedId;
  meRef.current = meId;

  // ---------- данные ----------

  const fetchChats = useCallback(async (silent = false) => {
    try {
      const list = await getChats();
      setChats((prev) => {
        const sel = selectedRef.current;
        return list.map((c) => {
          // в открытом чате непрочитанных нет — сервер может отстать на мгновение
          if (c.id === sel && document.visibilityState === "visible") return { ...c, unread_count: 0 };
          const old = prev.find((p) => p.id === c.id);
          return old && old.avatar_url && c.avatar_url === undefined ? { ...c, avatar_url: old.avatar_url } : c;
        });
      });
    } catch (e) {
      if (!silent) toast.error("Не удалось загрузить чаты");
    } finally {
      setChatsLoading(false);
    }
  }, []);

  useEffect(() => {
    const u = getCurrentUser() as any;
    setMeId(Number(u?.id || u?.user_id || 0));
    setIsSysAdmin(getRoleCode(u) === "system_admin");
    fetchChats();
    api.get("/chats/users", { params: { limit: 100 } })
      .then((res) => {
        const raw = res.data?.value || res.data || [];
        setDirectory((Array.isArray(raw) ? raw : []).map((u: any) => ({ ...toPerson(u), existing_personal_chat_id: u.existing_personal_chat_id })));
      })
      .catch(() => setDirectory([]));
    const fromUrl = Number(new URLSearchParams(window.location.search).get("chat") || 0);
    if (fromUrl) setSelectedId(fromUrl);
  }, [fetchChats]);

  useEffect(() => {
    const t = setInterval(() => fetchChats(true), POLL_MS);
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      fetchChats(true);
      const sel = selectedRef.current;
      const last = [...messagesRef.current].reverse().find((m) => m.id > 0);
      if (sel && last) markAsRead(sel, last.id).catch(() => {});
    };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [fetchChats]);

  // общий счётчик непрочитанных — для пункта «Чат» в меню
  useEffect(() => {
    if (chatsLoading) return;
    const count = chats.reduce((s, c) => s + (c.unread_count || 0), 0);
    window.dispatchEvent(new CustomEvent("kub:chat-unread", { detail: { count } }));
  }, [chats, chatsLoading]);

  const people = useMemo(() => {
    const map = new Map<number, Person>();
    for (const u of directory) map.set(u.user_id, u);
    for (const c of chats) {
      for (const p of c.member_profiles || []) map.set(p.user_id, { ...map.get(p.user_id), ...toPerson(p) });
      if (c.counterparty) map.set(c.counterparty.user_id, { ...map.get(c.counterparty.user_id), ...toPerson(c.counterparty) });
    }
    for (const m of messages) {
      if (m.sender_profile && !map.has(m.sender_id)) {
        map.set(m.sender_id, { user_id: m.sender_id, name: m.sender_profile.display_name, avatar_url: m.sender_profile.avatar_url });
      }
    }
    return map;
  }, [directory, chats, messages]);

  const selected = chats.find((c) => c.id === selectedId) || null;

  const otherId = useCallback(
    (c: Chat) => c.counterparty?.user_id ?? c.members?.find((id) => id !== meId) ?? 0,
    [meId],
  );
  const titleOf = useCallback(
    (c: Chat) => (c.is_group ? c.name || "Группа" : people.get(otherId(c))?.name || c.counterparty?.display_name || c.name || "Чат"),
    [people, otherId],
  );
  const avatarOf = useCallback(
    (c: Chat) => {
      if (c.is_group) return { src: c.avatar_url, seed: c.id, online: false };
      const p = people.get(otherId(c));
      return { src: p?.avatar_url, seed: otherId(c), online: !!p?.online };
    },
    [people, otherId],
  );

  const sortedChats = useMemo(() => {
    const q = chatQuery.trim().toLowerCase();
    return [...chats]
      .filter((c) => !q || titleOf(c).toLowerCase().includes(q))
      .sort((a, b) => lastTime(b) - lastTime(a));
  }, [chats, chatQuery, titleOf]);

  const patchChat = useCallback((id: number, patch: Partial<Chat>) => {
    setChats((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const bumpChat = useCallback((m: Message) => {
    setChats((prev) => prev.map((c) => {
      if (c.id !== m.chat_id) return c;
      const att = m.attachment_items?.[0]?.mime_type || "";
      const kind = !m.attachment_items?.length && !m.attachments?.length ? "" :
        att.startsWith("image/") ? "photo" : att.startsWith("video/") ? "video" : att.startsWith("audio/") ? "voice" : "file";
      return { ...c, last_message_text: m.text, last_message_at: m.created_at, last_message_sender_id: m.sender_id, last_message_kind: kind as Chat["last_message_kind"] };
    }));
  }, []);

  // ---------- открытие чата ----------

  useEffect(() => {
    if (!selectedId) return;
    const seq = ++loadSeq.current;
    const chat = chats.find((c) => c.id === selectedId);
    const unread = chat?.unread_count || 0;
    setMessages([]);
    setHasMore(false);
    setReplyTo(null);
    setEditing(null);
    setPins([]);
    setPinIdx(0);
    setTyping({});
    setSearchOpen(false);
    setSearchQ("");
    setSearchResults(null);
    setNewBelow(0);
    setAtBottom(true);
    setUnreadFromId(null);
    setMsgLoading(true);
    try { window.history.replaceState(null, "", `/chat?chat=${selectedId}`); } catch { /* ignore */ }

    getMessages(selectedId, PAGE)
      .then((list) => {
        if (seq !== loadSeq.current) return;
        const msgs = list.map(normalize);
        // первое непрочитанное — среди чужих сообщений с конца
        let firstUnread: number | null = null;
        if (unread > 0) {
          const others = msgs.filter((m) => m.sender_id !== meRef.current && !m.is_deleted);
          const idx = others.length - unread;
          firstUnread = others[Math.max(0, idx)]?.id ?? null;
        }
        setUnreadFromId(firstUnread);
        pendingScroll.current = firstUnread ? "unread" : "bottom";
        stickRef.current = !firstUnread;
        setMsgLoading(false);
        setMessages(msgs);
        setHasMore(list.length >= PAGE);
        const last = [...msgs].reverse().find((m) => m.id > 0);
        if (last) markAsRead(selectedId, last.id).catch(() => {});
        patchChat(selectedId, { unread_count: 0 });
      })
      .catch((e) => {
        if (seq === loadSeq.current) toast.error(apiError(e, "Не удалось загрузить сообщения"));
      })
      .finally(() => seq === loadSeq.current && setMsgLoading(false));

    getPins(selectedId).then((p) => seq === loadSeq.current && setPins(p)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // ---------- прокрутка ----------

  useLayoutEffect(() => {
    const el = scrollRef.current;
    const ps = pendingScroll.current;
    if (!el || !ps || msgLoading) return;
    pendingScroll.current = null;
    if (ps === "bottom") el.scrollTop = el.scrollHeight;
    else if (ps === "unread") {
      const d = document.getElementById("unread-divider");
      if (d) el.scrollTop = d.offsetTop - 60;
      else el.scrollTop = el.scrollHeight;
    } else el.scrollTop = el.scrollHeight - ps.prevHeight + ps.prevTop;
  }, [messages, msgLoading, !!selected]);

  // картинки догружаются и меняют высоту — держимся низа, если были внизу
  useEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (stickRef.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(content);
    return () => ro.disconnect();
  }, [selectedId, !!selected, msgLoading]);

  const scrollToBottom = (smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    setNewBelow(0);
  };

  const loadOlder = useCallback(async () => {
    const chatId = selectedRef.current;
    if (!chatId || olderBusy.current) return;
    const first = messagesRef.current.find((m) => m.id > 0);
    if (!first) return;
    olderBusy.current = true;
    setLoadingOlder(true);
    try {
      const older = await getMessages(chatId, PAGE, first.id);
      if (chatId !== selectedRef.current) return;
      const el = scrollRef.current;
      if (el) pendingScroll.current = { prevHeight: el.scrollHeight, prevTop: el.scrollTop };
      setMessages((prev) => upsertSorted(prev, older));
      setHasMore(older.length >= PAGE);
    } catch {
      /* попробуем при следующей прокрутке */
    } finally {
      olderBusy.current = false;
      setLoadingOlder(false);
    }
  }, []);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    const bottom = dist < 80;
    stickRef.current = bottom;
    if (bottom !== atBottom) setAtBottom(bottom);
    if (bottom && newBelow) setNewBelow(0);
    if (el.scrollTop < 150 && hasMore && !olderBusy.current) loadOlder();
  };

  const jumpTo = useCallback(async (id: number) => {
    const chatId = selectedRef.current;
    if (!chatId) return;
    let found = messagesRef.current.some((m) => m.id === id);
    if (!found) {
      // догружаем историю, пока не найдём (до 20 страниц)
      let acc = messagesRef.current;
      let more = true;
      for (let i = 0; i < 20 && more && !found; i++) {
        const first = acc.find((m) => m.id > 0);
        if (!first || first.id < id) break;
        const older = await getMessages(chatId, PAGE, first.id).catch(() => [] as Message[]);
        more = older.length >= PAGE;
        acc = upsertSorted(acc, older);
        found = acc.some((m) => m.id === id);
      }
      if (chatId !== selectedRef.current) return;
      setMessages(acc);
      setHasMore(more);
    }
    if (!found) {
      toast.info("Сообщение не найдено");
      return;
    }
    stickRef.current = false;
    setTimeout(() => {
      // Сразу ставим сообщение в центр окна (плавная прокрутка в фоновой
      // вкладке может не доиграть, и чат остаётся внизу).
      const el = document.getElementById(`msg-${id}`);
      const sc = scrollRef.current;
      if (el && sc) {
        stickRef.current = false;
        const r = el.getBoundingClientRect();
        const s = sc.getBoundingClientRect();
        sc.scrollTop += r.top - s.top - (sc.clientHeight - r.height) / 2;
      }
      setHighlightId(id);
      setTimeout(() => setHighlightId((h) => (h === id ? null : h)), 1800);
    }, 60);
  }, []);

  // ---------- сокет ----------

  const onSocket = useCallback((data: any) => {
    if (!data || typeof data !== "object") return;
    const chatId = selectedRef.current;
    const me = meRef.current;
    switch (data.type) {
      case undefined:
      case "message": {
        if (!data.id || !data.chat_id) return;
        const m = normalize(data as Message);
        bumpChat(m);
        if (m.chat_id !== chatId) return;
        const exists = messagesRef.current.some((x) => x.id === m.id);
        setMessages((prev) => upsertSorted(prev, [m]));
        if (m.sender_id !== me) {
          setTyping((t) => { const n = { ...t }; delete n[m.sender_id]; return n; });
          if (document.visibilityState === "visible") markAsRead(m.chat_id, m.id).catch(() => {});
          else patchChat(m.chat_id, { unread_count: 0 });
          if (!exists && !stickRef.current) setNewBelow((n) => n + 1);
        }
        return;
      }
      case "message:updated": {
        const m = data.message as Message;
        if (!m || data.chat_id !== chatId) return;
        setMessages((prev) => applyEdit(prev, m.id, m.text, m.edited_at));
        return;
      }
      case "message:deleted": {
        if (data.chat_id !== chatId) return;
        setMessages((prev) => prev.map((x) => (x.id === data.message_id ? { ...x, is_deleted: true, text: "", attachments: [], attachment_items: [], reactions: [] } : x)));
        setPins((p) => p.filter((x) => x.message_id !== data.message_id));
        return;
      }
      case "message:reactions": {
        if (data.chat_id !== chatId) return;
        setMessages((prev) => prev.map((x) => (x.id === data.message_id ? { ...x, reactions: data.reactions || [] } : x)));
        return;
      }
      case "message:pinned":
      case "message:unpinned": {
        if (data.chat_id !== chatId) return;
        const pinned = data.type === "message:pinned";
        setMessages((prev) => prev.map((x) => (x.id === data.message_id ? { ...x, is_pinned: pinned } : x)));
        getPins(data.chat_id).then((p) => selectedRef.current === data.chat_id && setPins(p)).catch(() => {});
        return;
      }
      case "chat:read": {
        if (data.chat_id !== chatId || data.user_id === me) return;
        const upTo = Number(data.last_read_message_id || 0);
        setMessages((prev) => prev.map((x) => (x.sender_id === me && x.id > 0 && x.id <= upTo && !x.is_read ? { ...x, is_read: true } : x)));
        return;
      }
      case "typing": {
        if (data.chat_id !== chatId || data.user_id === me) return;
        setTyping((t) => ({ ...t, [data.user_id]: Date.now() + 4000 }));
        return;
      }
      case "chat:updated": {
        const patch: Partial<Chat> = {};
        if (typeof data.name === "string") patch.name = data.name;
        if (typeof data.avatar_url === "string") patch.avatar_url = data.avatar_url;
        patchChat(data.chat_id, patch);
        return;
      }
      default:
        return;
    }
  }, [bumpChat, patchChat]);

  const { send: wsSend } = useChatSocket(selectedId, onSocket);

  // «печатает…» гаснет через 4 с без новых сигналов
  useEffect(() => {
    if (!Object.keys(typing).length) return;
    const t = setInterval(() => {
      setTyping((cur) => {
        const now = Date.now();
        const next = Object.fromEntries(Object.entries(cur).filter(([, exp]) => exp > now));
        return Object.keys(next).length === Object.keys(cur).length ? cur : next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [typing]);

  const onTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSent.current < 3000) return;
    lastTypingSent.current = now;
    wsSend({ type: "typing" });
  }, [wsSend]);

  // ---------- действия ----------

  const myRole = selected?.my_role || (selected?.creator_id === meId ? "owner" : "member");
  const isManager = myRole === "owner" || myRole === "admin";
  const canManageGroup = !!selected?.is_group && (isManager || isSysAdmin);
  const canPin = !!selected && (!selected.is_group || isManager || isSysAdmin);

  const handleSend = useCallback(async ({ text, files, mentionIds }: { text: string; files: File[]; mentionIds: number[] }) => {
    const chatId = selectedRef.current;
    if (!chatId) return false;
    const quote = replyTo;
    const tempId = -Date.now();
    const temp: Message = {
      id: tempId,
      chat_id: chatId,
      sender_id: meRef.current,
      text: text || (files.length ? `📎 Отправка файлов: ${files.length}…` : ""),
      attachments: [],
      created_at: new Date().toISOString(),
      pending: true,
      reply_to_id: quote?.id,
      reply_to: quote ? {
        id: quote.id, sender_id: quote.sender_id, sender_name: people.get(quote.sender_id)?.name || "",
        text: quote.text, is_deleted: false,
      } : null,
      mention_ids: mentionIds,
    };
    setReplyTo(null);
    setUnreadFromId(null);
    pendingScroll.current = "bottom";
    stickRef.current = true;
    setMessages((prev) => [...prev, temp]);
    try {
      const atts: MessageAttachment[] = [];
      for (const f of files) atts.push(await uploadAttachment(chatId, f));
      const res = await sendMessage(chatId, {
        text,
        attachments: atts.map((a) => a.url),
        attachment_ids: atts.map((a) => a.id),
        reply_to_id: quote?.id,
        mention_ids: mentionIds.length ? mentionIds : undefined,
      });
      if (selectedRef.current === chatId) {
        setMessages((prev) => upsertSorted(prev.filter((m) => m.id !== tempId), [res]));
      }
      bumpChat(normalize(res));
      return true;
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (quote) setReplyTo(quote);
      toast.error(apiError(e, "Сообщение не отправлено"));
      return false;
    }
  }, [replyTo, people, bumpChat]);

  const handleVoice = useCallback((file: File) => {
    handleSend({ text: "", files: [file], mentionIds: [] });
  }, [handleSend]);

  const handleEditSave = useCallback(async (text: string) => {
    const chatId = selectedRef.current;
    const target = editing;
    if (!chatId || !target) return false;
    try {
      const res = await editMessage(chatId, target.id, text);
      setMessages((prev) => applyEdit(prev, target.id, res?.text ?? text, res?.edited_at));
      return true;
    } catch (e) {
      toast.error(apiError(e, "Не удалось изменить сообщение"));
      return false;
    }
  }, [editing]);

  const doDelete = async (m: Message, forMe: boolean) => {
    const chatId = selectedRef.current;
    if (!chatId) return;
    try {
      await deleteMessage(chatId, m.id, forMe);
      if (forMe) setMessages((prev) => prev.filter((x) => x.id !== m.id));
      else setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, is_deleted: true, text: "", attachments: [], attachment_items: [], reactions: [] } : x)));
      if (editing?.id === m.id) setEditing(null);
      if (replyTo?.id === m.id) setReplyTo(null);
    } catch (e) {
      toast.error(apiError(e, "Не удалось удалить сообщение"));
    } finally {
      setDeleteMsg(null);
    }
  };

  const canDeleteForAll = (m: Message) => m.sender_id === meId || isManager;
  // пока окно удаления закрывается, показываем в нём то же сообщение
  const lastDeleteRef = useRef<Message | null>(null);
  if (deleteMsg) lastDeleteRef.current = deleteMsg;
  const shownDelete = deleteMsg || lastDeleteRef.current;

  const actions: MessageActions = useMemo(() => ({
    onReply: (m) => { setEditing(null); setReplyTo(m); },
    onForward: (m) => setForwardMsg(m),
    onEdit: (m) => { setReplyTo(null); setEditing(m); },
    onDelete: (m) => setDeleteMsg(m),
    onPin: async (m) => {
      const chatId = selectedRef.current;
      if (!chatId) return;
      try {
        if (m.is_pinned) await unpinMessage(chatId, m.id);
        else await pinMessage(chatId, m.id);
        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, is_pinned: !m.is_pinned } : x)));
        setPins(await getPins(chatId));
        setPinIdx(0);
      } catch (e) {
        toast.error(apiError(e, "Не удалось закрепить"));
      }
    },
    onReact: async (m, emoji) => {
      const chatId = selectedRef.current;
      if (!chatId || m.id <= 0) return;
      const mine = (m.reactions || []).find((r) => r.user_ids.includes(meRef.current))?.emoji;
      try {
        const reactions = mine === emoji ? await removeReaction(chatId, m.id) : await reactToMessage(chatId, m.id, emoji);
        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, reactions } : x)));
      } catch (e) {
        toast.error(apiError(e, "Не удалось поставить реакцию"));
      }
    },
    onCopy: (m) => {
      navigator.clipboard?.writeText(m.text || "").then(() => toast.success("Текст скопирован")).catch(() => {});
    },
    onJumpTo: (id) => jumpTo(id),
    onOpenImage: (att) => {
      const images = messagesRef.current
        .filter((m) => !m.is_deleted)
        .flatMap((m) => (m.attachment_items || []).filter((a) => a.mime_type.startsWith("image/")));
      const index = Math.max(0, images.findIndex((a) => a.url === att.url));
      setLightbox({ images: images.length ? images : [att], index });
    },
    onOpenProfile: (userId) => { setInfoPersonId(userId); setInfoOpen(true); },
  }), [jumpTo]);

  const editLast = () => {
    const last = [...messagesRef.current].reverse().find((m) => m.sender_id === meId && !m.is_deleted && m.text && !m.forwarded_from_user_id && m.id > 0);
    if (last) { setReplyTo(null); setEditing(last); }
  };

  const forwardTo = async (chatIds: number[]) => {
    if (!forwardMsg) return;
    let ok = 0;
    for (const id of chatIds) {
      try {
        const res = await sendMessage(id, { text: "", attachments: [], forward_message_id: forwardMsg.id });
        ok++;
        bumpChat(normalize(res));
        if (id === selectedRef.current) {
          pendingScroll.current = "bottom";
          setMessages((prev) => upsertSorted(prev, [res]));
        }
      } catch (e) {
        toast.error(apiError(e, "Не удалось переслать"));
      }
    }
    if (ok) toast.success(ok === 1 ? "Сообщение переслано" : `Переслано в ${ok} чата`);
    setForwardMsg(null);
  };

  const openPersonal = async (u: DirectoryUser) => {
    try {
      const existing = u.existing_personal_chat_id || chats.find((c) => !c.is_group && c.members?.includes(u.user_id))?.id;
      if (existing) {
        if (!chats.some((c) => c.id === existing)) await fetchChats(true);
        setSelectedId(existing);
      } else {
        const chat = await createPersonalChat({ user_id: u.user_id });
        await fetchChats(true);
        setSelectedId(chat.id);
      }
      setNewChatOpen(false);
    } catch (e) {
      toast.error(apiError(e, "Не удалось открыть чат"));
    }
  };

  const createGroup = async (name: string, ids: number[]) => {
    try {
      const chat = await createGroupChat({ name, members: ids });
      await fetchChats(true);
      setSelectedId(chat.id);
      setNewChatOpen(false);
      toast.success("Группа создана");
    } catch (e) {
      toast.error(apiError(e, "Не удалось создать группу"));
    }
  };

  const addToGroup = async (ids: number[]) => {
    if (!selected) return;
    try {
      await addMembers(selected.id, { members: ids });
      patchChat(selected.id, { members: [...new Set([...(selected.members || []), ...ids])] });
      fetchChats(true);
      setAddOpen(false);
      toast.success("Участники добавлены");
    } catch (e) {
      toast.error(apiError(e, "Не удалось добавить участников"));
    }
  };

  const askRemoveMember = (userId: number) => {
    if (!selected) return;
    const chatId = selected.id;
    setConfirm({
      title: "Удалить из группы?",
      text: `${people.get(userId)?.name || "Сотрудник"} больше не увидит переписку группы.`,
      action: "Удалить",
      run: async () => {
        try {
          await removeMember(chatId, userId);
          setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, members: c.members.filter((x) => x !== userId) } : c)));
          fetchChats(true);
        } catch (e) {
          toast.error(apiError(e, "Не удалось удалить участника"));
        }
      },
    });
  };

  const askLeave = () => {
    if (!selected) return;
    const chatId = selected.id;
    setConfirm({
      title: "Покинуть группу?",
      text: "Вы перестанете получать сообщения этой группы.",
      action: "Покинуть",
      run: async () => {
        try {
          await leaveChat(chatId);
          setChats((prev) => prev.filter((c) => c.id !== chatId));
          setSelectedId(null);
          setInfoOpen(false);
        } catch (e) {
          toast.error(apiError(e, "Не удалось выйти из группы"));
        }
      },
    });
  };

  const askDeleteChat = () => {
    if (!selected) return;
    const chatId = selected.id;
    setConfirm({
      title: "Удалить чат?",
      text: "Переписка будет удалена для всех участников. Отменить это нельзя.",
      action: "Удалить чат",
      run: async () => {
        try {
          await deleteChat(chatId);
          setChats((prev) => prev.filter((c) => c.id !== chatId));
          setSelectedId(null);
        } catch (e) {
          toast.error(apiError(e, "Не удалось удалить чат"));
        }
      },
    });
  };

  // поиск по сообщениям открытого чата
  useEffect(() => {
    if (!searchOpen || !selectedId) return;
    const q = searchQ.trim();
    if (q.length < 2) { setSearchResults(null); return; }
    const t = setTimeout(() => {
      searchMessages(selectedId, q).then(setSearchResults).catch(() => setSearchResults([]));
    }, 350);
    return () => clearTimeout(t);
  }, [searchQ, searchOpen, selectedId]);

  // ---------- вывод ----------

  const typingNames = Object.keys(typing).map((id) => shortName(people.get(Number(id))?.name) || "Кто-то");
  const counterparty = selected && !selected.is_group ? people.get(otherId(selected)) : undefined;
  const memberPeople = (selected?.members || []).map((id) => people.get(id) || { user_id: id, name: `Сотрудник ${id}` });
  const onlineMembers = memberPeople.filter((p) => p.online || p.user_id === meId).length;

  let statusLine = "";
  if (selected) {
    if (typingNames.length) {
      statusLine = selected.is_group ? `${typingNames.join(", ")} печата${typingNames.length > 1 ? "ют" : "ет"}…` : "печатает…";
    } else if (selected.is_group) {
      const n = selected.members?.length || 0;
      statusLine = `${n} участн${n % 10 === 1 && n % 100 !== 11 ? "ик" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "ика" : "иков"}${onlineMembers ? `, ${onlineMembers} в сети` : ""}`;
    } else {
      statusLine = formatPresence(counterparty?.online, counterparty?.last_seen);
    }
  }

  const sortedPins = [...pins].sort((a, b) => new Date(b.pinned_at).getTime() - new Date(a.pinned_at).getTime());
  const currentPin = sortedPins.length ? sortedPins[pinIdx % sortedPins.length] : null;

  const previewOf = (c: Chat) => {
    const kind = kindLabel(c.last_message_kind || "");
    const body = c.last_message_text ? (kind ? `${kind.split(" ")[0]} ${c.last_message_text}` : c.last_message_text) : kind;
    if (!body) return c.last_message_at && lastTime(c) > new Date(c.created_at).getTime() ? "Сообщение удалено" : "Нет сообщений";
    if (c.last_message_sender_id === meId) return `Вы: ${body}`;
    if (c.is_group && c.last_message_sender_id) {
      const n = shortName(people.get(c.last_message_sender_id)?.name);
      if (n) return `${n}: ${body}`;
    }
    return body;
  };

  const infoPerson = infoPersonId ? people.get(infoPersonId) || null : selected && !selected.is_group ? counterparty || null : null;

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      {/* ===== список чатов ===== */}
      <aside className={cn("min-h-0 w-full flex-col border-r border-gray-200 md:flex md:w-80 lg:w-96", selectedId ? "hidden" : "flex")}>
        <div className="flex items-center gap-2 border-b border-gray-200 p-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input className="h-9 rounded-full bg-gray-50 pl-9" placeholder="Поиск чатов" value={chatQuery} onChange={(e) => setChatQuery(e.target.value)} />
          </div>
          <Button size="icon" className="h-9 w-9 shrink-0 rounded-full" title="Новый чат" onClick={() => setNewChatOpen(true)}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {chatsLoading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
          ) : sortedChats.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-gray-500">
              {chatQuery ? "Ничего не нашли" : "Чатов пока нет"}
              {!chatQuery && <Button variant="link" className="block w-full" onClick={() => setNewChatOpen(true)}>Начать переписку</Button>}
            </div>
          ) : (
            sortedChats.map((c) => {
              const a = avatarOf(c);
              const active = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={cn("flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors", active ? "bg-blue-50" : "hover:bg-gray-50")}
                >
                  <ChatAvatar src={a.src} name={titleOf(c)} seed={a.seed} group={c.is_group} online={a.online} size={48} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900">{titleOf(c)}</span>
                      <span className={cn("shrink-0 text-xs", c.unread_count ? "text-blue-600" : "text-gray-400")}>{formatListTime(c.last_message_at)}</span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      {c.id !== selectedId && getDraft(c.id) ? (
                        <span className="min-w-0 flex-1 truncate text-sm text-gray-500">
                          <span className="text-red-500">Черновик: </span>{getDraft(c.id)}
                        </span>
                      ) : (
                        <span className="min-w-0 flex-1 truncate text-sm text-gray-500">{previewOf(c)}</span>
                      )}
                      {c.unread_count > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] font-semibold text-white">
                          {c.unread_count > 99 ? "99+" : c.unread_count}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* ===== переписка ===== */}
      <section
        className={cn("relative min-h-0 min-w-0 flex-1 flex-col bg-[#eef2f7] dark:bg-background md:flex", selectedId ? "flex" : "hidden")}
        onDragOver={(e) => { if (selected && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }}
        onDrop={(e) => {
          if (!selected) return;
          e.preventDefault();
          setDragging(false);
          const files = Array.from(e.dataTransfer.files || []);
          if (files.length) composerRef.current?.addFiles(files);
        }}
      >
        {!selected ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-gray-500">
            {selectedId && chatsLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : (
              <>
                <MessageCircle className="h-12 w-12 text-gray-300" />
                <p className="text-sm">Выберите чат или начните новый</p>
                <Button variant="outline" onClick={() => setNewChatOpen(true)}><Plus className="mr-2 h-4 w-4" />Новый чат</Button>
              </>
            )}
          </div>
        ) : (
          <>
            {/* шапка */}
            <header className="flex items-center gap-2 border-b border-gray-200 bg-white px-2 py-2 sm:px-3">
              <Button size="icon" variant="ghost" className="h-9 w-9 md:hidden" onClick={() => setSelectedId(null)}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => { setInfoPersonId(null); setInfoOpen(true); }}>
                <ChatAvatar {...avatarOf(selected)} name={titleOf(selected)} group={selected.is_group} size={40} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-gray-900">{titleOf(selected)}</span>
                  <span className={cn("block truncate text-xs", typingNames.length || counterparty?.online ? "text-blue-600" : "text-gray-500")}>
                    {statusLine}
                  </span>
                </span>
              </button>
              <Button size="icon" variant="ghost" className="h-9 w-9" title="Поиск по чату" onClick={() => setSearchOpen((v) => !v)}>
                <Search className="h-5 w-5 text-gray-500" />
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="icon" variant="ghost" className="h-9 w-9"><MoreVertical className="h-5 w-5 text-gray-500" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => { setInfoPersonId(null); setInfoOpen(true); }}>
                    <Info className="mr-2 h-4 w-4" />{selected.is_group ? "О группе" : "О сотруднике"}
                  </DropdownMenuItem>
                  {canManageGroup && (
                    <DropdownMenuItem onClick={() => setAddOpen(true)}><UserPlus className="mr-2 h-4 w-4" />Добавить участников</DropdownMenuItem>
                  )}
                  {selected.is_group && (
                    <DropdownMenuItem onClick={askLeave}><LogOut className="mr-2 h-4 w-4" />Покинуть группу</DropdownMenuItem>
                  )}
                  {(!selected.is_group || myRole === "owner" || isSysAdmin) && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={askDeleteChat}>
                        <Trash2 className="mr-2 h-4 w-4" />Удалить чат
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </header>

            {/* поиск по сообщениям */}
            {searchOpen && (
              <div className="relative z-10 border-b border-gray-200 bg-white px-3 py-2">
                <div className="flex items-center gap-2">
                  <Search className="h-4 w-4 shrink-0 text-gray-400" />
                  <input
                    autoFocus
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    onKeyDown={(e) => e.key === "Escape" && setSearchOpen(false)}
                    placeholder="Поиск сообщений"
                    className="flex-1 bg-transparent text-sm outline-none"
                  />
                  <button type="button" className="rounded-full p-1 text-gray-400 hover:bg-gray-100" onClick={() => { setSearchOpen(false); setSearchQ(""); }}>
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {searchResults && (
                  <div className="absolute left-0 right-0 top-full max-h-80 overflow-y-auto border-b border-gray-200 bg-white shadow-lg">
                    {searchResults.length === 0 ? (
                      <p className="px-4 py-3 text-sm text-gray-500">Ничего не нашли</p>
                    ) : searchResults.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="block w-full px-4 py-2 text-left hover:bg-gray-50"
                        onClick={() => { setSearchOpen(false); jumpTo(m.id); }}
                      >
                        <span className="flex justify-between text-xs text-gray-500">
                          <span className="font-medium text-gray-700">{m.sender_id === meId ? "Вы" : people.get(m.sender_id)?.name || "Сотрудник"}</span>
                          <span>{formatListTime(m.created_at)}</span>
                        </span>
                        <span className="block truncate text-sm">{m.text}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* закреплённое */}
            {currentPin && (
              <div className="flex items-center gap-2 border-b border-gray-200 bg-white px-3 py-1.5">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  onClick={() => { jumpTo(currentPin.message_id); setPinIdx((i) => i + 1); }}
                >
                  <div className="flex h-8 flex-col gap-0.5">
                    {sortedPins.slice(0, 4).map((p, i) => (
                      <span key={p.message_id} className={cn("w-0.5 flex-1 rounded-full", i === pinIdx % sortedPins.length ? "bg-blue-600" : "bg-blue-200")} />
                    ))}
                  </div>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-blue-700">
                      Закреплённое{sortedPins.length > 1 ? ` ${(pinIdx % sortedPins.length) + 1} из ${sortedPins.length}` : ""}
                    </span>
                    <span className="block truncate text-sm text-gray-700">{currentPin.text || kindLabel(currentPin.attachment_kind) || "Сообщение"}</span>
                  </span>
                </button>
                {canPin && (
                  <button
                    type="button"
                    title="Открепить"
                    className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                    onClick={() => actions.onPin({ id: currentPin.message_id, is_pinned: true } as Message)}
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {/* сообщения */}
            <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3 sm:px-4">
              <div ref={contentRef} className="mx-auto flex min-h-full max-w-4xl flex-col justify-end">
                {loadingOlder && <div className="flex justify-center py-2"><Loader2 className="h-4 w-4 animate-spin text-gray-400" /></div>}
                {msgLoading ? (
                  <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
                ) : messages.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center">
                    <p className="rounded-full bg-white/80 px-4 py-2 text-sm text-gray-500">Сообщений пока нет — напишите первым</p>
                  </div>
                ) : (
                  messages.map((m, i) => {
                    const prev = messages[i - 1];
                    const next = messages[i + 1];
                    const d = new Date(m.created_at);
                    const newDay = !prev || !sameDay(new Date(prev.created_at), d);
                    const gapPrev = prev ? d.getTime() - new Date(prev.created_at).getTime() : Infinity;
                    const showSender = newDay || !prev || prev.sender_id !== m.sender_id || gapPrev > GROUP_GAP_MS;
                    const tail = !next || next.sender_id !== m.sender_id || !sameDay(new Date(next.created_at), d) ||
                      new Date(next.created_at).getTime() - d.getTime() > GROUP_GAP_MS;
                    return (
                      <div key={m.id}>
                        {newDay && (
                          <div className="sticky top-0 z-[1] my-3 flex justify-center">
                            <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-gray-600 shadow-sm">{formatDayLabel(d)}</span>
                          </div>
                        )}
                        {m.id === unreadFromId && (
                          <div id="unread-divider" className="my-3 flex items-center gap-3">
                            <span className="h-px flex-1 bg-blue-200" />
                            <span className="text-xs font-medium text-blue-600">Непрочитанные сообщения</span>
                            <span className="h-px flex-1 bg-blue-200" />
                          </div>
                        )}
                        <MessageBubble
                          msg={m}
                          mine={m.sender_id === meId}
                          meId={meId}
                          isGroup={selected.is_group}
                          showSender={showSender}
                          tail={tail}
                          sender={people.get(m.sender_id)}
                          people={people}
                          canDeleteForAll={canDeleteForAll(m)}
                          canPin={canPin}
                          highlighted={highlightId === m.id}
                          actions={actions}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {!atBottom && messages.length > 0 && (
              <button
                type="button"
                title="Вниз"
                onClick={() => scrollToBottom()}
                className="absolute bottom-24 right-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-md hover:bg-gray-50"
              >
                {newBelow > 0 ? (
                  <>
                    <ChevronDown className="h-5 w-5" />
                    <span className="absolute -top-2 left-1/2 flex h-5 min-w-5 -translate-x-1/2 items-center justify-center rounded-full bg-blue-600 px-1 text-[11px] font-semibold text-white">{newBelow}</span>
                  </>
                ) : <ArrowDown className="h-5 w-5" />}
              </button>
            )}

            {dragging && (
              <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-blue-400 bg-blue-50/80 text-sm font-medium text-blue-700">
                Отпустите, чтобы прикрепить файлы
              </div>
            )}

            <ChatComposer
              key={selected.id}
              ref={composerRef}
              chatId={selected.id}
              isGroup={selected.is_group}
              members={memberPeople.filter((p) => p.user_id !== meId)}
              replyTo={replyTo}
              editing={editing}
              replyName={replyTo ? (replyTo.sender_id === meId ? "себе" : people.get(replyTo.sender_id)?.name) : undefined}
              onCancel={() => { setReplyTo(null); setEditing(null); }}
              onSend={handleSend}
              onEditSave={handleEditSave}
              onVoice={handleVoice}
              onTyping={onTyping}
              onEditLast={editLast}
            />
          </>
        )}
      </section>

      {/* ===== диалоги ===== */}
      <NewChatDialog
        open={newChatOpen}
        onOpenChange={setNewChatOpen}
        users={directory}
        meId={meId}
        onPersonal={openPersonal}
        onGroup={createGroup}
      />
      <AddMembersDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        users={directory}
        excludeIds={[meId, ...(selected?.members || [])]}
        onAdd={addToGroup}
      />
      <ForwardDialog
        open={!!forwardMsg}
        onOpenChange={(v) => !v && setForwardMsg(null)}
        chats={sortedChats}
        titleOf={titleOf}
        avatarOf={avatarOf}
        onForward={forwardTo}
      />
      <ChatInfoDialog
        open={infoOpen}
        onOpenChange={(v) => { setInfoOpen(v); if (!v) setInfoPersonId(null); }}
        chat={selected}
        person={infoPerson}
        people={people}
        meId={meId}
        canManage={canManageGroup}
        onAddMembers={() => setAddOpen(true)}
        onRemoveMember={askRemoveMember}
        onLeave={askLeave}
        onOpenPerson={(id) => setInfoPersonId(id)}
        onChanged={(patch) => selected && patchChat(selected.id, patch)}
      />

      <AlertDialog open={!!deleteMsg} onOpenChange={(v) => !v && setDeleteMsg(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить сообщение?</AlertDialogTitle>
            <AlertDialogDescription>
              {shownDelete && canDeleteForAll(shownDelete)
                ? "«У всех» — сообщение пропадёт у всех участников чата. «У себя» — только у вас."
                : "Сообщение пропадёт только у вас, у остальных участников оно останется."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <Button variant="outline" onClick={() => deleteMsg && doDelete(deleteMsg, true)}>Удалить у себя</Button>
            {shownDelete && canDeleteForAll(shownDelete) && (
              <Button className="bg-red-600 hover:bg-red-700" onClick={() => deleteMsg && doDelete(deleteMsg, false)}>Удалить у всех</Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirm} onOpenChange={(v) => !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={async () => { const c = confirm; setConfirm(null); await c?.run(); }}>
              {confirm?.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {lightbox && (
        <ImageLightbox
          images={lightbox.images}
          index={lightbox.index}
          onIndex={(index) => setLightbox((l) => (l ? { ...l, index } : l))}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
