/**
 * OCOPify Platform Canonical Knowledge Base (Single Source of Truth - SSOT)
 *
 * Contains all official platform policies, operational rules, escrow protection guarantees,
 * star rating guidelines, return and refund workflows, and customer FAQs.
 *
 * This file is shared across:
 * - `apps/web`: Storefront UI (/help, /policies/*, /ocop-standards, /about, /terms, /privacy)
 * - `apps/api`: NestJS AI Assistant tool data injection & backend rules
 * - `apps/ai-worker`: Python LLM synthesis grounding
 */

export type HelpSectionId = 'quality' | 'returns' | 'standards' | 'faq' | 'terms' | 'privacy';

export interface HelpCategoryItem {
  id: HelpSectionId;
  label: string;
  shortDesc: string;
  iconName: 'ShieldCheck' | 'RotateCcw' | 'Award' | 'HelpCircle' | 'FileText' | 'Lock';
  badge?: string;
  paths: string[];
}

export interface ProtectionStep {
  step: number;
  title: string;
  description: string;
  detail: string;
}

export interface OcopStarGuideItem {
  stars: number;
  scoreRange: string;
  authority: string;
  badgeLabel: string;
  accentColor: string;
  description: string;
  criteria: string[];
}

export interface FaqItem {
  id: string;
  category: 'ALL' | 'ORDERS' | 'PROTECTION' | 'REFUNDS' | 'STANDARDS';
  question: string;
  answer: string;
  highlightActionText?: string;
  highlightActionLink?: string;
}

export interface PlatformTermItem {
  id: number;
  title: string;
  content: string;
}

export interface PlatformPrivacyItem {
  id: number;
  title: string;
  content: string;
}

export interface QualityCommitmentItem {
  key: string;
  title: string;
  shortDesc: string;
  description: string;
  iconName: 'Award' | 'Sparkles' | 'Truck';
}

/* =====================================================================
 * 1. GENERAL PLATFORM INFO & CONTACT
 * ===================================================================== */
export const OCOPIFY_PLATFORM_INFO = {
  name: 'OCOPify',
  assistantName: 'AIPify',
  tagline: 'Sàn thương mại điện tử chuyên biệt nông sản & đặc sản OCOP Việt Nam',
  mission:
    'OCOPify là nền tảng thương mại điện tử chuyên biệt đầu tiên kết nối trực tiếp các Hợp tác xã, tổ hợp tác và bà con nông dân đạt chứng nhận OCOP đến người tiêu dùng cả nước. Chúng tôi cam kết minh bạch nguồn gốc, kiểm định khắt khe và bảo vệ quyền lợi tài chính của cả người mua lẫn người bán.',
  hotline: '1900 6868',
  hotlineOperatingHours: '8:00 – 21:00 hàng ngày',
  supportEmail: 'hotro@ocopify.vn',
  headquarters: 'Khu Công nghệ cao Hòa Lạc, Hà Nội, Việt Nam',
  mapPageUrl: '/map',
  mapPageTitle: 'Bản đồ Đặc sản 34 Tỉnh thành trên OCOPify',
} as const;

/* =====================================================================
 * 2. 3 CAM KẾT VÀNG VỀ CHẤT LƯỢNG NÔNG SẢN
 * ===================================================================== */
