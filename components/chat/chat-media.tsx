"use client";

// Вложения, смайлики и голосовые во внутреннем чате (замечания 02.12.2026:
// сотрудники пересылали фото, видео и документы через телефоны — данные
// утекали; картинка открывалась отдельной вкладкой браузера). Файлы
// скачиваются только с токеном сотрудника, поэтому ссылки открываются через
// API, а не прямым адресом.

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileText, Mic, PlayCircle, Smile, Trash2, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import api from "@/src/api/index";
import type { MessageAttachment } from "@/src/models/chat.model";
import { cn } from "@/lib/utils";

/** Предел одного файла — как на сервере (nginx пропускает до 50 МБ). */
export const CHAT_MAX_FILE_BYTES = 49 * 1024 * 1024;

/** Что можно выбрать в окне файлов. */
export const CHAT_FILE_ACCEPT = [
  "image/*", "video/*", "audio/*",
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv", ".rtf", ".zip", ".rar", ".7z",
].join(",");

const blobCache = new Map<string, Promise<string>>();

export function loadBlobUrl(url: string): Promise<string> {
  let p = blobCache.get(url);
  if (!p) {
    p = api.get(url, { responseType: "blob" }).then((res) => URL.createObjectURL(res.data as Blob));
    p.catch(() => blobCache.delete(url));
    blobCache.set(url, p);
  }
  return p;
}

export function formatFileSize(bytes?: number) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

