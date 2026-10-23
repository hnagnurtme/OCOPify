import { X } from 'lucide-react';

import { Drawer } from '@/shared/ui/drawer';

import { FilterSidebar, type FilterSidebarProps } from './filter-sidebar/filter-sidebar';

export interface FilterDrawerProps extends FilterSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function FilterDrawer({ isOpen, onClose, ...sidebarProps }: FilterDrawerProps) {
  return (
    <Drawer isOpen={isOpen} onClose={onClose} label="Bộ Lọc Nâng Cao" className="w-sidebar sm:w-80">
      <div className="flex h-full flex-col">
        {/* Drawer Header */}
        <div className="border-border/60 flex items-center justify-between border-b p-4">
          <span className="text-body text-foreground font-bold">Bộ Lọc Sản Phẩm</span>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground rounded-pill cursor-pointer p-1 transition-colors"
            title="Đóng bộ lọc"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Scrollable Sidebar Content */}
        <div className="flex-1 overflow-y-auto p-4">
          <FilterSidebar
            {...sidebarProps}
            onApplyFilters={() => {
              sidebarProps.onApplyFilters?.();
              onClose();
            }}
            className="border-none p-0 shadow-none"
          />
        </div>
      </div>
    </Drawer>
  );
}
