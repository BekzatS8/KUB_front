import api from './index'

// Интеграция сайта kubvisa.kz (07.12.2026): настройки и обращения клиентов.

export type SiteTicketStatus = 'new' | 'in_progress' | 'answered' | 'closed'

export const SITE_TICKET_STATUS_LABELS: Record<SiteTicketStatus, string> = {
  new: 'Новое',
  in_progress: 'В работе',
  answered: 'Ответ дан',
  closed: 'Закрыто',
}

export interface SiteTicketMessage {
  id: number
  author: 'client' | 'staff'
  author_name?: string
  text: string
  created_at: string
}

export interface SiteTicket {
  ticket_id: number
  site_ticket_id: string
  contact_id: number
  contact_name?: string
  subject: string
  status: SiteTicketStatus
  created_at: string
  updated_at: string
  last_message_at: string
  awaiting_reply: boolean
  last_message?: string
  messages?: SiteTicketMessage[]
}

export interface SiteBranchOption {
  id: number
  code: string
  name: string
  crm_code?: string
}

export interface SiteSettings {
  configured: boolean
  api_key_hint: string
  webhook_url: string
  has_webhook_secret: boolean
  branch_ids: number[]
  funnels: Record<string, number>
  branches: SiteBranchOption[]
  available_funnels: { id: number; name: string }[]
  api_base_url: string
  // Анкета по ссылке из CRM: адрес API анкет на сайте и есть ли ключ
  anketa_api_url: string
  has_anketa_key: boolean
}

// Этап воронки и то, как его видит клиент: код этапа визы (сделки) и код
// статуса заявки (лиды). Пустой код — подбирается автоматически.
export interface SiteStageTitle {
  stage_id: number
  stage_name: string
  funnel_id: number
  funnel_name: string
  case_code: string
  lead_code: string
  case_effective: string
}

export interface SitePublicCode {
  code: string
  name: string
  is_final: boolean
}

export interface SiteStageCodes {
  stages: SiteStageTitle[]
  case_codes: SitePublicCode[]
  lead_codes: SitePublicCode[]
}

export interface SiteEventLogItem {
  event_id: string
  type: string
  contact_id?: number
  occurred_at: string
  delivered_at?: string
  attempts: number
  next_attempt_at?: string
  last_error?: string
}

// ── обращения ──────────────────────────────────────────────────────────────

export async function listSiteTickets(params: { status?: string; page?: number; size?: number }) {
  const res = await api.get('/site-tickets', { params })
  return res.data as { data: SiteTicket[]; total: number; page: number; size: number }
}

// Заявки с сайта: лиды, созданные формами kubvisa.kz. Клиент в CRM для них
// появляется только после подписания договора (замечания 13.12.2026).
export interface SiteLeadRequest {
  id: number
  created_at: string
  kind: string
  lead_id?: number
  lead_title: string
  full_name: string
  phone: string
  country: string
  city: string
  branch_name: string
  owner_name: string
  status_code: string
  status_name: string
  has_deal: boolean
  client_id?: number
  possible_duplicate: boolean
}

export const SITE_REQUEST_KINDS: Record<string, string> = {
  consultation: 'Консультация',
  visa: 'Виза',
  franchise: 'Франшиза',
  vacancy: 'Вакансия',
}

export async function listSiteLeadRequests(params: { q?: string; page?: number; size?: number }) {
  const res = await api.get('/site-tickets/requests', { params })
  return res.data as { data: SiteLeadRequest[]; total: number; page: number; size: number }
}

// Убрать из раздела заявки / вопросы, удалённые на сайте (22.12.2026).
export async function hideSiteLeadRequests(ids: number[]) {
  const res = await api.post('/site-tickets/requests/hide', { ids })
  return res.data as { hidden: number }
}

export async function hideSiteTickets(ids: number[]) {
  const res = await api.post('/site-tickets/hide', { ids })
  return res.data as { hidden: number }
}

export async function getSiteTicketsNewCount(): Promise<number> {
  const res = await api.get('/site-tickets/count')
  return Number(res.data?.new) || 0
}

export async function getSiteTicket(id: number): Promise<SiteTicket> {
  const res = await api.get(`/site-tickets/${id}`)
  return res.data
}

export async function replySiteTicket(id: number, text: string, status?: SiteTicketStatus): Promise<SiteTicket> {
  const res = await api.post(`/site-tickets/${id}/reply`, { text, status })
  return res.data
}

export async function setSiteTicketStatus(id: number, status: SiteTicketStatus): Promise<SiteTicket> {
  const res = await api.patch(`/site-tickets/${id}`, { status })
  return res.data
}

export async function listClientSiteTickets(clientId: number) {
  const res = await api.get(`/clients/${clientId}/site-tickets`)
  return res.data as { data: SiteTicket[]; site_linked: boolean }
}

// ── настройки ──────────────────────────────────────────────────────────────

export async function getSiteSettings(): Promise<SiteSettings> {
  const res = await api.get('/integrations/site/settings')
  return res.data
}

export async function saveSiteSettings(body: {
  webhook_url?: string
  branch_ids?: number[]
  funnels?: Record<string, number>
  anketa_api_url?: string
  anketa_key?: string
}): Promise<SiteSettings> {
  const res = await api.put('/integrations/site/settings', body)
  return res.data
}

export async function rotateSiteApiKey(): Promise<string> {
  const res = await api.post('/integrations/site/api-key', {})
  return res.data.api_key
}

export async function revokeSiteApiKey(): Promise<void> {
  await api.delete('/integrations/site/api-key')
}

export async function rotateSiteWebhookSecret(): Promise<string> {
  const res = await api.post('/integrations/site/webhook-secret', {})
  return res.data.webhook_secret
}

export async function testSiteWebhook(): Promise<{ ok: boolean; http_status: number; error?: string }> {
  const res = await api.post('/integrations/site/webhook-test', {})
  return res.data
}

function toStageCodes(data: any): SiteStageCodes {
  return { stages: data?.data ?? [], case_codes: data?.case_codes ?? [], lead_codes: data?.lead_codes ?? [] }
}

export async function getSiteStageTitles(): Promise<SiteStageCodes> {
  const res = await api.get('/integrations/site/stage-titles')
  return toStageCodes(res.data)
}

export async function saveSiteStageTitles(
  titles: { stage_id: number; case_code: string; lead_code: string }[],
): Promise<SiteStageCodes> {
  const res = await api.put('/integrations/site/stage-titles', { titles })
  return toStageCodes(res.data)
}

export async function getSiteEventLog(): Promise<SiteEventLogItem[]> {
  const res = await api.get('/integrations/site/events')
  return res.data?.data ?? []
}

// Ссылка на анкету клиента на сайте (15.12.2026). CRM просит её у сайта;
// с client_id сайт вернёт уже выданную незаполненную анкету этой карточки.
export interface SiteAnketaLink {
  id: string
  url: string
  status: 'new' | 'opened' | 'filling' | 'submitted'
  contact_id: number | null
  created_at: string
  opened_at: string | null
  submitted_at: string | null
  lead_id: number | null
  reused: boolean
}

export const SITE_ANKETA_STATUS_LABELS: Record<SiteAnketaLink['status'], string> = {
  new: 'Клиент ещё не открывал',
  opened: 'Открыл, но не заполнял',
  filling: 'Заполняет',
  submitted: 'Отправлена',
}

export async function createSiteAnketaLink(body: {
  client_id?: number
  phone?: string
  last_name?: string
  first_name?: string
  branch_id?: number
  country?: string
  comment?: string
}): Promise<SiteAnketaLink> {
  const res = await api.post('/site-anketa/links', body)
  return res.data
}
