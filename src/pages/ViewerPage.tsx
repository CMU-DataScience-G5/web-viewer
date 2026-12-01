import { useMemo, useRef, useState } from 'react'
import AttachCt from '../components/AttachCt'
import LesionTable from '../components/LesionTable'
import NiiVueViewer, { RENDER_WINDOW, WINDOWS, type Layout, type LocationInfo, type ViewerHandle } from '../components/NiiVueViewer'
import { fmtDate, fmtDuration, fmtMl, fmtMm, shortId } from '../lib/format'
import { DEFAULT_MIN_LESION_ML } from '../lib/report'
import { taskTitle } from '../lib/tasks'
import { useJob } from '../lib/useJob'

const LAYOUTS: { id: Layout; name: string }[] = [
  { id: 'mpr', name: 'MPR' },
  { id: 'axial', name: 'Axial' },
  { id: 'coronal', name: 'Coronal' },
  { id: 'sagittal', name: 'Sagittal' },
  { id: 'render', name: '3D' },
]

export default function ViewerPage({ jobId }: { jobId: string }) {
  const { job, state, error, computing, attachCt } = useJob(jobId)
  const [layout, setLayout] = useState<Layout>('mpr')
  const [windowId, setWindowId] = useState('lung')
  const [maskOpacity, setMaskOpacity] = useState(0.55)
  const [maskVisible, setMaskVisible] = useState(true)
  const [showSmall, setShowSmall] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [loc, setLoc] = useState<LocationInfo | null>(null)
  const viewerRef = useRef<ViewerHandle>(null)

  const report = job?.report
  const lesions = useMemo(
    () => (report ? report.lesions.filter((l) => showSmall || l.ml >= DEFAULT_MIN_LESION_ML) : []),
    [report, showSmall],
  )
  const hiddenCount = report ? report.lesions.length - report.lesions.filter((l) => l.ml >= DEFAULT_MIN_LESION_ML).length : 0

  if (state === 'loading') return <div className="empty" style={{ width: '100%' }}>Loading…</div>
  if (state === 'missing')
    return (
      <div className="main">
        <div className="notice">
          Job <span className="mono">{jobId}</span> is not in local history. You can import it by Job ID on the <a href="#/history">Cases</a> page.
        </div>
      </div>
    )
  if (state === 'error' || !job) return <div className="main"><div className="notice error">{error}</div></div>

  const totalMl = report?.perLabel.reduce((s, p) => s + p.ml, 0) ?? 0
  const largest = report?.lesions[0]
  const labelName = (v: number | null) => (v === null ? '—' : job.labels[String(Math.round(v))] ?? String(v))

  function downloadMask() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(job!.mask)
    a.download = `${job!.fileName.replace(/\.nii(\.gz)?$/i, '')}_mask_${shortId(job!.jobId)}.nii.gz`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="viewer">
      <div className="viewer-main">
        <div className="toolbar">
          <div className="group">
            <span className="group-label">View</span>
            <div className="seg">
              {LAYOUTS.map((l) => (
                <button key={l.id} className={layout === l.id ? 'on' : ''} onClick={() => setLayout(l.id)}>
                  {l.name}
                </button>
              ))}
            </div>
          </div>
          {job.ct && layout === 'render' && (
            <div className="group">
              <span className="group-label">Window</span>
              <span className="muted" style={{ fontSize: 12 }}>3D: bone {RENDER_WINDOW.min} to {RENDER_WINDOW.max} HU + segmentation · drag to rotate</span>
            </div>
          )}
          {job.ct && layout !== 'render' && (
            <div className="group">
              <span className="group-label">Window</span>
              <div className="seg">
                {WINDOWS.map((w) => (
                  <button key={w.id} className={windowId === w.id ? 'on' : ''} onClick={() => setWindowId(w.id)} title={`${w.min} ~ ${w.max} HU`}>
                    {w.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="group">
            <span className="group-label">Mask</span>
            <label className="row" style={{ gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={maskVisible} onChange={(e) => setMaskVisible(e.target.checked)} />
              Show
            </label>
            {job.ct && (
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={maskOpacity}
                disabled={!maskVisible}
                onChange={(e) => setMaskOpacity(Number(e.target.value))}
                aria-label="Mask opacity"
              />
            )}
          </div>
        </div>

        <NiiVueViewer
          ref={viewerRef}
          ct={job.ct}
          mask={job.mask}
          labels={job.labels}
          layout={layout}
          windowId={windowId}
          maskOpacity={maskOpacity}
          maskVisible={maskVisible}
          onLocation={setLoc}
        />

        <div className="statusbar">
          {loc ? (
            <>
              <span>mm {loc.mm.map((v) => v.toFixed(1)).join(', ')}</span>
              <span>vox {loc.vox.join(', ')}</span>
              {job.ct && <span>HU {loc.hu === null ? '—' : Math.round(loc.hu)}</span>}
              <span>class {labelName(loc.label)}</span>
            </>
          ) : (
            <span>Click to move the crosshair · right-drag to adjust window/level · scroll to change slice</span>
          )}
        </div>
      </div>

      <aside className="side">
        <div className="side-section">
          <h3>Case</h3>
          <dl className="kv">
            <dt>File</dt>
            <dd>{job.fileName}</dd>
            <dt>Model</dt>
            <dd>{taskTitle(job.task)}</dd>
            <dt>Job</dt>
            <dd title={job.jobId}>{shortId(job.jobId)}</dd>
            <dt>Date</dt>
            <dd>{fmtDate(job.createdAt)}</dd>
            <dt>Runtime</dt>
            <dd>{fmtDuration(job.seconds)}</dd>
            <dt>Size</dt>
            <dd>{job.shape.join(' × ')}</dd>
          </dl>
        </div>

        {!job.ct && (
          <div className="side-section">
            <AttachCt onAttach={attachCt} />
          </div>
        )}

        <div className="side-section">
          <h3>Summary</h3>
          {computing && !report && <div className="muted">Computing…</div>}
          {report && (
            <div className="stats">
              <div className="stat">
                <div className="k">Lesions</div>
                <div className="v">{report.lesions.filter((l) => l.ml >= DEFAULT_MIN_LESION_ML).length}</div>
              </div>
              <div className="stat">
                <div className="k">Total volume</div>
                <div className="v">
                  {fmtMl(totalMl)}
                  <small>mL</small>
                </div>
              </div>
              <div className="stat">
                <div className="k">Largest</div>
                <div className="v">
                  {largest ? fmtMm(largest.maxAxisMm) : '—'}
                  <small>mm</small>
                </div>
              </div>
            </div>
          )}
          {error && <div className="danger" style={{ marginTop: 8 }}>{error}</div>}
        </div>

        <div className="side-section">
          <div className="row" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>Lesions</h3>
            <span className="spacer" />
            {hiddenCount > 0 && (
              <label className="row muted" style={{ gap: 6, fontSize: 12 }}>
                <input type="checkbox" checked={showSmall} onChange={(e) => setShowSmall(e.target.checked)} />
                Show {hiddenCount} &lt;{DEFAULT_MIN_LESION_ML} mL
              </label>
            )}
          </div>
          {report ? (
            <LesionTable
              lesions={lesions}
              hasCt={report.hasCt}
              compact
              selectedId={selected}
              onSelect={(l) => {
                setSelected(l.id)
                viewerRef.current?.jumpToMm(l.centroidMm)
              }}
            />
          ) : (
            <div className="muted">{computing ? 'Computing…' : '—'}</div>
          )}
        </div>

        <div className="side-section row">
          <a className="btn btn-primary" href={`#/report/${job.jobId}`}>
            View report
          </a>
          <button onClick={downloadMask}>Download mask</button>
          <button onClick={() => viewerRef.current?.saveScreenshot(`${shortId(job.jobId)}.png`)}>Screenshot</button>
        </div>
      </aside>
    </div>
  )
}
