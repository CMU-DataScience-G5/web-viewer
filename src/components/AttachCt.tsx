import { useRef, useState } from 'react'

/** Prompt to select the original CT for a job that has only its mask. */
export default function AttachCt({ onAttach }: { onAttach: (f: File) => Promise<void> }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  return (
    <div className="notice stack" style={{ gap: 10 }}>
      <span>
        The original CT for this job is not stored locally (the API only keeps the mask). Select the CT file you uploaded to overlay it and compute HU.
      </span>
      <div className="row">
        <button className="btn-sm" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? 'Loading…' : 'Select original CT'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".nii,.gz,.nii.gz"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            setBusy(true)
            setError('')
            try {
              await onAttach(f)
            } catch (err) {
              setError((err as Error).message)
            } finally {
              setBusy(false)
            }
          }}
        />
      </div>
      {error && <span className="danger">{error}</span>}
    </div>
  )
}
