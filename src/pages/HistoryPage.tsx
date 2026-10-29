import { useEffect, useState } from 'react'
import { decompressHeaderAsync, isCompressed, readHeader } from 'nifti-reader-js'
import { base64ToBlob, getResult, getTasks } from '../lib/api'
import { deleteJob, getJob, listJobs, putJob, type JobRecord } from '../lib/db'
import { fmtDate, fmtDuration, fmtMl, shortId } from '../lib/format'
import { DEFAULT_MIN_LESION_ML } from '../lib/report'
import { navigate } from '../lib/router'

export default function HistoryPage() {
  const [jobs, setJobs] = useState<JobRecord[] | null>(null)
  const [error, setError] = useState('')
  const [importId, setImportId] = useState('')
  const [importTask, setImportTask] = useState('')
  const [tasks, setTasks] = useState<string[]>([])
  const [importing, setImporting] = useState(false)

  const refresh = () => listJobs().then(setJobs).catch((e) => setError((e as Error).message))
  useEffect(() => {
    refresh()
    getTasks()
      .then((t) => {
        setTasks(Object.keys(t.tasks))
        setImportTask(t.default)
      })
      .catch(() => {})
  }, [])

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

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>History</h1>
          <p>Stored in this browser (IndexedDB), including the original CTs and segmentations. Lost if you switch browsers or clear site data.</p>
        </div>
        <a className="btn btn-primary" href="#/upload">
          New segmentation
        </a>
      </div>

      {error && <div className="notice error">{error}</div>}

      <div className="card" style={{ padding: 0 }}>
        {jobs === null ? (
          <div className="empty">Loading…</div>
        ) : jobs.length === 0 ? (
          <div className="empty">
            No jobs yet. <a href="#/upload">Upload a CT</a> to get started.
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>File</th>
                <th>Task</th>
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
                  <tr key={j.jobId} className="clickable" onClick={() => navigate(`/viewer/${j.jobId}`)}>
                    <td className="mono">{fmtDate(j.createdAt)}</td>
                    <td>
                      {j.fileName}
                      {!j.ct && <span className="faint"> · no CT</span>}
                    </td>
                    <td>{j.task}</td>
                    <td className="num">{lesions ?? '—'}</td>
                    <td className="num">{total === null ? '—' : fmtMl(total)}</td>
                    <td className="num">{j.seconds ? fmtDuration(j.seconds) : '—'}</td>
                    <td className="mono muted" title={j.jobId}>
                      {shortId(j.jobId)}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        <a className="btn btn-sm" href={`#/viewer/${j.jobId}`}>
                          View
                        </a>
                        <a className="btn btn-sm" href={`#/report/${j.jobId}`}>
                          Report
                        </a>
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

      <div className="card stack">
        <h3>Import by Job ID</h3>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          For jobs run on another device, or where the request dropped but you have the Job ID, fetch the mask from the server (kept for 30 days). Select the original CT afterwards in the viewer.
        </p>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input type="text" placeholder="32-character Job ID" value={importId} onChange={(e) => setImportId(e.target.value)} className="mono" />
          <select value={importTask} onChange={(e) => setImportTask(e.target.value)} style={{ width: 180 }} disabled={!tasks.length}>
            {tasks.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <button onClick={importJob} disabled={!importId.trim() || importing}>
            {importing ? 'Importing…' : 'Import'}
          </button>
        </div>
      </div>
    </div>
  )
}
