---
title: Integrations & AI Worker
description: Outbound adapters, FastAPI microservice, bảo mật M2M 4 lớp
status: stable
updated: 2026-09-14
owner: Platform Team
---

# Kế hoạch Boilerplate 07: Tầng Outbound Integrations, AI Worker FastAPI & Bảo Mật M2M Đa VPS

> **Mục tiêu:** Chuẩn hóa tầng `src/integrations/` (Outbound Adapters) trong NestJS để bọc mọi giao tiếp HTTP Calling ra ngoài, xây dựng service `apps/ai-worker` bằng Python FastAPI, và thiết lập cơ chế bảo mật M2M Zero-Trust khi 2 server chạy trên 2 VPS và 2 domain riêng biệt qua Internet.

---

## 1. Triết lý Tầng `src/integrations/` (Outbound Adapters)

Theo chuẩn Clean Architecture / Ports & Adapters (Hexagonal Architecture):

- **Tầng `modules` (Nghiệp vụ):** Tuyệt đối **không được** gọi trực tiếp `axios.post('https://...', ...)` hoặc khởi tạo SDK của bên thứ ba trong các service nghiệp vụ (`ProductService`, `OrderService`...).
- **Tầng `integrations`:** Đóng vai trò là các **Outbound Adapters**, đóng gói toàn bộ chi tiết kỹ thuật:
  - Tự động ký số bảo mật (HMAC / API Key / Tokens).
  - Cấu hình Timeout bắt buộc (chống treo server).
  - Tự động thử lại khi lỗi mạng (Exponential Backoff Retry).
  - Truyền ngữ cảnh giám sát phân tán (W3C `traceparent`).
  - Định nghĩa DTOs Request/Response tường minh.

```
src/
└── integrations/
    ├── ai-worker/           # Client gọi sang VPS AI (FastAPI)
    │   ├── ai-worker.module.ts
    │   ├── ai-worker.client.ts
    │   ├── ai-worker.types.ts
    │   └── interceptors/
    │       └── hmac-signer.interceptor.ts
    │
    ├── stripe/              # Client gọi Stripe API (Payments, Connect Payouts)
    │   ├── stripe.module.ts
    │   └── stripe.service.ts
    │
    └── storage/             # Client gọi Cloudflare R2 / S3 (Presigned URLs)
        ├── r2-storage.module.ts
        └── r2-storage.service.ts
```

---

## 2. Mô hình 2 Server / 2 VPS Độc lập Qua Internet

Khi NestJS (`api.domain.com`) và AI Worker (`ai.domain.com`) đặt tại **2 VPS khác nhau** (ví dụ: VPS Backend thông thường và VPS AI thuê riêng có GPU):

```
┌──────────────────────────────────────┐               ┌──────────────────────────────────────┐
│        VPS 1: NestJS Backend         │               │       VPS 2: AI Worker FastAPI       │
│           (api.domain.com)           │               │           (ai.domain.com)            │
├──────────────────────────────────────┤               ├──────────────────────────────────────┤
│ 1. Client gọi nghiệp vụ              │               │ 4. Tường lửa UFW / Security Group:   │
│ 2. Tự động inject HMAC headers:      │               │    CHỈ MỞ CHO DUY NHẤT IP CỦA VPS 1  │
│    - X-Timestamp: 1712345678         │               │                                      │
│    - X-Nonce: <uuidv4>               │   HTTPS       │ 5. Nginx Reverse Proxy (TLS 1.3)     │
│    - X-Signature: HMAC-SHA256(...)   │ (Public Net)  │    Forward vào localhost:8000        │
│    - traceparent: W3C trace ID       ├──────────────▶│                                      │
│ 3. Gửi HTTP Request (Timeout 30s)    │               │ 6. FastAPI HMAC Middleware (đúng thứ │
│                                      │               │    tự này, không được đảo):          │
│                                      │               │    a. Verify Signature (constant-time)│
│                                      │               │    b. Check Timestamp (lệch <= 60s)  │
│                                      │               │    c. Claim Nonce vào Redis (TTL 60) │
│                                      │               │ 7. Thực thi LLM / Vision / OCR       │
└──────────────────────────────────────┘               └──────────────────────────────────────┘
```

