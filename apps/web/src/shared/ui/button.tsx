import { cva, type VariantProps } from 'class-variance-authority';
import { type ButtonHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

import { CONTROL_HEIGHT, CONTROL_PADDING, CONTROL_TEXT } from './control';
import { FOCUS_RING } from './focus-ring';
import { Spinner } from './spinner';

/**
 * One definition for the whole matrix: cva builds the class string once at
 * module load and resolves the defaults, so a caller cannot forget a variant.
 * Height, padding and type step all come from the shared control scale, so a
 * Button lines up with an Input of the same size with nobody measuring.
 */
export const buttonVariants = cva(
  cn(
    // `whitespace-nowrap`: the height comes from the control scale, so a label
    // that wraps to a second line is clipped rather than growing the button.
    // A two-word action in a narrow table cell is exactly where that happened.
    'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control font-semibold transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-50',
    FOCUS_RING,
  ),
  {
    variants: {
      variant: {
        /*
         * The OCOPify green is dark enough to carry both the text role and the
         * fill role, so unlike a gold or yellow brand this needs one token
         * family rather than a `primary` / `primary-solid` split.
         */
        primary:
          'bg-primary text-primary-foreground shadow-raised hover:bg-primary-hover active:bg-primary-active',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        outline: 'border-border bg-card text-foreground hover:bg-muted border',
        /* Figma's `Edit-Action`: a filled square with no border, quieter than
           `outline` without being invisible like `ghost` on a white row. */
        subtle: 'bg-muted text-foreground hover:bg-muted/70',
        ghost: 'text-foreground hover:bg-muted',
        destructive:
          'border-destructive-stroke bg-destructive text-destructive-foreground hover:bg-destructive-hover border',
      },
      size: {
        /*
         * `xs` is below the control scale on purpose and exists only for the
         * chips and inline actions that predate it. It takes no height from
         * CONTROL_HEIGHT because it is not meant to line up with an Input.
         */
        xs: 'h-7 px-2.5 text-caption',
        sm: cn(CONTROL_HEIGHT.sm, CONTROL_PADDING.sm, CONTROL_TEXT.sm),
        md: cn(CONTROL_HEIGHT.md, CONTROL_PADDING.md, CONTROL_TEXT.md),
        lg: cn(CONTROL_HEIGHT.lg, CONTROL_PADDING.lg, CONTROL_TEXT.lg),
      },
      isFullWidth: {
        true: 'w-full',
        false: '',
      },
      /*
       * A square whose whole label is its icon. `IconButton` is the same shape
       * for a real `<button>`; this variant exists because a `<Link>` cannot be
       * one, and a row action that navigates has to stay an anchor.
       */
      isIcon: {
        true: 'aspect-square px-0',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
      isFullWidth: false,
      isIcon: false,
    },
  },
);

type ButtonVariantProps = VariantProps<typeof buttonVariants>;

export type ButtonVariant = NonNullable<ButtonVariantProps['variant']>;
export type ButtonSize = NonNullable<ButtonVariantProps['size']>;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonVariantProps {
  isLoading?: boolean;
}

export function Button({
  type = 'button',
  variant,
  size,
  isFullWidth,
  isIcon,
  isLoading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  // `===  true`, not `??`: an explicit `disabled={false}` must not re-enable a
  // button whose request is still in flight.
  const isDisabled = disabled === true || isLoading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading}
      aria-disabled={isDisabled}
      className={cn(buttonVariants({ variant, size, isFullWidth, isIcon }), className)}
      {...props}
    >
      {isLoading ? <Spinner size="sm" /> : null}
      {children}
    </button>
  );
}
