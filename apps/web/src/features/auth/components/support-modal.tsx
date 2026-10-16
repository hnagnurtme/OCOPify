import { Mail, MessageCircle, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button, Dialog, IconText } from '@/shared/ui';

export interface SupportModalProps {
  onClose: () => void;
}

/**
 * Hotline, email and Zalo for an applicant who is stuck.
 *
 * It exists because the header link used to be `href="#support"`, which looked
 * like help and did nothing. A cooperative filling in a tax number it has
 * never been asked for before is the likeliest person in this flow to need a
 * human, and the likeliest to give up silently if the button lies.
 */
export function SupportModal({ onClose }: SupportModalProps) {
  const { t } = useTranslation('auth');

  return (
    <Dialog
      title={t('support.title')}
      closeLabel={t('support.close')}
      width="sm"
      onClose={onClose}
      footer={
        <Button variant="outline" onClick={onClose}>
          {t('support.close')}
        </Button>
      }
    >
      <p className="text-body text-muted-foreground mb-4">{t('support.body')}</p>

      <ul className="space-y-3">
        <li>
          {/* `tel:` and `mailto:` rather than text to copy: on the phone this
              flow is mostly used on, one tap has to place the call. */}
          <a className="text-primary hover:underline" href={`tel:${t('support.hotlineHref')}`}>
            <IconText icon={<Phone aria-hidden="true" className="size-4" />}>
              {t('support.hotline')}
            </IconText>
          </a>
        </li>
        <li>
          <a className="text-primary hover:underline" href={`mailto:${t('support.emailAddress')}`}>
            <IconText icon={<Mail aria-hidden="true" className="size-4" />}>
              {t('support.email')}
            </IconText>
          </a>
        </li>
        <li>
          <IconText icon={<MessageCircle aria-hidden="true" className="size-4" />}>
            {t('support.hours')}
          </IconText>
        </li>
      </ul>
    </Dialog>
  );
}
