import { useCallback, useEffect, useState } from 'react'
import { Navbar } from './components/Navbar'
import { Footer } from './components/Footer'
import { PageLoader } from './components/PageLoader'
import { HomePage } from './pages/HomePage'
import { DashboardPage } from './pages/DashboardPage'
import { ForecastPage } from './pages/ForecastPage'
import { AlertsPage } from './pages/AlertsPage'
import { ReordersPage } from './pages/ReordersPage'
import { SimulatorPage } from './pages/SimulatorPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { fetchInventorySummary } from './services/api'
import type { PageId } from './types/inventory'

const VALID_PAGES: PageId[] = [
  'home',
  'dashboard',
  'inventory',
  'forecast',
  'alerts',
  'reorders',
  'simulator',
]

function parsePageFromHash(): PageId {
  const cleaned = window.location.hash.replace(/^#\/?/, '').toLowerCase()
  return VALID_PAGES.includes(cleaned as PageId) ? (cleaned as PageId) : 'home'
}

export function App() {
  const [activePage, setActivePage] = useState<PageId>(() => parsePageFromHash())
  const [criticalAlertCount, setCriticalAlertCount] = useState<number | undefined>(
    undefined,
  )
  const [forecastComponentSlug, setForecastComponentSlug] = useState<string | undefined>(
    undefined,
  )
  const [dashboardComponentSlug, setDashboardComponentSlug] = useState<string | undefined>(
    undefined,
  )

  useEffect(() => {
    const onHashChange = () => setActivePage(parsePageFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  // Fetch initial critical alert badge count only when landing on a page that
  // doesn't already fetch summary/alerts (avoids duplicate cold API requests).
  useEffect(() => {
    if (activePage === 'dashboard' || activePage === 'alerts') return
    if (criticalAlertCount !== undefined) return
    const controller = new AbortController()
    fetchInventorySummary(controller.signal)
      .then((data) => {
        setCriticalAlertCount(data.criticalRisks)
      })
      .catch(() => {
        // Leave badge unset when backend is unavailable or aborted
      })
    return () => controller.abort()
  }, [activePage, criticalAlertCount])

  const handleSummaryChange = useCallback((criticalCount: number) => {
    setCriticalAlertCount(criticalCount)
  }, [])

  const handleNavigate = (page: PageId) => {
    setActivePage(page)
    window.location.hash = page === 'home' ? '' : `#/${page}`
  }

  const handleOpenForecast = useCallback((componentSlug: string) => {
    setForecastComponentSlug(componentSlug)
    setActivePage('forecast')
    window.location.hash = '#/forecast'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleViewProjection = useCallback((componentSlug: string) => {
    setDashboardComponentSlug(componentSlug)
    setActivePage('dashboard')
    window.location.hash = '#/dashboard'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleOpenAlerts = useCallback(() => {
    setActivePage('alerts')
    window.location.hash = '#/alerts'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-[#101110] text-[#F2F2ED]">
      <PageLoader />
      <Navbar
        activePage={activePage}
        onNavigate={handleNavigate}
        criticalAlertCount={criticalAlertCount}
      />

      <main className="flex-1">
        {activePage === 'home' && <HomePage onNavigate={handleNavigate} />}
        {activePage === 'dashboard' && (
          <DashboardPage
            initialComponentSlug={dashboardComponentSlug}
            onSummaryChange={handleSummaryChange}
            onOpenForecast={handleOpenForecast}
            onOpenAlerts={handleOpenAlerts}
          />
        )}
        {activePage === 'forecast' && (
          <ForecastPage
            initialComponentSlug={forecastComponentSlug}
            onSelectComponentSlug={setForecastComponentSlug}
          />
        )}
        {activePage === 'alerts' && (
          <AlertsPage
            onViewProjection={handleViewProjection}
            onCriticalCountChange={handleSummaryChange}
          />
        )}
        {activePage === 'reorders' && <ReordersPage />}
        {activePage === 'simulator' && <SimulatorPage />}
        {activePage === 'inventory' && (
          <PlaceholderPage page={activePage} onNavigate={handleNavigate} />
        )}
      </main>

      <Footer onNavigate={handleNavigate} />
    </div>
  )
}

export default App
