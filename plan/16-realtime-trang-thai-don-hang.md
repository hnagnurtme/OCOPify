# Plan 16: Trạng thái đơn hàng realtime bằng SSE

> **Trạng thái:** đang thi công. Chủ dự án chốt SSE và trigger Postgres ngày 2026-12-29, theo [DR-0069](../docs/ai/decisions/0069-trang-thai-don-hang-realtime-bang-sse.md). Bảng theo dõi ở mục 4.
>
> **Ngày:** 2026-12-29. **Nhánh:** `feat/order-status-realtime`.
> **Nền:** [vòng đời đơn hàng](../docs/feature/order-lifecycle.md), DR-0058 (một máy Lightsail, Cloudflare Tunnel), DR-0068 (bưu tá giả lập).

---

## 1. Mục tiêu và phạm vi

Khi đơn đổi trạng thái, màn hình đang mở tự cập nhật trong khoảng 2 giây, không cần tải lại trang.

| Người xem      | Màn hình                                | Hiện tại                                     |
| -------------- | --------------------------------------- | -------------------------------------------- |
| Khách          | `/profile/orders`, `/orders/:orderCode` | Chỉ tự hỏi lại mỗi 3 giây khi chờ thanh toán |
| Khách          | Chuông thông báo                        | Hỏi lại mỗi 15 giây                          |
| HTX            | `/vendor/orders`, chi tiết đơn          | Không tự cập nhật                            |
| Admin          | `/disputes/cases`, `/disputes/returns`  | Không tự cập nhật                            |
| Admin (bưu tá) | `/dev/shipper-simulator`                | Hỏi lại mỗi 5 giây                           |

**Ngoài phạm vi:** chat (cần gửi hai chiều, xét riêng), ứng dụng mobile, thông báo đẩy khi đã đóng trình duyệt, các trang `/finance/*`.

**Tiêu chí xong:**

- Mở hai trình duyệt, khách và HTX. HTX bấm "Xác nhận đơn", trang của khách đổi trạng thái trong 2 giây.
- Rút mạng 30 giây rồi nối lại: trang tự về đúng trạng thái mới nhất.
- Khách A không bao giờ nhận sự kiện của khách B; HTX A không nhận sự kiện của HTX B. Có test.
- Tắt SSE thì web vẫn chạy đúng nhờ hỏi lại định kỳ.

---

## 2. Chọn SSE

| Tiêu chí                    | SSE                                      | WebSocket                                                 |
| --------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| Hướng dữ liệu cần có        | Một chiều, máy chủ báo xuống: đủ         | Hai chiều: thừa, thao tác vẫn đi qua REST                 |
| Xác thực, giới hạn tần suất | Dùng lại `JwtAuthGuard`, throttler, CORS | Phải viết lại cho gateway và lúc bắt tay                  |
| Thư viện mới                | Không (`@Sse` có trong NestJS)           | `@nestjs/websockets` và `socket.io` hoặc `ws`, cả hai đầu |
| Hạ tầng                     | HTTP thường, qua tunnel hiện có          | Tunnel cũng hỗ trợ, thêm một giao thức phải theo dõi      |

**Quyết định đề xuất: SSE.** Trạng thái đơn chỉ đi từ máy chủ xuống. WebSocket đáng xét lại khi làm chat realtime.

---

## 3. Thiết kế

```mermaid
flowchart LR
    W[API ghi trạng thái<br/>trong transaction] --> T[Trigger Postgres<br/>pg_notify]
    T -->|chỉ gửi sau COMMIT| L[OrderEventsListener<br/>1 kết nối LISTEN]
    L --> H[OrderEventsHub<br/>lọc theo người xem]
    H -->|SSE| B[Trình duyệt]
    B -->|gọi lại REST, qua RLS| W2[API đọc đơn]
```

### 3.1 Phát sự kiện từ trigger, không từ service

`sub_orders` được cập nhật ở khoảng 20 chỗ, trong hơn chục file (`checkout`, `payments`, `logistics`, `vendor-orders`, `disputes`, `admin-finance`). Gọi `publish()` ở từng chỗ có hai rủi ro: quên một chỗ, và gửi trước khi transaction commit.

