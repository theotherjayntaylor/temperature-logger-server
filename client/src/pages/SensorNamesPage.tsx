import { useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { fetchSensorNames, updateSensorNames, type SensorName, type SensorNameUpdate } from '../api'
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
  // A superseded sensor (is_current: false) is replaced, not edited - it
  // keeps resolving a name/color for the charts, but has nothing more to
  // configure here, so it never appears in this list at all.
  const sensors = useMemo(
    () => (sensorNamesQuery.data ?? EMPTY_SENSORS).filter((s) => s.is_current),
    [sensorNamesQuery.data],
  )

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
  const pendingUpdates: SensorNameUpdate[] = sensors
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
    .filter((update): update is SensorNameUpdate => update !== null)

  const saveMutation = useMutation({
    mutationFn: (updates: SensorNameUpdate[]) => updateSensorNames(updates),
    onSuccess: () => {
      setEdits({})
      setColorEdits({})
      setShowSaveSuccess(true)
      queryClient.invalidateQueries({ queryKey: ['sensorNames'] })
    },
  })

  const hasEdits = Object.keys(edits).length > 0 || Object.keys(colorEdits).length > 0

  const renderColorSwatches = (sensorId: string, selectedColor: string, index: number) => {
    const usedByOthers = new Set(effectiveColors.filter((_, i) => i !== index))
    return CHART_COLORS.map((color, colorIndex) => {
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
          onClick={() => setColorEdits((prev) => ({ ...prev, [sensorId]: color }))}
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
    })
  }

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

      <Stack spacing={1.5}>
        {sensors.map((s, index) => {
          const value = edits[s.sensor_id] ?? s.sensor_name ?? ''
          const selectedColor = effectiveColors[index]

          return (
            <Paper key={s.sensor_id} variant="outlined" sx={{ p: 1.5 }}>
              {/* Each field has its own minWidth and wraps onto a new line, in
                  this DOM order, once the row runs out of room - no fixed
                  breakpoint, so it degrades smoothly at any viewport width. */}
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
                <Box sx={{ minWidth: '11rem', flexShrink: 0 }}>
                  <Typography variant="caption" color="text.secondary" component="div">
                    {t('sensorNames.sensorIdColumn')}
                  </Typography>
                  <Typography sx={{ fontFamily: 'monospace', fontSize: '1rem', color: selectedColor }}>
                    {s.sensor_id}
                  </Typography>
                </Box>

                <Box sx={{ minWidth: '14rem', flexGrow: 1 }}>
                  <TextField
                    size="small"
                    fullWidth
                    label={t('sensorNames.nameColumn')}
                    value={value}
                    placeholder={t('sensorNames.unnamedPlaceholder')}
                    slotProps={{ htmlInput: { maxLength: SENSOR_NAME_MAX_LENGTH } }}
                    onChange={(e) =>
                      setEdits((prev) => ({ ...prev, [s.sensor_id]: e.target.value }))
                    }
                  />
                </Box>

                <Box sx={{ minWidth: '9rem' }}>
                  <Typography variant="caption" color="text.secondary" component="div">
                    {t('sensorNames.colorColumn')}
                  </Typography>
                  <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                    {renderColorSwatches(s.sensor_id, selectedColor, index)}
                  </Stack>
                </Box>
              </Box>
            </Paper>
          )
        })}
      </Stack>

      <SaveSuccessSnackbar
        open={showSaveSuccess}
        onClose={() => setShowSaveSuccess(false)}
        message={t('sensorNames.saveSuccess')}
      />
    </Paper>
  )
}
