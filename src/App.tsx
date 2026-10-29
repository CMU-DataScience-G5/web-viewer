import ErrorBoundary from './components/ErrorBoundary'
import { useRoute } from './lib/router'
import UploadPage from './pages/UploadPage'
import ViewerPage from './pages/ViewerPage'
import ReportPage from './pages/ReportPage'
import HistoryPage from './pages/HistoryPage'
import SettingsPage from './pages/SettingsPage'

const NAV = [
  { href: '#/upload', page: 'upload', label: 'Upload' },
  { href: '#/history', page: 'history', label: 'History' },
  { href: '#/settings', page: 'settings', label: 'Settings' },
] as const

export default function App() {
  const route = useRoute()
  const active = route.page === 'viewer' || route.page === 'report' ? 'history' : route.page

  return (
    <div className="app">
      <header className="topbar no-print">
        <a className="brand" href="#/upload">
          <span className="brand-mark" aria-hidden>◐</span>
          CT Segmentation
        </a>
        <nav className="nav">
          {NAV.map((n) => (
            <a key={n.page} href={n.href} className={active === n.page ? 'nav-link active' : 'nav-link'}>
              {n.label}
            </a>
          ))}
        </nav>
        <span className="topbar-note">Research use only · Not for diagnosis</span>
      </header>
      <main className={route.page === 'viewer' ? 'main main-full' : 'main'}>
        <ErrorBoundary key={window.location.hash}>
          {route.page === 'upload' && <UploadPage />}
          {route.page === 'viewer' && <ViewerPage key={route.jobId} jobId={route.jobId} />}
          {route.page === 'report' && <ReportPage key={route.jobId} jobId={route.jobId} />}
          {route.page === 'history' && <HistoryPage />}
          {route.page === 'settings' && <SettingsPage />}
        </ErrorBoundary>
      </main>
    </div>
  )
}
