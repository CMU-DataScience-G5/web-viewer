// Overlay colors per class id. The UI is monochrome; the mask is the one place color carries meaning.

const PALETTE: [number, number, number][] = [
  [0, 0, 0], // 0 background (transparent)
  [255, 72, 72], // 1  e.g. cancer / right upper lobe
  [255, 196, 64], // 2
  [72, 200, 255], // 3
  [140, 230, 120], // 4
  [200, 130, 255], // 5
  [255, 140, 200], // 6
]

export function labelRgb(label: number): [number, number, number] {
  return PALETTE[label] ?? PALETTE[((label - 1) % (PALETTE.length - 1)) + 1]
}

export const labelCss = (label: number) => `rgb(${labelRgb(label).join(',')})`

/** NiiVue label colormap (ColorMap with I = class ids). */
export function niivueLabelColormap(labels: Record<string, string>) {
  const ids = Object.keys(labels).map(Number).sort((a, b) => a - b)
  const max = Math.max(1, ...ids)
  const R: number[] = [], G: number[] = [], B: number[] = [], A: number[] = [], I: number[] = [], names: string[] = []
  for (let i = 0; i <= max; i++) {
    const [r, g, b] = labelRgb(i)
    R.push(r), G.push(g), B.push(b), A.push(i === 0 ? 0 : 255), I.push(i)
    names.push(labels[String(i)] ?? `label ${i}`)
  }
  return { R, G, B, A, I, labels: names }
}
