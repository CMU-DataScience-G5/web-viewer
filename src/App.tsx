import { lazy, Suspense, useEffect } from 'react'
import ErrorBoundary from './components/ErrorBoundary'
import Logo, { BRAND, Wordmark } from './components/Logo'
import Toasts from './components/Toasts'
import { fmtDuration } from './lib/format'
import { useRoute } from './lib/router'
import { activeRuns, useRuns, useTick } from './lib/runs'
import HistoryPage from './pages/HistoryPage'
import LandingPage from './pages/LandingPage'
import ReportPage from './pages/ReportPage'
import SettingsPage from './pages/SettingsPage'
import UploadPage from './pages/UploadPage'

// NiiVue is most of the bundle; load it only when a scan is opened, so the landing page stays light.
const ViewerPage = lazy(() => import('./pages/ViewerPage'))
const RunPage = lazy(() => import('./pages/RunPage'))

const viewerFallback = <div className="empty" style={{ width: '100%' }}>Loading viewer…</div>

const NAV = [
  { href: '#/upload', page: 'upload', label: 'New scan' },
  { href: '#/history', page: 'history', label: 'Cases' },
  { href: '#/settings', page: 'settings', label: 'Settings' },
] as const

/** Shown in the top bar on every page while a segmentation is running. */
function RunPill() {
  const active = activeRuns(useRuns())
  useTick(active.length > 0, 1000)
  if (active.length === 0) return null
  const oldest = active[active.length - 1]
  return (
    <a className="run-pill" href="#/history" title="Segmentation in progress. Open Cases to follow it.">
      <span className="spinner" aria-hidden />
      {active.length === 1 ? 'Segmenting' : `${active.length} running`}
      <span className="mono">{fmtDuration((Date.now() - oldest.startedAt) / 1000)}</span>
    </a>
  )
}

export default function App() {
  const route = useRoute()
  const active = route.page === 'viewer' || route.page === 'report' || route.page === 'run' ? 'history' : route.page
  const running = activeRuns(useRuns()).length

  useEffect(() => {
    document.title = running ? `(${running}) Segmenting… · ${BRAND}` : `${BRAND} · Chest CT segmentation`
  }, [running])

  const mainClass = route.page === 'viewer' || route.page === 'run' ? 'main main-full' : route.page === 'home' ? 'main main-bleed' : 'main'

  return (
    <div className={route.page === 'home' ? 'app app-home' : 'app'}>
      <header className="topbar no-print">
        <a className="brand" href="#/" aria-label={BRAND}>
          <Logo />
          <Wordmark />
        </a>
        <nav className="nav">
          {NAV.map((n) => (
            <a key={n.page} href={n.href} className={active === n.page ? 'nav-link active' : 'nav-link'}>
              {n.label}
            </a>
          ))}
        </nav>
        <span className="spacer" />
        <RunPill />
        <span className="topbar-note">Research use only</span>
      </header>
      <main className={mainClass}>
        <ErrorBoundary key={window.location.hash}>
          {route.page === 'home' && <LandingPage />}
          {route.page === 'upload' && <UploadPage />}
          {route.page === 'viewer' && (
            <Suspense fallback={viewerFallback}>
              <ViewerPage key={route.jobId} jobId={route.jobId} />
            </Suspense>
          )}
          {route.page === 'run' && (
            <Suspense fallback={viewerFallback}>
              <RunPage key={route.runId} runId={route.runId} />
            </Suspense>
          )}
          {route.page === 'report' && <ReportPage key={route.jobId} jobId={route.jobId} />}
          {route.page === 'history' && <HistoryPage />}
          {route.page === 'settings' && <SettingsPage />}
        </ErrorBoundary>
      </main>
      <Toasts hidden={route.page === 'history'} skipRunId={route.page === 'run' ? route.runId : undefined} />
    </div>
  )
}
