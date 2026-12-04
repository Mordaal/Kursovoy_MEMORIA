# MEMORİA — Annual Editorial Almanac & Archival Shelf

**MEMORİA** is a full-stack editorial annual almanac combining a tactile 3D 12-volume book shelf and 30-page monthly notebook in pure TypeScript + Vite with a Python 3.12 FastAPI backend, installable custom libraries (`almanac_core_py` `.whl` and `@folio12/almanac-core` `.tgz`), byte-exact `.almn` binary serialization with IEEE 802.3 CRC32 verification, EN/RU/TR localization, rotating file diagnostics, and multi-stage Docker deployment.

---

## 1. Repository Architecture

```text
folio12/
├── src/                         # Pure TypeScript + Vite 3D shelf & notebook SPA
├── packages/almanac-core/       # Reusable TypeScript core library (@folio12/almanac-core)
├── tests/                       # 7 Vitest unit test suites (24 tests)
├── backend/
│   ├── pyproject.toml           # Builds installable almanac_core_py-1.0.0-py3-none-any.whl
│   ├── requirements.txt         # FastAPI, Uvicorn, Pydantic, pytest, pdoc, build
│   ├── almanac_core_py/         # Custom Python core library (OOP, 5 GoF patterns, .almn codec, regex, i18n, logger)
│   ├── app/                     # FastAPI REST API + atomic AlmanacRepository
│   └── tests/                   # 7 pytest suites (OOP, patterns, binary/JSON, regex, i18n, logger, API)
├── docs/diagrams/               # 5 publication-ready Mermaid UML & architecture diagrams (.mmd)
├── scripts/build_release.py     # Automated release packager (.whl, .tgz, Vite dist, SHA-256 manifest, ZIP)
├── docker/                      # Multi-stage Frontend (Nginx) & Backend (Python 3.12) Dockerfiles
└── docker-compose.yml           # Full-stack production orchestration
```

---

## 2. Core Engineering Highlights

- **Strict OOP & 5 Design Patterns (Mirrored in TypeScript & Python):**
  - Abstraction (`AbstractEntity`, `AbstractPageItem`, `AbstractSerializer`, `ICommand`, `ISearchStrategy`), Encapsulation (private fields with strict `#RRGGBB` color & `0..23`/`0..59`/`1..30`/`0..11` bounds validation), Inheritance, and Polymorphism (`PageModel.items`).
  - **Singleton** (`RotatingFileLogger`, `LocalizationService`), **Factory Method** (`PageItemFactory`), **Observer** (`EventBus`), **Strategy + Template Method** (`AbstractSerializer` / `ISearchStrategy`), and **Command** (`CommandManager` with bounded Undo/Redo).
- **Byte-for-Byte `.almn` Binary Compatibility (TypeScript ↔ Python):**
  - Big-Endian 11-byte header (`>4sBHI`: `ALMN`, version `1`, `year`, `recordCount`), per-page packed binary records (`>BBBBBBBBd` + UTF-8 length-prefixed title, body, bookmark label), and 4-byte unsigned IEEE 802.3 CRC32 trailer (`>I`).
  - Files exported in the browser decode cleanly in Python and vice versa; any 1-bit tamper raises `BinarySerializationError` (HTTP `400` with localized error message) and logs an `ERROR` entry.
- **Rotating File Logger:** `logging.handlers.RotatingFileHandler` writing structured logs to `logs/folio12.log` (`maxBytes=512_000`, `backupCount=3`) paired with a 500-entry ring buffer exposed at `GET /api/logs` and `GET /api/logs/download`.
- **Localization (`en`, `ru`, `tr`):** 100% key parity across English, Russian, and Turkish catalogs with February 29/30 extra-note date formatting.

---

## 3. Quick Start

### Option A — Full Stack with Docker Compose (Recommended)
```bash
docker compose up --build
```
- **Frontend (Nginx + SPA):** `http://localhost:8080`
- **Backend (FastAPI + Swagger OpenAPI):** `http://localhost:8000/docs`

### Option B — Local Development

**1. Frontend (Vite + TypeScript):**
```bash
npm install
npm run dev          # http://localhost:3000 (works standalone or synced with FastAPI)
npm test             # Run all 7 Vitest suites
npm run build        # Production bundle in dist/
```

**2. Python Backend & Custom `.whl` Library:**
```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -e backend             # Installs almanac_core_py in editable mode
pip install -r backend/requirements.txt

# Run FastAPI server (port 8000)
uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --reload

# Run full pytest suite with coverage
PYTHONPATH=backend pytest backend/tests --cov=almanac_core_py --cov=app -v
```

---

## 4. Packaging, Documentation & Release Automation

### Build Installable Custom Libraries
```bash
# Python wheel (.whl) & source tarball (.tar.gz)
python3 -m build backend/

# TypeScript tarball (.tgz)
cd packages/almanac-core && npm pack
```

### Generate Automated API Documentation
```bash
# Python HTML documentation via pdoc
PYTHONPATH=backend pdoc almanac_core_py -o docs/python-api

# TypeScript HTML documentation via TypeDoc
npx typedoc --options typedoc.json
```

### One-Command Portable Release Bundle
```bash
python3 scripts/build_release.py
```
Creates `dist-release/folio12-v1.0.0/` and `dist-release/folio12-v1.0.0.zip` containing the `.whl`, `.tgz`, compiled frontend, Docker configs, `install-and-run.sh`, `install-and-run.bat`, and SHA-256 `release-manifest.json`.

---

## 5. Architecture & UML Diagrams (`docs/diagrams/`)

| File | Description |
| :--- | :--- |
| `01-uml-class-diagram.mmd` | Full OOP class hierarchy & all 5 GoF design patterns |
| `02-system-architecture.mmd` | Full-stack SPA, Nginx proxy, FastAPI, custom libraries & Docker volumes |
| `03-shelf-3d-algorithm.mmd` | Single-rAF wrap-around 3D shelf physics & WAAPI FLIP open/close loop |
| `04-binary-almn-protocol.mmd` | Byte-exact Big-Endian `.almn` wire format & CRC32 integrity check |
| `05-reminder-observer-seq.mmd` | Command, EventBus Observer, ReminderScheduler & Vault sync sequence |

---

## 6. Recommended Git Workflow

```text
main            ── production releases (tagged v1.0.0, v1.1.0, ...)
 └── develop    ── integration branch verified by Vitest + pytest + Docker build
      ├── feature/3d-shelf-physics
      ├── feature/almn-binary-codec
      └── feature/fastapi-backend-docker
```
