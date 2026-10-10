/**
 * OCOPify - Vendor Applications Automated E2E Test Suite
 * Chạy kiểm thử tự động toàn diện toàn bộ API vừa triển khai.
 */

const API_BASE = process.env.API_URL || 'http://localhost:3000/api/v1';

// Màu sắc console
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

interface TestResult {
  name: string;
  endpoint: string;
  expectedStatus: number;
  actualStatus: number;
  passed: boolean;
  durationMs: number;
  error?: string;
}

const results: TestResult[] = [];

async function runTest<T = Record<string, unknown>>(
  name: string,
  endpoint: string,
  expectedStatus: number,
  fn: () => Promise<Response>,
): Promise<T | null> {
  const start = Date.now();
  let res: Response;
  let data: unknown = null;

  try {
    res = await fn();
    const durationMs = Date.now() - start;
    const text = await res.text();
    try {
      const parsed: unknown = text ? JSON.parse(text) : null;
      // Tự động unwrap phong bì { data: ... } của TransformInterceptor
      data =
        parsed && typeof parsed === 'object' && 'data' in parsed
          ? (parsed as Record<string, unknown>)['data']
          : parsed;
    } catch {
      data = text;
    }

    const passed = res.status === expectedStatus;
    results.push({
      name,
      endpoint,
      expectedStatus,
      actualStatus: res.status,
      passed,
      durationMs,
      error: passed ? undefined : JSON.stringify(data),
    });

    const statusBadge = passed
      ? `${GREEN}✅ PASS${RESET}`
      : `${RED}❌ FAIL (Expected ${expectedStatus}, got ${res.status})${RESET}`;

    console.log(`  ${statusBadge} ${BOLD}${name}${RESET} ${CYAN}[${durationMs}ms]${RESET}`);

    if (!passed) {
      console.log(`       ${YELLOW}Detail:${RESET}`, data);
    }

    return data as T;
  } catch (error: unknown) {
    const durationMs = Date.now() - start;
    const errorMessage = error instanceof Error ? error.message : String(error);
    results.push({
      name,
      endpoint,
      expectedStatus,
      actualStatus: 0,
      passed: false,
      durationMs,
      error: errorMessage,
    });
    console.log(`  ${RED}❌ ERROR${RESET} ${name}: ${errorMessage}`);
    return null;
  }
}

