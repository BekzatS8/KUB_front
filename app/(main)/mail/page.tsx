"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, Archive, ArrowLeft, File as FileIcon, FileText, Forward, Inbox, Loader2, Mail, MailOpen,
  Paperclip, PenSquare, Plus, Printer, RefreshCw, Reply, ReplyAll, Search, Send, Settings, ShieldAlert, Star, Trash2, X,
} from "lucide-react";
import { RichEditor, type RichEditorHandle } from "@/components/mail/rich-editor";
import { printMail } from "@/components/mail/print-mail";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CustomSelect } from "@/components/ui/custom-select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import {
  type MailAccount, type MailAccountInput, type MailAddress, type MailFolder, type MailMessage,
  type MailPreset, type MailSecurity,
  delete_mail_account, delete_mail_message, download_mail_attachment, get_mail_message,
  get_mail_presets, list_mail_accounts, list_mail_folders, list_mail_messages, move_mail_message, save_mail_account, send_mail,
  set_mail_flags, sync_mail, update_mail_signature,
} from "@/src/api/mail.api";

// Раздел «Почта» (04.12.2026): свои ящики сотрудника, как в Thunderbird —
// папки, список писем, чтение, ответ, пересылка, вложения. С 10.12.2026 — несколько
// ящиков с переключением, редактор с оформлением и печать.

const PAGE_SIZE = 50;
const POLL_MS = 60000;

const errText = (e: any, fallback = "Ошибка") =>
  e?.response?.data?.message ?? (e?.code === "ECONNABORTED" ? "Почтовый сервер долго не отвечает" : e?.message) ?? fallback;

