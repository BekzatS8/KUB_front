"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { get_my_settings, save_my_setting, type MySettingKey } from "@/src/api/settings.api"

// Настройки просмотра сотрудника: один запрос на вкладку, дальше — из памяти.
// Ключ кэша — id пользователя: после выхода и входа под другим — чужих нет.
let cache: { user: string; data: Promise<Record<string, any>> } | null = null
let values: { user: string; data: Record<string, any> } | null = null
let saving: Promise<unknown> = Promise.resolve()

export function currentUserKey(): string {
  try {
    const token = localStorage.getItem("auth_token") || ""
    return String(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).user_id || "")
  } catch {
    return ""
  }
}

export function loadMySettings(): Promise<Record<string, any>> {
  const user = currentUserKey()
  if (!user) return Promise.resolve({})
  if (cache?.user !== user) {
    const entry = {
      user,
      data: get_my_settings().then((data) => {
        values = { user, data }
        return data
      }),
    }
    cache = entry
    // Не загрузилось — в следующий раз спросим снова.
    entry.data.catch(() => { if (cache === entry) cache = null })
  }
  return cache!.data
}

export function saveMySetting(key: MySettingKey, value: Record<string, any>): Promise<unknown> {
  const user = currentUserKey()
  if (values?.user === user) values.data = { ...values.data, [key]: value }
  if (values) cache = { user, data: Promise.resolve(values.data) }
  // По очереди: иначе ранний запрос мог прийти позже и вернуть старый выбор.
  saving = saving.catch(() => {}).then(() => save_my_setting(key, value))
  saving.catch((e) => console.error("Не удалось сохранить настройки просмотра", e))
  return saving
}

/** Сохранённый вид раздела. ready — настройки пришли (или их не удалось получить). */
export function useViewSettings<T extends Record<string, any>>(key: MySettingKey, defaults: T) {
  const initial = () =>
    typeof window !== "undefined" && values && values.user === currentUserKey() ? { ...defaults, ...(values.data[key] || {}) } : null
  const [view, setView] = useState<T>(() => initial() || defaults)
  const [ready, setReady] = useState(() => initial() !== null)
  const viewRef = useRef(view)
  viewRef.current = view
  const touched = useRef(false)

  useEffect(() => {
    if (ready) return
    let cancelled = false
    loadMySettings()
      .then((all) => {
        if (cancelled || touched.current) return
        const next = { ...viewRef.current, ...(all[key] || {}) }
        viewRef.current = next
        setView(next)
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setReady(true) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const update = useCallback((patch: Partial<T>) => {
    touched.current = true
    const next = { ...viewRef.current, ...patch }
    viewRef.current = next
    setView(next)
    saveMySetting(key, next)
  }, [key])

  return { view, ready, update }
}
