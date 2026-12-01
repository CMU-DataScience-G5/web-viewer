import { useEffect, useState } from 'react'
import { decompressHeaderAsync, isCompressed, readHeader } from 'nifti-reader-js'
import RunCard from '../components/RunCard'
import { base64ToBlob, getResult, getTasks } from '../lib/api'
import { deleteJob, getJob, listJobs, putJob, type JobRecord } from '../lib/db'
import { fmtBytes, fmtDate, fmtDuration, fmtMl, shortId } from '../lib/format'
import { DEFAULT_MIN_LESION_ML } from '../lib/report'
import { navigate } from '../lib/router'
import { activeRuns, dismissRun, dismissToast, useRuns } from '../lib/runs'
import { taskColor, taskTitle } from '../lib/tasks'

export default function HistoryPage() {
  const runs = useRuns()
  const [jobs, setJobs] = useState<JobRecord[] | null>(null)
  const [error, setError] = useState('')
  const [importId, setImportId] = useState('')
  const [importTask, setImportTask] = useState('')
  const [tasks, setTasks] = useState<string[]>([])
  const [importing, setImporting] = useState(false)

  const refresh = () => listJobs().then(setJobs).catch((e) => setError((e as Error).message))
  // Reload the list whenever a background run finishes and saves its job.
  const finished = runs.filter((r) => r.phase === 'done').map((r) => r.jobId).join()
  useEffect(() => {
    refresh()
  }, [finished])
  useEffect(() => {
    getTasks()
      .then((t) => {
        setTasks(Object.keys(t.tasks))
        setImportTask(t.default)
      })
      .catch(() => {})
  }, [])
  // Finished runs are shown inline here, so their toasts are not needed on other pages later.
  useEffect(() => {
    runs.filter((r) => r.toast).forEach((r) => dismissToast(r.id))
  }, [runs])

  const fresh = new Map(runs.filter((r) => r.phase === 'done' && r.jobId).map((r) => [r.jobId!, r.id]))
  const openJob = (jobId: string, page: 'viewer' | 'report' = 'viewer') => {
    const runId = fresh.get(jobId)
    if (runId) dismissRun(runId)
    navigate(`/${page}/${jobId}`)
  }

  async function importJob() {
    const id = importId.trim()
    if (!id) return
    if (await getJob(id)) return navigate(`/viewer/${id}`) // already local: keep its CT
    setImporting(true)
    setError('')
    try {
      const [res, t] = await Promise.all([getResult(id), getTasks()])
      const mask = base64ToBlob(res.mask_b64)
      const buf = await mask.arrayBuffer()
      const hdr = readHeader((isCompressed(buf) ? await decompressHeaderAsync(buf) : buf) as ArrayBuffer)
      await putJob({
        jobId: res.job_id,
        createdAt: Date.now(),
        fileName: `${shortId(res.job_id)} (imported)`,
        task: importTask,
        labels: t.tasks[importTask] ?? { '0': 'background', '1': 'foreground' },
        shape: [hdr.dims[1], hdr.dims[2], hdr.dims[3]],
        seconds: 0,
        voxelsPerLabel: {},
        mask,
      })
      navigate(`/viewer/${res.job_id}`)
    } catch (e) {
      setError(`Import failed: ${(e as Error).message}`)
    } finally {
      setImporting(false)
    }
  }

  async function remove(job: JobRecord) {
    if (!confirm(`Delete ${job.fileName} from local history?\n(This only removes the browser copy; server results expire after 30 days.)`)) return
    await deleteJob(job.jobId)
    refresh()
  }

  const bytes = jobs?.reduce((s, j) => s + (j.ct?.size ?? 0) + j.mask.size, 0) ?? 0
  const empty = jobs !== null && jobs.length === 0 && runs.length === 0
  const anyActive = activeRuns(runs).length > 0

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <span className="kicker">Cases</span>
          <h1>Your segmentations</h1>
          <p>Running jobs appear here first. Finished cases are stored in this browser, with their CTs.</p>
        </div>
        <a className="btn btn-primary" href="#/upload">
          New scan <span aria-hidden>+</span>
        </a>
      </div>

      {error && <div className="notice error">{error}</div>}

      {runs.length > 0 && (
        <section className="stack" style={{ gap: 10 }}>
          <h3>{anyActive ? 'In progress' : 'Just finished'}</h3>
          {runs.map((r) => (
            <RunCard key={r.id} run={r} />
          ))}
          {anyActive && (
            <div className="faint hint">Keep this tab open while a job runs. You can open any past case below in the meantime.</div>
          )}
        </section>
      )}

      {empty ? (
        <div className="card empty-state">
          <div className="empty-art" aria-hidden>
            <span /> <span /> <span />
          </div>
          <h2>No cases yet</h2>
          <p className="muted">Upload a chest CT and your first segmentation will show up here.</p>
          <a className="btn btn-primary" href="#/upload">
            Start a segmentation <span aria-hidden>→</span>
          </a>
        </div>
      ) : (
        <section className="stack" style={{ gap: 10 }}>
          <div className="row">
            <h3>Past segmentations</h3>
            <span className="spacer" />
            {jobs && jobs.length > 0 && (
              <span className="faint mono" style={{ fontSize: 12 }}>
                {jobs.length} case{jobs.length === 1 ? '' : 's'} · {fmtBytes(bytes)} in this browser
              </span>
            )}
          </div>
          <div className="card table-card">
            {jobs === null ? (
              <div className="empty">Loading…</div>
            ) : jobs.length === 0 ? (
              <div className="empty">Nothing here yet. Your first result will appear when the job above finishes.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Scan</th>
                    <th>Model</th>
                    <th>Date</th>
                    <th className="num">Lesions</th>
                    <th className="num">Total mL</th>
                    <th className="num">Runtime</th>
                    <th>Job</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j) => {
                    const r = j.report
                    const lesions = r ? r.lesions.filter((l) => l.ml >= DEFAULT_MIN_LESION_ML).length : null
                    const total = r ? r.perLabel.reduce((s, p) => s + p.ml, 0) : null
                    return (
                      <tr key={j.jobId} className={fresh.has(j.jobId) ? 'clickable fresh' : 'clickable'} onClick={() => openJob(j.jobId)}>
                        <td>
                          <span className="scan-name">{j.fileName}</span>
                          {fresh.has(j.jobId) && <span className="badge badge-new">New</span>}
                          {!j.ct && <span className="faint"> · no CT</span>}
                        </td>
                        <td>
                          <span className="badge" style={{ '--c': taskColor(j.task) } as React.CSSProperties}>
                            {taskTitle(j.task)}
                          </span>
                        </td>
                        <td className="mono muted">{fmtDate(j.createdAt)}</td>
                        <td className="num">{lesions ?? '—'}</td>
                        <td className="num">{total === null ? '—' : fmtMl(total)}</td>
                        <td className="num">{j.seconds ? fmtDuration(j.seconds) : '—'}</td>
                        <td className="mono muted" title={j.jobId}>
                          {shortId(j.jobId)}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                            <button className="btn-sm" onClick={() => openJob(j.jobId)}>
                              View
                            </button>
                            <button className="btn-sm" onClick={() => openJob(j.jobId, 'report')}>
                              Report
                            </button>
                            <button className="btn-sm btn-ghost btn-danger" onClick={() => remove(j)}>
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      <details className="card details">
        <summary>Import a result by Job ID</summary>
        <div className="stack" style={{ marginTop: 14 }}>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            For jobs run on another device, or where the request dropped but you have the Job ID, fetch the mask from the server (kept for 30 days). Select the original CT afterwards in the viewer.
          </p>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input type="text" placeholder="32-character Job ID" value={importId} onChange={(e) => setImportId(e.target.value)} className="mono" />
            <select value={importTask} onChange={(e) => setImportTask(e.target.value)} style={{ width: 180 }} disabled={!tasks.length}>
              {tasks.map((t) => (
                <option key={t} value={t}>
                  {taskTitle(t)}
                </option>
              ))}
            </select>
            <button onClick={importJob} disabled={!importId.trim() || importing}>
              {importing ? 'Importing…' : 'Import'}
            </button>
          </div>
        </div>
      </details>
    </div>
  )
}
