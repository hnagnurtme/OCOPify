import { ChevronRight, Home, QrCode, Search, X } from 'lucide-react';
import { type SyntheticEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui';

export interface SearchHeroBarProps {
  query: string;
  onSearch: (newQuery: string) => void;
  categoryName?: string | undefined;
  className?: string | undefined;
}

export function SearchHeroBar({ query, onSearch, categoryName, className }: SearchHeroBarProps) {
  const [inputValue, setInputValue] = useState(query);

  useEffect(() => {
    setInputValue(query);
  }, [query]);

  const handleSubmit = (e: SyntheticEvent) => {
    e.preventDefault();
    onSearch(inputValue);
  };

  const handleClear = () => {
    setInputValue('');
    onSearch('');
  };

  return (
    <div className={cn('bg-background border-border/40 border-b py-4 sm:py-6', className)}>
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* 1. Breadcrumbs */}
        <nav
          aria-label="Breadcrumb"
          className="text-caption text-muted-foreground mb-4 flex items-center gap-1.5 font-medium"
        >
          <Link to="/" className="hover:text-primary flex items-center gap-1 transition-colors">
            <Home className="size-3.5" />
            <span>Trang chủ</span>
          </Link>
          <ChevronRight className="text-muted-foreground/60 size-3.5" />
          <Link
            to="/catalog"
            className={cn(
              'hover:text-primary transition-colors',
              !query && !categoryName && 'text-foreground font-semibold',
            )}
          >
            Tìm kiếm
          </Link>
          {categoryName && (
            <>
              <ChevronRight className="text-muted-foreground/60 size-3.5" />
              <span className="text-foreground font-semibold">{categoryName}</span>
            </>
          )}
          {query && (
            <>
              <ChevronRight className="text-muted-foreground/60 size-3.5" />
              <span className="text-foreground line-clamp-1 font-semibold">
                &ldquo;{query}&rdquo;
              </span>
            </>
          )}
        </nav>

        {/* 2. Advanced Search Bar Box matching Figma Node 306:12399 */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="border-primary/40 focus-within:border-primary focus-within:ring-primary/20 bg-background rounded-surface shadow-xs flex flex-1 items-center border-2 px-3 py-1.5 transition-all focus-within:ring-2">
            <Search className="text-muted-foreground mr-2.5 size-5 shrink-0" />
            <input
              type="text"
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
              }}
              placeholder="Tìm tên nông sản, đặc sản OCOP, hợp tác xã, tỉnh thành..."
              className="placeholder:text-muted-foreground text-foreground text-body outline-hidden w-full bg-transparent font-medium"
            />
            {inputValue && (
              <button
                type="button"
                onClick={handleClear}
                className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-pill cursor-pointer p-1 transition-colors"
                title="Xóa từ khóa"
              >
                <X className="size-4" />
              </button>
            )}

            <div className="bg-border mx-2.5 h-6 w-px shrink-0" />

            <button
              type="button"
              onClick={() => {
                // Future QR scan or open modal
                alert('Tính năng Quét QR truy xuất nguồn gốc tem OCOP đang được kích hoạt.');
              }}
              className="text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-control text-caption flex shrink-0 cursor-pointer items-center gap-1.5 px-2.5 py-1 font-medium transition-colors"
              title="Quét mã QR tem OCOP"
            >
              <QrCode className="text-primary size-4" />
              <span className="hidden sm:inline">Quét QR</span>
            </button>
          </div>

          <Button
            type="submit"
            variant="primary"
            className="rounded-surface shadow-raised flex items-center justify-center gap-2 px-6 py-3 font-semibold"
          >
            <Search className="size-4" />
            <span>Tìm kiếm</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
