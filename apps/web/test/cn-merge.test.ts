import { describe, expect, it } from 'vitest';

import { cn } from '@/lib/utils';

/**
 * `cn()` has to know the project's own scales.
 *
 * Plain `twMerge` does not: it cannot tell that `rounded-control` and
 * `rounded-xl` set the same property, so both survived and the winner was
 * decided by the order Tailwind emitted the utilities in. In a real build that
 * made `rounded-xl` beat `rounded-control` while `rounded-2xl` lost to
 * `rounded-surface` — the same kind of override with opposite outcomes, which
 * is why borders stopped nesting on the auth and storefront pages.
 *
 * These assertions are the contract: one declaration survives, and it is the
 * last one written.
 */
describe('cn', () => {
  it.each([
    ['rounded-control rounded-xl', 'rounded-xl'],
    ['rounded-xl rounded-control', 'rounded-control'],
    ['rounded-surface rounded-2xl', 'rounded-2xl'],
    ['rounded-2xl rounded-surface', 'rounded-surface'],
    ['rounded-pill rounded-full', 'rounded-full'],
  ])('keeps the last radius for %s', (input, expected) => {
    expect(cn(input)).toBe(expected);
  });

  it.each([
    ['shadow-raised shadow-2xl', 'shadow-2xl'],
    ['shadow-2xl shadow-raised', 'shadow-raised'],
    ['shadow-floating shadow-overlay', 'shadow-overlay'],
  ])('keeps the last elevation for %s', (input, expected) => {
    expect(cn(input)).toBe(expected);
  });

  it.each([
    ['text-body text-sm', 'text-sm'],
    ['text-sm text-body', 'text-body'],
    ['text-caption text-2xs', 'text-2xs'],
  ])('keeps the last type step for %s', (input, expected) => {
    expect(cn(input)).toBe(expected);
  });

  it('keeps the last container width', () => {
    expect(cn('max-w-form max-w-md')).toBe('max-w-md');
    expect(cn('max-w-md max-w-dialog-lg')).toBe('max-w-dialog-lg');
  });

  it('leaves classes that set different properties alone', () => {
    // Border colour and border width are not in conflict, and neither are a
    // type step and a text colour — collapsing either would be a regression.
    expect(cn('border-border border')).toBe('border-border border');
    expect(cn('text-body text-foreground')).toBe('text-body text-foreground');
  });

  it('still collapses the scales tailwind-merge already knew', () => {
    expect(cn('h-9 h-11')).toBe('h-11');
    expect(cn('p-2 p-4')).toBe('p-4');
  });
});
