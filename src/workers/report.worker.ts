/// <reference lib="webworker" />
// Computes the result report from the mask (and the CT, for HU statistics) off the main thread.
// The API guarantees the mask is on the same voxel grid as the CT, so both index identically.

import * as nifti from 'nifti-reader-js'
import type { Lesion, Report } from '../lib/report'

type Volume = { dims: [number, number, number]; data: ArrayLike<number>; affine: number[][]; slope: number; inter: number }

async function readNifti(buf: ArrayBuffer): Promise<Volume> {
  const raw = nifti.isCompressed(buf) ? await nifti.decompressAsync(buf) : buf
  if (!nifti.isNIFTI(raw)) throw new Error('not a NIfTI file')
  const hdr = nifti.readHeader(raw)
  const img = nifti.readImage(hdr, raw)
  const dims: [number, number, number] = [hdr.dims[1], hdr.dims[2], Math.max(1, hdr.dims[3])]
  const n = dims[0] * dims[1] * dims[2]
  const types: Record<number, [new (b: ArrayBuffer) => ArrayLike<number>, number, (v: DataView, o: number) => number]> = {
    2: [Uint8Array, 1, (v, o) => v.getUint8(o)],
    4: [Int16Array, 2, (v, o) => v.getInt16(o, false)],
    8: [Int32Array, 4, (v, o) => v.getInt32(o, false)],
    16: [Float32Array, 4, (v, o) => v.getFloat32(o, false)],
    64: [Float64Array, 8, (v, o) => v.getFloat64(o, false)],
    256: [Int8Array, 1, (v, o) => v.getInt8(o)],
    512: [Uint16Array, 2, (v, o) => v.getUint16(o, false)],
    768: [Uint32Array, 4, (v, o) => v.getUint32(o, false)],
  }
  const t = types[hdr.datatypeCode]
  if (!t) throw new Error(`unsupported NIfTI datatype ${hdr.datatypeCode}`)
  const [Ctor, size, readBE] = t
  let data: ArrayLike<number>
  if (hdr.littleEndian) {
    data = new Ctor(img.slice(0, n * size))
  } else {
    const view = new DataView(img)
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) out[i] = readBE(view, i * size)
    data = out
  }
  return { dims, data, affine: hdr.affine, slope: hdr.scl_slope || 1, inter: hdr.scl_slope ? hdr.scl_inter : 0 }
}

function compute(mask: Volume, ct: Volume | null, labelNames: Record<string, string>): Report {
  const [nx, ny, nz] = mask.dims
  const nxy = nx * ny
  const A = mask.affine
  const colNorm = (c: number) => Math.hypot(A[0][c], A[1][c], A[2][c])
  const spacing: [number, number, number] = [colNorm(0), colNorm(1), colNorm(2)]
  const det =
    A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
    A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
    A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0])
  const voxelMl = Math.abs(det) / 1000

  // Copy labels into a byte array that doubles as the "visited" marker (set to 0 once visited).
  const lab = new Uint8Array(mask.data.length)
  for (let i = 0; i < lab.length; i++) lab[i] = mask.data[i] > 0 ? Math.round(mask.data[i]) : 0
  const ctData = ct && ct.dims.join() === mask.dims.join() ? ct : null

  const counts = new Map<number, number>()
  const components = new Map<number, number>()
  const lesions: Lesion[] = []
  let queue = new Int32Array(1 << 16)

  for (let start = 0; start < lab.length; start++) {
    const label = lab[start]
    if (!label) continue
    lab[start] = 0
    let head = 0
    let tail = 0
    queue[tail++] = start
    let voxels = 0
    let si = 0, sj = 0, sk = 0, kMin = nz, kMax = -1
    let wMin = [Infinity, Infinity, Infinity]
    let wMax = [-Infinity, -Infinity, -Infinity]
    let huSum = 0, huMax = -Infinity
    while (head < tail) {
      const idx = queue[head++]
      const k = Math.floor(idx / nxy)
      const rem = idx - k * nxy
      const j = Math.floor(rem / nx)
      const i = rem - j * nx
      voxels++
      si += i, sj += j, sk += k
      if (k < kMin) kMin = k
      if (k > kMax) kMax = k
      for (let r = 0; r < 3; r++) {
        const w = A[r][0] * i + A[r][1] * j + A[r][2] * k + A[r][3]
        if (w < wMin[r]) wMin[r] = w
        if (w > wMax[r]) wMax[r] = w
      }
      if (ctData) {
        const hu = ctData.data[idx] * ctData.slope + ctData.inter
        huSum += hu
        if (hu > huMax) huMax = hu
      }
      for (let dk = -1; dk <= 1; dk++) {
        const kk = k + dk
        if (kk < 0 || kk >= nz) continue
        for (let dj = -1; dj <= 1; dj++) {
          const jj = j + dj
          if (jj < 0 || jj >= ny) continue
          for (let di = -1; di <= 1; di++) {
            const ii = i + di
            if (ii < 0 || ii >= nx) continue
            const nidx = ii + jj * nx + kk * nxy
            if (lab[nidx] !== label) continue
            lab[nidx] = 0
            if (tail === queue.length) {
              const bigger = new Int32Array(queue.length * 2)
              bigger.set(queue)
              queue = bigger
            }
            queue[tail++] = nidx
          }
        }
      }
    }
    counts.set(label, (counts.get(label) ?? 0) + voxels)
    components.set(label, (components.get(label) ?? 0) + 1)
    const ci = si / voxels, cj = sj / voxels, ck = sk / voxels
    const centroidMm = [0, 1, 2].map((r) => A[r][0] * ci + A[r][1] * cj + A[r][2] * ck + A[r][3]) as [number, number, number]
    // A voxel occupies one spacing along each axis, so add it to the centre-to-centre range.
    const extentMm = [0, 1, 2].map((r) => wMax[r] - wMin[r] + Math.abs(A[r][0]) + Math.abs(A[r][1]) + Math.abs(A[r][2])) as [number, number, number]
    lesions.push({
      id: 0,
      label,
      name: labelNames[String(label)] ?? `label ${label}`,
      voxels,
      ml: voxels * voxelMl,
      centroidMm,
      centroidVox: [ci, cj, ck],
      extentMm,
      maxAxisMm: Math.max(...extentMm),
      sliceRange: [kMin, kMax],
      meanHU: ctData ? huSum / voxels : null,
      maxHU: ctData ? huMax : null,
    })
  }

  lesions.sort((a, b) => b.voxels - a.voxels)
  lesions.forEach((l, i) => (l.id = i + 1))
  const perLabel = [...counts.keys()].sort((a, b) => a - b).map((label) => ({
    label,
    name: labelNames[String(label)] ?? `label ${label}`,
    voxels: counts.get(label)!,
    ml: counts.get(label)! * voxelMl,
    components: components.get(label)!,
  }))
  return { shape: [nx, ny, nz], spacingMm: spacing, voxelMl, perLabel, lesions, hasCt: !!ctData, computedAt: Date.now() }
}

self.onmessage = async (e: MessageEvent<{ mask: ArrayBuffer; ct?: ArrayBuffer; labels: Record<string, string> }>) => {
  try {
    const mask = await readNifti(e.data.mask)
    const ct = e.data.ct ? await readNifti(e.data.ct) : null
    self.postMessage({ ok: true, report: compute(mask, ct, e.data.labels) })
  } catch (err) {
    self.postMessage({ ok: false, error: (err as Error).message })
  }
}
