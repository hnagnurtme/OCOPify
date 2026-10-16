import { cn } from '@/lib/utils';

const SIZE = {
  sm: 'size-7 text-caption',
  md: 'size-9 text-label',
} as const;

export interface AvatarProps {
  /** The person's display name; the initials are read from it. */
  name: string;
  size?: keyof typeof SIZE;
  className?: string | undefined;
}

/**
 * Initials in a tinted disc, standing in for a photo.
 *
 * There is no avatar upload in the product, so this is the only form an account
 * marker takes. It is a primitive rather than markup repeated in the app bar
 * and the account menu, because the two have to agree: a different tint or a
 * different letter count in each reads as two different people.
 */
export function Avatar({ name, size = 'sm', className }: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'bg-primary-light text-primary rounded-pill inline-flex shrink-0 items-center justify-center font-semibold uppercase',
        SIZE[size],
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/**
 * The first letter of the first and last word.
 *
 * Vietnamese names run family name first and given name last, and the given
 * name is what a person answers to — so the last word has to be one of the two
 * letters. Taking the first two words would print "NT" for "Nguyễn Trung Anh",
 * where the reader expects "NA".
 */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';

  const first = words[0]?.charAt(0) ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.charAt(0) ?? '') : '';

  return `${first}${last}`;
}
