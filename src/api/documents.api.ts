import api from './index'
import type * as Models from '@/src/models/documents.model'

// ─── List / Get ──────────────────────────────────────────────────

export async function getDocuments(params?: { page?: number; size?: number; search?: string; [key: string]: any }): Promise<Models.Document[] | { data: Models.Document[]; total: number }> {
  const res = await api.get(`/documents`, { params: { ...params, paginate: true } })
  return res.data
}

export async function getDocumentsByDeal(dealId: number, params?: { page?: number; size?: number; search?: string }): Promise<Models.Document[] | { data: Models.Document[]; total: number }> {
  const res = await api.get(`/documents/deal/${dealId}`, { params: { ...params, paginate: true } })
  return res.data
}

export async function getDocumentById(id: number): Promise<Models.Document> {
  const res = await api.get(`/documents/${id}`)
  return res.data
}

// ─── Create (only stable endpoint) ──────────────────────────────

// Понятные названия полей, которых не хватает для документа.
const MISSING_FIELD_LABELS: Record<string, string> = {
  iin: 'ИИН/БИН',
  bin_iin: 'ИИН/БИН',
  iin_or_bin: 'ИИН/БИН',
  bin: 'БИН компании',
  address: 'адрес',
  legal_address: 'юридический адрес',
  phone: 'телефон',
  full_name: 'ФИО',
  last_name: 'ФИО',
  first_name: 'ФИО',
  company_name: 'название компании',
  passport_number: 'номер паспорта',
  id_number: 'номер удостоверения',
  signer_full_name: 'ФИО подписанта',
  signer_position: 'должность подписанта',
  signer_email: 'e-mail подписанта',
  signer_contact: 'контакт подписанта',
  contract_number: 'номер договора',
}

function missingFieldLabel(key: string): string {
  return MISSING_FIELD_LABELS[key] || key
}

export async function createDocumentFromClient(payload: Models.Documents_Create_from_client_Request): Promise<Models.Document> {
  try {
    console.log('Creating document with payload:', payload);
    const res = await api.post('/documents/create-from-client', payload);
    console.log('Document creation response:', res);
    return res.data;
  } catch (error: any) {
    console.error('Document creation failed with detailed error:', {
      message: error?.message,
      status: error?.response?.status,
      statusText: error?.response?.statusText,
      data: error?.response?.data,
      config: {
        url: error?.config?.url,
        method: error?.config?.method,
        data: error?.config?.data,
        headers: error?.config?.headers
      }
    });
    
    console.log('Full error object:', error);
    console.log('error.response:', error?.response);
    console.log('error.response.data:', error?.response?.data);
    
    // Extract detailed error message from backend if available
    const backendError = error?.response?.data;
    console.log('backendError:', backendError);
    let errorMessage = 'Failed to create document';
    
    if (backendError) {
      if (typeof backendError === 'string') {
        errorMessage = backendError;
      } else if (backendError.message) {
        errorMessage = backendError.message;
      } else if (backendError.error === 'missing_fields') {
        const scope = backendError.scope || 'unknown';
        const missingFields = backendError.missing_fields || [];
        console.log('missingFields array:', missingFields);
        console.log('First missing field:', missingFields[0]);
        const rawNames: string[] = missingFields.map((field: any) =>
          typeof field === 'string' ? field : field.key || field.name || field.Key || field.toString()
        );
        // Раньше показывались служебные ключи с повторами («iin, bin_iin,
        // address, iin_or_bin, address») — менеджер не понимал, что заполнить.
        const fieldNames = Array.from(new Set(rawNames.map(missingFieldLabel)));
        
        const source = missingFields[0]?.source || 'unknown';
        let messagePrefix = '';
        if (source === 'client') {
          messagePrefix = 'У выбранного клиента отсутствуют обязательные данные. Заполните в профиле клиента: ';
        } else if (source === 'deal') {
          messagePrefix = 'У выбранной сделки отсутствуют обязательные данные: ';
        } else {
          messagePrefix = `Отсутствуют обязательные поля в ${scope}: `;
        }
        
        errorMessage = messagePrefix + fieldNames.join(', ');
      } else if (backendError.error) {
        errorMessage = backendError.error;
      } else if (backendError.detail) {
        errorMessage = backendError.detail;
      } else if (Array.isArray(backendError)) {
        // Handle validation errors array
        errorMessage = backendError.map(err => err.message || err).join(', ');
      }
    }
    
    throw new Error(errorMessage);
  }
}

