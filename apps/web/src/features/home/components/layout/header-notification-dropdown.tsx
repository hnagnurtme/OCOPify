import { Bell, CheckCheck, Package, Store, Tag } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useUnreadNotificationCount,
  useUserNotifications,
  type UserNotificationItem,
} from '@/features/profile';
import { cn } from '@/lib/utils';

export function HeaderNotificationDropdown() {
  const { t } = useTranslation('home');
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: unreadData } = useUnreadNotificationCount();
  const { data: rawNotifications, isLoading } = useUserNotifications('ALL');
  const notifications = rawNotifications ?? [];
  const markReadMutation = useMarkNotificationRead();
  const markAllReadMutation = useMarkAllNotificationsRead();

  const unreadCount =
    unreadData?.unreadCount ?? notifications.filter((item) => !item.isRead).length;

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleBellClick = () => {
    if (!isAuthenticated) {
      void navigate('/login');
      return;
    }
    setIsOpen((prev) => !prev);
  };

  const handleItemClick = (item: UserNotificationItem) => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
    setIsOpen(false);
    void navigate(item.actionLink);
  };

  const handleMarkAllRead = () => {
    if (unreadCount === 0 || markAllReadMutation.isPending) return;
    markAllReadMutation.mutate(undefined);
  };

  const renderCategoryIcon = (category: UserNotificationItem['category']) => {
    switch (category) {
      case 'ORDER':
        return (
          <div className="rounded-pill bg-primary-subtle text-primary flex size-9 shrink-0 items-center justify-center">
            <Package className="size-4" />
          </div>
        );
      case 'PROMOTION':
        return (
          <div className="rounded-pill bg-warning-light text-warning flex size-9 shrink-0 items-center justify-center">
            <Tag className="size-4" />
          </div>
        );
      case 'SYSTEM':
        return (
          <div className="rounded-pill bg-info-light text-info flex size-9 shrink-0 items-center justify-center">
            <Store className="size-4" />
          </div>
        );
    }
  };

  const recentItems = notifications.slice(0, 6);

  return (
    // Below `sm` the panel spans the header, not the bell: the buttons after the bell
    // would otherwise push its left edge off the screen.
    <div ref={containerRef} className="sm:relative">
      <button
        type="button"
        data-testid="header-notification-bell"
        onClick={handleBellClick}
        className="text-foreground rounded-overlay hover:bg-muted relative flex size-9 shrink-0 cursor-pointer items-center justify-center transition-colors xl:size-10"
        title={t('header.notifications', { defaultValue: 'Thông báo' })}
        aria-label={t('header.notifications', { defaultValue: 'Thông báo' })}
      >
        <Bell className="size-4.5 xl:size-5" />
        {isAuthenticated && unreadCount > 0 ? (
          <span
            data-testid="header-notification-badge"
            className="bg-destructive rounded-pill xl:text-caption text-destructive-foreground absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center px-1 text-[10px] font-bold"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {isOpen && isAuthenticated && (
        <div
          data-testid="header-notification-dropdown"
          className="border-border rounded-overlay shadow-floating bg-card absolute inset-x-4 top-full z-50 mt-2 overflow-hidden border sm:left-auto sm:right-0 sm:w-96"
        >
          {/* Header */}
          <div className="border-border flex items-center justify-between border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-body text-foreground font-bold">
                {t('header.notificationsTitle', { defaultValue: 'Thông báo' })}
              </span>
              {unreadCount > 0 ? (
                <span className="rounded-pill bg-destructive-light text-caption text-destructive px-2 py-0.5 font-bold">
                  {unreadCount} mới
                </span>
              ) : null}
            </div>

            {unreadCount > 0 ? (
              <button
                type="button"
                data-testid="header-mark-all-read-btn"
                onClick={handleMarkAllRead}
                disabled={markAllReadMutation.isPending}
                className="text-caption text-primary hover:text-primary-hover flex cursor-pointer items-center gap-1 font-semibold transition-colors disabled:opacity-50"
              >
                <CheckCheck className="size-3.5" />
                <span>{t('header.markAllAsRead', { defaultValue: 'Đánh dấu đã đọc tất cả' })}</span>
              </button>
            ) : null}
          </div>

          {/* List */}
          <div className="divide-border/60 max-h-96 divide-y overflow-y-auto">
            {isLoading ? (
              <div className="space-y-2 p-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="bg-muted/40 rounded-surface h-16 animate-pulse" />
                ))}
              </div>
            ) : recentItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
                <Bell className="text-muted-foreground mb-2 size-7 opacity-40" />
                <p className="text-label text-foreground font-semibold">
                  {t('header.noNotifications', { defaultValue: 'Chưa có thông báo nào' })}
                </p>
                <p className="text-caption text-muted-foreground mt-0.5">
                  {t('header.noNotificationsSub', {
                    defaultValue: 'Thông báo đơn hàng và ưu đãi sẽ xuất hiện tại đây.',
                  })}
                </p>
              </div>
            ) : (
              recentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`header-notification-item-${item.id}`}
                  onClick={() => {
                    handleItemClick(item);
                  }}
                  className={cn(
                    'hover:bg-muted/50 flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors',
                    !item.isRead ? 'bg-primary-subtle/40' : 'bg-card',
                  )}
                >
                  {renderCategoryIcon(item.category)}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={cn(
                          'text-label line-clamp-1',
                          !item.isRead
                            ? 'text-foreground font-bold'
                            : 'text-foreground-secondary font-medium',
                        )}
                      >
                        {item.title}
                      </p>
                      {!item.isRead ? (
                        <span
                          data-testid={`header-notification-unread-dot-${item.id}`}
                          className="bg-destructive rounded-pill mt-1.5 size-2 shrink-0"
                        />
                      ) : null}
                    </div>

                    <p className="text-caption text-muted-foreground mt-0.5 line-clamp-2">
                      {item.content}
                    </p>
                    <span className="text-caption text-muted-foreground/80 mt-1 block">
                      {item.createdAt}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="border-border bg-muted/20 border-t px-4 py-2.5 text-center">
            <Link
              to="/profile/notifications"
              data-testid="header-view-all-notifications-link"
              onClick={() => {
                setIsOpen(false);
              }}
              className="text-label text-primary hover:text-primary-hover inline-block font-bold transition-colors"
            >
              {t('header.viewAllNotifications', { defaultValue: 'Xem tất cả thông báo' })}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
