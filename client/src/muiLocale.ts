import type { Localization } from '@mui/material/locale'
import { enUS as coreEnUS } from '@mui/material/locale'
import { enUS as pickersEnUS } from '@mui/x-date-pickers/locales'
import type { Locale } from 'date-fns'
import { enUS as dateFnsEnUS } from 'date-fns/locale'

export interface MuiLocaleBundle {
  // @mui/material's own component text (table pagination, autocomplete, ...).
  core: Localization
  // @mui/x-date-pickers' text (calendar navigation, clear/today buttons, ...).
  pickers: typeof pickersEnUS
  // Used by the date pickers (and available to date-fns `format()` calls) so
  // month/day names and date ordering match the chosen language too.
  dateFns: Locale
}

// Keyed by i18next language code (see src/i18n.ts). Adding a language's MUI
// chrome text is just adding an entry here with that locale's equivalents
// from @mui/material/locale, @mui/x-date-pickers/locales and
// date-fns/locale - AppThemeProvider picks it up automatically.
export const MUI_LOCALES: Record<string, MuiLocaleBundle> = {
  en: { core: coreEnUS, pickers: pickersEnUS, dateFns: dateFnsEnUS },
}

export const DEFAULT_MUI_LOCALE = MUI_LOCALES.en
