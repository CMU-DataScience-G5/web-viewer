import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { NVImage, Niivue, SHOW_RENDER, SLICE_TYPE } from '@niivue/niivue'
import { niivueLabelColormap } from '../lib/labels'

export type Layout = 'mpr' | 'axial' | 'coronal' | 'sagittal' | 'render'

export type WindowPreset = { id: string; name: string; min: number; max: number }

// HU ranges shown on the CT. "Model" is the [-175, 250] range the network was trained on.
export const WINDOWS: WindowPreset[] = [
  { id: 'lung', name: 'Lung', min: -1350, max: 150 },
  { id: 'mediastinum', name: 'Mediastinum', min: -125, max: 225 },
  { id: 'model', name: 'Model', min: -175, max: 250 },
  { id: 'bone', name: 'Bone', min: -450, max: 1050 },
]

// In 3D, show bone as context and let the segmentation stand out; soft tissue would hide it.
export const RENDER_WINDOW = { min: 150, max: 1200 }

export type LocationInfo = { mm: number[]; vox: number[]; hu: number | null; label: number | null }

export type ViewerHandle = {
  jumpToMm: (mm: [number, number, number]) => void
  saveScreenshot: (fileName: string) => void
}

type Props = {
  ct?: Blob
  /** Omit to show the original CT alone (before a segmentation exists). */
  mask?: Blob
  labels?: Record<string, string>
  layout: Layout
  windowId: string
  maskOpacity?: number
  maskVisible?: boolean
  onLocation?: (info: LocationInfo) => void
  ref?: Ref<ViewerHandle>
}

const SLICE: Record<Exclude<Layout, 'mpr'>, SLICE_TYPE> = {
  axial: SLICE_TYPE.AXIAL,
  coronal: SLICE_TYPE.CORONAL,
  sagittal: SLICE_TYPE.SAGITTAL,
  render: SLICE_TYPE.RENDER,
}

export default function NiiVueViewer({ ct, mask, labels = {}, layout, windowId, maskOpacity = 0.55, maskVisible = true, onLocation, ref }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const nvRef = useRef<Niivue | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const maskIdx = mask ? (ct ? 1 : 0) : -1
  const onLocationRef = useRef(onLocation)
  onLocationRef.current = onLocation

  // Load volumes once per (ct, mask) pair.
  useEffect(() => {
    let cancelled = false
    const nv = new Niivue({
      backColor: [0, 0, 0, 1],
      crosshairColor: [1, 1, 1, 0.55],
      show3Dcrosshair: true,
      renderOverlayBlend: 1,
      isColorbar: false,
      dragAndDropEnabled: false,
      loadingText: '',
    })
    nvRef.current = nv
    setStatus('loading')
    ;(async () => {
      try {
        await nv.attachToCanvas(canvasRef.current!)
        const w = layout === 'render' ? RENDER_WINDOW : WINDOWS.find((x) => x.id === windowId) ?? WINDOWS[0]
        // Build images from in-memory buffers. Niivue.loadVolumes() drops the `buffer` option and
        // fetches the url instead, so create NVImages directly and add them.
        const images: NVImage[] = []
        if (ct) {
          images.push(await NVImage.loadFromUrl({ url: 'ct.nii.gz', name: 'ct.nii.gz', buffer: await ct.arrayBuffer(), colormap: 'gray', cal_min: w.min, cal_max: w.max }))
        }
        if (mask) {
          images.push(await NVImage.loadFromUrl({ url: 'mask.nii.gz', name: 'mask.nii.gz', buffer: await mask.arrayBuffer(), opacity: ct ? maskOpacity : 1 }))
        }
        if (images.length === 0) throw new Error('nothing to show')
        if (cancelled) return
        images.forEach((img) => nv.addVolume(img))
        if (maskIdx >= 0) nv.volumes[maskIdx].setColormapLabel(niivueLabelColormap(labels))
        nv.setInterpolation(false)
        nv.onLocationChange = (loc: unknown) => {
          const d = loc as { mm: number[]; vox: number[]; values: { value: number }[] }
          onLocationRef.current?.({
            mm: Array.from(d.mm).slice(0, 3),
            vox: Array.from(d.vox),
            hu: ct ? d.values?.[0]?.value ?? null : null,
            label: maskIdx >= 0 ? d.values?.[maskIdx]?.value ?? null : null,
          })
        }
        applyLayout(nv, layout)
        nv.updateGLVolume()
        nv.createOnLocationChange()
        setStatus('ready')
      } catch (e) {
        if (!cancelled) {
          setError((e as Error).message)
          setStatus('error')
        }
      }
    })()
    return () => {
      cancelled = true
      nv.cleanup?.()
      nvRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ct, mask])

  useEffect(() => {
    const nv = nvRef.current
    if (nv && status === 'ready' && nv.volumes.length) applyLayout(nv, layout)
  }, [layout, status])

  useEffect(() => {
    const nv = nvRef.current
    if (!nv || status !== 'ready' || !ct || nv.volumes.length < 1) return
    const w = layout === 'render' ? RENDER_WINDOW : WINDOWS.find((x) => x.id === windowId) ?? WINDOWS[0]
    nv.volumes[0].cal_min = w.min
    nv.volumes[0].cal_max = w.max
    nv.updateGLVolume()
  }, [windowId, layout, status, ct])

  useEffect(() => {
    const nv = nvRef.current
    if (!nv || status !== 'ready' || maskIdx < 0 || nv.volumes.length <= maskIdx) return
    nv.setOpacity(maskIdx, maskVisible ? (ct ? maskOpacity : 1) : 0)
  }, [maskOpacity, maskVisible, status, maskIdx, ct])

  useImperativeHandle(ref, () => ({
    jumpToMm(mm) {
      const nv = nvRef.current
      if (!nv || status !== 'ready' || !nv.volumes.length) return
      nv.scene.crosshairPos = nv.mm2frac(Float32Array.from(mm))
      nv.createOnLocationChange()
      nv.drawScene()
    },
    saveScreenshot(fileName) {
      nvRef.current?.saveScene(fileName)
    },
  }), [status])

  return (
    <div className="canvas-wrap">
      <canvas ref={canvasRef} />
      {status === 'loading' && <div className="overlay-msg">Loading images…</div>}
      {status === 'error' && <div className="overlay-msg danger">Failed to load images: {error}</div>}
    </div>
  )
}

function applyLayout(nv: Niivue, layout: Layout) {
  if (layout === 'mpr') {
    nv.opts.multiplanarForceRender = false
    nv.opts.multiplanarShowRender = SHOW_RENDER.NEVER // 3D has its own tab with a bone window
    nv.setMultiplanarLayout(0) // auto: a row on wide screens, a grid on tall ones
    nv.setSliceType(SLICE_TYPE.MULTIPLANAR)
  } else {
    nv.setSliceType(SLICE[layout])
  }
}
