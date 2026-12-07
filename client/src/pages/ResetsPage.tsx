import {
  Alert,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { fetchResets } from '../api'

// Device powering on or waking normally from deep sleep are routine - every
// other reason (panic, watchdog, brownout, etc.) indicates something went wrong.
const ROUTINE_REASON_IDS = new Set([1, 8])

export function ResetsPage() {
  const resetsQuery = useQuery({ queryKey: ['resets'], queryFn: fetchResets })
  const resets = resetsQuery.data ?? []
  const anomalousCount = resets.filter((r) => !ROUTINE_REASON_IDS.has(r.reason_id)).length

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h5" sx={{ mb: 2 }}>
        Reset History
      </Typography>

      {resetsQuery.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Failed to load reset history.
        </Alert>
      )}

      {!resetsQuery.isError && resets.length > 0 && (
        <Alert severity={anomalousCount > 0 ? 'warning' : 'success'} sx={{ mb: 2 }}>
          {anomalousCount > 0
            ? `${anomalousCount} unexpected reset${anomalousCount === 1 ? '' : 's'} out of ${resets.length} total.`
            : `All ${resets.length} resets are routine power-on/wake events.`}
        </Alert>
      )}

      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Time</TableCell>
            <TableCell>Reason</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {resets.map((r, index) => (
            <TableRow key={`${r.reported_time}-${index}`}>
              <TableCell>{format(new Date(r.reported_time), 'PPpp')}</TableCell>
              <TableCell>
                <Chip
                  size="small"
                  label={r.reason_text}
                  color={ROUTINE_REASON_IDS.has(r.reason_id) ? 'default' : 'warning'}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Paper>
  )
}
