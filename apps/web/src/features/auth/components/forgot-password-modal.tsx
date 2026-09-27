import { useState, type FormEvent } from 'react';
import { KeyRound, X, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, Input } from '@/shared/ui';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ForgotPasswordModal({ isOpen, onClose }: ForgotPasswordModalProps) {
  const { t } = useTranslation('auth');
  const [identifier, setIdentifier] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);

  if (!isOpen) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (identifier.trim()) {
      setIsSubmitted(true);
    }
  }

  function handleClose() {
    setIsSubmitted(false);
    setIdentifier('');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop mờ */}
      <div
        className="backdrop-blur-xs fixed inset-0 bg-black/50 transition-opacity"
        onClick={handleClose}
      />

      {/* Modal Dialog Box */}
      <div className="border-border bg-card relative z-10 w-full max-w-md rounded-2xl border p-6 shadow-2xl">
        <div className="border-border flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-2.5">
            <div className="bg-primary-light text-primary flex h-9 w-9 items-center justify-center rounded-lg">
              <KeyRound className="h-5 w-5" />
            </div>
            <h3 className="text-foreground text-lg font-bold">{t('forgotPasswordModal.title')}</h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-lg p-1 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isSubmitted ? (
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
            <p className="text-muted-foreground text-sm leading-relaxed">
              {t('forgotPasswordModal.description')}
            </p>

            <Input
              type="text"
              required
              placeholder={t('forgotPasswordModal.inputPlaceholder')}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="h-11"
            />

            <Button type="submit" variant="primary" size="md" className="mt-2 w-full gap-2">
              <span>{t('forgotPasswordModal.submit')}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        ) : (
          <div className="mt-4 flex flex-col items-center py-4 text-center">
            <CheckCircle2 className="text-primary h-12 w-12" />
            <h4 className="text-foreground mt-3 text-base font-bold">
              {t('forgotPasswordModal.successTitle')}
            </h4>
            <p className="text-muted-foreground mt-1 text-sm">
              {t('forgotPasswordModal.successDescription', { identifier })}
            </p>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handleClose}
              className="mt-6 w-full"
            >
              {t('forgotPasswordModal.understood')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
