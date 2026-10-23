import { useTranslation } from 'react-i18next';

import { formatDate } from '@/features/vendor-ops/format';
import type { VendorCertification } from '@/features/vendor-ops/types';
import { Card, EmptyState, Stack } from '@/shared/ui';

/** Six rows fill the widget beside the upload zone; more would scroll alone. */
const MAX_ENTRIES = 6;

interface HistoryEntry {
  id: string;
  at: string;
  title: string;
  detail: string;
}

export interface CertificationHistoryProps {
  certifications: readonly VendorCertification[];
}

/**
 * "Lịch sử thẩm định & Tái đánh giá" (Figma `History-Widget`).
 *
 * Every row is a date the record itself carries — issued, verified, expiring.
 * `vendor_certifications` keeps no audit log, so the inspection visits Figma
 * shows would have to be invented, and an invented date on a compliance screen
 * is worse than a short list (DR-0028).
 */
export function CertificationHistory({ certifications }: CertificationHistoryProps) {
  const { t, i18n } = useTranslation('vendorOps');

  const entries: HistoryEntry[] = [];

  for (const row of certifications) {
    const name = t(`certifications.type.${row.certificationType}`);

    entries.push({
      id: `${row.id}-issued`,
      at: row.issuedAt,
      title: t('certifications.history.issued', { name }),
      detail: row.issuingAuthority,
    });

    if (row.verifiedAt !== null) {
      entries.push({
        id: `${row.id}-verified`,
        at: row.verifiedAt,
        title: t('certifications.history.verified', { name }),
        detail: row.certificateNumber,
      });
    }

    entries.push({
      id: `${row.id}-expires`,
      at: row.expiresAt,
      title: t('certifications.history.expires', { name }),
      detail: row.certificateNumber,
    });
  }

  entries.sort((left, right) => right.at.localeCompare(left.at));
  const shown = entries.slice(0, MAX_ENTRIES);

  return (
    <Card>
      <Stack gap="normal">
        <h2 className="text-foreground text-heading">{t('certifications.history.title')}</h2>

        {shown.length === 0 ? (
          <EmptyState isInline title={t('certifications.history.empty')} />
        ) : (
          <ol className="flex flex-col gap-3">
            {shown.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3">
                {/* A dot, not a bullet glyph: the list carries dates, and a
                    marker that inherits the text size drifts off the first
                    line as soon as a title wraps. */}
                <span
                  aria-hidden="true"
                  className="bg-primary rounded-pill mt-1.5 size-2 shrink-0"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-foreground text-body font-semibold">{entry.title}</p>
                  <p className="text-muted-foreground text-label">
                    {formatDate(i18n.language, entry.at)} · {entry.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Stack>
    </Card>
  );
}
