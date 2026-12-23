"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Save, RotateCcw, Upload, Trash2, ImagePlus, Camera, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useNightMode } from "@/hooks/useNightMode";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AuthenticatedAvatarImage } from "@/components/authenticated-avatar-image";
import * as ProfileAPI from "@/src/api/profile.api";
import { changeOwnPassword } from "@/src/api/users.api";
import type { User } from "@/src/models/users.model";
import { getRoleName } from "@/src/models/roles.enum";

type ProfileForm = {
  first_name: string;
  last_name: string;
  middle_name: string;
  iin: string;
  phone: string;
  address: string;
  extra_info: string;
};

const formFromUser = (user: User): ProfileForm => ({
  first_name: user.first_name || "",
  last_name: user.last_name || "",
  middle_name: user.middle_name || "",
  iin: user.iin || user.bin_iin || "",
  phone: user.phone || "",
  address: user.address || "",
  extra_info: user.extra_info || "",
});

const fullName = (user?: Partial<User> | null) =>
  [user?.last_name, user?.first_name, user?.middle_name].filter(Boolean).join(" ").trim() ||
  user?.full_name ||
  user?.email ||
  "Пользователь";

const initials = (user?: Partial<User> | null) => {
  const name = fullName(user);
  const parts = name.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || "U") + (parts[1]?.[0] || "");
};

