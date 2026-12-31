import { useMemo } from 'react'
import { Alert, Box, List, ListItem, ListItemIcon, ListItemText, Paper, Stack, Typography } from '@mui/material'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined'
import ErrorIcon from '@mui/icons-material/Error'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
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
import { ResetReason, fetchHealth, type HealthEntry } from '../api'
import {
  BATTERY_LOW_MILLIVOLTS,
  CHART_BORDER_COLOR,
  CHART_COLORS,
  CHART_GRID_COLOR,
  CHART_SURFACE_COLOR,
  CHART_TEXT_COLOR,
  SIGNAL_WEAK_DBM,
  STATUS_COLORS,
} from '../theme'

const EMPTY_ENTRIES: HealthEntry[] = []

// Same severity grouping as the old reset history page.
const NON_CRITICAL_REASON_IDS = new Set<ResetReason>([
  ResetReason.PowerOn,
  ResetReason.ExternalPin,
  ResetReason.Software,
  ResetReason.DeepSleep,
  ResetReason.Sdio,
  ResetReason.Usb,
  ResetReason.Jtag,
])
const WARNING_REASON_IDS = new Set<ResetReason>([ResetReason.Unknown])

function eventIcon(reasonId: ResetReason) {
  if (NON_CRITICAL_REASON_IDS.has(reasonId)) {
    return <CheckCircleOutlineIcon fontSize="small" sx={{ color: STATUS_COLORS.good }} />
  }
  if (WARNING_REASON_IDS.has(reasonId)) {
    return <WarningAmberIcon fontSize="small" sx={{ color: STATUS_COLORS.serious }} />
  }
  return <ErrorIcon fontSize="small" sx={{ color: STATUS_COLORS.critical }} />
}

const tooltipStyle = { backgroundColor: CHART_SURFACE_COLOR, border: `1px solid ${CHART_BORDER_COLOR}` }
const axisTick = { fill: CHART_TEXT_COLOR }
const timeTickFormatter = (value: string) => format(new Date(value), 'MMM d, p')
const timeTooltipLabelFormatter = (value: string) => format(new Date(value), 'PPpp')

