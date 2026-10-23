import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useDeleteUserAddress,
  useSetDefaultUserAddress,
  useUserAddresses,
  type UserAddressResponse,
} from '@/features/cart';
import { ProfileAddressModal } from '@/features/profile/components';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

export function ProfileAddressesPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const { data: addresses = [], isLoading } = useUserAddresses();
  const setDefaultMutation = useSetDefaultUserAddress();
  const deleteMutation = useDeleteUserAddress();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [addressToEdit, setAddressToEdit] = useState<UserAddressResponse | null>(null);

  const handleOpenAdd = () => {
    setAddressToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (addr: UserAddressResponse) => {
    setAddressToEdit(addr);
    setIsModalOpen(true);
  };

  const handleSetDefault = (id: string) => {
    setDefaultMutation.mutate(id, {
      onSuccess: () => {
        showToast({ type: 'success', message: 'Đã thiết lập địa chỉ mặc định' });
      },
      onError: (err) => {
        showToast({ type: 'error', message: err.message || 'Không thể đặt mặc định' });
      },
    });
  };

  const handleDelete = (id: string, isDefault: boolean) => {
    if (isDefault) {
      showToast({ type: 'error', message: 'Không thể xóa địa chỉ mặc định' });
      return;
    }

    if (window.confirm('Bạn có chắc chắn muốn xóa địa chỉ này không?')) {
      deleteMutation.mutate(id, {
        onSuccess: () => {
          showToast({ type: 'success', message: t('addresses.deleteSuccess') });
        },
        onError: (err) => {
          showToast({ type: 'error', message: err.message || 'Lỗi khi xóa địa chỉ' });
        },
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="border-primary rounded-pill size-8 animate-spin border-2 border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      {/* 1. Header */}
      <div className="flex items-center justify-between pb-3">
        <h1 className="text-foreground text-lg font-bold">{t('addresses.title')}</h1>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="rounded-control bg-primary text-body text-primary-foreground hover:bg-primary-hover inline-flex items-center gap-1.5 px-4 py-2 font-medium transition-colors"
        >
          <Plus className="size-4" />
          <span>{t('addresses.addNewAddress')}</span>
        </button>
      </div>
      <div className="border-border/40 mb-2 border-b" />

      {/* 2. Address List */}
      {addresses.length === 0 ? (
        <div className="text-muted-foreground py-12 text-center text-sm">
          Bạn chưa lưu địa chỉ nhận hàng nào.
        </div>
      ) : (
        <div className="divide-border/20 divide-y">
          {addresses.map((addr) => {
            const typeLabel =
              addr.addressType === 'OFFICE' ? t('addresses.officeBadge') : t('addresses.homeBadge');

            return (
              <div
                key={addr.id}
                className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-start"
              >
                {/* Left Details */}
                <div className="flex-1 space-y-1 pr-4">
                  <div className="flex items-center gap-2">
                    <span className="text-foreground text-sm font-bold">{addr.recipientName}</span>
                    <span className="text-muted-foreground/40 text-sm">|</span>
                    <span className="text-muted-foreground text-sm">{addr.recipientPhone}</span>
                  </div>

                  <p className="text-foreground-secondary text-sm">{addr.streetAddress}</p>
                  <p className="text-muted-foreground text-sm">
                    {addr.wardName ? `${addr.wardName}, ` : ''}
                    {addr.provinceName}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {addr.isDefault && (
                      <span className="border-primary/40 bg-primary-light text-primary rounded-md border px-2 py-0.5 text-xs font-medium">
                        {t('addresses.defaultBadge')}
                      </span>
                    )}
                    <span className="border-border/80 text-muted-foreground rounded-md border px-2.5 py-0.5 text-xs">
                      {typeLabel}
                    </span>
                  </div>
                </div>

                {/* Right Actions */}
                <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleOpenEdit(addr);
                      }}
                      className="bg-primary hover:bg-primary-hover rounded-lg px-4 py-1.5 text-xs font-medium text-white transition-colors"
                      style={{ backgroundColor: '#1E4D2B' }}
                    >
                      {t('addresses.edit')}
                    </button>
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => {
                          handleDelete(addr.id, addr.isDefault);
                        }}
                        className="border-border text-foreground-secondary hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
                      >
                        {t('addresses.delete')}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={addr.isDefault || setDefaultMutation.isPending}
                    onClick={() => {
                      handleSetDefault(addr.id);
                    }}
                    className={cn(
                      'rounded-lg border px-4 py-1.5 text-xs font-medium transition-colors',
                      addr.isDefault
                        ? 'border-border/60 bg-muted/30 text-muted-foreground cursor-not-allowed'
                        : 'border-border text-foreground-secondary hover:bg-muted/30 hover:text-foreground',
                    )}
                  >
                    {t('addresses.setDefault')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <ProfileAddressModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
        }}
        addressToEdit={addressToEdit}
      />
    </div>
  );
}
