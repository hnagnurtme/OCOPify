import { Store, User } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

export type RegistrationRole = 'customer' | 'vendor';

interface RoleSelectorProps {
  /**
   * Named `value` rather than `role`: a prop called `role` on a JSX element is
   * read as the ARIA attribute, by a11y lint rules and by anyone skimming the
   * call site, and `role="customer"` is not an ARIA role.
   */
  value: RegistrationRole;
  onChange: (next: RegistrationRole) => void;
  /** `id` of the element that asks the question, for the group's accessible name. */
  labelledBy?: string;
}

const ROLES: readonly RegistrationRole[] = ['customer', 'vendor'];

/**
 * Which kind of account is being opened.
 *
 * A `radiogroup` rather than a row of `aria-pressed` buttons, because this is
 * one question with one answer and the answer decides where the applicant lands
 * after verification. A screen reader then says "2 of 2" instead of "pressed",
 * and arrow keys move the choice the way they do in every other radio group
 * (plan §9, docs/ai/decisions/0008-role-selector-la-radiogroup.md).
 *
 * It does not reuse `SegmentedControl`: that primitive is a group of toggles and
 * is right for the admin table's status filter, where several can be on at once.
 */
export function RoleSelector({ value, onChange, labelledBy }: RoleSelectorProps) {
  const { t } = useTranslation('auth');
  const buttonRefs = useRef<Partial<Record<RegistrationRole, HTMLButtonElement | null>>>({});

  /** Arrow keys move the selection itself, which is what a radio group does. */
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = ROLES.indexOf(value);
    let nextIndex: number | undefined;

    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        nextIndex = (index + 1) % ROLES.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        nextIndex = (index - 1 + ROLES.length) % ROLES.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = ROLES.length - 1;
        break;
      default:
        return;
    }

    const next = ROLES[nextIndex];
    if (next === undefined) return;

    event.preventDefault();
    onChange(next);
    buttonRefs.current[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className="bg-muted border-border rounded-overlay flex border p-1"
    >
      {ROLES.map((option) => {
        const isSelected = option === value;

        return (
          <button
            key={option}
            ref={(element) => {
              buttonRefs.current[option] = element;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            /*
             * One tab stop for the whole group: Tab reaches the chosen option
             * and the arrows move within it. Two tab stops would make a
             * two-answer question cost two keystrokes to walk past.
             */
            tabIndex={isSelected ? 0 : -1}
            onClick={() => {
              onChange(option);
            }}
            onKeyDown={handleKeyDown}
            className={cn(
              'rounded-surface text-label flex flex-1 cursor-pointer items-center justify-center gap-2 py-2.5 font-semibold transition-all',
              isSelected
                ? 'bg-card text-primary shadow-raised'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {option === 'vendor' ? (
              <Store aria-hidden="true" className="size-4" />
            ) : (
              <User aria-hidden="true" className="size-4" />
            )}
            {t(`roles.${option}`)}
          </button>
        );
      })}
    </div>
  );
}
