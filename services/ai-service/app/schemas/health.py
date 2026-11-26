from datetime import datetime
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Structured health-check response schema."""

    status: str = Field(default="ok", description="Service operational status")
    service: str = Field(
        default="job-seeker-ai-service", description="Service identifier"
    )
    version: str = Field(description="Service semantic version")
    environment: str = Field(description="Runtime environment name")
    timestamp: datetime = Field(description="UTC timestamp of the health check")
