"""MEMORİA Python FastAPI backend package.

Entry point for ASGI servers: ``uvicorn app.main:app``.
"""

from .repository import AlmanacRepository

__all__ = ["AlmanacRepository"]
