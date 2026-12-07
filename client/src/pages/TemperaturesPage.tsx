import { useCallback, useEffect, useMemo } from 'react'
import { Alert, Autocomplete, Button, Paper, Stack, TextField, Typography } from '@mui/material'
import { DateTimePicker } from '@mui/x-date-pickers'
import { useQuery } from '@tanstack/react-query'
import { format, subDays, subMonths } from 'date-fns'
import { useSearchParams } from 'react-router-dom'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fetchSensorNames, fetchTemperatures, type TemperatureRow } from '../api'
import { downloadCsv } from '../csv'

const LINE_COLORS = [
  '#2e7d32',
  '#1565c0',
  '#c62828',
  '#ef6c00',
  '#6a1b9a',
  '#00838f',
  '#9e9d24',
  '#4e342e',
]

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
  const [searchParams, setSearchParams] = useSearchParams()

  const rangeParam = searchParams.get('range')
  const fromParam = searchParams.get('from')
  const toParam = searchParams.get('to')

  // A named range (e.g. "last30days") is resolved relative to now, each time it's read,
  // rather than frozen into from/to timestamps - so the link always means "the last 30
  // days as of whenever it's opened." An explicit from/to (set by editing a date field)
  // takes over once the user picks a specific point in time.
  const { from, to } = useMemo(() => {
    if (rangeParam === 'last30days') return { from: subDays(new Date(), 30), to: null as Date | null }
    if (rangeParam === 'last3months') return { from: subMonths(new Date(), 3), to: null as Date | null }
    return {
      from: fromParam ? new Date(fromParam) : null,
      to: toParam ? new Date(toParam) : null,
    }
  }, [rangeParam, fromParam, toParam])

  const selectedSensorIds = useMemo(() => {
    const value = searchParams.get('sensors')
    return value ? value.split(',').filter(Boolean) : []
  }, [searchParams])

  const updateParams = useCallback(
    (patch: { range?: string | null; from?: Date | null; to?: Date | null; sensors?: string[] }) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if ('range' in patch) {
            if (patch.range) next.set('range', patch.range)
            else next.delete('range')
          }
          if ('from' in patch) {
            if (patch.from) next.set('from', patch.from.toISOString())
            else next.delete('from')
          }
          if ('to' in patch) {
            if (patch.to) next.set('to', patch.to.toISOString())
            else next.delete('to')
          }
          if ('sensors' in patch) {
            if (patch.sensors && patch.sensors.length > 0) next.set('sensors', patch.sensors.join(','))
            else next.delete('sensors')
          }
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  // Land on the page with no filters at all -> default to the last-30-days view.
  useEffect(() => {
    if (!searchParams.get('range') && !searchParams.get('from') && !searchParams.get('to')) {
      updateParams({ range: 'last30days' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Editing one field drops the named range, but the other field's currently resolved
  // value (even if it only came from that range) is kept as an explicit param, so e.g.
  // changing "To" after clicking "Last 30 days" doesn't also lose the "From" it set.
  const setFrom = useCallback(
    (value: Date | null) => updateParams({ range: null, from: value, to }),
    [updateParams, to],
  )
  const setTo = useCallback(
    (value: Date | null) => updateParams({ range: null, to: value, from }),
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

  const sensorOptions = sensorNamesQuery.data ?? []
  const nameForSensor = useMemo(() => {
    const map = new Map(sensorOptions.map((s) => [s.sensor_id, s.sensor_name]))
    return (sensorId: string) => map.get(sensorId) ?? sensorId
  }, [sensorOptions])

  const rows = temperaturesQuery.data ?? []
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
      <Typography variant="h5">Temperatures</Typography>

      <Paper sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
            <Stack direction="row" spacing={1}>
              <Button
                size="small"
                variant={rangeParam === 'last30days' ? 'contained' : 'outlined'}
                onClick={() => applyPreset('last30days')}
              >
                Last 30 days
              </Button>
              <Button
                size="small"
                variant={rangeParam === 'last3months' ? 'contained' : 'outlined'}
                onClick={() => applyPreset('last3months')}
              >
                Last 3 months
              </Button>
            </Stack>
            <Button size="small" variant="outlined" onClick={handleExport} disabled={rows.length === 0}>
              Export CSV
            </Button>
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <DateTimePicker
              label="From"
              value={from}
              onChange={setFrom}
              maxDateTime={to ?? undefined}
              slotProps={{ field: { clearable: true } }}
              sx={{ minWidth: 220 }}
            />
            <DateTimePicker
              label="To"
              value={to}
              onChange={setTo}
              minDateTime={from ?? undefined}
              slotProps={{ field: { clearable: true } }}
              sx={{ minWidth: 220 }}
            />
            <Autocomplete
              multiple
              sx={{ flex: 1, minWidth: 240 }}
              options={sensorOptions.map((s) => s.sensor_id)}
              getOptionLabel={(id) => nameForSensor(id)}
              value={selectedSensorIds}
              onChange={(_, value) => setSelectedSensorIds(value)}
              renderInput={(params) => (
                <TextField {...params} label="Sensors (all if empty)" placeholder="Sensor" />
              )}
            />
          </Stack>
        </Stack>
      </Paper>

      {temperaturesQuery.isError && (
        <Alert severity="error">Failed to load temperature data.</Alert>
      )}

      <Paper sx={{ p: 2, height: 440 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="approx_time"
              tickFormatter={(value: string) => format(new Date(value), 'MMM d, HH:mm')}
              minTickGap={40}
            />
            <YAxis unit="°C" />
            <Tooltip
              labelFormatter={(label) => format(new Date(String(label)), 'PPpp')}
              formatter={(value, name) => [`${value}°C`, nameForSensor(String(name))]}
            />
            <Legend formatter={(sensorId) => nameForSensor(String(sensorId))} />
            {sensorIdsInData.map((sensorId, index) => (
              <Line
                key={sensorId}
                type="monotone"
                dataKey={sensorId}
                stroke={LINE_COLORS[index % LINE_COLORS.length]}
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
