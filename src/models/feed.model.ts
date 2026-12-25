export type FeedEventType =
  | 'pending_create_lead'
  | 'pending_edit_lead'
  | 'pending_delete_lead'
  | 'pending_create_deal'
  | 'pending_edit_deal'
  | 'pending_delete_deal'
  | 'pending_create_client'
  | 'pending_edit_client'
  | 'pending_delete_client'
  | 'pending_create_document'
  | 'pending_edit_document'
  | 'pending_delete_document'
  | 'pending_send_document'
  | 'pending_review_document'
  // Сотрудник удалил в хранилище (уже в корзине): одобрить — оставить,
  // отклонить — восстановить.
  | 'drive_delete'
  // Анкета клиента с сайта kubvisa.kz: одобрить — завести клиента в CRM.
  | 'pending_site_client'

export type FeedEventStatus = 'pending' | 'approved' | 'rejected'

export interface FeedEvent {
  id: string
  type: FeedEventType
  status: FeedEventStatus
  requestor_id: number
  requestor_name: string
  payload: Record<string, any>
  resource_id?: number | string
  created_at: string
  updated_at?: string
  reject_reason?: string
  admin_name?: string
}

export interface CreateFeedEventRequest {
  type: FeedEventType
  payload: Record<string, any>
  resource_id?: number | string
  /** Номер ожидающей заявки, с данными которой открылась форма. */
  based_on?: number
}

/** Чем закончилась отправка: новая заявка, дополнена ожидающая, такая уже есть,
 *  менять нечего, сотрудник вернул всё как было. */
export type FeedSubmitResult = 'created' | 'updated' | 'exists' | 'unchanged' | 'withdrawn'

/** Одно изменённое поле заявки. */
export interface FeedChange {
  field: string
  label: string
  old: any
  new: any
  old_text: string
  new_text: string
  /** Служебная копия другого поля — в списке не показываем. */
  mirror?: boolean
  /** Что стоит в карточке сейчас, если поле успел изменить кто-то ещё. */
  now_text?: string
}

/** Собственная правка сотрудника, которая ещё ждёт решения. */
export interface PendingEdit {
  id: number
  created_at: string
  changes: FeedChange[]
}

export interface ApproveFeedEventRequest {
  id: string
}

export interface RejectFeedEventRequest {
  id: string
  reason?: string
}
