// Local history in IndexedDB. The API can return a past mask (/v1/results/{job_id}) but
// not the uploaded CT, so the CT is kept in the browser to reopen a case later.

import type { Report } from './report'

export type JobRecord = {
  jobId: string
  createdAt: number
  fileName: string
  task: string
  labels: Record<string, string>
  shape: number[]
  seconds: number
  voxelsPerLabel: Record<string, number>
  ct?: Blob // missing if the user imported a job by ID without its CT, or deleted it to save space
  mask: Blob
  report?: Report
}

const DB = 'ctseg'
const STORE = 'jobs'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'jobId' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export const putJob = (job: JobRecord) => tx('readwrite', (s) => s.put(job))
export const getJob = (jobId: string) => tx<JobRecord | undefined>('readonly', (s) => s.get(jobId))
export const deleteJob = (jobId: string) => tx('readwrite', (s) => s.delete(jobId))
export const clearJobs = () => tx('readwrite', (s) => s.clear())

export async function listJobs(): Promise<JobRecord[]> {
  const all = await tx<JobRecord[]>('readonly', (s) => s.getAll())
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export async function updateJob(jobId: string, patch: Partial<JobRecord>): Promise<void> {
  const job = await getJob(jobId)
  if (job) await putJob({ ...job, ...patch })
}
