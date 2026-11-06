import { Images, Video } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { DisputeCase } from '@/features/disputes/types';
import { cn } from '@/lib/utils';
import { Card, EmptyState, FOCUS_RING } from '@/shared/ui';

export interface CaseEvidenceCardProps {
  dispute: DisputeCase;
}

/**
 * "Minh chứng" (Figma `399:19441`). The two labelled slots "Ảnh Nhãn vận đơn"
 * / "Ảnh Cận cảnh Lỗi" need a category per photo that nothing stores yet, so
 * the media come as one unlabelled grid: what the customer attached in a
 * support ticket naming this order (DR-0046 §5, TODO(plan10-3f)).
 */
export function CaseEvidenceCard({ dispute }: CaseEvidenceCardProps) {
  const { t } = useTranslation('disputes');

  return (
    <Card isFlush className="flex flex-col">
      <div className="border-border flex items-center gap-2 border-b px-5 py-3">
        <Images aria-hidden="true" className="text-muted-foreground size-4" />
        <h2 className="text-heading text-foreground uppercase">{t('cases.evidence.title')}</h2>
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
