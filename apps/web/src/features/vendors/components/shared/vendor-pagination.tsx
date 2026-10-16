import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface VendorPaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

interface PageItem {
  key: string;
  label: string;
  page?: number;
}

export function VendorPagination({ currentPage, totalPages, onPageChange }: VendorPaginationProps) {
  if (totalPages <= 1) return null;

  const getPageItems = (): PageItem[] => {
    const items: PageItem[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) {
        items.push({ key: `page-${String(i)}`, label: String(i), page: i });
      }
      return items;
    }

    items.push({ key: 'page-1', label: '1', page: 1 });
    if (currentPage > 3) {
      items.push({ key: 'ellipsis-start', label: '...' });
    }

    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);

    for (let i = start; i <= end; i++) {
      items.push({ key: `page-${String(i)}`, label: String(i), page: i });
    }

    if (currentPage < totalPages - 2) {
      items.push({ key: 'ellipsis-end', label: '...' });
    }
    items.push({ key: `page-${String(totalPages)}`, label: String(totalPages), page: totalPages });

    return items;
  };

  const pageItems = getPageItems();

  return (
    <nav className="my-8 flex items-center justify-center gap-1 sm:gap-2">
      {/* Previous Button */}
      <button
        type="button"
        disabled={currentPage <= 1}
        onClick={() => {
          onPageChange(currentPage - 1);
        }}
        className="text-label sm:text-body flex items-center gap-1 px-2.5 py-1 font-medium text-gray-700 transition-colors hover:text-black disabled:opacity-30 disabled:hover:text-gray-700"
      >
        <ChevronLeft className="size-4" />
        <span>Previous</span>
      </button>

      {/* Pages List */}
      <div className="flex items-center gap-1">
        {pageItems.map((item) => {
          if (item.page === undefined) {
            return (
              <span key={item.key} className="text-label sm:text-body px-1.5 text-gray-400">
                {item.label}
              </span>
            );
          }
          const isActive = item.page === currentPage;
          const targetPage = item.page;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onPageChange(targetPage);
              }}
              className={`rounded-control text-label sm:text-body size-8 font-semibold transition-colors ${
                isActive
                  ? 'bg-[#E8F5E9] font-bold text-[#1E4D2B]'
                  : 'font-medium text-gray-700 hover:bg-gray-100'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Next Button */}
      <button
        type="button"
        disabled={currentPage >= totalPages}
        onClick={() => {
          onPageChange(currentPage + 1);
        }}
        className="text-label sm:text-body flex items-center gap-1 px-2.5 py-1 font-medium text-gray-700 transition-colors hover:text-black disabled:opacity-30 disabled:hover:text-gray-700"
      >
        <span>Next</span>
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}
