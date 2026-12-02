<img src="src/assets/brand/lordphone-view-logo.webp" alt="Lordphone View" width="420" />

# Lordphone View: web frontend

A browser UI for the segmentation API: upload a CT, view the result in 2D/3D, read a report, and reopen past cases. It is a static React + [NiiVue](https://github.com/niivue/niivue) app that calls the gateway's existing `/v1/*` endpoints ([API docs](https://github.com/CMU-DataScience-G5/cloud_infra/blob/main/docs/api_doc.md)). The backend (GKE gateway → controller → Triton) lives in [CMU-DataScience-G5/cloud_infra](https://github.com/CMU-DataScience-G5/cloud_infra).

| Page | What it does |
|---|---|
| **Home** | Landing page: what the app does, the three models, how it works. |
| **New scan** | Drag and drop a `.nii.gz` / `.nii` CT, pick a model from `/v1/tasks`, and start `/v1/segment`. **View original** shows the chosen CT in three planes before you run it. The request runs in the background and the app moves to the run page. |
| **Run** (`#/run/<id>`) | Where you wait: the original CT in axial, coronal and sagittal slices, with the run's progress on top. When the job finishes, the same strip opens the segmentation. Also reachable from a running job's **View original** button in Cases. |
| **Cases** | Running jobs with live progress on top, past segmentations below (kept in this browser's IndexedDB, including the uploaded CT, because the API returns masks but not CTs). Import a job by ID (`/v1/results/{job_id}`) and attach its CT later. |
| **Viewer** | NiiVue three-plane view, single planes, and 3D (bone + segmentation). Lung / mediastinum / model / bone windows, mask opacity and toggle, live crosshair readout (mm, voxel, HU, class). The lesion list jumps the crosshair to each lesion. Download the mask or a screenshot. |
| **Report** | Scan info, per-class volume, and a lesion table (volume, axis-aligned extent, centroid, slice range, mean HU). Print / save as PDF, export CSV or JSON. |
| **Settings** | API base URL and API key (kept in `localStorage`), connection test, local storage usage. |

A segmentation takes up to ~4 minutes, so it does not block the page: `src/lib/runs.ts` holds the request outside any page component. While it runs you can look through the original CT on the run page or open past cases; the top bar shows a timer on every page, and a toast announces the result. The request lives in the tab's memory, so reloading the tab stops waiting for it (the job still finishes on the server).

The report is computed in the browser (a Web Worker) from the mask and the CT. Lesions are 26-connected components per class. Components under 0.05 mL are hidden by default but kept in the exports.

## Run locally

```bash
cd frontend
npm install
```

**Against the real gateway.** The dev server proxies `/v1` to the gateway, so the browser sees one origin and no CORS setup is needed:

```bash
VITE_PROXY_TARGET=$(cd <path-to>/cloud_infra/terraform/2-platform && terraform output -raw gateway_url) npm run dev
```

Open http://localhost:5173, go to **Settings**, leave the API address empty, and paste the key from `terraform output -raw api_key`.

**Without the cluster: mock API.** `mock/mock_server.py` implements the same endpoints. If the uploaded CT is byte-identical to a file in `--images`, it returns the matching ground-truth mask from `--masks`; otherwise it returns a synthetic sphere. Nothing is a real prediction. It needs `numpy` and `nibabel`.

```bash
python mock/mock_server.py --images <msd>/imagesTr --masks <msd>/labelsTr \
    --sample <msd>/imagesTr/lung_095.nii.gz                 # API key: dev
npm run dev                                                 # proxies to 127.0.0.1:8000 by default
```

`--sample` enables the **Load demo case** button on the upload page in development.

## Build and host

```bash
npm run build      # type-checks, then writes static files to dist/
```

`dist/` is plain static files: serve it from a GCS bucket, Firebase Hosting, nginx, or anything else. Routing uses `#/...` hashes, so no server-side rewrites are needed.

If the frontend is on a different origin than the API:

1. Allow it in the gateway: set `cors_allow_origins = ["https://your-frontend.example"]` in `cloud_infra/terraform/2-platform/terraform.tfvars`, rebuild the gateway image, and apply. CORS is off by default.
2. Enter the gateway URL as the API address in **Settings**.
3. Serve the API over HTTPS (the `domain` variable). An HTTPS page cannot call a plain-HTTP API; the browser blocks it as mixed content.

## Limits

- **Input:** NIfTI only, because that is what the API accepts. Convert DICOM first (for example with `dcm2niix`).
- **Auth:** the API key sits in `localStorage` in plain text. That is fine for a demo or personal use. For real users, put proper login in front of the gateway (IAP or OIDC) instead of shared keys.
- **Long requests:** `/v1/segment` is synchronous (~4 min). The run page shows the original CT while you wait, and you can browse other pages, but keep the tab open and do not reload it. If the request drops, the job still finishes server-side; import it by job ID if you have it.
- **Local storage:** history lives in one browser and is lost if site data is cleared. CTs are 30–80 MB each.
- **Measurements:** the "max axis" size is the axis-aligned extent, not a RECIST diameter. Research use only, not for diagnosis.
