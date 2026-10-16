# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: wizard-double-submit.spec.ts >> a second submit shows the reason, not a dead button
- Location: e2e/wizard-double-submit.spec.ts:23:5

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('Hồ sơ đã được nộp và đang chờ thẩm định.')
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('Hồ sơ đã được nộp và đang chờ thẩm định.') with timeout 10000ms
  - waiting for getByText('Hồ sơ đã được nộp và đang chờ thẩm định.')

```

```yaml
- banner:
  - link "OCOPify Logo OCOPIFY Đặc sản & Nông sản Việt Nam":
    - /url: /
    - img "OCOPify Logo"
    - text: OCOPIFY Đặc sản & Nông sản Việt Nam
- main:
  - tablist "Đăng ký":
    - tab "Đăng ký"
    - tab "Khai báo pháp lý"
    - tab "Chứng nhận OCOP"
    - tab "Thiết lập gian hàng" [selected]
  - heading "Thiết lập Vận hành & Thanh toán" [level=1]
  - paragraph: Cấu hình gian hàng, kho hàng và tài khoản nhận tiền.
  - heading "Nhận diện gian hàng" [level=2]
  - text: Tên giao dịch (Tên gian hàng)
  - textbox "Tên giao dịch (Tên gian hàng)":
    - /placeholder: "VD: HTX Nông Sản Sạch..."
    - text: Ea Tam OCOP
  - text: Logo
  - button "Tải ảnh lên"
  - paragraph: PNG, JPG, WEBP hoặc PDF, tối đa 10 MB
  - button "Logo"
  - text: Ảnh bìa
  - button "Tải ảnh lên"
  - paragraph: PNG, JPG, WEBP hoặc PDF, tối đa 10 MB
  - button "Ảnh bìa"
  - heading "Vận hành & Kho hàng" [level=2]
  - text: Số Hotline liên hệ & báo đơn
  - textbox "Số Hotline liên hệ & báo đơn":
    - /placeholder: 09xx xxx xxx
    - text: "0912345678"
  - checkbox [checked]
  - text: Số này đã đăng ký Zalo để nhận thông báo đơn hàng tự động
  - group "Địa chỉ lấy hàng (Phục vụ tính ship)":
    - text: Địa chỉ lấy hàng (Phục vụ tính ship) Tỉnh/Thành
    - combobox "Tỉnh/Thành":
      - option "Chọn tỉnh/thành"
      - option "Tỉnh Đắk Lắk" [selected]
    - text: Phường/Xã
    - combobox "Phường/Xã":
      - option "Chọn phường/xã"
      - option "Phường Ea Tam" [selected]
    - text: Địa chỉ chi tiết
    - textbox "Địa chỉ chi tiết": Kho số 2
  - heading "Tài khoản nhận tiền" [level=2]
  - text: Ngân hàng
  - combobox "Ngân hàng": Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)
  - text: Số tài khoản
  - textbox "Số tài khoản":
    - /placeholder: Nhập số tài khoản
  - text: Tên chủ tài khoản
  - textbox "Tên chủ tài khoản":
    - /placeholder: "VD: HTX NONG SAN SACH"
    - text: NGUYEN VAN A
  - paragraph: Phải khớp với tên ĐKKD hoặc Người đại diện
  - button "Quay lại"
  - button "Lưu nháp"
  - button "Nộp hồ sơ"
  - dialog "Hồ sơ còn thiếu 2 mục":
    - heading "Hồ sơ còn thiếu 2 mục" [level=2]
    - button "Đóng"
    - paragraph: Bấm vào từng mục để tới đúng chỗ cần điền.
    - list:
      - listitem:
        - button "Khai báo Pháp lý & Đại diện"
      - listitem:
        - button "Chứng nhận OCOP"
