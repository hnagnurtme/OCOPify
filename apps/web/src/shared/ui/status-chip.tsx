import { type ReactNode } from 'react';

import { Badge, type BadgeTone } from './badge';

export interface StatusChipProps {
  tone: BadgeTone;
  /** Pre-translated. The chip carries no domain vocabulary of its own. */
  label: string;
  /** A lucide icon, already sized. Optional: the tone usually says enough. */
  icon?: ReactNode;
  className?: string | undefined;
}

/**
 * A thin alias over `Badge` with no CSS of its own, so a status chip cannot
 * drift from the badges beside it. The state-to-tone map is deliberately *not*
 * here: `shared/` must stay free of domain vocabulary (rule 04, section A4), so
 * each feature maps its own states onto a `BadgeTone`.
 */
export function StatusChip({ tone, label, icon, className }: StatusChipProps) {
  return (
    <Badge tone={tone} className={className}>
      {icon === undefined ? null : <span className="mr-1 inline-flex">{icon}</span>}
      {label}
    </Badge>
  );
}
