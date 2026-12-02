// Minimal hash router: #/ (landing), #/upload, #/run/<runId>, #/viewer/<jobId>, #/report/<jobId>, #/history, #/settings

import { useEffect, useState } from 'react'

export type Route =
  | { page: 'home' }
  | { page: 'upload' }
  | { page: 'run'; runId: string }
  | { page: 'viewer'; jobId: string }
  | { page: 'report'; jobId: string }
  | { page: 'history' }
  | { page: 'settings' }

export function parseHash(hash: string): Route {
  const [page, id] = hash.replace(/^#\/?/, '').split('/')
  if (page === 'run' && id) return { page, runId: decodeURIComponent(id) }
  if ((page === 'viewer' || page === 'report') && id) return { page, jobId: decodeURIComponent(id) }
  if (page === 'upload' || page === 'history' || page === 'settings') return { page }
  return { page: 'home' }
}

export const navigate = (path: string) => {
  window.location.hash = path
}

/** Like navigate, but Back skips the page being left (used when that page stops existing, e.g. a closed run). */
export const replaceRoute = (path: string) => {
  window.location.replace(`#${path}`)
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash))
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
