#!/usr/bin/env python3
"""MEMORİA automated release packager.

Produces a complete, portable, verifiable release bundle under
``dist-release/folio12-v1.0.0/`` and ``dist-release/folio12-v1.0.0.zip`` containing:

- Installable Python wheel (``almanac_core_py-1.0.0-py3-none-any.whl``) and sdist
- Installable TypeScript tarball (``folio12-almanac-core-1.0.0.tgz``)
- Compiled production Vite frontend bundle (``frontend-dist/``)
- FastAPI backend server files + ``requirements.txt``
- Multi-stage Docker deployment files (``docker/``, ``docker-compose.yml``)
- Mermaid architecture & UML diagrams (``docs/diagrams/``)
- Automated ``pdoc`` API documentation (when ``pdoc`` is installed)
- Cross-platform launchers (``install-and-run.sh`` and ``install-and-run.bat``)
- SHA-256 cryptographic manifest (``release-manifest.json``)
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import stat
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

RELEASE_VERSION = "1.0.0"
RELEASE_NAME = f"folio12-v{RELEASE_VERSION}"


def run_cmd(cmd: list[str], cwd: Path, check: bool = True) -> subprocess.CompletedProcess[str]:
    """Executes an external build command safely with ``shell=False``."""
    print(f"[build_release] $ {' '.join(cmd)}  (cwd={cwd})")
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        shell=False,
        check=check,
        text=True,
        capture_output=False,
    )


def sha256_file(path: Path) -> str:
    """Computes the lowercase SHA-256 hex digest of a file."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_launchers(release_dir: Path) -> None:
    """Generates one-command Unix/macOS and Windows install-and-run scripts."""
    sh_script = """#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "=== MEMORİA v1.0.0 — Automated Installer & Launcher ==="

if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  echo "Docker Compose detected. Starting full stack on http://localhost:8080 ..."
  docker compose up --build
  exit 0
fi

PYTHON_BIN="${PYTHON_BIN:-python3}"
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  echo "ERROR: python3 is required when Docker is unavailable." >&2
  exit 1
fi

"$PYTHON_BIN" -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install packages/python/almanac_core_py-*.whl
pip install -r backend/requirements.txt

echo "Starting MEMORİA FastAPI backend on http://127.0.0.1:8000 ..."
cd backend
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
"""
    sh_path = release_dir / "install-and-run.sh"
    sh_path.write_text(sh_script, encoding="utf-8")
    sh_path.chmod(sh_path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)

    bat_script = """@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo === MEMORİA v1.0.0 — Automated Installer ^& Launcher ===

where docker >nul 2>nul
if %ERRORLEVEL%==0 (
  echo Docker detected. Starting full stack via Docker Compose...
  docker compose up --build
  exit /b %ERRORLEVEL%
)

python -m venv .venv
call .venv\\Scripts\\activate.bat
python -m pip install --upgrade pip
for %%f in (packages\\python\\almanac_core_py-*.whl) do pip install "%%f"
pip install -r backend\\requirements.txt

echo Starting MEMORİA FastAPI backend on http://127.0.0.1:8000 ...
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000
"""
    (release_dir / "install-and-run.bat").write_text(bat_script, encoding="utf-8")


def build_manifest(release_dir: Path) -> Path:
    """Computes SHA-256 checksums for every file inside ``release_dir``."""
    entries: list[dict[str, object]] = []
    for path in sorted(release_dir.rglob("*")):
        if path.is_file() and path.name != "release-manifest.json":
            rel = path.relative_to(release_dir).as_posix()
            entries.append(
                {
                    "path": rel,
                    "bytes": path.stat().st_size,
                    "sha256": sha256_file(path),
                }
            )

    manifest = {
        "name": "MEMORİA",
        "version": RELEASE_VERSION,
        "builtAt": datetime.now(timezone.utc).isoformat(),
        "fileCount": len(entries),
        "artifacts": entries,
    }
    manifest_path = release_dir / "release-manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest_path


