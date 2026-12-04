import api from './index'

// Раздел «Аналитика» (04.12.2026)

export interface AnalyticsKPI {
  leads: number
  leads_converted: number
  leads_lost: number
  leads_handed: number
  deals: number
  deals_won: number
  deals_lost: number
  deals_amount: number
  won_amount: number
  prepayment: number
  calls: number
  calls_inbound: number
  calls_outbound: number
  calls_answered: number
  calls_missed: number
  call_seconds: number
  tasks_created: number
  tasks_done: number
  tasks_overdue: number
  clients_new: number
  docs_signed: number
}

export interface AnalyticsPoint {
  date: string
  leads: number
  deals: number
  won: number
  won_amount: number
  calls: number
}

export interface AnalyticsSource {
  source: string
  leads: number
  converted: number
  won: number
  won_amount: number
}

export interface AnalyticsStage {
  stage_id: number
  name: string
  color: string
  type: string
  position: number
  leads: number
  deals: number
}

export interface AnalyticsFunnel {
  funnel_id: number
  name: string
  stages: AnalyticsStage[]
}

export interface AnalyticsRow {
  id: number
  name: string
  role?: string
  branch?: string
  leads: number
  leads_converted: number
  leads_handed: number
  deals: number
  deals_won: number
  deals_amount: number
  won_amount: number
  calls: number
  calls_answered: number
  calls_missed: number
  call_seconds: number
  tasks_done: number
  tasks_overdue: number
  clients_new: number
}

export interface AnalyticsReport {
  from: string
  to: string
  prev_from: string
  prev_to: string
  group: 'day' | 'week' | 'month'
  kpi: AnalyticsKPI
  prev_kpi: AnalyticsKPI
  series: AnalyticsPoint[]
  sources: AnalyticsSource[]
  funnels: AnalyticsFunnel[]
  employees: AnalyticsRow[]
  branches: AnalyticsRow[]
  countries: { name: string; count: number }[]
  heatmap: number[][]
  partial_filters: boolean
}

export interface AnalyticsOption {
  id: number
  name: string
  branch_id?: number
  role?: string
}

export interface AnalyticsOptions {
  branches: AnalyticsOption[]
  users: AnalyticsOption[]
  funnels: AnalyticsOption[]
  sources: string[]
}

export interface AnalyticsParams {
  from: string
  to: string
  branch_id?: number
  user_id?: number
  funnel_id?: number
  source?: string
  group?: string
}

export async function get_analytics(params: AnalyticsParams): Promise<AnalyticsReport> {
  const res = await api.get('/reports/analytics', { params, timeout: 90000 })
  return res.data
}

export async function get_analytics_options(): Promise<AnalyticsOptions> {
  const res = await api.get('/reports/analytics/options')
  return res.data
}
