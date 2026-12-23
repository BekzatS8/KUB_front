import api from './index'
import type * as Models from '@/src/models/leads.model'

export async function create_lead(payload: Models.Leads_Create_lead_Request, params?: Record<string, any>): Promise<any> {
  const res = await api.post(`/leads`, payload)
  return res.data
}

export async function get_lead(payload?: void, params?: Record<string, any>): Promise<any> {
  const res = await api.get(`/leads/${params?.id}`, params ? { params } : {})
  return res.data
}

export async function update_lead(payload: Models.Leads_Update_lead_Request, params?: Record<string, any>): Promise<any> {
  const res = await api.put(`/leads/${params?.id}`, payload)
  return res.data
}

export async function delete_lead(payload?: void, params?: Record<string, any>): Promise<any> {
  const res = await api.delete(`/leads/${params?.id}`, params ? { params } : {})
  return res.data
}

export async function convert_lead_to_deal(payload: Models.Leads_Convert_lead_to_deal_Request, params?: Record<string, any>): Promise<any> {
  const res = await api.put(`/leads/${params?.id}/convert`, payload)
  return res.data
}

export async function list_leads(payload?: void, params?: Record<string, any>): Promise<any> {
  const res = await api.get(`/leads`, { params: { ...params, paginate: true } })
  return res.data
}

export async function list_my_leads(payload?: void, params?: Record<string, any>): Promise<any> {
  const res = await api.get(`/leads/my`, { params: { ...params, paginate: true } })
  return res.data
}

export async function assign_lead(payload: Models.Leads_Assign_lead_Request, params?: Record<string, any>): Promise<any> {
  const res = await api.post(`/leads/${params?.id}/assign`, payload)
  return res.data
}

// Кому можно передать лид (админ и руководство): работающие сотрудники,
// которые видят этот лид (тот же филиал; руководство и админ — любые).
export interface LeadAssignee {
  id: number
  name: string
  role_id: number
  branch_id?: number | null
  is_elevated: boolean
}

export async function get_lead_assignees(leadId: number): Promise<LeadAssignee[]> {
  const res = await api.get(`/leads/${leadId}/assignees`)
  return res.data?.items || []
}

// «Взять себе» — лид без ответственного (или уволенного сотрудника) переходит
// текущему пользователю. 409 — его уже взял кто-то другой.
export async function take_lead(leadId: number): Promise<any> {
  const res = await api.post(`/leads/${leadId}/take`, {})
  return res.data
}

export async function update_lead_status(payload: Models.Leads_Update_lead_status_Request, params?: Record<string, any>): Promise<any> {
  const res = await api.post(`/leads/${params?.id}/status`, payload)
  return res.data
}

export async function archive_lead(payload?: { reason?: string }, params?: Record<string, any>): Promise<any> {
  const res = await api.post(`/leads/${params?.id}/archive`, payload)
  return res.data
}

export async function unarchive_lead(payload?: void, params?: Record<string, any>): Promise<any> {
  const res = await api.post(`/leads/${params?.id}/unarchive`)
  return res.data
}

export async function move_lead_stage(
  payload: { stage_id: number },
  params?: Record<string, any>
): Promise<any> {
  const res = await api.post(`/leads/${params?.id}/move`, payload)
  return res.data
}

// Перемещение лида в другую воронку (напр. вернуть ошибочно переданный лид).
export async function move_lead_to_funnel(
  leadId: number | string,
  funnelId: number
): Promise<any> {
  const res = await api.patch(`/leads/${leadId}/funnel`, { funnel_id: funnelId })
  return res.data
}

// Корзина (ТЗ п.7.1)
export async function restore_lead(payload?: void, params?: Record<string, any>): Promise<any> {
  const res = await api.post(`/leads/${params?.id}/restore`)
  return res.data
}

// ─── Карточка лида (ТЗ «доработки CRM КУБ», п.3) ───────────────────────────

export interface LeadBrief {
  brief_full_name: string
  brief_country: string
  brief_visa_type: string
  brief_city: string
  brief_age: string
  brief_comment: string
}

export interface LeadHistoryEntry {
  id: number
  lead_id: number
  user_id?: number
  user_name?: string
  action: string
  field?: string
  old_value?: string
  new_value?: string
  comment?: string
  created_at: string
}

export async function update_lead_brief(leadId: number, brief: LeadBrief): Promise<any> {
  const res = await api.put(`/leads/${leadId}/brief`, brief)
  return res.data
}

export async function hand_lead_to_sales(leadId: number): Promise<any> {
  const res = await api.post(`/leads/${leadId}/hand-to-sales`)
  return res.data
}

export async function return_lead(leadId: number, reason: string): Promise<any> {
  const res = await api.post(`/leads/${leadId}/return`, { reason })
  return res.data
}

export async function merge_leads(targetLeadId: number, sourceLeadId: number): Promise<any> {
  const res = await api.post(`/leads/${targetLeadId}/merge`, { lead_id: sourceLeadId })
  return res.data
}

export async function get_lead_history(leadId: number): Promise<LeadHistoryEntry[]> {
  const res = await api.get(`/leads/${leadId}/history`)
  return Array.isArray(res.data?.items) ? res.data.items : []
}

// Лид переписки мессенджера — кнопка «Профиль» (ТЗ п.4). null — лида нет.
export async function find_lead_by_chat(transport: string, chatId: string): Promise<number | null> {
  try {
    const res = await api.get(`/leads/by-chat`, { params: { transport, chat_id: chatId } })
    return Number(res.data?.id) || null
  } catch (err: any) {
    if (err?.response?.status === 404 || err?.response?.status === 403) return null
    throw err
  }
}

export type LeadBulkAction = 'move_funnel' | 'move_stage' | 'reject' | 'delete' | 'restore' | 'purge' | 'take' | 'assign'

/** Номера всех лидов по фильтрам списка, включая другие страницы (только админ). */
export async function list_lead_ids(params: Record<string, any>): Promise<number[]> {
  const res = await api.get('/leads/ids', { params, timeout: 60000 })
  return Array.isArray(res.data?.ids) ? res.data.ids : []
}

/** Массовые действия с лидами — только администратор (ТЗ «Доработки Ziperion» п.2). */
export async function bulk_leads(
  ids: number[],
  action: LeadBulkAction,
  extra: { funnel_id?: number; stage_id?: number; user_id?: number } = {},
): Promise<{ done: number; failed: { id: number; reason: string }[] }> {
  const res = await api.post('/leads/bulk', { ids, action, ...extra }, { timeout: 120000 })
  return { done: res.data?.done ?? 0, failed: Array.isArray(res.data?.failed) ? res.data.failed : [] }
}
