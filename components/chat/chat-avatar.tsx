"use client";

import { Users } from "lucide-react";
import { AuthenticatedAvatarImage } from "@/components/authenticated-avatar-image";
import { cn } from "@/lib/utils";
import { initials } from "./chat-utils";

const COLORS = [
  "bg-sky-100 text-sky-700", "bg-violet-100 text-violet-700", "bg-emerald-100 text-emerald-700",
  "bg-amber-100 text-amber-700", "bg-rose-100 text-rose-700", "bg-teal-100 text-teal-700",
  "bg-indigo-100 text-indigo-700", "bg-orange-100 text-orange-700",
];

export function colorFor(seed: number) {
  return COLORS[Math.abs(seed) % COLORS.length];
}

/**
 * Аватар чата или сотрудника: картинка (через API с токеном) или инициалы.
 * online — зелёная точка «в сети».
 */
export function ChatAvatar({
  src,
  name,
  seed = 0,
  group = false,
  online = false,
  size = 40,
  className,
}: {
  src?: string | null;
  name?: string;
  seed?: number;
  group?: boolean;
  online?: boolean;
  size?: number;
  className?: string;
}) {
  const dot = Math.max(10, Math.round(size / 4));
  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }}>
      <div
        className={cn("flex h-full w-full items-center justify-center overflow-hidden rounded-full font-semibold", colorFor(seed))}
        style={{ fontSize: Math.max(11, Math.round(size / 2.8)) }}
      >
        {group && !src ? <Users style={{ width: size / 2.2, height: size / 2.2 }} /> : initials(name)}
        {src && (
          <AuthenticatedAvatarImage src={src} alt={name || ""} className="absolute inset-0 h-full w-full rounded-full object-cover" />
        )}
      </div>
      {online && (
        <span
          className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-green-500"
          style={{ width: dot, height: dot }}
        />
      )}
    </div>
  );
}
