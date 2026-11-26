from datetime import datetime, timezone
from fastapi import APIRouter

from app.core.config import get_settings
from app.schemas.health import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Service Health Check")
async def health_check() -> HealthResponse:
    """Return service status, environment, version, and current UTC timestamp."""
    settings = get_settings()
    return HealthResponse(
        status="ok",
        service="job-seeker-ai-service",
        version=settings.app_version,
        environment=settings.environment,
        timestamp=datetime.now(timezone.utc),
    )
