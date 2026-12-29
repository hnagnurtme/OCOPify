import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Navigation,
  Package,
  Phone,
  Store,
  Truck,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import type { ShipmentItem } from '@/features/logistics/api';
import { cn } from '@/lib/utils';
import type { RowActionItem } from '@/shared/components';
import {
  Alert,
  Badge,
  Button,
  DeviceFrame,
  EmptyState,
  ErrorState,
  FOCUS_RING_INSET,
  SegmentedControl,
  Skeleton,
  Timeline,
  buttonVariants,
  type BadgeTone,
} from '@/shared/ui';

type Queue = 'pickup' | 'delivery' | 'done';

interface StatusView {
  label: string;
  tone: BadgeTone;
  queue: Queue;
}

/** How a courier reads each carrier status, and which list the parcel sits in. */
const STATUS_VIEWS: Partial<Record<string, StatusView>> = {
  READY_TO_PICK: { label: 'Chờ lấy hàng', tone: 'info', queue: 'pickup' },
  PICKED: { label: 'Đã lấy hàng', tone: 'info', queue: 'delivery' },
  IN_TRANSIT: { label: 'Đang trung chuyển', tone: 'info', queue: 'delivery' },
  OUT_FOR_DELIVERY: { label: 'Đang giao', tone: 'primary', queue: 'delivery' },
  DELIVERY_FAILED: { label: 'Giao thất bại', tone: 'danger', queue: 'delivery' },
  RETURNING: { label: 'Đang chuyển hoàn', tone: 'warning', queue: 'delivery' },
  DELIVERED: { label: 'Đã giao', tone: 'success', queue: 'done' },
  RETURNED: { label: 'Đã hoàn hàng', tone: 'neutral', queue: 'done' },
  CANCELLED: { label: 'Đã hủy', tone: 'neutral', queue: 'done' },
};

