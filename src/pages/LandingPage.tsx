import { useEffect, useState } from 'react'
import HeroVisual from '../components/HeroVisual'
import Logo, { Wordmark } from '../components/Logo'
import { listJobs } from '../lib/db'
import { fmtDuration } from '../lib/format'
import { labelCss } from '../lib/labels'
import { expectedSeconds, taskBlurb, taskColor, taskTitle } from '../lib/tasks'

// Shown before the API is connected; the upload page always uses the live list from /v1/tasks.
const MODELS: { task: string; classes: string[] }[] = [
  { task: 'lung_cancer', classes: ['cancer'] },
  { task: 'lung_lobes', classes: ['right upper', 'right middle', 'right lower', 'left upper', 'left lower'] },
  { task: 'lungs_covid', classes: ['left lung', 'right lung', 'infection'] },
]

const STEPS = [
  { n: '01', title: 'Upload a CT', text: 'Drop a 3D chest CT in NIfTI format and pick a model. Nothing to install.' },
  { n: '02', title: 'The GPU does the work', text: 'A Swin UNETR model segments the scan on a cloud GPU. Look through the original scan while it runs.' },
  { n: '03', title: 'Review and report', text: 'Inspect the mask in 2D and 3D, jump from lesion to lesion, and export the measurements.' },
]

const FEATURES = [
  { title: '2D and 3D viewer', text: 'Three planes and a 3D rendering, with the mask overlaid on the CT at the opacity you choose.' },
  { title: 'Every voxel explained', text: 'Point anywhere to read its position, density (HU) and predicted class.' },
  { title: 'Lesion-level measurements', text: 'Volume, size, location and mean density for each lesion, computed in your browser.' },
  { title: 'Reports you can share', text: 'Print to PDF, or export the numbers as CSV or JSON.' },
  { title: 'Your cases stay with you', text: 'History is stored in this browser. Reopen any case without uploading it again.' },
  { title: 'See what the model sees', text: 'Switch between lung, mediastinum and bone windows, or the exact window the model was trained on.' },
]

const PIPELINE = ['Browser', 'API gateway', 'Controller', 'Triton · NVIDIA L4']

export default function LandingPage() {
  const [cases, setCases] = useState(0)
  useEffect(() => {
    listJobs().then((j) => setCases(j.length)).catch(() => {})
  }, [])

  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-glow" aria-hidden />
        <div className="hero-copy">
          <span className="eyebrow">
            <i /> Swin UNETR · cloud GPU · research preview
          </span>
          <h1>
            Chest CT segmentation, <span className="grad-text">measured in minutes.</span>
          </h1>
          <p className="lede">
            Upload a 3D CT scan and get tumor, lobe or COVID-19 infection masks from a transformer model running on a cloud GPU. Review them in
            2D and 3D, then export a quantitative report.
          </p>
          <div className="hero-cta">
            <a className="btn btn-primary btn-lg" href="#/upload">
              Start a segmentation <span aria-hidden>→</span>
            </a>
            <a className="btn btn-lg" href="#/history">
              {cases > 0 ? `Open your ${cases} case${cases === 1 ? '' : 's'}` : 'Browse cases'}
            </a>
          </div>
          <dl className="hero-stats">
            <div>
              <dt>3</dt>
              <dd>segmentation models</dd>
            </div>
            <div>
              <dt>15 s – 4 min</dt>
              <dd>per scan on one L4 GPU</dd>
            </div>
            <div>
              <dt>2D + 3D</dt>
              <dd>review in the browser</dd>
            </div>
          </dl>
        </div>
        <HeroVisual />
      </section>

      <section className="band">
        <header className="band-head">
          <span className="kicker">Models</span>
          <h2>Three models, one upload</h2>
          <p>Pick the question you want answered. Each model returns a mask on the original CT grid.</p>
        </header>
        <div className="model-grid">
          {MODELS.map((m) => (
            <a key={m.task} className="model-card" href="#/upload" style={{ '--task': taskColor(m.task) } as React.CSSProperties}>
              <span className="model-time mono">~{fmtDuration(expectedSeconds(m.task))}</span>
              <h3>{taskTitle(m.task)}</h3>
              <p>{taskBlurb(m.task)}</p>
              <div className="chips">
                {m.classes.map((c, i) => (
                  <span key={c} className="chip">
                    <i style={{ background: labelCss(i + 1) }} />
                    {c}
                  </span>
                ))}
              </div>
            </a>
          ))}
        </div>
      </section>

      <section className="band">
        <header className="band-head">
          <span className="kicker">How it works</span>
          <h2>From scan to numbers in three steps</h2>
        </header>
        <ol className="steps-grid">
          {STEPS.map((s) => (
            <li key={s.n}>
              <span className="step-n">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="pipeline" aria-label="Request path">
          {PIPELINE.map((p, i) => (
            <span key={p} className="pipe-node">
              {i > 0 && <span className="pipe-arrow" aria-hidden />}
              {p}
            </span>
          ))}
        </div>
      </section>

      <section className="band">
        <header className="band-head">
          <span className="kicker">Review</span>
          <h2>Built for looking closely</h2>
        </header>
        <div className="feature-grid">
          {FEATURES.map((f, i) => (
            <div key={f.title} className="feature">
              <span className="feature-n mono">{String(i + 1).padStart(2, '0')}</span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="cta-band">
        <h2>Ready when your scan is.</h2>
        <p>Bring a NIfTI file. The fastest model answers in about 15 seconds.</p>
        <a className="btn btn-primary btn-lg" href="#/upload">
          Start a segmentation <span aria-hidden>→</span>
        </a>
      </section>

      <footer className="footer">
        <span className="brand">
          <Logo height={34} /> <Wordmark />
        </span>
        <span>Research and teaching use only. Not a medical device and not a basis for diagnosis.</span>
        <a href="#/settings">Connect the API</a>
      </footer>
    </div>
  )
}
