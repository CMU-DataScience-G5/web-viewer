#!/usr/bin/env python3
"""Local stand-in for the gateway API, for developing the frontend without the GKE cluster.

Implements the same endpoints as services/gateway (docs/api_doc.md):
  GET  /healthz
  GET  /v1/tasks
  POST /v1/segment          {"volume_b64": ..., "task": ...}
  GET  /v1/results/{job_id}
plus a demo-case endpoint used by the upload page's "Load demo case" button:
  GET  /mock/sample         serves --sample

"Segmentation": if the uploaded CT is byte-identical to a file in --images and a mask with the
same name exists in --masks (e.g. the MSD Task06 ground truth), that mask is returned. Otherwise a
synthetic ~30 mm sphere is placed near the volume centre. Nothing is a real model prediction.

Needs numpy and nibabel:  pip install numpy nibabel
Example (MSD data from the Swin-UNETR project):
  python mock/mock_server.py --images ../Swin-UNETR/data/images --masks ../Swin-UNETR/data/masks \
      --sample ../Swin-UNETR/data/images/lung_095.nii.gz
"""

import argparse
import base64
import gzip
import hashlib
import io
import json
import os
import tempfile
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import nibabel as nib
import numpy as np

TASKS = {
    "default": "lung_cancer",
    "tasks": {
        "lung_cancer": {"0": "background", "1": "cancer"},
        "lung_lobes": {"0": "background", "1": "right upper", "2": "right middle", "3": "right lower", "4": "left upper", "5": "left lower"},
        "lungs_covid": {"0": "background", "1": "left lung", "2": "right lung", "3": "infection"},
    },
}


def synthetic_mask(nii_gz: bytes) -> bytes:
    with tempfile.NamedTemporaryFile(suffix=".nii.gz") as f:
        f.write(nii_gz)
        f.flush()
        img = nib.load(f.name)
        shape = img.shape[:3]
        spacing = np.sqrt((img.affine[:3, :3] ** 2).sum(0))
        centre = np.array(shape) * np.array([0.62, 0.55, 0.6])
        grid = np.ogrid[: shape[0], : shape[1], : shape[2]]
        dist2 = sum(((g - c) * s) ** 2 for g, c, s in zip(grid, centre, spacing))
        mask = (dist2 <= 15.0**2).astype(np.uint8)
        hdr = img.header.copy()
        hdr.set_data_dtype(np.uint8)
        hdr.set_slope_inter(1, 0)
        out = io.BytesIO()
        nib.Nifti1Image(mask, img.affine, hdr).to_file_map({"image": nib.FileHolder(fileobj=out), "header": nib.FileHolder(fileobj=out)})
        return gzip.compress(out.getvalue())


class Server(ThreadingHTTPServer):
    def __init__(self, addr, args):
        super().__init__(addr, Handler)
        self.args = args
        self.results = {}  # job_id -> mask bytes (.nii.gz)
        self.by_size = {}
        if args.images and os.path.isdir(args.images):
            for name in os.listdir(args.images):
                if name.endswith(".nii.gz") and not name.startswith("._"):
                    path = os.path.join(args.images, name)
                    self.by_size.setdefault(os.path.getsize(path), []).append(path)

    def ground_truth_for(self, nii_gz: bytes):
        digest = hashlib.sha1(nii_gz).hexdigest()
        for path in self.by_size.get(len(nii_gz), []):
            if hashlib.sha1(open(path, "rb").read()).hexdigest() == digest:
                mask_path = os.path.join(self.args.masks or "", os.path.basename(path))
                if os.path.exists(mask_path):
                    return open(mask_path, "rb").read(), os.path.basename(path)
        return None, None


