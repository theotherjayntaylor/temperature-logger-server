import { Alert, Snackbar } from '@mui/material'

interface SaveSuccessSnackbarProps {
  open: boolean
  onClose: () => void
  message: string
}

export function SaveSuccessSnackbar({ open, onClose, message }: SaveSuccessSnackbarProps) {
  return (
    <Snackbar
      open={open}
      autoHideDuration={4000}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert onClose={onClose} severity="success" variant="filled" sx={{ width: '100%' }}>
        {message}
      </Alert>
    </Snackbar>
  )
}