---

> ⏱️ **Giới hạn của mô hình đồng bộ:** timeout 30s chỉ phù hợp cho tác vụ ngắn (classify, embed, OCR 1 trang). Tác vụ dài (sinh nội dung bằng LLM, xử lý batch ảnh) **không** được gọi đồng bộ — sẽ giữ connection và đánh sập độ trễ của API. Mô hình đúng: NestJS đẩy job vào BullMQ ➔ worker gọi AI Worker ➔ AI Worker trả kết quả qua **callback HTTP ký HMAC hai chiều** về `api.domain.com`. Chi tiết thiết kế job/callback sẽ tách thành tài liệu riêng.

---

## 3. Bộ Quy chuẩn Bảo mật 4 Lớp Giáp (Defense-in-Depth)

### Lớp 1: Khóa Tường Lửa Tầng Mạng (Network IP Whitelisting)

Dù VPS AI có Public IP và Domain, cổng dịch vụ AI **không được mở tự do cho Internet**:

- Trên VPS 2 (AI Worker), cấu hình tường lửa (UFW trên Ubuntu):
  ```bash
  sudo ufw default deny incoming
  sudo ufw allow 22/tcp                          # SSH quản trị
  sudo ufw allow from <IP_VPS_1_NESTJS> to any port 443 proto tcp # Chỉ cho phép VPS 1
  sudo ufw enable
  ```
- _Tùy chọn nâng cao (Zero-Attack Surface):_ Nối 2 VPS bằng mạng riêng ảo **Tailscale / WireGuard** (Mesh VPN). Khi đó NestJS gọi qua IP riêng `100.x.y.z`, không cần mở bất kỳ port inbound nào ra Internet.

### Lớp 2: Mã Hóa Đường Truyền Bắt Buộc (HTTPS TLS 1.3)

- Bắt buộc cấu hình SSL/TLS tự động qua Let's Encrypt / Cloudflare Full SSL.
- Nghiêm cấm hoàn toàn gọi qua `http://` không mã hóa qua mạng công cộng.

### Lớp 3: Ký Số Ứng Dụng HMAC-SHA256 (Anti-Tamper & Anti-Replay)

- **Shared Secret:** Hai bên chia sẻ chuỗi bí mật ngẫu nhiên có độ dài tối thiểu 64 ký tự: `INTERNAL_HMAC_SECRET`.
- **Canonical String (chuỗi được ký):**
  ```
  METHOD \n PATH \n CANONICAL_QUERY \n TIMESTAMP \n NONCE \n SHA256_HEX(RAW_BODY)
  ```
  Trong đó:
  - `PATH`: đường dẫn tuyệt đối, không gồm scheme/host (ví dụ `/api/v1/storytelling`).
  - `CANONICAL_QUERY`: các cặp `key=value` đã **URL-encode và sắp xếp theo key**, nối bằng `&`. Không có query ➔ chuỗi rỗng.
  - `SHA256_HEX(RAW_BODY)`: hash của **đúng chuỗi bytes được gửi lên dây**, không phải object trước khi serialize (xem cảnh báo ở mục 4.1). Không có body ➔ hash của chuỗi rỗng.
- **Chữ ký:** `Signature = HMAC-SHA256(SECRET, CanonicalString)`, biểu diễn hex thường.

> ⚠️ **Vì sao phải ký cả query string:** nếu chỉ ký path, kẻ tấn công chặn được request có thể sửa `?limit=10` thành `?limit=1000000` mà chữ ký vẫn hợp lệ.

