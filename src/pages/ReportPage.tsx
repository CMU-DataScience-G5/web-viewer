import AttachCt from '../components/AttachCt'
import LesionTable from '../components/LesionTable'
import { fmtDate, fmtDuration, fmtMl, fmtMm, shortId } from '../lib/format'
import { labelCss } from '../lib/labels'
import { DEFAULT_MIN_LESION_ML, type Report } from '../lib/report'
import { taskTitle } from '../lib/tasks'
import { useJob } from '../lib/useJob'

function download(name: string, text: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

function lesionsCsv(r: Report): string {
  const head = ['id', 'label', 'volume_ml', 'max_axis_mm', 'extent_x_mm', 'extent_y_mm', 'extent_z_mm', 'centroid_x_mm', 'centroid_y_mm', 'centroid_z_mm', 'slice_min', 'slice_max', 'mean_hu', 'max_hu']
  const rows = r.lesions.map((l) =>
    [l.id, l.name, l.ml.toFixed(4), l.maxAxisMm.toFixed(2), ...l.extentMm.map((v) => v.toFixed(2)), ...l.centroidMm.map((v) => v.toFixed(2)), ...l.sliceRange, l.meanHU?.toFixed(1) ?? '', l.maxHU?.toFixed(1) ?? ''].join(','),
  )
  return [head.join(','), ...rows].join('\n')
}

export default function ReportPage({ jobId }: { jobId: string }) {
  const { job, state, error, computing, attachCt } = useJob(jobId)

  if (state === 'loading') return <div className="empty">Loading…</div>
  if (state === 'missing')
    return (
      <div className="notice">
        Job <span className="mono">{jobId}</span> is not in local history. You can import it by Job ID on the <a href="#/history">Cases</a> page.
      </div>
    )
  if (!job) return <div className="notice error">{error}</div>

  const r = job.report
  const shown = r ? r.lesions.filter((l) => l.ml >= DEFAULT_MIN_LESION_ML) : []
  const hidden = r ? r.lesions.length - shown.length : 0
  const total = r ? r.perLabel.reduce((s, p) => s + p.ml, 0) : 0
  const base = job.fileName.replace(/\.nii(\.gz)?$/i, '')

  return (
    <div className="stack">
      <div className="page-head no-print">
        <a className="btn btn-ghost" href={`#/viewer/${job.jobId}`}>
          ← Back to viewer
        </a>
        <div className="row">
          <button disabled={!r} onClick={() => download(`${base}_lesions_${shortId(job.jobId)}.csv`, lesionsCsv(r!), 'text/csv')}>
            Export CSV
          </button>
          <button
            disabled={!r}
            onClick={() =>
              download(
                `${base}_report_${shortId(job.jobId)}.json`,
                JSON.stringify({ jobId: job.jobId, fileName: job.fileName, task: job.task, createdAt: job.createdAt, seconds: job.seconds, report: r }, null, 1),
                'application/json',
              )
            }
          >
            Export JSON
          </button>
          <button className="btn-primary" onClick={() => window.print()}>
            Print / PDF
          </button>
        </div>
      </div>

      {!job.ct && (
        <div className="no-print">
          <AttachCt onAttach={attachCt} />
        </div>
      )}

      <article className="report">
        <header className="report-head">
          <div>
            <h1>CT Segmentation Report</h1>
            <div className="muted" style={{ marginTop: 4 }}>
              Automated segmentation · Swin UNETR · {taskTitle(job.task)}
            </div>
          </div>
          <dl className="kv" style={{ alignContent: 'start' }}>
            <dt>Job ID</dt>
            <dd>{job.jobId}</dd>
            <dt>Generated</dt>
            <dd>{fmtDate(job.createdAt)}</dd>
          </dl>
        </header>

        <section>
          <h3>Scan</h3>
          <dl className="kv">
            <dt>File</dt>
            <dd>{job.fileName}</dd>
            <dt>Dimensions</dt>
            <dd>{job.shape.join(' × ')} voxels</dd>
            {r && (
              <>
                <dt>Voxel spacing</dt>
                <dd>{r.spacingMm.map((v) => v.toFixed(3)).join(' × ')} mm</dd>
                <dt>Field of view</dt>
                <dd>{r.shape.map((n, i) => fmtMm(n * r.spacingMm[i])).join(' × ')} mm</dd>
              </>
            )}
            <dt>Processing time</dt>
            <dd>{fmtDuration(job.seconds)} (server)</dd>
          </dl>
        </section>

        {computing && !r && <div className="muted">Computing report…</div>}
        {error && <div className="notice error">{error}</div>}

        {r && (
          <>
            <section>
              <h3>Summary</h3>
              <div className="stats" style={{ marginBottom: 14 }}>
                <div className="stat">
                  <div className="k">Lesions</div>
                  <div className="v">{shown.length}</div>
                </div>
                <div className="stat">
                  <div className="k">Total segmented volume</div>
                  <div className="v">
                    {fmtMl(total)}
                    <small>mL</small>
                  </div>
                </div>
                <div className="stat">
                  <div className="k">Largest lesion volume</div>
                  <div className="v">
                    {r.lesions[0] ? fmtMl(r.lesions[0].ml) : '—'}
                    <small>mL</small>
                  </div>
                </div>
                <div className="stat">
                  <div className="k">Largest max axis</div>
                  <div className="v">
                    {r.lesions[0] ? fmtMm(r.lesions[0].maxAxisMm) : '—'}
                    <small>mm</small>
                  </div>
                </div>
              </div>
              {r.perLabel.length > 0 ? (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th className="num">Voxels</th>
                      <th className="num">Volume mL</th>
                      <th className="num">Components</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.perLabel.map((p) => (
                      <tr key={p.label}>
                        <td>
                          <span className="swatch" style={{ background: labelCss(p.label) }} />
                          {p.name}
                        </td>
                        <td className="num">{p.voxels.toLocaleString()}</td>
                        <td className="num">{fmtMl(p.ml)}</td>
                        <td className="num">{p.components}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty">The model found no structures in this CT.</div>
              )}
            </section>

            <section>
              <h3>Lesions</h3>
              <LesionTable lesions={shown} hasCt={r.hasCt} />
              {hidden > 0 && (
                <div className="faint" style={{ fontSize: 12, marginTop: 8 }}>
                  {hidden} more component{hidden === 1 ? '' : 's'} under {DEFAULT_MIN_LESION_ML} mL not listed (mostly noise). The CSV / JSON exports include all of them.
                </div>
              )}
            </section>

            <section>
              <h3>Method</h3>
              <ul className="muted" style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                <li>Model: Swin UNETR (MONAI) with the training-time preprocessing (HU clipped to −175 to 250 and normalized, foreground crop, RAS orientation, resize), 96³ sliding-window inference, and the result mapped back onto the original CT grid.</li>
                <li>Lesions: 26-connected components within one class. Volume = voxel count × voxel volume ({(r.voxelMl * 1000).toFixed(3)} mm³).</li>
                <li>"Max axis" is the largest extent along the scanner axes. It is a rough size estimate, not a RECIST longest diameter.</li>
                <li>Coordinates are world coordinates (mm) from the NIfTI affine. Slices are indices along the third voxel axis.</li>
              </ul>
            </section>
          </>
        )}

        <footer className="disclaimer">
          This report was generated by an automated segmentation model for research and teaching only. It is not a basis for diagnosis. All results must be reviewed by a qualified physician.
        </footer>
      </article>
    </div>
  )
}
