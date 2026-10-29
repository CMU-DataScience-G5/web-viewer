// Client for the gateway's public API (see docs/api_doc.md).

import { loadSettings } from './settings'

export type TasksResponse = { default: string; tasks: Record<string, Record<string, string>> }

export type SegmentResponse = {
  job_id: string
  task: string
  shape: number[]
  labels: Record<string, string>
  voxels_per_label: Record<string, number>
  mask_uri: string
  mask_b64: string
  seconds: number
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const HINTS: Record<number, string> = {
  401: 'Invalid or missing API key. Set it in Settings.',
  404: 'Job not found (results are kept for 30 days).',
  413: 'File too large. Upload a compressed .nii.gz.',
  502: 'Backend temporarily unavailable. Try again shortly.',
  503: 'Model not ready yet (takes 5–10 min after a GPU restart). Try again shortly.',
  504: 'Backend timed out. Try again shortly.',
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { apiBase, apiKey } = loadSettings()
  let resp: Response
  try {
    resp = await fetch(`${apiBase}${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), 'X-API-Key': apiKey, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ApiError(0, `Cannot reach the API (${apiBase || 'this site'}). Check the address, the network, or CORS settings.`)
  }
  if (!resp.ok) {
    let detail = ''
    try {
      const body = await resp.json()
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch {
      // non-JSON error page from the load balancer
    }
    const hint = HINTS[resp.status] ?? ''
    // Skip the server's detail when it only repeats the hint (e.g. 401 "invalid or missing API key").
    const extra = detail && !hint.toLowerCase().includes(detail.toLowerCase()) ? ` · ${detail}` : ''
    throw new ApiError(resp.status, `${resp.status} ${hint}${extra}`)
  }
  return resp.json() as Promise<T>
}

export const getTasks = () => request<TasksResponse>('/v1/tasks')

export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const url = reader.result as string
      resolve(url.slice(url.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export async function segment(volume: Blob, task: string, signal?: AbortSignal): Promise<SegmentResponse> {
  const volume_b64 = await fileToBase64(volume)
  return request<SegmentResponse>('/v1/segment', { method: 'POST', body: JSON.stringify({ volume_b64, task }), signal })
}

export const getResult = (jobId: string) =>
  request<{ job_id: string; mask_uri: string; mask_b64: string }>(`/v1/results/${encodeURIComponent(jobId)}`)

export function base64ToBlob(b64: string, type = 'application/gzip'): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}
