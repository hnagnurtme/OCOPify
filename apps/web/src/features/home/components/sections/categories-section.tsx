import { Coffee, Compass, Flower2, Package, Sparkles, UtensilsCrossed } from 'lucide-react';
import { Link } from 'react-router-dom';

import { useCategories } from '@/features/home/api';
import { SectionHeader } from '@/features/home/components/shared';

// Icon minh họa cho 6 nhóm ngành OCOP Quốc Gia
function getCategoryIcon(slug: string) {
  switch (slug) {
    case 'thuc-pham':
      return <UtensilsCrossed className="size-6" />;
    case 'do-uong':
      return <Coffee className="size-6" />;
    case 'thao-duoc':
      return <Sparkles className="size-6" />;
    case 'thu-cong-my-nghe':
      return <Package className="size-6" />;
    case 'sinh-vat-canh':
      return <Flower2 className="size-6" />;
    case 'dich-vu-du-lich-nong-thon':
      return <Compass className="size-6" />;
    default:
      return <Package className="size-6" />;
  }
}

export function CategoriesSection() {
  const { data: allCategories = [], isLoading } = useCategories();

  // Nhóm gốc: parentId === null
  const rootCategories = allCategories.filter((c) => c.parentId === null);

  if (isLoading) {
    return (
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-overlay h-44 w-full animate-pulse bg-slate-200/50" />
      </section>
    );
  }

  if (rootCategories.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <SectionHeader
        title="DANH MỤC NÔNG SẢN OCOP"
        subtitle="Khám phá 6 nhóm ngành hàng đặc sản theo tiêu chuẩn Quyết định 148/QĐ-TTg"
        viewAllLink="/catalog"
        viewAllText="Tất cả danh mục"
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {rootCategories.map((cat) => {
          const subCount = allCategories.filter((c) => c.parentId === cat.id).length;

          return (
            <Link
              key={cat.id}
              to={`/catalog?category=${cat.slug}`}
              className="border-border bg-card hover:border-primary/40 hover:bg-primary-subtle/50 rounded-overlay hover:shadow-raised group relative flex flex-col items-center justify-center border p-5 text-center transition-all duration-300 hover:-translate-y-1"
            >
              <div className="bg-primary-light text-primary group-hover:bg-primary group-hover:text-primary-foreground shadow-2xs rounded-overlay flex size-14 items-center justify-center transition-all duration-300">
                {getCategoryIcon(cat.slug)}
              </div>

              <h3 className="text-foreground group-hover:text-primary text-body mt-3 font-bold transition-colors">
                {cat.name}
              </h3>

              <span className="text-muted-foreground text-label mt-1">
                {subCount > 0 ? `${String(subCount)} nhóm hàng` : 'Đặc sản đạt sao'}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
