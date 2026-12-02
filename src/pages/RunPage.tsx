import { useEffect } from 'react'
import OriginalViewer from '../components/OriginalViewer'
import RunCard from '../components/RunCard'
import { dismissToast, useRun } from '../lib/runs'

/**
 * Where the user waits: the original CT in three planes, with the run's live progress on top.
 * When the run finishes, the same strip offers the segmentation.
 */
export default function RunPage({ runId }: { runId: string }) {
  const run = useRun(runId)

  // The strip above the scan announces the result, so the toast is not needed here or later.
  useEffect(() => {
    if (run?.toast) dismissToast(run.id)
  }, [run?.id, run?.toast])

  // Runs live in this tab's memory: a reload, or a link opened elsewhere, has nothing to show.
  if (!run)
    return (
      <div className="main">
        <div className="notice stack">
          <span>This run is no longer open in this tab. Finished and running jobs are listed in Cases.</span>
          <div className="row">
            <a className="btn btn-primary btn-sm" href="#/history">
              Go to Cases
            </a>
            <a className="btn btn-sm" href="#/upload">
              New scan
            </a>
          </div>
        </div>
      </div>
    )

  return (
    <div className="run-view">
      <div className="run-strip">
        <RunCard run={run} inViewer />
      </div>
      <OriginalViewer
        ct={run.file}
        actions={
          <a className="btn btn-sm btn-ghost" href="#/history">
            Browse past cases
          </a>
        }
      />
    </div>
  )
}
