import { useTranslation } from 'react-i18next';

import type { VendorDetailItem, VendorStoryItem } from '@/features/vendors/types';

export interface VendorStorySectionProps {
  story: VendorStoryItem | null | undefined;
  vendor: VendorDetailItem;
}

export function VendorStorySection({ story, vendor }: VendorStorySectionProps) {
  const { t } = useTranslation('vendor');

  const farmerCount = story?.farmerCount ?? vendor.farmerCount;
  const totalSold = story?.totalSoldCount ?? vendor.totalSoldCount;
  const ocopPercent = story?.ocopCertifiedPercent ?? 100;
  const title = story?.title ?? t('story.title');

  const vendorName = vendor.displayName;
  const provinceName = vendor.location?.provinceName ?? '';
  const locationText = provinceName ? ` tại ${provinceName}` : '';
  const fallbackNarrative = `${vendorName} được thành lập với sứ mệnh mang đến những sản phẩm nông đặc sản chất lượng cao, gìn giữ và phát huy trọn vẹn bản sắc truyền thống${locationText}.\n\nToàn bộ quy trình canh tác, thu hái và chế biến đều tuân thủ các tiêu chuẩn an toàn thực phẩm nghiêm ngặt, minh bạch nguồn gốc xuất xứ và đạt chứng nhận OCOP uy tín. Đơn vị luôn đồng hành cùng các hộ nông dân địa phương nhằm kiến tạo chuỗi giá trị nông sản bền vững cho người tiêu dùng trên toàn quốc.`;

  const bodyText = story?.body ?? story?.excerpt ?? vendor.description ?? fallbackNarrative;

  const storyCover =
    story?.cover && typeof story.cover === 'object' && 'url' in story.cover
      ? (story.cover as { url: string }).url
      : null;
  const vendorCover =
    vendor.cover && typeof vendor.cover === 'object' && 'url' in vendor.cover
      ? (vendor.cover as { url: string }).url
      : null;
  const vendorLogo =
    vendor.logo && typeof vendor.logo === 'object' && 'url' in vendor.logo
      ? (vendor.logo as { url: string }).url
      : null;

  const coverUrl = storyCover ?? vendorCover ?? vendorLogo ?? '/hero-tea-farm.png';

  return (
    <section className="shadow-2xs rounded-surface mt-12 border border-gray-200 bg-white p-6 sm:p-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        {/* Left Column: Narrative & Stats */}
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <h2 className="text-heading sm:text-title mb-4 font-bold text-gray-900">{title}</h2>

            <div className="text-label sm:text-body space-y-3 leading-relaxed text-gray-600">
              {bodyText.split('\n\n').map((paragraph: string) => (
                <p key={`p-${paragraph.slice(0, 20)}`}>{paragraph}</p>
              ))}
            </div>
          </div>

          {/* 3 Stat highlight cards matching Figma exactly */}
          <div className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
            {/* Card 1: Hộ Nông Dân */}
            <div className="rounded-surface bg-[#EBF3ED] p-3 text-left sm:p-4">
              <div className="text-heading sm:text-title font-bold text-gray-900">
                {farmerCount}+
              </div>
              <div className="text-label mt-1 font-medium text-gray-500">{t('story.farmers')}</div>
            </div>

            {/* Card 2: Sản Phẩm Đã Bán */}
            <div className="rounded-surface bg-[#EBF3ED] p-3 text-left sm:p-4">
              <div className="text-heading sm:text-title font-bold text-gray-900">{totalSold}</div>
              <div className="text-label mt-1 font-medium text-gray-500">{t('story.sold')}</div>
            </div>

            {/* Card 3: Chứng Nhận OCOP */}
            <div className="rounded-surface bg-[#EBF3ED] p-3 text-left sm:p-4">
              <div className="text-heading sm:text-title font-bold text-gray-900">
                {ocopPercent}%
              </div>
              <div className="text-label mt-1 font-medium text-gray-500">{t('story.ocopCert')}</div>
            </div>
          </div>
        </div>

        {/* Right Column: High Quality Picture with rounded-surface */}
        <div className="flex items-stretch lg:col-span-5">
          <div className="rounded-surface relative h-full min-h-[260px] w-full overflow-hidden bg-slate-100 sm:min-h-[320px]">
            <img src={coverUrl} alt={title} className="h-full w-full object-cover" />
          </div>
        </div>
      </div>
    </section>
  );
}