- **Thứ tự thẩm định phía FastAPI — không được đảo:**
  1. **Verify chữ ký trước tiên** bằng `hmac.compare_digest()` (so sánh constant-time, chống Timing Attack).
  2. Kiểm tra độ lệch thời gian: `|t_hiện_tại − t_timestamp| ≤ 60 giây`. Quá hạn ➔ từ chối (chống Replay).
  3. **Cuối cùng** mới claim `X-Nonce` vào Redis bằng `SET key 1 EX 60 NX`.

> ⚠️ **Vì sao nonce phải claim sau cùng:** nếu claim nonce trước khi verify chữ ký, bất kỳ ai gửi được request tới endpoint đều bơm được rác vào Redis mà **không cần biết secret** — một vector DoS rẻ tiền.

### Lớp 3b: Idempotency cho Retry

Client tự động retry với exponential backoff (mục 1) sẽ sinh `X-Nonce` **mới** mỗi lần, nên nonce **không** chống được xử lý trùng. Với tác vụ tốn kém (LLM, OCR) phải có header riêng:

- NestJS sinh `Idempotency-Key` **ổn định theo tác vụ nghiệp vụ** (ví dụ `sha256(productId + jobType + version)`), giữ nguyên qua mọi lần retry.
- FastAPI cache kết quả theo key này (Redis, TTL 24h). Gặp lại key đã có ➔ trả kết quả cũ, không gọi lại LLM.

### Lớp 4: Truyền Tải Tệp Tin Lớn bằng Presigned URL (2-5 Phút)

- Khi gửi tài liệu nhạy cảm (PDF, ảnh scan) từ NestJS sang FastAPI:
  - Không truyền file nhị phân lớn trực tiếp qua HTTP.
  - NestJS sinh **Presigned Download URL từ Cloudflare R2 có thời hạn 2 - 5 phút**.
  - FastAPI tải file từ Cloudflare R2 về RAM để xử lý rồi tự động hủy link.

---

## 4. Mã Nguồn Mẫu Chuẩn Triển Khai

### 4.1 Phía NestJS (`src/integrations/ai-worker/`)

#### Interceptor Ký số HMAC (`hmac-signer.interceptor.ts`):

> 🐛 **Cạm bẫy phải biết:** request interceptor của axios chạy **trước** `transformRequest`. Nếu bạn ký `JSON.stringify(config.data)` rồi để axios tự serialize, hai chuỗi bytes có thể khác nhau (ký tự tiếng Việt, `undefined`, `Date`) ➔ FastAPI trả **403 ngẫu nhiên**, cực khó debug. Bắt buộc **tự serialize rồi gán ngược vào `config.data`** để ký đúng thứ được gửi đi.

```typescript
import { InternalAxiosRequestConfig } from 'axios';
import * as crypto from 'crypto';

const sha256Hex = (input: string) => crypto.createHash('sha256').update(input, 'utf8').digest('hex');

/** Sắp xếp query theo key và URL-encode để hai phía sinh ra cùng một chuỗi. */
function canonicalQuery(params: unknown): string {
  if (!params || typeof params !== 'object') return '';
  return Object.entries(params as Record<string, unknown>)
    .filter(([, v]) => v !== undefined && v !== null)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

export function createHmacSignerInterceptor(secretKey: string) {
  return (config: InternalAxiosRequestConfig) => {
    // 1. Tự serialize body TRƯỚC, rồi gán ngược — đảm bảo ký đúng bytes gửi lên dây.
    const body =
      config.data === undefined || config.data === null
        ? ''
        : typeof config.data === 'string'
          ? config.data
          : JSON.stringify(config.data);
    config.data = body;
    config.headers.set('Content-Type', 'application/json');

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = crypto.randomUUID();
    const method = (config.method ?? 'post').toUpperCase();
    const path = new URL(config.url ?? '', config.baseURL ?? 'http://x').pathname;
    const query = canonicalQuery(config.params);

    // 2. Canonical string: METHOD \n PATH \n QUERY \n TS \n NONCE \n SHA256(BODY)
    const canonical = [method, path, query, timestamp, nonce, sha256Hex(body)].join('\n');

    const signature = crypto.createHmac('sha256', secretKey).update(canonical, 'utf8').digest('hex');

    config.headers.set('X-Timestamp', timestamp);
    config.headers.set('X-Nonce', nonce);
    config.headers.set('X-Signature', signature);

    return config;
  };
}
```

