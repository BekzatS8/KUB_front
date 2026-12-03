import api from './index'

// Всплывающие напоминания о встречах и задачах (замечание 03.12.2026).
export type ReminderItem = {
  kind: 'meeting' | 'task'
  id: number
  /** meeting — наступило время встречи; reminder — напоминание задачи; due — срок задачи. */
  reason: 'meeting' | 'reminder' | 'due'
  trigger_at: string
  title: string
  description?: string
  starts_at?: string
  ends_at?: string
  due_date?: string
  priority?: string
  lead_id?: number
  lead_title?: string
  client_id?: number
}

export async function get_due_reminders(): Promise<ReminderItem[]> {
  const res = await api.get('/reminders/due')
  return Array.isArray(res.data?.items) ? res.data.items : []
}

export async function snooze_reminder(it: ReminderItem, minutes: number): Promise<void> {
  await api.post(`/reminders/${it.kind}/${it.id}/snooze`, { trigger_at: it.trigger_at, minutes })
}

export async function dismiss_reminder(it: ReminderItem): Promise<void> {
  await api.post(`/reminders/${it.kind}/${it.id}/dismiss`, { trigger_at: it.trigger_at })
}

export async function reschedule_reminder(it: ReminderItem, at: Date): Promise<void> {
  await api.post(`/reminders/${it.kind}/${it.id}/reschedule`, { trigger_at: it.trigger_at, at: at.toISOString() })
}
