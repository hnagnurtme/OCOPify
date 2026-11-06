import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/ui';

export interface SectionOrderControlProps {
  /** 1-based position shown between the arrows. */
  position: number;
  name: string;
  isFirst: boolean;
  isLast: boolean;
  isDisabled: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
}

/**
 * The "Thứ tự" cell of `449:23138`: ▲ number ▼. Two `IconButton`s, not a
 * shared primitive: the table is its only user, and DR-0042's `ReorderControl`
 * waits on a second one (rule 04 §A5). Each arrow names the section it moves,
 * because "Lên" alone in a column of ten is ambiguous to a screen reader.
 */
export function SectionOrderControl({
  position,
  name,
  isFirst,
  isLast,
  isDisabled,
  onMoveUp,
  onMoveDown,
}: SectionOrderControlProps) {
  const { t } = useTranslation('adminStorefront');

  return (
    <div className="inline-flex items-center gap-1">
      <IconButton
        size="sm"
        variant="outline"
        label={t('sections.order.up', { name })}
        icon={<ChevronUp className="size-4" aria-hidden="true" />}
        disabled={isDisabled || isFirst}
        onClick={onMoveUp}
      />
      <span className="text-foreground text-body w-6 text-center tabular-nums">{position}</span>
      <IconButton
        size="sm"
        variant="outline"
        label={t('sections.order.down', { name })}
        icon={<ChevronDown className="size-4" aria-hidden="true" />}
        disabled={isDisabled || isLast}
        onClick={onMoveDown}
      />
    </div>
  );
}
