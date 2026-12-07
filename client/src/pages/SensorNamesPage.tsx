import { useState } from 'react'
import {
  Alert,
  Button,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { fetchSensorNames, updateSensorNames, type SensorName } from '../api'

// sensor_id_to_name.sensor_name is varchar(50) in the database.
const SENSOR_NAME_MAX_LENGTH = 50

export function SensorNamesPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const sensorNamesQuery = useQuery({
    queryKey: ['sensorNames'],
    queryFn: fetchSensorNames,
  })
  const sensors = sensorNamesQuery.data ?? []

  // Keyed by sensor_id; only holds entries the user has actually edited, so an
  // unedited row always reflects the server's current value.
  const [edits, setEdits] = useState<Record<string, string>>({})

  // Edits that are actually worth sending: non-empty and different from the
  // server's current value. Submitted together in one request so a swap (A
  // takes B's old name and vice versa) round-trips as a single transaction.
  // Narrower than SensorName: an edit always has a real (non-null) name,
  // since trimming to empty drops the edit instead of submitting it.
  const pendingUpdates: { sensor_id: string; sensor_name: string }[] = sensors
    .map((s) => {
      const edited = edits[s.sensor_id]
      if (edited === undefined) return null
      const trimmed = edited.trim()
      if (trimmed === '' || trimmed === (s.sensor_name ?? '')) return null
      return { sensor_id: s.sensor_id, sensor_name: trimmed }
    })
    .filter((update): update is { sensor_id: string; sensor_name: string } => update !== null)

  const saveMutation = useMutation({
    mutationFn: (updates: SensorName[]) => updateSensorNames(updates),
    onSuccess: () => {
      setEdits({})
      queryClient.invalidateQueries({ queryKey: ['sensorNames'] })
    },
  })

  const hasEdits = Object.keys(edits).length > 0

  return (
    <Paper sx={{ p: 2, maxWidth: '57.8125rem', mx: 'auto' }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h5">{t('sensorNames.heading')}</Typography>
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            disabled={!hasEdits || saveMutation.isPending}
            onClick={() => setEdits({})}
          >
            {t('sensorNames.cancel')}
          </Button>
          <Button
            variant="contained"
            disabled={pendingUpdates.length === 0 || saveMutation.isPending}
            onClick={() => saveMutation.mutate(pendingUpdates)}
          >
            {t('sensorNames.saveAll')}{pendingUpdates.length > 0 ? ` (${pendingUpdates.length})` : ''}
          </Button>
        </Stack>
      </Stack>

      {sensorNamesQuery.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {t('sensorNames.loadError')}
        </Alert>
      )}
      {saveMutation.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {t('sensorNames.saveError')}
        </Alert>
      )}

      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>{t('sensorNames.sensorIdColumn')}</TableCell>
            <TableCell>{t('sensorNames.nameColumn')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sensors.map((s) => {
            const value = edits[s.sensor_id] ?? s.sensor_name ?? ''

            return (
              <TableRow key={s.sensor_id}>
                <TableCell sx={{ fontFamily: 'monospace', fontSize: '1rem' }}>{s.sensor_id}</TableCell>
                <TableCell>
                  <TextField
                    size="small"
                    fullWidth
                    value={value}
                    placeholder={t('sensorNames.unnamedPlaceholder')}
                    slotProps={{ htmlInput: { maxLength: SENSOR_NAME_MAX_LENGTH } }}
                    onChange={(e) =>
                      setEdits((prev) => ({ ...prev, [s.sensor_id]: e.target.value }))
                    }
                  />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Paper>
  )
}
