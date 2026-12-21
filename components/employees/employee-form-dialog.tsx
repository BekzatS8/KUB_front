"use client";

import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AuthenticatedAvatarImage } from "@/components/authenticated-avatar-image";
import { PhotoDialog } from "@/components/shared/photo-dialog";
import { initials } from "@/lib/employee-format";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CustomSelect } from "@/components/ui/custom-select";
import { useToast } from "@/components/ui/use-toast";
import {
  type Employee, type EmployeeInput, type EmployeeType, EMPLOYEE_TYPE_LABELS,
  create_employee, delete_employee_photo, update_employee, upload_employee_photo,
} from "@/src/api/employees.api";

// Карточка сотрудника: создание и редактирование (ТЗ «доработки CRM КУБ», п.1).
// Все поля обязательны, кроме фото, email и даты увольнения. Дата увольнения
// автоматически делает тип «Уволенный».

const empty: EmployeeInput = {
  full_name: "", birth_date: "", iin: "", address: "", phone: "", email: "",
  emergency_name: "", emergency_relation: "", emergency_phone: "",
  position: "", salary: 0, hired_at: "", fired_at: "", employee_type: "permanent",
  id_doc_number: "", id_doc_issued_at: "", id_doc_issued_by: "",
};

function toInput(e?: Employee | null): EmployeeInput {
  if (!e) return { ...empty };
  const { id, has_photo, created_at, updated_at, branch_name, ...rest } = e as any;
  return {
    ...empty, ...rest, email: e.email || "", fired_at: e.fired_at || "",
    id_doc_number: e.id_doc_number || "", id_doc_issued_at: e.id_doc_issued_at || "", id_doc_issued_by: e.id_doc_issued_by || "",
  };
}

