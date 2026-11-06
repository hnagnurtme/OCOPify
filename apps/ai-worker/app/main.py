from fastapi import FastAPI

from app.api.v1.router import api_router

app = FastAPI(title="AI Worker", version="1.0.0")


@app.get("/healthz")
def healthz() -> dict[str, str]:
    """Return liveness for deployment probes."""
    return {"service": "ai-worker", "status": "ok"}


app.include_router(api_router, prefix="/api/v1")
