import hashlib
import hmac
import json
import time
import uuid

import pytest
from fastapi.testclient import TestClient

import app.core.security as security_module
from app.core.config import settings
from app.main import app


class FakeRedis:
    def __init__(self) -> None:
        self.store: dict[str, str] = {}

    async def set(self, key: str, value: str, ex: int | None = None, nx: bool = False) -> bool:
        if nx and key in self.store:
            return False
        self.store[key] = value
        return True


@pytest.fixture(autouse=True)
def mock_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_redis = FakeRedis()
    monkeypatch.setattr(security_module, "get_redis_client", lambda: fake_redis)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)


client = TestClient(app)


def generate_hmac_headers(method: str, path: str, body_bytes: bytes) -> dict[str, str]:
    body_hash = hashlib.sha256(body_bytes).hexdigest()
    timestamp = str(int(time.time()))
    nonce = str(uuid.uuid4())
    canonical = "\n".join([method.upper(), path, "", timestamp, nonce, body_hash])
    signature = hmac.new(
        settings.INTERNAL_HMAC_SECRET.encode("utf-8"),
        canonical.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    return {
        "X-Timestamp": timestamp,
        "X-Nonce": nonce,
        "X-Signature": signature,
        "Content-Type": "application/json",
    }


def test_assistant_missing_headers() -> None:
    response = client.post("/api/v1/assistant/synthesize", json={"user_message": "hello"})
    assert response.status_code == 401
    assert "Missing HMAC" in response.json()["detail"]


def test_assistant_invalid_signature() -> None:
    headers = {
        "X-Timestamp": str(int(time.time())),
        "X-Nonce": str(uuid.uuid4()),
        "X-Signature": "invalid-hex-signature",
        "Content-Type": "application/json",
    }
    response = client.post(
        "/api/v1/assistant/synthesize",
        headers=headers,
        json={"user_message": "hello", "role": "CUSTOMER", "persona": "CUSTOMER_CONCIERGE"},
    )
    assert response.status_code == 403
    assert "Invalid HMAC signature" in response.json()["detail"]


def test_assistant_valid_vendor_request() -> None:
    payload = {
        "role": "VENDOR_ADMIN",
        "persona": "VENDOR_STRATEGIST",
        "user_message": "Tình hình doanh thu hôm nay thế nào?",
        "conversation_history": [],
        "tool_data": {
            "metrics": {
                "today_net_revenue": 15000000,
                "today_orders_count": 25,
                "seven_days_net_revenue": 95000000,
                "cancellation_rate_pct": 2.5,
            },
            "top_products": [{"name": "Trà Shan Tuyết Cổ Thụ", "sold_count": 18}],
            "bottlenecks": [],
            "inventory_alerts": [],
            "market_trends": {"hot_category": "Trà OCOP 5 Sao"},
        },
    }
    path = "/api/v1/assistant/synthesize"
    body_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = generate_hmac_headers("POST", path, body_bytes)

    response = client.post(path, headers=headers, content=body_bytes)
    assert response.status_code == 200
    data = response.json()
    assert "15.000.000 ₫" in data["answer_markdown"]
    assert len(data["cards"]) > 0
    assert data["cards"][0]["type"] == "KPI_CARD"
    assert "sub_orders" in data["citations"][0]


def test_assistant_customer_vendor_role_boundary() -> None:
    payload = {
        "role": "CUSTOMER",
        "persona": "CUSTOMER_CONCIERGE",
        "user_message": "Báo cáo doanh số và đơn hàng shop tôi 7 ngày qua?",
        "conversation_history": [],
        "tool_data": {
            "role_notice": {
                "current_role": "CUSTOMER",
                "target_role": "VENDOR_ADMIN",
                "message": "Tài khoản hiện tại của Anh/Chị là tài khoản Khách hàng...",
            },
            "products": [],
            "my_orders": [],
        },
    }
    path = "/api/v1/assistant/synthesize"
    body_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = generate_hmac_headers("POST", path, body_bytes)

    response = client.post(path, headers=headers, content=body_bytes)
    assert response.status_code == 200
    data = response.json()
    assert "Vendor Portal" in data["answer_markdown"]
    assert len(data["cards"]) == 0


def test_assistant_customer_admin_role_boundary() -> None:
    payload = {
        "role": "CUSTOMER",
        "persona": "CUSTOMER_CONCIERGE",
        "user_message": "Cho tôi xem tổng GMV và số hồ sơ hợp tác xã đang chờ duyệt trên toàn sàn?",
        "conversation_history": [],
        "tool_data": {
            "role_notice": {
                "current_role": "CUSTOMER",
                "target_role": "PLATFORM_ADMIN",
                "message": "Các số liệu điều hành toàn sàn là dữ liệu bảo mật...",
            },
            "products": [],
            "my_orders": [],
        },
    }
    path = "/api/v1/assistant/synthesize"
    body_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = generate_hmac_headers("POST", path, body_bytes)

    response = client.post(path, headers=headers, content=body_bytes)
    assert response.status_code == 200
    data = response.json()
    assert "Platform Admin" in data["answer_markdown"]
    assert "Tổng GMV" in data["answer_markdown"]
    assert len(data["cards"]) == 0


def test_assistant_customer_policy_guarantees() -> None:
    payload = {
        "role": "CUSTOMER",
        "persona": "CUSTOMER_CONCIERGE",
        "user_message": "Chính sách bảo hành đổi trả của sàn thế nào?",
        "conversation_history": [],
        "tool_data": {
            "platform_policies": {
                "return_and_refund": "Đổi trả 1-1 trong 72h, hoàn tiền Voucher RFD",
            },
            "products": [],
        },
    }
    path = "/api/v1/assistant/synthesize"
    body_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = generate_hmac_headers("POST", path, body_bytes)

    response = client.post(path, headers=headers, content=body_bytes)
    assert response.status_code == 200
    data = response.json()
    assert "72 giờ" in data["answer_markdown"]
    assert "Escrow" in data["answer_markdown"]
    assert "Voucher" in data["answer_markdown"]
    assert len(data["cards"]) == 0


def test_assistant_fallback_to_groq_when_gemini_fails(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "mock-gemini-key")
    monkeypatch.setattr(settings, "GROQ_API_KEY", "mock-groq-key")

    import app.services.assistant_engine as engine

    # Force Gemini to fail (simulating 429)
    async def mock_gemini_fail(*args: object, **kwargs: object) -> None:
        return None

    monkeypatch.setattr(engine, "_try_gemini", mock_gemini_fail)

    # Mock Groq to succeed
    async def mock_groq_success(*args: object, **kwargs: object) -> tuple[str, str]:
        return ("Dạ chào Anh/Chị từ Groq Llama 3!", "groq/llama-3.3-70b-versatile")

    monkeypatch.setattr(engine, "synthesize_with_groq", mock_groq_success)

    payload = {
        "role": "CUSTOMER",
        "persona": "CUSTOMER_CONCIERGE",
        "user_message": "Gợi ý cho tôi sản phẩm OCOP?",
        "conversation_history": [],
        "tool_data": {"products": []},
    }
    path = "/api/v1/assistant/synthesize"
    body_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = generate_hmac_headers("POST", path, body_bytes)

    response = client.post(path, headers=headers, content=body_bytes)
    assert response.status_code == 200
    data = response.json()
    assert data["model_used"] == "groq/llama-3.3-70b-versatile"
    assert "Groq Llama 3" in data["answer_markdown"]
    assert data["is_fallback"] is False


def test_assistant_fallback_to_deterministic_when_all_fail(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "mock-gemini-key")
    monkeypatch.setattr(settings, "GROQ_API_KEY", "mock-groq-key")

    import app.services.assistant_engine as engine

    async def mock_fail(*args: object, **kwargs: object) -> None:
        return None

    monkeypatch.setattr(engine, "_try_gemini", mock_fail)
    monkeypatch.setattr(engine, "synthesize_with_groq", mock_fail)

    payload = {
        "role": "CUSTOMER",
        "persona": "CUSTOMER_CONCIERGE",
        "user_message": "Gợi ý cho tôi sản phẩm OCOP?",
        "conversation_history": [],
        "tool_data": {"products": []},
    }
    path = "/api/v1/assistant/synthesize"
    body_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    headers = generate_hmac_headers("POST", path, body_bytes)

    response = client.post(path, headers=headers, content=body_bytes)
    assert response.status_code == 200
    data = response.json()
    assert data["is_fallback"] is True
