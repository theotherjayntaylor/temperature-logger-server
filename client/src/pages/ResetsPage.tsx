import { useMemo } from 'react'
import {
  Alert,
  Chip,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined'
import ErrorIcon from '@mui/icons-material/Error'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useTranslation } from 'react-i18next'
import { ResetReason, fetchResets, type ResetEntry } from '../api'
import { useUrlParams } from '../hooks/useUrlParams'
import { STATUS_COLORS } from '../theme'

const RESETS_PER_PAGE = 25
const EMPTY_RESETS: ResetEntry[] = []

// Non-critical: routine power-on/wake and ordinary external/hardware resets.
// Warning: a reason that isn't a confirmed problem but deserves a look -
// just "unrecognized code" for now, but more can be added here later.
// Everything else (not in either set) is critical.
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

// The icon color is set via the Chip's own `.MuiChip-icon` class (rather than
// on the icon element directly) so it wins over MUI's default icon color by
// selector placement instead of needing `!important`.
const whiteIconSx = { '& .MuiChip-icon': { color: '#ffffff' } }

function chipProps(reasonId: ResetReason) {
  if (NON_CRITICAL_REASON_IDS.has(reasonId)) {
    return {
      icon: <CheckCircleOutlineIcon fontSize="small" />,
      sx: { bgcolor: STATUS_COLORS.good, color: '#ffffff', ...whiteIconSx },
    }
  }
  if (WARNING_REASON_IDS.has(reasonId)) {
    return {
      icon: <WarningAmberIcon fontSize="small" />,
      sx: { bgcolor: STATUS_COLORS.serious, color: '#ffffff', ...whiteIconSx },
    }
  }
  return {
    icon: <ErrorIcon fontSize="small" />,
    sx: { bgcolor: STATUS_COLORS.critical, color: '#ffffff', ...whiteIconSx },
  }
}

export function ResetsPage() {
  const { t } = useTranslation()
  const [searchParams, updateParams] = useUrlParams()
  const reasonFilter = searchParams.get('reason') ?? ''
  const requestedPage = Math.max(0, Number(searchParams.get('page') ?? '1') - 1)

  const resetsQuery = useQuery({ queryKey: ['resets'], queryFn: fetchResets })
  const allResets = resetsQuery.data ?? EMPTY_RESETS

  const reasonOptions = useMemo(
    () => Array.from(new Set(allResets.map((r) => r.reason_text))).sort(),
    [allResets],
  )

  const resets = reasonFilter ? allResets.filter((r) => r.reason_text === reasonFilter) : allResets
  const warningCount = resets.filter((r) => WARNING_REASON_IDS.has(r.reason_id)).length
  const criticalCount = resets.filter(
    (r) => !NON_CRITICAL_REASON_IDS.has(r.reason_id) && !WARNING_REASON_IDS.has(r.reason_id),
  ).length

  // Clamp to the last real page so a stale/hand-edited `page` param (e.g. from
  // a reason filter that shrank the result set) can't request a page past the end.
  const maxPage = Math.max(0, Math.ceil(resets.length / RESETS_PER_PAGE) - 1)
  const page = Math.min(requestedPage, maxPage)
  const pagedResets = resets.slice(page * RESETS_PER_PAGE, page * RESETS_PER_PAGE + RESETS_PER_PAGE)

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h5" sx={{ mb: 2 }}>
        {t('resets.heading')}
      </Typography>

      <TextField
        select
        size="small"
        label={t('resets.reasonLabel')}
        value={reasonFilter}
        onChange={(e) => updateParams({ reason: e.target.value, page: null })}
        sx={{ minWidth: 260, mb: 2 }}
      >
        <MenuItem value="">{t('resets.allReasons')}</MenuItem>
        {reasonOptions.map((reason) => (
          <MenuItem key={reason} value={reason}>
            {reason}
          </MenuItem>
        ))}
      </TextField>

      {resetsQuery.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {t('resets.loadError')}
        </Alert>
      )}

      {!resetsQuery.isError && resets.length > 0 && (
        <Alert severity={criticalCount > 0 ? 'error' : warningCount > 0 ? 'warning' : 'success'} sx={{ mb: 2 }}>
          {criticalCount > 0
            ? t('resets.criticalSummary', { count: criticalCount, total: resets.length })
            : warningCount > 0
              ? t('resets.warningSummary', { count: warningCount, total: resets.length })
              : t('resets.allNonCritical', { count: resets.length })}
        </Alert>
      )}
      {resetsQuery.isSuccess && resets.length === 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>{t('resets.noData')}</Alert>
      )}

      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>{t('resets.timeColumn')}</TableCell>
            <TableCell>{t('resets.reasonColumn')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {pagedResets.map((r, index) => (
            <TableRow key={`${r.reported_time}-${page * RESETS_PER_PAGE + index}`}>
              <TableCell>{format(new Date(r.reported_time), 'PPpp')}</TableCell>
              <TableCell>
                <Chip size="small" label={r.reason_text} {...chipProps(r.reason_id)} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Stack sx={{ alignItems: 'flex-end' }}>
        <TablePagination
          component="div"
          count={resets.length}
          page={page}
          rowsPerPage={RESETS_PER_PAGE}
          rowsPerPageOptions={[RESETS_PER_PAGE]}
          onPageChange={(_, newPage) => updateParams({ page: String(newPage + 1) })}
        />
      </Stack>
    </Paper>
  )
}
