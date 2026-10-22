import { useOutletContext } from 'react-router-dom';

/**
 * What `WizardLayout` hands its pages through `<Outlet context>`.
 *
 * The phone's app bar belongs to the layout, but its action — "Lưu nháp" —
 * belongs to the wizard page, which owns the form (DR-0021). The page renders
 * that action into this element through a portal. Passing the action up as a
 * ReactNode in layout state does not work: the node closes over the form, so it
 * is new on every render, and storing it re-renders the layout, which
 * re-renders the page, which makes a new node.
 */
export interface WizardOutletContext {
  /** Null until the layout has mounted the slot, and on wide screens. */
  appBarSlot: HTMLElement | null;
}

export function useWizardAppBarSlot(): HTMLElement | null {
  return useOutletContext<WizardOutletContext | undefined>()?.appBarSlot ?? null;
}