export function EmployeeFormDialog({
  open,
  employee,
  positions,
  onClose,
  onSaved,
}: {
  open: boolean;
  employee?: Employee | null;
  positions: string[];
  onClose: () => void;
  onSaved: (e: Employee) => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<EmployeeInput>(toInput(employee));
  const [salaryText, setSalaryText] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [current, setCurrent] = useState<Employee | null | undefined>(employee);
  const newPhotoRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => setCurrent(employee), [employee]);
  useEffect(() => {
    if (!photo) return setPhotoPreview(null);
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (!open) return;
    const f = toInput(employee);
    setForm(f);
    setSalaryText(f.salary ? String(f.salary) : "");
    setPhoto(null);
  }, [open, employee]);

  const set = (patch: Partial<EmployeeInput>) => setForm((f) => ({ ...f, ...patch }));

  const photoOk = (file: File) => {
    if (!/^image\/(jpeg|png)$/.test(file.type)) {
      toast({ title: "Фото — JPG или PNG", variant: "destructive" });
      return false;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: "Фото — не больше 5 МБ", variant: "destructive" });
      return false;
    }
    return true;
  };

  const pickPhoto = (file?: File | null) => {
    if (!file) return setPhoto(null);
    if (photoOk(file)) setPhoto(file);
  };

  // У существующего сотрудника фото меняется сразу из окна фото — как в
  // профиле пользователя (замечания 13.12.2026).
  const replacePhoto = async (file: File) => {
    if (!current || !photoOk(file)) return;
    setPhotoBusy(true);
    try {
      const saved = await upload_employee_photo(current.id, file);
      setCurrent(saved);
      onSaved(saved);
      toast({ title: "Фото обновлено" });
    } catch (err: any) {
      toast({ title: "Не удалось сохранить фото", description: err?.response?.data?.message ?? err?.message, variant: "destructive" });
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    if (!current) return;
    setPhotoBusy(true);
    try {
      const saved = await delete_employee_photo(current.id);
      setCurrent(saved);
      onSaved(saved);
      toast({ title: "Фото удалено" });
    } catch (err: any) {
      toast({ title: "Не удалось удалить фото", description: err?.response?.data?.message ?? err?.message, variant: "destructive" });
    } finally {
      setPhotoBusy(false);
    }
  };

  const currentPhotoSrc = current?.has_photo ? `/employees/${current.id}/photo?v=${encodeURIComponent(current.updated_at)}` : null;

  const save = async () => {
    setSaving(true);
    try {
      const payload: EmployeeInput = {
        ...form,
        salary: Number(String(salaryText).replace(/\s/g, "").replace(",", ".")) || 0,
        iin: form.iin.replace(/\D/g, ""),
      };
      let saved = employee ? await update_employee(employee.id, payload) : await create_employee(payload);
      if (photo) saved = await upload_employee_photo(saved.id, photo);
      toast({ title: employee ? "Сотрудник обновлён" : "Сотрудник добавлен" });
      onSaved(saved);
      onClose();
    } catch (err: any) {
      toast({
        title: "Не удалось сохранить",
        description: err?.response?.data?.message ?? err?.message ?? "Ошибка",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const req = <span className="text-red-500"> *</span>;
  const field = (label: string, key: keyof EmployeeInput, opts: { type?: string; placeholder?: string; required?: boolean } = {}) => (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}{opts.required !== false && req}</Label>
      <Input
        type={opts.type || "text"}
        placeholder={opts.placeholder}
        value={(form[key] as any) ?? ""}
        onChange={(e) => set({ [key]: e.target.value } as any)}
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-4">
            <button
              type="button"
              title={employee ? "Фото сотрудника" : "Добавить фото"}
              className="group relative shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              onClick={() => (employee ? setPhotoOpen(true) : newPhotoRef.current?.click())}
            >
              <Avatar className="h-16 w-16">
                {photoPreview ? (
                  <img src={photoPreview} alt="" className="h-full w-full object-cover" />
                ) : currentPhotoSrc ? (
                  <AuthenticatedAvatarImage src={currentPhotoSrc} alt={form.full_name} className="h-full w-full object-cover" />
                ) : null}
                <AvatarFallback>{initials(form.full_name || "?")}</AvatarFallback>
              </Avatar>
              <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-primary text-white shadow">
                <Camera className="h-3 w-3" />
              </span>
            </button>
            <input ref={newPhotoRef} type="file" accept="image/jpeg,image/png" className="hidden"
              onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            <div>
              <DialogTitle>{employee ? "Редактировать сотрудника" : "Новый сотрудник"}</DialogTitle>
              <DialogDescription>Поля со звёздочкой обязательны. Фото — нажмите на аватар (JPG/PNG, до 5 МБ)</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">{field("ФИО", "full_name")}</div>
          {field("Дата рождения", "birth_date", { type: "date" })}
          {field("ИИН", "iin", { placeholder: "12 цифр" })}
          <div className="sm:col-span-2">{field("Адрес проживания", "address")}</div>
          {field("Телефон", "phone", { placeholder: "+7 700 000 00 00" })}
          {field("Email (для подписания)", "email", { type: "email", required: false })}
          <div className="sm:col-span-2 mt-1 text-sm font-medium">Удостоверение личности</div>
          {field("Номер удостоверения", "id_doc_number", { required: false })}
          {field("Дата выдачи", "id_doc_issued_at", { type: "date", required: false })}
          <div className="sm:col-span-2">{field("Кем выдано", "id_doc_issued_by", { required: false, placeholder: "МВД РК" })}</div>
          <div className="sm:col-span-2 mt-1 text-sm font-medium">Экстренный контакт</div>
          {field("ФИО", "emergency_name", { required: false })}
          {field("Кем приходится", "emergency_relation", { required: false, placeholder: "муж, мама, брат…" })}
          {field("Телефон", "emergency_phone", { required: false, placeholder: "+7 700 000 00 00" })}
          <div />
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Должность{req}</Label>
            <Input list="employee-positions" value={form.position} onChange={(e) => set({ position: e.target.value })} />
            <datalist id="employee-positions">
              {positions.map((p) => <option key={p} value={p} />)}
            </datalist>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Заработная плата, ₸ в месяц{req}</Label>
            <Input inputMode="decimal" value={salaryText} onChange={(e) => setSalaryText(e.target.value)} placeholder="350000" />
          </div>
          {field("Дата начала работы", "hired_at", { type: "date" })}
          {field("Дата увольнения", "fired_at", { type: "date", required: false })}
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Тип{req}</Label>
            <CustomSelect
              value={form.fired_at ? "fired" : form.employee_type}
              onChange={(v) => set({ employee_type: v as EmployeeType })}
              disabled={!!form.fired_at}
              options={(Object.keys(EMPLOYEE_TYPE_LABELS) as EmployeeType[]).map((k) => ({ value: k, label: EMPLOYEE_TYPE_LABELS[k] }))}
            />
            {form.fired_at && <p className="text-xs text-muted-foreground">Указана дата увольнения — тип «Уволенный»</p>}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Отмена</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Сохранение…" : "Сохранить"}</Button>
        </DialogFooter>
      </DialogContent>
      <PhotoDialog
        open={photoOpen}
        onOpenChange={setPhotoOpen}
        title="Фото сотрудника"
        src={currentPhotoSrc}
        fallback={initials(form.full_name || "?")}
        hint="JPG или PNG, до 5 МБ"
        busy={photoBusy}
        onUpload={replacePhoto}
        onDelete={removePhoto}
      />
    </Dialog>
  );
}
