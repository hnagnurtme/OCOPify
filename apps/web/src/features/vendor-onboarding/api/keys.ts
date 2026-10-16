/**
 * Query keys as a factory, never as hand-written strings (rule 04 §D3): a typo
 * in one place makes an invalidate silently miss, and the symptom is a form
 * that still shows yesterday's draft.
 */
export const vendorApplicationKeys = {
  all: ['vendor-application'] as const,
  mine: () => [...vendorApplicationKeys.all, 'me'] as const,
  detail: (id: string) => [...vendorApplicationKeys.all, id] as const,
} as const;
