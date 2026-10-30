import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  HelpCircle,
  Home,
  Lock,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';

import { StorefrontFooter, StorefrontHeader } from '@/features/home/components';
import {
  FAQ_ITEMS,
  HELP_CATEGORIES,
  OCOP_STAR_GUIDES,
  PROTECTION_72H_STEPS,
  type HelpSectionId,
} from '@/features/home/data/help-policies-data';
import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui';

function resolveSectionFromPath(pathname: string, policySlug?: string): HelpSectionId {
  if (pathname.includes('/policies/quality') || policySlug === 'quality') return 'quality';
  if (pathname.includes('/policies/returns') || policySlug === 'returns') return 'returns';
  if (pathname.includes('/ocop-standards') || pathname.includes('/about')) return 'standards';
  if (pathname.includes('/terms')) return 'terms';
  if (pathname.includes('/privacy')) return 'privacy';
  return 'faq';
}

export function HelpAndPoliciesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { policySlug } = useParams<{ policySlug?: string }>();

  const activeSection = resolveSectionFromPath(location.pathname, policySlug);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFaqCategory, setActiveFaqCategory] = useState<string>('ALL');
  const [openFaqIds, setOpenFaqIds] = useState<Set<string>>(new Set(['faq-1', 'faq-2']));

  const contentTopRef = useRef<HTMLDivElement>(null);

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectSection = (sectionId: HelpSectionId) => {
    const target = HELP_CATEGORIES.find((c) => c.id === sectionId);
    if (target?.paths[0]) {
      void navigate(target.paths[0], {
        state: { preventScrollReset: true },
      });

      // Tối ưu UX cuộn: Nếu người dùng đang đọc ở phần nội dung (dưới hero),
      // mượt mà cuộn về đầu khung nội dung để đọc ngay phần mới mà không bị nhảy bật lên đầu trang
      if (typeof window !== 'undefined' && contentTopRef.current) {
        const rect = contentTopRef.current.getBoundingClientRect();
        const headerOffset = 90;
        if (rect.top < 0 || rect.top > 250) {
          const targetY = window.scrollY + rect.top - headerOffset;
          window.scrollTo({
            top: Math.max(0, targetY),
            behavior: 'smooth',
          });
        }
      }
    }
  };

  const currentCategory = HELP_CATEGORIES.find((c) => c.id === activeSection) ?? HELP_CATEGORIES[0];

  // Lọc danh sách FAQ theo từ khóa tìm kiếm và tab danh mục
  const filteredFaqs = useMemo(() => {
    return FAQ_ITEMS.filter((item) => {
      const matchCategory = activeFaqCategory === 'ALL' || item.category === activeFaqCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchQuery =
        !q || item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [searchQuery, activeFaqCategory]);

  return (
    <div className="text-foreground selection:bg-primary-light selection:text-primary flex min-h-screen flex-col bg-white font-sans antialiased">
      {/* 1. Header & Navigation Bar */}
      <StorefrontHeader />

      {/* 2. Breadcrumb bar */}
      <nav aria-label="Đường dẫn trang" className="border-border/60 bg-muted/20 border-b">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 text-xs sm:px-6 lg:px-8">
          <Link
            to="/"
            className="text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors"
          >
            <Home className="size-3.5" />
            <span>Trang chủ</span>
          </Link>
          <ChevronRight className="text-muted-foreground/60 size-3" />
          <Link to="/help" className="text-muted-foreground hover:text-primary transition-colors">
            Trung tâm Trợ giúp & Chính sách
          </Link>
          <ChevronRight className="text-muted-foreground/60 size-3" />
          <span className="text-foreground line-clamp-1 font-semibold">
            {currentCategory?.label}
          </span>
        </div>
      </nav>

      {/* 3. Hero Search Banner */}
      <section className="border-b border-emerald-100/60 bg-gradient-to-b from-[#F0FDF4] via-emerald-50/30 to-white py-10 sm:py-14">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <h1 className="text-foreground text-2xl font-extrabold tracking-tight sm:text-4xl">
            Trung Tâm Trợ Giúp & Chính Sách Sàn
          </h1>
          <p className="text-muted-foreground mx-auto mt-3 max-w-2xl text-sm leading-relaxed sm:text-base">
            Mọi điều bạn cần biết về <strong>Cơ chế bảo vệ 72 giờ</strong>,{' '}
            <strong>Cam kết Date mới &gt; 50%</strong>, và{' '}
            <strong>Chính sách hoàn tiền 100%</strong> minh bạch.
          </p>

          {/* Ô tìm kiếm trợ giúp tức thì */}
          <div className="mx-auto mt-6 max-w-2xl">
            <div className="relative">
              <Search className="text-muted-foreground/80 pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeSection !== 'faq') {
                    void navigate('/help');
                  }
                }}
                placeholder="Tìm câu hỏi, từ khóa (ví dụ: bảo vệ 72 giờ, hoàn tiền, voucher, chuẩn 5 sao)..."
                className="sm:h-13 border-border focus:border-primary focus:ring-primary/10 h-12 w-full rounded-2xl border bg-white pl-12 pr-4 text-sm shadow-sm outline-none transition-all focus:ring-4"
              />
            </div>

            {/* Quick Keyword Pills */}
            <div className="text-muted-foreground mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="font-medium">Tìm nhanh:</span>
              {[
                { label: 'Bảo vệ 72 giờ', path: '/policies/quality' },
                { label: 'Hoàn tiền 100%', path: '/policies/returns' },
                { label: 'OCOP 5 Sao', path: '/ocop-standards' },
                { label: 'Date mới > 50%', path: '/policies/quality' },
              ].map((pill) => (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => {
                    void navigate(pill.path, { state: { preventScrollReset: true } });
                    if (typeof window !== 'undefined' && contentTopRef.current) {
                      const rect = contentTopRef.current.getBoundingClientRect();
                      const targetY = window.scrollY + rect.top - 90;
                      window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
                    }
                  }}
                  className="border-border/60 text-foreground-secondary hover:border-primary hover:text-primary hover:bg-primary-50/50 cursor-pointer rounded-full border bg-white/90 px-3 py-1 text-xs transition-colors"
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Main Body: 2 Columns */}
      <main className="flex-1 py-8 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Sidebar Trái (4 cols) */}
            <aside className="space-y-6 lg:col-span-4">
              <div className="border-border/40 bg-card shadow-xs sticky top-24 rounded-2xl border p-2.5 sm:p-3">
                <div className="text-muted-foreground border-border/40 border-b px-3 py-2 text-xs font-bold uppercase tracking-wider">
                  Chuyên mục hướng dẫn
                </div>

                <div className="mt-2 space-y-1">
                  {HELP_CATEGORIES.map((cat) => {
                    const isActive = cat.id === activeSection;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          handleSelectSection(cat.id);
                        }}
                        className={cn(
                          'flex w-full cursor-pointer items-start gap-3 rounded-xl p-2.5 text-left transition-all',
                          isActive
                            ? 'bg-primary-light/80 text-primary shadow-2xs font-bold'
                            : 'text-foreground hover:bg-muted/40 hover:text-primary',
                        )}
                      >
                        <div
                          className={cn(
                            'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                            isActive
                              ? 'bg-primary text-white'
                              : 'bg-muted/50 text-muted-foreground',
                          )}
                        >
                          {cat.iconName === 'ShieldCheck' && <ShieldCheck className="size-4" />}
                          {cat.iconName === 'RotateCcw' && <RotateCcw className="size-4" />}
                          {cat.iconName === 'Award' && <Award className="size-4" />}
                          {cat.iconName === 'HelpCircle' && <HelpCircle className="size-4" />}
                          {cat.iconName === 'FileText' && <FileText className="size-4" />}
                          {cat.iconName === 'Lock' && <Lock className="size-4" />}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="line-clamp-1 text-sm">{cat.label}</span>
                            {cat.badge && (
                              <span
                                className={cn(
                                  'py-0.2 shrink-0 rounded px-1.5 text-[10px] font-bold uppercase',
                                  isActive
                                    ? 'bg-primary/20 text-primary'
                                    : 'bg-emerald-100 text-emerald-800',
                                )}
                              >
                                {cat.badge}
                              </span>
                            )}
                          </div>
                          <p
                            className={cn(
                              'mt-0.5 line-clamp-1 text-xs',
                              isActive ? 'text-primary/80 font-medium' : 'text-muted-foreground',
                            )}
                          >
                            {cat.shortDesc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Khối Hotline Trợ Giúp */}
                <div className="border-primary-100 bg-primary-50/60 text-foreground mt-4 rounded-xl border p-3.5">
                  <div className="text-primary flex items-center gap-2 text-sm font-bold">
                    <Phone className="text-primary size-4" />
                    <span>Cần hỗ trợ trực tiếp?</span>
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                    Đội ngũ chăm sóc khách hàng OCOPify luôn sẵn sàng hỗ trợ bạn từ 8:00 đến 21:00
                    hàng ngày.
                  </p>
                  <a
                    href="tel:19006868"
                    className="bg-primary hover:bg-primary-hover shadow-xs mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold text-white transition-colors"
                  >
                    <span>Gọi 1900 6868 (Miễn phí)</span>
                  </a>
                </div>
              </div>
            </aside>

            {/* Nội dung Phải (8 cols) */}
            <div ref={contentTopRef} className="scroll-mt-24 space-y-8 lg:col-span-8">
              {/* SECTION 1: BẢO VỆ 72H & CHẤT LƯỢNG */}
              {activeSection === 'quality' && (
                <div className="animate-in fade-in space-y-8 duration-200">
                  <div>
                    <h2 className="text-foreground text-2xl font-bold">
                      Bảo vệ Thanh toán 72 Giờ & Cam kết Chất lượng Nông sản
                    </h2>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      Để người mua hoàn toàn an tâm khi thưởng thức nông sản từ khắp mọi miền Tổ
                      quốc, OCOPify tiên phong áp dụng cơ chế giữ tiền bảo vệ đơn hàng trong suốt 72
                      giờ vàng sau khi nhận hàng.
                    </p>
                  </div>

                  {/* Sơ đồ 4 bước Bảo vệ 72 giờ */}
                  <div className="border-border/40 shadow-xs rounded-2xl border bg-emerald-50/25 p-6">
                    <div className="mb-6 flex items-center gap-2">
                      <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
                        72h
                      </div>
                      <div>
                        <h3 className="text-foreground text-base font-bold">
                          Quy trình 4 Bước Bảo vệ Thanh toán 72 Giờ
                        </h3>
                        <p className="text-muted-foreground text-xs">
                          Tiền của bạn được giữ an toàn tại sàn cho đến khi bạn hoàn toàn hài lòng
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {PROTECTION_72H_STEPS.map((step) => (
                        <div
                          key={step.step}
                          className="border-border/40 p-4.5 shadow-2xs relative overflow-hidden rounded-xl border bg-white"
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <span className="flex size-7 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
                              {step.step}
                            </span>
                            {step.step === 1 && <CreditCard className="size-4 text-emerald-600" />}
                            {step.step === 2 && <ShieldCheck className="size-4 text-emerald-600" />}
                            {step.step === 3 && <Clock className="size-4 text-emerald-600" />}
                            {step.step === 4 && (
                              <CheckCircle2 className="size-4 text-emerald-600" />
                            )}
                          </div>

                          <h4 className="text-foreground text-sm font-bold">{step.title}</h4>
                          <p className="mt-0.5 text-xs font-medium text-emerald-700">
                            {step.description}
                          </p>
                          <p className="text-muted-foreground mt-2 text-xs leading-relaxed">
                            {step.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3 Cam kết vàng của OCOPify */}
                  <div className="space-y-4">
                    <h3 className="text-foreground text-lg font-bold">
                      3 Cam Kết Vàng Về Nông Sản OCOP
                    </h3>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="border-border/40 bg-card shadow-2xs space-y-2 rounded-xl border p-4">
                        <div className="bg-primary-light text-primary flex size-9 items-center justify-center rounded-lg">
                          <Award className="size-5" />
                        </div>
                        <h4 className="text-foreground text-sm font-bold">100% OCOP Chính Danh</h4>
                        <p className="text-muted-foreground text-xs leading-relaxed">
                          Mọi gian hàng đều phải cung cấp quyết định phân hạng sao và giấy chứng
                          nhận ATTP được cơ quan thẩm quyền cấp phép.
                        </p>
                      </div>

                      <div className="border-border/40 bg-card shadow-2xs space-y-2 rounded-xl border p-4">
                        <div className="bg-primary-light text-primary flex size-9 items-center justify-center rounded-lg">
                          <Sparkles className="size-5" />
                        </div>
                        <h4 className="text-foreground text-sm font-bold">Date Mới &gt; 50%</h4>
                        <p className="text-muted-foreground text-xs leading-relaxed">
                          Nói không với hàng cận date. Nông sản chế biến cam kết thời hạn sử dụng
                          thực tế khi nhận còn lớn hơn 50% tổng hạn sử dụng.
                        </p>
                      </div>

                      <div className="border-border/40 bg-card shadow-2xs space-y-2 rounded-xl border p-4">
                        <div className="bg-primary-light text-primary flex size-9 items-center justify-center rounded-lg">
                          <Truck className="size-5" />
                        </div>
                        <h4 className="text-foreground text-sm font-bold">Giao Tận Vườn</h4>
                        <p className="text-muted-foreground text-xs leading-relaxed">
                          Nông sản được đóng gói tại vườn của Hợp tác xã và bưu tá lấy hàng trực
                          tiếp, giảm thiểu tối đa các chặng lưu kho trung gian.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="border-border/40 bg-muted/20 flex flex-col items-center justify-between gap-4 rounded-xl border p-4 sm:flex-row">
                    <div>
                      <h4 className="text-foreground text-sm font-bold">
                        Bạn đang có đơn hàng cần theo dõi tiến độ?
                      </h4>
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        Kiểm tra lộ trình bưu tá và thời hạn bảo vệ 72 giờ trong trang Đơn mua của
                        bạn.
                      </p>
                    </div>
                    <Link
                      to="/profile/orders"
                      className="bg-primary text-primary-foreground hover:bg-primary-hover shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition-colors"
                    >
                      Xem đơn mua của tôi
                    </Link>
                  </div>
                </div>
              )}

              {/* SECTION 2: CHÍNH SÁCH ĐỔI TRẢ & HOÀN TIỀN */}
              {activeSection === 'returns' && (
                <div className="animate-in fade-in space-y-8 duration-200">
                  <div>
                    <h2 className="text-foreground text-2xl font-bold">
                      Chính Sách Đổi Trả, Hoàn Tiền &amp; Vận Chuyển Đặc Sản
                    </h2>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      OCOPify áp dụng quy trình khiếu nại minh bạch với 2 hình thức hoàn tiền linh
                      hoạt nhằm đem lại sự hài lòng cao nhất cho khách hàng.
                    </p>
                  </div>

                  {/* 2 Luồng Hoàn tiền */}
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {/* Luồng 1: Voucher 100% Không cần trả hàng */}
                    <div className="shadow-2xs space-y-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-5">
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                          Hoàn tiền siêu tốc
                        </span>
                        <RotateCcw className="size-5 text-emerald-700" />
                      </div>

                      <h3 className="text-foreground text-base font-bold">
                        Hoàn tiền 100% bằng Voucher (Không cần trả hàng)
                      </h3>

                      <p className="text-muted-foreground text-xs leading-relaxed">
                        Dành riêng cho các đơn hàng có sự cố vận chuyển hoặc sản phẩm lỗi nhẹ:
                      </p>

                      <ul className="text-foreground-secondary space-y-2 text-xs">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                          <span>
                            <strong>Áp dụng:</strong> Đơn hàng dưới 150.000₫ hoặc nông sản tươi sống
                            bị dập nát, hư hỏng trong quá trình vận chuyển.
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                          <span>
                            <strong>Không cần gửi lại hàng:</strong> Bạn không phải mất công đóng
                            gói gửi hàng trả về cho Hợp tác xã.
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                          <span>
                            <strong>Nhận ngay mã RFD-...:</strong> Voucher giảm 100% tương đương giá
                            trị đơn hàng được cấp ngay vào Kho Voucher (hiệu lực 90 ngày).
                          </span>
                        </li>
                      </ul>
                    </div>

                    {/* Luồng 2: Trả hàng & Hoàn tiền Ngân hàng */}
                    <div className="shadow-2xs space-y-3 rounded-2xl border border-blue-200/80 bg-blue-50/30 p-5">
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-800">
                          Hoàn tiền ngân hàng
                        </span>
                        <CreditCard className="size-5 text-blue-700" />
                      </div>

                      <h3 className="text-foreground text-base font-bold">
                        Trả Hàng &amp; Hoàn Tiền Vào Tài Khoản Ngân Hàng
                      </h3>

                      <p className="text-muted-foreground text-xs leading-relaxed">
                        Dành cho các đơn hàng giá trị cao hoặc gửi sai quy cách phân loại:
                      </p>

                      <ul className="text-foreground-secondary space-y-2 text-xs">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-blue-600" />
                          <span>
                            <strong>Áp dụng:</strong> Đơn hàng giá trị trên 150.000₫ hoặc sản phẩm
                            sai kích cỡ, sai phân loại cần thu hồi.
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-blue-600" />
                          <span>
                            <strong>Bưu tá lấy hàng miễn phí:</strong> Đơn vị vận chuyển sẽ đến tận
                            nhà lấy kiện hàng hoàn trả hoàn toàn miễn phí.
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-blue-600" />
                          <span>
                            <strong>Hoàn tiền 24–48h:</strong> Tiền được hoàn trực tiếp về tài khoản
                            ngân hàng liên kết sau khi bưu tá nhận kiện hàng.
                          </span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  {/* Phân vùng vận chuyển hàng tươi sống */}
                  <div className="border-border/40 bg-card shadow-2xs space-y-3 rounded-2xl border p-5">
                    <div className="text-foreground flex items-center gap-2 text-sm font-bold">
                      <Truck className="text-primary size-5" />
                      <span>Chính Sách Vận Chuyển Đặc Sản &amp; Phân Vùng Giao Hàng</span>
                    </div>
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      Để đảm bảo nông sản đến tay bạn giữ trọn hương vị tươi nguyên:
                    </p>
                    <ul className="text-foreground-secondary list-disc space-y-2 pl-5 text-xs">
                      <li>
                        <strong>Nông sản tươi sống (trái cây tươi, bánh ngắn ngày):</strong> Hệ
                        thống tự động giới hạn tuyến giao hỏa tốc hoặc nội vùng. Với các đơn hàng
                        liên miền xa, sàn yêu cầu thanh toán trực tuyến để ưu tiên tuyến bay vận
                        chuyển nhanh nhất.
                      </li>
                      <li>
                        <strong>Đặc sản khô &amp; chế biến (trà, mật ong, hạt, gia vị):</strong> Hỗ
                        trợ giao hàng COD toàn quốc qua bưu chính OCOPify Bưu chính, GHTK, GHN.
                      </li>
                    </ul>
                  </div>
                </div>
              )}

              {/* SECTION 3: TIÊU CHUẨN OCOP 3-4-5 SAO & VỀ OCOPIFY */}
              {activeSection === 'standards' && (
                <div className="animate-in fade-in space-y-8 duration-200">
                  <div>
                    <h2 className="text-foreground text-2xl font-bold">
                      Cẩm Nang Phân Hạng Sao OCOP &amp; Giới Thiệu OCOPify
                    </h2>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      Chương trình Quốc gia{' '}
                      <strong>&ldquo;Mỗi xã một sản phẩm&rdquo; (OCOP)</strong> được Chính phủ Việt
                      Nam phê duyệt nhằm khơi dậy tiềm năng lợi thế của các vùng miền, nâng tầm giá
                      trị nông sản và gìn giữ nét đẹp văn hóa bản địa.
                    </p>
                  </div>

                  {/* 3 Thẻ Hạng sao */}
                  <div className="space-y-4">
                    <h3 className="text-foreground text-lg font-bold">
                      Ý Nghĩa Các Hạng Sao OCOP Việt Nam
                    </h3>

                    <div className="space-y-4">
                      {OCOP_STAR_GUIDES.map((item) => (
                        <div
                          key={item.stars}
                          className="border-border/40 bg-card shadow-xs space-y-3 rounded-2xl border p-5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div className="flex items-center text-amber-500">
                                {Array.from({ length: item.stars }).map((_, i) => (
                                  <Award
                                    key={`star-${String(item.stars)}-${String(i)}`}
                                    className="size-5 fill-amber-400 text-amber-500"
                                  />
                                ))}
                              </div>
                              <span className="text-base font-bold">{item.badgeLabel}</span>
                            </div>

                            <span className="bg-muted/40 border-border/40 text-foreground-secondary rounded-full border px-2.5 py-1 text-xs font-semibold">
                              {item.scoreRange} • {item.authority}
                            </span>
                          </div>

                          <p className="text-muted-foreground text-xs leading-relaxed">
                            {item.description}
                          </p>

                          <div className="border-border/30 border-t pt-3">
                            <div className="text-foreground/80 mb-2 text-[11px] font-bold uppercase tracking-wider">
                              Tiêu chí bắt buộc để đạt hạng sao:
                            </div>
                            <div className="text-foreground-secondary grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                              {item.criteria.map((c) => (
                                <div key={c} className="flex items-center gap-1.5">
                                  <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                                  <span>{c}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Về OCOPify */}
                  <div className="border-border/40 bg-card shadow-2xs space-y-3 rounded-2xl border p-5">
                    <h3 className="text-foreground text-base font-bold">Sứ Mệnh Của OCOPify</h3>
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      OCOPify là nền tảng thương mại điện tử chuyên biệt đầu tiên kết nối trực tiếp
                      các Hợp tác xã, tổ hợp tác và bà con nông dân đạt chứng nhận OCOP đến người
                      tiêu dùng cả nước. Chúng tôi cam kết minh bạch nguồn gốc, kiểm định khắt khe
                      và bảo vệ quyền lợi tài chính của cả người mua lẫn người bán.
                    </p>
                    <div className="pt-2">
                      <Link
                        to="/map"
                        className="text-primary inline-flex items-center gap-1.5 text-xs font-bold hover:underline"
                      >
                        <span>Khám phá Bản đồ Đặc sản 34 Tỉnh thành trên OCOPify →</span>
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 4: FAQ */}
              {activeSection === 'faq' && (
                <div className="animate-in fade-in space-y-6 duration-200">
                  <div>
                    <h2 className="text-foreground text-2xl font-bold">Câu Hỏi Thường Gặp (FAQ)</h2>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      Giải đáp nhanh các thắc mắc phổ biến nhất về đặt hàng, thanh toán an toàn, quy
                      trình hoàn tiền và nhận diện nông sản OCOP.
                    </p>
                  </div>

                  {/* Filter Tabs */}
                  <div className="border-border/40 flex flex-wrap items-center gap-2 border-b pb-3">
                    {[
                      { key: 'ALL', label: 'Tất cả câu hỏi' },
                      { key: 'PROTECTION', label: 'Bảo vệ 72 giờ' },
                      { key: 'REFUNDS', label: 'Đổi trả & Hoàn tiền' },
                      { key: 'ORDERS', label: 'Đơn hàng & Giao nhận' },
                      { key: 'STANDARDS', label: 'Chuẩn OCOP' },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setActiveFaqCategory(tab.key);
                        }}
                        className={cn(
                          'cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors',
                          activeFaqCategory === tab.key
                            ? 'bg-primary text-primary-foreground shadow-xs'
                            : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Accordion List */}
                  {filteredFaqs.length === 0 ? (
                    <div className="border-border/60 rounded-2xl border border-dashed py-12 text-center">
                      <HelpCircle className="text-muted-foreground mx-auto mb-2 size-10 opacity-50" />
                      <p className="text-foreground text-sm font-semibold">
                        Không tìm thấy câu hỏi phù hợp
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        Hãy thử tìm với từ khóa khác hoặc liên hệ hotline 1900 6868 để được trợ
                        giúp.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSearchQuery('');
                          setActiveFaqCategory('ALL');
                        }}
                        className="mt-4"
                      >
                        Xóa bộ lọc
                      </Button>
                    </div>
                  ) : (
                    <div className="border-border/40 bg-card divide-border/30 shadow-xs divide-y overflow-hidden rounded-2xl border">
                      {filteredFaqs.map((faq) => {
                        const isOpen = openFaqIds.has(faq.id);
                        return (
                          <div key={faq.id} className="transition-all">
                            <button
                              type="button"
                              onClick={() => {
                                toggleFaq(faq.id);
                              }}
                              className="p-4.5 text-foreground hover:bg-muted/15 hover:text-primary flex w-full cursor-pointer items-center justify-between gap-3 text-left text-sm font-bold transition-colors"
                            >
                              <span className="flex items-center gap-2.5">
                                <span className="bg-primary/10 text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs">
                                  Q
                                </span>
                                <span>{faq.question}</span>
                              </span>
                              <ChevronDown
                                className={cn(
                                  'text-muted-foreground size-4 shrink-0 transition-transform duration-200',
                                  isOpen && 'text-primary rotate-180',
                                )}
                              />
                            </button>

                            {isOpen && (
                              <div className="border-border/20 bg-muted/10 p-4.5 text-muted-foreground animate-in fade-in space-y-3 border-t pt-3 text-xs leading-relaxed duration-150">
                                <p>{faq.answer}</p>
                                {faq.highlightActionText && faq.highlightActionLink && (
                                  <div>
                                    <Link
                                      to={faq.highlightActionLink}
                                      className="text-primary inline-flex items-center gap-1 font-bold hover:underline"
                                    >
                                      <span>{faq.highlightActionText} →</span>
                                    </Link>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SECTION 5: ĐIỀU KHOẢN SỬ DỤNG */}
              {activeSection === 'terms' && (
                <div className="animate-in fade-in space-y-6 duration-200">
                  <div className="border-border/40 border-b pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-foreground text-2xl font-bold">
                        Điều Khoản Sử Dụng OCOPify
                      </h2>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/70 px-3 py-1 text-xs font-semibold text-emerald-800">
                        <FileText className="size-3.5 text-emerald-700" />
                        <span>Cập nhật: 30/10/2026</span>
                      </span>
                    </div>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      Bằng việc truy cập hoặc đặt hàng trên OCOPify, bạn đồng ý tuân thủ các điều
                      khoản giao dịch minh bạch nhằm bảo vệ lợi ích công bằng giữa người mua và
                      người bán nông sản OCOP.
                    </p>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 text-xs text-emerald-950">
                    <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-700" />
                    <div>
                      <p className="text-sm font-bold text-emerald-950">
                        Cam kết giao dịch minh bạch &amp; an tâm
                      </p>
                      <p className="mt-0.5 leading-relaxed text-emerald-800">
                        Mọi đơn hàng đều được áp dụng cơ chế bảo vệ thanh toán 72 giờ và cam kết
                        date mới trên 50%.
                      </p>
                    </div>
                  </div>

                  <div className="divide-border/30 divide-y pt-1">
                    <div className="space-y-2 py-5 first:pt-2">
                      <h3 className="text-foreground flex items-center gap-2.5 text-base font-bold">
                        <span className="bg-primary-light text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                          1
                        </span>
                        <span>Tài khoản &amp; Bảo mật</span>
                      </h3>
                      <p className="text-foreground-secondary pl-8 text-sm leading-relaxed">
                        Người dùng chịu trách nhiệm bảo mật mật khẩu và số điện thoại đăng nhập.
                        OCOPify không chịu trách nhiệm với các giao dịch phát sinh do người dùng để
                        lộ thông tin đăng nhập cho bên thứ ba.
                      </p>
                    </div>

                    <div className="space-y-2 py-5">
                      <h3 className="text-foreground flex items-center gap-2.5 text-base font-bold">
                        <span className="bg-primary-light text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                          2
                        </span>
                        <span>Đặt hàng &amp; Giá niêm yết</span>
                      </h3>
                      <p className="text-foreground-secondary pl-8 text-sm leading-relaxed">
                        Mọi giá sản phẩm trên OCOPify đều được niêm yết công khai bằng Việt Nam Đồng
                        (VNĐ) và đã bao gồm các loại thuế theo quy định. Đơn hàng được xác nhận khi
                        người bán tiếp nhận và chuẩn bị gửi bưu tá.
                      </p>
                    </div>

                    <div className="space-y-2 py-5">
                      <h3 className="text-foreground flex items-center gap-2.5 text-base font-bold">
                        <span className="bg-primary-light text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                          3
                        </span>
                        <span>Cơ chế Giữ Tiền Bảo Vệ Khách Hàng 72 Giờ</span>
                      </h3>
                      <p className="text-foreground-secondary pl-8 text-sm leading-relaxed">
                        Khoản tiền thanh toán của người mua được OCOPify tạm giữ trong 72 giờ kể từ
                        lúc giao hàng thành công để đảm bảo sản phẩm đúng chất lượng và cam kết
                        trước khi tất toán cho người bán.
                      </p>
                    </div>

                    <div className="space-y-2 py-5">
                      <h3 className="text-foreground flex items-center gap-2.5 text-base font-bold">
                        <span className="bg-primary-light text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                          4
                        </span>
                        <span>Trách nhiệm của Chủ thể Nông sản OCOP</span>
                      </h3>
                      <p className="text-foreground-secondary pl-8 text-sm leading-relaxed">
                        Cửa hàng cam kết cung cấp đúng hàng đạt chứng nhận OCOP, date mới trên 50%,
                        đúng khối lượng và quy cách bao bì đã đăng tải trên sàn. Mọi hành vi gian
                        lận sao OCOP sẽ bị đình chỉ vĩnh viễn tài khoản.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 6: CHÍNH SÁCH BẢO MẬT */}
              {activeSection === 'privacy' && (
                <div className="animate-in fade-in space-y-6 duration-200">
                  <div className="border-border/40 border-b pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-foreground text-2xl font-bold">
                        Chính Sách Bảo Mật Thông Tin
                      </h2>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/70 px-3 py-1 text-xs font-semibold text-emerald-800">
                        <Lock className="size-3.5 text-emerald-700" />
                        <span>Mã hóa SSL 256-bit</span>
                      </span>
                    </div>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      OCOPify cam kết bảo vệ tuyệt đối thông tin cá nhân và dữ liệu thanh toán của
                      người dùng theo Luật An toàn thông tin mạng Việt Nam.
                    </p>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 text-xs text-emerald-950">
                    <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-700" />
                    <div>
                      <p className="text-sm font-bold text-emerald-950">
                        Bảo vệ quyền riêng tư &amp; dữ liệu số
                      </p>
                      <p className="mt-0.5 leading-relaxed text-emerald-800">
                        Dữ liệu của bạn chỉ được dùng cho mục đích xử lý đơn hàng và giao vận đặc
                        sản. Chúng tôi không bao giờ chia sẻ hay bán thông tin cá nhân của bạn cho
                        bất kỳ bên thứ ba nào.
                      </p>
                    </div>
                  </div>

                  <div className="divide-border/30 divide-y pt-1">
                    <div className="space-y-2 py-5 first:pt-2">
                      <h3 className="text-foreground flex items-center gap-2.5 text-base font-bold">
                        <span className="bg-primary-light text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                          1
                        </span>
                        <span>Thu thập thông tin cần thiết</span>
                      </h3>
                      <p className="text-foreground-secondary pl-8 text-sm leading-relaxed">
                        Chúng tôi chỉ thu thập họ tên, số điện thoại, địa chỉ nhận hàng và email để
                        phục vụ việc giao nhận nông sản và thông báo trạng thái đơn hàng.
                      </p>
                    </div>

                    <div className="space-y-2 py-5">
                      <h3 className="text-foreground flex items-center gap-2.5 text-base font-bold">
                        <span className="bg-primary-light text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                          2
                        </span>
                        <span>Bảo mật thông tin thanh toán</span>
                      </h3>
                      <p className="text-foreground-secondary pl-8 text-sm leading-relaxed">
                        OCOPify không lưu trữ số thẻ ngân hàng hay mã CVV của khách hàng. Mọi giao
                        dịch qua VietQR, MoMo, ZaloPay, VNPay đều được mã hóa bằng chuẩn SSL 256-bit
                        qua cổng thanh toán trung gian được Ngân hàng Nhà nước cấp phép.
                      </p>
                    </div>

                    <div className="space-y-2 py-5">
                      <h3 className="text-foreground flex items-center gap-2.5 text-base font-bold">
                        <span className="bg-primary-light text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                          3
                        </span>
                        <span>Cam kết không chia sẻ dữ liệu</span>
                      </h3>
                      <p className="text-foreground-secondary pl-8 text-sm leading-relaxed">
                        Thông tin của bạn tuyệt đối không bị bán hay chia sẻ cho bất kỳ bên thứ ba
                        nào vì mục đích quảng cáo rác. Dữ liệu địa chỉ chỉ được gửi cho đơn vị vận
                        chuyển phụ trách phát kiện hàng của bạn.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* 5. Footer */}
      <StorefrontFooter />
    </div>
  );
}
