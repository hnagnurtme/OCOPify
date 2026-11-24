import logging

import pytest
from opentelemetry import trace

import app.main  # noqa: F401  (runs setup_telemetry)
from app.core.telemetry import LOG_FORMAT


def test_log_records_carry_the_current_trace_id(caplog: pytest.LogCaptureFixture) -> None:
    tracer = trace.get_tracer("test")

    with caplog.at_level(logging.INFO), tracer.start_as_current_span("work") as span:
        logging.getLogger("test").info("hello")

    record = caplog.records[-1]
    assert record.otelTraceID == format(span.get_span_context().trace_id, "032x")
    # Alloy's logfmt stage reads these two keys.
    assert "level=" in LOG_FORMAT and "traceId=" in LOG_FORMAT
