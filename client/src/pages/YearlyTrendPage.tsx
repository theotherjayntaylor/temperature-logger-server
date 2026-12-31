import { useEffect, useMemo } from 'react'
import { Alert, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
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
import { fetchSensorNames, fetchWeeklyExtremes, type SensorName } from '../api'
import { useUrlParams } from '../hooks/useUrlParams'
import {
  CHART_BORDER_COLOR,
  CHART_GRID_COLOR,
  CHART_SURFACE_COLOR,
  CHART_TEXT_COLOR,
  DIVERGING_COLORS,
  FREEZING_LINE_COLOR,
} from '../theme'

const EMPTY_SENSORS: SensorName[] = []

export function YearlyTrendPage() {
  const { t } = useTranslation()
  const [searchParams, updateParams] = useUrlParams()
  const selectedSensorId = searchParams.get('sensor') ?? ''

  const sensorNamesQuery = useQuery({
    queryKey: ['sensorNames'],
    queryFn: fetchSensorNames,
  })
  const sensorOptions = sensorNamesQuery.data ?? EMPTY_SENSORS
  // Picking a sensor to view should only ever offer current ones - a
  // superseded sensor_id still resolves a name (for anything that looks it
  // up), it's just not something to newly select here.
  const currentSensorOptions = useMemo(
    () => sensorOptions.filter((s) => s.is_current),
    [sensorOptions],
  )
  const nameForSensor = useMemo(() => {
    const map = new Map(sensorOptions.map((s) => [s.sensor_id, s.sensor_name]))
    return (sensorId: string) => map.get(sensorId) ?? sensorId
  }, [sensorOptions])

  // Default to the first known sensor once the list loads, if none is selected yet.
  useEffect(() => {
    if (!searchParams.get('sensor') && currentSensorOptions.length > 0) {
      updateParams({ sensor: currentSensorOptions[0].sensor_id })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSensorOptions])

  const weeklyQuery = useQuery({
    queryKey: ['weeklyExtremes', selectedSensorId],
    queryFn: () => fetchWeeklyExtremes(selectedSensorId),
    enabled: selectedSensorId !== '',
  })

  const chartData = weeklyQuery.data ?? []

  return (
    <Stack spacing={3}>
      <Typography variant="h5">{t('yearlyTrend.heading')}</Typography>

      <Paper sx={{ p: 2 }}>
        <TextField
          select
          label={t('yearlyTrend.sensorLabel')}
          value={selectedSensorId}
          onChange={(e) => updateParams({ sensor: e.target.value })}
          sx={{ minWidth: 280 }}
        >
          {currentSensorOptions.map((s) => (
            <MenuItem key={s.sensor_id} value={s.sensor_id}>
              {nameForSensor(s.sensor_id)}
            </MenuItem>
          ))}
        </TextField>
      </Paper>

      {weeklyQuery.isError && (
        <Alert severity="error">{t('yearlyTrend.loadError')}</Alert>
      )}
      {weeklyQuery.isSuccess && chartData.length === 0 && (
        <Alert severity="info">{t('yearlyTrend.noData')}</Alert>
      )}

      <Paper sx={{ p: 2, height: 440 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
            <XAxis
              dataKey="week_start"
              tickFormatter={(value: string) => format(new Date(value), 'MMM d')}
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
              labelFormatter={(label) => t('yearlyTrend.weekOf', { date: format(new Date(String(label)), 'PP') })}
              formatter={(value) => `${value}°C`}
              contentStyle={{ backgroundColor: CHART_SURFACE_COLOR, border: `1px solid ${CHART_BORDER_COLOR}` }}
              labelStyle={{ color: CHART_TEXT_COLOR }}
            />
            <Legend wrapperStyle={{ color: CHART_TEXT_COLOR }} />
            <Line type="monotone" dataKey="high" name={t('yearlyTrend.weeklyHigh')} stroke={DIVERGING_COLORS.high} strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="low" name={t('yearlyTrend.weeklyLow')} stroke={DIVERGING_COLORS.low} strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </Paper>
    </Stack>
  )
}
