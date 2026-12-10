"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  Bold, Italic, Link2, List, ListOrdered, Printer, RemoveFormatting, Smile, Strikethrough, Underline,
} from "lucide-react";
import { cn } from "@/lib/utils";

// Редактор текста письма (замечание 10.12.2026): шрифты, размер, цвет,
// списки, ссылки, смайлики и печать — как в привычных почтовых сервисах.
// Оформление уходит в письмо как HTML; сервер его ещё раз очищает.

export interface RichEditorHandle {
  html: () => string;
  text: () => string;
  isEmpty: () => boolean;
  focus: () => void;
}

const FONTS = [
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Verdana", value: "Verdana, sans-serif" },
  { label: "Tahoma", value: "Tahoma, sans-serif" },
  { label: "Courier New", value: "'Courier New', monospace" },
];

const SIZES = [
  { label: "Мелкий", value: "2" },
  { label: "Обычный", value: "3" },
  { label: "Крупный", value: "5" },
  { label: "Огромный", value: "6" },
];

const EMOJIS = [
  "😀", "😃", "😄", "😁", "😊", "🙂", "😉", "😍", "🥰", "😘", "😎", "🤩",
  "🤔", "😐", "😅", "😂", "🤣", "😇", "🙃", "😌", "😔", "😢", "😭", "😡",
  "😱", "😴", "🤝", "👍", "👎", "👌", "✌️", "🙏", "👏", "💪", "👋", "🤗",
  "❤️", "🧡", "💛", "💚", "💙", "💜", "🔥", "⭐", "✨", "🎉", "🎁", "💐",
  "✅", "❌", "⚠️", "❗", "❓", "📌", "📎", "📄", "📅", "⏰", "📞", "✉️",
  "✈️", "🌍", "🏠", "💼", "💰", "💳", "🛂", "🧳", "🗺️", "🚗", "☀️", "🌙",
];