export default function ProfilePage() {
  const { night, setNight } = useNightMode();
  const [user, setUser] = useState<User | null>(null);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);
  // Фото профиля — в отдельном окне по нажатию на аватар (замечание 10.12.2026:
  // блок на странице занимал слишком много места).
  const [photoOpen, setPhotoOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0, scale: 1, size: 192 });
  const [dragging, setDragging] = useState(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { toast } = useToast();
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [pwSaving, setPwSaving] = useState(false);
  // Соцсети и интересы (замечания 13.12.2026)
  const [extras, setExtras] = useState<ProfileAPI.ProfileExtras>({ social_links: [], interests: "" });
  const [savedExtras, setSavedExtras] = useState<ProfileAPI.ProfileExtras>({ social_links: [], interests: "" });

  useEffect(() => {
    ProfileAPI.getProfileExtras()
      .then((x) => { setExtras(x); setSavedExtras(x); })
      .catch(() => {});
  }, []);

  async function changePassword() {
    if (!pwForm.current || !pwForm.next) {
      toast({ title: "Заполните текущий и новый пароль", variant: "destructive" });
      return;
    }
    if (pwForm.next.length < 6) {
      toast({ title: "Новый пароль не короче 6 символов", variant: "destructive" });
      return;
    }
    if (pwForm.next !== pwForm.confirm) {
      toast({ title: "Новый пароль и подтверждение не совпадают", variant: "destructive" });
      return;
    }
    setPwSaving(true);
    try {
      await changeOwnPassword(pwForm.current, pwForm.next);
      toast({ title: "Пароль изменён" });
      setPwForm({ current: "", next: "", confirm: "" });
    } catch (e: any) {
      toast({ title: "Ошибка", description: e?.message || "Не удалось изменить пароль", variant: "destructive" });
    } finally {
      setPwSaving(false);
    }
  }

  const roleName = useMemo(() => {
    const id = user?.role?.id || 0;
    return getRoleName(id) || "Пользователь";
  }, [user]);

  useEffect(() => {
    ProfileAPI.getProfile()
      .then((profile) => {
        setUser(profile);
        setForm(formFromUser(profile));
        setCrop({
          x: Number(profile.avatar?.crop_x || 0),
          y: Number(profile.avatar?.crop_y || 0),
          scale: Number(profile.avatar?.crop_scale || 1),
          size: Number(profile.avatar?.crop_size || 192),
        });
      })
      .catch(() => {
        toast({ variant: "destructive", title: "Ошибка", description: "Не удалось загрузить профиль" });
      })
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const updateField = (field: keyof ProfileForm, value: string) => {
    setForm((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const saveProfile = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const updated = await ProfileAPI.updateProfile(form);
      setUser(updated);
      setForm(formFromUser(updated));
      const x = await ProfileAPI.saveProfileExtras({
        social_links: extras.social_links.filter((l) => l.value.trim()),
        interests: extras.interests,
      });
      setExtras(x);
      setSavedExtras(x);
      toast({ title: "Профиль сохранён" });
    } catch {
      toast({ variant: "destructive", title: "Ошибка", description: "Не удалось сохранить профиль" });
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    if (user) setForm(formFromUser(user));
    setExtras(savedExtras);
  };

  const setLink = (i: number, patch: Partial<ProfileAPI.SocialLink>) =>
    setExtras((p) => ({ ...p, social_links: p.social_links.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      toast({ variant: "destructive", title: "Ошибка", description: "Неверный формат файла" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ variant: "destructive", title: "Ошибка", description: "Файл слишком большой" });
      return;
    }
    setSelectedFile(file);
    setCrop({ x: 0, y: 0, scale: 1, size: 192 });
  };

  const saveAvatar = async () => {
    if (!selectedFile) return;
    setAvatarSaving(true);
    try {
      await ProfileAPI.uploadAvatar(selectedFile);
      const updated = await ProfileAPI.updateAvatarCrop({
        crop_x: crop.x,
        crop_y: crop.y,
        crop_scale: crop.scale,
        crop_size: crop.size,
      });
      setUser(updated);
      setSelectedFile(null);
      if (inputRef.current) inputRef.current.value = "";
      setPhotoOpen(false);
      toast({ title: "Фото загружено" });
    } catch {
      toast({ variant: "destructive", title: "Ошибка", description: "Не удалось сохранить аватар" });
    } finally {
      setAvatarSaving(false);
    }
  };

  const deleteAvatar = async () => {
    setAvatarSaving(true);
    try {
      const updated = await ProfileAPI.deleteAvatar();
      setUser(updated);
      setSelectedFile(null);
      setPhotoOpen(false);
      toast({ title: "Аватар удалён" });
    } catch {
      toast({ variant: "destructive", title: "Ошибка", description: "Не удалось удалить аватар" });
    } finally {
      setAvatarSaving(false);
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !lastPoint.current) return;
    const dx = event.clientX - lastPoint.current.x;
    const dy = event.clientY - lastPoint.current.y;
    lastPoint.current = { x: event.clientX, y: event.clientY };
    setCrop((prev) => ({ ...prev, x: prev.x + dx, y: prev.y + dy }));
  };

  if (loading || !form) {
    return <div className="p-8 text-slate-600">Загрузка профиля...</div>;
  }

  if (!user) {
    return <div className="p-8 text-slate-600">Не удалось загрузить данные профиля</div>;
  }

  const currentAvatar = user.avatar_url || user.avatar?.url;

  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Профиль</h1>
        <p className="text-sm text-slate-600">{user.email}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[280px_1fr]">
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPhotoOpen(true)}
                className="group relative shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                title="Изменить фото профиля"
              >
                <Avatar className="h-16 w-16">
                  <AuthenticatedAvatarImage src={currentAvatar} alt={fullName(user)} className="h-full w-full object-cover" />
                  <AvatarFallback className="text-lg">{initials(user)}</AvatarFallback>
                </Avatar>
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <Camera className="h-5 w-5" />
                </span>
                <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-primary text-white shadow">
                  <Camera className="h-3 w-3" />
                </span>
              </button>
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">{fullName(user)}</p>
                <p className="truncate text-xs text-slate-500">{user.email}</p>
              </div>
            </div>
            <div className="divide-y rounded-md border text-sm">
              <Readonly label="Роль" value={roleName} />
              <Readonly label="Филиал" value={user.branch?.name || "—"} />
              <Readonly label="Должность" value={user.position || "—"} />
              <Readonly label="Статус" value={user.is_active ? "Активен" : "Неактивен"} />
            </div>
            <div className="flex items-center justify-between gap-2 rounded-md border px-3 py-2">
              <Label htmlFor="night_mode" className="cursor-pointer text-sm font-medium text-slate-900">Ночной режим</Label>
              <Switch
                id="night_mode"
                checked={night}
                onCheckedChange={(on) => {
                  setNight(on).catch(() => toast({ variant: "destructive", title: "Не удалось запомнить ночной режим" }));
                }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Личные данные</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-4 pt-0">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <Field label="Фамилия" value={form.last_name} onChange={(v) => updateField("last_name", v)} />
              <Field label="Имя" value={form.first_name} onChange={(v) => updateField("first_name", v)} />
              <Field label="Отчество" value={form.middle_name} onChange={(v) => updateField("middle_name", v)} />
              <Field label="ИИН" value={form.iin} onChange={(v) => updateField("iin", v)} />
              <Field label="Телефон" value={form.phone} onChange={(v) => updateField("phone", v)} />
              <Field label="Адрес" value={form.address} onChange={(v) => updateField("address", v)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="extra_info" className="text-xs text-slate-500">Дополнительная информация</Label>
              <Textarea id="extra_info" rows={2} value={form.extra_info} onChange={(e) => updateField("extra_info", e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-slate-500">Социальные сети</Label>
                <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 text-xs"
                  disabled={extras.social_links.length >= 20}
                  onClick={() => setExtras((p) => ({ ...p, social_links: [...p.social_links, { network: "instagram", value: "" }] }))}>
                  <Plus className="h-3.5 w-3.5" />Добавить
                </Button>
              </div>
              {extras.social_links.length === 0 && <p className="text-xs text-slate-400">Не указаны</p>}
              {extras.social_links.map((l, i) => {
                const net = ProfileAPI.SOCIAL_NETWORKS.find((n) => n.value === l.network);
                return (
                  <div key={i} className="flex gap-2">
                    <select className="h-9 w-36 shrink-0 rounded-md border bg-white px-2 text-sm" value={l.network}
                      onChange={(e) => setLink(i, { network: e.target.value })}>
                      {ProfileAPI.SOCIAL_NETWORKS.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
                    </select>
                    <Input className="h-9" value={l.value} placeholder={net?.placeholder} maxLength={300}
                      onChange={(e) => setLink(i, { value: e.target.value })} />
                    <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" title="Убрать"
                      onClick={() => setExtras((p) => ({ ...p, social_links: p.social_links.filter((_, j) => j !== i) }))}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1">
              <Label htmlFor="interests" className="text-xs text-slate-500">Интересы и хобби</Label>
              <Textarea id="interests" rows={2} maxLength={1000} placeholder="Например: футбол, путешествия, чтение"
                value={extras.interests} onChange={(e) => setExtras((p) => ({ ...p, interests: e.target.value }))} />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={resetForm} disabled={saving}>
                <RotateCcw className="mr-2 h-4 w-4" />
                Отменить
              </Button>
              <Button size="sm" onClick={saveProfile} disabled={saving}>
                <Save className="mr-2 h-4 w-4" />
                Сохранить
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={photoOpen}
        onOpenChange={(open) => {
          setPhotoOpen(open);
          if (!open) setSelectedFile(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Фото профиля</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-6">
          <div className="flex flex-col gap-3">
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFileChange} />
            <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
              <ImagePlus className="h-4 w-4 mr-2" />
              Загрузить фото
            </Button>
            <Button type="button" variant="outline" onClick={deleteAvatar} disabled={avatarSaving || !(user.avatar_url || user.avatar?.url)}>
              <Trash2 className="h-4 w-4 mr-2" />
              Удалить аватар
            </Button>
          </div>

          <div className="space-y-4">
            <div
              className="relative h-52 w-52 overflow-hidden rounded-full border bg-slate-100"
              onPointerDown={(event) => {
                setDragging(true);
                lastPoint.current = { x: event.clientX, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={onPointerMove}
              onPointerUp={() => {
                setDragging(false);
                lastPoint.current = null;
              }}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Так будет выглядеть ваша аватарка"
                  className="absolute left-1/2 top-1/2 max-w-none select-none"
                  draggable={false}
                  style={{
                    width: `${crop.size}px`,
                    transform: `translate(calc(-50% + ${crop.x}px), calc(-50% + ${crop.y}px)) scale(${crop.scale})`,
                  }}
                />
              ) : (
                // Новое фото ещё не выбрано — показываем текущее (замечания 13.12.2026)
                <div className="relative h-full w-full flex items-center justify-center text-3xl font-semibold text-slate-500">
                  {initials(user)}
                  {currentAvatar && (
                    <AuthenticatedAvatarImage src={currentAvatar} alt={fullName(user)} className="absolute inset-0 h-full w-full object-cover" />
                  )}
                </div>
              )}
            </div>
            <p className="text-sm text-slate-600">{previewUrl ? "Так будет выглядеть ваша аватарка" : currentAvatar ? "Текущее фото" : "Фото не загружено"}</p>
            <div className="max-w-sm space-y-2">
              <Label htmlFor="zoom">Масштаб</Label>
              <Input
                id="zoom"
                type="range"
                min="0.5"
                max="3"
                step="0.05"
                value={crop.scale}
                onChange={(e) => setCrop((prev) => ({ ...prev, scale: Number(e.target.value) }))}
                disabled={!previewUrl}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={saveAvatar} disabled={!selectedFile || avatarSaving}>
                <Upload className="h-4 w-4 mr-2" />
                Сохранить аватар
              </Button>
              <Button variant="outline" onClick={() => inputRef.current?.click()}>
                Выбрать другое фото
              </Button>
              <Button variant="outline" onClick={() => setSelectedFile(null)} disabled={!selectedFile}>
                Отмена
              </Button>
            </div>
          </div>
        </div>
        </DialogContent>
      </Dialog>

      {/* Пароли — в один столбец слева, с подсказкой (замечания 13.12.2026) */}
      <Card>
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-base">Смена пароля</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className="max-w-sm space-y-3">
            <div className="space-y-1">
              <Label htmlFor="pw_current" className="text-xs text-slate-500">Текущий пароль</Label>
              <PasswordInput id="pw_current" autoComplete="current-password" value={pwForm.current}
                onChange={(e) => setPwForm((p) => ({ ...p, current: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="pw_next" className="text-xs text-slate-500">Новый пароль</Label>
              <PasswordInput id="pw_next" autoComplete="new-password" value={pwForm.next}
                onChange={(e) => setPwForm((p) => ({ ...p, next: e.target.value }))} />
              <p className="text-xs text-slate-500">
                Не короче 6 символов. Надёжнее — 8 и больше, с буквами разного регистра, цифрами и знаками; не используйте дату рождения и пароль от другой почты.
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="pw_confirm" className="text-xs text-slate-500">Повторите новый пароль</Label>
              <PasswordInput id="pw_confirm" autoComplete="new-password" value={pwForm.confirm}
                onChange={(e) => setPwForm((p) => ({ ...p, confirm: e.target.value }))} />
              {pwForm.confirm && pwForm.next !== pwForm.confirm && (
                <p className="text-xs text-rose-600">Пароли не совпадают</p>
              )}
            </div>
            <Button size="sm" onClick={changePassword} disabled={pwSaving}>
              <Save className="mr-2 h-4 w-4" />
              {pwSaving ? "Сохранение…" : "Изменить пароль"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = label.toLowerCase().replace(/\s+/g, "_");
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-slate-500">{label}</Label>
      <Input id={id} className="h-9" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Readonly({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-1.5">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="truncate text-right font-medium text-slate-900">{value}</span>
    </div>
  );
}