#### Client Gọi AI Worker (`ai-worker.client.ts`):

```typescript
import { Injectable, Logger } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import { createHmacSignerInterceptor } from './interceptors/hmac-signer.interceptor';
import { GenerateStoryDto, StoryResultDto } from './ai-worker.types';

@Injectable()
export class AiWorkerClient {
  private readonly logger = new Logger(AiWorkerClient.name);
  private readonly http: AxiosInstance;

  constructor(private readonly config: AiWorkerConfigService) {
    this.http = axios.create({
      baseURL: this.config.aiWorkerUrl, // https://ai.domain.com
      timeout: 30000, // 30 giây timeout bắt buộc
      headers: { 'Content-Type': 'application/json' },
    });

    this.http.interceptors.request.use(createHmacSignerInterceptor(this.config.hmacSecret));
  }

  async generateStory(dto: GenerateStoryDto): Promise<StoryResultDto> {
    try {
      const response = await this.http.post<StoryResultDto>('/api/v1/storytelling', dto);
      return response.data;
    } catch (error) {
      this.logger.error(`Error calling AI Worker: ${error.message}`, error.stack);
      throw error;
    }
  }
}
```

---

### 4.2 Phía FastAPI (`apps/ai-worker/`)

#### Cấu trúc Thư mục Python FastAPI:

```
apps/ai-worker/
├── app/
│   ├── api/
│   │   └── v1/
│   │       ├── endpoints/
│   │       │   ├── storytelling.py
│   │       │   └── ocr.py
│   │       └── router.py
│   ├── core/
│   │   ├── config.py             # Pydantic Settings validate .env
│   │   └── security.py           # HMAC & Replay verification
│   └── main.py
├── pyproject.toml                # Quản lý dependencies (Poetry hoặc Uv)
└── Dockerfile
```

#### Middleware Xác thực HMAC & Chống Replay (`app/core/security.py`):

> 🐛 **Hai điểm bắt buộc:** (1) dùng `redis.asyncio`, client đồng bộ sẽ **block event loop** của FastAPI; (2) **verify chữ ký xong mới claim nonce**, nếu không ai cũng bơm rác vào Redis được mà không cần secret.

