import api from './index'

export interface Branch {
  id: number
  name: string
  code: string
  address?: string
  phone?: string
  email?: string
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export interface CreateBranchRequest {
  name: string
  code: string
  address?: string
  phone?: string
  email?: string
  is_active?: boolean
}

export interface UpdateBranchRequest {
  name?: string
  code?: string
  address?: string
  phone?: string
  email?: string
  is_active?: boolean
}

export async function listBranches(params?: Record<string, any>): Promise<Branch[] | { data: Branch[]; total: number }> {
  const res = await api.get('/branches', { params })
  return res.data
}

export async function getBranchById(id: number): Promise<Branch> {
  const res = await api.get(`/branches/${id}`)
  return res.data
}

export async function createBranch(payload: CreateBranchRequest, params?: Record<string, any>): Promise<Branch> {
  const res = await api.post('/branches', payload, { params })
  return res.data
}

export async function updateBranch(payload: UpdateBranchRequest, params: Record<string, any>): Promise<Branch> {
  const res = await api.put(`/branches/${params.id}`, payload)
  return res.data
}

// Что привязано к филиалу — приходит в ответе 409 при удалении.
export interface BranchUsage {
  key: string
  label: string
  count: number
}

// move_to — перенести всё привязанное к филиалу в другой филиал и удалить.
// Без него филиал с данными не удаляется: 409 и список usage.
export async function deleteBranch(params: { id: number; move_to?: number }): Promise<void> {
  await api.delete(`/branches/${params.id}`, {
    params: params.move_to ? { move_to: params.move_to } : undefined,
  })
}

/** Филиалы для фильтров (id и название) — доступно всем вошедшим. */
export async function getBranchOptions(): Promise<{ id: number; name: string }[]> {
  const res = await api.get('/branches/options')
  return res.data?.items ?? []
}