export async function uploadDocument(payload: Models.Documents_Upload_document_Request): Promise<any> {
  const formData = new FormData();
  formData.append('deal_id', payload.deal_id.toString());
  formData.append('doc_type', payload.doc_type);
  formData.append('file', payload.file);

  const res = await api.post(`/documents/upload`, formData)
  return res.data
}

// ─── File operations ─────────────────────────────────────────────

export async function viewDocumentFile(id: number): Promise<Blob> {
  const res = await api.get(`/documents/${id}/file`, { responseType: 'blob' })
  return res.data
}

export async function downloadDocument(id: number, format: string = 'pdf'): Promise<Blob> {
  const res = await api.get(`/documents/${id}/download`, { params: { format }, responseType: 'blob' })
  return res.data
}

// ─── Delete ──────────────────────────────────────────────────────

export async function deleteDocument(id: number): Promise<any> {
  const res = await api.delete(`/documents/${id}`)
  return res.data
}

export async function archiveDocument(id: number, payload?: { reason?: string }): Promise<any> {
  const res = await api.post(`/documents/${id}/archive`, payload)
  return res.data
}

export async function unarchiveDocument(id: number): Promise<any> {
  const res = await api.post(`/documents/${id}/unarchive`)
  return res.data
}

// ─── Lifecycle / Review ──────────────────────────────────────────

export async function submitDocument(id: number): Promise<any> {
  const res = await api.post(`/documents/${id}/submit`)
  return res.data
}

// Ответ ревью: заявки в Ленте по документу закрываются на сервере; если
// менеджер уже просил отправить документ на подпись — он уходит клиенту сразу.
export interface ReviewDocumentResult {
  status?: string
  sent_to_client?: boolean
  feed_errors?: string[]
}

export async function reviewDocument(id: number, action: 'approve' | 'return'): Promise<ReviewDocumentResult> {
  const res = await api.post(`/documents/${id}/review`, { action })
  return res.data
}

// ─── Signing Workflow ────────────────────────────────────────────

export async function getSignContactOptions(id: number): Promise<Models.SignContactOptions> {
  const res = await api.get(`/documents/${id}/sign/contact-options`)
  return res.data
}

export async function startSignWithChannel(id: number, payload: Models.SignStartRequest): Promise<Models.SignStartResponse> {
  const res = await api.post(`/documents/${id}/sign/start`, payload)
  return res.data
}

export async function startSign(id: number, email?: string): Promise<any> {
  const body = email ? { email } : undefined
  const res = await api.post(`/documents/${id}/sign/start`, body)
  return res.data
}

export async function confirmSignEmail(id: number, token: string, code: string): Promise<any> {
  const res = await api.post(`/documents/${id}/sign/confirm/email`, { token, code })
  return res.data
}

export async function getSignStatus(id: number): Promise<any> {
  const res = await api.get(`/documents/${id}/sign/status`)
  return res.data
}

export async function getSignHistory(id: number): Promise<{ document: { id: number; status: string }; events: SignHistoryEvent[] }> {
  const res = await api.get(`/documents/${id}/sign/history`)
  return res.data
}

export interface SignHistoryEvent {
  type: string
  at: string
  channel?: string
  by?: string
  method?: string
  ip?: string
  user_agent?: string
  status?: string
}

export async function finalSign(signSessionId: string, token: string): Promise<any> {
  const res = await api.post(`/api/v1/sign/sessions/id/${signSessionId}/sign`, { token, agree: true })
  return res.data
}

// ─── Client Signing (link-based) ─────────────────────────────────

export async function generateSignLink(id: number): Promise<{ url: string; token: string }> {
  const res = await api.post(`/documents/${id}/generate-sign-link`)
  return res.data
}

// ─── Public endpoints (no auth) ──────────────────────────────────

import axios from 'axios'

