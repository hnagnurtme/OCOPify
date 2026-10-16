import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/*
 * The project's own scales, declared to tailwind-merge.
 *
 * Without this, `cn()` cannot tell that `rounded-control` and `rounded-xl` set
 * the same property, so both survive the merge and the winner is decided by the
 * order Tailwind happened to emit the two utilities in — not by the order the
 * call site wrote them. Measured in a build: `rounded-xl` beat
 * `rounded-control`, while `rounded-2xl` lost to `rounded-surface`, and every
 * `shadow-*` from the default scale lost to the three project shadows. Three
 * different outcomes for the same kind of override, which is what made borders
 * stop nesting on the auth and storefront pages.
 *
 * Heights never had the problem: `h-9 h-11` is two values of a scale
 * tailwind-merge already knows, so it collapsed to the last one.
 *
 * Overriding a primitive's radius or shadow from a call site is still a rule 11
 * §B3 violation. This only makes the override behave the way whoever wrote it
 * expected, so the remaining work is deleting the overrides rather than
 * guessing which of them currently has an effect.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      rounded: [{ rounded: ['inner', 'control', 'surface', 'overlay', 'pill'] }],
      shadow: ['shadow-raised', 'shadow-floating', 'shadow-overlay'],
      'font-size': [
        { text: ['caption', 'label', 'body', 'heading', 'title', 'display', '2xs'] },
      ],
      'max-w': [
        { 'max-w': ['form', 'page', 'dialog-sm', 'dialog-md', 'dialog-lg', 'wizard'] },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
