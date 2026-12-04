"""FastAPI REST endpoints for MEMORİA (almanac CRUD, .almn binary & JSON codecs, search, and logs)."""

from __future__ import annotations

import json
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from almanac_core_py import __version__ as CORE_VERSION
from almanac_core_py.domain.models import AlmanacSnapshot, MonthBookModel
from almanac_core_py.errors import (
    AlmanacError,
    BinarySerializationError,
    InvalidBoundsError,
    JsonSerializationError,
)
from almanac_core_py.i18n.localization import LocalizationService
from almanac_core_py.logging.logger import LogLevel, RotatingFileLogger
from almanac_core_py.regex.processor import create_search_strategy
from almanac_core_py.serialization.binary_serializer import BinarySerializer
from almanac_core_py.serialization.json_serializer import JsonSerializer

from .repository import AlmanacRepository

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB safety ceiling for archive uploads

router = APIRouter(prefix="/api", tags=["MEMORİA Almanac API"])

_binary_serializer = BinarySerializer()
_json_serializer = JsonSerializer()


class SearchRequest(BaseModel):
    """Request payload for ``POST /api/search``."""

    query: str = Field(..., max_length=256, description="Search pattern, #tag, or bookmark HEX/label.")
    strategy: Literal["regex", "tag", "color"] = Field(
        default="regex",
        description="Search strategy: regex (Unicode RegExp), tag (#tag), or color (bookmark HEX/label).",
    )
    flags: str = Field(default="iu", max_length=8, description="Regex flags (e.g. 'iu', 'im').")
    year: int | None = Field(default=None, ge=1970, le=2199, description="Optional edition year filter.")


class ClientLogRequest(BaseModel):
    """Request payload for ``POST /api/logs`` from the frontend client."""

    level: Literal["DEBUG", "INFO", "WARN", "ERROR"] = "INFO"
    scope: str = Field(default="Frontend", max_length=64)
    message: str = Field(..., min_length=1, max_length=1000)


def _resolve_locale(request: Request, lang: str | None = None) -> str:
    loc_svc = LocalizationService.get_instance()
    if lang:
        return loc_svc.normalize_locale(lang)
    return loc_svc.normalize_locale(request.headers.get("accept-language"))


def _get_repo(request: Request) -> AlmanacRepository:
    return request.app.state.repository


async def _read_bounded_upload(request: Request, locale: str) -> bytes:
    """Reads either a multipart ``file`` upload or raw HTTP body while enforcing ``MAX_UPLOAD_BYTES``."""
    loc = LocalizationService.get_instance()
    content_type = request.headers.get("content-type", "").lower()

    if "multipart/form-data" in content_type:
        form = await request.form()
        upload = form.get("file")
        if upload is None or not hasattr(upload, "read"):
            raise HTTPException(
                status_code=400,
                detail=loc.t("api.error.invalid_binary", locale=locale, detail="Missing 'file' form field."),
            )
        raw = await upload.read(MAX_UPLOAD_BYTES + 1)
    else:
        chunks: list[bytes] = []
        total = 0
        async for chunk in request.stream():
            total += len(chunk)
            if total > MAX_UPLOAD_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail=loc.t("api.error.payload_too_large", locale=locale),
                )
            chunks.append(chunk)
        raw = b"".join(chunks)

    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=loc.t("api.error.payload_too_large", locale=locale),
        )
    return raw


@router.get("/health", summary="Backend health & library diagnostics")
async def get_health(request: Request, lang: str | None = Query(default=None)) -> dict[str, Any]:
    """Returns operational status of the Python FastAPI engine and ``almanac_core_py`` library."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    return {
        "status": "ok",
        "engine": "python-fastapi",
        "library": "almanac_core_py",
        "version": CORE_VERSION,
        "locale": locale,
        "message": loc.t("api.health.ok", locale=locale),
    }


@router.get("/almanac", summary="Load persisted annual almanac snapshot")
async def get_almanac(
    request: Request,
    year: int | None = Query(default=None),
    lang: str | None = Query(default=None),
) -> dict[str, Any]:
    """Loads the persisted ``AlmanacSnapshot`` (JSON v1 camelCase format) for ``year`` or latest."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    repo = _get_repo(request)
    try:
        snapshot = repo.load(year=year)
    except InvalidBoundsError as exc:
        raise HTTPException(
            status_code=400,
            detail=loc.t("api.error.invalid_year", locale=locale, year=year),
        ) from exc
    return snapshot.to_wire_dict()


