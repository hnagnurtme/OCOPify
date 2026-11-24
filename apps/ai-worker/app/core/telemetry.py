"""OpenTelemetry and log setup (DR-0059).

Traces go to the local Grafana Alloy agent over OTLP/HTTP; Alloy computes the
RED metrics and ships everything to Grafana Cloud. The api already propagates
`traceparent` when it calls this service, so one trace spans both.

Logs are logfmt on stdout with the trace id, the shape Alloy's `loki.process`
parses for `service="ai-worker"` (infra/alloy/config.alloy).
"""

import logging
import os

from fastapi import FastAPI
from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
from opentelemetry.instrumentation.logging import LoggingInstrumentor
from opentelemetry.sdk.resources import SERVICE_NAME, Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor

LOG_FORMAT = (
    "level=%(levelname)s logger=%(name)s traceId=%(otelTraceID)s spanId=%(otelSpanID)s "
    'msg="%(message)s"'
)

# Probes would otherwise be most of the server spans (Alloy drops them too).
EXCLUDED_URLS = "healthz,readyz"


def setup_telemetry(app: FastAPI) -> None:
    """Instrument FastAPI and httpx, and route logs through the trace-aware format.

    Without `OTEL_EXPORTER_OTLP_ENDPOINT` spans are still created, so the trace
    id in the logs stays meaningful, but nothing is exported. That is the case
    in tests and local runs.
    """
    provider = TracerProvider(
        resource=Resource.create({SERVICE_NAME: os.environ.get("OTEL_SERVICE_NAME", "ai-worker")})
    )
    if os.environ.get("OTEL_EXPORTER_OTLP_ENDPOINT"):
        # Reads OTEL_EXPORTER_OTLP_ENDPOINT itself and appends /v1/traces.
        provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
    trace.set_tracer_provider(provider)

    # Adds otelTraceID / otelSpanID to every LogRecord; the format is ours.
    # Logs reach Loki through stdout and Alloy, so the OTel log handler (which
    # would ship them a second time over OTLP) stays off.
    LoggingInstrumentor().instrument(
        set_logging_format=False,
        inject_trace_context=True,
        enable_log_auto_instrumentation=False,
    )
    logging.basicConfig(level=logging.INFO, format=LOG_FORMAT, force=True)

    FastAPIInstrumentor.instrument_app(app, excluded_urls=EXCLUDED_URLS)
    # Covers the Groq client and google-genai, which both use httpx.
    HTTPXClientInstrumentor().instrument()