def create_zip_archive(release_dir: Path, zip_path: Path) -> None:
    """Packages the prepared release folder into a deterministic portable ZIP archive."""
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in sorted(release_dir.rglob("*")):
            if file_path.is_file():
                arcname = f"{RELEASE_NAME}/{file_path.relative_to(release_dir).as_posix()}"
                zf.write(file_path, arcname=arcname)


def main() -> int:
    parser = argparse.ArgumentParser(description="Build the MEMORİA portable release bundle.")
    parser.add_argument("--skip-wheel", action="store_true", help="Skip building Python .whl/.tar.gz via python -m build.")
    parser.add_argument("--skip-npm", action="store_true", help="Skip npm pack and Vite production build.")
    parser.add_argument("--skip-docs", action="store_true", help="Skip pdoc HTML documentation generation.")
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    dist_release = repo_root / "dist-release"
    release_dir = dist_release / RELEASE_NAME
    py_pkg_dir = release_dir / "packages" / "python"
    ts_pkg_dir = release_dir / "packages" / "typescript"

    if release_dir.exists():
        shutil.rmtree(release_dir)
    py_pkg_dir.mkdir(parents=True, exist_ok=True)
    ts_pkg_dir.mkdir(parents=True, exist_ok=True)

    # 1. Build Python .whl + .tar.gz custom library
    if not args.skip_wheel:
        run_cmd(
            [sys.executable, "-m", "build", "--outdir", str(py_pkg_dir), str(repo_root / "backend")],
            cwd=repo_root,
        )

    # 2. Pack TypeScript @folio12/almanac-core .tgz & build Vite SPA
    if not args.skip_npm:
        npm_bin = shutil.which("npm")
        if not npm_bin:
            raise RuntimeError("npm executable not found in PATH.")
        run_cmd(
            [npm_bin, "pack", "--pack-destination", str(ts_pkg_dir)],
            cwd=repo_root / "packages" / "almanac-core",
        )
        run_cmd([npm_bin, "run", "build"], cwd=repo_root)
        frontend_dist = repo_root / "dist"
        if frontend_dist.is_dir():
            shutil.copytree(frontend_dist, release_dir / "frontend-dist")

    # 3. Generate pdoc HTML documentation when available
    if not args.skip_docs:
        pdoc_env = os.environ.copy()
        pdoc_env["PYTHONPATH"] = str(repo_root / "backend")
        pdoc_out = release_dir / "docs" / "python-api"
        proc = subprocess.run(
            [sys.executable, "-m", "pdoc", "almanac_core_py", "-o", str(pdoc_out)],
            cwd=str(repo_root),
            env=pdoc_env,
            shell=False,
            check=False,
        )
        if proc.returncode != 0:
            print("[build_release] Note: pdoc not installed; skipped Python HTML docs generation.")

    # 4. Copy backend app, Docker configs, Mermaid diagrams, and README
    shutil.copytree(
        repo_root / "backend" / "app",
        release_dir / "backend" / "app",
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
    )
    shutil.copy2(repo_root / "backend" / "requirements.txt", release_dir / "backend" / "requirements.txt")
    shutil.copy2(repo_root / "backend" / "pyproject.toml", release_dir / "backend" / "pyproject.toml")
    if (repo_root / "docker").is_dir():
        shutil.copytree(repo_root / "docker", release_dir / "docker")
    if (repo_root / "docker-compose.yml").is_file():
        shutil.copy2(repo_root / "docker-compose.yml", release_dir / "docker-compose.yml")
    if (repo_root / "docs" / "diagrams").is_dir():
        shutil.copytree(repo_root / "docs" / "diagrams", release_dir / "docs" / "diagrams")
    if (repo_root / "README.md").is_file():
        shutil.copy2(repo_root / "README.md", release_dir / "README.md")

    # 5. Generate installers, SHA-256 manifest, and portable ZIP archive
    write_launchers(release_dir)
    manifest_path = build_manifest(release_dir)
    zip_path = dist_release / f"{RELEASE_NAME}.zip"
    create_zip_archive(release_dir, zip_path)

    print(f"[build_release] Manifest written to {manifest_path}")
    print(f"[build_release] Portable archive created: {zip_path} ({zip_path.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
