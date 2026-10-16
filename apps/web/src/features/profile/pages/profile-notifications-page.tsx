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
        return <Truck className="h-5 w-5 text-blue-600" />;
      case 'PROMOTION':
        return <Gift className="h-5 w-5 text-emerald-600" />;
      case 'SYSTEM':
      default:
        return <Bell className="h-5 w-5 text-indigo-600" />;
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
        <h1 className="text-xl font-bold text-gray-900">{t('notifications.title')}</h1>
      </div>
      <div className="border-b border-gray-100" />

      {/* 2. Tabs */}
      <div className="flex border-b border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
            }}
            className={cn(
              'mr-8 border-b-2 py-3 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'border-[#1E4D2B] text-[#1E4D2B]'
                : 'border-transparent text-gray-600 hover:text-gray-900',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3. Notification List */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1E4D2B] border-t-transparent" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="py-16 text-center text-sm text-gray-500">
          {t('notifications.noNotifications')}
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {notifications.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-4 py-5 transition-colors sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-4">
                <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100">
                  {getCategoryIcon(item.category)}
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-medium text-gray-900">{item.title}</h3>
                    {!item.isRead && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[#1E4D2B]" />
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-gray-500">{item.content}</p>
                  <p className="text-[11px] text-gray-400">{item.createdAt}</p>
                </div>
              </div>

              <div className="pl-15 shrink-0 sm:pl-0">
                <Link
                  to={item.actionLink}
                  className="inline-block rounded-sm border border-gray-200 bg-white px-4 py-1.5 text-xs font-normal text-gray-700 transition-colors hover:bg-gray-50"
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
