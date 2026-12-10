import { useMemo, useState } from 'react'
import {
  Alert,
  Button,
  IconButton,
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
import { SaveSuccessSnackbar } from '../components/SaveSuccessSnackbar'
import { CHART_COLORS, CHART_COLOR_NAMES, effectiveSensorColor } from '../theme'

// sensor_id_to_name.sensor_name is varchar(50) in the database.
const SENSOR_NAME_MAX_LENGTH = 50

const EMPTY_SENSORS: SensorName[] = []

export function SensorNamesPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const sensorNamesQuery = useQuery({
    queryKey: ['sensorNames'],
    queryFn: fetchSensorNames,
  })
  const sensors = sensorNamesQuery.data ?? EMPTY_SENSORS

  // Keyed by sensor_id; only holds entries the user has actually edited, so an
  // unedited row always reflects the server's current value.
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [colorEdits, setColorEdits] = useState<Record<string, string>>({})
  const [showSaveSuccess, setShowSaveSuccess] = useState(false)

  // Each sensor's color as it renders right now, including this session's
  // unsaved picks - used both to preview and to find cross-row collisions.
  const effectiveColors = useMemo(
    () => sensors.map((s, index) => colorEdits[s.sensor_id] ?? effectiveSensorColor(s.color, index)),
    [sensors, colorEdits],
  )

  // Edits that are actually worth sending: only the fields that changed, with
  // the other field carried forward as-is. Submitted together in one request
  // so a swap (A takes B's old name/color and vice versa) round-trips as a
  // single transaction.
  const pendingUpdates: SensorName[] = sensors
    .map((s) => {
      const nameEdit = edits[s.sensor_id]
      let finalName = s.sensor_name
      let nameChanged = false
      if (nameEdit !== undefined) {
        const trimmed = nameEdit.trim()
        if (trimmed !== '' && trimmed !== (s.sensor_name ?? '')) {
          finalName = trimmed
          nameChanged = true
        }
      }

      const colorEdit = colorEdits[s.sensor_id]
      const colorChanged = colorEdit !== undefined && colorEdit !== s.color
      const finalColor = colorChanged ? colorEdit : s.color

      if (!nameChanged && !colorChanged) return null
      return { sensor_id: s.sensor_id, sensor_name: finalName, color: finalColor }
    })
    .filter((update): update is SensorName => update !== null)

  const saveMutation = useMutation({
    mutationFn: (updates: SensorName[]) => updateSensorNames(updates),
    onSuccess: () => {
      setEdits({})
      setColorEdits({})
      setShowSaveSuccess(true)
      queryClient.invalidateQueries({ queryKey: ['sensorNames'] })
    },
  })

  const hasEdits = Object.keys(edits).length > 0 || Object.keys(colorEdits).length > 0

  return (
    <Paper sx={{ p: 2, maxWidth: '57.8125rem', mx: 'auto' }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h5">{t('sensorNames.heading')}</Typography>
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            disabled={!hasEdits || saveMutation.isPending}
            onClick={() => {
              setEdits({})
              setColorEdits({})
            }}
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
            <TableCell>{t('sensorNames.colorColumn')}</TableCell>
            <TableCell>{t('sensorNames.nameColumn')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sensors.map((s, index) => {
            const value = edits[s.sensor_id] ?? s.sensor_name ?? ''
            const selectedColor = effectiveColors[index]
            const usedByOthers = new Set(effectiveColors.filter((_, i) => i !== index))

            return (
              <TableRow key={s.sensor_id}>
                <TableCell sx={{ fontFamily: 'monospace', fontSize: '1rem', color: selectedColor }}>
                  {s.sensor_id}
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5}>
                    {CHART_COLORS.map((color, colorIndex) => {
                      const selected = color === selectedColor
                      const disabled = !selected && usedByOthers.has(color)
                      const colorName = t(`sensorNames.colorNames.${CHART_COLOR_NAMES[colorIndex]}`)
                      return (
                        <IconButton
                          key={color}
                          size="small"
                          disabled={disabled}
                          aria-label={t('sensorNames.colorSwatchLabel', {
                            color: colorName,
                            selected: selected ? t('sensorNames.colorSelected') : '',
                            unavailable: disabled ? t('sensorNames.colorUnavailable') : '',
                          })}
                          title={colorName}
                          onClick={() =>
                            setColorEdits((prev) => ({ ...prev, [s.sensor_id]: color }))
                          }
                          sx={{
                            width: 24,
                            height: 24,
                            bgcolor: color,
                            border: selected ? '2px solid white' : '2px solid transparent',
                            '&:hover': { bgcolor: color },
                            '&.Mui-disabled': { bgcolor: color, opacity: 0.25 },
                          }}
                        />
                      )
                    })}
                  </Stack>
                </TableCell>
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

      <SaveSuccessSnackbar
        open={showSaveSuccess}
        onClose={() => setShowSaveSuccess(false)}
        message={t('sensorNames.saveSuccess')}
      />
    </Paper>
  )
}
