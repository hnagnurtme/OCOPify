---
title: Mobile Expo
description: Quy tắc riêng cho apps/mobile — kế thừa rules Frontend React
status: draft
updated: 2026-09-14
owner: Platform Team
---

# 05 — Mobile Expo (`apps/mobile`)

> Kế thừa toàn bộ [04-frontend-react.md](04-frontend-react.md) về component, state, data fetching và form. File này chỉ ghi phần **khác biệt**.

---

## Phần A. Monorepo

### A1. Metro phải được cấu hình cho symlink pnpm 🤖

```javascript
const config = getDefaultConfig(projectRoot);
config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];
// Bắt buộc với pnpm: tắt tra cứu phân cấp để tránh resolve nhầm bản sao thư viện
config.resolver.disableHierarchicalLookup = true;
config.resolver.unstable_enablePackageExports = true;
```

**Vì sao:** pnpm không làm phẳng `node_modules`. Thiếu cấu hình này, Metro nạp hai bản React khác nhau ➔ lỗi "Invalid hook call" rất khó truy.

### A2. Package dùng chung phải xuất source TS, không xuất bundle 👀

Metro tự transpile. Bước build riêng cho package nội bộ chỉ làm chậm vòng lặp dev.

### A3. Package dùng chung không được đụng API riêng của nền tảng 🤖

`@repo/shared-types` không được import `window`, `document`, `fs`, hay `react-native`. Nó phải chạy được ở cả ba nơi: Node, trình duyệt, React Native.

---

## Phần B. Lưu trữ

### B1. Dữ liệu nhạy cảm **chỉ** vào `expo-secure-store` 🤖

| Dữ liệu                            | Nơi lưu                                   |
| :--------------------------------- | :---------------------------------------- |
| Refresh token                      | `expo-secure-store` (Keychain / Keystore) |
| Access token                       | RAM (Zustand), không persist              |
| Theme, ngôn ngữ, onboarding đã xem | `AsyncStorage`                            |
| Cache dữ liệu sản phẩm             | TanStack Query persister                  |

**Vì sao:** `AsyncStorage` là plaintext. Trên máy đã root/jailbreak, và trong bản sao lưu thiết bị, nó đọc được.

**Cưỡng chế:** 🤖 `no-restricted-imports` cấm `AsyncStorage` ngoài `lib/storage/`.

### B2. `keychainAccessible` khai tường minh 👀

```typescript
await SecureStore.setItemAsync(KEY, token, {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
});
```

**Đánh đổi cần biết:** `THIS_DEVICE_ONLY` nghĩa là token **không** theo bản sao lưu sang máy mới — người dùng đổi điện thoại sẽ phải đăng nhập lại. Đây là lựa chọn có chủ đích, đổi bảo mật lấy một chút bất tiện.

---

## Phần C. Cấu hình & Build

### C1. Dùng `app.config.ts`, không dùng `app.json` tĩnh 👀

Cần đọc biến môi trường theo từng profile build.

### C2. Cấm secret trong `extra` của app config 🤖

**Vì sao:** mọi thứ trong bundle mobile đều **trích xuất được**. Không có "secret phía client". API key cần bảo mật phải nằm ở backend.

### C3. Ba profile EAS: `development`, `preview`, `production` 👀

### C4. OTA update chỉ cho thay đổi JS 👀

Đổi native module (thêm thư viện có mã native, đổi permission) ➔ bắt buộc build mới. Đẩy OTA trong trường hợp này làm app crash ngay khi mở.

---

## Phần D. Riêng của React Native

### D1. Dùng component của `react-native`, không dùng thẻ HTML 🤖

Không `<div>`, không `<p>`, không `onClick`.

### D2. Danh sách dùng `FlatList` / `FlashList`, không dùng `.map()` trong `ScrollView` 🤖

`.map()` render toàn bộ phần tử ngay lập tức ➔ đứng hình với danh sách dài.

### D3. Mọi màn hình bọc `SafeAreaView` 👀

Tai thỏ và thanh home sẽ che nội dung.

### D4. Kiểm thử trên thiết bị thật trước khi merge 👀

Simulator không phản ánh đúng hiệu năng, bàn phím, và Keychain.

---

## Phần E. Khác biệt về mạng

### E1. Xử lý mất mạng là bắt buộc 👀

Điện thoại **sẽ** mất sóng. Mọi màn hình phụ thuộc mạng cần trạng thái offline và nút thử lại.

### E2. Timeout ngắn hơn web 💡

Mạng di động chậm nhưng người dùng ít kiên nhẫn hơn. Đặt timeout 10s kèm nút thử lại tường minh, thay vì 30s im lặng.

### E3. Header `x-client-type: mobile` gắn ở client chung, không gắn thủ công từng nơi 🤖