Trigger `AFTER INSERT OR UPDATE` gọi `pg_notify` tránh cả hai. Postgres chỉ gửi sau khi commit, và bỏ thông báo khi rollback.

| Bảng         | Khi nào phát                                 |
| ------------ | -------------------------------------------- |
| `orders`     | `status` đổi                                 |
| `sub_orders` | Dòng mới, hoặc `status`, `escrow_status` đổi |
| `shipments`  | Dòng mới, hoặc `shipping_status` đổi         |
| `disputes`   | Dòng mới, hoặc `status` đổi                  |

### 3.2 Sự kiện chỉ là tín hiệu "có thay đổi"

Payload của `pg_notify` chỉ chứa loại bảng và các id. Sự kiện gửi xuống trình duyệt:

```json
{ "type": "order.changed", "orderId": "…", "subOrderId": "…" }
```

Không gửi trạng thái, số tiền, tên hay địa chỉ. Trình duyệt nhận tín hiệu rồi gọi lại REST, nên RLS và quyền hiện có vẫn quyết định người xem thấy gì. Mất hoặc trùng một sự kiện cũng không làm sai dữ liệu.

### 3.3 Lọc người nhận

| Người xem                                         | Nhận sự kiện khi                       |
| ------------------------------------------------- | -------------------------------------- |
| Mọi tài khoản đăng nhập                           | `buyerId` là chính họ                  |
| Thành viên HTX                                    | `vendorId` là gian hàng đang hoạt động |
| Admin có quyền đọc đơn hoặc khiếu nại (theo CASL) | Mọi sự kiện                            |

- `vendorId` lấy từ `AuthContext` đã kiểm tư cách thành viên trong DB, không lấy từ query string.
- `shipments` không có `buyer_id`. Listener tra `buyer_id` theo `sub_order_id` qua `TransactionManager`, không đọc trong trigger, vì trigger chạy dưới RLS của người ghi.

### 3.4 Endpoint

`GET /api/v1/realtime/orders`, `Content-Type: text/event-stream`.

- **Xác thực:** header `Authorization` như mọi API. `EventSource` của trình duyệt không gửi được header, nên web đọc luồng bằng `fetch`. Không đưa token vào URL, vì URL nằm lại trong log.
- **Hết hạn token:** máy chủ đóng luồng khi access token hết hạn (15 phút). Web làm mới token rồi nối lại. Nhờ vậy, người bị khóa hoặc bị gỡ khỏi HTX mất luồng sau tối đa 15 phút.
- **Giữ kết nối:** gửi dòng `: ping` mỗi 25 giây để Cloudflare không cắt kết nối im lặng.
- **Header:** `Cache-Control: no-cache, no-transform`.
- **Bọc response:** thêm decorator bỏ envelope sẵn có (`NO_ENVELOPE_KEY`), vì `TransformInterceptor` sẽ bọc từng sự kiện thành `{ data }`.
- **Dạng trên dây:** mỗi tín hiệu là `id: <n>` rồi `data: <JSON>`, không có dòng `event:`. `id` do NestJS tự đánh, không dùng để nối lại. Web bỏ qua dòng `id:`, dòng trống và dòng `: ping`.
- **Tắt tính năng:** `REALTIME_ENABLED=false` trả 503 `application/problem+json` trước khi gửi header của luồng.
- **Trace:** route này không có span HTTP, nên response không có `x-trace-id` và lỗi của nó không có `traceId`.
- **Giới hạn:** tối đa 5 luồng mỗi tài khoản; vượt thì đóng luồng cũ nhất.
- **Tắt máy chủ:** đóng mọi luồng khi bắt đầu shutdown. Không làm thì mỗi lần deploy chờ hết `stop_grace_period` 30 giây.

### 3.5 Phía web