```python
import hashlib
import hmac
import time
from urllib.parse import quote, parse_qsl

import redis.asyncio as aioredis
from fastapi import Request, HTTPException

from app.core.config import settings

redis_client = aioredis.from_url(settings.REDIS_URL, decode_responses=True)

MAX_SKEW_SECONDS = 60


def _canonical_query(request: Request) -> str:
    """Sắp xếp theo key + URL-encode, khớp chính xác với phía NestJS."""
    pairs = sorted(parse_qsl(request.url.query, keep_blank_values=True))
    return "&".join(f"{quote(k, safe='')}={quote(v, safe='')}" for k, v in pairs)


async def verify_hmac_signature(request: Request) -> None:
    timestamp_str = request.headers.get("X-Timestamp")
    nonce = request.headers.get("X-Nonce")
    signature = request.headers.get("X-Signature")

    if not timestamp_str or not nonce or not signature:
        raise HTTPException(status_code=401, detail="Missing HMAC authentication headers")

    # ------------------------------------------------------------------
    # BƯỚC 1 — Verify chữ ký TRƯỚC TIÊN.
    # Chưa chứng minh được người gọi biết secret thì không tiêu tốn tài
    # nguyên nào (Redis, thời gian) cho request đó.
    # ------------------------------------------------------------------
    body_bytes = await request.body()
    body_hash = hashlib.sha256(body_bytes).hexdigest()

    canonical = "\n".join([
        request.method.upper(),
        request.url.path,
        _canonical_query(request),
        timestamp_str,
        nonce,
        body_hash,
    ])

    expected_sig = hmac.new(
        settings.INTERNAL_HMAC_SECRET.encode("utf-8"),
        canonical.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    # So sánh constant-time, chống Timing Attack.
    if not hmac.compare_digest(expected_sig, signature):
        raise HTTPException(status_code=403, detail="Invalid HMAC signature (data tampered)")

    # ------------------------------------------------------------------
    # BƯỚC 2 — Chống Replay: cửa sổ thời gian.
    # ------------------------------------------------------------------
    try:
        req_time = int(timestamp_str)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid timestamp format")

    if abs(time.time() - req_time) > MAX_SKEW_SECONDS:
        raise HTTPException(
            status_code=401,
            detail=f"Request expired (anti-replay window: {MAX_SKEW_SECONDS}s)",
        )

    # ------------------------------------------------------------------
    # BƯỚC 3 — Chống Duplicate: claim nonce SAU CÙNG.
    # ------------------------------------------------------------------
    claimed = await redis_client.set(f"ai_nonce:{nonce}", "1", ex=MAX_SKEW_SECONDS, nx=True)
    if not claimed:
        raise HTTPException(status_code=401, detail="Duplicate request detected (nonce used)")
```

#### Idempotency cho tác vụ tốn kém (`app/core/idempotency.py`):

Nonce chống _replay_, **không** chống _retry hợp lệ_. Client retry sinh nonce mới mỗi lần, nên nếu không có lớp này thì mỗi lần retry là một lần trả tiền cho LLM.

```python
import json
from fastapi import Request

IDEMPOTENCY_TTL = 60 * 60 * 24  # 24 giờ


async def get_cached_result(request: Request) -> dict | None:
    key = request.headers.get("Idempotency-Key")
    if not key:
        return None
    cached = await redis_client.get(f"ai_idem:{key}")
    return json.loads(cached) if cached else None


async def save_result(request: Request, result: dict) -> None:
    key = request.headers.get("Idempotency-Key")
    if key:
        await redis_client.set(f"ai_idem:{key}", json.dumps(result), ex=IDEMPOTENCY_TTL)
```

---

## 5. Checklist Kiểm Thử Bảo Mật M2M

- [ ] Gọi thử request không có header `X-Signature` ➔ Nhận mã lỗi HTTP 401.
- [ ] Thay đổi 1 ký tự trong body mà không đổi `X-Signature` ➔ Bị từ chối HTTP 403 (Tampering blocked).
- [ ] Sửa query string (`?limit=10` ➔ `?limit=99999`) giữ nguyên chữ ký ➔ Bị từ chối HTTP 403.
- [ ] Gửi request có chữ ký **sai** kèm `X-Nonce` mới ➔ Bị từ chối HTTP 403, **và** kiểm tra key `ai_nonce:<nonce>` **không** được tạo trong Redis (chứng minh nonce chỉ claim sau khi verify).
- [ ] Gửi request với `X-Timestamp` lùi lại 2 phút (chữ ký hợp lệ) ➔ Bị từ chối HTTP 401 (Replay Attack blocked).
- [ ] Gửi lại nguyên văn 1 request hợp lệ lần thứ 2 trong vòng 60s ➔ Bị từ chối HTTP 401 (Duplicate nonce blocked).
- [ ] Gửi body chứa **tiếng Việt có dấu** và trường `Date` ➔ Chữ ký khớp (kiểm chứng việc tự serialize body ở interceptor).
- [ ] Gửi 2 request cùng `Idempotency-Key` ➔ Lần 2 trả kết quả cache, log xác nhận **không** gọi LLM.
- [ ] Thử scan port từ IP ngoài không có trong Whitelist của UFW ➔ Kết nối bị drop (Timeout).
