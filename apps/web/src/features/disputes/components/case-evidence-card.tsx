import { Images, Video } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { DisputeCase } from '@/features/disputes/types';
import { cn } from '@/lib/utils';
import { Card, EmptyState, FOCUS_RING } from '@/shared/ui';

export interface CaseEvidenceCardProps {
  dispute: DisputeCase;
}

/**
 * "Minh chứng" (Figma `399:19441`). Evidence filed with the complaint comes
 * first with its kind (`dispute_evidence.kind`) as the caption; media from a
 * support ticket naming this order follows, captioned as such. Figma's two
 * fixed slots ("Ảnh Nhãn vận đơn" / "Ảnh Cận cảnh Lỗi") become one captioned
 * grid: the customer form does not classify photos yet (DR-0046 §6).
 */
export function CaseEvidenceCard({ dispute }: CaseEvidenceCardProps) {
  const { t } = useTranslation('disputes');

  return (
    <Card isFlush className="flex flex-col">
      <div className="border-border flex items-center gap-2 border-b px-5 py-3">
        <Images aria-hidden="true" className="text-muted-foreground size-4" />
        <h2 className="text-heading text-foreground font-semibold">{t('cases.evidence.title')}</h2>
      </div>

      <div className="bg-muted/40 flex flex-1 flex-col gap-4 p-5">
        {dispute.evidence.length === 0 ? (
          <EmptyState
            isInline
            title={t('cases.evidence.emptyTitle')}
            description={t('cases.evidence.emptyDescription')}
          />
        ) : (
          <ul aria-label={t('cases.evidence.title')} className="grid grid-cols-2 gap-3">
            {dispute.evidence.map((item, index) => (
              <li key={`${item.url}-${String(index)}`}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn('rounded-inner bg-muted block overflow-hidden', FOCUS_RING)}
                >
                  {item.type === 'IMAGE' ? (
                    <img
                      src={item.url}
                      alt={t('cases.evidence.photoAlt', { index: index + 1 })}
                      className="aspect-square w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="text-foreground text-label flex aspect-square w-full flex-col items-center justify-center gap-2">
                      <Video aria-hidden="true" className="size-6" />
                      {t('cases.evidence.video', { index: index + 1 })}
                    </span>
                  )}
                </a>
                <p className="text-muted-foreground text-caption pt-1">
                  {item.kind === null
                    ? t('cases.evidence.fromTicket')
                    : t(`cases.evidence.kind.${item.kind}`)}
                </p>
              </li>
            ))}
          </ul>
        )}

        <div className="border-border bg-card rounded-surface shadow-raised border p-3">
          <p className="text-foreground text-body font-semibold">
            {t('cases.evidence.customerNote')}
          </p>
          <p className="text-muted-foreground text-body pt-1 italic">
            {dispute.customerNote === null || dispute.customerNote === ''
              ? t('cases.evidence.noNote')
              : `“${dispute.customerNote}”`}
          </p>
        </div>
      </div>
    </Card>
  );
}