@router.put("/almanac", summary="Validate and persist annual almanac snapshot")
async def put_almanac(
    request: Request,
    lang: str | None = Query(default=None),
) -> dict[str, Any]:
    """Validates a JSON v1 ``AlmanacSnapshot`` and persists both ``.almn`` binary and ``.json`` backups."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    logger = RotatingFileLogger.get_instance()
    repo = _get_repo(request)

    raw = await _read_bounded_upload(request, locale)
    try:
        text = raw.decode("utf-8")
        snapshot = _json_serializer.deserialize(text)
        binary_bytes, _ = repo.save(snapshot)
    except (UnicodeDecodeError, JsonSerializationError, AlmanacError) as exc:
        logger.error("API.PutAlmanac", str(exc))
        raise HTTPException(
            status_code=400,
            detail=loc.t("api.error.invalid_json", locale=locale, detail=str(exc)),
        ) from exc

    crc = _binary_serializer.compute_crc32(binary_bytes[:-4])
    payload = snapshot.to_wire_dict()
    payload["crc32"] = f"{crc:08X}"
    payload["message"] = loc.t("api.almanac.saved", locale=locale, count=len(snapshot.pages), year=snapshot.year)
    return payload


def _build_binary_response(snapshot: AlmanacSnapshot) -> Response:
    binary_bytes = _binary_serializer.serialize(snapshot)
    crc = _binary_serializer.compute_crc32(binary_bytes[:-4])
    filename = f"folio12-{snapshot.year}.almn"
    return Response(
        content=binary_bytes,
        media_type=_binary_serializer.mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-CRC32": f"{crc:08X}",
            "X-Folio12-Year": str(snapshot.year),
            "X-Folio12-Pages": str(len(snapshot.pages)),
        },
    )


@router.get("/export/binary", summary="Export persisted almanac as .almn binary")
async def get_export_binary(
    request: Request,
    year: int | None = Query(default=None),
    lang: str | None = Query(default=None),
) -> Response:
    """Encodes the persisted almanac to Big-Endian ``.almn`` binary with IEEE CRC32 trailer."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    repo = _get_repo(request)
    try:
        snapshot = repo.load(year=year)
    except InvalidBoundsError as exc:
        raise HTTPException(
            status_code=400,
            detail=loc.t("api.error.invalid_year", locale=locale, year=year),
        ) from exc
    return _build_binary_response(snapshot)


@router.post("/export/binary", summary="Encode current or submitted almanac to .almn binary")
async def post_export_binary(
    request: Request,
    year: int | None = Query(default=None),
    lang: str | None = Query(default=None),
) -> Response:
    """Encodes either a submitted JSON v1 snapshot or the persisted snapshot into ``.almn`` binary."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    repo = _get_repo(request)

    raw = await _read_bounded_upload(request, locale)
    if raw.strip():
        try:
            snapshot = _json_serializer.deserialize(raw.decode("utf-8"))
        except (UnicodeDecodeError, JsonSerializationError, AlmanacError) as exc:
            raise HTTPException(
                status_code=400,
                detail=loc.t("api.error.invalid_json", locale=locale, detail=str(exc)),
            ) from exc
    else:
        try:
            snapshot = repo.load(year=year)
        except InvalidBoundsError as exc:
            raise HTTPException(
                status_code=400,
                detail=loc.t("api.error.invalid_year", locale=locale, year=year),
            ) from exc

    return _build_binary_response(snapshot)


@router.post("/import/binary", summary="Verify CRC32 and import .almn binary archive")
async def post_import_binary(
    request: Request,
    lang: str | None = Query(default=None),
) -> dict[str, Any]:
    """Decodes an uploaded ``.almn`` binary archive, validates magic/CRC32, persists it, and returns JSON."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    logger = RotatingFileLogger.get_instance()
    repo = _get_repo(request)

    raw = await _read_bounded_upload(request, locale)
    try:
        snapshot = _binary_serializer.deserialize(raw)
        saved_bytes, _ = repo.save(snapshot)
    except (BinarySerializationError, AlmanacError) as exc:
        logger.error("API.ImportBinary", str(exc))
        raise HTTPException(
            status_code=400,
            detail=loc.t("api.error.invalid_binary", locale=locale, detail=str(exc)),
        ) from exc

    crc = _binary_serializer.compute_crc32(saved_bytes[:-4])
    logger.info("API.ImportBinary", f"Imported {len(snapshot.pages)} pages (year={snapshot.year}, CRC32=0x{crc:08X})")
    payload = snapshot.to_wire_dict()
    payload["crc32"] = f"{crc:08X}"
    payload["message"] = loc.t("api.import.binary.ok", locale=locale, count=len(snapshot.pages))
    return payload