export function HealthPage() {
  const { t } = useTranslation()
  const healthQuery = useQuery({ queryKey: ['health'], queryFn: fetchHealth })
  const entries = healthQuery.data ?? EMPTY_ENTRIES
  const latest = entries[0]

  // The server returns newest first; charts read left-to-right chronologically.
  const chronological = useMemo(() => [...entries].reverse(), [entries])

  const signalData = useMemo(
    () =>
      chronological
        .filter((e) => e.rssi !== null)
        .map((e) => ({ time: e.reported_time, rssi: e.rssi })),
    [chronological],
  )
  const batteryData = useMemo(
    () =>
      chronological
        .filter((e) => e.battery_resting_millivolts !== null || e.battery_under_load_millivolts !== null)
        .map((e) => ({
          time: e.reported_time,
          resting: e.battery_resting_millivolts,
          underLoad: e.battery_under_load_millivolts,
        })),
    [chronological],
  )
  const events = useMemo(() => entries.filter((e) => e.reason_id !== null), [entries])

  return (
    <Stack spacing={3}>
      <Typography variant="h5">{t('health.heading')}</Typography>

      {healthQuery.isError && <Alert severity="error">{t('health.loadError')}</Alert>}
      {healthQuery.isSuccess && entries.length === 0 && <Alert severity="info">{t('health.noData')}</Alert>}

      {latest && (
        <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap' }}>
          <Paper sx={{ p: 2, flex: 1, minWidth: 160 }}>
            <Typography variant="body2" color="text.secondary">
              {t('health.latestSignal')}
            </Typography>
            <Typography variant="h5">
              {latest.rssi !== null ? t('health.dbmValue', { value: latest.rssi }) : '—'}
            </Typography>
          </Paper>
          <Paper sx={{ p: 2, flex: 1, minWidth: 160 }}>
            <Typography variant="body2" color="text.secondary">
              {t('health.latestResting')}
            </Typography>
            <Typography variant="h5">
              {latest.battery_resting_millivolts !== null
                ? t('health.mvValue', { value: latest.battery_resting_millivolts })
                : '—'}
            </Typography>
          </Paper>
          <Paper sx={{ p: 2, flex: 1, minWidth: 160 }}>
            <Typography variant="body2" color="text.secondary">
              {t('health.latestUnderLoad')}
            </Typography>
            <Typography variant="h5">
              {latest.battery_under_load_millivolts !== null
                ? t('health.mvValue', { value: latest.battery_under_load_millivolts })
                : '—'}
            </Typography>
          </Paper>
        </Stack>
      )}

      <Paper sx={{ p: 2 }}>
        <Typography variant="subtitle1" sx={{ mb: 1 }}>
          {t('health.signalHeading')}
        </Typography>
        <Box sx={{ height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={signalData}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
              <XAxis
                dataKey="time"
                tickFormatter={timeTickFormatter}
                minTickGap={40}
                tick={axisTick}
                stroke={CHART_GRID_COLOR}
              />
              <YAxis unit=" dBm" tick={axisTick} stroke={CHART_GRID_COLOR} />
              <ReferenceLine
                y={SIGNAL_WEAK_DBM}
                ifOverflow="extendDomain"
                stroke={STATUS_COLORS.warning}
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{ value: t('health.dbmValue', { value: SIGNAL_WEAK_DBM }), position: 'insideBottomLeft', fill: STATUS_COLORS.warning, fontSize: 12 }}
              />
              <Tooltip
                labelFormatter={(value) => timeTooltipLabelFormatter(String(value))}
                formatter={(value) => t('health.dbmValue', { value })}
                contentStyle={tooltipStyle}
                labelStyle={axisTick}
              />
              <Line type="monotone" dataKey="rssi" stroke={CHART_COLORS[0]} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Box>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Typography variant="subtitle1" sx={{ mb: 1 }}>
          {t('health.batteryHeading')}
        </Typography>
        <Box sx={{ height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={batteryData}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
              <XAxis
                dataKey="time"
                tickFormatter={timeTickFormatter}
                minTickGap={40}
                tick={axisTick}
                stroke={CHART_GRID_COLOR}
              />
              <YAxis unit=" mV" tick={axisTick} stroke={CHART_GRID_COLOR} />
              <ReferenceLine
                y={BATTERY_LOW_MILLIVOLTS}
                ifOverflow="extendDomain"
                stroke={STATUS_COLORS.warning}
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{ value: t('health.mvValue', { value: BATTERY_LOW_MILLIVOLTS }), position: 'insideBottomLeft', fill: STATUS_COLORS.warning, fontSize: 12 }}
              />
              <Tooltip
                labelFormatter={(value) => timeTooltipLabelFormatter(String(value))}
                formatter={(value) => t('health.mvValue', { value })}
                contentStyle={tooltipStyle}
                labelStyle={axisTick}
              />
              <Legend wrapperStyle={{ color: CHART_TEXT_COLOR }} />
              <Line
                type="monotone"
                dataKey="resting"
                name={t('health.resting')}
                stroke={CHART_COLORS[0]}
                strokeWidth={2}
                dot={false}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="underLoad"
                name={t('health.underLoad')}
                stroke={CHART_COLORS[1]}
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </Box>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Typography variant="subtitle1" sx={{ mb: 1 }}>
          {t('health.eventsHeading')}
        </Typography>
        {events.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t('health.noEvents')}
          </Typography>
        ) : (
          <List dense disablePadding>
            {events.map((e) => (
              <ListItem key={e.id} divider>
                <ListItemIcon sx={{ minWidth: 36 }}>{eventIcon(e.reason_id as ResetReason)}</ListItemIcon>
                <ListItemText primary={e.reason_text} secondary={format(new Date(e.reported_time), 'PPpp')} />
              </ListItem>
            ))}
          </List>
        )}
      </Paper>
    </Stack>
  )
}