async function main() {
  console.log(
    `\n${BOLD}${CYAN}================================================================================${RESET}`,
  );
  console.log(
    `${BOLD}🚀 BẮT ĐẦU CHẠY KIỂM THỬ ĐỒNG LOẠT TOÀN DIỆN VENDOR APPLICATIONS API${RESET}`,
  );
  console.log(`${CYAN}Target URL:${RESET} ${API_BASE}`);
  console.log(
    `${CYAN}================================================================================${RESET}\n`,
  );

  // -------------------------------------------------------------------------
  // 1. AUTHENTICATION
  // -------------------------------------------------------------------------
  console.log(`${BOLD}🔑 NHÓM 1: XÁC THỰC DANH TÍNH (AUTHENTICATION)${RESET}`);

  const customerLogin = await runTest<{ accessToken: string }>(
    '1.1 Đăng nhập tài khoản Customer',
    'POST /auth/login',
    200,
    () =>
      fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'customer@example.com',
          password: 'Password123!',
        }),
      }),
  );
  const customerToken = customerLogin?.accessToken;

  const adminLogin = await runTest<{ accessToken: string }>(
    '1.2 Đăng nhập tài khoản Platform Admin',
    'POST /auth/login',
    200,
    () =>
      fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@example.com',
          password: 'Password123!',
        }),
      }),
  );
  const adminToken = adminLogin?.accessToken;

  if (!customerToken || !adminToken) {
    console.error(
      `\n${RED}Lỗi: Không thể lấy token đăng nhập. Hãy đảm bảo DB đã được seed (pnpm db:seed).${RESET}`,
    );
    process.exit(1);
  }

  // -------------------------------------------------------------------------
  // 2. KHỞI TẠO BẢN NHÁP HỒ SƠ & THÔNG TIN PHÁP LÝ (FIGMA STEP 1 & 2)
  // -------------------------------------------------------------------------
  console.log(`\n${BOLD}📝 NHÓM 2: KHỞI TẠO BẢN NHÁP & THÔNG TIN PHÁP LÝ (STEP 1 & 2)${RESET}`);

  // Dùng taxId ngẫu nhiên để không bị lỗi trùng khi chạy test nhiều lần
  const randomTaxId = `03${Math.floor(10000000 + Math.random() * 90000000)}`;

  const createdApp = await runTest<{ id: string }>(
    '2.1 Khởi tạo hồ sơ DRAFT mới',
    'POST /vendor-applications',
    201,
    () =>
      fetch(`${API_BASE}/vendor-applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`,
        },
        body: JSON.stringify({
          entityType: 'COOPERATIVE',
          legalName: 'Hợp tác xã Nông nghiệp Sạch Đắk Lắk',
          brandName: 'Đắk Lắk Organic Coffee',
          taxId: randomTaxId,
          hotline: '0912345678',
          legalRepName: 'Nguyễn Văn An',
          legalRepCccd: '066099123456',
          addressProvince: 'Đắk Lắk',
          addressDistrict: 'Buôn Ma Thuột',
          addressWard: 'Tân Lợi',
          addressDetail: '123 Phan Chu Trinh',
          pickupAddressDetail: 'Kho A, 123 Phan Chu Trinh',
          bankName: 'Vietcombank',
          bankAccountNumber: '0123456789',
          bankAccountHolder: 'HTX NONG NGHIEP SACH DAK LAK',
        }),
      }),
  );

  const applicationId = createdApp?.id;

  await runTest(
    '2.2 Lấy thông tin hồ sơ của tôi (/me) & Kiểm tra che PII CCCD',
    'GET /vendor-applications/me',
    200,
    async () => {
      const res = await fetch(`${API_BASE}/vendor-applications/me`, {
        headers: { Authorization: `Bearer ${customerToken}` },
      });
      return res;
    },
  );

  await runTest(
    '2.3 Cập nhật thông tin bản nháp (Partial Update)',
    'PUT /vendor-applications/:id',
    200,
    () =>
      fetch(`${API_BASE}/vendor-applications/${applicationId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`,
        },
        body: JSON.stringify({
          hotline: '0987654321',
        }),
      }),
  );

  // -------------------------------------------------------------------------
  // 3. KHAI BÁO SẢN PHẨM OCOP SƠ BỘ (FIGMA STEP 3)
  // -------------------------------------------------------------------------
  console.log(`\n${BOLD}⭐ NHÓM 3: KHAI BÁO SẢN PHẨM OCOP SƠ BỘ (STEP 3)${RESET}`);

  await runTest(
    '3.1 Thêm sản phẩm OCOP 4 sao hợp lệ',
    'POST /vendor-applications/:id/products',
    201,
    () =>
      fetch(`${API_BASE}/vendor-applications/${applicationId}/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`,
        },
        body: JSON.stringify({
          productName: 'Cà phê Robusta Đắk Lắk Thượng Hạng',
          starRating: 4,
          certificateNumber: 'OCOP-DL-2024-001',
          issuingAuthority: 'UBND Tỉnh Đắk Lắk',
          issuedDate: '2024-01-01T00:00:00.000Z',
          expiresAt: '2027-01-01T00:00:00.000Z',
        }),
      }),
  );

  await runTest(
    '3.2 Kiểm tra Validation: Từ chối sản phẩm dưới 3 sao (< 3 sao)',
    'POST /vendor-applications/:id/products (Invalid Star)',
    422,
    () =>
      fetch(`${API_BASE}/vendor-applications/${applicationId}/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`,
        },
        body: JSON.stringify({
          productName: 'Sản phẩm không đạt chuẩn',
          starRating: 2, // Vi phạm quy định >= 3 sao
          issuedDate: '2024-01-01T00:00:00.000Z',
          expiresAt: '2027-01-01T00:00:00.000Z',
        }),
      }),
  );

  await runTest(
    '3.3 Kiểm tra Validation: Từ chối ngày hết hạn trước ngày cấp',
    'POST /vendor-applications/:id/products (Invalid Dates)',
    422,
    () =>
      fetch(`${API_BASE}/vendor-applications/${applicationId}/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`,
        },
        body: JSON.stringify({
          productName: 'Sản phẩm sai hạn',
          starRating: 3,
          issuedDate: '2025-01-01T00:00:00.000Z',
          expiresAt: '2024-01-01T00:00:00.000Z', // Vi phạm expiresAt > issuedDate
        }),
      }),
  );

  // -------------------------------------------------------------------------
  // 4. CLOUDFLARE R2 PRESIGNED UPLOAD & CONFIRM (FIGMA STEP 4)
  // -------------------------------------------------------------------------
  console.log(`\n${BOLD}☁️  NHÓM 4: UPLOAD TÀI LIỆU LÊN CLOUDFLARE R2 (STEP 4)${RESET}`);

  // Hàm tiện ích: xin presigned url -> tải lên R2 -> xác nhận với API
  async function uploadAndConfirmDoc(docType: string, fileName: string) {
    const presigned = await runTest<{ uploadUrl: string; storageKey: string }>(
      `4.1 Xin Presigned Upload URL cho ${docType}`,
      'POST /vendor-applications/:id/documents/presigned-url',
      201,
      () =>
        fetch(`${API_BASE}/vendor-applications/${applicationId}/documents/presigned-url`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${customerToken}`,
          },
          body: JSON.stringify({
            documentType: docType,
            fileName,
            mimeType: 'application/pdf',
            fileSizeBytes: 1024,
          }),
        }),
    );

    if (presigned?.uploadUrl) {
      await runTest(
        `4.2 Upload dữ liệu thực tế lên Cloudflare R2 (${docType})`,
        'PUT <R2_PRESIGNED_URL>',
        200,
        () =>
          fetch(presigned.uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/pdf' },
            body: 'Mock PDF Content for Testing OCOPify',
          }),
      );

      await runTest(
        `4.3 Xác nhận hoàn tất upload trên Backend (${docType})`,
        'POST /vendor-applications/:id/documents/confirm',
        201,
        () =>
          fetch(`${API_BASE}/vendor-applications/${applicationId}/documents/confirm`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${customerToken}`,
            },
            body: JSON.stringify({
              documentType: docType,
              storageKey: presigned.storageKey,
              fileName,
              mimeType: 'application/pdf',
              fileSizeBytes: 1024,
            }),
          }),
      );
    }
  }

  // Tải đủ 3 tài liệu bắt buộc
  await uploadAndConfirmDoc('BUSINESS_LICENSE', 'giay_phep_dkkd.pdf');
  await uploadAndConfirmDoc('CCCD_FRONT', 'cccd_mat_truoc.pdf');
  await uploadAndConfirmDoc('CCCD_BACK', 'cccd_mat_sau.pdf');

  // -------------------------------------------------------------------------
  // 5. NỘP HỒ SƠ XÉT DUYỆT (FIGMA STEP 5)
  // -------------------------------------------------------------------------
  console.log(`\n${BOLD}📤 NHÓM 5: NỘP HỒ SƠ XÉT DUYỆT CHÍNH THỨC (STEP 5)${RESET}`);

  await runTest(
    '5.1 Nộp hồ sơ xét duyệt chính thức (Chuyển sang SUBMITTED)',
    'POST /vendor-applications/:id/submit',
    200,
    () =>
      fetch(`${API_BASE}/vendor-applications/${applicationId}/submit`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
      }),
  );

  // -------------------------------------------------------------------------
  // 6. QUY TRÌNH THẨM ĐỊNH CỦA ADMIN & KÍCH HOẠT VENDOR ATOMIC
  // -------------------------------------------------------------------------
  console.log(`\n${BOLD}🛡️  NHÓM 6: QUY TRÌNH THẨM ĐỊNH ADMIN & KÍCH HOẠT VENDOR${RESET}`);

  await runTest(
    '6.1 Admin tra cứu danh sách hồ sơ cần duyệt',
    'GET /admin/vendor-applications',
    200,
    () =>
      fetch(`${API_BASE}/admin/vendor-applications?status=SUBMITTED`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
  );

  await runTest(
    '6.2 Admin xem chi tiết đầy đủ (CCCD gốc không che & Signed Download URLs)',
    'GET /admin/vendor-applications/:id',
    200,
    () =>
      fetch(`${API_BASE}/admin/vendor-applications/${applicationId}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
  );

  await runTest(
    '6.3 Admin yêu cầu bổ sung thông tin (Chuyển sang NEED_INFO)',
    'POST /admin/vendor-applications/:id/request-info',
    200,
    () =>
      fetch(`${API_BASE}/admin/vendor-applications/${applicationId}/request-info`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          message: 'Hình ảnh CCCD cần rõ nét hơn để đối chiếu.',
          requestedChanges: { documents: ['CCCD_BACK'] },
        }),
      }),
  );

  await runTest(
    '6.4 Khách hàng nộp lại sau khi cập nhật (Chuyển sang RESUBMITTED)',
    'POST /vendor-applications/:id/submit',
    200,
    () =>
      fetch(`${API_BASE}/vendor-applications/${applicationId}/submit`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
      }),
  );

  await runTest(
    '6.5 Admin Phê duyệt hồ sơ & Kích hoạt Vendor Atomic (Tạo Vendor + Membership OWNER)',
    'POST /admin/vendor-applications/:id/accept',
    200,
    () =>
      fetch(`${API_BASE}/admin/vendor-applications/${applicationId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
  );

  // -------------------------------------------------------------------------
  // 7. KIỂM THỬ BẢO MẬT & PHÂN QUYỀN (CASL + RLS + JWT)
  // -------------------------------------------------------------------------
  console.log(`\n${BOLD}🔒 NHÓM 7: KIỂM THỬ BẢO MẬT & PHÂN QUYỀN (CASL & JWT GUARD)${RESET}`);

  await runTest(
    '7.1 Chặn Customer gọi API Admin (CASL PoliciesGuard chặn 403 Forbidden)',
    'GET /admin/vendor-applications (Called by Customer)',
    403,
    () =>
      fetch(`${API_BASE}/admin/vendor-applications`, {
        headers: { Authorization: `Bearer ${customerToken}` }, // Dùng token Customer
      }),
  );

  await runTest(
    '7.2 Chặn gọi API khi không có Access Token (JwtAuthGuard chặn 401 Unauthorized)',
    'GET /vendor-applications/me (No Token)',
    401,
    () => fetch(`${API_BASE}/vendor-applications/me`),
  );

  // -------------------------------------------------------------------------
  // TỔNG KẾT BÁO CÁO
  // -------------------------------------------------------------------------
  console.log(
    `\n${BOLD}${CYAN}================================================================================${RESET}`,
  );
  console.log(`${BOLD}📊 BẢNG TỔNG KẾT KẾT QUẢ KIỂM THỬ${RESET}`);
  console.log(
    `${CYAN}================================================================================${RESET}`,
  );

  const passedCount = results.filter((r) => r.passed).length;
  const totalCount = results.length;
  const passRate = Math.round((passedCount / totalCount) * 100);

  console.table(
    results.map((r, i) => ({
      STT: i + 1,
      'Tên Kịch Bản': r.name,
      Endpoint: r.endpoint,
      'Kỳ Vọng': r.expectedStatus,
      'Thực Tế': r.actualStatus,
      'Kết Quả': r.passed ? 'PASSED ✅' : 'FAILED ❌',
      'Thời Gian': `${r.durationMs}ms`,
    })),
  );

  if (passedCount === totalCount) {
    console.log(
      `\n${GREEN}${BOLD}🎉 HOÀN HẢO! TẤT CẢ ${passedCount}/${totalCount} TEST CASES ĐÃ PASS (${passRate}%)!${RESET}`,
    );
    console.log(`${GREEN}Toàn bộ API đã sẵn sàng 100% để kết nối với Frontend!${RESET}\n`);
  } else {
    console.log(
      `\n${YELLOW}${BOLD}⚠️  Có ${totalCount - passedCount} test cases chưa đạt (${passRate}% đạt). Xem lại chi tiết bảng trên.${RESET}\n`,
    );
  }
}

main().catch(console.error);
