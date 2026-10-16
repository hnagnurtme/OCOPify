import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';

export interface OcopifyLogoProps {
  className?: string | undefined;
  variant?: 'full' | 'emblem' | undefined;
  size?: 'sm' | 'md' | 'lg' | undefined;
}

export function OcopifyLogo({ className, variant = 'full', size = 'md' }: OcopifyLogoProps) {
  const sizeClasses = {
    sm: {
      emblem: 'size-8',
      title: 'text-body',
      subtitle: 'text-caption',
    },
    md: {
      emblem: 'size-10',
      title: 'text-heading',
      subtitle: 'text-caption',
    },
    lg: {
      emblem: 'size-14',
      title: 'text-title',
      subtitle: 'text-label',
    },
  }[size];

  return (
    <Link
      to="/"
      className={cn('flex items-center gap-2.5 transition-opacity hover:opacity-90', className)}
    >
      <img
        src="/logo-ocopify-emblem.svg"
        alt="OCOPify Logo"
        className={cn(sizeClasses.emblem, 'shrink-0 object-contain')}
      />
      {variant === 'full' && (
        /* `min-w-0` so the strap line truncates instead of wrapping: in the
           sidebar the mark sits in a 16rem column with a fixed-height bar, and
           a second line of strap line pushes the emblem out of it. */
        <div className="flex min-w-0 flex-col">
          <span
            className={cn(
              'text-primary truncate font-black leading-none tracking-wider',
              sizeClasses.title,
            )}
          >
            OCOPIFY
          </span>
          <span
            className={cn(
              'text-muted-foreground mt-0.5 truncate font-semibold tracking-tight',
              sizeClasses.subtitle,
            )}
          >
            Đặc sản & Nông sản Việt Nam
          </span>
        </div>
      )}
    </Link>
  );
}
