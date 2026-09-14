---
title: Auth & Phân quyền
description: Xác thực kép Web/Mobile, token rotation, CASL ABAC 3 lớp
status: stable
updated: 2026-09-14
owner: Platform Team
---

# Kế hoạch Boilerplate 03: Xác thực Kép & Phân quyền CASL ABAC

> **Mục tiêu:** Xây dựng cơ chế xác thực kép (Dual-strategy Auth) an toàn tuyệt đối cho Web và Mobile, kết hợp với hệ thống phân quyền ABAC (Attribute-Based Access Control) dùng chung bằng CASL (`@casl/ability`).

---

## 1. Cơ chế Xác thực Kép (Dual-strategy Auth)

### 1.1 Khác biệt giữa Web và Mobile

- **Trình duyệt Web (`apps/web`):**
  - Lưu Access Token trong bộ nhớ RAM (`Zustand store`).
  - Lưu Refresh Token trong **`httpOnly`, `Secure`, `SameSite=Strict` Cookie** để triệt tiêu nguy cơ tấn công XSS trộm token.
- **Mobile App (`apps/mobile`):**
  - Lưu Access Token trong RAM (`Zustand store`).
  - Lưu Refresh Token trong vùng nhớ mã hóa phần cứng của hệ điều hành: **iOS Keychain** & **Android Keystore** qua `expo-secure-store`.

### 1.2 Luồng Đăng nhập & Làm mới Token (`apps/api`)

1. **Client gửi yêu cầu đăng nhập:**
   - Web: Request thông thường.
   - Mobile: Request đính kèm header `x-client-type: mobile`.
2. **Backend phản hồi:**
   - Nếu client là Web: Set cookie `refreshToken=...; HttpOnly; Secure; SameSite=Strict` và trả body `{ data: { accessToken, user } }`.
   - Nếu client là Mobile: Trả body `{ data: { accessToken, refreshToken, user } }`.
3. **Single-flight Refresh Token Lock (Phía Client):**
   - Khi có nhiều request đồng thời bị `401 Unauthorized`, chỉ cho phép đúng **1 request refresh duy nhất** được gọi lên backend.
   - Các request còn lại xếp hàng đợi và tự động thử lại khi có token mới.

---

### 1.3 Refresh Token Rotation & Reuse Detection

Cất token an toàn (httpOnly cookie / Keychain) mới giải quyết được **nơi để**, chưa giải quyết **vòng đời**. Không có phần này thì một refresh token bị lộ = 7 ngày toàn quyền.

**Mô hình token family:**

```
sessions
├─ id            uuid pk
├─ user_id       uuid
├─ family_id     uuid          -- 1 lần đăng nhập = 1 family
├─ token_hash    text          -- SHA-256 của refresh token, KHÔNG lưu token gốc
├─ parent_id     uuid null     -- token trước đó trong chuỗi rotation
├─ used_at       timestamptz null
├─ revoked_at    timestamptz null
├─ expires_at    timestamptz
└─ user_agent, ip_address      -- hiển thị "thiết bị đang đăng nhập"
```

**Luồng `POST /auth/refresh`:**

1. Hash token nhận được, tra trong `sessions`. Không thấy ➔ `401`.
2. **Nếu bản ghi đã có `used_at`** ➔ token đang bị dùng lại. Đây là dấu hiệu token bị đánh cắp:
   - **Thu hồi toàn bộ family** (`UPDATE sessions SET revoked_at = now() WHERE family_id = ...`).
   - Ghi log cảnh báo mức `warn` kèm `userId`, `ip`, `userAgent`.
   - Trả `401`, buộc đăng nhập lại trên mọi thiết bị của family đó.
3. Nếu hợp lệ: đánh dấu `used_at`, phát hành **cặp token mới** cùng `family_id`, `parent_id` trỏ về token vừa dùng.

**Quy tắc bắt buộc:**

- Refresh token là **one-time use**. Không bao giờ trả lại đúng refresh token cũ.
- Chỉ lưu `token_hash`, không lưu token gốc — DB bị lộ thì token vẫn vô dụng.
- `POST /auth/logout` thu hồi 1 family; `POST /auth/logout-all` thu hồi mọi family của user.
- Access token mang `jti` để có thể chặn ngay khi cần (denylist Redis, TTL = thời gian sống còn lại của token).

### 1.4 Lựa chọn `SameSite` cho Refresh Cookie

`SameSite=Strict` an toàn nhất nhưng **cookie sẽ không được gửi kèm khi trình duyệt quay về từ domain khác** — ví dụ redirect trở lại sau khi thanh toán hoặc sau OAuth callback. Người dùng vừa trả tiền xong sẽ thấy mình bị đăng xuất.

Quy ước của boilerplate:

| Thuộc tính | Giá trị                          | Lý do                                                   |
| :--------- | :------------------------------- | :------------------------------------------------------ |
| `HttpOnly` | `true`                           | JavaScript không đọc được ➔ XSS không trộm được token   |
| `Secure`   | `true`                           | Chỉ gửi qua HTTPS                                       |
| `SameSite` | `Lax`                            | Sống sót qua redirect trả về từ cổng thanh toán / OAuth |
| `Path`     | `/api/v1/auth`                   | Cookie không bị gửi kèm mọi request API khác            |
| CSRF       | **Bắt buộc** double-submit token | Bù lại phần `Lax` nới lỏng hơn `Strict`                 |

Chọn `Lax` **bắt buộc** đi kèm CSRF token — thiếu một trong hai là lỗi bảo mật.

---

## 2. Phân quyền CASL ABAC Dùng Chung (`packages/shared-types`)

### 2.1 Định nghĩa Ability Builder

Đặt tại `packages/shared-types/src/auth/ability.ts`:

```typescript
import { AbilityBuilder, createMongoAbility, MongoAbility } from '@casl/ability';

export type Action = 'manage' | 'create' | 'read' | 'update' | 'delete';
export type Subject = 'User' | 'Vendor' | 'Product' | 'Order' | 'Payout' | 'all';

export type AppAbility = MongoAbility<[Action, Subject]>;

export interface UserContext {
  id: string;
  role: 'PLATFORM_ADMIN' | 'VENDOR_ADMIN' | 'VENDOR_STAFF' | 'CUSTOMER';
  vendorId?: string;
}

export function defineAbilityFor(user: UserContext): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);

  if (user.role === 'PLATFORM_ADMIN') {
    can('manage', 'all'); // Platform Admin toàn quyền
  } else if (user.role === 'VENDOR_ADMIN') {
    can('manage', 'Product', { vendorId: user.vendorId });
    can('manage', 'Order', { vendorId: user.vendorId });
    can('manage', 'Payout', { vendorId: user.vendorId });
    can('read', 'Vendor', { id: user.vendorId });
    can('update', 'Vendor', { id: user.vendorId });
  } else if (user.role === 'VENDOR_STAFF') {
    can('read', 'Product', { vendorId: user.vendorId });
    can('create', 'Product', { vendorId: user.vendorId });
    can('update', 'Product', { vendorId: user.vendorId });
    can('read', 'Order', { vendorId: user.vendorId });
  } else {
    // CUSTOMER / BUYER
    // Chỉ sản phẩm ĐÃ XUẤT BẢN — thiếu điều kiện này thì khách đọc được hàng nháp
    can('read', 'Product', { isPublished: true });
    can('read', 'Vendor', { isActive: true }); // Xem trang cửa hàng công khai đang hoạt động
    can('create', 'Order'); // Khởi tạo đơn hàng từ bất kỳ Vendor nào
    can('read', 'Order', { customerId: user.id }); // Xem lịch sử đơn hàng cá nhân
  }

  return build();
}
```

---

## 3. Thực thi Phân quyền tại Backend (`apps/api`)

### 3.1 Cạm bẫy số 1 của CASL: kiểm tra ở mức _type_ không đủ

```typescript
// ❌ SAI — tưởng là đã chặn, thực ra không chặn gì cả
@CheckPolicies((ability) => ability.can('update', 'Product'))
```

Rule `can('manage', 'Product', { vendorId: user.vendorId })` mang **điều kiện trên thuộc tính**. Khi gọi `ability.can('update', 'Product')` với subject là **chuỗi type**, CASL không có instance để so điều kiện ➔ trả `true` nếu tồn tại _bất kỳ_ rule nào cho `Product`. Nghĩa là **Vendor A vẫn qua được guard khi sửa sản phẩm của Vendor B**.

➔ Guard chỉ là **lớp 1: chặn sớm theo vai trò**. Bắt buộc phải có **lớp 2** sau khi đã load entity.

### 3.2 Lớp 1 — `PoliciesGuard` (chặn sớm, trước khi vào service)

```typescript
@Controller('products')
@UseGuards(JwtAuthGuard, PoliciesGuard)
export class ProductsController {
  @Post()
  @CheckPolicies((ability) => ability.can('create', 'Product'))
  async createProduct(@Body() dto: CreateProductDto) { ... }

  @Patch(':id')
  @CheckPolicies((ability) => ability.can('update', 'Product')) // lớp 1: lọc CUSTOMER
  async updateProduct(@Param('id') id: string, @Body() dto: UpdateProductDto) { ... }
}
```

Tác dụng: loại bỏ ngay các vai trò hoàn toàn không có quyền (CUSTOMER gọi endpoint sửa sản phẩm ➔ `403` mà không tốn một truy vấn DB nào).

### 3.3 Lớp 2 — Kiểm tra trên instance (bắt buộc)

