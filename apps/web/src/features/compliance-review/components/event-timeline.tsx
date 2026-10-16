import { useTranslation } from 'react-i18next';

import type { AdminApplicationDetail } from '@/features/vendor-onboarding';

type Event = AdminApplicationDetail['events'][number];

/**
 * Who did what, and when.
 *
 * It answers "who was slow", which a status badge cannot: a hồ sơ that sat for
 * three days and was then decided in a minute looks identical to one handled
 * promptly, unless the gaps are visible.
 */
export function EventTimeline({ events }: { events: readonly Event[] }) {
  const { t, i18n } = useTranslation('compliance');

  if (events.length === 0) {
    return <p className="text-body text-muted-foreground">{t('noEvents')}</p>;
  }

  return (
    <ol className="space-y-3">
      {/* Newest first: the current state is what a reviewer opening the page
          needs, and the origin story sits below it. */}
      {[...events]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((event) => (
          <li key={event.id} className="border-border border-l-2 pl-3">
            <p className="text-body text-foreground">{t(`events.${event.eventType}`)}</p>
            <time className="text-caption text-muted-foreground" dateTime={event.createdAt}>
              {new Date(event.createdAt).toLocaleString(i18n.language)}
            </time>
          </li>
        ))}
    </ol>
  );
}
