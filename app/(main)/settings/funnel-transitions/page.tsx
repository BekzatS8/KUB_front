"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

// Переходы между воронками теперь вкладка на странице «Воронки»
// (замечания 13.12.2026); старая ссылка ведёт туда.
export default function FunnelTransitionsRedirect() {
  const router = useRouter()
  useEffect(() => {
    router.replace("/settings/funnels?tab=transitions")
  }, [router])
  return null
}