```typescript
import { subject } from '@casl/ability';
import { ForbiddenError } from '@casl/ability';

@Injectable()
export class ProductsService {
  async update(id: string, dto: UpdateProductDto, ability: AppAbility) {
    const product = await this.repo.findByIdOrThrow(id);

    // ✅ ĐÚNG — CASL so điều kiện { vendorId } với dữ liệu thật
    ForbiddenError.from(ability).throwUnlessCan('update', subject('Product', product));

    return this.repo.update(id, dto);
  }
}
```

`subject('Product', product)` gắn nhãn type cho object thuần để CASL biết áp rule nào. Thiếu bước này, CASL không nhận diện được object ➔ ném lỗi hoặc trả sai.

### 3.4 Ba lớp phòng thủ độc lập

| Lớp                               | Vị trí           | Chặn được gì                                | Chặn hụt gì                    |
| :-------------------------------- | :--------------- | :------------------------------------------ | :----------------------------- |
| 1. `PoliciesGuard`                | Trước controller | Sai vai trò                                 | Sai vendor (không có instance) |
| 2. `throwUnlessCan(subject(...))` | Trong service    | Sai vendor, sai chủ sở hữu                  | Lỗi dev quên gọi               |
| 3. **Postgres RLS**               | Trong database   | Mọi truy vấn, kể cả khi dev quên lớp 1 và 2 | —                              |

Lớp 3 là **chốt chặn cuối cùng và là lớp đáng tin nhất** vì nó không phụ thuộc vào việc lập trình viên có nhớ hay không. Xem [02-backend-core-va-drizzle-rls.md](02-backend-core-va-drizzle-rls.md). Hai lớp trên tồn tại để trả về mã lỗi `403` tường minh thay vì `404`/rỗng khó hiểu do RLS lọc mất.

## 4. Thực thi Phân quyền tại Frontend (`apps/web`)

### 4.1 `AbilityProvider` & `<Can>` Component

```tsx
import { createContext, useMemo } from 'react';
import { createContextualCan } from '@casl/react';
import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { useAuthStore } from '@/features/auth/store';
import { defineAbilityFor, type AppAbility } from '@repo/shared-types';

/** Ability rỗng cho khách chưa đăng nhập — không bao giờ để context là null. */
const anonymousAbility = new AbilityBuilder<AppAbility>(createMongoAbility).build();

export const AbilityContext = createContext<AppAbility>(anonymousAbility);
export const Can = createContextualCan(AbilityContext.Consumer);

export function AbilityProvider({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);

  // useMemo là BẮT BUỘC: thiếu nó, mỗi lần render tạo một object ability mới
  // ➔ context thay đổi tham chiếu ➔ toàn bộ cây <Can> re-render vô ích.
  const ability = useMemo(() => (user ? defineAbilityFor(user) : anonymousAbility), [user]);

  return <AbilityContext.Provider value={ability}>{children}</AbilityContext.Provider>;
}
```

Sử dụng trong giao diện:

```tsx
<Can I="create" a="Product">
  <Button onClick={openCreateModal}>Thêm sản phẩm mới</Button>
</Can>
```

Với kiểm tra trên bản ghi cụ thể, dùng `this` thay vì `a`:

```tsx
<Can I="update" this={subject('Product', product)}>
  <Button onClick={openEditModal}>Sửa</Button>
</Can>
```

### 4.2 Frontend authz chỉ là UX, không phải bảo mật

Ẩn nút bấm **không** là biện pháp bảo mật — người dùng vẫn gọi được API bằng `curl`. `<Can>` tồn tại để giao diện không hiển thị hành động sẽ thất bại. Quyền thật sự được thực thi ở backend (mục 3) và database (RLS).

Hệ quả thực tế: **cấm** dùng `<Can>` làm nơi duy nhất quyết định logic nghiệp vụ, và **cấm** đưa dữ liệu nhạy cảm xuống client rồi ẩn bằng CSS/điều kiện render.

---

## 5. Checklist Thực thi

- [ ] Đăng nhập trên web ➔ refresh token nằm trong cookie `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth`, **không** xuất hiện trong response body.
- [ ] Đăng nhập với `x-client-type: mobile` ➔ refresh token trả trong body, **không** set cookie.
- [ ] `document.cookie` trong DevTools **không** đọc được refresh token.
- [ ] Gọi `/auth/refresh` 2 lần với **cùng** một refresh token ➔ lần 2 trả `401` **và** toàn bộ family bị thu hồi (kiểm tra `revoked_at` trong bảng `sessions`).
- [ ] Bắn 5 request đồng thời khi access token hết hạn ➔ log xác nhận chỉ có **1** lần gọi `/auth/refresh`.
- [ ] Vendor A gọi `PATCH /products/:id` với `id` của Vendor B ➔ nhận `403` từ lớp 2 (không phải `404` do RLS lọc).
- [ ] Xóa lớp 2 tạm thời ➔ vẫn không sửa được dữ liệu Vendor B (chứng minh RLS là chốt chặn độc lập).
- [ ] Bảng `sessions` chỉ chứa `token_hash`, grep toàn bảng không thấy token dạng gốc.
