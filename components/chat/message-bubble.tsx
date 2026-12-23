"use client";

import { memo } from "react";
import {
  Check, CheckCheck, Clock, Copy, CornerUpLeft, Forward, MoreHorizontal, Pencil, Pin, PinOff, SmilePlus, Trash2,
} from "lucide-react";
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Message, MessageAttachment } from "@/src/models/chat.model";
import { cn } from "@/lib/utils";
import { ChatAttachmentView, EmojiGrid, kindLabel } from "./chat-media";
import { ChatAvatar } from "./chat-avatar";
import { escapeRegExp, formatTime, type Person } from "./chat-utils";

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "👌"];

export type MessageActions = {
  onReply: (m: Message) => void;
  onForward: (m: Message) => void;
  onEdit: (m: Message) => void;
  onDelete: (m: Message) => void;
  onPin: (m: Message) => void;
  onReact: (m: Message, emoji: string) => void;
  onCopy: (m: Message) => void;
  onJumpTo: (messageId: number) => void;
  onOpenImage: (att: MessageAttachment) => void;
  onOpenProfile: (userId: number) => void;
};

function attachmentsOf(msg: Message): MessageAttachment[] {
  if (msg.attachment_items && msg.attachment_items.length > 0) return msg.attachment_items;
  return (msg.attachments || []).map((url, i) => ({ id: "", url, file_name: `Вложение ${i + 1}`, mime_type: "", size_bytes: 0 }));
}

/** Текст с подсвеченными @отметками и ссылками. */
function RichText({ text, mentionNames, mine }: { text: string; mentionNames: string[]; mine: boolean }) {
  const tokens: string[] = [];
  const names = mentionNames.filter(Boolean).sort((a, b) => b.length - a.length).map((n) => "@" + escapeRegExp(n));
  const pattern = new RegExp(`(${[...names, "https?://[^\\s]+"].join("|")})`, "g");
  text.split(pattern).forEach((t) => t && tokens.push(t));
  return (
    <>
      {tokens.map((t, i) => {
        if (/^https?:\/\//.test(t)) {
          return (
            <a key={i} href={t} target="_blank" rel="noopener noreferrer" className={cn("underline break-all", mine ? "text-white" : "text-blue-600")}>
              {t}
            </a>
          );
        }
        if (t.startsWith("@") && names.some((n) => new RegExp(`^${n}$`).test(t))) {
          return (
            <span key={i} className={cn("rounded px-0.5 font-medium", mine ? "bg-[#fff]/20" : "bg-blue-50 text-blue-700")}>
              {t}
            </span>
          );
        }
        return <span key={i}>{t}</span>;
      })}
    </>
  );
}

type Props = {
  msg: Message;
  mine: boolean;
  meId: number;
  isGroup: boolean;
  showSender: boolean;
  tail: boolean;
  sender?: Person;
  people: Map<number, Person>;
  canDeleteForAll: boolean;
  canPin: boolean;
  highlighted: boolean;
  actions: MessageActions;
};

