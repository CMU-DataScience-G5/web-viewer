// Minimal hash router: #/ (landing), #/upload, #/viewer/<jobId>, #/report/<jobId>, #/history, #/settings

import { useEffect, useState } from 'react'

export type Route =
  | { page: 'home' }
  | { page: 'upload' }
  | { page: 'viewer'; jobId: string }
  | { page: 'report'; jobId: string }
  | { page: 'history' }
  | { page: 'settings' }

export function parseHash(hash: string): Route {
  const [page, id] = hash.replace(/^#\/?/, '').split('/')
  if ((page === 'viewer' || page === 'report') && id) return { page, jobId: decodeURIComponent(id) }
  if (page === 'upload' || page === 'history' || page === 'settings') return { page }
  return { page: 'home' }
}

export const navigate = (path: string) => {
  window.location.hash = path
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
