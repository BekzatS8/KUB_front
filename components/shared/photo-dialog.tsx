"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AuthenticatedAvatarImage } from "@/components/authenticated-avatar-image";

// Окно фото (замечания 13.12.2026): по нажатию на фото сотрудника или логотип
// организации оно открывается крупно, здесь же его можно заменить или удалить.
export function PhotoDialog({
  open,
  onOpenChange,
  title,
  src,
  fallback,
  accept = "image/jpeg,image/png",
  hint,
  canEdit = true,
  busy = false,
  onUpload,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Путь API к текущему фото (грузится с токеном); пусто — фото нет */
  src?: string | null;
  /** Что показать, если фото нет (инициалы) */
  fallback: string;
  accept?: string;
  hint?: string;
  canEdit?: boolean;
  busy?: boolean;
  onUpload?: (file: File) => void | Promise<void>;
  onDelete?: () => void | Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [loaded, setLoaded] = useState(0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {hint && <DialogDescription>{hint}</DialogDescription>}
        </DialogHeader>
        <div className="flex min-h-[18rem] items-center justify-center rounded-lg border bg-slate-50 p-2">
          {src ? (
            <AuthenticatedAvatarImage
              key={`${src}-${loaded}`}
              src={src}
              alt={title}
              className="max-h-[60vh] max-w-full rounded-md object-contain"
            />
          ) : (
            <span className={fallback.length > 3 ? "text-sm text-slate-400" : "text-5xl font-semibold text-slate-400"}>{fallback}</span>
          )}
        </div>
        {canEdit && (
          <div className="flex flex-wrap justify-end gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={accept}
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f && onUpload) {
                  await onUpload(f);
                  setLoaded((n) => n + 1);
                }
              }}
            />
            {src && onDelete && (
              <Button variant="outline" size="sm" className="gap-1.5 text-rose-600" disabled={busy} onClick={() => onDelete()}>
                <Trash2 className="h-4 w-4" />
                Удалить
              </Button>
            )}
            {onUpload && (
              <Button size="sm" className="gap-1.5" disabled={busy} onClick={() => inputRef.current?.click()}>
                <ImagePlus className="h-4 w-4" />
                {src ? "Заменить" : "Загрузить"}
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
