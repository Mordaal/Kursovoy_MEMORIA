"""FastAPI application entry point for MEMORİA.

Run locally with::

    uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
"""

from __future__ import annotations

import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from almanac_core_py import __version__ as CORE_VERSION
from almanac_core_py.logging.logger import RotatingFileLogger

from .repository import AlmanacRepository
from .routes import router

DEFAULT_CORS_ORIGINS = (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://localhost:5173",
)


def _parse_cors_origins() -> list[str]:
    raw = os.environ.get("FOLIO12_CORS_ORIGINS", "")
    if not raw.strip():
        return list(DEFAULT_CORS_ORIGINS)
    origins = [origin.strip() for origin in raw.split(",") if origin.strip() and origin.strip() != "*"]
    return origins or list(DEFAULT_CORS_ORIGINS)


def create_app(
    data_dir: str | Path | None = None,
    log_path: str | Path | None = None,
) -> FastAPI:
    """Factory creating a configured FastAPI instance for production or testing."""
    resolved_data = Path(data_dir) if data_dir is not None else Path(os.environ.get("FOLIO12_DATA_DIR", "data"))
    resolved_log = Path(log_path) if log_path is not None else Path(os.environ.get("FOLIO12_LOG_PATH", "logs/folio12.log"))

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        logger = RotatingFileLogger.get_instance(log_path=resolved_log)
        application.state.repository = AlmanacRepository(data_dir=resolved_data)
        logger.info(
            "FastAPI",
            f"MEMORİA backend initialized (version={CORE_VERSION}, data={resolved_data}, log={resolved_log})",
        )
        yield
        logger.info("FastAPI", "MEMORİA backend shutting down cleanly.")

    application = FastAPI(
        title="MEMORİA — Annual Almanac API",
        version=CORE_VERSION,
        description=(
            "High-level Python 3.12 FastAPI backend powered by the installable "
            "almanac_core_py library. Provides byte-exact .almn binary & JSON v1 "
            "serialization, Unicode RegExp search, EN/RU/TR localization, and "
            "rotating file diagnostics."
        ),
        lifespan=lifespan,
    )

    application.state.repository = AlmanacRepository(data_dir=resolved_data)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=_parse_cors_origins(),
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "OPTIONS"],
        allow_headers=["Content-Type", "Accept-Language"],
        expose_headers=["X-CRC32", "X-Folio12-Year", "X-Folio12-Pages", "Content-Disposition"],
    )

    application.include_router(router)
    return application


app = create_app()
