import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useReplyToTicket,
  useUpdateTicketStatus,
  useVendorTicket,
} from '@/features/vendor-ops/api/use-tickets';
import { formatDateTime } from '@/features/vendor-ops/format';
import type { SupportTicketStatus } from '@/features/vendor-ops/types';
import {
  Alert,
  Badge,
  Button,
  DataList,
  Select,
  SidePanel,
  Stack,
  Textarea,
  useToast,
} from '@/shared/ui';

interface TicketPanelProps {
  ticketId: string;
  onClose: () => void;
}

/**
 * One ticket: the facts, the conversation, a reply box and a status control.
 *
 * The status control offers exactly what `allowedTransitions` says, which the
 * server derived from the transition table in `plan/07` §4.3. The client does
 * not keep a second copy of that table — a `CLOSED` ticket therefore offers
 * nothing, and an escalated one offers nothing to the shop while still letting
 * it write (DR-0025 Q31).
 */
export function TicketPanel({ ticketId, onClose }: TicketPanelProps) {
  const { t, i18n } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const ticket = useVendorTicket(ticketId);
  const replyToTicket = useReplyToTicket();
  const updateStatus = useUpdateTicketStatus();

  const [message, setMessage] = useState('');
  const [nextStatus, setNextStatus] = useState('');

  const detail = ticket.data;

  function onSend(): void {
    replyToTicket.mutate(
      { id: ticketId, body: message.trim() },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('reviews.toast.messageSent') });
          setMessage('');
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
        },
      },
    );
  }

  function onChangeStatus(): void {
    if (nextStatus === '') return;
    const target = detail?.allowedTransitions.find((candidate) => candidate === nextStatus);
    if (target === undefined) return;

    updateStatus.mutate(
      { id: ticketId, status: target },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('reviews.toast.statusChanged') });
          setNextStatus('');
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
        },
      },
    );
  }

  return (
    <SidePanel
      title={detail?.subject ?? t('common.loading')}
      closeLabel={t('common.close')}
      onClose={onClose}
      width="lg"
    >
      {detail === undefined ? (
        <p className="text-muted-foreground text-body">{t('common.loading')}</p>
      ) : (
        <Stack gap="loose">
          <Stack direction="row" gap="snug">
            <Badge tone={detail.status === 'ESCALATED' ? 'warning' : 'neutral'}>
              {t(`reviews.ticketStatus.${detail.status}`)}
            </Badge>
            <Badge tone="info">{t(`reviews.ticketCategory.${detail.category}`)}</Badge>
          </Stack>

          {detail.status === 'ESCALATED' ? (
            <Alert tone="warning">{t('reviews.ticket.escalatedHint')}</Alert>
          ) : null}

          <DataList
            entries={[
              {
                id: 'orderRef',
                label: t('reviews.ticket.orderRef'),
                value: detail.orderRef,
              },
              {
                id: 'openedAt',
                label: t('reviews.ticket.openedAt'),
                value: formatDateTime(i18n.language, detail.createdAt),
              },
              {
                id: 'resolutionNote',
                label: t('reviews.ticket.resolutionNote'),
                value: detail.resolutionNote,
                isStacked: true,
              },
            ]}
            fallback={t('reviews.ticket.noOrderRef')}
          />

          <Stack gap="snug">
            <h3 className="text-foreground text-heading">{t('reviews.ticket.conversation')}</h3>
            {detail.messages.map((entry) => (
              <div key={entry.id} className="border-border rounded-surface border p-3">
                <p className="text-muted-foreground text-label">
                  {t(`reviews.ticket.authorSide.${entry.authorSide}`)} ·{' '}
                  {formatDateTime(i18n.language, entry.createdAt)}
                </p>
                <p className="text-foreground text-body">{entry.body}</p>
              </div>
            ))}
          </Stack>

          <Stack gap="snug">
            <Textarea
              label={t('reviews.ticket.conversation')}
              placeholder={t('reviews.ticket.messagePlaceholder')}
              rows={3}
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
              }}
            />
            <Button
              size="sm"
              isLoading={replyToTicket.isPending}
              disabled={message.trim() === ''}
              onClick={onSend}
            >
              {t('reviews.ticket.send')}
            </Button>
          </Stack>

          {detail.allowedTransitions.length === 0 ? null : (
            <Stack direction="row" gap="snug">
              <Select
                size="sm"
                aria-label={t('reviews.ticket.changeStatus')}
                value={nextStatus}
                placeholder={t('reviews.ticket.changeStatus')}
                options={detail.allowedTransitions.map((status: SupportTicketStatus) => ({
                  value: status,
                  label: t(`reviews.ticketStatus.${status}`),
                }))}
                onChange={(event) => {
                  setNextStatus(event.target.value);
                }}
              />
              <Button
                size="sm"
                variant="outline"
                isLoading={updateStatus.isPending}
                disabled={nextStatus === ''}
                onClick={onChangeStatus}
              >
                {t('reviews.ticket.changeStatus')}
              </Button>
            </Stack>
          )}
        </Stack>
      )}
    </SidePanel>
  );
}
