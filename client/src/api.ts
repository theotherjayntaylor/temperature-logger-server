export interface SensorName {
  sensor_id: string
  sensor_name: string | null
  color: string | null
  // False once another sensor's config names this one as what it replaces -
  // name/color above are still resolved (inherited) for it, so charts keep
  // using them, but the UI should stop offering it for editing.
  is_current: boolean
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

// FastAPI error responses are {"detail": "..."} - surface that message
// directly (e.g. a specific SMTP failure) instead of a generic status text.
async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const detail = await res.json().then((d) => d.detail).catch(() => null)
    throw new Error(detail || `${url} failed: ${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<T>
}

export function fetchSensorNames(): Promise<SensorName[]> {
  return getJson('/api/sensornames')
}

// What's actually writable - is_current is derived server-side, never sent.
export interface SensorNameUpdate {
  sensor_id: string
  sensor_name: string | null
  color: string | null
}

export async function updateSensorNames(updates: SensorNameUpdate[]): Promise<void> {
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

// Mirrors the ESP-IDF reset reasons in app/reset_reasons.py.
export const ResetReason = {
  Unknown: 0,
  PowerOn: 1,
  ExternalPin: 2,
  Software: 3,
  Panic: 4,
  IntWatchdog: 5,
  TaskWatchdog: 6,
  Watchdog: 7,
  DeepSleep: 8,
  Brownout: 9,
  Sdio: 10,
  Usb: 11,
  Jtag: 12,
  Efuse: 13,
  PowerGlitch: 14,
  CpuLockup: 15,
} as const
export type ResetReason = (typeof ResetReason)[keyof typeof ResetReason]

export interface HealthEntry {
  id: number
  reason_id: ResetReason | null
  reported_time: string
  reason_text: string | null
  rssi: number | null
  battery_resting_millivolts: number | null
  battery_under_load_millivolts: number | null
}

interface HealthResponse {
  entries: HealthEntry[]
}

// Newest first, matching the server's ORDER BY reported_time DESC.
export function fetchHealth(): Promise<HealthEntry[]> {
  return getJson<HealthResponse>('/api/health').then((r) => r.entries)
}

export interface NotificationConfig {
  inactivity_hours: number
  smtp_server: string
  smtp_port: number | null
  smtp_user: string
  recipient_email: string
  reset_alerts_enabled: boolean
  inactivity_alerts_enabled: boolean
  recovery_alerts_enabled: boolean
  low_battery_alerts_enabled: boolean
  weak_signal_alerts_enabled: boolean
  // The password itself is never sent to the browser - only whether one is
  // saved, and whether it can currently be decrypted (false usually means
  // CONFIG_ENCRYPTION_KEY changed since it was saved).
  password_set: boolean
  password_decryptable: boolean
  last_send_error: string | null
  last_send_error_at: string | null
}

export interface NotificationConfigUpdate {
  inactivity_hours: number
  smtp_server: string
  smtp_port: number
  smtp_user: string
  recipient_email: string
  reset_alerts_enabled: boolean
  inactivity_alerts_enabled: boolean
  recovery_alerts_enabled: boolean
  low_battery_alerts_enabled: boolean
  weak_signal_alerts_enabled: boolean
  // Blank/omitted keeps the currently saved password.
  smtp_password?: string
}

export function fetchNotificationConfig(): Promise<NotificationConfig> {
  return getJson('/api/notification-config')
}

export function saveNotificationConfig(update: NotificationConfigUpdate): Promise<NotificationConfig> {
  return postJson('/api/notification-config', update)
}

export function testNotificationConfig(update: NotificationConfigUpdate): Promise<{ status: string }> {
  return postJson('/api/notification-config/test', update)
}
