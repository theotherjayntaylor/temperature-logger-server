import { createTheme } from '@mui/material/styles'
import type { Localization } from '@mui/material/locale'
// Side-effect import: augments MUI's Components<Theme> type with the date
// pickers' own component keys (e.g. MuiPickersOutlinedInput) used below.
import '@mui/x-date-pickers/themeAugmentation'

// Fixed-order categorical palette (dark-surface steps) for multi-series
// charts. Assign by each sensor's stable position in the full sensor list
// (never by position in a filtered subset) so a series keeps its color as
// filters change.
export const CHART_COLORS = [
  '#338ced', // blue
  '#e76624', // orange
  '#00a888', // aqua
  '#d28e05', // yellow
  '#e24d8b', // magenta
  '#0aac23', // green
  '#9887ef', // violet
  '#eb6263', // red
]

// i18n key (sensorNames.colorNames.*) for each CHART_COLORS entry, same order.
export const CHART_COLOR_NAMES = ['blue', 'orange', 'aqua', 'yellow', 'magenta', 'green', 'violet', 'red']

// A sensor's color as it actually renders on a chart: its own explicit
// choice if it has one, otherwise the same position-based default used
// everywhere a sensor hasn't been given a color yet.
export function effectiveSensorColor(color: string | null, positionIndex: number): string {
  return color ?? CHART_COLORS[positionIndex % CHART_COLORS.length]
}

// Blue/red diverging pair for the weekly low/high trend - reads as a natural
// cold/hot opposite, independent of the categorical series palette above.
export const DIVERGING_COLORS = { low: '#338ced', high: '#eb6263' }

// The 0°C reference line on the temperature charts - an icy cyan, dashed, so
// it reads as a fixed threshold to check against rather than another series.
export const FREEZING_LINE_COLOR = '#64d8ff'

// Health-page thresholds worth a reference line: a resting voltage below this
// means the 18650 Li-ion needs charging soon, and Wi-Fi signal below this
// starts seeing retries and failed uploads.
export const BATTERY_LOW_MILLIVOLTS = 3300
export const SIGNAL_WEAK_DBM = -75

// Fixed status palette - same hex in light or dark, only the surface changes.
export const STATUS_COLORS = {
  good: '#0aac23',
  warning: '#fbb315',
  serious: '#f18a59',
  critical: '#dc3c3d',
}

// Chart chrome (axes, gridlines, tooltip) tuned for this app's dark, blue-grey surface.
export const CHART_SURFACE_COLOR = '#1b232c'
export const CHART_GRID_COLOR = '#2a333c'
export const CHART_TEXT_COLOR = '#9aa7b2'
export const CHART_BORDER_COLOR = 'rgba(255,255,255,0.10)'

// Lighter than the card surface, so a text field/select/date picker reads as
// an input rather than blending into the card behind it.
export const INPUT_BACKGROUND_COLOR = '#303a4b'

// Takes the MUI "core" locale (e.g. @mui/material/locale's enUS/frFR/...) so
// built-in component text - table pagination, autocomplete, etc. - follows
// the app's current language. See muiLocale.ts for how that locale is picked.
export function createAppTheme(coreLocale: Localization) {
  return createTheme(
    {
      palette: {
        mode: 'dark',
        primary: { main: '#338ced' },
        secondary: { main: '#78909c' },
        background: {
          default: '#10151c',
          paper: CHART_SURFACE_COLOR,
        },
        text: {
          primary: '#e8edf2',
          secondary: CHART_TEXT_COLOR,
        },
      },
      typography: {
        fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        h5: { fontWeight: 600 },
        h6: { fontWeight: 600 },
      },
      shape: {
        borderRadius: 10,
      },
      components: {
        MuiAppBar: {
          styleOverrides: {
            root: {
              backgroundColor: '#161e27',
            },
          },
        },
        MuiPaper: {
          defaultProps: {
            elevation: 0,
          },
          styleOverrides: {
            root: {
              backgroundImage: 'none',
              border: `1px solid ${CHART_BORDER_COLOR}`,
            },
          },
        },
        // Keeps every field's label floated above it at all times, rather
        // than collapsing into the field (indistinguishable from placeholder
        // text) when empty and unfocused.
        MuiInputLabel: {
          defaultProps: {
            shrink: true,
          },
        },
        MuiTableCell: {
          styleOverrides: {
            head: {
              fontWeight: 600,
              color: CHART_TEXT_COLOR,
            },
          },
        },
        MuiOutlinedInput: {
          defaultProps: {
            // Without this, the border's notch (the gap cut for the label)
            // only appears once a field is focused or has a value - so an
            // always-empty field like a password input, whose label is
            // forced to float via MuiInputLabel above, shows a continuous
            // border running behind that label instead of a cutout.
            notched: true,
          },
          styleOverrides: {
            root: {
              backgroundColor: INPUT_BACKGROUND_COLOR,
            },
          },
        },
        // The date/time pickers render their own input (not MuiOutlinedInput),
        // so it needs the same background set separately.
        MuiPickersOutlinedInput: {
          styleOverrides: {
            root: {
              backgroundColor: INPUT_BACKGROUND_COLOR,
            },
          },
        },
      },
    },
    coreLocale,
  )
}
