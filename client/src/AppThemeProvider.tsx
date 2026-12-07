import { useMemo, type ReactNode } from 'react'
import { ThemeProvider } from '@mui/material/styles'
import { LocalizationProvider } from '@mui/x-date-pickers'
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns'
import { useTranslation } from 'react-i18next'
import { DEFAULT_MUI_LOCALE, MUI_LOCALES } from './muiLocale'
import { createAppTheme } from './theme'

// Builds the MUI theme and date-picker locale for the current i18next
// language (falling back to English for a language with no MUI_LOCALES
// entry yet), so adding a language there also localizes MUI's own built-in
// text - table pagination, autocomplete, calendar navigation, etc. - with no
// other code changes.
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation()
  const muiLocale = MUI_LOCALES[i18n.language] ?? DEFAULT_MUI_LOCALE

  const theme = useMemo(() => createAppTheme(muiLocale.core), [muiLocale])

  return (
    <ThemeProvider theme={theme}>
      <LocalizationProvider
        dateAdapter={AdapterDateFns}
        adapterLocale={muiLocale.dateFns}
        localeText={muiLocale.pickers.components.MuiLocalizationProvider.defaultProps.localeText}
      >
        {children}
      </LocalizationProvider>
    </ThemeProvider>
  )
}
