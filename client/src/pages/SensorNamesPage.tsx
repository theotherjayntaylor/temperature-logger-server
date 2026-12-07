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
import { fetchSensorNames, updateSensorNames, type SensorName } from '../api'

export function SensorNamesPage() {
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
  const pendingUpdates: SensorName[] = sensors
    .map((s) => {
      const edited = edits[s.sensor_id]
      if (edited === undefined) return null
      const trimmed = edited.trim()
      if (trimmed === '' || trimmed === (s.sensor_name ?? '')) return null
      return { sensor_id: s.sensor_id, sensor_name: trimmed }
    })
    .filter((update): update is SensorName => update !== null)

  const saveMutation = useMutation({
    mutationFn: (updates: SensorName[]) => updateSensorNames(updates),
    onSuccess: () => {
      setEdits({})
      queryClient.invalidateQueries({ queryKey: ['sensorNames'] })
    },
  })

  return (
    <Paper sx={{ p: 2 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h5">Sensor Names</Typography>
        <Button
          variant="contained"
          disabled={pendingUpdates.length === 0 || saveMutation.isPending}
          onClick={() => saveMutation.mutate(pendingUpdates)}
        >
          Save All{pendingUpdates.length > 0 ? ` (${pendingUpdates.length})` : ''}
        </Button>
      </Stack>

      {sensorNamesQuery.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Failed to load sensors.
        </Alert>
      )}
      {saveMutation.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Failed to save — one of the new names may duplicate another in this batch.
        </Alert>
      )}

      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Sensor ID</TableCell>
            <TableCell>Name</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sensors.map((s) => {
            const value = edits[s.sensor_id] ?? s.sensor_name ?? ''

            return (
              <TableRow key={s.sensor_id}>
                <TableCell sx={{ fontFamily: 'monospace' }}>{s.sensor_id}</TableCell>
                <TableCell>
                  <TextField
                    size="small"
                    fullWidth
                    value={value}
                    placeholder="(unnamed)"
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
