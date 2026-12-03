"use client";

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { CornerUpLeft, FileText, Loader2, Paperclip, Pencil, Send, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Message } from "@/src/models/chat.model";
import { CHAT_FILE_ACCEPT, CHAT_MAX_FILE_BYTES, EmojiPicker, VoiceRecorder, formatFileSize, kindLabel } from "./chat-media";
import { ChatAvatar } from "./chat-avatar";
import type { Person } from "./chat-utils";

export type ComposerHandle = { addFiles: (files: File[]) => void; focus: () => void };

type Props = {
  chatId: number;
  isGroup: boolean;
  members: Person[]; // без меня — для @отметок
  replyTo: Message | null;
  editing: Message | null;
  replyName?: string;
  disabled?: boolean;
  onCancel: () => void;
  onSend: (p: { text: string; files: File[]; mentionIds: number[] }) => Promise<boolean>;
  onEditSave: (text: string) => Promise<boolean>;
  onVoice: (file: File) => void;
  onTyping: () => void;
  onEditLast: () => void;
};

// Черновики по чатам живут, пока открыта вкладка.
const drafts = new Map<number, string>();

/** Черновик чата — для подписи «Черновик: …» в списке чатов. */
export function getDraft(chatId: number) {
  return (drafts.get(chatId) || "").trim();
}

function attachmentText(m: Message) {
  const att = m.attachment_items?.[0];
  if (!att) return m.attachments?.length ? "Вложение" : "";
  const t = att.mime_type || "";
  return kindLabel(t.startsWith("image/") ? "photo" : t.startsWith("video/") ? "video" : t.startsWith("audio/") ? "voice" : "file");
}