/** The forward route; a failed or returning parcel has left it. */
const ROUTE_STATUSES = ['READY_TO_PICK', 'PICKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];

/** The carrier service sends the parcel back on this failed attempt (DR-0057 A1). */
const MAX_DELIVERY_ATTEMPTS = 3;

const FAILURE_REASONS = [
  'Khách không nghe máy',
  'Khách hẹn giao lại',
  'Sai địa chỉ giao hàng',
  'Khách từ chối nhận hàng',
];

/** The table's labels name the API status; a courier's button names the act. */
const PHONE_ACTION_LABELS: Partial<Record<string, string>> = {
  picked: 'Đã lấy hàng',
  'in-transit': 'Chuyển tới bưu cục',
  'out-for-delivery': 'Bắt đầu đi giao',
  delivered: 'Giao thành công',
  redeliver: 'Giao lại',
  returning: 'Chuyển hoàn về HTX',
  returned: 'Đã trả hàng về HTX',
  'stop-delivery': 'Dừng giao, đơn không còn hiệu lực',
};

/**
 * Why the courier cannot take a parcel yet, or `null` when they can. Only the
 * shop's handover moves a forward parcel to `PICKED` (DR-0068).
 */
export function pickupBlockOf(shipment: ShipmentItem): string | null {
  if (shipment.direction !== 'FORWARD' || shipment.shippingStatus !== 'READY_TO_PICK') return null;
  if (shipment.subOrderStatus === 'CANCELLED') return 'Đơn đã hủy';
  if (shipment.subOrderStatus === 'PENDING_PAYMENT') return 'Chờ khách thanh toán';
  return 'Chờ gian hàng bàn giao';
}

function viewOf(status: string): StatusView {
  return STATUS_VIEWS[status] ?? { label: status, tone: 'neutral', queue: 'done' };
}

function formatVnd(amountMinor: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amountMinor)} ₫`;
}

function formatTime(value: Date): string {
  return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(value);
}

export interface ShipperPhoneProps {
  shipments: readonly ShipmentItem[];
  /** Set while nobody with access is signed in: the phone shows a sign-in screen. */
  onSignIn?: (() => void) | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  selectedId: string | null;
  /** Where the phone goes for a parcel, or for the list when `null`. */
  hrefFor: (shipmentId: string | null) => string;
  /** The same transitions the table offers, so the two cannot disagree. */
  actionsFor: (shipment: ShipmentItem) => readonly RowActionItem[];
  onDeliveryFailed: (shipment: ShipmentItem, reason: string) => void;
}

/** The courier's app, drawn on a handset and driving the real shipment API. */
export function ShipperPhone({
  shipments,
  onSignIn,
  isLoading,
  isError,
  onRetry,
  selectedId,
  hrefFor,
  actionsFor,
  onDeliveryFailed,
}: ShipperPhoneProps) {
  // Frozen at mount: a ticking clock pulls the eye off the parcel.
  const [openedAt] = useState(() => new Date());
  const [queue, setQueue] = useState<Queue>('pickup');
  const selected = shipments.find((shipment) => shipment.id === selectedId);

  let screen: ReactNode;
  if (onSignIn !== undefined) {
    screen = (
      <div className="flex flex-1 items-center justify-center p-4">
        <EmptyState
          isInline
          icon={<Truck aria-hidden="true" className="size-8" />}
          title="Chưa đăng nhập"
          description="Đăng nhập để nhận đơn cần giao."
          action={
            <Button size="lg" onClick={onSignIn}>
              Đăng nhập
            </Button>
          }
        />
      </div>
    );
  } else if (isLoading) {
    screen = (
      <div className="space-y-3 p-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  } else if (isError && shipments.length === 0) {
    screen = (
      <ErrorState
        isInline
        title="Không tải được đơn"
        action={
          <Button variant="outline" onClick={onRetry}>
            Thử lại
          </Button>
        }
      />
    );
  } else if (selected === undefined) {
    screen = (
      <ParcelList shipments={shipments} queue={queue} onQueueChange={setQueue} hrefFor={hrefFor} />
    );
  } else {
    screen = (
      <ParcelDetail
        // A new status is a new screen: it closes the failure form it came from.
        key={`${selected.id}:${selected.shippingStatus}`}
        shipment={selected}
        backHref={hrefFor(null)}
        actions={actionsFor(selected)}
        onDeliveryFailed={(reason) => {
          onDeliveryFailed(selected, reason);
        }}
      />
    );
  }

  return (
    <DeviceFrame label="Điện thoại bưu tá" statusLabel={formatTime(openedAt)}>
      {screen}
    </DeviceFrame>
  );
}

interface ParcelListProps {
  shipments: readonly ShipmentItem[];
  queue: Queue;
  onQueueChange: (queue: Queue) => void;
  hrefFor: (shipmentId: string | null) => string;
}

function ParcelList({ shipments, queue, onQueueChange, hrefFor }: ParcelListProps) {
  const inQueue = (target: Queue) =>
    shipments.filter((shipment) => viewOf(shipment.shippingStatus).queue === target);
  const pickup = inQueue('pickup');
  const delivery = inQueue('delivery');
  const visible = inQueue(queue);
  const codToCollect = [...pickup, ...delivery]
    .filter((shipment) => shipment.shippingStatus !== 'RETURNING')
    .reduce((total, shipment) => total + shipment.codAmountMinor, 0);

  return (
    <>
      <header className="shrink-0 space-y-3 px-4 pb-3 pt-2">
        <div className="flex items-center gap-2">
          <Truck aria-hidden="true" className="text-primary size-5" />
          <h2 className="text-heading text-foreground">Đơn của tôi</h2>
        </div>
        <dl className="bg-primary text-primary-foreground rounded-overlay flex justify-between gap-4 p-4">
          <div>
            <dt className="text-label">Cần xử lý</dt>
            <dd className="text-heading tabular-nums">
              {`${String(pickup.length + delivery.length)} kiện`}
            </dd>
          </div>
          <div className="text-right">
            <dt className="text-label">COD cần thu</dt>
            <dd className="text-heading tabular-nums">{formatVnd(codToCollect)}</dd>
          </div>
        </dl>
        <SegmentedControl
          aria-label="Nhóm đơn"
          value={queue}
          onValueChange={onQueueChange}
          options={[
            { value: 'pickup', label: `Lấy (${String(pickup.length)})` },
            { value: 'delivery', label: `Giao (${String(delivery.length)})` },
            { value: 'done', label: `Xong (${String(inQueue('done').length)})` },
          ]}
        />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {visible.length === 0 ? (
          <EmptyState
            isInline
            icon={<Package aria-hidden="true" className="size-8" />}
            title="Không có kiện nào"
            description="Kiện hàng sẽ hiện ở đây khi tới bước này."
          />
        ) : (
          <ul className="space-y-3">
            {visible.map((shipment) => (
              <li key={shipment.id}>
                <ParcelCard shipment={shipment} href={hrefFor(shipment.id)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function ParcelCard({ shipment, href }: { shipment: ShipmentItem; href: string }) {
  const view = viewOf(shipment.shippingStatus);
  const recipient = shipment.recipientAddressSnapshot;

  return (
    <Link
      to={href}
      replace
      className={cn(
        'border-border bg-card rounded-surface hover:bg-muted block space-y-2 border p-3 transition-colors',
        FOCUS_RING_INSET,
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-label text-muted-foreground truncate font-mono">
          {shipment.trackingCode}
        </span>
        <Badge tone={view.tone}>{view.label}</Badge>
      </span>
      <span className="text-body text-foreground block font-semibold">{recipient.name}</span>
      <span className="text-label text-muted-foreground line-clamp-2">
        {recipient.fullAddressText}
      </span>
      <span className="flex items-center justify-between gap-2">
        <span className="text-label text-foreground font-semibold tabular-nums">
          {shipment.codAmountMinor > 0
            ? `COD ${formatVnd(shipment.codAmountMinor)}`
            : 'Không thu COD'}
        </span>
        <ChevronRight aria-hidden="true" className="text-muted-foreground size-4" />
      </span>
    </Link>
  );
}

interface ParcelDetailProps {
  shipment: ShipmentItem;
  backHref: string;
  actions: readonly RowActionItem[];
  onDeliveryFailed: (reason: string) => void;
}

function ParcelDetail({ shipment, backHref, actions, onDeliveryFailed }: ParcelDetailProps) {
  const [isReportingFailure, setIsReportingFailure] = useState(false);
  const view = viewOf(shipment.shippingStatus);
  const recipient = shipment.recipientAddressSnapshot;
  const attempts = shipment.deliveryAttempts ?? [];
  const pickupBlock = pickupBlockOf(shipment);
  const routeIndex = ROUTE_STATUSES.indexOf(shipment.shippingStatus);
  const isPending = actions.some((action) => action.disabled === true);

  return (
    <>
      <header className="border-border flex shrink-0 items-center gap-2 border-b px-3 pb-2">
        <Link
          to={backHref}
          replace
          aria-label="Về danh sách đơn"
          className={buttonVariants({ variant: 'ghost', isIcon: true })}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </Link>
        <h2 className="text-body text-foreground min-w-0 flex-1 truncate font-semibold">
          {shipment.trackingCode}
        </h2>
        <Badge tone={view.tone}>{view.label}</Badge>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {pickupBlock === null ? null : (
          <Alert tone="info">{`${pickupBlock}. Bưu tá chưa thao tác được.`}</Alert>
        )}

        {routeIndex === -1 ? null : (
          <div
            role="img"
            aria-label={`Bước ${String(routeIndex + 1)} trên ${String(ROUTE_STATUSES.length)}`}
            className="flex gap-1"
          >
            {ROUTE_STATUSES.map((status, index) => (
              <span
                key={status}
                className={cn(
                  'rounded-pill h-1 flex-1',
                  index <= routeIndex ? 'bg-primary' : 'bg-border-strong',
                )}
              />
            ))}
          </div>
        )}

        <Section icon={<Banknote aria-hidden="true" className="size-4" />} title="Tiền thu hộ">
          <p className="text-title text-foreground tabular-nums">
            {formatVnd(shipment.codAmountMinor)}
          </p>
          <p className="text-label text-muted-foreground">
            {shipment.codAmountMinor === 0
              ? 'Không thu tiền mặt khi giao.'
              : shipment.codStatus === 'COLLECTED'
                ? 'Đã thu tiền mặt.'
                : 'Thu tiền mặt khi giao.'}
          </p>
        </Section>

        <Section icon={<MapPin aria-hidden="true" className="size-4" />} title="Người nhận">
          <p className="text-body text-foreground font-semibold">{recipient.name}</p>
          <p className="text-label text-muted-foreground">{recipient.fullAddressText}</p>
          <div className="flex gap-2 pt-2">
            <a
              href={`tel:${recipient.phone}`}
              className={cn(buttonVariants({ variant: 'outline' }), 'flex-1')}
            >
              <Phone aria-hidden="true" className="size-4" />
              Gọi
            </a>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(recipient.fullAddressText)}`}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: 'outline' }), 'flex-1')}
            >
              <Navigation aria-hidden="true" className="size-4" />
              Chỉ đường
            </a>
          </div>
        </Section>

        <Section icon={<Store aria-hidden="true" className="size-4" />} title="Lấy hàng tại">
          <p className="text-body text-foreground font-semibold">{shipment.vendorName}</p>
          <p className="text-label text-muted-foreground">
            {`${shipment.subOrderCode} · ${new Intl.NumberFormat('vi-VN').format(shipment.weightGrams)} g`}
          </p>
        </Section>

        {attempts.length === 0 ? null : (
          <Section icon={<Truck aria-hidden="true" className="size-4" />} title="Lần giao hỏng">
            <Timeline
              entries={[...attempts].reverse().map((attempt) => ({
                id: String(attempt.attemptNo),
                title: `Lần ${String(attempt.attemptNo)}`,
                detail: attempt.reason,
                meta: new Date(attempt.occurredAt).toLocaleString('vi-VN'),
                tone: 'danger',
              }))}
            />
          </Section>
        )}
      </div>

      {actions.length === 0 ? null : (
        <footer className="border-border bg-card shrink-0 space-y-2 border-t p-3">
          {isReportingFailure ? (
            <>
              <p className="text-body text-foreground font-semibold">Vì sao không giao được?</p>
              {attempts.length + 1 >= MAX_DELIVERY_ATTEMPTS ? (
                <Alert tone="warning">
                  {`Đây là lần hỏng thứ ${String(attempts.length + 1)}. Kiện sẽ tự chuyển hoàn về HTX.`}
                </Alert>
              ) : null}
              {FAILURE_REASONS.map((reason) => (
                <Button
                  key={reason}
                  size="lg"
                  variant="outline"
                  isFullWidth
                  disabled={isPending}
                  onClick={() => {
                    onDeliveryFailed(reason);
                  }}
                >
                  {reason}
                </Button>
              ))}
              <Button
                variant="ghost"
                isFullWidth
                onClick={() => {
                  setIsReportingFailure(false);
                }}
              >
                Quay lại
              </Button>
            </>
          ) : (
            actions.map((action, index) => (
              <Button
                key={action.key}
                size="lg"
                variant={index === 0 ? 'primary' : 'outline'}
                isFullWidth
                disabled={action.disabled}
                onClick={() => {
                  if (action.key === 'delivery-failed') setIsReportingFailure(true);
                  else action.onClick?.();
                }}
              >
                <action.icon aria-hidden="true" className="size-4" />
                {PHONE_ACTION_LABELS[action.key] ?? action.label}
              </Button>
            ))
          )}
        </footer>
      )}
    </>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-border bg-card rounded-surface space-y-1 border p-3">
      <h3 className="text-label text-muted-foreground flex items-center gap-1.5">
        {icon}
        {title}
      </h3>
      {children}
    </section>
  );
}
