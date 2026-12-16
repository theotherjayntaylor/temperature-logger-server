import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AppBar,
  Box,
  CircularProgress,
  Container,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Tab,
  Tabs,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import DeviceThermostatIcon from '@mui/icons-material/DeviceThermostat'
import MenuIcon from '@mui/icons-material/Menu'
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart'
import SensorsIcon from '@mui/icons-material/Sensors'
import NotificationsIcon from '@mui/icons-material/Notifications'
import TimelineIcon from '@mui/icons-material/Timeline'
import { Link as RouterLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { GreenhouseIcon } from './components/GreenhouseIcon'

// Each page is its own chunk, fetched on first visit instead of all being
// bundled (and downloaded) together - recharts and the date pickers in
// particular are heavy, and most visits only ever need one or two pages.
const TemperaturesPage = lazy(() => import('./pages/TemperaturesPage').then((m) => ({ default: m.TemperaturesPage })))
const YearlyTrendPage = lazy(() => import('./pages/YearlyTrendPage').then((m) => ({ default: m.YearlyTrendPage })))
const SensorNamesPage = lazy(() => import('./pages/SensorNamesPage').then((m) => ({ default: m.SensorNamesPage })))
const HealthPage = lazy(() => import('./pages/HealthPage').then((m) => ({ default: m.HealthPage })))
const NotificationConfigPage = lazy(() =>
  import('./pages/NotificationConfigPage').then((m) => ({ default: m.NotificationConfigPage })),
)

// `labelKey` looks up the display label in nav.* at render time, so the tab
// order and routing stay fixed while the visible text follows the language.
const NAV_TABS = [
  { labelKey: 'nav.temperatures', path: '/temperatures', icon: <DeviceThermostatIcon fontSize="small" /> },
  { labelKey: 'nav.yearlyTrend', path: '/yearly-trend', icon: <TimelineIcon fontSize="small" /> },
  { labelKey: 'nav.sensorNames', path: '/sensors', icon: <SensorsIcon fontSize="small" /> },
  { labelKey: 'nav.health', path: '/health', icon: <MonitorHeartIcon fontSize="small" /> },
  { labelKey: 'nav.notificationConfig', path: '/notifications', icon: <NotificationsIcon fontSize="small" /> },
]

// Below this width the Tabs row doesn't comfortably fit, so navigation moves
// into a drawer behind a menu button instead of letting the tabs scroll.
const NAV_COLLAPSE_WIDTH = 1000

function NavBar() {
  const { t } = useTranslation()
  const theme = useTheme()
  const isNarrow = useMediaQuery(theme.breakpoints.down(NAV_COLLAPSE_WIDTH))
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const currentPath = NAV_TABS.some((tab) => tab.path === location.pathname)
    ? location.pathname
    : false

  const goTo = (path: string) => {
    navigate(path)
    setDrawerOpen(false)
  }

  return (
    <>
      {/* Fixed on narrow/mobile widths, where losing the header to scroll makes
          it harder to get back to navigation; static (in-flow) otherwise. The
          spacer Toolbar below reserves its height so page content isn't
          hidden underneath it. */}
      <AppBar position={isNarrow ? 'fixed' : 'static'}>
        <Toolbar sx={{ gap: 2 }}>
          {isNarrow && (
            <IconButton
              color="inherit"
              edge="start"
              aria-label={t('nav.openMenu')}
              onClick={() => setDrawerOpen(true)}
            >
              <MenuIcon />
            </IconButton>
          )}
          <Stack
            component={RouterLink}
            to="/"
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', flexShrink: 0, textDecoration: 'none' }}
          >
            <GreenhouseIcon width={24} height={24} strokeWidth={2} style={{ color: '#0feb9c' }} />
            <Typography
              variant="h6"
              sx={{ whiteSpace: 'nowrap', color: '#0feb9c', fontWeight: 700, fontSize: '24px', lineHeight: 1 }}
            >
              {t('app.title')}
            </Typography>
          </Stack>
          {!isNarrow && (
            <Tabs
              value={currentPath}
              onChange={(_, value: string) => navigate(value)}
              textColor="inherit"
              indicatorColor="secondary"
              sx={{ minWidth: 0, flex: 1 }}
            >
              {NAV_TABS.map((tab) => (
                <Tab key={tab.path} label={t(tab.labelKey)} value={tab.path} icon={tab.icon} iconPosition="start" />
              ))}
            </Tabs>
          )}
        </Toolbar>
      </AppBar>
      {isNarrow && <Toolbar />}

      <Drawer anchor="left" open={isNarrow && drawerOpen} onClose={() => setDrawerOpen(false)}>
        <List sx={{ width: 260 }}>
          {NAV_TABS.map((tab) => (
            <ListItemButton key={tab.path} selected={currentPath === tab.path} onClick={() => goTo(tab.path)}>
              <ListItemIcon>{tab.icon}</ListItemIcon>
              <ListItemText primary={t(tab.labelKey)} />
            </ListItemButton>
          ))}
        </List>
      </Drawer>
    </>
  )
}

function App() {
  return (
    <Box>
      <NavBar />
      <Container sx={{ py: 3 }}>
        <Suspense
          fallback={
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
              <CircularProgress />
            </Box>
          }
        >
          <Routes>
            <Route path="/" element={<Navigate to="/temperatures" replace />} />
            <Route path="/temperatures" element={<TemperaturesPage />} />
            <Route path="/yearly-trend" element={<YearlyTrendPage />} />
            <Route path="/sensors" element={<SensorNamesPage />} />
            <Route path="/health" element={<HealthPage />} />
            <Route path="/notifications" element={<NotificationConfigPage />} />
          </Routes>
        </Suspense>
      </Container>
    </Box>
  )
}

export default App
