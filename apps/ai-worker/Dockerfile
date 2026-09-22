# syntax=docker/dockerfile:1

FROM python:3.12-slim AS runner
WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PATH="/app/.venv/bin:$PATH"

# Install uv directly without external registry pull dependencies
RUN pip install --no-cache-dir uv

# Security: Non-root user (docs/rules/10-infra-devops.md B2)
RUN groupadd -g 10001 appgroup && \
    useradd -u 10001 -g appgroup -s /bin/sh -m appuser

# Copy project manifests and install production dependencies
COPY pyproject.toml uv.lock* ./
RUN uv sync --frozen --no-dev --no-install-project

# Copy application code
COPY app ./app

RUN chown -R appuser:appgroup /app

USER appuser
EXPOSE 8000

# Liveness probe (docs/rules/10-infra-devops.md B5 & D1)
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/healthz')" || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
