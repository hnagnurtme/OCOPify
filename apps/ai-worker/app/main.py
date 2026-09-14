from fastapi import FastAPI

app = FastAPI(title="AI Worker", version="1.0.0")


@app.get("/healthz")
def healthz() -> dict[str, str]:
    """Return liveness for deployment probes."""
    return {"service": "ai-worker", "status": "ok"}