export const OCOPIFY_QUALITY_COMMITMENTS: readonly QualityCommitmentItem[] = [
  {
    key: '100_percent_ocop',
    title: '100% OCOP Chính Danh',
    shortDesc: 'Chứng nhận sao OCOP & ATTP hợp lệ',
    description:
      'Mọi gian hàng đều phải cung cấp quyết định phân hạng sao OCOP (3-5 sao) còn hiệu lực do UBND cấp có thẩm quyền ban hành và giấy chứng nhận An toàn vệ sinh thực phẩm (ATTP/VietGAP/GlobalGAP). Cam kết đền bù gấp 2 lần nếu phát hiện hàng giả, hàng nhái.',
    iconName: 'Award',
  },
  {
    key: 'fresh_date_guarantee',
    title: 'Date Mới > 50%',
    shortDesc: 'Cam kết hạn sử dụng thực tế vượt trội',
    description:
      'Nói không với hàng tồn kho cận date. Mọi sản phẩm nông sản chế biến đóng gói khi giao đến tay khách hàng cam kết thời hạn sử dụng thực tế còn lại lớn hơn 50% tổng hạn sử dụng in trên bao bì tính từ ngày sản xuất. Hoàn tiền 100% nếu cận date.',
    iconName: 'Sparkles',
  },
  {
    key: 'farm_direct_delivery',
    title: 'Giao Tận Vườn',
    shortDesc: 'Đóng gói trực tiếp tại Hợp tác xã',
    description:
      'Nông sản được đóng gói tại vườn của Hợp tác xã và bưu tá lấy hàng trực tiếp, giảm thiểu tối đa các chặng lưu kho trung gian nhằm giữ trọn độ tươi mới và dinh dưỡng.',
    iconName: 'Truck',
  },
] as const;

/* =====================================================================
 * 3. BẢO VỆ THANH TOÁN 72 GIỜ (ESCROW BUYER PROTECTION)
 * ===================================================================== */
export const OCOPIFY_ESCROW_PROTECTION = {
  protectionHours: 72,
  summary:
    'Cơ chế bảo vệ thanh toán 72 giờ: Toàn bộ số tiền thanh toán của khách hàng được OCOPify tạm giữ an toàn trong suốt quá trình vận chuyển và trong 72 giờ sau khi bưu tá giao hàng thành công. Tiền chỉ được tất toán chuyển cho Cửa hàng khi khách hàng bấm "Đã nhận hàng" hoặc sau 72 giờ không có khiếu nại phát sinh.',
} as const;

export const PROTECTION_72H_STEPS: readonly ProtectionStep[] = [
  {
    step: 1,
    title: 'Đặt hàng & Thanh toán',
    description: 'Thanh toán trực tuyến hoặc chọn COD',
    detail:
      'Bạn có thể thanh toán trước bằng VietQR (chuyển khoản tự động), MoMo, ZaloPay, VNPay hoặc chọn thanh toán tiền mặt khi nhận hàng (COD).',
  },
  {
    step: 2,
    title: 'OCOPify bảo vệ tiền của bạn',
    description: 'Số tiền được giữ an toàn tại hệ thống',
    detail:
      'Khoản thanh toán của bạn được giữ an toàn ở sàn. Cửa hàng chưa nhận được tiền ngay, giúp phòng ngừa rủi ro hàng giao không đúng mô tả.',
  },
  {
    step: 3,
    title: '72 giờ kiểm tra sản phẩm',
    description: 'Thời gian vàng đánh giá chất lượng',
    detail:
      'Sau khi bưu tá giao hàng thành công, bạn có trọn vẹn 72 giờ để mở gói, kiểm nghiệm hương vị, tem nhãn OCOP và hạn sử dụng thực tế của nông sản.',
  },
  {
    step: 4,
    title: 'Tất toán hoặc Hoàn tiền 100%',
    description: 'Giải ngân khi bạn hoàn toàn hài lòng',
    detail:
      'Khi bạn xác nhận "Đã nhận hàng" hoặc sau 72 giờ không có khiếu nại, tiền mới được chuyển cho Cửa hàng. Nếu phát sinh sự cố, bạn được hoàn tiền 100%.',
  },
] as const;

/* =====================================================================
 * 4. CHÍNH SÁCH ĐỔI TRẢ & 2 LUỒNG HOÀN TIỀN
 * ===================================================================== */
