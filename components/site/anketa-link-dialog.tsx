"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/ui/use-toast";
import { Copy, Loader2, MessageCircle, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  createSiteAnketaLink,
  SITE_ANKETA_STATUS_LABELS,
  type SiteAnketaLink,
} from "@/src/api/site-integration.api";
import { getWazzupChannels, sendWazzupMessage, type WazzupChannel } from "@/src/api/integrations_wazzup.api";

const TRANSPORT_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  instagram: "Instagram",
};

function anketaMessage(url: string) {
  return `Здравствуйте! Заполните, пожалуйста, анкету для оформления визы: ${url}`;
}

// Ссылка на анкету клиента на сайте kubvisa.kz (15.12.2026). Клиент заполняет
// анкету по личной ссылке, сайт присылает заявку, анкета проходит проверку в
// Ленте и заводит (или дополняет) карточку клиента.

function errorText(err: any) {
  const d = err?.response?.data;
  if (d?.fields) return Object.values(d.fields).join("; ");
  return d?.message || "Не удалось получить ссылку";
}

export function AnketaLinkDialog({
  open,
  onOpenChange,
  clientId,
  clientName,
  clientPhone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // С карточкой клиента данные берутся из неё, а сайт не плодит ссылки.
  clientId?: number;
  clientName?: string;
  clientPhone?: string;
}) {
  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<SiteAnketaLink | null>(null);
  // Ошибку показываем в самом окне: на некоторых страницах всплывающие
  // уведомления этого окна не видны (17.12.2026).
  const [error, setError] = useState("");
  // «Отправить через» — подключённые каналы мессенджера CRM (17.12.2026).
  const [channels, setChannels] = useState<WazzupChannel[]>([]);
  const [channelId, setChannelId] = useState("");
  const [recipient, setRecipient] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState("");
  const channel = channels.find((c) => c.channel_id === channelId);
  const transport = channel?.transport || "whatsapp";

  useEffect(() => {
    if (!open) return;
    setLink(null);
    setError("");
    setSent("");
    setLastName("");
    setFirstName("");
    setPhone("");
    setCountry("");
    setComment("");
  }, [open]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await createSiteAnketaLink({
        client_id: clientId,
        last_name: lastName.trim() || undefined,
        first_name: firstName.trim() || undefined,
        phone: phone.trim() || undefined,
        country: country.trim() || undefined,
        comment: comment.trim() || undefined,
      });
      setLink(res);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      toast({ title: "Ссылка скопирована" });
    } catch {
      toast({ title: "Не удалось скопировать — выделите ссылку вручную", variant: "destructive" });
    }
  };

  const phoneDigits = (phone || clientPhone || "").replace(/\D/g, "").replace(/^8(\d{10})$/, "7$1");

  // Каналы грузим, когда ссылка готова; без доступа к мессенджеру — пусто,
  // остаётся «Открыть WhatsApp».
  useEffect(() => {
    if (!link) return;
    getWazzupChannels()
      .then((res) => {
        const list = (res?.value || []).filter((c) => String(c.status || "").toLowerCase() === "active");
        setChannels(list);
        setChannelId((prev) => prev || list.find((c) => c.transport === "whatsapp")?.channel_id || list[0]?.channel_id || "");
      })
      .catch(() => setChannels([]));
  }, [link]);

  // Получатель: для WhatsApp — номер из анкеты, для Telegram/Instagram — username.
  useEffect(() => {
    setRecipient(transport === "whatsapp" ? phoneDigits : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transport, link]);

  const sendVia = async () => {
    if (!link || !channelId) return;
    const to =
      transport === "whatsapp"
        ? recipient.replace(/\D/g, "").replace(/^8(\d{10})$/, "7$1")
        : recipient.replace(/^@/, "").trim();
    if (!to || (transport === "whatsapp" && to.length < 11)) {
      setError(transport === "whatsapp" ? "Укажите номер WhatsApp клиента" : "Укажите username клиента");
      return;
    }
    setSending(true);
    setError("");
    try {
      await sendWazzupMessage(to, anketaMessage(link.url), transport, channelId);
      setSent(`Отправлено через ${TRANSPORT_LABELS[transport] || transport}. Переписка — в мессенджере CRM.`);
    } catch (e: any) {
      const d = e?.response?.data;
      setError(d?.message || d?.error || "Не удалось отправить. Скопируйте ссылку и отправьте вручную.");
    } finally {
      setSending(false);
    }
  };

  const sendWhatsApp = () => {
    if (!link) return;
    const text = encodeURIComponent(anketaMessage(link.url));
    window.open(`https://wa.me/${phoneDigits.length >= 11 ? phoneDigits : ""}?text=${text}`, "_blank");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ссылка на анкету</DialogTitle>
          <DialogDescription>
            {clientId
              ? `Личная ссылка для клиента${clientName ? ` «${clientName}»` : ""}. Данные карточки подставятся в анкету.`
              : "Клиент заполнит анкету на сайте. После проверки в Ленте он появится в CRM. Поля ниже необязательны — они подставятся в анкету."}
          </DialogDescription>
        </DialogHeader>

        {link ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
              <Button variant="outline" onClick={copy} title="Скопировать">
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              {link.reused ? "У клиента уже есть незаполненная анкета — это её ссылка. " : ""}
              Статус: {SITE_ANKETA_STATUS_LABELS[link.status] || link.status}. Ссылка личная, не публикуйте её.
            </p>
            {channels.length > 0 && (
              <div className="space-y-2 rounded-md border p-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="ank-channel">Отправить через</Label>
                    <select
                      id="ank-channel"
                      className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
                      value={channelId}
                      onChange={(e) => {
                        setChannelId(e.target.value);
                        setSent("");
                        setError("");
                      }}
                    >
                      {channels.map((ch) => (
                        <option key={ch.id} value={ch.channel_id}>
                          {TRANSPORT_LABELS[ch.transport] || ch.transport} · {ch.name || ch.phone || ch.username || ch.channel_id}
                          {ch.branch_name ? ` · ${ch.branch_name}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ank-to">{transport === "whatsapp" ? "Номер клиента" : "Username клиента"}</Label>
                    <Input
                      id="ank-to"
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      placeholder={transport === "whatsapp" ? "77001234567" : "username"}
                    />
                  </div>
                </div>
                {sent && <p className="text-sm text-emerald-700">{sent}</p>}
              </div>
            )}
            {error && (
              <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={copy}>
                <Copy className="mr-2 h-4 w-4" /> Скопировать
              </Button>
              {channels.length > 0 ? (
                <Button onClick={sendVia} disabled={sending || !channelId}>
                  {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                  Отправить
                </Button>
              ) : (
                <Button onClick={sendWhatsApp} className="bg-emerald-600 hover:bg-emerald-700">
                  <MessageCircle className="mr-2 h-4 w-4" /> Открыть WhatsApp
                </Button>
              )}
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            {!clientId && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="ank-last">Фамилия</Label>
                    <Input id="ank-last" value={lastName} onChange={(e) => setLastName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ank-first">Имя</Label>
                    <Input id="ank-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="ank-phone">Телефон</Label>
                    <Input id="ank-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+7XXXXXXXXXX" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ank-country">Страна поездки</Label>
                    <Input id="ank-country" value={country} onChange={(e) => setCountry(e.target.value)} />
                  </div>
                </div>
              </>
            )}
            <div className="space-y-1">
              <Label htmlFor="ank-comment">Заметка для лида (клиент не видит)</Label>
              <Textarea
                id="ank-comment"
                rows={2}
                maxLength={300}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Отмена
              </Button>
              <Button onClick={submit} disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Создать ссылку
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