export const RichEditor = forwardRef<RichEditorHandle, {
  placeholder?: string;
  onPrint?: () => void;
  className?: string;
}>(function RichEditor({ placeholder, onPrint, className }, ref) {
  const editorRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<Range | null>(null);
  const [empty, setEmpty] = useState(true);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [color, setColor] = useState("#0f172a");

  const refreshEmpty = useCallback(() => {
    const el = editorRef.current;
    setEmpty(!el || (el.innerText.trim() === "" && !el.querySelector("img")));
  }, []);

  useImperativeHandle(ref, () => ({
    html: () => editorRef.current?.innerHTML ?? "",
    text: () => editorRef.current?.innerText ?? "",
    isEmpty: () => !editorRef.current || editorRef.current.innerText.trim() === "",
    focus: () => editorRef.current?.focus(),
  }), []);

  useEffect(() => {
    try {
      document.execCommand("styleWithCSS", false, "true");
    } catch {
      /* старые браузеры — оформление тегами */
    }
    editorRef.current?.focus();
    // Позицию курсора запоминаем при любом её изменении (набор, стрелки, мышь).
    const onSel = () => {
      const sel = window.getSelection();
      const el = editorRef.current;
      if (sel && sel.rangeCount > 0 && el && el.contains(sel.anchorNode)) {
        rangeRef.current = sel.getRangeAt(0).cloneRange();
      }
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  // Выделение в тексте запоминаем: при нажатии на список шрифтов, цвет или
  // смайлик фокус уходит из редактора, а команда должна сработать на нём.
  const saveRange = () => {
    const sel = window.getSelection();
    const el = editorRef.current;
    if (sel && sel.rangeCount > 0 && el && el.contains(sel.anchorNode)) {
      rangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };
  const restoreRange = () => {
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    // Фокус и так в тексте — курсор уже там, где нужно.
    if (document.activeElement === el && sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) return;
    el.focus();
    if (rangeRef.current && sel) {
      sel.removeAllRanges();
      sel.addRange(rangeRef.current);
    }
  };

  const exec = (cmd: string, value?: string) => {
    restoreRange();
    document.execCommand(cmd, false, value);
    saveRange();
    refreshEmpty();
  };

  const insertLink = () => {
    saveRange();
    const selected = rangeRef.current?.toString() ?? "";
    const raw = window.prompt("Адрес ссылки", "https://");
    if (!raw || raw.trim() === "" || raw.trim() === "https://") return;
    let url = raw.trim();
    if (!/^(https?:|mailto:|tel:)/i.test(url)) url = url.includes("@") && !url.includes("/") ? `mailto:${url}` : `https://${url}`;
    if (selected) {
      exec("createLink", url);
    } else {
      const a = document.createElement("a");
      a.href = url;
      a.textContent = raw.trim();
      exec("insertHTML", a.outerHTML + "&nbsp;");
    }
  };

  // Кнопки панели не забирают фокус у текста — иначе пропадёт выделение.
  const keep = (e: React.MouseEvent) => e.preventDefault();
  const btn = "flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900";
  const select = "h-8 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-700 focus:outline-none";

  return (
    <div className={cn("relative flex flex-col rounded-xl border border-slate-300 bg-white", className)}>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Текст письма"
        data-placeholder={placeholder}
        onInput={refreshEmpty}
        onKeyUp={saveRange}
        onMouseUp={saveRange}
        onBlur={saveRange}
        className={cn(
          "custom-scrollbar min-h-[200px] flex-1 overflow-y-auto px-4 py-3 text-sm text-slate-900 outline-none",
          "[&_a]:text-blue-600 [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6",
          empty && "before:pointer-events-none before:text-slate-400 before:content-[attr(data-placeholder)]",
        )}
        style={{ fontFamily: "Arial, sans-serif" }}
      />

      {emojiOpen && (
        <div className="absolute bottom-12 left-2 z-20 w-[19rem] max-w-[calc(100%-1rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <div className="grid grid-cols-8 gap-0.5">
            {EMOJIS.map((em) => (
              <button
                key={em} type="button" onMouseDown={keep}
                onClick={() => { exec("insertText", em); setEmojiOpen(false); }}
                className="flex h-8 w-8 items-center justify-center rounded-md text-lg hover:bg-slate-100"
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-0.5 border-t border-slate-200 px-2 py-1.5">
        <select
          className={cn(select, "w-[6.75rem]")} title="Шрифт" defaultValue=""
          onMouseDown={saveRange}
          onChange={(e) => { if (e.target.value) exec("fontName", e.target.value); e.target.value = ""; }}
        >
          <option value="" disabled>Шрифт</option>
          {FONTS.map((f) => <option key={f.label} value={f.value} style={{ fontFamily: f.value }}>{f.label}</option>)}
        </select>
        <select
          className={cn(select, "w-[5.75rem]")} title="Размер" defaultValue=""
          onMouseDown={saveRange}
          onChange={(e) => { if (e.target.value) exec("fontSize", e.target.value); e.target.value = ""; }}
        >
          <option value="" disabled>Размер</option>
          {SIZES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <span className="mx-1 h-5 w-px bg-slate-200" />
        <button type="button" className={btn} title="Жирный" onMouseDown={keep} onClick={() => exec("bold")}><Bold className="h-4 w-4" /></button>
        <button type="button" className={btn} title="Курсив" onMouseDown={keep} onClick={() => exec("italic")}><Italic className="h-4 w-4" /></button>
        <button type="button" className={btn} title="Подчёркнутый" onMouseDown={keep} onClick={() => exec("underline")}><Underline className="h-4 w-4" /></button>
        <button type="button" className={btn} title="Зачёркнутый" onMouseDown={keep} onClick={() => exec("strikeThrough")}><Strikethrough className="h-4 w-4" /></button>
        <label className={cn(btn, "relative cursor-pointer")} title="Цвет текста" onMouseDown={saveRange}>
          <span className="text-sm font-bold" style={{ color, textDecoration: "underline", textDecorationColor: color, textDecorationThickness: 3 }}>A</span>
          <input
            type="color" value={color} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onChange={(e) => { setColor(e.target.value); exec("foreColor", e.target.value); }}
          />
        </label>
        <span className="mx-1 h-5 w-px bg-slate-200" />
        <button type="button" className={btn} title="Маркированный список" onMouseDown={keep} onClick={() => exec("insertUnorderedList")}><List className="h-4 w-4" /></button>
        <button type="button" className={btn} title="Нумерованный список" onMouseDown={keep} onClick={() => exec("insertOrderedList")}><ListOrdered className="h-4 w-4" /></button>
        <button type="button" className={btn} title="Вставить ссылку" onMouseDown={keep} onClick={insertLink}><Link2 className="h-4 w-4" /></button>
        <button
          type="button" className={cn(btn, emojiOpen && "bg-slate-100 text-slate-900")} title="Смайлики"
          onMouseDown={(e) => { keep(e); saveRange(); }} onClick={() => setEmojiOpen((v) => !v)}
        >
          <Smile className="h-4 w-4" />
        </button>
        <button type="button" className={btn} title="Убрать оформление" onMouseDown={keep} onClick={() => exec("removeFormat")}><RemoveFormatting className="h-4 w-4" /></button>
        {onPrint && (
          <>
            <span className="mx-1 h-5 w-px bg-slate-200" />
            <button type="button" className={btn} title="Печать" onMouseDown={keep} onClick={onPrint}><Printer className="h-4 w-4" /></button>
          </>
        )}
      </div>
    </div>
  );
});