export const OCOPIFY_RETURN_POLICY = {
  returnWindowHours: 72,
  inspectionRight:
    'Khách hàng có toàn quyền đồng kiểm tra gói hàng cùng nhân viên giao hàng trước khi ký nhận, hoặc mở hộp kiểm tra trong suốt 72 giờ sau khi nhận.',
  voucherPrefix: 'RFD-',
  voucherValidityDays: 90,
  bankRefundHours: '24–48 giờ',
  flow1_voucher: {
    title: 'Hoàn tiền 100% bằng Voucher (Không cần trả hàng)',
    badge: 'Hoàn tiền siêu tốc',
    condition:
      'Áp dụng cho nông sản thuộc nhóm không thể gửi trả lại: nông sản tươi sống bị dập nát, hư hỏng trong quá trình vận chuyển hoặc thực phẩm không đảm bảo điều kiện bảo quản để gửi ngược lại.',
    noReturnRequired:
      'Không cần gửi lại hàng: Bạn không phải mất công đóng gói gửi hàng trả về cho Hợp tác xã.',
    refundAction:
      'Nhận ngay mã RFD-...: Voucher giảm 100% tương đương giá trị đơn hàng được cấp ngay vào Kho Voucher (hiệu lực 90 ngày, áp dụng cho toàn sàn).',
  },
  flow2_bank: {
    title: 'Trả Hàng & Hoàn Tiền Vào Tài Khoản Ngân Hàng',
    badge: 'Hoàn tiền ngân hàng',
    condition:
      'Áp dụng cho các sản phẩm thuộc nhóm có thể gửi trả lại: đặc sản chế biến, đồ khô đóng gói, sản phẩm giao sai kích cỡ, sai phân loại, sai quy cách còn nguyên vẹn bao bì.',
    freePickup:
      'Bưu tá lấy hàng miễn phí: Đơn vị vận chuyển sẽ đến tận nhà lấy kiện hàng hoàn trả hoàn toàn miễn phí.',
    refundAction:
      'Hoàn tiền 24–48h: Tiền được hoàn trực tiếp về tài khoản ngân hàng liên kết sau khi bưu tá nhận kiện hàng.',
  },
} as const;

/* =====================================================================
 * 5. CHÍNH SÁCH VẬN CHUYỂN & PHÂN VÙNG GIAO HÀNG
 * ===================================================================== */
export const OCOPIFY_SHIPPING_POLICY = {
  partners: ['VNPost (Bưu điện Việt Nam)', 'Giao Hàng Tiết Kiệm (GHTK)', 'Giao Hàng Nhanh (GHN)'],
  freshProducts:
    'Nông sản tươi sống (trái cây tươi, bánh ngắn ngày): Hệ thống tự động giới hạn tuyến giao hỏa tốc hoặc nội vùng. Với các đơn hàng liên miền xa, sàn yêu cầu thanh toán trực tuyến để ưu tiên tuyến bay vận chuyển nhanh nhất.',
  dryProducts:
    'Đặc sản khô & chế biến (trà, mật ong, hạt, gia vị): Hỗ trợ giao hàng COD toàn quốc qua các đơn vị bưu chính liên kết.',
  packagingStandard:
    'Bao bì chống sốc bảo quản nông sản chuyên biệt, túi hút chân không, chèn lót carton chịu lực và gel đá lạnh bảo quản đối với thực phẩm tươi.',
} as const;

/* =====================================================================
 * 6. TIÊU CHUẨN PHÂN HẠNG SAO OCOP VIỆT NAM
 * ===================================================================== */
