import api from './index'
import type { Organization, UpdateOrganizationRequest } from '@/src/models/organization.model'

export async function getOrganization(): Promise<Organization> {
  const res = await api.get('/api/v1/organization')
  return res.data
}

export async function updateOrganization(payload: UpdateOrganizationRequest): Promise<Organization> {
  const res = await api.put('/api/v1/organization', payload)
  return res.data
}

export const ORG_LOGO_PATH = '/api/v1/organization/logo'

/** Загрузить логотип (только админ): JPG, PNG, WEBP или SVG до 5 МБ */
export async function uploadOrganizationLogo(file: File): Promise<Organization> {
  const form = new FormData()
  form.append('file', file)
  const res = await api.post(ORG_LOGO_PATH, form)
  return res.data
}

export async function deleteOrganizationLogo(): Promise<Organization> {
  const res = await api.delete(ORG_LOGO_PATH)
  return res.data
}
