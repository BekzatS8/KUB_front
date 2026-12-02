"use client";

// Вложения, смайлики и голосовые во внутреннем чате (замечание 02.12.2026:
// сотрудники пересылали фото, видео и документы через телефоны — данные
// утекали). Файлы скачиваются только с токеном сотрудника, поэтому ссылки
// открываются через API, а не прямым адресом.

import { useEffect, useRef, useState } from "react";
import { Download, FileText, Mic, PlayCircle, Smile, Trash2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import api from "@/src/api/index";
import type { MessageAttachment } from "@/src/models/chat.model";

/** Предел одного файла — как на сервере (nginx пропускает до 50 МБ). */
export const CHAT_MAX_FILE_BYTES = 49 * 1024 * 1024;

/** Что можно выбрать в окне файлов. */
export const CHAT_FILE_ACCEPT = [
  "image/*", "video/*", "audio/*",
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv", ".rtf", ".zip", ".rar", ".7z",
].join(",");

const blobCache = new Map<string, Promise<string>>();

function loadBlobUrl(url: string): Promise<string> {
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
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

async function saveFile(att: MessageAttachment) {
  const href = await loadBlobUrl(att.url);
  const a = document.createElement("a");
  a.href = href;
  a.download = att.file_name || "file";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function kindOf(att: MessageAttachment): "image" | "video" | "audio" | "file" {
  const t = (att.mime_type || "").toLowerCase();
  if (t.startsWith("image/") && !t.includes("heic")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  return "file";
}

export function ChatAttachmentView({ att, mine }: { att: MessageAttachment; mine: boolean }) {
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
        onClick={() => window.open(src, "_blank", "noopener")}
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

const EMOJIS = [
  "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "🙂", "😉", "😍",
  "😘", "😎", "🤩", "🤔", "😐", "😏", "🙄", "😴", "😢", "😭", "😡", "😱",
  "🤗", "🤝", "👍", "👎", "👌", "✌️", "🙏", "👏", "💪", "👋", "🙌", "🤞",
  "❤️", "🧡", "💛", "💚", "💙", "💜", "🔥", "⭐", "✨", "🎉", "🎁", "💯",
  "✅", "❌", "⚠️", "❗", "❓", "📌", "📎", "📄", "📞", "📅", "⏰", "✈️",
  "🏖️", "🌍", "🛂", "💼", "💰", "💳", "🏢", "🚗", "☕", "🍀", "🌹", "😇",
];

export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost" type="button" title="Смайлики" className="absolute right-1 top-1/2 -translate-y-1/2">
          <Smile className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-2">
        <div className="grid grid-cols-8 gap-1">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              className="rounded p-1 text-xl leading-none hover:bg-gray-100"
              onClick={() => onPick(e)}
            >
              {e}
            </button>
          ))}
        </div>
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
    <div className="flex items-center">
      <Button size="sm" variant="ghost" type="button" title={error || "Записать голосовое"} onClick={start} disabled={disabled}>
        <Mic className={`h-4 w-4 ${error ? "text-red-500" : ""}`} />
      </Button>
    </div>
  );
}
