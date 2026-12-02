// Display names, short descriptions and measured run times for the tasks the API serves.
// The list of tasks and their classes always comes from /v1/tasks; this only adds presentation.

type TaskInfo = { title: string; blurb: string; seconds: number; color: string }

// Seconds are measured server time per case on one L4 GPU; they drive the progress bars.
const TASK_INFO: Record<string, TaskInfo> = {
  lung_cancer: { title: 'Lung cancer', blurb: 'Finds and outlines lung tumors.', seconds: 240, color: '#ff5d5d' },
  lung_lobes: { title: 'Lung lobes', blurb: 'Splits the lungs into their five lobes.', seconds: 15, color: '#45d0ff' },
  lungs_covid: { title: 'COVID-19', blurb: 'Left lung, right lung and infected regions.', seconds: 105, color: '#ffc94a' },
}

const SLOWEST = 240

export const taskTitle = (task: string) => TASK_INFO[task]?.title ?? task
export const taskBlurb = (task: string) => TASK_INFO[task]?.blurb ?? ''
/** Unknown tasks fall back to the slowest known one, so the bar never finishes early. */
export const expectedSeconds = (task: string) => TASK_INFO[task]?.seconds ?? SLOWEST
/** Accent color that identifies a task in lists and badges. */
export const taskColor = (task: string) => TASK_INFO[task]?.color ?? '#a78bfa'
