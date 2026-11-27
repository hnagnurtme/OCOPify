import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  FileCheck,
  Lightbulb,
  Star,
  Store,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { AiCard } from '@/features/ai-assistant/types';

function formatVnd(amountMinor: unknown): string {
  if (amountMinor === undefined || amountMinor === null) return '';
  const num = typeof amountMinor === 'string' ? parseFloat(amountMinor) : Number(amountMinor);
  if (Number.isNaN(num) || num <= 0) return '';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(num);
}

function formatMetricValue(val: unknown): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return val.toString();
  return '';
}

interface EntityCardProps {
  card: AiCard;
}

export function EntityCard({ card }: EntityCardProps) {
  const { t } = useTranslation('aiAssistant');
  const data = card.data;

  if (card.type === 'PRODUCT_CARD') {
    const title =
      card.title || (typeof data['title'] === 'string' ? data['title'] : 'Sản phẩm OCOP');
    const stars = Number(data['starRating'] ?? data['star_rating'] ?? data['ocopStarRating'] ?? 0);
    const rawPrice = data['priceMinor'] ?? data['price_minor'];
    const price =
      rawPrice !== undefined && rawPrice !== null
        ? formatVnd(rawPrice)
        : typeof data['price'] === 'string'
          ? data['price']
          : '';
    const vendor = typeof data['vendorName'] === 'string' ? data['vendorName'] : undefined;
    const province = typeof data['province'] === 'string' ? data['province'] : undefined;
    const slug = typeof data['slug'] === 'string' ? data['slug'] : undefined;
    const thumbnailUrl =
      typeof data['thumbnailUrl'] === 'string'
        ? data['thumbnailUrl']
        : typeof data['thumbnail_url'] === 'string'
          ? data['thumbnail_url']
          : undefined;

    const cardContent = (
      <div className="flex gap-3">
        <div className="bg-muted border-border/60 relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border">
          {thumbnailUrl ? (
            <img
              src={thumbnailUrl}
              alt={title}
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
            />
          ) : (
            <div className="bg-primary-subtle text-primary flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-bold">
              <Store className="size-4" aria-hidden="true" />
              <span className="text-[10px]">OCOP</span>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-1.5">
              <h4 className="text-label text-foreground group-hover:text-primary line-clamp-1 font-semibold transition-colors">
                {title}
              </h4>
              {stars > 0 ? (
                <div className="rounded-pill bg-ocop-star-light text-ocop-star-foreground flex shrink-0 items-center gap-0.5 px-1.5 py-0.5">
                  <Star className="fill-ocop-star text-ocop-star size-3" aria-hidden="true" />
                  <span className="text-[11px] font-bold">{stars}★</span>
                </div>
              ) : null}
            </div>

            {vendor || province ? (
              <div className="text-caption text-muted-foreground mt-0.5 flex items-center gap-1">
                <Store className="size-3 shrink-0" />
                <span className="line-clamp-1">
                  {[vendor, province].filter(Boolean).join(' • ')}
                </span>
              </div>
            ) : null}
          </div>

          <div className="mt-1 flex items-center justify-between gap-2">
            {price ? <span className="text-label text-primary font-bold">{price}</span> : <span />}
            {slug ? (
              <span className="text-caption text-primary flex items-center gap-0.5 font-medium group-hover:underline">
                <span>{t('viewProduct')}</span>
                <ChevronRight className="size-3" />
              </span>
            ) : null}
          </div>
        </div>
      </div>
    );

    if (slug) {
      return (
        <Link
          to={`/products/${slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="border-border bg-card hover:border-primary/50 hover:shadow-xs rounded-inner group block border p-2.5 text-left transition-all"
        >
          {cardContent}
        </Link>
      );
    }

    return (
      <div className="border-border bg-card rounded-inner border p-2.5 text-left">
        {cardContent}
      </div>
    );
  }

  if (card.type === 'KPI_CARD') {
    const periodRevenueLabel =
      typeof data['periodRevenueLabel'] === 'string'
        ? data['periodRevenueLabel']
        : 'Doanh thu hôm nay';
    const periodRevenue = data['periodRevenue'] ?? data['todayRevenue'];
    const periodOrdersLabel =
      typeof data['periodOrdersLabel'] === 'string' ? data['periodOrdersLabel'] : 'Số đơn hôm nay';
    const periodOrders = data['periodOrders'] ?? data['todayOrders'];

    const secondaryRevenueLabel =
      typeof data['secondaryRevenueLabel'] === 'string'
        ? data['secondaryRevenueLabel']
        : 'Doanh thu 7 ngày';
    const secondaryRevenue = data['secondaryRevenue'] ?? data['sevenDaysRevenue'];

    const periodGmvLabel =
      typeof data['periodGmvLabel'] === 'string' ? data['periodGmvLabel'] : 'Tổng GMV sàn';
    const periodGmv = data['periodGmv'] ?? data['todayGmv'];

    const cancellationRate = data['cancellationRate'];
    const escrowHolding = data['escrowHolding'];
    const pendingKycCount = data['pendingKycCount'];
    const slaRisksCount = data['slaRisksCount'];

    const hasMultiMetrics =
      periodRevenue !== undefined ||
      periodGmv !== undefined ||
      secondaryRevenue !== undefined ||
      cancellationRate !== undefined;

    if (hasMultiMetrics) {
      return (
        <div className="border-border bg-card rounded-inner shadow-2xs flex flex-col gap-2 border p-3.5">
          <div className="border-border/50 flex items-center justify-between border-b pb-2">
            <span className="text-caption text-foreground font-semibold uppercase tracking-wide">
              {card.title}
            </span>
            <span className="rounded-pill bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-bold">
              Chỉ số thực tế
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {periodRevenue !== undefined && (
              <div className="bg-muted/40 rounded-lg p-2">
                <span className="text-muted-foreground block text-[11px]">
                  {periodRevenueLabel}
                </span>
                <span className="text-primary text-sm font-bold">
                  {formatMetricValue(periodRevenue)}
                </span>
              </div>
            )}
            {periodOrders !== undefined && (
              <div className="bg-muted/40 rounded-lg p-2">
                <span className="text-muted-foreground block text-[11px]">{periodOrdersLabel}</span>
                <span className="text-foreground text-sm font-bold">
                  {formatMetricValue(periodOrders)} đơn
                </span>
              </div>
            )}
            {secondaryRevenue !== undefined && (
              <div className="bg-muted/40 rounded-lg p-2">
                <span className="text-muted-foreground block text-[11px]">
                  {secondaryRevenueLabel}
                </span>
                <span className="text-foreground text-sm font-bold">
                  {formatMetricValue(secondaryRevenue)}
                </span>
              </div>
            )}
            {cancellationRate !== undefined && (
              <div className="bg-muted/40 rounded-lg p-2">
                <span className="text-muted-foreground block text-[11px]">Tỷ lệ hủy đơn</span>
                <span className="text-foreground text-sm font-bold">
                  {formatMetricValue(cancellationRate)}
                </span>
              </div>
            )}
            {periodGmv !== undefined && (
              <div className="bg-muted/40 rounded-lg p-2">
                <span className="text-muted-foreground block text-[11px]">{periodGmvLabel}</span>
                <span className="text-primary text-sm font-bold">
                  {formatMetricValue(periodGmv)}
                </span>
              </div>
            )}
            {escrowHolding !== undefined && (
              <div className="bg-muted/40 rounded-lg p-2">
                <span className="text-muted-foreground block text-[11px]">Quỹ Escrow tạm giữ</span>
                <span className="text-foreground text-sm font-bold">
                  {formatMetricValue(escrowHolding)}
                </span>
              </div>
            )}
            {pendingKycCount !== undefined && (
              <div className="bg-muted/40 rounded-lg p-2">
                <span className="text-muted-foreground block text-[11px]">Hồ sơ chờ duyệt</span>
                <span className="text-warning text-sm font-bold">
                  {formatMetricValue(pendingKycCount)} hồ sơ
                </span>
              </div>
            )}
            {slaRisksCount !== undefined && (
              <div className="bg-muted/40 rounded-lg p-2">
                <span className="text-muted-foreground block text-[11px]">Nguy cơ vi phạm SLA</span>
                <span className="text-destructive text-sm font-bold">
                  {formatMetricValue(slaRisksCount)} shop
                </span>
              </div>
            )}
          </div>
        </div>
      );
    }

    const rawVal = data['value'];
    const value = typeof rawVal === 'string' || typeof rawVal === 'number' ? String(rawVal) : '';
    const trend = typeof data['trend'] === 'string' ? data['trend'] : undefined;
    const note = typeof data['note'] === 'string' ? data['note'] : undefined;

    return (
      <div className="border-border bg-card rounded-inner flex flex-col gap-1 border p-3">
        <span className="text-caption text-muted-foreground">{card.title}</span>
        <div className="flex items-baseline gap-2">
          <span className="text-heading text-foreground font-bold">{value}</span>
          {trend === 'up' ? (
            <span className="bg-primary/10 text-primary rounded-pill flex items-center gap-0.5 px-1.5 py-0.5">
              <ArrowUpRight className="size-3" />
              <span className="text-caption font-medium">Tăng</span>
            </span>
          ) : trend === 'down' ? (
            <span className="bg-destructive/10 text-destructive rounded-pill flex items-center gap-0.5 px-1.5 py-0.5">
              <ArrowDownRight className="size-3" />
              <span className="text-caption font-medium">Giảm</span>
            </span>
          ) : null}
        </div>
        {note ? <p className="text-caption text-muted-foreground">{note}</p> : null}
      </div>
    );
  }

  if (card.type === 'APPLICATION_CARD') {
    const name =
      card.title ||
      (typeof data['businessName'] === 'string' ? data['businessName'] : 'Hồ sơ chủ thể OCOP');
    const rawLevel = data['ocopLevel'] ?? data['ocop_level'];
    const levelStr =
      typeof rawLevel === 'string' || typeof rawLevel === 'number' ? String(rawLevel) : undefined;
    const status = typeof data['status'] === 'string' ? data['status'] : 'PENDING';
    const id = typeof data['id'] === 'string' ? data['id'] : undefined;

    return (
      <div className="border-border bg-card rounded-inner flex flex-col gap-2 border p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <FileCheck className="text-primary size-4 shrink-0" />
              <h4 className="text-label text-foreground line-clamp-1 font-semibold">{name}</h4>
            </div>
            {levelStr ? (
              <p className="text-caption text-muted-foreground mt-0.5">
                Cấp độ OCOP đề xuất: {levelStr} sao
              </p>
            ) : null}
          </div>
          <span className="border-border bg-muted text-caption text-muted-foreground rounded-pill border px-2 py-0.5 font-medium">
            {status}
          </span>
        </div>

        {id ? (
          <div className="flex justify-end">
            <Link
              to={`/admin/vendor-applications/${id}`}
              className="text-caption text-primary hover:text-primary/80 flex items-center gap-0.5 font-medium"
            >
              <span>{t('viewApplication')}</span>
              <ChevronRight className="size-3" />
            </Link>
          </div>
        ) : null}
      </div>
    );
  }

  // INSIGHT_CARD
  const summary = typeof data['summary'] === 'string' ? data['summary'] : '';
  const action = typeof data['action'] === 'string' ? data['action'] : undefined;

  return (
    <div className="border-border bg-card rounded-inner flex flex-col gap-1.5 border p-3">
      <div className="flex items-center gap-1.5">
        <Lightbulb className="text-primary size-4 shrink-0" />
        <h4 className="text-label text-foreground font-semibold">{card.title}</h4>
      </div>
      {summary ? <p className="text-caption text-muted-foreground">{summary}</p> : null}
      {action ? <span className="text-caption text-primary font-medium">{action}</span> : null}
    </div>
  );
}
