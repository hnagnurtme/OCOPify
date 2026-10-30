export type HelpSectionId = 'quality' | 'returns' | 'standards' | 'faq' | 'terms' | 'privacy';

export interface HelpCategoryItem {
  id: HelpSectionId;
  label: string;
  shortDesc: string;
  iconName: 'ShieldCheck' | 'RotateCcw' | 'Award' | 'HelpCircle' | 'FileText' | 'Lock';
  badge?: string;
  paths: string[];
}

export const HELP_CATEGORIES: HelpCategoryItem[] = [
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
];

export interface ProtectionStep {
  step: number;
  title: string;
  description: string;
  detail: string;
}

export const PROTECTION_72H_STEPS: ProtectionStep[] = [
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
];

export interface OcopStarGuideItem {
  stars: number;
  scoreRange: string;
  authority: string;
  badgeLabel: string;
  accentColor: string;
  description: string;
  criteria: string[];
}

export const OCOP_STAR_GUIDES: OcopStarGuideItem[] = [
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
];

export interface FaqItem {
  id: string;
  category: 'ALL' | 'ORDERS' | 'PROTECTION' | 'REFUNDS' | 'STANDARDS';
  question: string;
  answer: string;
  highlightActionText?: string;
  highlightActionLink?: string;
}

export const FAQ_ITEMS: FaqItem[] = [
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
      'KHÔNG CẦN TRẢ HÀNG đối với các đơn hàng nông sản tươi sống bị dập nát, hỏng hóc do vận chuyển hoặc đơn hàng có giá trị dưới 150.000₫. Bạn chỉ cần vào chi tiết đơn hàng, chọn "Trả hàng / Hoàn tiền" và tải ảnh chụp thực tế. Hệ thống sẽ duyệt và cấp ngay Voucher giảm 100% (mã RFD-...) vào Kho Voucher để bạn mua lại đơn khác ngay lập tức.',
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
];
