from fastapi import FastAPI

from app.api.v1.router import api_router
from app.core.telemetry import setup_telemetry

app = FastAPI(title="AI Worker", version="1.0.0")
setup_telemetry(app)


@app.get("/healthz")
def healthz() -> dict[str, str]:
    """Return liveness for deployment probes."""
    return {"service": "ai-worker", "status": "ok"}


app.include_router(api_router, prefix="/api/v1")