@router.get("/export/json", summary="Export persisted almanac as validated JSON v1")
@router.post("/export/json", summary="Export almanac as downloadable validated JSON v1")
async def export_json(
    request: Request,
    year: int | None = Query(default=None),
    lang: str | None = Query(default=None),
) -> Response:
    """Exports the persisted almanac snapshot as downloadable schema-validated JSON v1."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    repo = _get_repo(request)
    try:
        snapshot = repo.load(year=year)
    except InvalidBoundsError as exc:
        raise HTTPException(
            status_code=400,
            detail=loc.t("api.error.invalid_year", locale=locale, year=year),
        ) from exc

    json_text = _json_serializer.serialize(snapshot)
    filename = f"folio12-{snapshot.year}.json"
    return Response(
        content=json_text.encode("utf-8"),
        media_type=_json_serializer.mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Folio12-Summary": loc.t(
                "export.summary",
                locale=locale,
                year=snapshot.year,
                pages=len(snapshot.pages),
                bookmarks=sum(1 for p in snapshot.pages if p.bookmark is not None),
            ).encode("ascii", "ignore").decode("ascii"),
        },
    )


@router.post("/import/json", summary="Validate and import JSON v1 archive")
async def post_import_json(
    request: Request,
    lang: str | None = Query(default=None),
) -> dict[str, Any]:
    """Validates an uploaded JSON v1 archive, persists it, and returns the hydrated snapshot."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    logger = RotatingFileLogger.get_instance()
    repo = _get_repo(request)

    raw = await _read_bounded_upload(request, locale)
    try:
        snapshot = _json_serializer.deserialize(raw.decode("utf-8"))
        repo.save(snapshot)
    except (UnicodeDecodeError, json.JSONDecodeError, JsonSerializationError, AlmanacError) as exc:
        logger.error("API.ImportJson", str(exc))
        raise HTTPException(
            status_code=400,
            detail=loc.t("api.error.invalid_json", locale=locale, detail=str(exc)),
        ) from exc

    logger.info("API.ImportJson", f"Imported {len(snapshot.pages)} pages from JSON (year={snapshot.year})")
    payload = snapshot.to_wire_dict()
    payload["message"] = loc.t("api.import.json.ok", locale=locale, count=len(snapshot.pages))
    return payload


@router.post("/search", summary="Search across all 12 monthly books (360 pages)")
async def post_search(
    body: SearchRequest,
    request: Request,
    lang: str | None = Query(default=None),
) -> dict[str, Any]:
    """Executes ``RegexSearchStrategy``, ``TagSearchStrategy``, or ``BookmarkColorSearchStrategy``."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    repo = _get_repo(request)
    books: list[MonthBookModel] = repo.load_books(year=body.year)

    strategy = create_search_strategy(body.strategy)
    result = strategy.execute(books, body.query, flags=body.flags)

    error_message: str | None = None
    if result.error is not None:
        error_message = loc.t("api.error.search_syntax", locale=locale, detail=result.error)

    return {
        "strategy": strategy.kind,
        "query": body.query,
        "count": len(result.matches),
        "matches": [m.to_wire_dict() for m in result.matches],
        "error": error_message,
    }


@router.get("/logs", summary="Inspect structured rotating server logs")
async def get_logs(level: str | None = Query(default=None)) -> dict[str, Any]:
    """Returns recent structured log entries from the rotating logger ring buffer."""
    logger = RotatingFileLogger.get_instance()
    entries = logger.get_entries(level=level)
    return {
        "count": len(entries),
        "logFile": str(logger.log_path),
        "entries": [e.to_wire_dict() for e in entries],
    }


@router.post("/logs", summary="Append a structured frontend log entry to server rotating log")
async def post_log_entry(body: ClientLogRequest) -> dict[str, Any]:
    """Records a frontend diagnostic event into the backend ``RotatingFileLogger``."""
    logger = RotatingFileLogger.get_instance()
    level: LogLevel = body.level
    entry = logger.log(level, body.scope, body.message)
    return {"status": "logged", "entry": entry.to_wire_dict()}


@router.get("/logs/download", summary="Download raw rotating log file")
async def download_logs(request: Request, lang: str | None = Query(default=None)) -> PlainTextResponse:
    """Downloads the raw ``logs/folio12.log`` text file from disk."""
    locale = _resolve_locale(request, lang)
    loc = LocalizationService.get_instance()
    logger = RotatingFileLogger.get_instance()
    path = logger.log_path
    if not path.is_file():
        return PlainTextResponse(
            content=loc.t("api.logs.missing", locale=locale) + "\n",
            headers={"Content-Disposition": 'attachment; filename="folio12.log"'},
        )
    return PlainTextResponse(
        content=path.read_text(encoding="utf-8", errors="replace"),
        headers={"Content-Disposition": 'attachment; filename="folio12.log"'},
    )
