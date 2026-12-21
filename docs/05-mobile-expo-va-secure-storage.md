---
title: Mobile App
description: Expo Router trong monorepo, Metro resolver, Keychain/Keystore và kiến trúc 2 bề mặt Customer/Vendor
status: stable
updated: 2026-12-21
owner: Platform Team
---

# 05 — Mobile App với Expo & Secure Storage

> **Mục tiêu:** Tích hợp ứng dụng di động React Native (Expo Router) vào Turborepo Monorepo, cấu hình Metro resolver xử lý pnpm symlinks không nhân đôi React, bảo mật token qua phần cứng và tái sử dụng hợp đồng dùng chung từ `@repo/shared-types` & `@repo/api-contract`.

---

## 1. Cấu hình Expo SDK trong Turborepo Monorepo

### 1.1 Cấu hình động `apps/mobile/app.config.ts`

Dự án sử dụng `app.config.ts` thay vì `app.json` tĩnh để tiêm biến môi trường theo profile (`EXPO_PUBLIC_APP_ENV`, `EAS_BUILD_PROFILE`, `EXPO_PUBLIC_API_URL`):

- **Deep link scheme:** `ocopify` (phục vụ callback OAuth2 và mở màn hình từ thông báo).
- **Plugins kích hoạt:** `expo-router`, `expo-secure-store`, `expo-web-browser`, `expo-build-properties`.
- **An toàn mạng (ATS / Cleartext):** `NSAllowsLocalNetworking` (iOS) và `usesCleartextTraffic` (Android) chỉ được bật khi chạy dev với `http://`; ở `production` mặc định khóa tuyệt đối về HTTPS.
- **Experiments:** Bật `typedRoutes: true` và `reactCompiler: true`.

### 1.2 Cấu hình `metro.config.js` cho pnpm monorepo

Với pnpm symlinks, nếu Metro không ghim nguồn `react` / `react-native`, ứng dụng sẽ tải hai instance React và gây lỗi runtime `"Invalid hook call"`. Cấu hình thực tế tại `apps/mobile/metro.config.js`:

```javascript
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');
const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];
config.resolver.unstable_enablePackageExports = true;
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  react: path.resolve(projectRoot, 'node_modules/react'),
  'react-native': path.resolve(projectRoot, 'node_modules/react-native'),
};
```

Ngoài ra, `config.resolver.resolveRequest` ép mọi import `react`, `react-native`, `react-native-web` và `react-native/Libraries/*` đều phân giải từ gốc `apps/mobile/src/app/_layout.tsx` để bảo đảm chỉ có một instance duy nhất.

---

## 2. Cấu trúc màn hình (Expo Router — `apps/mobile/src/app/`)

Ứng dụng di động hỗ trợ đồng thời cả **Khách hàng (Customer)** và **Chủ gian hàng / Nhân viên HTX (Vendor)**:

| Phân hệ                  | Đường dẫn (`src/app/`)                                                                                                                          | Màn hình chính                                                 |
| :----------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------- |
| **Xác thực**             | `login.tsx`, `register.tsx`, `forgot-password.tsx`                                                                                              | Đăng nhập, đăng ký OTP, quên mật khẩu                          |
| **Khám phá & Bản đồ**    | `home.tsx`, `map.tsx`, `search.tsx`, `story/[slug].tsx`                                                                                         | Trang chủ, bản đồ số OCOP, tìm kiếm, câu chuyện HTX            |
| **Sản phẩm & Gian hàng** | `product/[id].tsx`, `vendor/[id].tsx`, `vendor/register.tsx`                                                                                    | Chi tiết sản phẩm, gian hàng HTX, đăng ký mở gian hàng         |
| **Mua sắm & Đơn hàng**   | `cart/`, `checkout/`, `order/tracking/[id].tsx`                                                                                                 | Giỏ hàng đa HTX, thanh toán, theo dõi vận đơn                  |
| **Giao tiếp & Hỗ trợ**   | `messages.tsx`, `chat/[vendorId].tsx`, `support.tsx`                                                                                            | Danh sách hội thoại, chat trực tiếp HTX, trung tâm hỗ trợ      |
| **Hồ sơ cá nhân**        | `profile/` (`edit`, `addresses`, `orders`, `vouchers`, `payments`, `notifications`, `change-password`)                                          | Quản lý tài khoản, sổ địa chỉ, lịch sử đơn, voucher, thông báo |
| **Kênh HTX `(vendor)`**  | `(vendor)/` (`dashboard`, `orders`, `products`, `inventory`, `certifications`, `promotions`, `revenue`, `store-settings`, `account`, `support`) | Vận hành gian hàng HTX ngay trên điện thoại                    |

---

## 3. Bảo mật Lưu trữ Token (`expo-secure-store`)

Không bao giờ lưu Refresh Token trong `AsyncStorage` vì dữ liệu lưu dạng plain text. Luồng bảo mật phiên trên Mobile tách rõ hai tầng lưu trữ:

```mermaid
flowchart LR
    API["NestJS Auth API (x-client-type: mobile)"] -->|"accessToken + refreshToken"| APP["Mobile App"]
    APP -->|"Access Token (ngắn hạn 15m)"| RAM["RAM Only (Zustand Store, không persist)"]
    APP -->|"Refresh Token (dài hạn 7d)"| SEC["expo-secure-store (iOS Keychain / Android Keystore)"]
    SEC -.->|"WHEN_UNLOCKED_THIS_DEVICE_ONLY"| LOCK["Không sao lưu sang thiết bị khác"]
```

```typescript
import * as SecureStore from 'expo-secure-store';

const REFRESH_TOKEN_KEY = 'boilerplate_refresh_token';

export const tokenStorage = {
  async getRefreshToken(): Promise<string | null> {
    return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  },
  async setRefreshToken(token: string): Promise<void> {
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },
  async clearRefreshToken(): Promise<void> {
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  },
};
```

---

## 4. Tái sử dụng Tài nguyên từ Monorepo

- **Shared Types & Ability:** Dùng chung `@repo/shared-types` cho enums (`UserRole`, `EntityType`, `ProductStatus`) và CASL `defineAbilityFor()`.
- **Typed API Contract:** Dùng chung type sinh từ OpenAPI tại `@repo/api-contract`.
- **HTTP Client Mobile:** Tự động gắn header `x-client-type: mobile` để Backend trả Refresh Token trong body thay vì `HttpOnly Cookie`, đồng thời tự thay `localhost` bằng IP máy dev (`hostUri`) khi chạy trên thiết bị thật ở môi trường `development`.

---

## 5. Checklist Thực thi

- [x] `just mobile` khởi chạy được Metro và resolve đúng `@repo/shared-types` & `@repo/api-contract` qua pnpm symlinks.
- [x] `just build` export thành công bundle web của `@repo/mobile` (`expo export --platform web`).
- [x] `just test` chạy pass bộ unit test của `@repo/mobile` (kiểm tra resolve `hostUri` & trạng thái health).
- [x] `metro.config.js` bật `unstable_enablePackageExports = true` và ghim duy nhất 1 instance `react` / `react-native`.
- [x] Refresh token lưu trong `expo-secure-store` với `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; Access token chỉ giữ trên RAM.
- [x] `app.config.ts` tắt cleartext HTTP khi build profile `production`.
