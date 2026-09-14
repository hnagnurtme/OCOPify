---
title: Mobile App
description: Expo SDK trong monorepo, Metro resolver, Keychain/Keystore
status: draft
updated: 2026-09-14
owner: Platform Team
---

# Kế hoạch Boilerplate 05: Mobile App với Expo & Secure Storage

> **Mục tiêu:** Tích hợp ứng dụng di động React Native sử dụng Expo SDK vào Monorepo, cấu hình Metro bundler dùng chung packages và bảo mật token qua phần cứng.

---

## 1. Cấu hình Expo SDK trong Turborepo Monorepo

### 1.1 Thư mục `apps/mobile/`

- Khởi tạo với Expo Router hoặc React Navigation.
- `metro.config.js`: Cấu hình mở rộng Metro để giải quyết các packages symlink nội bộ (`@repo/shared-types`, `@repo/api-contract`):

```javascript
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

module.exports = config;
```

---

## 2. Bảo mật Lưu trữ Token (`expo-secure-store`)

Không bao giờ lưu refresh token trong `AsyncStorage` thông thường vì nó nằm ở dạng text không mã hóa.

### 2.1 Storage Adapter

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

## 3. Tái sử dụng Tài nguyên từ Monorepo

- Sử dụng chung `@repo/shared-types` cho Enums (`UserRole`), User types, và CASL `defineAbilityFor()` (bảo vệ quyền xem/mua sản phẩm của Customer và thao tác của Vendor).
- Sử dụng chung TanStack Query v5 logic giữa Web và Mobile.
- Định nghĩa API client riêng cho Mobile có đính kèm header `x-client-type: mobile` để Backend trả Refresh Token trong response body.

---

## 4. Checklist Thực thi

- [ ] `pnpm --filter mobile start` chạy được, Metro resolve đúng `@repo/shared-types` qua symlink pnpm.
- [ ] Sửa 1 file trong `packages/shared-types` ➔ app mobile hot-reload nhận thay đổi.
- [ ] Đăng nhập rồi kill app, mở lại ➔ vẫn còn phiên (refresh token đọc được từ SecureStore).
- [ ] Refresh token **không** xuất hiện trong AsyncStorage (kiểm tra bằng debug menu).
- [ ] Đăng xuất ➔ `SecureStore.getItemAsync` trả `null`.
- [ ] Build EAS profile `preview` thành công trên cả iOS và Android.
