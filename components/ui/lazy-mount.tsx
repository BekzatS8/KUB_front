"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// LazyMount рисует содержимое, только когда блок подъезжает к экрану, и дальше
// держит его смонтированным. На странице «Лиды» воронки идут одна под другой:
// раньше доски всех воронок грузились и рисовались сразу при открытии.
export function LazyMount({
  children,
  eager = false,
  minHeight = 240,
  rootMargin = "600px 0px",
}: {
  children: ReactNode;
  eager?: boolean;
  minHeight?: number;
  rootMargin?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(eager);

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible, rootMargin]);

  if (visible) return <>{children}</>;
  return (
    <div ref={ref} style={{ minHeight }} className="flex items-center justify-center text-xs text-gray-400">
      Воронка загрузится при прокрутке…
    </div>
  );
}
