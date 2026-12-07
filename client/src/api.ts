export interface SensorName {
  sensor_id: string
  sensor_name: string | null
}

export interface TemperatureRow {
  approx_time: string
  sensor_id: string
  value: number
  sensor_name: string | null
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`${url} failed: ${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<T>
}

export function fetchSensorNames(): Promise<SensorName[]> {
  return getJson('/api/sensornames')
}

export async function updateSensorNames(updates: SensorName[]): Promise<void> {
  const res = await fetch('/api/sensornames', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  })
  if (!res.ok) {
    throw new Error(`Failed to save sensor name: ${res.status} ${res.statusText}`)
  }
}

export interface TemperatureFilters {
  from?: Date | null
  to?: Date | null
  sensorIds?: string[]
}

export function fetchTemperatures(filters: TemperatureFilters): Promise<TemperatureRow[]> {
  const params = new URLSearchParams()
  if (filters.from) params.set('fromdatetime', filters.from.toISOString())
  if (filters.to) params.set('todatetime', filters.to.toISOString())
  if (filters.sensorIds && filters.sensorIds.length > 0) {
    params.set('sensorids', filters.sensorIds.join(','))
  }
  const query = params.toString()
  return getJson(`/api/temperatures${query ? `?${query}` : ''}`)
}

export interface WeeklyExtreme {
  year_week: number
  week_start: string
  low: number
  high: number
}

export function fetchWeeklyExtremes(sensorId: string): Promise<WeeklyExtreme[]> {
  return getJson(`/api/temperatures/weekly?${new URLSearchParams({ sensor_id: sensorId })}`)
}

export interface ResetEntry {
  reason_id: number
  reported_time: string
  reason_text: string
}

export function fetchResets(): Promise<ResetEntry[]> {
  return getJson('/api/resets')
}