const pad = (n: number) => String(n).padStart(2, "0");
function shortDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.getFullYear() === now.getFullYear()) return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}
function fullDate(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fmtSize(n: number): string {
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} КБ`;
  return `${(n / 1024 / 1024).toFixed(1)} МБ`;
}
const addrName = (a?: MailAddress) => (a ? a.name || a.email : "");
const addrFull = (a: MailAddress) => (a.name ? `${a.name} <${a.email}>` : a.email);
const addrList = (l?: MailAddress[]) => (l ?? []).map(addrFull).join(", ");

const FOLDER_TITLES: Record<string, string> = {
  inbox: "Входящие", sent: "Отправленные", drafts: "Черновики", trash: "Корзина", junk: "Спам", archive: "Архив",
};
const folderTitle = (f: MailFolder) => FOLDER_TITLES[f.role] ?? f.name;
function FolderIcon({ role, className }: { role: string; className?: string }) {
  const Icon = role === "inbox" ? Inbox : role === "sent" ? Send : role === "drafts" ? FileText
    : role === "trash" ? Trash2 : role === "junk" ? ShieldAlert : role === "archive" ? Archive : Mail;
  return <Icon className={className} />;
}

// ── Подключение ящика ────────────────────────────────────────────────────

const SECURITY_OPTIONS = [
  { value: "ssl", label: "SSL/TLS" },
  { value: "starttls", label: "STARTTLS" },
  { value: "none", label: "Нет (только тестовый сервер)" },
];

function ConnectForm({ initial, adding, onSaved, onCancel }: {
  initial: MailAccount | null;
  adding?: boolean; // подключение ещё одного ящика
  onSaved: (a: MailAccount) => void;
  onCancel?: () => void;
}) {
  const { toast } = useToast();
  const [presets, setPresets] = useState<MailPreset[]>([]);
  const [presetId, setPresetId] = useState(initial ? "custom" : "kubvisa");
  const [advanced, setAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<MailAccountInput & { password: string }>(() => ({
    email: initial?.email ?? "",
    display_name: initial?.display_name ?? "",
    username: initial?.username ?? "",
    password: "",
    imap: initial?.imap ?? { host: "mail.kubvisa.com", port: 993, security: "ssl" },
    smtp: initial?.smtp ?? { host: "mail.kubvisa.com", port: 465, security: "ssl" },
    signature: initial?.signature ?? "",
  }));

  useEffect(() => {
    get_mail_presets().then(setPresets).catch(() => {});
  }, []);

  const applyPreset = (id: string) => {
    setPresetId(id);
    const p = presets.find((x) => x.id === id);
    if (p) setForm((f) => ({ ...f, imap: p.imap, smtp: p.smtp }));
    if (id === "custom") setAdvanced(true);
  };

  // По адресу почты сам подбираем готовые настройки (kubvisa.com, gmail.com…).
  const onEmail = (email: string) => {
    setForm((f) => ({ ...f, email }));
    if (initial) return;
    const domain = email.split("@")[1]?.toLowerCase();
    const p = presets.find((x) => x.domain === domain);
    if (p && p.id !== presetId) applyPreset(p.id);
  };

  const submit = async () => {
    setError("");
    setSaving(true);
    try {
      const saved = await save_mail_account({ ...form, password: form.password || undefined }, initial?.id);
      toast({ title: "Ящик подключён", description: saved.email });
      onSaved(saved);
    } catch (e: any) {
      setError(errText(e, "Не удалось подключить ящик"));
    } finally {
      setSaving(false);
    }
  };

  const serverFields = (kind: "imap" | "smtp", title: string) => (
    <div className="space-y-2 rounded-lg border border-slate-200 p-3">
      <p className="text-sm font-medium text-slate-700">{title}</p>
      <div className="grid grid-cols-[1fr_90px] gap-2">
        <Input
          placeholder="Сервер" value={form[kind].host}
          onChange={(e) => setForm((f) => ({ ...f, [kind]: { ...f[kind], host: e.target.value } }))}
        />
        <Input
          type="number" placeholder="Порт" value={form[kind].port || ""}
          onChange={(e) => setForm((f) => ({ ...f, [kind]: { ...f[kind], port: Number(e.target.value) } }))}
        />
      </div>
      <CustomSelect
        value={form[kind].security}
        onChange={(v) => setForm((f) => ({ ...f, [kind]: { ...f[kind], security: v as MailSecurity } }))}
        options={SECURITY_OPTIONS}
      />
    </div>
  );

  return (
    <Card className="mx-auto w-full max-w-lg space-y-4 p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-blue-50 p-2.5"><Mail className="h-6 w-6 text-blue-600" /></div>
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{initial ? "Подключение ящика" : adding ? "Добавить ещё один ящик" : "Подключите свою почту"}</h2>
          <p className="text-sm text-slate-500">Письма будут видны только вам.</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Почтовый сервис</Label>
        <CustomSelect
          value={presetId}
          onChange={applyPreset}
          options={[...presets.map((p) => ({ value: p.id, label: p.title })), { value: "custom", label: "Другой (вручную)" }]}
        />
      </div>
      <div className="space-y-1.5">
        <Label>Адрес почты</Label>
        <Input type="email" autoComplete="off" placeholder="name@kubvisa.com" value={form.email} onChange={(e) => onEmail(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label>Пароль от почты</Label>
        <PasswordInput autoComplete="new-password"
          placeholder={initial ? "Оставьте пустым, чтобы не менять" : ""}
          value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
        />
        {presetId === "gmail" && (
          <p className="text-xs text-slate-500">
            Обычный пароль от Gmail не подойдёт. Нужен «пароль приложения» из 16 букв: включите в аккаунте Google
            двухэтапную проверку, затем создайте пароль на{" "}
            <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
              myaccount.google.com/apppasswords
            </a>{" "}
            и вставьте его сюда.
          </p>
        )}
        {(presetId === "yandex" || presetId === "mailru") && (
          <p className="text-xs text-slate-500">Этот сервис требует отдельный «пароль приложения» — его создают в настройках безопасности ящика.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label>Имя отправителя</Label>
        <Input placeholder="Как вас увидят получатели" value={form.display_name} onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))} />
      </div>

      <button type="button" className="text-sm font-medium text-blue-600 hover:underline" onClick={() => setAdvanced((v) => !v)}>
        {advanced ? "Скрыть настройки серверов" : "Настройки серверов"}
      </button>
      {advanced && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Логин (если не совпадает с адресом)</Label>
            <Input value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} />
          </div>
          {serverFields("imap", "Входящая почта (IMAP)")}
          {serverFields("smtp", "Исходящая почта (SMTP)")}
        </div>
      )}

      {error && (
        <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{error}
        </div>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && <Button variant="outline" onClick={onCancel} disabled={saving}>Отмена</Button>}
        <Button onClick={submit} disabled={saving || !form.email || (!initial && !form.password)}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {saving ? "Проверяем вход…" : "Подключить"}
        </Button>
      </div>
    </Card>
  );
}

// ── Новое письмо ─────────────────────────────────────────────────────────

interface ComposeState {
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  text: string;
  reply_to?: number;
  forward_of?: number;
  quoted?: string; // подпись над полем: на что отвечаем
  account_id?: number; // с какого ящика (ответ — всегда с ящика исходного письма)
}

function ComposeDialog({ state, accounts, onClose, onSent }: {
  state: ComposeState | null;
  accounts: MailAccount[];
  onClose: () => void;
  onSent: () => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<ComposeState | null>(state);
  const [files, setFiles] = useState<File[]>([]);
  const [showCc, setShowCc] = useState(false);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<RichEditorHandle>(null);

  useEffect(() => {
    setForm(state);
    setFiles([]);
    setShowCc(!!(state?.cc || state?.bcc));
  }, [state]);

  if (!form) return null;
  const totalSize = files.reduce((s, f) => s + f.size, 0);
  const isReply = !!(form.reply_to || form.forward_of);
  const from = accounts.find((a) => a.id === form.account_id) ?? accounts[0];

  const print = () => printMail({
    subject: form.subject,
    meta: [["От", from ? from.email : ""], ["Кому", form.to], ["Копия", form.cc]],
    html: editorRef.current?.html(),
  });

  const submit = async () => {
    setSending(true);
    try {
      const html = editorRef.current?.isEmpty() ? "" : editorRef.current?.html() ?? "";
      const text = editorRef.current?.text() ?? "";
      await send_mail({ ...form, account_id: from?.id, text, html, files });
      toast({ title: "Письмо отправлено" });
      onSent();
    } catch (e: any) {
      toast({ title: "Не отправлено", description: errText(e), variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !sending) onClose(); }}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-2xl flex-col gap-3 overflow-hidden p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>{form.forward_of ? "Переслать письмо" : form.reply_to ? "Ответ" : "Новое письмо"}</DialogTitle>
          <DialogDescription className={form.quoted ? "" : "sr-only"}>{form.quoted || "Новое письмо"}</DialogDescription>
        </DialogHeader>
        <div className="custom-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {accounts.length > 1 && !isReply && (
            <div className="flex items-center gap-2">
              <Label className="w-16 shrink-0 text-slate-500">От</Label>
              <div className="min-w-0 flex-1">
                <CustomSelect
                  value={String(from?.id ?? "")}
                  onChange={(v) => setForm({ ...form, account_id: Number(v) })}
                  options={accounts.map((a) => ({ value: String(a.id), label: a.display_name ? `${a.display_name} <${a.email}>` : a.email }))}
                />
              </div>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Label className="w-16 shrink-0 text-slate-500">Кому</Label>
            <Input value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} placeholder="адрес@пример.kz, ещё@пример.kz" />
            {!showCc && <button type="button" className="shrink-0 text-xs text-blue-600 hover:underline" onClick={() => setShowCc(true)}>Копия</button>}
          </div>
          {showCc && (
            <>
              <div className="flex items-center gap-2">
                <Label className="w-16 shrink-0 text-slate-500">Копия</Label>
                <Input value={form.cc} onChange={(e) => setForm({ ...form, cc: e.target.value })} />
              </div>
              <div className="flex items-center gap-2">
                <Label className="w-16 shrink-0 text-slate-500">Скрытая</Label>
                <Input value={form.bcc} onChange={(e) => setForm({ ...form, bcc: e.target.value })} />
              </div>
            </>
          )}
          <div className="flex items-center gap-2">
            <Label className="w-16 shrink-0 text-slate-500">Тема</Label>
            <Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          </div>
          <RichEditor ref={editorRef} placeholder="Текст письма" onPrint={print} className="min-h-[260px]" />
          {(form.reply_to || form.forward_of) && (
            <p className="text-xs text-slate-500">
              {form.forward_of ? "Исходное письмо и его вложения будут добавлены ниже." : "Исходное письмо будет процитировано ниже."} Подпись добавится сама.
            </p>
          )}
          {files.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {files.map((f, i) => (
                <span key={i} className="flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs">
                  <FileIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <span className="truncate">{f.name}</span>
                  <span className="shrink-0 text-slate-400">{fmtSize(f.size)}</span>
                  <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Убрать файл">
                    <X className="h-3.5 w-3.5 text-slate-400 hover:text-red-500" />
                  </button>
                </span>
              ))}
            </div>
          )}
          {totalSize > 25 * 1024 * 1024 && <p className="text-xs text-red-600">Вложения больше 25 МБ — такое письмо не примут почтовые серверы.</p>}
        </div>
        <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
          <input
            ref={fileRef} type="file" multiple className="hidden"
            onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }}
          />
          <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={sending}>
            <Paperclip className="mr-2 h-4 w-4" />Файл
          </Button>
          <Button onClick={submit} disabled={sending || !form.to.trim() || totalSize > 25 * 1024 * 1024}>
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            Отправить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Текст письма ─────────────────────────────────────────────────────────

// HTML письма показываем в изолированной рамке: скрипты не выполняются,
// картинки из интернета (часто — счётчики прочтения) — только по кнопке.
function MailBody({ message, showImages }: { message: MailMessage; showImages: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(200);
  const srcDoc = useMemo(() => {
    if (!message.body_html) return "";
    const img = showImages ? "data: cid: https: http:" : "data: cid:";
    return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${img}; style-src 'unsafe-inline'; font-src data:;">
<base target="_blank"><style>body{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#0f172a;word-wrap:break-word;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}</style>
</head><body>${message.body_html}</body></html>`;
  }, [message.body_html, showImages]);

  const fit = useCallback(() => {
    const doc = ref.current?.contentDocument;
    if (doc?.body) setHeight(Math.max(120, doc.documentElement.scrollHeight + 8));
  }, []);

  if (!message.body_html) {
    return <pre className="whitespace-pre-wrap break-words font-sans text-sm text-slate-800">{message.body_text || "(пустое письмо)"}</pre>;
  }
  return (
    <iframe
      ref={ref} title="Текст письма" srcDoc={srcDoc} onLoad={() => { fit(); setTimeout(fit, 400); }}
      // allow-same-origin — только чтобы подогнать высоту; скрипты запрещены (нет allow-scripts).
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      className="w-full border-0" style={{ height }}
    />
  );
}

