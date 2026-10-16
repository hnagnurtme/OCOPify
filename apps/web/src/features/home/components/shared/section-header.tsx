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
          <h2 className="text-foreground text-heading sm:text-title font-bold tracking-tight">
            {title}
          </h2>
          {badge}
        </div>
        {subtitle && <p className="text-muted-foreground text-body mt-1">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-3">
        {children}
        {viewAllLink && (
          <Link
            to={viewAllLink}
            className="text-primary hover:text-primary-hover text-body inline-flex items-center gap-1 font-semibold transition-colors"
          >
            <span>{viewAllText}</span>
            <ChevronRight className="size-4" />
          </Link>
        )}
      </div>
    </div>
  );
}
