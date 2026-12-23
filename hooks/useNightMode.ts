"use client"

import { useEffect } from "react"
import { useTheme } from "next-themes"
import { loadMySettings, saveMySetting } from "@/hooks/useViewSettings"

/** Переключатель «Ночной режим»: применяется сразу, запоминается у сотрудника. */
export function useNightMode() {
  const { resolvedTheme, setTheme } = useTheme()
  return {
    night: resolvedTheme === "dark",
    setNight: (on: boolean) => {
      setTheme(on ? "dark" : "light")
      return saveMySetting("theme", { dark: on })
    },
  }
}

/** При входе и загрузке CRM включает тему, выбранную этим сотрудником. */
export function useApplySavedTheme() {
  const { setTheme } = useTheme()
  useEffect(() => {
    let cancelled = false
    loadMySettings()
      .then((s) => { if (!cancelled) setTheme(s.theme?.dark ? "dark" : "light") })
      .catch(() => {})
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