// ── Страница ─────────────────────────────────────────────────────────────

export default function MailPage() {
  const { toast } = useToast();
  // Все ящики сотрудника; undefined — ещё грузятся. Открыт один из них.
  const [accounts, setAccounts] = useState<MailAccount[] | undefined>(undefined);
  const [accountId, setAccountId] = useState<number | null>(null);
  const account = accounts?.find((a) => a.id === accountId) ?? accounts?.[0] ?? null;
  const setAccount = (upd: MailAccount | null | ((a: MailAccount | null) => MailAccount | null)) =>
    setAccounts((list) => {
      if (!list || !account) return list;
      const next = typeof upd === "function" ? upd(account) : upd;
      return next ? list.map((a) => (a.id === next.id ? { ...a, ...next } : a)) : list;
    });
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [folders, setFolders] = useState<MailFolder[]>([]);
  const [folderId, setFolderId] = useState<number | null>(null);
  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [qInput, setQInput] = useState("");
  const [listLoading, setListLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [message, setMessage] = useState<MailMessage | null>(null);
  const [messageLoading, setMessageLoading] = useState(false);
  const [showImages, setShowImages] = useState(false);
  const [compose, setCompose] = useState<ComposeState | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [sigForm, setSigForm] = useState({ signature: "", display_name: "" });

  const folder = folders.find((f) => f.id === folderId) ?? null;

  const curId = account?.id;

  // Значок в меню — непрочитанные во «Входящих» всех ящиков.
  const publishUnread = (fs: MailFolder[]) => {
    const inbox = fs.find((f) => f.role === "inbox");
    const others = (accounts ?? []).filter((a) => a.id !== curId).reduce((s, a) => s + (a.unread ?? 0), 0);
    if (curId) setAccounts((list) => list?.map((a) => (a.id === curId ? { ...a, unread: inbox?.unread ?? 0 } : a)));
    window.dispatchEvent(new CustomEvent("kub:mail-unread", { detail: { count: (inbox?.unread ?? 0) + others } }));
  };

  const loadAccounts = useCallback(async (selectId?: number) => {
    const list = await list_mail_accounts();
    setAccounts(list);
    setAccountId((cur) => {
      const want = selectId ?? cur;
      return want && list.some((a) => a.id === want) ? want : list[0]?.id ?? null;
    });
    return list;
  }, []);

  const loadFolders = useCallback(async () => {
    if (!curId) return [];
    const fs = await list_mail_folders(curId);
    setFolders(fs);
    publishUnread(fs);
    setFolderId((cur) => (cur && fs.some((f) => f.id === cur) ? cur : fs.find((f) => f.role === "inbox")?.id ?? fs[0]?.id ?? null));
    return fs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curId]);

  useEffect(() => {
    loadAccounts().catch((e) => { setAccounts([]); toast({ title: "Почта", description: errText(e), variant: "destructive" }); });
  }, [loadAccounts, toast]);

  // Сменили ящик — папки и письма другого ящика.
  useEffect(() => {
    setFolders([]);
    setFolderId(null);
    setMessages([]);
    setSelectedId(null);
    setMessage(null);
    if (curId) loadFolders().catch((e) => toast({ title: "Почта", description: errText(e), variant: "destructive" }));
  }, [curId, loadFolders, toast]);

  const loadList = useCallback(async (opts: { page?: number; silent?: boolean } = {}) => {
    if (!folderId) return;
    const p = opts.page ?? 1;
    if (!opts.silent) setListLoading(true);
    try {
      // При тихом обновлении перечитываем столько, сколько уже показано.
      const size = opts.silent ? Math.min(100, Math.max(PAGE_SIZE, page * PAGE_SIZE)) : PAGE_SIZE;
      const res = await list_mail_messages({ folder_id: folderId, page: opts.silent ? 1 : p, size, q: q || undefined, account_id: curId });
      setTotal(res.total);
      setMessages((prev) => (p > 1 && !opts.silent ? [...prev, ...res.items] : res.items));
      if (!opts.silent) setPage(p);
    } catch (e: any) {
      if (!opts.silent) toast({ title: "Не удалось загрузить письма", description: errText(e), variant: "destructive" });
    } finally {
      if (!opts.silent) setListLoading(false);
    }
  }, [folderId, q, page, toast, curId]);

  useEffect(() => {
    setMessages([]);
    setSelectedId(null);
    setMessage(null);
    loadList({ page: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folderId, q]);

  // Открыли папку — сразу показываем то, что уже есть, и тихо сверяемся с
  // сервером (письма могли прийти или уйти из другой программы, с телефона).
  useEffect(() => {
    if (!folderId) return;
    let cancelled = false;
    sync_mail(folderId, curId)
      .then(() => {
        if (cancelled) return;
        loadFolders().catch(() => {});
        loadList({ silent: true });
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folderId]);

  // Раз в минуту — счётчики и список (почту на сервере проверяет фоновая задача).
  useEffect(() => {
    if (!curId) return;
    const t = setInterval(() => {
      if (document.hidden) return;
      loadFolders().catch(() => {});
      loadList({ silent: true });
    }, POLL_MS);
    return () => clearInterval(t);
  }, [curId, loadFolders, loadList]);

  const doSync = async () => {
    setSyncing(true);
    try {
      await sync_mail(folderId ?? undefined, curId);
      await loadFolders();
      await loadList({ page: 1 });
    } catch (e: any) {
      toast({ title: "Не удалось проверить почту", description: errText(e), variant: "destructive" });
      loadAccounts().catch(() => {});
    } finally {
      setSyncing(false);
    }
  };

  const openMessage = async (m: MailMessage) => {
    setSelectedId(m.id);
    setShowImages(false);
    setMessage(null);
    setMessageLoading(true);
    try {
      const full = await get_mail_message(m.id);
      setMessage(full);
      if (!m.seen) {
        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, seen: true } : x)));
        const next = folders.map((f) => (f.id === m.folder_id ? { ...f, unread: Math.max(0, f.unread - 1) } : f));
        setFolders(next);
        publishUnread(next);
      }
    } catch (e: any) {
      toast({ title: "Не удалось открыть письмо", description: errText(e), variant: "destructive" });
      setSelectedId(null);
      loadList({ silent: true });
    } finally {
      setMessageLoading(false);
    }
  };

  const patchLocal = (m: MailMessage) => {
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, seen: m.seen, flagged: m.flagged, answered: m.answered } : x)));
    setMessage((cur) => (cur && cur.id === m.id ? { ...cur, seen: m.seen, flagged: m.flagged } : cur));
  };

  const toggleFlag = async (m: MailMessage, flags: { seen?: boolean; flagged?: boolean }) => {
    try {
      const upd = await set_mail_flags(m.id, flags);
      patchLocal(upd);
      if (flags.seen !== undefined) loadFolders().catch(() => {});
    } catch (e: any) {
      toast({ title: "Не получилось", description: errText(e), variant: "destructive" });
    }
  };

  const removeFromList = (id: number) => {
    setMessages((prev) => prev.filter((x) => x.id !== id));
    setTotal((t) => Math.max(0, t - 1));
    if (selectedId === id) { setSelectedId(null); setMessage(null); }
  };

  const doDelete = async (m: MailMessage) => {
    const forever = folder?.role === "trash";
    if (forever && !window.confirm("Удалить письмо навсегда? Восстановить его будет нельзя.")) return;
    try {
      await delete_mail_message(m.id);
      removeFromList(m.id);
      toast({ title: forever ? "Письмо удалено" : "Письмо в корзине" });
      loadFolders().catch(() => {});
    } catch (e: any) {
      toast({ title: "Не удалось удалить", description: errText(e), variant: "destructive" });
    }
  };

  const doMove = async (m: MailMessage, destId: number) => {
    try {
      await move_mail_message(m.id, destId);
      removeFromList(m.id);
      const dest = folders.find((f) => f.id === destId);
      toast({ title: `Перенесено: ${dest ? folderTitle(dest) : "папка"}` });
      loadFolders().catch(() => {});
    } catch (e: any) {
      toast({ title: "Не удалось перенести", description: errText(e), variant: "destructive" });
    }
  };

  const withPrefix = (prefix: string, subject: string) =>
    new RegExp(`^${prefix}:`, "i").test(subject.trim()) ? subject : `${prefix}: ${subject}`;

  const startReply = (m: MailMessage, all: boolean) => {
    const me = account?.email.toLowerCase();
    const sentByMe = m.from.email.toLowerCase() === me;
    const to = sentByMe ? m.to : [m.from];
    const cc = all ? [...(sentByMe ? [] : m.to), ...m.cc].filter((a) => a.email.toLowerCase() !== me && !to.some((t) => t.email === a.email)) : [];
    setCompose({
      to: addrList(to), cc: addrList(cc), bcc: "", subject: withPrefix("Re", m.subject), text: "",
      reply_to: m.id, quoted: `На письмо от ${addrName(m.from)}, ${fullDate(m.sent_at)}`,
    });
  };
  const startForward = (m: MailMessage) =>
    setCompose({ to: "", cc: "", bcc: "", subject: withPrefix("Fwd", m.subject), text: "", forward_of: m.id, quoted: `Письмо от ${addrName(m.from)}: «${m.subject}»` });

  const openSettings = () => {
    if (!account) return;
    setSigForm({ signature: account.signature, display_name: account.display_name });
    setSettingsOpen(true);
  };
  const saveSettings = async () => {
    try {
      await update_mail_signature(sigForm.signature, sigForm.display_name, curId);
      setAccount((a) => (a ? { ...a, ...sigForm } : a));
      setSettingsOpen(false);
      toast({ title: "Сохранено" });
    } catch (e: any) {
      toast({ title: "Не сохранилось", description: errText(e), variant: "destructive" });
    }
  };
  const disconnect = async () => {
    try {
      await delete_mail_account(curId);
      setConfirmDisconnect(false);
      setSettingsOpen(false);
      setFolders([]);
      setFolderId(null);
      setMessages([]);
      const left = await loadAccounts();
      window.dispatchEvent(new CustomEvent("kub:mail-unread", { detail: { count: left.reduce((s, a) => s + (a.unread ?? 0), 0) } }));
    } catch (e: any) {
      toast({ title: "Не удалось отключить", description: errText(e), variant: "destructive" });
    }
  };

  // ── Отрисовка ──

  if (accounts === undefined) {
    return <div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
  }
  if (!account || editing || adding) {
    return (
      <div className="flex h-full items-start justify-center overflow-y-auto py-4 sm:items-center">
        <ConnectForm
          key={adding ? "new" : account?.id ?? "first"}
          initial={adding ? null : account}
          adding={adding}
          onSaved={(a) => { setEditing(false); setAdding(false); loadAccounts(a.id).catch(() => {}); }}
          onCancel={account ? () => { setEditing(false); setAdding(false); } : undefined}
        />
      </div>
    );
  }

  const isSentLike = folder?.role === "sent" || folder?.role === "drafts";
  const moveTargets = folders.filter((f) => f.id !== folderId);

  const folderList = (
    <nav className="space-y-0.5">
      {folders.map((f) => (
        <button
          key={f.id} onClick={() => setFolderId(f.id)}
          className={cn(
            "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors",
            f.id === folderId ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-100",
          )}
        >
          <FolderIcon role={f.role} className={cn("h-4 w-4 shrink-0", f.id === folderId ? "text-white" : "text-slate-500")} />
          <span className="min-w-0 flex-1 truncate">{folderTitle(f)}</span>
          {f.unread > 0 && f.role !== "sent" && f.role !== "trash" && (
            <span className={cn("shrink-0 text-xs font-semibold", f.id === folderId ? "text-white" : "text-blue-600")}>{f.unread}</span>
          )}
        </button>
      ))}
    </nav>
  );

  const reader = message ? (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 p-2">
        <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => { setSelectedId(null); setMessage(null); }}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => startReply(message, false)}><Reply className="mr-1.5 h-4 w-4" />Ответить</Button>
        <Button variant="ghost" size="sm" onClick={() => startReply(message, true)} title="Ответить всем"><ReplyAll className="h-4 w-4 sm:mr-1.5" /><span className="hidden sm:inline">Всем</span></Button>
        <Button variant="ghost" size="sm" onClick={() => startForward(message)} title="Переслать"><Forward className="h-4 w-4 sm:mr-1.5" /><span className="hidden sm:inline">Переслать</span></Button>
        <div className="flex-1" />
        <Button variant="ghost" size="sm" title={message.flagged ? "Снять отметку" : "Отметить как важное"} onClick={() => toggleFlag(message, { flagged: !message.flagged })}>
          <Star className={cn("h-4 w-4", message.flagged && "fill-amber-400 text-amber-400")} />
        </Button>
        <Button variant="ghost" size="sm" title="Отметить непрочитанным" onClick={() => toggleFlag(message, { seen: false })}>
          <Mail className="h-4 w-4" />
        </Button>
        {moveTargets.length > 0 && (
          <CustomSelect
            value="" placeholder="В папку…" triggerClassName="h-8 text-xs" dropdownWidth={200}
            onChange={(v) => doMove(message, Number(v))}
            options={moveTargets.map((f) => ({ value: String(f.id), label: folderTitle(f) }))}
          />
        )}
        <Button
          variant="ghost" size="sm" title="Печать"
          onClick={() => printMail({
            subject: message.subject,
            meta: [["От", addrFull(message.from)], ["Кому", addrList(message.to)], ["Копия", addrList(message.cc)], ["Дата", fullDate(message.sent_at)]],
            html: message.body_html, text: message.body_text, showRemoteImages: showImages,
          })}
        >
          <Printer className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="sm" title={folder?.role === "trash" ? "Удалить навсегда" : "В корзину"} onClick={() => doDelete(message)}>
          <Trash2 className="h-4 w-4 text-red-500" />
        </Button>
      </div>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-4">
        <h2 className="mb-3 text-lg font-semibold break-words text-slate-900">{message.subject || "(без темы)"}</h2>
        <div className="mb-4 space-y-0.5 text-sm">
          <p className="break-words"><span className="text-slate-500">От: </span><span className="font-medium text-slate-900">{addrFull(message.from)}</span></p>
          {message.to.length > 0 && <p className="break-words"><span className="text-slate-500">Кому: </span>{addrList(message.to)}</p>}
          {message.cc.length > 0 && <p className="break-words"><span className="text-slate-500">Копия: </span>{addrList(message.cc)}</p>}
          <p className="text-slate-500">{fullDate(message.sent_at)}</p>
        </div>
        {message.attachments.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {message.attachments.map((a) => (
              <button
                key={a.index}
                onClick={() => download_mail_attachment(message.id, a).catch((e) => toast({ title: "Не скачалось", description: errText(e), variant: "destructive" }))}
                className="flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs hover:bg-slate-100"
              >
                <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span className="truncate font-medium text-slate-800">{a.filename}</span>
                <span className="shrink-0 text-slate-400">{fmtSize(a.size)}</span>
              </button>
            ))}
          </div>
        )}
        {message.has_remote_images && !showImages && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Картинки из интернета скрыты — по ним отправитель может узнать, что письмо открыто.
            <button className="font-semibold underline" onClick={() => setShowImages(true)}>Показать</button>
          </div>
        )}
        <MailBody message={message} showImages={showImages} />
      </div>
    </div>
  ) : (
    <div className="flex h-full flex-col items-center justify-center text-sm text-slate-400">
      {messageLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <><MailOpen className="mb-2 h-10 w-10 text-slate-200" />Выберите письмо</>}
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Шапка */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto flex min-w-0 flex-wrap items-center gap-2">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900">Почта</h1>
            {accounts.length <= 1 && <p className="truncate text-xs text-slate-500">{account.email}</p>}
          </div>
          {accounts.length > 1 && (
            <CustomSelect
              value={String(account.id)} triggerClassName="h-9 min-w-[12rem] max-w-[18rem] text-xs" dropdownWidth={280}
              onChange={(v) => setAccountId(Number(v))}
              options={accounts.map((a) => ({ value: String(a.id), label: a.email + (a.id !== account.id && a.unread ? ` (${a.unread})` : "") }))}
            />
          )}
          <Button variant="outline" size="sm" onClick={() => setAdding(true)} title="Подключить ещё один почтовый ящик">
            <Plus className="h-4 w-4 sm:mr-1.5" /><span className="hidden sm:inline">Добавить</span>
          </Button>
        </div>
        <Button onClick={() => setCompose({ to: "", cc: "", bcc: "", subject: "", text: "", account_id: account.id })} title="Написать письмо">
          <PenSquare className="h-4 w-4 sm:mr-2" /><span className="hidden sm:inline">Написать</span>
        </Button>
        <Button variant="outline" onClick={doSync} disabled={syncing} title="Проверить почту">
          <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} />
        </Button>
        <Button variant="outline" onClick={openSettings} title="Настройки почты"><Settings className="h-4 w-4" /></Button>
      </div>

      {account.status !== "ok" && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">
            {account.status === "auth_error" ? "Почтовый сервер не принимает пароль — возможно, его сменили." : account.last_error || "Нет связи с почтовым сервером."}
          </span>
          <button className="font-semibold underline" onClick={() => setEditing(true)}>Обновить подключение</button>
        </div>
      )}

      {/* Папки на телефоне — лентой сверху */}
      <div className={cn("custom-scrollbar flex gap-1 overflow-x-auto pb-1 md:hidden", selectedId && "hidden")}>
        {folders.map((f) => (
          <button
            key={f.id} onClick={() => setFolderId(f.id)}
            className={cn("flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
              f.id === folderId ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700")}
          >
            {folderTitle(f)}{f.unread > 0 && f.role === "inbox" && <span className="font-bold">{f.unread}</span>}
          </button>
        ))}
      </div>

      <Card className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden p-0 md:grid-cols-[minmax(260px,340px)_1fr] lg:grid-cols-[190px_minmax(280px,360px)_1fr]">
        {/* Папки */}
        <div className="custom-scrollbar hidden overflow-y-auto border-r border-slate-100 p-2 lg:block">{folderList}</div>

        {/* Список */}
        <div className={cn("flex min-h-0 flex-col border-r border-slate-100", selectedId && "hidden md:flex")}>
          <div className="flex items-center gap-2 border-b border-slate-100 p-2">
            <div className="hidden md:block lg:hidden">
              <CustomSelect
                value={String(folderId ?? "")} triggerClassName="h-9 w-36 text-xs" dropdownWidth={200}
                onChange={(v) => setFolderId(Number(v))}
                options={folders.map((f) => ({ value: String(f.id), label: folderTitle(f) + (f.unread && f.role === "inbox" ? ` (${f.unread})` : "") }))}
              />
            </div>
            <form className="relative flex-1" onSubmit={(e) => { e.preventDefault(); setQ(qInput.trim()); }}>
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input className="h-9 pl-8 text-sm" placeholder="Поиск" value={qInput} onChange={(e) => { setQInput(e.target.value); if (!e.target.value) setQ(""); }} />
            </form>
          </div>
          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
            {listLoading && messages.length === 0 ? (
              <div className="flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
            ) : messages.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">{q ? "Ничего не найдено" : "Писем нет"}</p>
            ) : (
              <>
                {messages.map((m) => (
                  <button
                    key={m.id} onClick={() => openMessage(m)}
                    className={cn(
                      "block w-full border-b border-slate-50 px-3 py-2.5 text-left transition-colors",
                      m.id === selectedId ? "bg-blue-50" : "hover:bg-slate-50",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      {!m.seen && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                      <span className={cn("min-w-0 flex-1 truncate text-sm", m.seen ? "text-slate-700" : "font-semibold text-slate-900")}>
                        {isSentLike ? `Кому: ${m.to.map(addrName).join(", ") || "—"}` : addrName(m.from) || "(без отправителя)"}
                      </span>
                      {m.flagged && <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />}
                      {m.has_attachments && <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                      <span className="shrink-0 text-xs text-slate-400">{shortDate(m.sent_at)}</span>
                    </div>
                    <div className={cn("mt-0.5 flex items-center gap-1 truncate text-sm", m.seen ? "text-slate-600" : "font-medium text-slate-800")}>
                      {m.answered && <Reply className="h-3 w-3 shrink-0 text-slate-400" />}
                      <span className="truncate">{m.subject || "(без темы)"}</span>
                    </div>
                    {m.snippet && <p className="mt-0.5 truncate text-xs text-slate-400">{m.snippet}</p>}
                  </button>
                ))}
                {messages.length < total && (
                  <div className="p-3 text-center">
                    <Button variant="outline" size="sm" disabled={listLoading} onClick={() => loadList({ page: page + 1 })}>
                      {listLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Показать ещё
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
          <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
            {total > 0 ? `Писем: ${total}` : ""}{folder && folder.total > total && !q ? ` из ${folder.total} на сервере (последние)` : ""}
          </p>
        </div>

        {/* Письмо */}
        <div className={cn("min-h-0", selectedId ? "block" : "hidden md:block")}>{reader}</div>
      </Card>

      <ComposeDialog
        state={compose} accounts={accounts} onClose={() => setCompose(null)}
        onSent={() => {
          const replied = compose?.reply_to;
          setCompose(null);
          if (replied) setMessages((prev) => prev.map((x) => (x.id === replied ? { ...x, answered: true } : x)));
          if (folder?.role === "sent") setTimeout(() => doSync(), 300);
        }}
      />

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>Настройки почты</DialogTitle>
            <DialogDescription>{account.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Имя отправителя</Label>
              <Input value={sigForm.display_name} onChange={(e) => setSigForm({ ...sigForm, display_name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Подпись</Label>
              <Textarea rows={4} value={sigForm.signature} onChange={(e) => setSigForm({ ...sigForm, signature: e.target.value })} placeholder={"С уважением,\nИмя Фамилия\nKUB Visa"} />
            </div>
            <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-sm">
              <button className="font-medium text-blue-600 hover:underline" onClick={() => { setSettingsOpen(false); setEditing(true); }}>Пароль и серверы</button>
              <button className="font-medium text-red-600 hover:underline" onClick={() => setConfirmDisconnect(true)}>Отключить ящик</button>
            </div>
            {confirmDisconnect && (
              <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <p>Ящик отключится от CRM: пароль и копии писем удалятся из CRM. В самом почтовом ящике ничего не удалится.</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="destructive" onClick={disconnect}>Отключить</Button>
                  <Button size="sm" variant="outline" onClick={() => setConfirmDisconnect(false)}>Отмена</Button>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={saveSettings}>Сохранить</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
