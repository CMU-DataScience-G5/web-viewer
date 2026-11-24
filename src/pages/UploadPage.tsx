import { useEffect, useRef, useState } from 'react'
import { ApiError, base64ToBlob, getTasks, segment, type TasksResponse } from '../lib/api'
import { putJob } from '../lib/db'
import { fmtBytes, fmtDuration } from '../lib/format'
import { computeReport } from '../lib/report'
import { navigate } from '../lib/router'
import { loadSettings } from '../lib/settings'

// Measured server time per case on one L4; drives the progress bar. Unknown tasks fall back to the slowest.
const EXPECTED_SECONDS: Record<string, number> = { lung_cancer: 240, lung_lobes: 15, lungs_covid: 105 }
const expectedSeconds = (task: string) => EXPECTED_SECONDS[task] ?? 240
const DEMO_CASE_URL = import.meta.env.VITE_DEMO_CASE_URL ?? (import.meta.env.DEV ? '/mock/sample' : '')

type Phase = 'idle' | 'running' | 'saving' | 'error'

const isNifti = (name: string) => /\.nii(\.gz)?$/i.test(name)

export default function UploadPage() {
  const [tasks, setTasks] = useState<TasksResponse | null>(null)
  const [tasksError, setTasksError] = useState('')
  const [task, setTask] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [error, setError] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [over, setOver] = useState(false)
  const [demoAvailable, setDemoAvailable] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const hasKey = !!loadSettings().apiKey

  useEffect(() => {
    getTasks()
      .then((t) => {
        setTasks(t)
        setTask(t.default)
      })
      .catch((e: Error) => setTasksError(e.message))
    if (DEMO_CASE_URL) {
      fetch(DEMO_CASE_URL, { method: 'HEAD' }).then((r) => setDemoAvailable(r.ok)).catch(() => {})
    }
    return () => abortRef.current?.abort()
  }, [])

  useEffect(() => {
    if (phase !== 'running') return
    const t0 = Date.now()
    const id = setInterval(() => setElapsed((Date.now() - t0) / 1000), 500)
    return () => clearInterval(id)
  }, [phase])

  function pick(f: File | undefined | null) {
    setError('')
    if (!f) return
    if (!isNifti(f.name)) {
      setFile(null)
      setFileError(`Unsupported file: ${f.name}. Upload a 3D CT in NIfTI format (.nii.gz or .nii). Convert DICOM first (e.g. with dcm2niix).`)
      return
    }
    setFileError('')
    setFile(f)
  }

  async function loadDemo() {
    setError('')
    try {
      const r = await fetch(DEMO_CASE_URL)
      if (!r.ok) throw new Error(`${r.status}`)
      const name = r.headers.get('x-file-name') || 'demo_ct.nii.gz'
      pick(new File([await r.blob()], name))
    } catch (e) {
      setError(`Failed to load the demo case: ${(e as Error).message}`)
    }
  }

  async function run() {
    if (!file || !task) return
    const controller = new AbortController()
    abortRef.current = controller
    setPhase('running')
    setElapsed(0)
    setError('')
    try {
      const res = await segment(file, task, controller.signal)
      setPhase('saving')
      const mask = base64ToBlob(res.mask_b64)
      let report
      try {
        report = await computeReport(mask, file, res.labels)
      } catch {
        report = undefined // the viewer recomputes on open
      }
      await putJob({
        jobId: res.job_id,
        createdAt: Date.now(),
        fileName: file.name,
        task: res.task,
        labels: res.labels,
        shape: res.shape,
        seconds: res.seconds,
        voxelsPerLabel: res.voxels_per_label,
        ct: file,
        mask,
        report,
      })
      navigate(`/viewer/${res.job_id}`)
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        setPhase('idle')
        return
      }
      setError(e instanceof ApiError ? e.message : `Something went wrong: ${(e as Error).message}`)
      setPhase('error')
    } finally {
      abortRef.current = null
    }
  }

  const running = phase === 'running' || phase === 'saving'
  const pct = Math.min(95, (elapsed / expectedSeconds(task)) * 100)
  const taskLabels = tasks && task ? Object.entries(tasks.tasks[task] ?? {}).filter(([id]) => id !== '0') : []

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Upload CT</h1>
          <p>Upload a 3D chest CT (NIfTI) to run Swin UNETR segmentation on a cloud GPU. The viewer opens when it finishes.</p>
        </div>
      </div>

      {!hasKey && (
        <div className="notice">
          No API key set yet. Enter the API address and key in <a href="#/settings">Settings</a> first.
        </div>
      )}
      {tasksError && hasKey && <div className="notice error">Could not load the model list: {tasksError}</div>}

      <div className="grid-2">
        <div className="card stack">
          <h3>1 · Choose a file</h3>
          <div
            className={over ? 'dropzone over' : 'dropzone'}
            onClick={() => !running && inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(true)
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setOver(false)
              if (!running) pick(e.dataTransfer.files[0])
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
          >
            <span className="big">Drop a file here, or click to browse</span>
            <span className="muted">.nii.gz / .nii · single 3D volume · HU values</span>
            <input
              ref={inputRef}
              type="file"
              accept=".nii,.gz,.nii.gz"
              hidden
              onChange={(e) => pick(e.target.files?.[0])}
            />
          </div>
          {fileError && <div className="notice error">{fileError}</div>}
          {file && (
            <div className="file-chip">
              <span className="mono">{file.name}</span>
              <span className="muted mono">{fmtBytes(file.size)}</span>
              <span className="spacer" />
              {!running && (
                <button className="btn-sm btn-ghost" onClick={() => setFile(null)}>
                  Remove
                </button>
              )}
            </div>
          )}
          {demoAvailable && !file && (
            <button className="btn-sm" onClick={loadDemo} style={{ alignSelf: 'flex-start' }}>
              Load demo case
            </button>
          )}
        </div>

        <div className="card stack">
          <h3>2 · Choose a model</h3>
          <label className="field">
            Segmentation task
            <select value={task} onChange={(e) => setTask(e.target.value)} disabled={!tasks || running}>
              {!tasks && <option>—</option>}
              {tasks &&
                Object.keys(tasks.tasks).map((t) => (
                  <option key={t} value={t}>
                    {t}
                    {t === tasks.default ? ' (default)' : ''}
                  </option>
                ))}
            </select>
          </label>
          {taskLabels.length > 0 && (
            <div className="muted" style={{ fontSize: 12 }}>
              Output classes: {taskLabels.map(([, name]) => name).join(' · ')}
            </div>
          )}
          <div className="muted" style={{ fontSize: 12 }}>
            About {fmtDuration(expectedSeconds(task))} per case for {task || 'the selected task'} (one L4 GPU).
            Concurrent submissions are queued.
          </div>
          <div className="spacer" />
          <div className="row">
            <button className="btn-primary" onClick={run} disabled={!file || !task || running}>
              Run segmentation
            </button>
            {running && phase === 'running' && (
              <button className="btn-ghost" onClick={() => abortRef.current?.abort()}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>

      {running && (
        <div className="card stack">
          <div className="row">
            <h2>{phase === 'running' ? 'Segmenting…' : 'Building report…'}</h2>
            <span className="spacer" />
            <span className="mono muted">
              {fmtDuration(elapsed)} / ~{fmtDuration(expectedSeconds(task))}
            </span>
          </div>
          <div className={phase === 'saving' ? 'progress indeterminate' : 'progress'}>
            <div style={{ width: `${pct}%` }} />
          </div>
          <div className="steps">
            <span className="done">Upload</span>
            <span className={phase === 'running' ? 'now' : 'done'}>Preprocess · GPU inference · map back to CT</span>
            <span className={phase === 'saving' ? 'now' : ''}>Save and report</span>
          </div>
          <div className="faint" style={{ fontSize: 12 }}>
            Keep this page open. Cancel only stops waiting; the job still finishes on the server.
          </div>
        </div>
      )}

      {error && <div className="notice error">{error}</div>}
    </div>
  )
}
