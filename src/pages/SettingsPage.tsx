import { useEffect, useState, type FormEvent } from 'react'
import { getTasks } from '../lib/api'
import { clearJobs, listJobs } from '../lib/db'
import { fmtBytes } from '../lib/format'
import { loadSettings, saveSettings } from '../lib/settings'

export default function SettingsPage() {
  const [form, setForm] = useState(loadSettings)
  const [test, setTest] = useState<{ ok: boolean; msg: string } | null>(null)
  const [testing, setTesting] = useState(false)
  const [usage, setUsage] = useState<{ jobs: number; bytes: number } | null>(null)

  const refreshUsage = async () => {
    const jobs = await listJobs()
    setUsage({ jobs: jobs.length, bytes: jobs.reduce((s, j) => s + (j.ct?.size ?? 0) + j.mask.size, 0) })
  }
  useEffect(() => {
    refreshUsage()
  }, [])

  async function save(e: FormEvent) {
    e.preventDefault()
    saveSettings(form)
    setForm(loadSettings())
    setTesting(true)
    setTest(null)
    try {
      const t = await getTasks()
      setTest({ ok: true, msg: `Connected · tasks: ${Object.keys(t.tasks).join(', ')} (default ${t.default})` })
    } catch (err) {
      setTest({ ok: false, msg: (err as Error).message })
    } finally {
      setTesting(false)
    }
  }

  const insecure = form.apiBase.startsWith('http://') && window.location.protocol === 'https:'

  return (
    <div className="stack" style={{ maxWidth: 680 }}>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Connection details are stored only in this browser.</p>
        </div>
      </div>

      <form className="card stack" onSubmit={save}>
        <h3>API connection</h3>
        <label className="field">
          API address
          <input
            type="text"
            className="mono"
            placeholder="Empty = this site (dev proxy)"
            value={form.apiBase}
            onChange={(e) => setForm({ ...form, apiBase: e.target.value })}
          />
        </label>
        <label className="field">
          API key
          <input
            type="password"
            className="mono"
            placeholder="terraform output -raw api_key"
            value={form.apiKey}
            onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
            autoComplete="off"
          />
        </label>
        {insecure && (
          <div className="notice error">
            This page is served over HTTPS but the API address is HTTP, so the browser will block the requests. Enable HTTPS on the gateway, or use the dev proxy.
          </div>
        )}
        <div className="row">
          <button className="btn-primary" type="submit" disabled={testing}>
            {testing ? 'Testing…' : 'Save and test'}
          </button>
        </div>
        {test && <div className={test.ok ? 'notice' : 'notice error'}>{test.msg}</div>}
        <div className="faint" style={{ fontSize: 12 }}>
          The API key is stored in plain text in browser localStorage, which is only suitable for demos or personal use. A production deployment should use user sign-in instead (e.g. IAP or OIDC).
        </div>
      </form>

      <div className="card stack">
        <h3>Local data</h3>
        <div className="row">
          <span className="mono">
            {usage ? `${usage.jobs} job${usage.jobs === 1 ? '' : 's'} · ${fmtBytes(usage.bytes)}` : '—'}
          </span>
          <span className="spacer" />
          <button
            className="btn-sm btn-danger"
            disabled={!usage?.jobs}
            onClick={async () => {
              if (!confirm('Delete all history saved in this browser (CTs and segmentations)?')) return
              await clearJobs()
              refreshUsage()
            }}
          >
            Clear history
          </button>
        </div>
      </div>
    </div>
  )
}