function MessageBubbleImpl({
  msg, mine, meId, isGroup, showSender, tail, sender, people, canDeleteForAll, canPin, highlighted, actions,
}: Props) {
  const deleted = !!msg.is_deleted;
  const atts = deleted ? [] : attachmentsOf(msg);
  const mentionsMe = !mine && (msg.mention_ids || []).includes(meId);
  const mentionNames = (msg.mention_ids || []).map((id) => people.get(id)?.name || "");
  const onlyMedia = !msg.text && atts.length > 0 && atts.every((a) => a.mime_type.startsWith("image/"));
  const canEdit = mine && !deleted && !!msg.text && !msg.forwarded_from_user_id && !msg.pending;

  const menuItems = (Item: typeof ContextMenuItem | typeof DropdownMenuItem, Sep: typeof ContextMenuSeparator | typeof DropdownMenuSeparator) => (
    <>
      <div className="flex justify-between px-1 py-1">
        {QUICK_REACTIONS.slice(0, 6).map((e) => (
          <button
            key={e}
            type="button"
            className="rounded-full p-0.5 text-lg leading-none transition-transform hover:scale-125 hover:bg-gray-100"
            onClick={() => actions.onReact(msg, e)}
          >
            {e}
          </button>
        ))}
      </div>
      <Sep />
      <Item onClick={() => actions.onReply(msg)}><CornerUpLeft className="mr-2 h-4 w-4" />Ответить</Item>
      <Item onClick={() => actions.onForward(msg)}><Forward className="mr-2 h-4 w-4" />Переслать</Item>
      {msg.text && <Item onClick={() => actions.onCopy(msg)}><Copy className="mr-2 h-4 w-4" />Копировать текст</Item>}
      {canPin && (
        <Item onClick={() => actions.onPin(msg)}>
          {msg.is_pinned ? <><PinOff className="mr-2 h-4 w-4" />Открепить</> : <><Pin className="mr-2 h-4 w-4" />Закрепить</>}
        </Item>
      )}
      {canEdit && <Item onClick={() => actions.onEdit(msg)}><Pencil className="mr-2 h-4 w-4" />Редактировать</Item>}
      <Sep />
      <Item className="text-red-600 focus:text-red-600" onClick={() => actions.onDelete(msg)}>
        <Trash2 className="mr-2 h-4 w-4" />Удалить{canDeleteForAll ? "" : " у себя"}
      </Item>
    </>
  );

  const bubble = (
    <div
      className={cn(
        "relative max-w-full rounded-2xl text-sm shadow-sm transition-shadow",
        onlyMedia ? "p-1" : "px-3 py-2",
        mine ? "bg-blue-600 text-white" : "border border-gray-200 bg-white text-gray-900",
        tail && (mine ? "rounded-br-md" : "rounded-bl-md"),
        mentionsMe && "ring-2 ring-amber-300",
        highlighted && "ring-2 ring-blue-400 ring-offset-2",
      )}
    >
      {isGroup && showSender && !mine && sender && (
        <button
          type="button"
          onClick={() => actions.onOpenProfile(msg.sender_id)}
          className={cn("mb-0.5 block max-w-full truncate text-xs font-semibold text-blue-700 hover:underline", onlyMedia && "px-2 pt-1")}
        >
          {sender.name}
        </button>
      )}

      {msg.forwarded_from_user_id && !deleted && (
        <p className={cn("mb-1 flex items-center gap-1 text-xs italic", mine ? "text-blue-100" : "text-gray-500", onlyMedia && "px-2 pt-1")}>
          <Forward className="h-3 w-3" /> Переслано от {msg.forwarded_from_name || "сотрудника"}
        </p>
      )}

      {msg.reply_to && !deleted && (
        <button
          type="button"
          onClick={() => actions.onJumpTo(msg.reply_to!.id)}
          className={cn(
            "mb-1 block w-full rounded-md border-l-[3px] px-2 py-1 text-left text-xs",
            mine ? "border-white/70 bg-[#fff]/15" : "border-blue-500 bg-blue-50",
          )}
        >
          <span className={cn("block truncate font-semibold", mine ? "text-white" : "text-blue-700")}>
            {msg.reply_to.sender_name || "Сообщение"}
          </span>
          <span className={cn("block truncate", mine ? "text-blue-50" : "text-gray-600")}>
            {msg.reply_to.is_deleted ? "Сообщение удалено" : msg.reply_to.text || kindLabel(msg.reply_to.attachment_kind) || "Вложение"}
          </span>
        </button>
      )}

      {deleted ? (
        <p className={cn("italic", mine ? "text-blue-100" : "text-gray-400")}>Сообщение удалено<span className="inline-block w-12" /></p>
      ) : (
        <>
          {atts.length > 0 && (
            <div className={cn("space-y-1.5", msg.text && "mb-1")}>
              {atts.map((att, i) => (
                <ChatAttachmentView key={`${att.url}-${i}`} att={att} mine={mine} onOpenImage={actions.onOpenImage} />
              ))}
            </div>
          )}
          {msg.text && (
            <p className="whitespace-pre-wrap break-words leading-relaxed">
              <RichText text={msg.text} mentionNames={mentionNames} mine={mine} />
              {/* место под время, чтобы оно не налезало на текст */}
              <span className="inline-block w-16" />
            </p>
          )}
        </>
      )}

      <span
        className={cn(
          "absolute bottom-1 right-2 flex items-center gap-1 text-[10px] leading-none",
          onlyMedia ? "rounded-full bg-black/45 px-1.5 py-0.5 text-white" : mine ? "text-blue-100" : "text-gray-400",
        )}
      >
        {msg.is_pinned && <Pin className="h-2.5 w-2.5" />}
        {msg.edited_at && !deleted && <span>изм.</span>}
        {formatTime(msg.created_at)}
        {mine && !deleted && (msg.pending ? <Clock className="h-3 w-3" /> : msg.is_read ? <CheckCheck className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />)}
      </span>
    </div>
  );

  return (
    <div id={`msg-${msg.id}`} className={cn("group flex items-end gap-2", mine ? "flex-row-reverse" : "flex-row", tail ? "mb-2" : "mb-0.5")}>
      {isGroup && !mine && (
        <div className="w-8 shrink-0">
          {tail && sender && (
            <button type="button" onClick={() => actions.onOpenProfile(msg.sender_id)}>
              <ChatAvatar src={sender.avatar_url} name={sender.name} seed={msg.sender_id} size={32} />
            </button>
          )}
        </div>
      )}
      <div className={cn("flex min-w-0 max-w-[78%] flex-col md:max-w-[65%]", mine ? "items-end" : "items-start")}>
        <ContextMenu>
          <ContextMenuTrigger asChild disabled={deleted || msg.pending}>
            {bubble}
          </ContextMenuTrigger>
          <ContextMenuContent className="w-60">{menuItems(ContextMenuItem, ContextMenuSeparator)}</ContextMenuContent>
        </ContextMenu>

        {!deleted && msg.reactions && msg.reactions.length > 0 && (
          <div className={cn("mt-1 flex flex-wrap gap-1", mine ? "justify-end" : "justify-start")}>
            {msg.reactions.map((r) => {
              const meToo = r.user_ids.includes(meId);
              const who = r.user_ids.map((id) => people.get(id)?.name || "Сотрудник").join(", ");
              return (
                <button
                  key={r.emoji}
                  type="button"
                  title={who}
                  onClick={() => actions.onReact(msg, r.emoji)}
                  className={cn(
                    "flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors",
                    meToo ? "border-blue-300 bg-blue-50 text-blue-700" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50",
                  )}
                >
                  <span className="text-sm leading-none">{r.emoji}</span>
                  {r.user_ids.length}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!deleted && !msg.pending && (
        <div className="flex shrink-0 items-center gap-0.5 self-center opacity-0 transition-opacity group-hover:opacity-100">
          <button type="button" title="Ответить" className="rounded-full p-1.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700" onClick={() => actions.onReply(msg)}>
            <CornerUpLeft className="h-4 w-4" />
          </button>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" title="Реакция" className="rounded-full p-1.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700">
                <SmilePlus className="h-4 w-4" />
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" className="w-auto p-2">
              <div className="mb-2 flex gap-1">
                {QUICK_REACTIONS.map((e) => (
                  <button key={e} type="button" className="rounded-full p-1 text-2xl leading-none hover:scale-125 hover:bg-gray-100" onClick={() => actions.onReact(msg, e)}>
                    {e}
                  </button>
                ))}
              </div>
              <EmojiGrid onPick={(e) => actions.onReact(msg, e)} />
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" title="Ещё" className="rounded-full p-1.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align={mine ? "end" : "start"} className="w-60">
              {menuItems(DropdownMenuItem, DropdownMenuSeparator)}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}

export const MessageBubble = memo(MessageBubbleImpl);
