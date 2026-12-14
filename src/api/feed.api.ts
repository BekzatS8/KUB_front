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

// ─── Журнал событий (замечания 11.12.2026) ────────────────────────────────────

export type ActivityGroup = '' | 'document' | 'client' | 'deal' | 'employee' | 'user'

export interface ActivityEvent {
  id: number
  kind: string
  entity_type: Exclude<ActivityGroup, ''>
  entity_id?: number
  title: string
  details: Record<string, any>
  actor_id?: number
  actor_name?: string
  created_at: string
}

export async function listActivity(params: { group?: ActivityGroup; q?: string; page?: number; size?: number }): Promise<{ data: ActivityEvent[]; total: number }> {
  const res = await api.get('/api/v1/activity', { params })
  return res.data
}
