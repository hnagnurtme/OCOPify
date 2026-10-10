import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  viewAllLink?: string;
  viewAllText?: string;
  className?: string;
  children?: ReactNode;
}

export function SectionHeader({
  title,
  subtitle,
  badge,
  viewAllLink,
  viewAllText = 'Xem tất cả',
  className,
  children,
}: SectionHeaderProps) {
  return (
    <div
      className={cn('mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end', className)}
    >
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-foreground text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
          {badge}
        </div>
        {subtitle && <p className="text-muted-foreground mt-1 text-sm">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-3">
        {children}
        {viewAllLink && (
          <Link
            to={viewAllLink}
            className="text-primary hover:text-primary-hover inline-flex items-center gap-1 text-sm font-semibold transition-colors"
          >
            <span>{viewAllText}</span>
            <ChevronRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
