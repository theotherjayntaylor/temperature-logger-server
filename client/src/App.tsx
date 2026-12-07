import { AppBar, Box, Container, Tab, Tabs, Toolbar, Typography } from '@mui/material'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { TemperaturesPage } from './pages/TemperaturesPage'
import { YearlyTrendPage } from './pages/YearlyTrendPage'
import { SensorNamesPage } from './pages/SensorNamesPage'
import { ResetsPage } from './pages/ResetsPage'

const NAV_TABS = [
  { label: 'Temperatures', path: '/temperatures' },
  { label: 'Yearly Trend', path: '/yearly-trend' },
  { label: 'Sensor Names', path: '/sensors' },
  { label: 'Reset History', path: '/resets' },
]

function NavBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const currentPath = NAV_TABS.some((tab) => tab.path === location.pathname)
    ? location.pathname
    : false

  return (
    <AppBar position="static">
      <Toolbar>
        <Typography variant="h6" sx={{ mr: 4 }}>
          Greenhouse Logger
        </Typography>
        <Tabs
          value={currentPath}
          onChange={(_, value: string) => navigate(value)}
          textColor="inherit"
          indicatorColor="secondary"
        >
          {NAV_TABS.map((tab) => (
            <Tab key={tab.path} label={tab.label} value={tab.path} />
          ))}
        </Tabs>
      </Toolbar>
    </AppBar>
  )
}

function App() {
  return (
    <Box>
      <NavBar />
      <Container sx={{ py: 3 }}>
        <Routes>
          <Route path="/" element={<Navigate to="/temperatures" replace />} />
          <Route path="/temperatures" element={<TemperaturesPage />} />
          <Route path="/yearly-trend" element={<YearlyTrendPage />} />
          <Route path="/sensors" element={<SensorNamesPage />} />
          <Route path="/resets" element={<ResetsPage />} />
        </Routes>
      </Container>
    </Box>
  )
}

export default App
