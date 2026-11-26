import logging
import sys


def configure_logging(environment: str = "development") -> logging.Logger:
    """Configure root logger for the AI service."""
    level = logging.DEBUG if environment == "development" else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        handlers=[logging.StreamHandler(sys.stdout)],
        force=True,
    )
    return logging.getLogger("job_seeker.ai_service")
