import api from './index'
import type * as Models from '@/src/models/chat.model'

function listOf<T>(data: any): T[] {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.value)) return data.value
  if (Array.isArray(data?.items)) return data.items
  return []
}

export async function getChats(): Promise<Models.Chat[]> {
  const res = await api.get(`/chats`)
  return listOf<Models.Chat>(res.data)
}

// Последние limit сообщений; beforeId — подгрузка более старых при прокрутке вверх.
export async function getMessages(chatId: number, limit = 50, beforeId?: number): Promise<Models.Message[]> {
  const params: Record<string, number> = { limit }
  if (beforeId) params.before_id = beforeId
  const res = await api.get(`/chats/${chatId}/messages`, { params })
  return listOf<Models.Message>(res.data)
}

export async function sendMessage(chatId: number, payload: Models.SendMessageRequest): Promise<Models.Message> {
  const res = await api.post(`/chats/${chatId}/messages`, payload)
  return res.data
}

export async function editMessage(chatId: number, messageId: number, text: string): Promise<Models.Message> {
  const res = await api.patch(`/chats/${chatId}/messages/${messageId}`, { text })
  return res.data
}

// forMe — «удалить у себя»; иначе у всех (своё или как владелец группы).
export async function deleteMessage(chatId: number, messageId: number, forMe = false): Promise<void> {
  await api.delete(`/chats/${chatId}/messages/${messageId}`, { params: forMe ? { for: 'me' } : undefined })
}

export async function reactToMessage(chatId: number, messageId: number, emoji: string): Promise<Models.MessageReaction[]> {
  const res = await api.post(`/chats/${chatId}/messages/${messageId}/reactions`, { emoji })
  return res.data?.reactions ?? []
}

export async function removeReaction(chatId: number, messageId: number): Promise<Models.MessageReaction[]> {
  const res = await api.delete(`/chats/${chatId}/messages/${messageId}/reactions`)
  return res.data?.reactions ?? []
}

export async function pinMessage(chatId: number, messageId: number): Promise<void> {
  await api.post(`/chats/${chatId}/messages/${messageId}/pin`)
}

export async function unpinMessage(chatId: number, messageId: number): Promise<void> {
  await api.delete(`/chats/${chatId}/messages/${messageId}/pin`)
}

export async function getPins(chatId: number): Promise<Models.ChatPin[]> {
  const res = await api.get(`/chats/${chatId}/pins`)
  return listOf<Models.ChatPin>(res.data)
}

export async function markAsRead(chatId: number, messageId?: number): Promise<void> {
  await api.post(`/chats/${chatId}/read`, messageId ? { message_id: messageId } : {});
}

export async function searchChats(query: string): Promise<Models.Chat[]> {
  const res = await api.get(`/chats/search`, { params: { query } })
  return listOf<Models.Chat>(res.data)
}

export async function searchMessages(chatId: number, query: string): Promise<Models.Message[]> {
  const res = await api.get(`/chats/${chatId}/search`, { params: { query, mode: 'ilike', limit: 50 } })
  return listOf<Models.Message>(res.data)
}

export async function getUserStatus(userId: number): Promise<{ online: boolean; last_seen?: string }> {
  const res = await api.get(`/chats/status/${userId}`)
  return res.data
}

export async function createPersonalChat(payload: Models.CreatePersonalChatRequest): Promise<Models.Chat> {
  const res = await api.post(`/chats/personal`, payload)
  return res.data
}

export async function createGroupChat(payload: Models.CreateGroupChatRequest): Promise<Models.Chat> {
  const res = await api.post(`/chats/group`, payload)
  return res.data
}

export async function addMembers(chatId: number, payload: Models.AddMembersRequest): Promise<any> {
  const res = await api.post(`/chats/${chatId}/add-members`, payload)
  return res.data
}

export async function leaveChat(chatId: number): Promise<any> {
  const res = await api.post(`/chats/${chatId}/leave`)
  return res.data
}

// Удалить участника из группы (владелец/админ группы или системный админ)
export async function removeMember(chatId: number, userId: number): Promise<any> {
  const res = await api.delete(`/chats/${chatId}/members/${userId}`)
  return res.data
}

export async function deleteChat(chatId: number): Promise<any> {
  const res = await api.delete(`/chats/${chatId}`)
  return res.data
}

export async function renameChat(chatId: number, name: string): Promise<void> {
  await api.patch(`/chats/${chatId}`, { name })
}

export async function uploadChatAvatar(chatId: number, file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)
  const res = await api.post(`/chats/${chatId}/avatar`, formData)
  return res.data?.avatar_url ?? ''
}

export async function deleteChatAvatar(chatId: number): Promise<void> {
  await api.delete(`/chats/${chatId}/avatar`)
}

export async function uploadAttachment(chatId: number, file: File): Promise<Models.MessageAttachment> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post(`/chats/${chatId}/upload`, formData)
  return res.data
}
