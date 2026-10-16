import type { ProductDetailItem } from '@/features/products/types';

export interface TabOcopStoryProps {
  product: ProductDetailItem;
}

export function TabOcopStory({ product }: TabOcopStoryProps) {
  // Real product imagery from database
  const storyImageUrl =
    product.images[1]?.url ??
    product.images[0]?.url ??
    product.thumbnail?.url ??
    'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=800&q=80';

  // Story paragraphs from database: if description has text, use it; otherwise summary
  const paragraphs = product.description
    ? product.description.split('\n').filter((line) => line.trim().length > 0)
    : [product.summary || ''];

  const originText = product.origin
    ? `Sản phẩm mang đậm dấu ấn thổ nhưỡng và văn hóa bản địa của ${product.origin.provinceName} thuộc vùng ${product.origin.regionName}. Được sản xuất và kiểm soát chất lượng nghiêm ngặt bởi ${product.vendor.displayName}.`
    : `Sản phẩm OCOP tiêu biểu được sản xuất bởi ${product.vendor.displayName}.`;

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
      {/* Left Column: Terroir Narrative Content (7 cols) */}
      <div className="space-y-4 lg:col-span-7">
        <span className="text-label inline-block font-bold uppercase tracking-wider text-[#15803D]">
          Bản sắc OCOP & Nguồn gốc
        </span>

        <h2 className="text-foreground text-title sm:text-display font-bold tracking-tight">
          Câu chuyện sản phẩm: {product.name}
        </h2>

        {product.summary && (
          <p className="text-foreground/90 text-body border-l-2 border-[#15803D] py-1 pl-3 font-semibold italic">
            &ldquo;{product.summary}&rdquo;
          </p>
        )}

        <div className="text-foreground/80 text-body sm:text-body space-y-3 leading-relaxed">
          {paragraphs.map((p, idx) => (
            <p key={`story-para-${String(idx)}-${p.slice(0, 10)}`}>{p}</p>
          ))}
          <p className="text-muted-foreground pt-2">{originText}</p>
        </div>
      </div>

      {/* Right Column: Hand-Harvested Photography (5 cols) */}
      <div className="lg:col-span-5">
        <div className="rounded-overlay shadow-raised group relative aspect-[4/5] w-full overflow-hidden">
          <img
            src={storyImageUrl}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />

          {/* Bottom Gradient Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

          {/* Text Overlaid at the bottom */}
          <div className="absolute bottom-5 left-5 right-5 space-y-1 text-white">
            <span className="text-2xs inline-block font-extrabold uppercase tracking-widest text-emerald-300">
              ĐẶC SẢN CHÍNH HIỆU
            </span>
            <p className="drop-shadow-xs text-body font-semibold leading-snug">
              {product.name} • {product.vendor.displayName}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