- Một kết nối cho mỗi tab, mở khi đã đăng nhập, đóng khi đăng xuất. Đặt ở `lib/realtime`, dùng lại token và luồng refresh của `lib/http`.
- Nhận sự kiện thì gộp trong 300 ms rồi `invalidateQueries`. TanStack Query chỉ tải lại truy vấn đang hiển thị.
- `lib` không được import `features`. Bảng khóa truy vấn đặt ở `app`, gồm: `['user-orders']`, `['my-orders']`, `['order-detail']`, `['user-notifications']` và khóa đếm chưa đọc, `vendorOrdersKeys.all`, `vendorOrdersKeys.stats`, `disputeKeys.all`, `['logistics-shipments']`.
- Mất kết nối: nối lại sau 1, 2, 4… tối đa 30 giây, cộng độ lệch ngẫu nhiên. Nối lại xong thì invalidate toàn bộ khóa trên một lần, để bù sự kiện đã lỡ.
- Tab ẩn quá 5 phút: đóng luồng. Hiện lại: nối lại và invalidate.
- **Dự phòng:** luồng đang sống thì hỏi lại định kỳ giãn ra 60 giây. Luồng chết thì về nhịp hiện tại. Riêng trang chờ thanh toán giữ 3 giây.

**Khi thi công (pha 3), chi tiết hơn hoặc khác bản trên:**

- Thêm `['order-statement']` vào bảng khóa. Đợt gộp 300 ms có trần chờ 1 giây, để tín hiệu đến liên tục không hoãn mãi việc tải lại.
- Lần kết nối đầu không invalidate. Mọi lần kết nối thành công sau một lần hỏng, đứt hoặc đóng thì invalidate.
- Ngoài 404 và 503, phản hồi 200 không phải `text/event-stream` cũng được coi là chưa có realtime (thử lại sau 5 phút). 429 chờ theo `Retry-After`.
- Backoff chỉ đặt lại khi luồng đã sống 60 giây. Một tài khoản mở hơn 5 tab thì các tab vẫn thay nhau đuổi luồng cũ nhất; nhịp này cần đo ở pha 4.
- `lib/http` thêm `openStream`, trả `Response` thô. Đổi gian hàng đang hoạt động cũng mở lại luồng, vì máy chủ chốt gian hàng lúc kết nối.

---

## 4. Các pha

| Pha | Nội dung                                         | Chặn bởi |
| --- | ------------------------------------------------ | -------- |
| 0   | Chốt quyết định, thử SSE qua Cloudflare Tunnel   | Không    |
| 1   | Migration trigger, listener, hub                 | Pha 0    |
| 2   | Endpoint SSE                                     | Pha 1    |
| 3   | Web: kết nối và cập nhật màn hình                | Pha 2    |
| 4   | Kiểm thử đầu cuối, giám sát, tài liệu, phát hành | Pha 3    |

**Theo dõi:**

| Pha | Trạng thái                        | Commit  |
| --- | --------------------------------- | ------- |
| 0   | Xong DR. Thử tunnel chờ người làm |         |
| 1   | Xong                              | d0dcc81 |
| 2   | Xong                              | f7eb2f6 |
| 3   | Xong                              |         |
| 4   | Chưa làm                          |         |

### Pha 0: chốt quyết định

- [x] Viết DR-0069: chọn SSE, phát từ trigger, thêm một kết nối Postgres ngoài `TransactionManager` chỉ để `LISTEN`.
- [ ] Thử SSE qua Cloudflare Tunnel ít nhất 5 phút: sự kiện tới ngay, không bị gom, kết nối không bị cắt.
      Chờ người làm: cần tunnel có tên, tức hạ tầng production. Quick Tunnel không thay được, vì Cloudflare ghi rõ loại này không hỗ trợ SSE. Cách kiểm nằm ở pha 4, chạy ngay sau khi API lên production.

**Nếu thử không đạt:** đặt `REALTIME_ENABLED=false`, web về hỏi lại định kỳ như trước, rồi xét WebSocket.

### Pha 1: nguồn sự kiện