class Handler(BaseHTTPRequestHandler):
    server: Server

    def log_message(self, fmt, *a):
        print(f"[mock] {self.command} {self.path} -> {fmt % a}", flush=True)

    def _send(self, status, body=b"", ctype="application/json", extra=None):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status, obj):
        self._send(status, json.dumps(obj).encode())

    def _authorized(self):
        key = self.headers.get("x-api-key") or ""
        auth = self.headers.get("authorization", "")
        if not key and auth.lower().startswith("bearer "):
            key = auth[7:]
        if key != self.server.args.api_key:
            self._json(401, {"detail": "invalid or missing API key"})
            return False
        return True

    def do_OPTIONS(self):
        self._send(204, extra={"Access-Control-Allow-Headers": "X-API-Key, Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS"})

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if self.path == "/healthz":
            return self._json(200, {"status": "ok"})
        if self.path == "/mock/sample":
            sample = self.server.args.sample
            if not sample or not os.path.exists(sample):
                return self._json(404, {"detail": "no --sample configured"})
            return self._send(200, open(sample, "rb").read(), "application/gzip", {"X-File-Name": os.path.basename(sample)})
        if not self.path.startswith("/v1/"):
            return self._json(404, {"detail": "Not Found"})
        if not self._authorized():
            return
        if self.path == "/v1/tasks":
            return self._json(200, TASKS)
        if self.path.startswith("/v1/results/"):
            job_id = self.path.rsplit("/", 1)[-1]
            if not job_id.isalnum():
                return self._json(400, {"detail": "invalid job id"})
            mask = self.server.results.get(job_id)
            if mask is None:
                return self._json(404, {"detail": "job not found"})
            return self._json(200, {"job_id": job_id, "mask_uri": f"mock://masks/{job_id}/mask.nii.gz", "mask_b64": base64.b64encode(mask).decode()})
        self._json(404, {"detail": "Not Found"})

    def do_POST(self):
        if self.path != "/v1/segment":
            return self._json(404, {"detail": "Not Found"})
        if not self._authorized():
            return
        start = time.perf_counter()
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("content-length") or 0)))
            task = body.get("task") or TASKS["default"]
            if task not in TASKS["tasks"]:
                return self._json(400, {"detail": f"unknown task {task!r}; available: {sorted(TASKS['tasks'])}"})
            raw = base64.b64decode(body["volume_b64"], validate=True)
        except (ValueError, KeyError) as e:
            return self._json(400, {"detail": f"bad request: {e}"})
        nii_gz = raw if raw[:2] == b"\x1f\x8b" else gzip.compress(raw)
        mask, matched = self.server.ground_truth_for(nii_gz) if task == "lung_cancer" else (None, None)
        try:
            mask = mask or synthetic_mask(nii_gz)
        except Exception as e:  # noqa: BLE001
            return self._json(400, {"detail": f"could not decode NIfTI volume: {e}"})
        time.sleep(self.server.args.delay)
        job_id = uuid.uuid4().hex
        self.server.results[job_id] = mask
        with tempfile.NamedTemporaryFile(suffix=".nii.gz") as f:
            f.write(mask)
            f.flush()
            arr = np.asarray(nib.load(f.name).dataobj)
        labels = TASKS["tasks"][task]
        ids, counts = np.unique(arr, return_counts=True)
        print(f"[mock] job {job_id} task={task} source={'ground truth ' + matched if matched else 'synthetic sphere'}", flush=True)
        self._json(200, {
            "job_id": job_id,
            "task": task,
            "shape": list(arr.shape),
            "labels": labels,
            "voxels_per_label": {labels.get(str(int(i)), str(int(i))): int(c) for i, c in zip(ids, counts) if i > 0},
            "mask_uri": f"mock://masks/{job_id}/mask.nii.gz",
            "mask_b64": base64.b64encode(mask).decode(),
            "seconds": round(time.perf_counter() - start, 2),
        })


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--api-key", default=os.environ.get("MOCK_API_KEY", "dev"))
    p.add_argument("--images", help="directory of CT .nii.gz files with known masks")
    p.add_argument("--masks", help="directory of masks with the same file names")
    p.add_argument("--sample", help="CT served at /mock/sample for the demo button")
    p.add_argument("--delay", type=float, default=3.0, help="seconds to wait, to simulate GPU time")
    args = p.parse_args()
    server = Server(("127.0.0.1", args.port), args)
    print(f"[mock] http://127.0.0.1:{args.port}  api key: {args.api_key}  known CTs: {sum(map(len, server.by_size.values()))}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
