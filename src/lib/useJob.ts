// Loads a job from local history, computing (and caching) its report when needed.

import { useCallback, useEffect, useState } from 'react'
import * as nifti from 'nifti-reader-js'
import { getJob, updateJob, type JobRecord } from './db'
import { computeReport } from './report'

export function useJob(jobId: string) {
  const [job, setJob] = useState<JobRecord | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  const [error, setError] = useState('')
  const [computing, setComputing] = useState(false)

  const refreshReport = useCallback(async (j: JobRecord) => {
    setComputing(true)
    try {
      const report = await computeReport(j.mask, j.ct, j.labels)
      await updateJob(j.jobId, { report })
      setJob({ ...j, report })
    } catch (e) {
      setError(`Report computation failed: ${(e as Error).message}`)
    } finally {
      setComputing(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    getJob(jobId)
      .then((j) => {
        if (cancelled) return
        if (!j) return setState('missing')
        setJob(j)
        setState('ready')
        if (!j.report || (j.ct && !j.report.hasCt)) refreshReport(j)
      })
      .catch((e) => {
        setError((e as Error).message)
        setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [jobId, refreshReport])

  /** Attach the original CT to a job imported by ID (the API only returns masks). */
  const attachCt = useCallback(
    async (file: File) => {
      if (!job) return
      const buf = await file.arrayBuffer()
      const head = nifti.isCompressed(buf) ? await nifti.decompressHeaderAsync(buf) : buf
      const hdr = nifti.readHeader(head as ArrayBuffer)
      const dims = [hdr.dims[1], hdr.dims[2], hdr.dims[3]]
      if (dims.join() !== job.shape.join()) {
        throw new Error(`Size mismatch: the selected CT is ${dims.join('×')}, but this job's mask is ${job.shape.join('×')}`)
      }
      await updateJob(job.jobId, { ct: file, fileName: file.name })
      const next = { ...job, ct: file, fileName: file.name }
      setJob(next)
      await refreshReport(next)
    },
    [job, refreshReport],
  )

  return { job, state, error, computing, attachCt }
}