- [x] Migration `0054`: hàm và trigger cho 4 bảng ở mục 3.1, kênh `order_events`. Chỉ phát khi giá trị thật sự đổi (`IS DISTINCT FROM`).
- [x] Module `realtime`: `OrderEventsListener` giữ một `pg.Client` riêng, ngoài pool, tự nối lại khi rớt. Nối lại xong thì hub gửi `resync` cho mọi luồng.
- [x] `OrderEventsHub`: danh sách luồng trong bộ nhớ, hàm lọc người nhận là hàm thuần để dễ test.
- [x] **Test tích hợp:** đổi trạng thái rồi commit thì nhận đúng một sự kiện; rollback thì không nhận; cập nhật cột khác thì không nhận.

### Pha 2: endpoint

- [x] Controller SSE theo mục 3.4, khai báo trong OpenAPI, chạy lại `pnpm contract:generate`.
- [x] **Test:** thiếu token trả 401; khách A không nhận sự kiện của khách B; HTX A không nhận của HTX B; tài khoản HTX tự mua hàng vẫn nhận sự kiện của đơn mình mua; token hết hạn thì luồng đóng; shutdown đóng hết luồng.

### Pha 3: web

- [x] `lib/realtime`: đọc luồng bằng `fetch`, tách sự kiện, nối lại, đóng khi tab ẩn lâu.
- [x] Gắn vào `app/providers.tsx`; bảng khóa truy vấn theo mục 3.5.
- [x] Giãn nhịp hỏi lại của `use-user-notifications` và `useShipments` khi luồng đang sống.
- [x] **Test:** sự kiện bị cắt giữa hai gói vẫn đọc đúng; nhiều sự kiện liền nhau chỉ gọi lại một lần; 401 thì refresh rồi nối lại; đăng xuất thì đóng luồng.

### Pha 4: kiểm thử và phát hành

- [ ] Kiểm bằng tay trên stack local với kịch bản COD hai gian hàng: đặt, xác nhận, giao, khiếu nại, thu hồi, hoàn tiền. Mở sẵn cửa sổ khách, HTX, admin.
- [ ] Đo với 200 luồng cùng lúc: RAM của `api` và số kết nối Postgres.
- [ ] Metrics: số luồng đang mở, số sự kiện mỗi phút, số lần listener nối lại. Cảnh báo khi listener mất kết nối quá 2 phút.
- [ ] Biến môi trường `REALTIME_ENABLED` để tắt nhanh. Tắt thì endpoint trả 503, web về hỏi lại định kỳ.
- [ ] Cập nhật `docs/feature/order-lifecycle.md` và `CHANGELOG.md`.

**Thứ tự phát hành:** web lên khi merge vào `main`, API chỉ lên khi đẩy tag. Web phải coi 404 và 503 là "chưa có realtime" và chạy như hiện tại. Đẩy tag ngay sau khi merge.

---

## 5. Rủi ro

| Rủi ro                                                     | Cách xử lý                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Trigger lỗi làm hỏng luôn thao tác đặt hàng                | Hàm trigger chỉ dựng JSON từ `NEW` và gọi `pg_notify`, không truy vấn bảng khác |
| Chạy nhiều bản `api`                                       | Mỗi bản tự `LISTEN` và tự phục vụ luồng của mình; không phải đổi thiết kế       |
| Nhiều người cùng gọi lại API sau khi máy chủ khởi động lại | Nối lại có độ lệch ngẫu nhiên; chỉ tải lại truy vấn đang hiển thị               |
| Throttler chặn khi nối lại nhiều lần                       | Nối lại giãn dần; đo trong pha 4 với giới hạn hiện tại 120 lần mỗi phút         |
| Trace của luồng kéo dài 15 phút làm lệch số đo độ trễ      | Loại endpoint này khỏi auto-instrumentation HTTP và khỏi SLO độ trễ             |

---

## 6. Đã chốt (2026-12-29)

1. Dùng SSE. WebSocket để lại cho chat.
2. Phát sự kiện từ trigger Postgres.
3. Ứng dụng mobile nằm ngoài đợt này.