export const ChatComposer = forwardRef<ComposerHandle, Props>(function ChatComposer(
  { chatId, isGroup, members, replyTo, editing, replyName, disabled, onCancel, onSend, onEditSave, onVoice, onTyping, onEditLast },
  ref,
) {
  const [text, setText] = useState(() => drafts.get(chatId) || "");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [mention, setMention] = useState<{ q: string; start: number } | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const mentioned = useRef(new Map<number, string>());
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const addFiles = (list: File[]) => {
    const ok = list.filter((f) => {
      if (f.size > CHAT_MAX_FILE_BYTES) {
        toast.error(`«${f.name}» больше ${formatFileSize(CHAT_MAX_FILE_BYTES)}`);
        return false;
      }
      return true;
    });
    if (ok.length) setFiles((prev) => [...prev, ...ok].slice(0, 10));
    taRef.current?.focus();
  };

  useImperativeHandle(ref, () => ({ addFiles, focus: () => taRef.current?.focus() }));

  useEffect(() => {
    const urls = files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : ""));
    setPreviews(urls);
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [files]);

  // при редактировании — подставить текст сообщения
  useEffect(() => {
    if (editing) {
      setText(editing.text || "");
      setFiles([]);
      requestAnimationFrame(() => {
        const ta = taRef.current;
        if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      });
    }
  }, [editing]);

  useEffect(() => {
    if (replyTo) taRef.current?.focus();
  }, [replyTo]);

  useEffect(() => {
    if (!editing) drafts.set(chatId, text);
  }, [chatId, text, editing]);

  // автовысота поля
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 180) + "px";
  }, [text]);

  const candidates = mention
    ? members.filter((m) => m.name.toLowerCase().includes(mention.q.toLowerCase())).slice(0, 6)
    : [];

  const detectMention = (value: string, caret: number) => {
    if (!isGroup) return setMention(null);
    const before = value.slice(0, caret);
    const m = /(^|\s)@([^\s@]{0,30})$/.exec(before);
    if (m) {
      setMention({ q: m[2], start: caret - m[2].length - 1 });
      setMentionIdx(0);
    } else setMention(null);
  };

  const pickMention = (p: Person) => {
    if (!mention) return;
    const ta = taRef.current;
    const caret = ta?.selectionStart ?? text.length;
    const insert = `@${p.name} `;
    const next = text.slice(0, mention.start) + insert + text.slice(caret);
    mentioned.current.set(p.user_id, p.name);
    setText(next);
    setMention(null);
    requestAnimationFrame(() => {
      const pos = mention.start + insert.length;
      ta?.focus();
      ta?.setSelectionRange(pos, pos);
    });
  };

  const reset = () => {
    setText("");
    setFiles([]);
    mentioned.current.clear();
    drafts.delete(chatId);
  };

  const submit = async () => {
    if (busy || disabled) return;
    const value = text.trim();
    if (editing) {
      if (!value) return;
      if (value === (editing.text || "").trim()) return onCancel();
      setBusy(true);
      const ok = await onEditSave(value);
      setBusy(false);
      if (ok) { setText(drafts.get(chatId) || ""); onCancel(); }
      return;
    }
    if (!value && files.length === 0) return;
    const mentionIds = [...mentioned.current.entries()].filter(([, n]) => value.includes(`@${n}`)).map(([id]) => id);
    const toSend = files;
    setBusy(true);
    reset();
    const ok = await onSend({ text: value, files: toSend, mentionIds });
    setBusy(false);
    if (!ok) { setText(value); setFiles(toSend); }
    taRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mention && candidates.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setMentionIdx((i) => (i + 1) % candidates.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setMentionIdx((i) => (i - 1 + candidates.length) % candidates.length); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pickMention(candidates[mentionIdx]); return; }
      if (e.key === "Escape") { e.preventDefault(); setMention(null); return; }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
      return;
    }
    if (e.key === "Escape" && (editing || replyTo)) {
      e.preventDefault();
      if (editing) setText(drafts.get(chatId) || "");
      onCancel();
      return;
    }
    if (e.key === "ArrowUp" && !text && !editing && files.length === 0) {
      e.preventDefault();
      onEditLast();
    }
  };

  const insertEmoji = (emoji: string) => {
    const ta = taRef.current;
    const start = ta?.selectionStart ?? text.length;
    const end = ta?.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      ta?.focus();
      ta?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const bar = editing || replyTo;
  const canSend = !!text.trim() || (!editing && files.length > 0);

  return (
    <div className="relative border-t border-gray-200 bg-white px-2 py-2 sm:px-3">
      {mention && candidates.length > 0 && (
        <div className="absolute bottom-full left-3 z-20 mb-1 w-72 overflow-hidden rounded-xl border bg-white py-1 shadow-lg">
          {candidates.map((p, i) => (
            <button
              key={p.user_id}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); pickMention(p); }}
              className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm", i === mentionIdx ? "bg-blue-50" : "hover:bg-gray-50")}
            >
              <ChatAvatar src={p.avatar_url} name={p.name} seed={p.user_id} size={26} />
              <span className="truncate">{p.name}</span>
            </button>
          ))}
        </div>
      )}

      {bar && (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-gray-50 px-2 py-1.5">
          {editing ? <Pencil className="h-4 w-4 shrink-0 text-blue-600" /> : <CornerUpLeft className="h-4 w-4 shrink-0 text-blue-600" />}
          <div className="min-w-0 flex-1 border-l-2 border-blue-500 pl-2 text-xs">
            <p className="font-semibold text-blue-700">{editing ? "Редактирование" : `Ответ ${replyName ? replyName : ""}`}</p>
            <p className="truncate text-gray-600">{bar.text || attachmentText(bar)}</p>
          </div>
          <button
            type="button"
            title="Отменить (Esc)"
            className="rounded-full p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
            onClick={() => { if (editing) setText(drafts.get(chatId) || ""); onCancel(); }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {files.length > 0 && (
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
          {files.map((f, i) => (
            <div key={`${f.name}-${i}`} className="relative shrink-0">
              {previews[i] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previews[i]} alt={f.name} className="h-16 w-16 rounded-lg border object-cover" />
              ) : (
                <div className="flex h-16 w-40 items-center gap-2 rounded-lg border bg-gray-50 px-2">
                  <FileText className="h-6 w-6 shrink-0 text-gray-400" />
                  <span className="min-w-0 text-xs">
                    <span className="block truncate font-medium">{f.name}</span>
                    <span className="text-gray-500">{formatFileSize(f.size)}</span>
                  </span>
                </div>
              )}
              <button
                type="button"
                title="Убрать"
                onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}
                className="absolute -right-1.5 -top-1.5 rounded-full bg-gray-700 p-0.5 text-white hover:bg-gray-900"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-end gap-1">
        {!editing && (
          <>
            <button
              type="button"
              title="Прикрепить файл, фото или GIF"
              disabled={disabled}
              onClick={() => fileRef.current?.click()}
              className="mb-0.5 rounded-full p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-50"
            >
              <Paperclip className="h-5 w-5" />
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={CHAT_FILE_ACCEPT}
              className="hidden"
              onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ""; addFiles(l); }}
            />
          </>
        )}
        <div className="flex min-w-0 flex-1 items-end rounded-2xl border border-gray-200 bg-gray-50 px-3 focus-within:border-blue-400 focus-within:bg-white">
          <textarea
            ref={taRef}
            rows={1}
            value={text}
            disabled={disabled}
            placeholder={editing ? "Измените сообщение" : "Сообщение"}
            onChange={(e) => {
              setText(e.target.value);
              detectMention(e.target.value, e.target.selectionStart);
              if (e.target.value) onTyping();
            }}
            onKeyDown={onKeyDown}
            onClick={(e) => detectMention(text, (e.target as HTMLTextAreaElement).selectionStart)}
            onPaste={(e) => {
              const pasted = Array.from(e.clipboardData.files || []);
              if (pasted.length && !editing) { e.preventDefault(); addFiles(pasted); }
            }}
            className="max-h-[180px] min-h-[40px] flex-1 resize-none bg-transparent py-2.5 text-sm outline-none placeholder:text-gray-400"
          />
          <EmojiPicker onPick={insertEmoji} className="mb-1" />
        </div>
        {canSend || editing ? (
          <button
            type="button"
            title={editing ? "Сохранить" : "Отправить (Enter)"}
            disabled={!canSend || busy || disabled}
            onClick={submit}
            className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? <Pencil className="h-4 w-4" /> : <Send className="h-4 w-4" />}
          </button>
        ) : (
          <div className="mb-0.5">
            <VoiceRecorder onRecorded={onVoice} disabled={disabled} />
          </div>
        )}
      </div>
    </div>
  );
});
