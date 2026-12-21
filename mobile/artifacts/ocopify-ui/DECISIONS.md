# UI delivery decision — 2026-10-28

Prepare complete replacement sources for home, search and product detail in an isolated preview; do not overwrite either active worktree. Preserve existing UI tokens (#1E6915), sections, API client, product parser and route behavior. Use live categories/vendors and remove fabricated search trends/history. Debounce search by 350 ms, ignore stale responses, respect safe-area insets, and measure the absolute bottom action bar to reserve its height in product content. Retain detail tabs and API data. API request errors must remain visible with retry; no fallback product/vendor fixtures.

Figma nodes 599:31424 and 599:31534 could not be read through the available web tools. Figma connection has been suggested. Exact design parity remains unverified. Existing asset and code references guide the provisional layout. The API accepts product slugs in the route, so preserve existing slug navigation rather than sending UUIDs to a slug endpoint. Checkout and cart integration are outside this read-only UI/API scope; retain explicit existing unavailable-action feedback.

## Product detail readability — 2026-10-28

The supplied simulator screenshot shows 10–11 pt metadata and controls, an undersized title, a stretched single variant, and uneven card proportions. Update the active product detail screen using existing typography tokens: captions 13 pt, supporting labels 14 pt, body/actions 16 pt, product title 22 pt and price 26 pt. Group variant choices as wrapping chips, balance card padding and line heights, center the cart icon/text as one group, and preserve the measured fixed action bar. Keep shared tokens, API loading/data and navigation unchanged. This is a screenshot-directed refinement; exact Figma measurements remain unavailable. Refresh the complete exported product source after editing.

## Product detail composition redesign — 2026-10-28

The user rejected the font-only refinement as still sparse. Redesign the screen composition: white cards on the existing neutral background, a dedicated mint price panel, compact vendor identity and paired vendor/contact actions, two-column specification rows, a stronger review summary, and an API-backed horizontal discovery section after the tabs. Keep the full-width gallery, existing data/parser/route contracts and measured fixed action bar. Discovery uses the public product list and excludes the current product; do not label it as personalized or fabricate review entries, discounts, shipping promises or vendor statistics. Loading/error/empty states remain explicit for the additional request. Exact Figma parity remains unverified because node 599:31534 cannot be accessed in this session.

---

id: DR-0041
title: Product detail uses an explicit rich demo fixture for screenshot matching
status: Đã chốt
date: 2026-10-28
lane: auth-polish
author: AI assistant
scope: mobile/src/app/product/[id].tsx, mobile/src/features/products/product-detail-*.tsx, mobile/src/features/products/product-detail.mock.ts
---

## Bối cảnh

Người dùng yêu cầu đưa mock data trở lại để hiển thị phong phú như ba screenshot Figma đã gửi. Đây là thay đổi chỉ dẫn mới, thay thế yêu cầu trước về dữ liệu API trên màn chi tiết. Asset product_tea_5star.png đang là ảnh placeholder ô caro, không phải ảnh trà.

## Quyết định

Tách route, màn API hiện tại và màn demo. Bật demo tại route bằng cờ có tên rõ ràng. Fixture và ảnh local cung cấp gallery, biến thể, HTX, bảng thông số, chứng nhận minh họa, hướng dẫn pha, bài kể chuyện, đánh giá có ảnh và sản phẩm cùng HTX. Dùng các token xanh #1E6915, white/mint và cấu trúc screenshot thay cho panel giá tự thiết kế ở lần trước. Nhãn Dữ liệu mẫu và dấu MẪU trên phiếu chứng nhận phân biệt nội dung demo. Các CTA thao tác giỏ mẫu cục bộ hoặc thông báo demo, không gọi API giao dịch.

## Phạm vi

Không đổi service/API/schema, không thêm thư viện. Giữ bản API thành component riêng để chuyển lại bằng cờ ở route. Gallery dùng FlatList ngang, nội dung ScrollView, bottom bar đo chiều cao thật và tôn trọng safe area. Danh sách review đầy đủ dùng FlatList trong modal; phần tóm tắt chỉ hiện hai review. Không dùng placeholder ô caro. Ảnh sẵn có có thể khác screenshot; không tuyên bố pixel parity.

## Kiểm tra

Chạy typecheck và lint qua just trước khi áp dụng vào worktree đã chọn. Chưa xác nhận trên thiết bị.

## Activate rich mock in the open workspace — 2026-10-28

The selected worktree has the demo route, but the open OCOPify/mobile workspace still has the API-only route and no mock components. Activate the same requested rich demo here, keeping the current API implementation as a separate component. Reviews must render two full preview cards with text, stars and photos, plus filterable full review list. This fixes the entrypoint mismatch rather than creating another mock dataset.

## Bound local image layout — 2026-10-28

User simulator screenshots show an extremely tall gallery, a magnified story image and different related-product image heights. React Native 0.88 Image.ios.js merges local asset width/height before the supplied style, so setting only width and aspectRatio leaves the intrinsic asset height active. Use a bounded View/Pressable for aspect ratios, explicit width/height for gallery pages and their horizontal list, and 100% width/height images inside those frames. Remove the gallery scale transform. Apply the same bounded-parent pattern to modal previews. Preserve fixed-size thumbnails, review images, mock data and tab behavior. Validate with current-workspace typecheck/lint and a simulator screenshot where available.

Simulator verification: captured live iPhone 16 Plus screenshots after Fast Refresh. Gallery now has a bounded photo frame with summary directly below; related cards have equal image heights. Story and modal image containers use the same bounded-parent sizing. Typecheck and lint passed.
