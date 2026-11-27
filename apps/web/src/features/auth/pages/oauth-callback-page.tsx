import { Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useOAuthExchange } from '@/features/auth/api/use-oauth-exchange';
import { resolvePostAuthDestination } from '@/features/auth/utils/post-auth-redirect';
import { useToast } from '@/shared/ui';

/**
 * Landing page for the server-side Google OAuth2 callback.
 *
 * Immediately strips the one-time exchange code from the address bar, exchanges
 * it for tokens + httpOnly cookies via `POST /api/v1/auth/oauth/exchange`, and
 * routes the user to their intended destination.
 */
export function OAuthCallbackPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { showToast } = useToast();
  const exchangeMutation = useOAuthExchange();
  const hasAttemptedRef = useRef(false);

  useEffect(() => {
    if (hasAttemptedRef.current) return;
    hasAttemptedRef.current = true;

    const code = params.get('code');
    if (typeof window !== 'undefined' && window.location.search.length > 0) {
      window.history.replaceState({}, '', '/auth/oauth/callback');
    }

    if (code === null || code.trim().length === 0) {
      showToast({ type: 'error', message: t('oauth.errors.exchange_failed') });
      void navigate('/login', { replace: true });
      return;
    }

    exchangeMutation.mutate(
      { code },
      {
        onSuccess: ({ user, context, redirectTo }) => {
          const destination = resolvePostAuthDestination({
            user,
            context,
            next: redirectTo,
          });
          void navigate(destination, { replace: true });
        },
        onError: () => {
          showToast({ type: 'error', message: t('oauth.errors.exchange_failed') });
          void navigate('/login', { replace: true });
        },
      },
    );
  }, [exchangeMutation, navigate, params, showToast, t]);

  return (
    <div className="bg-background text-foreground flex min-h-dvh items-center justify-center px-6">
      <div className="bg-card border-border rounded-surface shadow-xs flex max-w-md flex-col items-center gap-4 border p-8 text-center">
        <Loader2 className="text-primary size-8 animate-spin" aria-hidden="true" />
        <div className="space-y-1">
          <h1 className="text-heading font-semibold">{t('oauth.completingTitle')}</h1>
          <p className="text-muted-foreground text-body">{t('oauth.completingSubtitle')}</p>
        </div>
      </div>
    </div>
  );
}
