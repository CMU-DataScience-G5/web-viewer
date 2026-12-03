import loadingAnimation from '../assets/brand/loading.gif'
import { fmtBytes, fmtDuration } from '../lib/format'
import { navigate, replaceRoute } from '../lib/router'
import { cancelRun, dismissRun, useTick, type Run } from '../lib/runs'
import { expectedSeconds, taskColor, taskTitle } from '../lib/tasks'

/**
 * One segmentation in progress (or just finished), with live progress.
 * `inViewer`: shown above the original scan on the run page, where leaving the card means leaving the page.
 */
export default function RunCard({ run, inViewer = false }: { run: Run; inViewer?: boolean }) {
  const active = run.phase === 'running' || run.phase === 'saving'
  useTick(active)
  const elapsed = ((run.finishedAt ?? Date.now()) - run.startedAt) / 1000
  const expected = expectedSeconds(run.task)
  const pct = run.phase === 'running' ? Math.min(95, (elapsed / expected) * 100) : 100
  // The run page disappears with its run, so leaving it replaces the history entry.
  const go = inViewer ? replaceRoute : navigate
  const open = (path: string) => {
    dismissRun(run.id)
    go(path)
  }

  return (
    <div className={`run run-${run.phase}`} style={{ '--task': taskColor(run.task) } as React.CSSProperties}>
      <div className={`run-icon${active ? ' run-icon-loading' : ''}`} aria-hidden>
        {active ? <img className="run-loading" src={loadingAnimation} alt="" width={64} height={64} /> : run.phase === 'done' ? '✓' : '!'}
      </div>
      <div className="run-body">
        <div className="run-title">
          <span className="run-file">{run.fileName}</span>
          <span className="badge" style={{ '--c': taskColor(run.task) } as React.CSSProperties}>{taskTitle(run.task)}</span>
          <span className="faint mono">{fmtBytes(run.fileSize)}</span>
        </div>

        {active && (
          <>
            <div className={run.phase === 'saving' ? 'progress indeterminate' : 'progress'}>
              <div style={{ width: `${pct}%` }} />
            </div>
            <div className="run-meta">
              <div className="steps">
                <span className="done">Uploaded</span>
                <span className={run.phase === 'running' ? 'now' : 'done'}>GPU inference</span>
                <span className={run.phase === 'saving' ? 'now' : ''}>Build report</span>
              </div>
              <span className="mono muted">
                {fmtDuration(elapsed)} / ~{fmtDuration(expected)}
              </span>
            </div>
            {inViewer && run.phase === 'running' && elapsed <= expected * 1.15 && (
              <div className="faint run-note">Look through the original scan while you wait. The segmentation is offered here when it is ready.</div>
            )}
            {run.phase === 'running' && elapsed > expected * 1.15 && (
              <div className="faint run-note">Taking longer than usual. Requests wait in a queue when the GPU is busy.</div>
            )}
          </>
        )}
        {run.phase === 'done' && (
          <div className="run-meta">
            <span className="muted">
              Segmentation ready in {fmtDuration(elapsed)}.{inViewer && ' Open it to see the mask on this scan.'}
            </span>
          </div>
        )}
        {run.phase === 'error' && <div className="danger run-note">{run.error}</div>}
      </div>

      <div className="run-actions">
        {!inViewer && run.phase !== 'done' && (
          <a className="btn btn-sm" href={`#/run/${run.id}`} title="Look through the uploaded CT in three planes">
            View original
          </a>
        )}
        {run.phase === 'running' && (
          <button
            className="btn-sm btn-ghost"
            onClick={() => {
              cancelRun(run.id)
              if (inViewer) go('/upload')
            }}
            title="Stops waiting. The job still finishes on the server."
          >
            Cancel
          </button>
        )}
        {run.phase === 'done' && run.jobId && (
          <>
            <button className="btn-primary btn-sm" onClick={() => open(`/viewer/${run.jobId}`)}>
              {inViewer ? 'Show segmentation' : 'Open viewer'}
            </button>
            <button className="btn-sm" onClick={() => open(`/report/${run.jobId}`)}>
              Report
            </button>
          </>
        )}
        {run.phase === 'error' && (
          <a className="btn btn-sm" href="#/upload" onClick={() => dismissRun(run.id)}>
            Try again
          </a>
        )}
        {!active && (
          <button
            className="btn-sm btn-ghost icon-btn"
            onClick={() => {
              dismissRun(run.id)
              if (inViewer) go('/history')
            }}
            aria-label="Dismiss"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  )
}
