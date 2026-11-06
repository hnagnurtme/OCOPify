import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useRevealUserPhone } from '@/features/admin-users/api/use-user-actions';
import { Button, EmptyCell } from '@/shared/ui';

export interface RevealablePhoneProps {
  userId: string;
  /** The masked value from the detail response; `null` when the user has no phone. */
  masked: string | null;
}

/**
 * The phone number, masked until an admin asks. Each reveal is one audited call
 * (`USER_PHONE_REVEALED`), so hiding again and revealing again is two audit
 * rows, on purpose. The real number lives in this component's state only: it
 * is not put in the query cache, the URL or storage (plan/04 §8.3).
 *
 * Not a `shared/ui` primitive: what may be revealed to whom, with an audit, is
 * business logic (rule 04 §A4).
 */
export function RevealablePhone({ userId, masked }: RevealablePhoneProps) {
  const { t } = useTranslation('adminUsers');
  const reveal = useRevealUserPhone();
  const [phone, setPhone] = useState<string | null>(null);
  const isRevealed = phone !== null;

  if (masked === null) return <EmptyCell />;

  function toggle() {
    if (isRevealed) {
      setPhone(null);
      return;
    }
    reveal.mutate(userId, {
      onSuccess: (value) => {
        setPhone(value);
      },
    });
  }

  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-2">
      <span className="tabular-nums">{phone ?? masked}</span>
      <Button
        size="sm"
        variant="outline"
        aria-pressed={isRevealed}
        isLoading={reveal.isPending}
        onClick={toggle}
      >
        {isRevealed ? t('phone.hide') : t('phone.reveal')}
      </Button>
      {reveal.isError ? (
        <span role="alert" className="text-destructive text-caption">
          {t('phone.failed')}
        </span>
      ) : null}
    </span>
  );
}
