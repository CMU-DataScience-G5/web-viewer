// Segmentation runs in progress. /v1/segment is one long synchronous request (up to ~4 minutes),
// so the request lives here, outside any page: the user can look through the original CT on the
// run page, browse past cases, and come back. Runs are in memory only; reloading the tab drops the waiting request
// (the job still finishes on the server and can be imported by Job ID).

import { useEffect, useState, useSyncExternalStore } from 'react'
import { ApiError, base64ToBlob, segment } from './api'
import { putJob } from './db'
import { computeReport } from './report'

export type Run = {
  id: string // local id; the server's job id is only known when the request returns
  file: File // kept so the original CT can be viewed while waiting
  fileName: string
  fileSize: number
  task: string
  startedAt: number
  phase: 'running' | 'saving' | 'done' | 'error'
  finishedAt?: number
  jobId?: string
  error?: string
  toast: boolean // still to be announced by a toast
}

let runs: Run[] = []
const listeners = new Set<() => void>()
const controllers = new Map<string, AbortController>()

const isActive = (r: Run) => r.phase === 'running' || r.phase === 'saving'

function warnBeforeUnload(e: BeforeUnloadEvent) {
  e.preventDefault()
}

function set(next: Run[]) {
  runs = next
  if (runs.some(isActive)) window.addEventListener('beforeunload', warnBeforeUnload)
  else window.removeEventListener('beforeunload', warnBeforeUnload)
  listeners.forEach((fn) => fn())
}

const patch = (id: string, p: Partial<Run>) => set(runs.map((r) => (r.id === id ? { ...r, ...p } : r)))

/** Starts a segmentation in the background and returns its local run id. */
export function startRun(file: File, task: string): string {
  // Not crypto.randomUUID(): that needs a secure context, and a demo may be served over plain HTTP.
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const controller = new AbortController()
  controllers.set(id, controller)
  set([{ id, file, fileName: file.name, fileSize: file.size, task, startedAt: Date.now(), phase: 'running', toast: false }, ...runs])
  ;(async () => {
    try {
      const res = await segment(file, task, controller.signal)
      patch(id, { phase: 'saving' })
      const mask = base64ToBlob(res.mask_b64)
      let report
      try {
        report = await computeReport(mask, file, res.labels)
      } catch {
        report = undefined // the viewer recomputes on open
      }
      await putJob({
        jobId: res.job_id,
        createdAt: Date.now(),
        fileName: file.name,
        task: res.task,
        labels: res.labels,
        shape: res.shape,
        seconds: res.seconds,
        voxelsPerLabel: res.voxels_per_label,
        ct: file,
        mask,
        report,
      })
      patch(id, { phase: 'done', jobId: res.job_id, finishedAt: Date.now(), toast: true })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return // cancelRun already removed it
      const error = e instanceof ApiError ? e.message : `Something went wrong: ${(e as Error).message}`
      patch(id, { phase: 'error', error, finishedAt: Date.now(), toast: true })
    } finally {
      controllers.delete(id)
    }
  })()
  return id
}

/** Stops waiting for a run. The job still finishes on the server. */
export function cancelRun(id: string) {
  controllers.get(id)?.abort()
  set(runs.filter((r) => r.id !== id))
}

/** Removes a finished or failed run from the list. */
export const dismissRun = (id: string) => set(runs.filter((r) => r.id !== id))

export const dismissToast = (id: string) => patch(id, { toast: false })

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export const useRuns = () => useSyncExternalStore(subscribe, () => runs)

export const useRun = (id: string) => useRuns().find((r) => r.id === id)

export const activeRuns = (list: Run[]) => list.filter(isActive)

/** Re-renders every `ms` while `on`, for elapsed-time displays. */
export function useTick(on: boolean, ms = 500) {
  const [, setN] = useState(0)
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => setN((n) => n + 1), ms)
    return () => clearInterval(t)
  }, [on, ms])
}
