// Report types and a promise wrapper around the report worker.

export type Lesion = {
  id: number
  label: number
  name: string
  voxels: number
  ml: number
  centroidMm: [number, number, number] // world (scanner) coordinates from the NIfTI affine
  centroidVox: [number, number, number]
  extentMm: [number, number, number] // world-axis bounding box size
  maxAxisMm: number // largest of extentMm: a rough size, not a RECIST diameter
  sliceRange: [number, number] // voxel index range along the third axis
  meanHU: number | null
  maxHU: number | null
}

export type Report = {
  shape: [number, number, number]
  spacingMm: [number, number, number]
  voxelMl: number
  perLabel: { label: number; name: string; voxels: number; ml: number; components: number }[]
  lesions: Lesion[] // sorted by volume, largest first
  hasCt: boolean
  computedAt: number
}

type WorkerReply = { ok: true; report: Report } | { ok: false; error: string }

export function computeReport(mask: Blob, ct: Blob | undefined, labels: Record<string, string>): Promise<Report> {
  return new Promise(async (resolve, reject) => {
    const worker = new Worker(new URL('../workers/report.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<WorkerReply>) => {
      worker.terminate()
      if (e.data.ok) resolve(e.data.report)
      else reject(new Error(e.data.error))
    }
    worker.onerror = (e) => {
      worker.terminate()
      reject(new Error(e.message || 'report worker failed'))
    }
    const maskBuf = await mask.arrayBuffer()
    const ctBuf = ct ? await ct.arrayBuffer() : undefined
    worker.postMessage({ mask: maskBuf, ct: ctBuf, labels }, ctBuf ? [maskBuf, ctBuf] : [maskBuf])
  })
}

// Smallest components are usually speckle; the UI hides them by default but keeps them in the data.
export const DEFAULT_MIN_LESION_ML = 0.05