/** Force https:// protocol on any URL */
function enforceHttps(url: string): string {
  return url.replace(/^http:\/\//i, 'https://')
}

const publicApiBaseURL = typeof window !== 'undefined'
  ? '/api-proxy'
  : enforceHttps(process.env.NEXT_PUBLIC_API_BASE_URL || 'https://api.kubcrm.kz')

const publicApi = axios.create({
  baseURL: publicApiBaseURL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
})

export async function getPublicDocument(token: string): Promise<any> {
  const res = await publicApi.get(`/public/documents/${token}`)
  return res.data
}

export async function submitPublicSign(token: string, signatureData: string, email?: string): Promise<any> {
  const res = await publicApi.post(`/public/documents/${token}/sign`, { signature: signatureData, email })
  return res.data
}

export interface SignPublicDocumentPayload {
  signer_name: string
  signer_phone?: string
  signature?: string
}

export async function signPublicDocument(token: string, payload: SignPublicDocumentPayload): Promise<any> {
  const res = await publicApi.post(`/public/documents/${token}/sign`, payload)
  return res.data
}

export async function uploadDocumentWithMeta(payload: Models.Documents_UploadWithMeta_Request): Promise<Models.Document> {
  const form = new FormData()
  form.append('scope', payload.scope)
  form.append('title', payload.title)
  if (payload.description) form.append('description', payload.description)
  if (payload.target_user_id) form.append('target_user_id', String(payload.target_user_id))
  form.append('file', payload.file)
  const res = await api.post('/documents/upload-with-meta', form, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
  return res.data
}

// Корзина (ТЗ п.7.1)
export async function restoreDocument(id: number): Promise<any> {
  const res = await api.post(`/documents/${id}/restore`)
  return res.data
}

// Шаблоны документов (ТЗ п.2.4). По шаблону генерируется документ клиента.
export interface DocumentTemplate {
  doc_type: string
  title_ru: string
  format?: string
  /** Отделы, которым доступен шаблон (раскладку задаёт админ, миграция 071) */
  departments?: string[]
  /** Бланк загружен из настроек */
  uploaded?: boolean
  custom?: boolean
  /** Поля загруженного бланка, которые менеджер вводит сам */
  ask_keys?: string[]
  /** Готовые причины: отмечают галочками, при other пишут свою в поле text_key */
  reasons?: { items: { code: string; label: string }[]; other: string; text_key: string }
  /** Строки таблицы бланка с отметкой «Да / Нет» */
  checklist?: string[]
}

// scope задан — только шаблоны этого отдела; без него — весь реестр
export async function listDocumentTypes(scope?: string): Promise<DocumentTemplate[]> {
  const res = await api.get('/documents/types', { params: scope ? { scope } : undefined })
  return res.data
}

/** Задать отделы шаблона (только админ). Пустой список убирает шаблон отовсюду. */
export async function setTemplateDepartments(docType: string, scopes: string[]): Promise<void> {
  await api.put(`/documents/types/${docType}/departments`, { scopes })
}

/**
 * Предпросмотр шаблона: DOCX с подписями полей вместо данных клиента.
 * Рендерится в браузере (docx-preview), PDF для этого не нужен.
 */
export async function previewDocumentTemplate(docType: string): Promise<Blob> {
  const res = await api.get(`/documents/types/${docType}/preview`, { responseType: 'blob' })
  return res.data as Blob
}

// ── Библиотека шаблонов клиентских документов (Настройки → Шаблоны) ──
// Админ сам загружает бланки .docx: новый шаблон или новую редакцию
// встроенного, без программиста (замечания 13.12.2026).
export interface ClientTemplateInfo {
  code: string
  title: string
  builtin_title?: string
  builtin: boolean
  custom: boolean
  uploaded: boolean
  hidden: boolean
  original_name?: string
  placeholders?: string[]
  unknown_keys?: string[]
  departments?: string[]
  updated_at?: string
}

export async function listClientTemplates(): Promise<{ items: ClientTemplateInfo[]; known_keys: string[] }> {
  const res = await api.get('/documents/templates')
  return { items: res.data?.items ?? [], known_keys: res.data?.known_keys ?? [] }
}

/** Новый шаблон (code не задан) или новая редакция существующего */
export async function uploadClientTemplate(file: File, opts: { title?: string; code?: string; scopes?: string[] }): Promise<ClientTemplateInfo> {
  const form = new FormData()
  form.append('file', file)
  if (opts.title) form.append('title', opts.title)
  if (opts.code) form.append('code', opts.code)
  for (const s of opts.scopes ?? []) form.append('scopes', s)
  const res = await api.post('/documents/templates', form)
  return res.data
}

export async function updateClientTemplate(code: string, patch: { title?: string; hidden?: boolean }): Promise<void> {
  await api.put(`/documents/templates/${code}`, patch)
}

/** Вернуть встроенному шаблону исходный бланк */
export async function resetClientTemplateFile(code: string): Promise<void> {
  await api.delete(`/documents/templates/${code}/file`)
}

export async function downloadClientTemplate(code: string): Promise<Blob> {
  const res = await api.get(`/documents/templates/${code}/file`, { responseType: 'blob' })
  return res.data
}
