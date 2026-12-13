export interface SocialLink {
  network: string
  value: string
}

/** Дополнительные контакты: несколько телефонов, почт, сайтов и соцсетей */
export interface ExtraContacts {
  phones: string[]
  emails: string[]
  websites: string[]
  socials: SocialLink[]
}

export interface Organization {
  id: number
  name: string
  legal_name?: string
  bin?: string
  phone?: string
  email?: string
  address?: string
  website?: string
  whatsapp?: string
  telegram?: string
  instagram?: string
  tiktok?: string
  logo_url?: string
  /** Логотип загружен (отдаётся по /api/v1/organization/logo) */
  has_logo?: boolean
  activity_type?: string
  director_name?: string
  contact_person_name?: string
  contact_person_phone?: string
  extra_contacts?: ExtraContacts
  created_at?: string
  updated_at?: string
}

export interface UpdateOrganizationRequest {
  name?: string
  legal_name?: string
  bin?: string
  phone?: string
  email?: string
  address?: string
  website?: string
  whatsapp?: string
  telegram?: string
  instagram?: string
  tiktok?: string
  logo_url?: string
  activity_type?: string
  director_name?: string
  contact_person_name?: string
  contact_person_phone?: string
  extra_contacts?: ExtraContacts
}
