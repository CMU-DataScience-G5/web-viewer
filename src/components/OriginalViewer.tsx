import { useState, type ReactNode } from 'react'
import NiiVueViewer, { WINDOWS, type Layout, type LocationInfo } from './NiiVueViewer'

const LAYOUTS: { id: Layout; name: string }[] = [
  { id: 'mpr', name: '3 planes' },
  { id: 'axial', name: 'Axial' },
  { id: 'coronal', name: 'Coronal' },
  { id: 'sagittal', name: 'Sagittal' },
]

/**
 * The uploaded CT on its own, before a segmentation exists: axial, coronal and sagittal slices
 * with window presets. Used on the upload page (check the scan) and on the run page (while waiting).
 */
export default function OriginalViewer({ ct, actions }: { ct: Blob; actions?: ReactNode }) {
  const [layout, setLayout] = useState<Layout>('mpr')
  const [windowId, setWindowId] = useState('lung')
  const [loc, setLoc] = useState<LocationInfo | null>(null)

  return (
    <div className="original-viewer">
      <div className="toolbar">
        <span className="badge badge-plain">Original scan</span>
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
        <span className="spacer" />
        {actions}
      </div>

      <NiiVueViewer ct={ct} layout={layout} windowId={windowId} onLocation={setLoc} />

      <div className="statusbar">
        {loc ? (
          <>
            <span>mm {loc.mm.map((v) => v.toFixed(1)).join(', ')}</span>
            <span>vox {loc.vox.join(', ')}</span>
            <span>HU {loc.hu === null ? '—' : Math.round(loc.hu)}</span>
          </>
        ) : (
          <span>Click to move the crosshair · scroll to change slice · right-drag to adjust window/level</span>
        )}
      </div>
    </div>
  )
}
