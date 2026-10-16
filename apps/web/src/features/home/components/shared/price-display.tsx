import { cn } from '@/lib/utils';

export interface PriceDisplayProps {
  priceMinor: number;
  originalPriceMinor?: number | undefined;
  className?: string | undefined;
  size?: 'sm' | 'md' | 'lg' | undefined;
}

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function PriceDisplay({
  priceMinor,
  originalPriceMinor,
  className,
  size = 'md',
}: PriceDisplayProps) {
  const isDiscounted = originalPriceMinor && originalPriceMinor > priceMinor;

  const sizeStyles = {
    sm: 'text-body font-semibold',
    md: 'text-body font-bold',
    lg: 'text-heading font-bold',
  };

  return (
    <div className={cn('flex flex-wrap items-baseline gap-1.5', className)}>
      <span className={cn('text-primary', sizeStyles[size])}>{formatVnd(priceMinor)}</span>
      {isDiscounted && (
        <span className="text-muted-foreground text-label line-through">
          {formatVnd(originalPriceMinor)}
        </span>
      )}
    </div>
  );
}
