import { useState } from 'react'
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  Grid,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import {
  fetchNotificationConfig,
  saveNotificationConfig,
  testNotificationConfig,
  type NotificationConfigUpdate,
} from '../api'
import { SaveSuccessSnackbar } from '../components/SaveSuccessSnackbar'
import { BATTERY_LOW_MILLIVOLTS, SIGNAL_WEAK_DBM } from '../theme'

interface FormState {
  inactivity_hours: string
  smtp_server: string
  smtp_port: string
  smtp_user: string
  recipient_email: string
  smtp_password: string
}

interface ToggleState {
  reset_alerts_enabled: boolean
  inactivity_alerts_enabled: boolean
  recovery_alerts_enabled: boolean
  low_battery_alerts_enabled: boolean
  weak_signal_alerts_enabled: boolean
}

const EMPTY_EDITS: Partial<FormState> = {}
const EMPTY_TOGGLE_EDITS: Partial<ToggleState> = {}

export function NotificationConfigPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const configQuery = useQuery({
    queryKey: ['notificationConfig'],
    queryFn: fetchNotificationConfig,
  })
  const config = configQuery.data

  // Overlays the user's in-progress edits on top of the server's current
  // values, same pattern as the Sensor Config page - an unedited field
  // always reflects the latest fetched/saved value.
  const [edits, setEdits] = useState<Partial<FormState>>(EMPTY_EDITS)
  const [toggleEdits, setToggleEdits] = useState<Partial<ToggleState>>(EMPTY_TOGGLE_EDITS)

  const resetAlertsEnabled = toggleEdits.reset_alerts_enabled ?? (config?.reset_alerts_enabled ?? true)
  const inactivityAlertsEnabled =
    toggleEdits.inactivity_alerts_enabled ?? (config?.inactivity_alerts_enabled ?? true)
  const recoveryAlertsEnabled =
    toggleEdits.recovery_alerts_enabled ?? (config?.recovery_alerts_enabled ?? true)
  const lowBatteryAlertsEnabled =
    toggleEdits.low_battery_alerts_enabled ?? (config?.low_battery_alerts_enabled ?? true)
  const weakSignalAlertsEnabled =
    toggleEdits.weak_signal_alerts_enabled ?? (config?.weak_signal_alerts_enabled ?? true)

  const inactivityHours = edits.inactivity_hours ?? (config ? String(config.inactivity_hours) : '')
  const smtpServer = edits.smtp_server ?? (config?.smtp_server ?? '')
  const smtpPort = edits.smtp_port ?? (config?.smtp_port != null ? String(config.smtp_port) : '')
  const smtpUser = edits.smtp_user ?? (config?.smtp_user ?? '')
  const recipientEmail = edits.recipient_email ?? (config?.recipient_email ?? '')
  // The real password never arrives from the server, so this always starts blank.
  const smtpPassword = edits.smtp_password ?? ''

  const setField = (field: keyof FormState) => (value: string) =>
    setEdits((prev) => ({ ...prev, [field]: value }))

  const hasRequiredFields =
    smtpServer.trim() !== '' &&
    smtpPort.trim() !== '' &&
    smtpUser.trim() !== '' &&
    recipientEmail.trim() !== '' &&
    inactivityHours.trim() !== ''
  const hasPassword = smtpPassword.trim() !== '' || (config?.password_set ?? false)
  const canSubmit = hasRequiredFields && hasPassword

  const buildPayload = (): NotificationConfigUpdate => ({
    inactivity_hours: Number(inactivityHours),
    smtp_server: smtpServer,
    smtp_port: Number(smtpPort),
    smtp_user: smtpUser,
    recipient_email: recipientEmail,
    reset_alerts_enabled: resetAlertsEnabled,
    inactivity_alerts_enabled: inactivityAlertsEnabled,
    recovery_alerts_enabled: recoveryAlertsEnabled,
    low_battery_alerts_enabled: lowBatteryAlertsEnabled,
    weak_signal_alerts_enabled: weakSignalAlertsEnabled,
    ...(smtpPassword.trim() !== '' ? { smtp_password: smtpPassword } : {}),
  })

  const [modalOpen, setModalOpen] = useState(false)
  const [showSaveSuccess, setShowSaveSuccess] = useState(false)

  const testMutation = useMutation({
    mutationFn: () => testNotificationConfig(buildPayload()),
  })

  const saveMutation = useMutation({
    mutationFn: () => saveNotificationConfig(buildPayload()),
    onSuccess: () => {
      setEdits(EMPTY_EDITS)
      setToggleEdits(EMPTY_TOGGLE_EDITS)
      setModalOpen(false)
      setShowSaveSuccess(true)
      queryClient.invalidateQueries({ queryKey: ['notificationConfig'] })
    },
  })

  const openModal = () => {
    testMutation.reset()
    setModalOpen(true)
  }

  return (
    <Paper sx={{ p: 2, maxWidth: '40rem', mx: 'auto' }}>
      <Typography variant="h5" sx={{ mb: 1 }}>
        {t('notificationConfig.heading')}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {t('notificationConfig.intro')}
      </Typography>

      <Stack direction="row" spacing={3} useFlexGap sx={{ mb: 2, flexWrap: 'wrap' }}>
        <FormControlLabel
          control={
            <Switch
              checked={resetAlertsEnabled}
              onChange={(e) => setToggleEdits((prev) => ({ ...prev, reset_alerts_enabled: e.target.checked }))}
            />
          }
          label={t('notificationConfig.resetAlertsLabel')}
        />
        <FormControlLabel
          control={
            <Switch
              checked={inactivityAlertsEnabled}
              onChange={(e) =>
                setToggleEdits((prev) => ({ ...prev, inactivity_alerts_enabled: e.target.checked }))
              }
            />
          }
          label={t('notificationConfig.inactivityAlertsLabel')}
        />
        <FormControlLabel
          control={
            <Switch
              checked={recoveryAlertsEnabled}
              onChange={(e) =>
                setToggleEdits((prev) => ({ ...prev, recovery_alerts_enabled: e.target.checked }))
              }
            />
          }
          label={t('notificationConfig.recoveryAlertsLabel')}
        />
        <FormControlLabel
          control={
            <Switch
              checked={lowBatteryAlertsEnabled}
              onChange={(e) =>
                setToggleEdits((prev) => ({ ...prev, low_battery_alerts_enabled: e.target.checked }))
              }
            />
          }
          label={t('notificationConfig.lowBatteryAlertsLabel', { value: BATTERY_LOW_MILLIVOLTS })}
        />
        <FormControlLabel
          control={
            <Switch
              checked={weakSignalAlertsEnabled}
              onChange={(e) =>
                setToggleEdits((prev) => ({ ...prev, weak_signal_alerts_enabled: e.target.checked }))
              }
            />
          }
          label={t('notificationConfig.weakSignalAlertsLabel', { value: SIGNAL_WEAK_DBM })}
        />
      </Stack>

      {configQuery.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {t('notificationConfig.loadError')}
        </Alert>
      )}
      {config && !config.password_decryptable && config.password_set && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {t('notificationConfig.keyWarning')}
        </Alert>
      )}
      {config?.last_send_error && config.last_send_error_at && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {t('notificationConfig.lastSendError', {
            time: format(new Date(config.last_send_error_at), 'PPpp'),
            error: config.last_send_error,
          })}
        </Alert>
      )}
      {saveMutation.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {t('notificationConfig.saveError')}
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid size={12}>
          <TextField
            fullWidth
            type="number"
            label={t('notificationConfig.inactivityHoursLabel')}
            helperText={t('notificationConfig.inactivityHoursHelp')}
            value={inactivityHours}
            onChange={(e) => setField('inactivity_hours')(e.target.value)}
          />
        </Grid>
        <Grid size={8}>
          <TextField
            fullWidth
            label={t('notificationConfig.smtpServerLabel')}
            value={smtpServer}
            onChange={(e) => setField('smtp_server')(e.target.value)}
          />
        </Grid>
        <Grid size={4}>
          <TextField
            fullWidth
            type="number"
            label={t('notificationConfig.smtpPortLabel')}
            value={smtpPort}
            onChange={(e) => setField('smtp_port')(e.target.value)}
          />
        </Grid>
        <Grid size={12}>
          <TextField
            fullWidth
            label={t('notificationConfig.smtpUserLabel')}
            value={smtpUser}
            onChange={(e) => setField('smtp_user')(e.target.value)}
          />
        </Grid>
        <Grid size={12}>
          <TextField
            fullWidth
            type="password"
            label={t('notificationConfig.smtpPasswordLabel')}
            placeholder={t('notificationConfig.smtpPasswordPlaceholder')}
            value={smtpPassword}
            onChange={(e) => setField('smtp_password')(e.target.value)}
          />
        </Grid>
        <Grid size={12}>
          <TextField
            fullWidth
            label={t('notificationConfig.recipientEmailLabel')}
            value={recipientEmail}
            onChange={(e) => setField('recipient_email')(e.target.value)}
          />
        </Grid>
      </Grid>

      <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 2 }}>
        <Button variant="contained" disabled={!canSubmit} onClick={openModal}>
          {t('notificationConfig.save')}
        </Button>
      </Stack>

      <Dialog open={modalOpen} onClose={() => setModalOpen(false)}>
        <DialogTitle>{t('notificationConfig.dialogTitle')}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>{t('notificationConfig.dialogBody')}</DialogContentText>

          {testMutation.isSuccess && (
            <Alert severity="success" sx={{ mb: 2 }}>
              {t('notificationConfig.testSuccess')}
            </Alert>
          )}
          {testMutation.isError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {(testMutation.error as Error).message}
            </Alert>
          )}
          {saveMutation.isError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {(saveMutation.error as Error).message}
            </Alert>
          )}

          <Button
            variant="outlined"
            disabled={testMutation.isPending}
            onClick={() => testMutation.mutate()}
          >
            {testMutation.isPending ? t('notificationConfig.testSending') : t('notificationConfig.sendTestEmail')}
          </Button>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setModalOpen(false)}>{t('notificationConfig.cancel')}</Button>
          <Button
            variant="contained"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            {t('notificationConfig.confirmSave')}
          </Button>
        </DialogActions>
      </Dialog>

      <SaveSuccessSnackbar
        open={showSaveSuccess}
        onClose={() => setShowSaveSuccess(false)}
        message={t('notificationConfig.saveSuccess')}
      />
    </Paper>
  )
}
