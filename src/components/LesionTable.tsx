import { fmtMl, fmtMm } from '../lib/format'
import { labelCss } from '../lib/labels'
import type { Lesion } from '../lib/report'

type Props = {
  lesions: Lesion[]
  selectedId?: number | null
  onSelect?: (l: Lesion) => void
  compact?: boolean
  hasCt: boolean
}

export default function LesionTable({ lesions, selectedId, onSelect, compact, hasCt }: Props) {
  if (lesions.length === 0) return <div className="empty">No lesions detected</div>
  return (
    <table className="table">
      <thead>
        <tr>
          <th>#</th>
          <th>Class</th>
          <th className="num">Volume mL</th>
          <th className="num">Max axis mm</th>
          {!compact && <th className="num">Extent x×y×z mm</th>}
          {!compact && <th className="num">Centroid (x, y, z) mm</th>}
          {!compact && <th className="num">Slices</th>}
          {hasCt && <th className="num">Mean HU</th>}
        </tr>
      </thead>
      <tbody>
        {lesions.map((l) => (
          <tr
            key={l.id}
            className={`${onSelect ? 'clickable' : ''} ${selectedId === l.id ? 'selected' : ''}`}
            onClick={() => onSelect?.(l)}
            title={onSelect ? 'Jump to lesion center' : undefined}
          >
            <td className="mono">{l.id}</td>
            <td>
              <span className="swatch" style={{ background: labelCss(l.label) }} />
              {l.name}
            </td>
            <td className="num">{fmtMl(l.ml)}</td>
            <td className="num">{fmtMm(l.maxAxisMm)}</td>
            {!compact && <td className="num">{l.extentMm.map(fmtMm).join(' × ')}</td>}
            {!compact && <td className="num">{l.centroidMm.map((v) => v.toFixed(1)).join(', ')}</td>}
            {!compact && (
              <td className="num">
                {l.sliceRange[0]}–{l.sliceRange[1]}
              </td>
            )}
            {hasCt && <td className="num">{l.meanHU === null ? '—' : Math.round(l.meanHU)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