export const OCOP_STAR_GUIDES: readonly OcopStarGuideItem[] = [
  {
    stars: 3,
    scoreRange: '50 – 69 điểm',
    authority: 'UBND Cấp Huyện / Tỉnh công nhận',
    badgeLabel: 'OCOP 3 Sao - Đặc sản địa phương',
    accentColor: 'border-emerald-500/30 bg-emerald-50/40 text-emerald-800',
    description:
      'Sản phẩm đặc thù vùng miền đạt tiêu chuẩn chất lượng đồng đều, sử dụng nguồn nguyên liệu bản địa và đáp ứng đầy đủ điều kiện an toàn vệ sinh thực phẩm.',
    criteria: [
      'Nguyên liệu địa phương chiếm trên 70%',
      'Cơ sở sản xuất đạt tiêu chuẩn ATTP theo quy định',
      'Bao bì có tem nhãn, mã vạch hoặc mã QR truy xuất',
      'Được chính quyền địa phương hỗ trợ phát triển chuỗi giá trị',
    ],
  },
  {
    stars: 4,
    scoreRange: '70 – 89 điểm',
    authority: 'UBND Cấp Tỉnh / Thành phố công nhận',
    badgeLabel: 'OCOP 4 Sao - Tiêu chuẩn quốc gia',
    accentColor: 'border-blue-500/30 bg-blue-50/40 text-blue-800',
    description:
      'Sản phẩm tiêu biểu có chất lượng vượt trội, mẫu mã bao bì chuyên nghiệp, quy trình chế biến khép kín và có tiềm năng vươn ra thị trường toàn quốc và xuất khẩu.',
    criteria: [
      'Áp dụng quy trình chất lượng cao (HACCP, ISO 22000, VietGAP, hữu cơ)',
      'Quy mô sản xuất quy củ, giải quyết việc làm ổn định cho bà con nông dân',
      'Có câu chuyện sản phẩm độc đáo, bảo tồn nét đẹp văn hóa truyền thống',
      'Chứng minh được chỉ tiêu dinh dưỡng và kiểm nghiệm định kỳ',
    ],
  },
  {
    stars: 5,
    scoreRange: '90 – 100 điểm',
    authority: 'Bộ Nông nghiệp & PTNT / Trung ương công nhận',
    badgeLabel: 'OCOP 5 Sao - Tinh hoa Quốc gia',
    accentColor: 'border-amber-500/40 bg-amber-50/60 text-amber-900',
    description:
      'Đỉnh cao nông sản Việt Nam đại diện cho thương hiệu quốc gia. Đạt chuẩn chất lượng quốc tế và sẵn sàng xuất khẩu chính ngạch sang các thị trường khó tính nhất.',
    criteria: [
      'Hội đồng Giám khảo Trung ương và Thủ tướng Chính phủ phê duyệt',
      'Hệ thống quản lý chất lượng đạt chuẩn quốc tế khắt khe',
      'Nguyên liệu hữu cơ / GlobalGAP có chứng chỉ chứng nhận quốc tế',
      'Thiết kế bao bì thân thiện môi trường, bảo hộ chỉ dẫn địa lý',
    ],
  },
] as const;

/* =====================================================================
 * 7. ĐIỀU KHOẢN SỬ DỤNG OCOPIFY
 * ===================================================================== */
export const OCOPIFY_TERMS_OF_SERVICE: readonly PlatformTermItem[] = [
  {
    id: 1,
    title: 'Tài khoản & Bảo mật',
    content:
      'Người dùng chịu trách nhiệm bảo mật mật khẩu và số điện thoại đăng nhập. OCOPify không chịu trách nhiệm với các giao dịch phát sinh do người dùng để lộ thông tin đăng nhập cho bên thứ ba.',
  },
  {
    id: 2,
    title: 'Đặt hàng & Giá niêm yết',
    content:
      'Mọi giá sản phẩm trên OCOPify đều được niêm yết công khai bằng Việt Nam Đồng (VNĐ) và đã bao gồm các loại thuế theo quy định. Đơn hàng được xác nhận khi người bán tiếp nhận và chuẩn bị gửi bưu tá.',
  },
  {
    id: 3,
    title: 'Cơ chế Giữ Tiền Bảo Vệ Khách Hàng 72 Giờ',
    content:
      'Khoản tiền thanh toán của người mua được OCOPify tạm giữ an toàn trong 72 giờ kể từ lúc giao hàng thành công để đảm bảo sản phẩm đúng chất lượng và cam kết trước khi tất toán cho người bán.',
  },
  {
    id: 4,
    title: 'Trách nhiệm của Chủ thể Nông sản OCOP',
    content:
      'Cửa hàng cam kết cung cấp đúng hàng đạt chứng nhận OCOP, date mới trên 50%, đúng khối lượng và quy cách bao bì đã đăng tải trên sàn. Mọi hành vi gian lận sao OCOP sẽ bị đình chỉ vĩnh viễn tài khoản.',
  },
] as const;

