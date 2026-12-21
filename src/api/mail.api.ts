import api from './index'

// Модуль «Почта» (04.12.2026): у каждого сотрудника свои ящики (IMAP/SMTP),
// как в Thunderbird; с 10.12.2026 их может быть несколько. Чужие ящики не
// видит никто. accountId — какой из ящиков (не указан — первый).

const acc = (accountId?: number) => (accountId ? { account_id: accountId } : {})

export type MailSecurity = 'ssl' | 'starttls' | 'none'

export interface MailServer {
  host: string
  port: number
  security: MailSecurity
}

export interface MailAccount {
  id: number
  email: string
  display_name: string
  username: string
  imap: MailServer
  smtp: MailServer
  signature: string
  status: 'ok' | 'auth_error' | 'error'
  last_error: string
  last_sync_at: string | null
  unread?: number
}

export interface MailAccountInput {
  email: string
  display_name?: string
  username?: string
  password?: string
  imap: MailServer
  smtp: MailServer
  signature?: string
}

export interface MailPreset {
  id: string
  title: string
  domain: string
  imap: MailServer
  smtp: MailServer
}

export type MailFolderRole = 'inbox' | 'sent' | 'drafts' | 'trash' | 'junk' | 'archive' | ''

export interface MailFolder {
  id: number
  path: string
  name: string
  role: MailFolderRole
  delimiter: string
  total: number
  unread: number
  synced_at: string | null
}

export interface MailAddress {
  name?: string
  email: string
}

export interface MailAttachment {
  index: number
  filename: string
  content_type: string
  size: number
}

export interface MailMessage {
  id: number
  folder_id: number
  message_id: string
  in_reply_to?: string
  subject: string
  from: MailAddress
  to: MailAddress[]
  cc: MailAddress[]
  sent_at: string
  size: number
  seen: boolean
  flagged: boolean
  answered: boolean
  important?: boolean
  has_attachments: boolean
  snippet: string
  body_text?: string
  body_html?: string
  has_remote_images: boolean
  attachments: MailAttachment[]
}

// Связь с почтовым сервером бывает долгой — больше общего лимита в 30 с.
const SLOW = { timeout: 120000 }

export async function get_mail_presets(): Promise<MailPreset[]> {
  const res = await api.get('/mail/presets')
  return Array.isArray(res.data?.items) ? res.data.items : []
}

export async function list_mail_accounts(): Promise<MailAccount[]> {
  const res = await api.get('/mail/accounts')
  return Array.isArray(res.data?.items) ? res.data.items : []
}

export async function get_mail_account(accountId?: number): Promise<MailAccount | null> {
  const res = await api.get('/mail/account', { params: acc(accountId) })
  return res.data?.account ?? null
}

// accountId не указан — подключить новый ящик (или обновить ящик с тем же адресом).
export async function save_mail_account(input: MailAccountInput, accountId?: number): Promise<MailAccount> {
  const res = await api.put('/mail/account', input, { params: acc(accountId), ...SLOW })
  return res.data.account
}

export async function update_mail_signature(signature: string, display_name: string, accountId?: number): Promise<void> {
  await api.patch('/mail/account', { signature, display_name }, { params: acc(accountId) })
}

export async function delete_mail_account(accountId?: number): Promise<void> {
  await api.delete('/mail/account', { params: acc(accountId) })
}

export async function list_mail_folders(accountId?: number): Promise<MailFolder[]> {
  const res = await api.get('/mail/folders', { params: acc(accountId) })
  return Array.isArray(res.data?.items) ? res.data.items : []
}

export async function sync_mail(folder_id?: number, accountId?: number): Promise<void> {
  await api.post('/mail/sync', { folder_id: folder_id ?? 0 }, { params: acc(accountId), ...SLOW })
}

export async function list_mail_messages(params: {
  folder_id?: number
  /** «Избранное» (starred) / «Важное» (important) — по всем папкам ящика. */
  view?: 'starred' | 'important'
  page?: number
  size?: number
  q?: string
  account_id?: number
}): Promise<{ items: MailMessage[]; total: number }> {
  const res = await api.get('/mail/messages', { params, ...SLOW })
  return { items: Array.isArray(res.data?.items) ? res.data.items : [], total: res.data?.total ?? 0 }
}

export async function get_mail_message(id: number): Promise<MailMessage> {
  const res = await api.get(`/mail/messages/${id}`, SLOW)
  return res.data
}

export async function set_mail_flags(id: number, flags: { seen?: boolean; flagged?: boolean; important?: boolean }): Promise<MailMessage> {
  const res = await api.patch(`/mail/messages/${id}`, flags, SLOW)
  return res.data
}

export async function move_mail_message(id: number, folder_id: number): Promise<void> {
  await api.post(`/mail/messages/${id}/move`, { folder_id }, SLOW)
}

export async function delete_mail_message(id: number): Promise<void> {
  await api.delete(`/mail/messages/${id}`, SLOW)
}

export type MailBulkAction = 'read' | 'unread' | 'star' | 'unstar' | 'important' | 'unimportant' | 'move' | 'spam' | 'delete'

/** Действие над выбранными письмами (21.12.2026). */
export async function bulk_mail(ids: number[], action: MailBulkAction, accountId?: number, dest_folder_id?: number): Promise<number> {
  const res = await api.post('/mail/messages/bulk', { ids, action, dest_folder_id, account_id: accountId ?? 0 }, SLOW)
  return res.data?.done ?? 0
}

/** Свои папки: создать, переименовать, удалить (письма — в корзину). */
export async function create_mail_folder(name: string, accountId?: number): Promise<MailFolder> {
  const res = await api.post('/mail/folders', { name }, { params: acc(accountId), ...SLOW })
  return res.data
}

export async function rename_mail_folder(id: number, name: string, accountId?: number): Promise<void> {
  await api.patch(`/mail/folders/${id}`, { name }, { params: acc(accountId), ...SLOW })
}

export async function delete_mail_folder(id: number, accountId?: number): Promise<void> {
  await api.delete(`/mail/folders/${id}`, { params: acc(accountId), ...SLOW })
}

export async function download_mail_attachment(id: number, att: MailAttachment): Promise<void> {
  const res = await api.get(`/mail/messages/${id}/attachments/${att.index}`, { responseType: 'blob', ...SLOW })
  const url = URL.createObjectURL(res.data as Blob)
  const a = document.createElement('a')
  a.href = url
  a.download = att.filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export interface MailSendInput {
  account_id?: number
  to: string
  cc?: string
  bcc?: string
  subject: string
  text: string
  html?: string // текст с оформлением из редактора
  reply_to?: number
  forward_of?: number
  files?: File[]
}

export async function send_mail(input: MailSendInput): Promise<void> {
  const fd = new FormData()
  fd.append('to', input.to)
  if (input.cc) fd.append('cc', input.cc)
  if (input.bcc) fd.append('bcc', input.bcc)
  fd.append('subject', input.subject)
  fd.append('text', input.text)
  if (input.html) fd.append('html', input.html)
  if (input.account_id) fd.append('account_id', String(input.account_id))
  if (input.reply_to) fd.append('reply_to', String(input.reply_to))
  if (input.forward_of) fd.append('forward_of', String(input.forward_of))
  for (const f of input.files ?? []) fd.append('files', f, f.name)
  await api.post('/mail/send', fd, SLOW)
}

export async function get_mail_unread_count(): Promise<number> {
  const res = await api.get('/mail/unread-count')
  return Number(res.data?.count) || 0
}