- contentinfo:
  - link "OCOPify Logo OCOPIFY Đặc sản & Nông sản Việt Nam":
    - /url: /
    - img "OCOPify Logo"
    - text: OCOPIFY Đặc sản & Nông sản Việt Nam
  - paragraph: Nền tảng kết nối trực tiếp nông sản OCOP chuẩn ATTP đến mọi gia đình.
  - text: "Hotline: 1900 6868 (8:00 - 21:00) hotro@ocopify.vn Đà Nẵng, Việt Nam"
  - heading "Hỗ trợ khách hàng" [level=4]
  - list:
    - listitem:
      - link "Trung tâm trợ giúp & FAQ":
        - /url: /help
    - listitem:
      - link "Hướng dẫn tra cứu đơn hàng":
        - /url: /orders/tracking
    - listitem:
      - link "Chính sách đổi trả & kiểm tra hàng":
        - /url: /policies/returns
    - listitem:
      - link "Cam kết chứng nhận ATTP & OCOP":
        - /url: /policies/quality
  - heading "Về OCOPify" [level=4]
  - list:
    - listitem:
      - link "Giới thiệu chương trình OCOP":
        - /url: /about
    - listitem:
      - link "Điều khoản sử dụng":
        - /url: /terms
    - listitem:
      - link "Chính sách bảo mật":
        - /url: /privacy
    - listitem:
      - link "Tin tức & Truyền thông báo chí":
        - /url: /news
  - heading "Hợp tác" [level=4]
  - list:
    - listitem:
      - link "Đăng ký mở gian hàng HTX":
        - /url: /vendor/register
    - listitem:
      - link "Quy trình thẩm định sao OCOP":
        - /url: /ocop-standards
  - heading "CHỨNG NHẬN & THANH TOÁN" [level=5]
  - img "Chứng nhận Bộ Công Thương và Đối tác thanh toán ZaloPay, MoMo, VNPay, Visa, Mastercard, JCB"
  - paragraph: © 2026 OCOPify. Tự hào kết nối và nâng tầm nông sản Việt Nam.
```

# Test source

```ts
  1  | import { expect, test } from '@playwright/test';
  2  | 
  3  | import {
  4  |   API_ORIGIN,
  5  |   APPLICATION_ID,
  6  |   application,
  7  |   problem,
  8  |   stubMyApplication,
  9  |   stubReferenceData,
  10 |   stubSession,
  11 | } from './support/api-stub';
  12 | import { WizardPage } from './support/wizard-page';
  13 | 
  14 | /**
  15 |  * Scenario 3 of plan §13 step 10: submitting twice.
  16 |  *
  17 |  * The state machine refuses the second one — `SUBMITTED` cannot transition to
  18 |  * `SUBMITTED` — and the point of this test is what the applicant then sees. A
  19 |  * refusal that renders as nothing, or as a red toast saying "error", leaves
  20 |  * somebody clicking a button that looks broken while their application is in
  21 |  * fact already in the queue.
  22 |  */
  23 | test('a second submit shows the reason, not a dead button', async ({ page }) => {
  24 |   await stubSession(page);
  25 |   await stubReferenceData(page);
  26 |   await stubMyApplication(page, () => application({ status: 'DRAFT' }));
  27 | 
  28 |   let submitCount = 0;
  29 | 
  30 |   await page.route(`**/api/v1/vendor-applications/${APPLICATION_ID}/submit`, (route) => {
  31 |     submitCount += 1;
  32 | 
  33 |     return route.fulfill({
  34 |       status: 409,
  35 |       contentType: 'application/problem+json',
  36 |       body: problem(
  37 |         409,
  38 |         'APPLICATION_STATE_CONFLICT',
  39 |         'Hồ sơ đã được nộp và đang chờ thẩm định.',
  40 |       ),
  41 |     });
  42 |   });
  43 | 
  44 |   const wizard = new WizardPage(page);
  45 |   await wizard.goto(4);
  46 | 
  47 |   await wizard.submit().click();
  48 | 
  49 |   // The server's `detail` reaches the screen, in the applicant's language.
> 50 |   await expect(page.getByText('Hồ sơ đã được nộp và đang chờ thẩm định.')).toBeVisible();
     |                                                                            ^ Error: expect(locator).toBeVisible() failed
  51 |   expect(submitCount).toBe(1);
  52 | 
  53 |   // And the button is still usable, because the applicant may have to retry a
  54 |   // genuine failure — it is the message that tells them not to.
  55 |   await expect(wizard.submit()).toBeEnabled();
  56 | });
  57 | 
```