/* =====================================================================
 * 8. CHÍNH SÁCH BẢO MẬT THÔNG TIN
 * ===================================================================== */
export const OCOPIFY_PRIVACY_POLICY: readonly PlatformPrivacyItem[] = [
  {
    id: 1,
    title: 'Thu thập thông tin cần thiết',
    content:
      'Chúng tôi chỉ thu thập họ tên, số điện thoại, địa chỉ nhận hàng và email để phục vụ việc giao nhận nông sản và thông báo trạng thái đơn hàng.',
  },
  {
    id: 2,
    title: 'Bảo mật thông tin thanh toán',
    content:
      'OCOPify không lưu trữ số thẻ ngân hàng hay mã CVV của khách hàng. Mọi giao dịch qua VietQR, MoMo, ZaloPay, VNPay đều được mã hóa bằng chuẩn SSL 256-bit qua cổng thanh toán trung gian được Ngân hàng Nhà nước cấp phép.',
  },
  {
    id: 3,
    title: 'Cam kết không chia sẻ dữ liệu',
    content:
      'Thông tin của bạn tuyệt đối không bị bán hay chia sẻ cho bất kỳ bên thứ ba nào vì mục đích quảng cáo rác. Dữ liệu địa chỉ chỉ được gửi cho đơn vị vận chuyển phụ trách phát kiện hàng của bạn.',
  },
] as const;

/* =====================================================================
 * 9. CHÍNH SÁCH DÀNH RIÊNG CHO GIAN HÀNG & HỢP TÁC XÃ (VENDOR)
 * ===================================================================== */
export const OCOPIFY_VENDOR_POLICY = {
  applicationRequirements:
    'Hợp tác xã/Doanh nghiệp phải có Quyết định phân hạng OCOP (3-5 sao) còn hiệu lực, Giấy phép ĐKKD hoặc Quyết định thành lập Hợp tác xã, và Giấy chứng nhận Đủ điều kiện An toàn vệ sinh thực phẩm (ATTP/VietGAP/ISO).',
  packagingSla:
    'Cam kết tiếp nhận đơn và bàn giao cho bưu tá trong vòng 24–48 giờ. Hàng hóa phải được đóng gói bằng vật liệu chống va đập chuyên biệt cho nông sản.',
  freshDateRule:
    'Sản phẩm giao đi phải có hạn sử dụng còn lại lớn hơn 50% tổng hạn sử dụng. Nghiêm cấm xuất kho hàng cận date hoặc bao bì hư tổn.',
  payoutRule:
    'Doanh thu thuần của gian hàng (Vendor Net Earning) được tự động giải ngân và đối soát sau 72 giờ kể từ thời điểm bưu tá cập nhật trạng thái "Giao hàng thành công" mà không có khiếu nại từ người mua.',
  supportAipify:
    'Mỗi gian hàng đều được tích hợp Trợ lý AIPify hỗ trợ phân tích doanh thu 7 ngày qua, cảnh báo hàng tồn kho thấp và đề xuất chiến lược tiếp thị nông sản vùng miền.',
} as const;

/* =====================================================================
 * 10. CÂU HỎI THƯỜNG GẶP (FAQ)
 * ===================================================================== */