export async function saveFile(att: MessageAttachment) {
  const href = await loadBlobUrl(att.url);
  const a = document.createElement("a");
  a.href = href;
  a.download = att.file_name || "file";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function kindOf(att: MessageAttachment): "image" | "video" | "audio" | "file" {
  const t = (att.mime_type || "").toLowerCase();
  if (t.startsWith("image/") && !t.includes("heic")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  return "file";
}

/** Подпись вложения в списке чатов и цитатах. */
export function kindLabel(kind?: string) {
  switch (kind) {
    case "photo": return "📷 Фото";
    case "video": return "🎬 Видео";
    case "voice": return "🎤 Голосовое";
    case "file": return "📎 Файл";
    default: return "";
  }
}

export function ChatAttachmentView({
  att,
  mine,
  onOpenImage,
}: {
  att: MessageAttachment;
  mine: boolean;
  onOpenImage?: (att: MessageAttachment) => void;
}) {
  const kind = kindOf(att);
  const autoload = kind === "image" || kind === "audio";
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!autoload) return;
    let alive = true;
    loadBlobUrl(att.url).then((u) => alive && setSrc(u)).catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [att.url, autoload]);

  const load = async () => {
    setBusy(true);
    try {
      setSrc(await loadBlobUrl(att.url));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    setBusy(true);
    try {
      await saveFile(att);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const muted = mine ? "text-blue-100" : "text-gray-500";

  if (failed) {
    return <p className={`text-xs ${muted}`}>Не удалось загрузить файл {att.file_name}</p>;
  }
  if (kind === "image") {
    return src ? (
      <img
        src={src}
        alt={att.file_name}
        className="max-h-72 max-w-full cursor-zoom-in rounded-lg object-contain"
        onClick={() => onOpenImage?.(att)}
      />
    ) : (
      <div className="h-32 w-48 animate-pulse rounded-lg bg-black/10" />
    );
  }
  if (kind === "audio") {
    return src ? <audio controls src={src} className="h-10 w-64 max-w-full" /> : <div className="h-10 w-64 animate-pulse rounded-full bg-black/10" />;
  }
  if (kind === "video") {
    return src ? (
      <video controls src={src} className="max-h-80 max-w-full rounded-lg" />
    ) : (
      <button
        type="button"
        onClick={load}
        disabled={busy}
        className="flex items-center gap-2 rounded-lg bg-black/10 px-3 py-2 text-left text-sm"
      >
        <PlayCircle className={`h-8 w-8 shrink-0 ${busy ? "animate-pulse" : ""}`} />
        <span className="min-w-0">
          <span className="block truncate">{att.file_name || "Видео"}</span>
          <span className={`block text-xs ${muted}`}>Видео {formatFileSize(att.size_bytes)}</span>
        </span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={download}
      disabled={busy}
      className="flex max-w-full items-center gap-2 rounded-lg bg-black/10 px-3 py-2 text-left text-sm"
    >
      <FileText className="h-7 w-7 shrink-0" />
      <span className="min-w-0">
        <span className="block truncate">{att.file_name || "Файл"}</span>
        <span className={`block text-xs ${muted}`}>{formatFileSize(att.size_bytes) || "Скачать"}</span>
      </span>
      <Download className={`h-4 w-4 shrink-0 ${busy ? "animate-pulse" : ""}`} />
    </button>
  );
}

/**
 * Просмотр фото поверх страницы (вместо новой вкладки браузера):
 * стрелки — соседние фото переписки, Esc — закрыть.
 */
export function ImageLightbox({
  images,
  index,
  onIndex,
  onClose,
}: {
  images: MessageAttachment[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const att = images[index];
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!att) return;
    let alive = true;
    setSrc(null);
    loadBlobUrl(att.url).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [att]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
      if (e.key === "ArrowRight" && index < images.length - 1) onIndex(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, images.length, onClose, onIndex]);

  if (!att) return null;
  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-black/90" onClick={onClose}>
      <div className="flex items-center justify-between px-4 py-3 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{att.file_name}</p>
          <p className="text-xs text-white/60">
            {index + 1} из {images.length}
            {att.size_bytes ? ` · ${formatFileSize(att.size_bytes)}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="text-white hover:bg-[#fff]/10 hover:text-white" title="Скачать" onClick={() => saveFile(att)}>
            <Download className="h-5 w-5" />
          </Button>
          <Button size="icon" variant="ghost" className="text-white hover:bg-[#fff]/10 hover:text-white" title="Закрыть (Esc)" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-12 pb-6">
        {index > 0 && (
          <button
            type="button"
            className="absolute left-3 rounded-full bg-[#fff]/10 p-2 text-white hover:bg-[#fff]/20"
            onClick={(e) => { e.stopPropagation(); onIndex(index - 1); }}
            title="Предыдущее"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
        {src ? (
          <img src={src} alt={att.file_name} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
        ) : (
          <div className="h-16 w-16 animate-spin rounded-full border-4 border-white/20 border-t-white" />
        )}
        {index < images.length - 1 && (
          <button
            type="button"
            className="absolute right-3 rounded-full bg-[#fff]/10 p-2 text-white hover:bg-[#fff]/20"
            onClick={(e) => { e.stopPropagation(); onIndex(index + 1); }}
            title="Следующее"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>
  );
}

// ── смайлики ──

export const EMOJI_GROUPS: { key: string; title: string; icon: string; items: string[] }[] = [
  {
    key: "smileys", title: "Смайлики", icon: "😀",
    items: [
      "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "🥲", "😊", "😇", "🙂", "🙃", "😉", "😌", "😍",
      "🥰", "😘", "😗", "😙", "😚", "😋", "😛", "😝", "😜", "🤪", "🤨", "🧐", "🤓", "😎", "🥸", "🤩",
      "🥳", "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "☹️", "😣", "😖", "😫", "😩", "🥺", "😢", "😭",
      "😤", "😠", "😡", "🤬", "🤯", "😳", "🥵", "🥶", "😱", "😨", "😰", "😥", "😓", "🤗", "🤔", "🫡",
      "🤭", "🤫", "🤥", "😶", "😐", "😑", "😬", "🙄", "😯", "😦", "😧", "😮", "😲", "🥱", "😴", "🤤",
      "😪", "😵", "🤐", "🥴", "🤢", "🤮", "🤧", "😷", "🤒", "🤕", "🤑", "🤠", "😈", "👻", "💩", "🤡",
    ],
  },
  {
    key: "gestures", title: "Жесты", icon: "👍",
    items: [
      "👍", "👎", "👌", "🤌", "🤏", "✌️", "🤞", "🫰", "🤟", "🤘", "🤙", "👈", "👉", "👆", "👇", "☝️",
      "✋", "🤚", "🖐️", "🖖", "👋", "🤝", "🙏", "👏", "🙌", "👐", "🤲", "💪", "🫶", "✍️", "💅", "🤳",
      "👀", "🧠", "👨‍💻", "👩‍💻", "🧑‍💼", "👨‍💼", "👩‍💼", "🙋", "🙋‍♂️", "🤷", "🤷‍♂️", "🤦", "🤦‍♂️", "🙆", "🙅", "💁",
    ],
  },
  {
    key: "hearts", title: "Сердца", icon: "❤️",
    items: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❤️‍🔥", "💕", "💞", "💓", "💗", "💖",
      "💘", "💝", "💯", "💢", "💥", "💫", "💦", "💨", "🔥", "✨", "⭐", "🌟", "⚡", "🎉", "🎊", "🎁",
    ],
  },
  {
    key: "work", title: "Работа", icon: "💼",
    items: [
      "✅", "☑️", "❌", "❎", "⚠️", "❗", "❓", "‼️", "⁉️", "🔴", "🟠", "🟡", "🟢", "🔵", "🟣", "⚪",
      "📌", "📍", "📎", "🖇️", "📄", "📃", "📑", "📊", "📈", "📉", "🗂️", "📁", "📅", "📆", "🗓️", "⏰",
      "⏳", "⌛", "📞", "☎️", "📱", "💻", "🖨️", "✉️", "📧", "📨", "📩", "📝", "✏️", "🖊️", "🔒", "🔑",
      "💼", "💰", "💵", "💳", "🧾", "🏦", "🏢", "🏠", "🛂", "🛃", "✈️", "🛫", "🛬", "🚗", "🚕", "🗺️",
      "🌍", "🌏", "🏖️", "🏔️", "🎓", "📚", "🏆", "🥇", "🎯", "🚀", "💡", "🔔", "🔕", "📣", "🆕", "🆗",
    ],
  },
  {
    key: "nature", title: "Природа и еда", icon: "🌹",
    items: [
      "🌹", "🌷", "🌸", "💐", "🌻", "🌼", "🍀", "🌿", "🌴", "🌲", "🍁", "🍂", "☀️", "🌤️", "⛅", "🌧️",
      "⛈️", "❄️", "☃️", "🌈", "🌙", "🐶", "🐱", "🦁", "🐻", "🐼", "🐨", "🐯", "🦊", "🐰", "🐸", "🐵",
      "☕", "🍵", "🧃", "🥤", "🍰", "🎂", "🍫", "🍬", "🍩", "🍪", "🍕", "🍔", "🍟", "🥗", "🍎", "🍉",
    ],
  },
];

const RECENT_KEY = "kub_chat_recent_emoji";

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(v) ? v.slice(0, 24) : [];
  } catch {
    return [];
  }
}

export function rememberEmoji(e: string) {
  try {
    const next = [e, ...readRecent().filter((x) => x !== e)].slice(0, 24);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* хранилище недоступно — не страшно */
  }
}

export function EmojiGrid({ onPick }: { onPick: (emoji: string) => void }) {
  const [recent, setRecent] = useState<string[]>([]);
  const [tab, setTab] = useState("smileys");
  useEffect(() => {
    const r = readRecent();
    setRecent(r);
    if (r.length > 0) setTab("recent");
  }, []);
  const groups = recent.length > 0 ? [{ key: "recent", title: "Недавние", icon: "🕘", items: recent }, ...EMOJI_GROUPS] : EMOJI_GROUPS;
  const current = groups.find((g) => g.key === tab) ?? groups[0];
  return (
    <div className="w-80">
      <div className="flex gap-1 border-b pb-1">
        {groups.map((g) => (
          <button
            key={g.key}
            type="button"
            title={g.title}
            onClick={() => setTab(g.key)}
            className={cn("rounded-md px-2 py-1 text-lg leading-none", tab === g.key ? "bg-blue-50" : "hover:bg-gray-100")}
          >
            {g.icon}
          </button>
        ))}
      </div>
      <p className="px-1 pt-2 text-xs font-medium text-gray-500">{current.title}</p>
      <div className="grid max-h-60 grid-cols-8 gap-0.5 overflow-y-auto pt-1">
        {current.items.map((e) => (
          <button
            key={e}
            type="button"
            className="rounded p-1 text-2xl leading-none hover:bg-gray-100"
            onClick={() => {
              rememberEmoji(e);
              onPick(e);
            }}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}

export function EmojiPicker({ onPick, className }: { onPick: (emoji: string) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" type="button" title="Смайлики" className={cn("h-9 w-9 shrink-0 text-gray-500", className)}>
          <Smile className="h-5 w-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" side="top" className="w-auto p-2">
        <EmojiGrid onPick={onPick} />
      </PopoverContent>
    </Popover>
  );
}

function pickRecorderType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]) {
    if (MediaRecorder.isTypeSupported?.(t)) return t;
  }
  return "";
}

function voiceExtension(type: string) {
  if (type.includes("ogg")) return ".ogg";
  if (type.includes("mp4")) return ".m4a";
  return ".weba";
}

/**
 * Кнопка голосового: нажали — идёт запись, «отправить» — файл уходит в чат,
 * корзина — отмена.
 */
export function VoiceRecorder({ onRecorded, disabled }: { onRecorded: (file: File) => void; disabled?: boolean }) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const sendRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTracks = () => {
    recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => () => {
    sendRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    stopTracks();
  }, []);

  const start = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Браузер не поддерживает запись звука");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = pickRecorderType();
      const rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      rec.onstop = () => {
        stopTracks();
        setRecording(false);
        if (!sendRef.current || chunksRef.current.length === 0) return;
        const mime = rec.mimeType || type || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime.split(";")[0] });
        const now = new Date();
        const p = (n: number) => String(n).padStart(2, "0");
        const name = `Голосовое ${p(now.getHours())}-${p(now.getMinutes())}-${p(now.getSeconds())}${voiceExtension(mime)}`;
        onRecorded(new File([blob], name, { type: blob.type }));
      };
      recorderRef.current = rec;
      rec.start();
      setSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setError("Нет доступа к микрофону");
    }
  };

  const finish = (send: boolean) => {
    sendRef.current = send;
    recorderRef.current?.stop();
  };

  if (recording) {
    return (
      <div className="flex items-center gap-1 rounded-full bg-red-50 pl-3 pr-1">
        <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
        <span className="w-10 text-sm tabular-nums text-red-600">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
        <Button size="sm" variant="ghost" type="button" title="Отменить" onClick={() => finish(false)}>
          <Trash2 className="h-4 w-4" />
        </Button>
        <Button size="sm" type="button" title="Отправить голосовое" onClick={() => finish(true)}>
          <Send className="h-4 w-4" />
        </Button>
      </div>
    );
  }
  return (
    <Button
      size="icon"
      variant="ghost"
      type="button"
      className="h-10 w-10 shrink-0 rounded-full text-gray-500"
      title={error || "Записать голосовое"}
      onClick={start}
      disabled={disabled}
    >
      <Mic className={`h-5 w-5 ${error ? "text-red-500" : ""}`} />
    </Button>
  );
}
