import { Bell, CheckCheck, Gift, Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useUserNotifications,
} from '@/features/profile/api';
import type { UserNotificationItem } from '@/features/profile/types';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

type NotificationCategory = 'ALL' | 'ORDER' | 'PROMOTION' | 'SYSTEM';

export function ProfileNotificationsPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const validTabs: NotificationCategory[] = ['ALL', 'ORDER', 'PROMOTION', 'SYSTEM'];
  const tabParam = searchParams.get('tab') as NotificationCategory | null;
  const activeTab: NotificationCategory =
    tabParam && validTabs.includes(tabParam) ? tabParam : 'ALL';

  const handleTabChange = (tab: NotificationCategory) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'ALL') {
          next.delete('tab');
        } else {
          next.set('tab', tab);
        }
        return next;
      },
      { replace: true },
    );
  };

  const { data: notifications = [], isLoading } = useUserNotifications(activeTab);
  const markReadMutation = useMarkNotificationRead();
  const markAllReadMutation = useMarkAllNotificationsRead();

  const unreadInCurrentTab = notifications.filter((item) => !item.isRead).length;

  const handleMarkAllRead = () => {
    if (markAllReadMutation.isPending) return;
    markAllReadMutation.mutate(undefined, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message:
            t('notifications.markAllSuccess', {
              defaultValue: 'Đã đánh dấu tất cả thông báo là đã đọc',
            }) || 'Đã đánh dấu tất cả thông báo là đã đọc',
        });
      },
    });
  };

  const handleNotificationActionClick = (item: UserNotificationItem) => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
  };

  const tabs: { key: NotificationCategory; label: string }[] = [
    { key: 'ALL', label: t('notifications.tabs.all') },
    { key: 'ORDER', label: t('notifications.tabs.order') },
    { key: 'PROMOTION', label: t('notifications.tabs.promotion') },
    { key: 'SYSTEM', label: t('notifications.tabs.system') },
  ];

  const getCategoryIcon = (category: UserNotificationItem['category']) => {
    switch (category) {
      case 'ORDER':
        return <Truck className="text-info size-5" />;
      case 'PROMOTION':
        return <Gift className="text-primary size-5" />;
      case 'SYSTEM':
      default:
        return <Bell className="text-info size-5" />;
    }
  };

  const getActionLabel = (actionType: UserNotificationItem['actionType']) => {
    switch (actionType) {
      case 'VIEW_ORDER':
        return t('notifications.viewDetail');
      case 'USE_VOUCHER':
        return t('notifications.useNow');
      case 'EXPLORE_VENDOR':
      default:
        return t('notifications.explore');
    }
  };

  return (
    <div>
      {/* 1. Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <h1 className="text-foreground text-xl font-bold">{t('notifications.title')}</h1>

        {unreadInCurrentTab > 0 ? (
          <button
            type="button"
            data-testid="profile-mark-all-read-btn"
            onClick={handleMarkAllRead}
            disabled={markAllReadMutation.isPending}
            className="text-label text-primary hover:text-primary-hover flex cursor-pointer items-center gap-1.5 font-semibold transition-colors disabled:opacity-50"
          >
            <CheckCheck className="size-4" />
            <span>
              {t('notifications.markAllAsRead', {
                defaultValue: 'Đánh dấu đã đọc tất cả',
              })}
            </span>
          </button>
        ) : null}
      </div>
      <div className="border-border/40 border-b" />

      {/* 2. Tabs */}
      <div className="border-border/60 flex border-b">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              handleTabChange(tab.key);
            }}
            className={cn(
              'text-body mr-8 border-b-2 py-3 font-medium transition-colors',
              activeTab === tab.key
                ? 'border-primary text-primary font-semibold'
                : 'text-muted-foreground hover:text-foreground border-transparent',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3. Notification List */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="border-primary h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="text-muted-foreground py-16 text-center text-sm">
          {t('notifications.noNotifications')}
        </div>
      ) : (
        <div className="divide-border/20 divide-y">
          {notifications.map((item) => (
            <div
              key={item.id}
              data-testid={`profile-notification-item-${item.id}`}
              className={cn(
                'rounded-surface flex flex-col justify-between gap-4 px-3 py-5 transition-colors sm:flex-row sm:items-center',
                !item.isRead ? 'bg-primary-subtle/30' : 'bg-transparent',
              )}
            >
              <div className="flex items-start gap-4">
                <div className="bg-muted/30 mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
                  {getCategoryIcon(item.category)}
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3
                      className={cn(
                        'text-sm',
                        !item.isRead
                          ? 'text-foreground font-bold'
                          : 'text-foreground-secondary font-medium',
                      )}
                    >
                      {item.title}
                    </h3>
                    {!item.isRead && (
                      <span
                        data-testid={`profile-notification-unread-dot-${item.id}`}
                        className="bg-destructive h-2 w-2 shrink-0 rounded-full"
                      />
                    )}
                  </div>
                  <p className="text-muted-foreground text-xs leading-relaxed">{item.content}</p>
                  <p className="text-muted-foreground/60 text-caption">{item.createdAt}</p>
                </div>
              </div>

              <div className="pl-15 shrink-0 sm:pl-0">
                <Link
                  to={item.actionLink}
                  onClick={() => {
                    handleNotificationActionClick(item);
                  }}
                  className="border-border text-foreground-secondary hover:bg-muted/30 hover:text-foreground inline-block rounded-lg border bg-white px-4 py-1.5 text-xs font-medium transition-colors"
                >
                  {getActionLabel(item.actionType)}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