export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'faq-1',
    category: 'PROTECTION',
    question: 'Thời gian bảo vệ 72 giờ hoạt động như thế nào?',
    answer:
      'Kể từ thời điểm bưu tá cập nhật trạng thái "Đã giao hàng", hệ thống OCOPify sẽ kích hoạt đồng hồ đếm ngược 72 giờ bảo vệ. Trong thời gian này, số tiền thanh toán của bạn được giữ an toàn tại sàn. Bạn có thể mở hộp, dùng thử và kiểm tra hàng. Cửa hàng chỉ được nhận thanh toán khi bạn bấm nút "Đã nhận được hàng" hoặc khi hết 72 giờ mà không phát sinh khiếu nại.',
    highlightActionText: 'Xem danh sách đơn mua',
    highlightActionLink: '/profile/orders',
  },
  {
    id: 'faq-2',
    category: 'REFUNDS',
    question: 'Nông sản bị dập nát khi nhận thì có cần gửi trả hàng về không?',
    answer:
      'KHÔNG CẦN TRẢ HÀNG đối với các sản phẩm nông sản tươi sống bị dập nát, hư hỏng do vận chuyển hoặc nhóm hàng hóa không thể gửi trả lại. Bạn chỉ cần vào chi tiết đơn hàng, chọn "Trả hàng / Hoàn tiền" và tải ảnh chụp thực tế. Hệ thống sẽ duyệt và cấp ngay Voucher giảm 100% (mã RFD-...) vào Kho Voucher để bạn mua lại đơn khác ngay lập tức.',
    highlightActionText: 'Kiểm tra Kho Voucher',
    highlightActionLink: '/profile/vouchers',
  },
  {
    id: 'faq-3',
    category: 'REFUNDS',
    question: 'Voucher hoàn tiền 100% (mã RFD-...) sử dụng ra sao?',
    answer:
      'Voucher hoàn tiền có mã bắt đầu bằng "RFD-", giảm trực tiếp 100% giá trị đơn hàng tương đương số tiền bạn đã thanh toán. Voucher này áp dụng cho TOÀN BỘ sản phẩm trên sàn OCOPify và có thời hạn sử dụng lên đến 90 ngày. Tại bước thanh toán, hệ thống sẽ tự động ưu tiên gợi ý mã hoàn tiền này cho bạn.',
    highlightActionText: 'Xem Kho Voucher của tôi',
    highlightActionLink: '/profile/vouchers',
  },
  {
    id: 'faq-4',
    category: 'ORDERS',
    question: 'Tại sao một số sản phẩm tươi sống không hỗ trợ thanh toán COD khi giao xa?',
    answer:
      'Để bảo đảm nông sản khi đến tay bạn giữ trọn độ tươi mới và dinh dưỡng, OCOPify tích hợp công nghệ phân vùng vận chuyển thông minh (Location Matching). Đối với hàng tươi sống có hạn bảo quản ngắn, sàn chỉ hỗ trợ giao hỏa tốc hoặc nội vùng. Khi đặt liên miền, hệ thống yêu cầu thanh toán trực tuyến nhằm đảm bảo đơn hàng được điều phối tuyến bay nhanh nhất.',
  },
  {
    id: 'faq-5',
    category: 'STANDARDS',
    question: 'Làm thế nào để biết sản phẩm OCOP trên sàn là hàng thật?',
    answer:
      'Tất cả sản phẩm mở bán trên OCOPify đều phải nộp hồ sơ gồm Quyết định công nhận phân hạng sao còn thời hạn hiệu lực từ cơ quan có thẩm quyền và Giấy chứng nhận ATTP. Bạn có thể quét mã QR trên tem nhãn hoặc vào trang chi tiết sản phẩm để xem ảnh chụp quyết định công nhận và câu chuyện sản phẩm của từng Hợp tác xã.',
    highlightActionText: 'Khám phá Tiêu chuẩn OCOP',
    highlightActionLink: '/ocop-standards',
  },
  {
    id: 'faq-6',
    category: 'ORDERS',
    question: 'Làm thế nào để gom đơn cùng một Cửa hàng nhằm tiết kiệm phí ship?',
    answer:
      'Tại giỏ hàng, các món ăn từ cùng một Cửa hàng sẽ được tự động xếp chung một kiện bưu chính. Bạn có thể bấm vào tên Cửa hàng hoặc mục "Xem thêm sản phẩm cùng gian hàng" để chọn thêm đặc sản, vừa nhận được hàng trong một kiện vừa tối ưu phí vận chuyển bưu chính.',
    highlightActionText: 'Đến Giỏ hàng của bạn',
    highlightActionLink: '/cart',
  },
  {
    id: 'faq-7',
    category: 'PROTECTION',
    question: 'Cam kết Date mới > 50% thời hạn sử dụng là gì?',
    answer:
      'OCOPify cam kết mọi sản phẩm đóng gói đến tay khách hàng đều có thời hạn sử dụng còn lại lớn hơn 50% so với tổng thời hạn in trên bao bì tính từ ngày sản xuất. Tuyệt đối không có tình trạng bán hàng tồn kho cận date. Nếu nhận phải sản phẩm cận date, bạn được hoàn tiền 100%.',
  },
  {
    id: 'faq-8',
    category: 'ORDERS',
    question: 'Làm sao để liên hệ trực tiếp với người giao hàng (Bưu tá)?',
    answer:
      'Khi đơn hàng chuyển sang trạng thái "Đang giao", thông tin tên bưu tá và số điện thoại liên hệ sẽ xuất hiện trực tiếp trong trang Chi tiết đơn hàng. Bạn cũng sẽ nhận được thông báo đẩy thời gian thực trên thanh thông báo khi bưu tá bắt đầu phát kiện hàng.',
    highlightActionText: 'Xem đơn hàng của tôi',
    highlightActionLink: '/profile/orders',
  },
] as const;

