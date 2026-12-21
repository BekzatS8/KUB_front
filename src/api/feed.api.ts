import api from './index'
import type { CreateFeedEventRequest, FeedEvent } from '@/src/models/feed.model'

export async function createFeedEvent(payload: CreateFeedEventRequest): Promise<FeedEvent> {
  const res = await api.post('/feed-events', payload)
  return res.data
}

export async function listFeedEvents(params?: { status?: string; page?: number; size?: number }): Promise<{ items: FeedEvent[]; total: number }> {
  const res = await api.get('/feed-events', { params })
  return res.data
}

export async function approveFeedEvent(id: string): Promise<FeedEvent> {
  const res = await api.post(`/feed-events/${id}/approve`)
  return res.data
}

export async function rejectFeedEvent(id: string, reason?: string): Promise<FeedEvent> {
  const res = await api.post(`/feed-events/${id}/reject`, { reason })
  return res.data
}

// Единый список Ленты: заявки и события одним списком (замечания 14.12.2026).
export async function listFeedAll(params: {
  page?: number; size?: number; q?: string; category?: string; source?: string
  status?: string; date_from?: string; date_to?: string
}): Promise<{ data: any[]; total: number; page: number; size: number; pending: number; can_see_events: boolean; can_delete?: boolean }> {
  const res = await api.get('/api/v1/feed/all', { params })
  return res.data
}

/** Убрать выбранные записи из ленты — только админ (21.12.2026). */
export async function hideFeedItems(items: { source: string; id: number }[]): Promise<{ hidden: number; skipped_pending: number }> {
  const res = await api.post('/api/v1/feed/all/hide', { items })
  return res.data
}

/** Очистить ленту целиком (ожидающие решения заявки остаются). */
export async function clearFeed(): Promise<{ hidden: number; skipped_pending: number }> {
  const res = await api.post('/api/v1/feed/all/clear')
  return res.data
}
