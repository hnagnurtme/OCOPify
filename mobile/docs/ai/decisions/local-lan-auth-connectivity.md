---
title: Dùng URL LAN hiện tại cho xác thực mobile
status: Đã chốt
date: 2026-11-06
lane: auth-polish
scope: mobile networking, API listener và development CORS
---

## Bối cảnh

App đang chạy trong `mobile/` (Expo SDK 58), khác workspace `apps/mobile/` (SDK 57). `.env` trỏ tới IP cũ `172.31.99.177`; interface en0 hiện có IP `172.16.98.187`. Backend đã trả HTTP 200 tại IP hiện tại qua `/healthz`. Repo không có index CodeGraph.

## Quyết định

Dùng `EXPO_PUBLIC_API_URL` làm cấu hình URL duy nhất, giữ `/api/v1` trong URL và cập nhật `.env` local. Log địa chỉ API ngay trước request login/register/Google chỉ trong development; không log body hoặc token. Bind NestJS tường minh vào `0.0.0.0`; phản chiếu origin trong development để hỗ trợ browser trên LAN với credentials, giữ allowlist cho test/production.

Thêm app.config.ts để đọc cấu hình tĩnh và bật ngoại lệ HTTP khi URL bắt đầu bằng http, ngoại trừ profile production. Android dùng plugin chính thức expo-build-properties, vì usesCleartextTraffic không thuộc ExpoConfig.android của SDK 58. iOS dùng NSAllowsLocalNetworking và mô tả quyền truy cập LAN. Không tắt ATS toàn cục. Thay đổi native cần prebuild và build lại development client; Expo Go dùng quyền của chính Expo Go.

## Phạm vi ảnh hưởng

API client được các service auth, catalog, cart và vendor dùng chung; chỉ đổi nguồn URL và thêm log ở đường dẫn xác thực. Không đổi hợp đồng API, DTO, schema, navigation hoặc logic phiên đăng nhập. Các chỉnh sửa đang có của người dùng được giữ nguyên.

## Xác minh và vận hành

Chạy lint/typecheck riêng cho mobile và các lệnh tương ứng tại root. Kiểm tra Expo config và HTTP health/preflight; việc đăng nhập trên điện thoại thật cần kiểm tra sau khi reload app và cấp quyền Local Network. Nếu IP Wi-Fi thay đổi, cập nhật `.env` và reload. CORS áp dụng cho browser; lỗi mạng native còn phụ thuộc routing, firewall và quyền hệ điều hành.

## Kết quả kiểm tra

- `just typecheck` tại `mobile/`: đạt. Lint riêng `app.config.ts`, `src/services/api-client.ts`, `apps/api/src/main.ts`, `apps/api/src/setup.ts`: đạt.
- Lint toàn app còn lỗi ở `scripts/check-responsive-layout.cjs` (`__dirname`) và `src/shared/ui/cart-toast.tsx` (refs trong render), ngoài phạm vi sửa mạng.
- Typecheck root bị chặn bởi `apps/mobile/tsconfig.json` dùng `baseUrl` deprecated. Lint root bị chặn bởi dependency `google-auth-library` chưa resolve ở backend.
- Expo introspection: Android manifest có `android:usesCleartextTraffic=true`, iOS có `NSAllowsLocalNetworking=true` với URL HTTP local. Khi `EAS_BUILD_PROFILE=production`, cả hai là false.
- Backend LAN: GET `/healthz` trả 200; preflight POST `/api/v1/auth/login` từ origin `http://172.16.98.187:8081` trả 204 và đúng CORS headers; POST login với body rỗng trả 422 `VALIDATION_FAILED`, chứng minh endpoint truy cập được từ máy phát triển.
- Chưa thử đăng nhập với tài khoản thật trên điện thoại; chưa build lại native client.
- Expo install cập nhật `package-lock.json`, đồng bộ cả các dependency đã có trong package.json nhưng còn thiếu trong lockfile cũ.

## Thao tác trên thiết bị

Trong thư mục `mobile/`, chạy `just start` rồi reload Expo Go. Máy và điện thoại cần cùng mạng LAN; mở `http://172.16.98.187:3000/healthz` trên điện thoại để kiểm tra routing/firewall. Cấp quyền Local Network cho Expo Go hoặc development client trong Settings trên iOS. Với development client riêng, đồng bộ native config (iOS: `just prebuild-ios`) và build/cài lại app. Native config của dự án không thay đổi binary Expo Go.