/* =====================================================================
 * 11. DANH MỤC TABS GIAO DIỆN /help
 * ===================================================================== */
export const HELP_CATEGORIES: readonly HelpCategoryItem[] = [
  {
    id: 'quality',
    label: 'Bảo vệ thanh toán 72h & Cam kết chất lượng',
    shortDesc: 'Cơ chế giữ tiền bảo vệ đơn hàng và cam kết Date mới > 50%',
    iconName: 'ShieldCheck',
    badge: 'Đặc quyền',
    paths: ['/policies/quality'],
  },
  {
    id: 'returns',
    label: 'Chính sách đổi trả & Hoàn tiền',
    shortDesc: 'Hoàn tiền tức thì 100% bằng Voucher hoặc qua tài khoản ngân hàng',
    iconName: 'RotateCcw',
    badge: 'Minh bạch',
    paths: ['/policies/returns'],
  },
  {
    id: 'standards',
    label: 'Tiêu chuẩn sao OCOP & Về OCOPify',
    shortDesc: 'Phân biệt OCOP 3–4–5 sao và giới thiệu chương trình quốc gia',
    iconName: 'Award',
    badge: 'Chuẩn hóa',
    paths: ['/ocop-standards', '/about'],
  },
  {
    id: 'faq',
    label: 'Câu hỏi thường gặp (FAQ)',
    shortDesc: 'Giải đáp nhanh các thắc mắc về đơn hàng, vận chuyển và voucher',
    iconName: 'HelpCircle',
    paths: ['/help'],
  },
  {
    id: 'terms',
    label: 'Điều khoản sử dụng',
    shortDesc: 'Quy định giao dịch, trách nhiệm và quyền lợi của người dùng',
    iconName: 'FileText',
    paths: ['/terms'],
  },
  {
    id: 'privacy',
    label: 'Chính sách bảo mật',
    shortDesc: 'Cam kết mã hóa và bảo mật tuyệt đối dữ liệu người dùng',
    iconName: 'Lock',
    paths: ['/privacy'],
  },
] as const;

/* =====================================================================
 * 12. BẢN TÓM TẮT TRI THỨC CHUẨN DÀNH CHO AI ASSISTANT (AI FACT INJECTION)
 * ===================================================================== */
