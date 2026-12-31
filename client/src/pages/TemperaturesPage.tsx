import { useCallback, useEffect, useMemo } from 'react'
import { Alert, Autocomplete, Button, Paper, Stack, TextField, Typography } from '@mui/material'
import { DateTimePicker } from '@mui/x-date-pickers'
import { useQuery } from '@tanstack/react-query'
import { format, subDays, subMonths } from 'date-fns'
import { useTranslation } from 'react-i18next'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fetchSensorNames, fetchTemperatures, type SensorName, type TemperatureRow } from '../api'
import { downloadCsv } from '../csv'
import { useUrlParams } from '../hooks/useUrlParams'
import {
  CHART_BORDER_COLOR,
  CHART_COLORS,
  CHART_GRID_COLOR,
  CHART_SURFACE_COLOR,
  CHART_TEXT_COLOR,
  effectiveSensorColor,
  FREEZING_LINE_COLOR,
} from '../theme'

// Last-used filters, so leaving and coming back (or relaunching the app)
// restores them instead of always landing on the last-30-days default.
const FILTERS_STORAGE_KEY = 'temperaturesFilters'

const EMPTY_SENSORS: SensorName[] = []
const EMPTY_ROWS: TemperatureRow[] = []

function pivotRows(rows: TemperatureRow[]) {
  const byTime = new Map<string, Record<string, number | string>>()
  for (const row of rows) {
    const entry = byTime.get(row.approx_time) ?? { approx_time: row.approx_time }
    entry[row.sensor_id] = row.value
    byTime.set(row.approx_time, entry)
  }
  return Array.from(byTime.values())
}

