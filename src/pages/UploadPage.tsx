import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { getTasks, type TasksResponse } from '../lib/api'
import { fmtBytes, fmtDuration } from '../lib/format'
import { labelCss } from '../lib/labels'
import { navigate } from '../lib/router'
import { activeRuns, startRun, useRuns } from '../lib/runs'
import { loadSettings } from '../lib/settings'
import { expectedSeconds, taskBlurb, taskColor, taskTitle } from '../lib/tasks'

// Loaded on demand: NiiVue is large and only needed once the user asks to see the scan.
const OriginalViewer = lazy(() => import('../components/OriginalViewer'))

const DEMO_CASE_URL = import.meta.env.VITE_DEMO_CASE_URL ?? (import.meta.env.DEV ? '/mock/sample' : '')

const isNifti = (name: string) => /\.nii(\.gz)?$/i.test(name)

export default function UploadPage() {
  const [tasks, setTasks] = useState<TasksResponse | null>(null)
  const [tasksError, setTasksError] = useState('')
  const [task, setTask] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  const [preview, setPreview] = useState(false)
  const [demoAvailable, setDemoAvailable] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const hasKey = !!loadSettings().apiKey
  const running = activeRuns(useRuns()).length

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
  }, [])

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

  // The request runs in the background (lib/runs.ts). The user waits on the run page, with the
  // original scan in view; Cases shows the same progress next to past results.
  function run() {
    if (!file || !task) return
    navigate(`/run/${startRun(file, task)}`)
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <span className="kicker">New scan</span>
          <h1>Segment a chest CT</h1>
          <p>Choose a scan and a model. The segmentation runs on a cloud GPU while you look through the original scan.</p>
        </div>
      </div>

      {!hasKey && (
        <div className="notice">
          No API key set yet. Enter the API address and key in <a href="#/settings">Settings</a> first.
        </div>
      )}
      {tasksError && hasKey && <div className="notice error">Could not load the model list: {tasksError}</div>}
      {running > 0 && (
        <div className="notice notice-live">
          <span className="spinner" aria-hidden />
          {running === 1 ? 'A segmentation is' : `${running} segmentations are`} already running. New submissions wait in a queue.{' '}
          <a href="#/history">Follow the progress in Cases</a>
        </div>
      )}

      <div className={preview && file ? 'upload-grid previewing' : 'upload-grid'}>
        <section className="card stack">
          <h3>
            <span className="step-dot">1</span> Scan
          </h3>
          {!file ? (
            <div
              className={over ? 'dropzone over' : 'dropzone'}
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setOver(false)
                pick(e.dataTransfer.files[0])
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
            >
              <svg className="drop-icon" viewBox="0 0 48 48" aria-hidden>
                <path d="M24 32V12m0 0-8 8m8-8 8 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10 30v4a4 4 0 0 0 4 4h20a4 4 0 0 0 4-4v-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
              <span className="big">Drop a CT here, or click to browse</span>
              <span className="muted">.nii.gz or .nii · one 3D volume · HU values</span>
            </div>
          ) : (
            <div className="file-chip">
              <span className="file-icon" aria-hidden>
                CT
              </span>
              <div className="file-text">
                <span className="mono">{file.name}</span>
                <span className="muted mono">{fmtBytes(file.size)}</span>
              </div>
              <button className={preview ? 'btn-sm on' : 'btn-sm'} onClick={() => setPreview((p) => !p)} aria-expanded={preview}>
                {preview ? 'Hide original' : 'View original'}
              </button>
              <button className="btn-sm" onClick={() => inputRef.current?.click()}>
                Replace
              </button>
              <button
                className="btn-sm btn-ghost"
                onClick={() => {
                  setFile(null)
                  setPreview(false)
                }}
              >
                Remove
              </button>
            </div>
          )}
          {file && preview && (
            <div className="preview-frame">
              <Suspense fallback={<div className="empty">Loading viewer…</div>}>
                <OriginalViewer ct={file} />
              </Suspense>
            </div>
          )}
          <input ref={inputRef} type="file" accept=".nii,.gz,.nii.gz" hidden onChange={(e) => {
            pick(e.target.files?.[0])
            e.target.value = ''
          }} />
          {fileError && <div className="notice error">{fileError}</div>}
          {demoAvailable && !file && (
            <button className="btn-sm" onClick={loadDemo} style={{ alignSelf: 'flex-start' }}>
              Load demo case
            </button>
          )}
          <p className="faint hint">Have DICOM? Convert it to NIfTI first, for example with dcm2niix.</p>
        </section>

        <section className="card stack">
          <h3>
            <span className="step-dot">2</span> Model
          </h3>
          {!tasks && <div className="muted">{hasKey && !tasksError ? 'Loading models…' : 'Connect the API to see the available models.'}</div>}
          {tasks && (
            <div className="task-list" role="radiogroup" aria-label="Segmentation task">
              {Object.entries(tasks.tasks).map(([id, labels]) => {
                const classes = Object.entries(labels).filter(([k]) => k !== '0')
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={task === id}
                    className={task === id ? 'task-card on' : 'task-card'}
                    style={{ '--task': taskColor(id) } as React.CSSProperties}
                    onClick={() => setTask(id)}
                  >
                    <span className="task-radio" aria-hidden />
                    <span className="task-main">
                      <span className="task-title">
                        {taskTitle(id)}
                        {id === tasks.default && <span className="faint"> · default</span>}
                      </span>
                      <span className="muted">{taskBlurb(id) || id}</span>
                      <span className="chips">
                        {classes.map(([k, name]) => (
                          <span key={k} className="chip">
                            <i style={{ background: labelCss(Number(k)) }} />
                            {name}
                          </span>
                        ))}
                      </span>
                    </span>
                    <span className="task-time mono">~{fmtDuration(expectedSeconds(id))}</span>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </div>

      <div className="run-bar">
        <div className="run-bar-text">
          {file && task ? (
            <>
              <strong>
                {file.name} → {taskTitle(task)}
              </strong>
              <span className="muted">
                About {fmtDuration(expectedSeconds(task))} on one L4 GPU. The original scan stays on screen while you wait; keep this tab open.
              </span>
            </>
          ) : (
            <span className="muted">Choose a scan and a model to continue.</span>
          )}
        </div>
        <button className="btn-primary btn-lg" onClick={run} disabled={!file || !task}>
          Run segmentation <span aria-hidden>→</span>
        </button>
      </div>

      {error && <div className="notice error">{error}</div>}
    </div>
  )
}
