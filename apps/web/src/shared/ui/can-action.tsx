import { cloneElement, isValidElement, type ReactNode } from 'react';

import type { Action, AppAbility, Subject } from '@repo/shared-types';

import { useAbility } from '@/lib/auth';

/**
 * Whatever CASL itself accepts as a subject, taken from `ability.can` rather
 * than restated here. Restating it is what forced the old `as never`: the hand
 * written union drifted from CASL's, and the cast hid the difference.
 */
type AbilitySubject = Parameters<AppAbility['can']>[1];

/** What `mode="disable"` writes onto the child it keeps. */
interface DisableableProps {
  disabled?: boolean;
  title?: string;
  'aria-disabled'?: boolean;
}

export interface CanActionProps {
  I: Action;
  /** The subject type: "may this user create products at all". */
  a?: Subject;
  /**
   * A tagged instance from `subject('Product', product)`: "may they edit *this*
   * product". Only this form honours an ABAC condition such as `{ vendorId }` —
   * the trap `docs/rules/07-security.md` §B2 names. When both are given, the
   * instance wins, because it is the stricter question.
   */
  this?: AbilitySubject;
  /** Field-level check, for a column the user may read but not write. */
  field?: string;
  /**
   * `hide` removes the control; `disable` keeps it, greyed out, with a reason.
   *
   * Prefer `disable` wherever an absence would read as a missing feature: in
   * the approvals table, a hidden `Phê duyệt` button makes the officer think
   * the application has no action available at all.
   */
  mode?: 'hide' | 'disable';
  /** Tooltip and `title` for `disable` mode. Shown on hover and on focus. */
  reason?: string;
  /**
   * A render prop receives the verdict instead of the component acting on it,
   * for the cases where "not allowed" means something other than hidden or
   * disabled.
   */
  children: ReactNode | ((isAllowed: boolean) => ReactNode);
}

/**
 * Conditionally renders by ability.
 *
 * ```tsx
 * <CanAction I="create" a="Product"><Button … /></CanAction>
 * <CanAction I="update" this={subject('Product', product)} mode="disable"
 *            reason="Chỉ chủ gian hàng sửa được"><Button … /></CanAction>
 * ```
 */
export function CanAction({
  I,
  a,
  this: instance,
  field,
  mode = 'hide',
  reason,
  children,
}: CanActionProps) {
  const ability = useAbility();

  const target = instance ?? a;
  // No target means no question was asked, and answering "allowed" to a
  // question nobody asked is how a control leaks.
  const isAllowed = target === undefined ? false : ability.can(I, target, field);

  if (typeof children === 'function') return children(isAllowed);

  if (isAllowed) return children;

  if (mode === 'hide') return null;

  /*
   * `disabled` has to land on the element itself — a wrapper with
   * `pointer-events: none` still lets the keyboard reach the control, and a
   * `<span>` carrying the tooltip would not be announced. A non-element child
   * (a string, a fragment) has nothing to disable, so it is hidden instead.
   */
  // The type argument is what narrows `children`, so no cast is needed to
  // clone it with the disabled props.
  if (!isValidElement<DisableableProps>(children)) return null;

  return cloneElement(children, {
    disabled: true,
    'aria-disabled': true,
    ...(reason === undefined ? {} : { title: reason }),
  });
}