export function TemperaturesPage() {
  const { t } = useTranslation()
  const [searchParams, updateParams] = useUrlParams()

  // If the URL has no filters yet (first visit, or a fresh relaunch), fall
  // back to the last-saved filters from localStorage, or the last-30-days
  // default - computed synchronously so the very first data fetch already
  // uses the right filters instead of briefly fetching everything unfiltered.
  const effectiveParams = useMemo(() => {
    if (searchParams.toString() !== '') return searchParams
    const saved = localStorage.getItem(FILTERS_STORAGE_KEY)
    return new URLSearchParams(saved ?? 'range=last30days')
  }, [searchParams])

  const rangeParam = effectiveParams.get('range')
  const fromParam = effectiveParams.get('from')
  const toParam = effectiveParams.get('to')

  // A named range (e.g. "last30days") is resolved relative to "now" whenever
  // this memo recomputes (on a param change or remount) - so the link means
  // "the last 30 days as of whenever it was last opened or changed," not a
  // timestamp frozen at some earlier moment. An explicit from/to (set by
  // editing a date field) takes over once the user picks a specific point in time.
  const { from, to } = useMemo(() => {
    // eslint-disable-next-line react/purity -- intentional: "now" is resolved fresh each time this recomputes, see comment above
    if (rangeParam === 'last30days') return { from: subDays(new Date(), 30), to: null as Date | null }
    // eslint-disable-next-line react/purity -- intentional, same as above
    if (rangeParam === 'last3months') return { from: subMonths(new Date(), 3), to: null as Date | null }
    return {
      from: fromParam ? new Date(fromParam) : null,
      to: toParam ? new Date(toParam) : null,
    }
  }, [rangeParam, fromParam, toParam])

  const selectedSensorIds = useMemo(() => {
    const value = effectiveParams.get('sensors')
    return value ? value.split(',').filter(Boolean) : []
  }, [effectiveParams])

  // Reflect the effective filters into the URL once, so a bookmark or share
  // link captures them instead of staying blank.
  useEffect(() => {
    if (searchParams.toString() === '' && effectiveParams.toString() !== '') {
      updateParams(Object.fromEntries(effectiveParams))
    }
  }, [searchParams, effectiveParams, updateParams])

  // Keep the last-used filters in sync so they survive a reload or relaunch.
  useEffect(() => {
    if (searchParams.toString() === '') return
    localStorage.setItem(FILTERS_STORAGE_KEY, searchParams.toString())
  }, [searchParams])

  // Editing one field drops the named range, but the other field's currently resolved
  // value (even if it only came from that range) is kept as an explicit param, so e.g.
  // changing "To" after clicking "Last 30 days" doesn't also lose the "From" it set.
  const setFrom = useCallback(
    (value: Date | null) => updateParams({ range: null, from: value?.toISOString() ?? null, to: to?.toISOString() ?? null }),
    [updateParams, to],
  )
  const setTo = useCallback(
    (value: Date | null) => updateParams({ range: null, to: value?.toISOString() ?? null, from: from?.toISOString() ?? null }),
    [updateParams, from],
  )
  const setSelectedSensorIds = useCallback(
    (value: string[]) => updateParams({ sensors: value }),
    [updateParams],
  )

  const applyPreset = useCallback(
    (preset: 'last30days' | 'last3months') => {
      updateParams({ range: preset, from: null, to: null })
    },
    [updateParams],
  )

  const sensorNamesQuery = useQuery({
    queryKey: ['sensorNames'],
    queryFn: fetchSensorNames,
  })

  const temperaturesQuery = useQuery({
    queryKey: ['temperatures', from?.toISOString(), to?.toISOString(), selectedSensorIds],
    queryFn: () => fetchTemperatures({ from, to, sensorIds: selectedSensorIds }),
  })

  const sensorOptions = sensorNamesQuery.data ?? EMPTY_SENSORS
  // The full list resolves names/colors for every sensor_id that ever shows
  // up in the fetched data, including a superseded one - the "Sensors"
  // filter below just shouldn't offer those as new choices.
  const currentSensorOptions = useMemo(
    () => sensorOptions.filter((s) => s.is_current),
    [sensorOptions],
  )
  const nameForSensor = useMemo(() => {
    const map = new Map(sensorOptions.map((s) => [s.sensor_id, s.sensor_name]))
    return (sensorId: string) => map.get(sensorId) ?? sensorId
  }, [sensorOptions])

  // Keyed by each sensor's stable position in the full sensor list, so an
  // unconfigured series keeps its default color as the "Sensors" filter
  // changes which ones show; a sensor with an explicit color (set on the
  // Sensor Config page) always uses that instead of its position.
  const colorForSensor = useMemo(() => {
    const map = new Map(
      sensorOptions.map((s, index) => [s.sensor_id, effectiveSensorColor(s.color, index)]),
    )
    return (sensorId: string) => map.get(sensorId) ?? CHART_COLORS[0]
  }, [sensorOptions])

  const rows = temperaturesQuery.data ?? EMPTY_ROWS
  const chartData = useMemo(() => pivotRows(rows), [rows])
  const sensorIdsInData = useMemo(
    () => Array.from(new Set(rows.map((r) => r.sensor_id))),
    [rows],
  )

  const handleExport = useCallback(() => {
    const headers = ['time', 'sensor_id', 'sensor_name', 'value_c']
    const csvRows = rows.map((r) => [r.approx_time, r.sensor_id, nameForSensor(r.sensor_id), r.value])
    downloadCsv(`temperatures-${format(new Date(), 'yyyy-MM-dd-HHmm')}.csv`, headers, csvRows)
  }, [rows, nameForSensor])

  return (
    <Stack spacing={3}>
      <Typography variant="h5">{t('temperatures.heading')}</Typography>

      <Paper sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
            <Stack direction="row" spacing={1}>
              <Button
                size="small"
                variant={rangeParam === 'last30days' ? 'contained' : 'outlined'}
                onClick={() => applyPreset('last30days')}
              >
                {t('temperatures.last30Days')}
              </Button>
              <Button
                size="small"
                variant={rangeParam === 'last3months' ? 'contained' : 'outlined'}
                onClick={() => applyPreset('last3months')}
              >
                {t('temperatures.last3Months')}
              </Button>
            </Stack>
            <Button size="small" variant="outlined" onClick={handleExport} disabled={rows.length === 0}>
              {t('temperatures.exportCsv')}
            </Button>
          </Stack>
          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <DateTimePicker
              label={t('temperatures.from')}
              value={from}
              onChange={setFrom}
              maxDateTime={to ?? undefined}
              slotProps={{ field: { clearable: true } }}
              sx={{ minWidth: 220 }}
            />
            <DateTimePicker
              label={t('temperatures.to')}
              value={to}
              onChange={setTo}
              minDateTime={from ?? undefined}
              slotProps={{ field: { clearable: true } }}
              sx={{ minWidth: 220 }}
            />
            <Autocomplete
              multiple
              sx={{ flex: 1, minWidth: 240 }}
              options={currentSensorOptions.map((s) => s.sensor_id)}
              getOptionLabel={(id) => nameForSensor(id)}
              value={selectedSensorIds}
              onChange={(_, value) => setSelectedSensorIds(value)}
              renderInput={(params) => (
                <TextField {...params} label={t('temperatures.sensorsLabel')} placeholder={t('temperatures.sensorPlaceholder')} />
              )}
            />
          </Stack>
        </Stack>
      </Paper>

      {temperaturesQuery.isError && (
        <Alert severity="error">{t('temperatures.loadError')}</Alert>
      )}
      {temperaturesQuery.isSuccess && rows.length === 0 && (
        <Alert severity="info">{t('temperatures.noData')}</Alert>
      )}

      <Paper sx={{ p: 2, height: 440 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
            <XAxis
              dataKey="approx_time"
              tickFormatter={(value: string) => format(new Date(value), 'MMM d, HH:mm')}
              minTickGap={40}
              tick={{ fill: CHART_TEXT_COLOR }}
              stroke={CHART_GRID_COLOR}
            />
            <YAxis unit="°C" tick={{ fill: CHART_TEXT_COLOR }} stroke={CHART_GRID_COLOR} />
            <ReferenceLine
              y={0}
              ifOverflow="extendDomain"
              stroke={FREEZING_LINE_COLOR}
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{ value: t('temperatures.freezing'), position: 'insideBottomLeft', fill: FREEZING_LINE_COLOR, fontSize: 12 }}
            />
            <Tooltip
              labelFormatter={(label) => format(new Date(String(label)), 'PPpp')}
              formatter={(value, name) => [`${value}°C`, nameForSensor(String(name))]}
              contentStyle={{ backgroundColor: CHART_SURFACE_COLOR, border: `1px solid ${CHART_BORDER_COLOR}` }}
              labelStyle={{ color: CHART_TEXT_COLOR }}
            />
            <Legend formatter={(sensorId) => nameForSensor(String(sensorId))} wrapperStyle={{ color: CHART_TEXT_COLOR }} />
            {sensorIdsInData.map((sensorId) => (
              <Line
                key={sensorId}
                type="monotone"
                dataKey={sensorId}
                stroke={colorForSensor(sensorId)}
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </Paper>
    </Stack>
  )
}