export const OCOPIFY_AI_KNOWLEDGE_SUMMARY = `
- NỀN TẢNG: Sàn TMĐT đặc sản OCOP Việt Nam (OCOPify). Trợ lý thông minh là AIPify.
- SỨ MỆNH: Kết nối trực tiếp Hợp tác xã, tổ hợp tác, nông dân OCOP đến người tiêu dùng. Minh bạch nguồn gốc và bảo vệ tài chính 2 chiều.
- HOTLINE CSKH: 1900 6868 (8:00 – 21:00 hàng ngày). Email: hotro@ocopify.vn.
- BẢO VỆ THANH TOÁN (ESCROW) 72 GIỜ: Tiền của người mua được sàn tạm giữ an toàn trong suốt hành trình giao hàng và trong suốt 72 giờ sau khi giao thành công. Chỉ tất toán cho người bán khi người mua bấm "Đã nhận hàng" hoặc sau 72h không có khiếu nại.
- CHÍNH SÁCH ĐỔI TRẢ 72 GIỜ & 2 LUỒNG HOÀN TIỀN (THEO KHẢ NĂNG THU HỒI):
  + Luồng 1 (Hàng không thể gửi trả lại): Nông sản tươi sống bị dập nát, hỏng do vận chuyển, thực phẩm không đảm bảo bảo quản để gửi ngược -> KHÔNG CẦN TRẢ HÀNG, chỉ cần gửi ảnh chụp thực tế, hệ thống cấp ngay Voucher hoàn tiền 100% (mã RFD-..., hạn dùng 90 ngày) để mua lại món khác ngay lập tức.
  + Luồng 2 (Hàng có thể gửi trả lại): Đồ khô đóng gói, đặc sản chế biến, giao sai phân loại, sai quy cách còn nguyên bao bì -> Bưu tá đến tận nhà lấy hàng miễn phí, hoàn tiền 100% vào tài khoản ngân hàng trong 24–48 giờ sau khi bưu tá nhận kiện hàng.
- 3 CAM KẾT VÀNG:
  (1) 100% OCOP chính danh: Đầy đủ quyết định phân hạng sao OCOP (3-5 sao) còn hạn và chứng nhận ATTP. Đền bù gấp 2 lần nếu phát hiện hàng giả, hàng nhái.
  (2) Date mới > 50%: Hạn sử dụng thực tế khi nhận còn lớn hơn 50% tổng hạn sử dụng. Hoàn tiền 100% nếu cận date.
  (3) Giao tận vườn: Đóng gói tại Hợp tác xã, bưu tá lấy tận nơi, giảm trung gian.
- QUYỀN ĐỒNG KIỂM: Khách hàng được phép mở kiểm tra hàng cùng nhân viên giao hàng trước khi ký nhận.
- ĐỐI TÁC VẬN CHUYỂN: VNPost, GHTK, GHN. Hàng tươi sống giao nhanh/nội vùng; hàng khô chế biến COD toàn quốc.
- TIÊU CHUẨN SAO OCOP:
  + 3 Sao (50-69 điểm): UBND Huyện/Tỉnh cấp, nguyên liệu bản địa > 70%, chuẩn ATTP.
  + 4 Sao (70-89 điểm): UBND Tỉnh cấp, HACCP/ISO/VietGAP, bao bì chuẩn hóa, có câu chuyện văn hóa.
  + 5 Sao (90-100 điểm): Bộ NN&PTNT / Trung ương cấp, tinh hoa quốc gia, chuẩn xuất khẩu.
- ĐIỀU KHOẢN & BẢO MẬT: Mã hóa SSL 256-bit, cổng thanh toán chuẩn VietQR, MoMo, ZaloPay, VNPay, không lưu số thẻ/CVV, cam kết không bán thông tin cho bên thứ ba.
- VENDOR / CHỦ THỂ: Tiếp nhận đơn 24-48h, đóng gói chuẩn chống sốc, doanh thu thuần (Net Earning) được giải ngân tự động sau 72 giờ khách nhận hàng mà không có khiếu nại.
`.trim();
