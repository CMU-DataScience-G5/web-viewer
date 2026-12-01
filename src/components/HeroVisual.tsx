/** Landing-page illustration: a stylized axial chest slice with a segmentation overlay. Not real data. */
export default function HeroVisual() {
  const lung = 'M150 118C96 128 70 198 84 270c9 46 64 62 110 36 31-19 41-76 34-126-6-45-33-69-78-62Z'
  return (
    <div className="hero-visual" role="img" aria-label="Illustration of a chest CT slice with colored segmentation masks">
      <div className="hv-frame">
        <div className="hv-bar">
          <span className="hv-dots" aria-hidden>
            <i /> <i /> <i />
          </span>
          <span className="hv-tabs" aria-hidden>
            <b className="on">Axial</b>
            <b>Coronal</b>
            <b>Sagittal</b>
            <b>3D</b>
          </span>
          <span className="hv-tag">illustration</span>
        </div>
        <div className="hv-stage">
          <svg viewBox="0 0 520 420" aria-hidden>
            <defs>
              <clipPath id="hv-l">
                <path d={lung} />
              </clipPath>
              <clipPath id="hv-r">
                <path d={lung} transform="translate(520 0) scale(-1 1)" />
              </clipPath>
              <radialGradient id="hv-body" cx="50%" cy="45%" r="60%">
                <stop offset="0" stopColor="#2a3350" />
                <stop offset="1" stopColor="#141a2e" />
              </radialGradient>
              <linearGradient id="hv-scan" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ff8f3f" stopOpacity="0" />
                <stop offset="1" stopColor="#ff8f3f" stopOpacity="0.5" />
              </linearGradient>
              <filter id="hv-glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="7" />
              </filter>
            </defs>

            {/* body, ribs, heart, spine */}
            <ellipse cx="260" cy="212" rx="222" ry="170" fill="url(#hv-body)" stroke="#39456b" strokeWidth="1.5" />
            <ellipse cx="260" cy="212" rx="203" ry="152" fill="none" stroke="#dfe5f5" strokeOpacity="0.5" strokeWidth="8" strokeDasharray="30 24" strokeLinecap="round" />
            <ellipse cx="282" cy="236" rx="58" ry="50" fill="#3a4568" />
            <circle cx="260" cy="338" r="24" fill="#e6eaf6" fillOpacity="0.9" />
            <circle cx="260" cy="338" r="9" fill="#39456b" />

            {/* lungs: dark air */}
            <path d={lung} fill="#05070d" />
            <path d={lung} transform="translate(520 0) scale(-1 1)" fill="#05070d" />

            {/* viewer-left lung: lung mask with infection patches */}
            <g clipPath="url(#hv-l)" className="hv-mask">
              <rect x="60" y="100" width="190" height="240" fill="#8ce678" fillOpacity="0.4" />
              <ellipse cx="118" cy="262" rx="34" ry="24" fill="#48c8ff" />
              <ellipse cx="182" cy="168" rx="22" ry="17" fill="#48c8ff" />
              <ellipse cx="170" cy="290" rx="16" ry="11" fill="#48c8ff" />
            </g>
            {/* viewer-right lung: lung + lesion */}
            <g clipPath="url(#hv-r)" className="hv-mask">
              <rect x="270" y="100" width="190" height="240" fill="#ffc440" fillOpacity="0.32" />
            </g>
            <path d={lung} fill="none" stroke="#ffffff" strokeOpacity="0.25" />
            <path d={lung} transform="translate(520 0) scale(-1 1)" fill="none" stroke="#ffffff" strokeOpacity="0.25" />

            <g className="hv-lesion">
              <path d="M372 196c14-9 34-5 42 9 7 13 2 31-12 38-15 8-36 3-43-12-6-13 1-28 13-35Z" fill="#ff4848" filter="url(#hv-glow)" opacity="0.7" />
              <path d="M372 196c14-9 34-5 42 9 7 13 2 31-12 38-15 8-36 3-43-12-6-13 1-28 13-35Z" fill="#ff4848" />
              <circle cx="388" cy="220" r="44" fill="none" stroke="#ff7a6b" strokeWidth="1.5" className="hv-ping" />
            </g>

            {/* crosshair through the lesion */}
            <path d="M388 40V400M30 220H490" stroke="#ffffff" strokeOpacity="0.28" strokeDasharray="3 6" />

            {/* scan sweep */}
            <rect x="30" y="-60" width="460" height="70" fill="url(#hv-scan)" className="hv-sweep" />
          </svg>

          <div className="hv-chip hv-chip-a">
            <i style={{ background: '#ff4848' }} /> Lesion 1 <b>3.2 mL</b>
          </div>
          <div className="hv-chip hv-chip-b">
            <i style={{ background: '#48c8ff' }} /> Infection <b>3 regions</b>
          </div>
          <div className="hv-chip hv-chip-c">
            HU <b>38</b> · class <b>cancer</b>
          </div>
        </div>
      </div>
    </div>
  )
}
