import uvicorn
from fastapi import FastAPI

from app.api.health import router as health_router
from app.core.config import get_settings
from app.core.logging import configure_logging


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()
    logger = configure_logging(settings.environment)

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Independent AI microservice foundation for the JOB SEEKER portal.",
        docs_url="/docs",
        redoc_url="/redoc",
    )

    application.include_router(health_router)
    logger.info(
        "Initialized %s v%s (%s)",
        settings.app_name,
        settings.app_version,
        settings.environment,
    )
    return application


app = create_app()


if __name__ == "__main__":
    settings = get_settings()
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=settings.port,
        reload=settings.environment == "development",
    )
