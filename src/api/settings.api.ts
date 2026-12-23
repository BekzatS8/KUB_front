import api from './index'

// Личные настройки просмотра (ТЗ «Доработки Ziperion» п.3–4): хранятся на
// сервере у пользователя, поэтому одинаковы на всех его устройствах.
export type MySettingKey = 'leads' | 'deals' | 'theme'

export async function get_my_settings(): Promise<Record<string, any>> {
  const res = await api.get('/me/settings')
  return res.data && typeof res.data === 'object' ? res.data : {}
}

export async function save_my_setting(key: MySettingKey, value: Record<string, any>): Promise<void> {
  await api.put(`/me/settings/${key}`, value)
}
