import { useEffect } from 'react'
import { navigate } from '../lib/router'
import { dismissRun, dismissToast, useRuns, type Run } from '../lib/runs'
import { taskTitle } from '../lib/tasks'

const DONE_TOAST_MS = 12_000

function Toast({ run }: { run: Run }) {
  // A finished run stays listed on the Cases page; only its toast times out. Errors stay until closed.
  useEffect(() => {
    if (run.phase !== 'done') return
    const t = setTimeout(() => dismissToast(run.id), DONE_TOAST_MS)
    return () => clearTimeout(t)
  }, [run.id, run.phase])

  return (
    <div className={run.phase === 'done' ? 'toast' : 'toast toast-error'} role="status">
      <div className="toast-body">
        <strong>{run.phase === 'done' ? 'Segmentation ready' : 'Segmentation failed'}</strong>
        <span className="muted">
          {run.fileName} · {taskTitle(run.task)}
        </span>
        {run.phase === 'error' && <span className="danger">{run.error}</span>}
      </div>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        {run.phase === 'done' && run.jobId && (
          <button
            className="btn-primary btn-sm"
            onClick={() => {
              dismissRun(run.id)
              navigate(`/viewer/${run.jobId}`)
            }}
          >
            Open
          </button>
        )}
        <button className="btn-sm btn-ghost icon-btn" onClick={() => dismissToast(run.id)} aria-label="Close">
          ✕
        </button>
      </div>
    </div>
  )
}

/** Announces finished and failed runs on every page except Cases and the run's own page, which show them inline. */
export default function Toasts({ hidden, skipRunId }: { hidden: boolean; skipRunId?: string }) {
  const runs = useRuns().filter((r) => r.toast && r.id !== skipRunId)
  if (hidden || runs.length === 0) return null
  return (
    <div className="toasts no-print">
      {runs.map((r) => (
        <Toast key={r.id} run={r} />
      ))}
    </div>
  )
}
