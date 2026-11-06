import { useTranslation } from 'react-i18next';

import type { AdminApplicationDetail } from '@/features/vendor-onboarding';
import { Timeline, type TimelineEntry, type TimelineTone } from '@/shared/ui';

type Event = AdminApplicationDetail['events'][number];

const EVENT_TONES: Readonly<Record<string, TimelineTone>> = {
  APPLICATION_ACCEPTED: 'success',
  APPLICATION_REJECTED: 'danger',
  APPLICATION_NEED_INFO: 'warning',
  APPLICATION_ESCALATED: 'warning',
  APPLICATION_WITHDRAWN: 'neutral',
  APPLICATION_SUBMITTED: 'primary',
  APPLICATION_RESUBMITTED: 'primary',
};

/**
 * The one line of context a reviewer wants under an event: what was asked of
 * the applicant, why it was rejected, how many products were created.
 */
function eventDetail(event: Event, productsSeeded: (count: number) => string): string | undefined {
  const payload = (event as { payload?: unknown }).payload;
  if (typeof payload !== 'object' || payload === null) return undefined;
  const data = payload as Record<string, unknown>;

  if (event.eventType === 'APPLICATION_NEED_INFO' && typeof data['message'] === 'string') {
    return data['message'];
  }
  if (event.eventType === 'APPLICATION_REJECTED' && typeof data['reason'] === 'string') {
    return data['reason'];
  }
  if (event.eventType === 'APPLICATION_PRODUCTS_SEEDED' && Array.isArray(data['mapping'])) {
    return productsSeeded(data['mapping'].length);
  }
  return undefined;
}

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

  // Newest first: the current state is what a reviewer opening the page needs,
  // and the origin story sits below it.
  const entries: TimelineEntry[] = [...events]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((event) => {
      const detail = eventDetail(event, (count) => t('eventDetails.productsSeeded', { count }));
      return {
        id: event.id,
        // An event type the locale does not know yet reads as its code, not as
        // a raw key path like `events.X`.
        title: t(`events.${event.eventType}`, { defaultValue: event.eventType }),
        ...(detail === undefined ? {} : { detail }),
        meta: (
          <time dateTime={event.createdAt}>
            {new Date(event.createdAt).toLocaleString(i18n.language)}
          </time>
        ),
        tone: EVENT_TONES[event.eventType] ?? 'neutral',
      };
    });

  return <Timeline entries={entries} />;
}
