import { Bell, Gift, Truck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useUserNotifications } from '@/features/profile/api';
import type { UserNotificationItem } from '@/features/profile/types';
import { cn } from '@/lib/utils';

type NotificationCategory = 'ALL' | 'ORDER' | 'PROMOTION' | 'SYSTEM';

export function ProfileNotificationsPage() {
  const { t } = useTranslation('profile');
  const [activeTab, setActiveTab] = useState<NotificationCategory>('ALL');

  const { data: notifications = [], isLoading } = useUserNotifications(activeTab);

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
      <div className="pb-3">
        <h1 className="text-heading text-foreground font-bold">{t('notifications.title')}</h1>
      </div>
      <div className="border-border border-b" />

      {/* 2. Tabs */}
      <div className="border-border flex border-b">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
            }}
            className={cn(
              'text-body mr-8 border-b-2 py-3 font-medium transition-colors',
              activeTab === tab.key
                ? 'border-primary text-primary'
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
          <div className="rounded-pill border-primary size-8 animate-spin border-2 border-t-transparent" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="text-body text-muted-foreground py-16 text-center">
          {t('notifications.noNotifications')}
        </div>
      ) : (
        <div className="divide-border divide-y">
          {notifications.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-4 py-5 transition-colors sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-4">
                <div className="rounded-pill bg-muted mt-0.5 flex size-11 shrink-0 items-center justify-center">
                  {getCategoryIcon(item.category)}
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-body text-foreground font-medium">{item.title}</h3>
                    {!item.isRead && <span className="rounded-pill bg-primary size-2 shrink-0" />}
                  </div>
                  <p className="text-label text-muted-foreground leading-relaxed">{item.content}</p>
                  <p className="text-caption text-foreground-disabled">{item.createdAt}</p>
                </div>
              </div>

              <div className="pl-15 shrink-0 sm:pl-0">
                <Link
                  to={item.actionLink}
                  className="rounded-inner border-border text-label text-foreground-secondary hover:bg-muted inline-block border bg-white px-4 py-1.5 font-normal transition-colors"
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
