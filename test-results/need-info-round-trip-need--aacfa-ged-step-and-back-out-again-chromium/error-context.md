# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: need-info-round-trip.spec.ts >> need-info sends the applicant to the flagged step and back out again
- Location: e2e/need-info-round-trip.spec.ts:23:5

# Error details

```
Error: expect(page).toHaveURL(expected) failed

Expected pattern: /[?&]step=2(\b|$)/
Received string:  "http://localhost:4173/vendor/apply"
Timeout: 10000ms

Call log:
  - Expect "toHaveURL" with timeout 10000ms
    24 × locator resolved to <html lang="en">…</html>
       - unexpected value "http://localhost:4173/vendor/apply"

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
    - tab "Khai báo pháp lý" [selected]
    - tab "Chứng nhận OCOP"
    - tab "Thiết lập gian hàng"
  - alert:
    - strong: Hồ sơ cần bổ sung thông tin
    - text: Ảnh ĐKKD bị mờ, vui lòng tải lại.
  - heading "Khai báo Pháp lý & Đại diện" [level=1]
  - paragraph: Thông tin bắt buộc phục vụ khai báo thuế NĐ91.
  - heading "Thông tin doanh nghiệp/tổ chức" [level=2]
  - text: Loại hình chủ thể
  - combobox "Loại hình chủ thể":
    - option "Hợp tác xã" [selected]
    - option "Doanh nghiệp vừa & nhỏ"
    - option "Tổ hợp tác"
    - option "Hộ kinh doanh cá thể"
  - text: Tên pháp nhân
  - textbox "Tên pháp nhân":
    - /placeholder: Nhập tên theo ĐKKD
    - text: HTX Nông sản Ea Tam
  - text: Mã số thuế
  - textbox "Mã số thuế":
    - /placeholder: 10 số, hoặc 13 số cho đơn vị trực thuộc
    - text: 0101234567-001
  - text: Ảnh Giấy phép ĐKKD
  - button "Tải ảnh lên"
  - paragraph: PNG, JPG, WEBP hoặc PDF, tối đa 10 MB
  - button "Ảnh Giấy phép ĐKKD"
  - heading "Thông tin Người đại diện" [level=2]
  - text: Họ và tên
  - textbox "Họ và tên":
    - /placeholder: Nhập họ tên
    - text: Nguyễn Văn A
  - text: Số CCCD / CMND
  - textbox "Số CCCD / CMND":
    - /placeholder: Nhập 12 số CCCD
  - text: CCCD (Mặt trước)
  - button "Tải ảnh lên"
  - paragraph: PNG, JPG, WEBP hoặc PDF, tối đa 10 MB
  - button "CCCD (Mặt trước)"
  - text: CCCD (Mặt sau)
  - button "Tải ảnh lên"
  - paragraph: PNG, JPG, WEBP hoặc PDF, tối đa 10 MB
  - button "CCCD (Mặt sau)"
  - button "Quay lại" [disabled]
  - button "Lưu nháp"
  - button "Tiếp tục"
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
  7  |   envelope,
  8  |   stubMyApplication,
  9  |   stubReferenceData,
  10 |   stubSession,
  11 | } from './support/api-stub';
  12 | import { WizardPage } from './support/wizard-page';
  13 | 
  14 | /**
  15 |  * Scenario 4 of plan §13 step 10: the full round trip.
  16 |  *
  17 |  * NEED_INFO sends an applicant back into a form they have already submitted
  18 |  * once. What has to hold is that they land on the step holding the field that
  19 |  * was sent back, that the reviewer's words are on screen, and that resubmitting
  20 |  * moves them out of the form again — not that the server's state machine works,
  21 |  * which the API's own suite covers.
  22 |  */
  23 | test('need-info sends the applicant to the flagged step and back out again', async ({ page }) => {
  24 |   await stubSession(page);
  25 |   await stubReferenceData(page);
  26 | 
  27 |   let current = application({
  28 |     status: 'NEED_INFO',
  29 |     needInfoMessage: 'Ảnh ĐKKD bị mờ, vui lòng tải lại.',
  30 |     requestedChanges: { fields: ['legalName'] },
  31 |   });
  32 | 
  33 |   await stubMyApplication(page, () => current);
  34 | 
  35 |   await page.route(`**/api/v1/vendor-applications/${APPLICATION_ID}`, (route) => {
  36 |     // The patch the step sends on "Tiếp tục"; the row keeps its status.
  37 |     return route.fulfill({ status: 200, contentType: 'application/json', body: envelope(current) });
  38 |   });
  39 | 
  40 |   await page.route(`**/api/v1/vendor-applications/${APPLICATION_ID}/submit`, (route) => {
  41 |     current = application({ status: 'RESUBMITTED' });
  42 |     return route.fulfill({ status: 200, contentType: 'application/json', body: envelope(current) });
  43 |   });
  44 | 
  45 |   const wizard = new WizardPage(page);
  46 | 
  47 |   /*
  48 |    * No `?step=`: the destination comes from the row. `legalName` belongs to
  49 |    * step 2, so that is where an applicant following the email link lands.
  50 |    */
  51 |   await wizard.goto();
> 52 |   await expect(page).toHaveURL(/[?&]step=2(\b|$)/);
     |                      ^ Error: expect(page).toHaveURL(expected) failed
  53 | 
  54 |   // The reviewer's sentence, not a status label.
  55 |   await expect(page.getByText('Ảnh ĐKKD bị mờ, vui lòng tải lại.')).toBeVisible();
  56 | 
  57 |   await wizard.goto(4);
  58 |   await wizard.submit().click();
  59 | 
  60 |   /*
  61 |    * RESUBMITTED is not editable, so the wizard hands over to the status page —
  62 |    * with `replace`, so Back does not return to a form that can no longer be
  63 |    * submitted.
  64 |    */
  65 |   await expect(page).toHaveURL(/\/vendor\/apply\/status$/);
  66 |   await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  67 | });
  68 | 
```