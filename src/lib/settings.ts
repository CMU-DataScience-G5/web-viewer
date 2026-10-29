// Connection settings, kept in the browser (localStorage).
// The API key is entered by the user and never bundled into the build.

export type Settings = { apiBase: string; apiKey: string }

const KEY = 'ctseg.settings'

export function loadSettings(): Settings {
  const defaults: Settings = { apiBase: import.meta.env.VITE_API_BASE ?? '', apiKey: '' }
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults
  } catch {
    return defaults
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ apiBase: s.apiBase.trim().replace(/\/+$/, ''), apiKey: s.apiKey.trim() }))
  } catch {
    // storage unavailable (private mode): settings last for this page only
  }
}
