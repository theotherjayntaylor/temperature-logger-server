import { useEffect, useMemo } from 'react'
import { Alert, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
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
import { fetchSensorNames, fetchWeeklyExtremes } from '../api'

export function YearlyTrendPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedSensorId = searchParams.get('sensor') ?? ''

  const sensorNamesQuery = useQuery({
    queryKey: ['sensorNames'],
    queryFn: fetchSensorNames,
  })
  const sensorOptions = sensorNamesQuery.data ?? []
  const nameForSensor = useMemo(() => {
    const map = new Map(sensorOptions.map((s) => [s.sensor_id, s.sensor_name]))
    return (sensorId: string) => map.get(sensorId) ?? sensorId
  }, [sensorOptions])

  // Default to the first known sensor once the list loads, if none is selected yet.
  useEffect(() => {
    if (!searchParams.get('sensor') && sensorOptions.length > 0) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.set('sensor', sensorOptions[0].sensor_id)
          return next
        },
        { replace: true },
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sensorOptions])

  const weeklyQuery = useQuery({
    queryKey: ['weeklyExtremes', selectedSensorId],
    queryFn: () => fetchWeeklyExtremes(selectedSensorId),
    enabled: selectedSensorId !== '',
  })

  const chartData = weeklyQuery.data ?? []

  return (
    <Stack spacing={3}>
      <Typography variant="h5">Yearly Trend</Typography>

      <Paper sx={{ p: 2 }}>
        <TextField
          select
          label="Sensor"
          value={selectedSensorId}
          onChange={(e) =>
            setSearchParams(
              (prev) => {
                const next = new URLSearchParams(prev)
                next.set('sensor', e.target.value)
                return next
              },
              { replace: true },
            )
          }
          sx={{ minWidth: 280 }}
        >
          {sensorOptions.map((s) => (
            <MenuItem key={s.sensor_id} value={s.sensor_id}>
              {nameForSensor(s.sensor_id)}
            </MenuItem>
          ))}
        </TextField>
      </Paper>

      {weeklyQuery.isError && (
        <Alert severity="error">Failed to load weekly high/low data.</Alert>
      )}

      <Paper sx={{ p: 2, height: 440 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="week_start"
              tickFormatter={(value: string) => format(new Date(value), 'MMM d')}
              minTickGap={40}
            />
            <YAxis unit="°C" />
            <Tooltip
              labelFormatter={(label) => `Week of ${format(new Date(String(label)), 'PP')}`}
              formatter={(value) => `${value}°C`}
            />
            <Legend />
            <Line type="monotone" dataKey="high" name="Weekly high" stroke="#c62828" dot={false} />
            <Line type="monotone" dataKey="low" name="Weekly low" stroke="#1565c0" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </Paper>
    </Stack>
  )
}
