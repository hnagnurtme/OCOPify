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
        <h1 className="text-heading text-foreground font-bold">{t('addresses.title')}</h1>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="rounded-control bg-primary text-body text-primary-foreground hover:bg-primary-hover inline-flex items-center gap-1.5 px-4 py-2 font-medium transition-colors"
        >
          <Plus className="size-4" />
          <span>{t('addresses.addNewAddress')}</span>
        </button>
      </div>
      <div className="border-border mb-2 border-b" />

      {/* 2. Address List */}
      {addresses.length === 0 ? (
        <div className="text-body text-muted-foreground py-12 text-center">
          Bạn chưa lưu địa chỉ nhận hàng nào.
        </div>
      ) : (
        <div className="divide-border divide-y">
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
                    <span className="text-body text-foreground font-bold">
                      {addr.recipientName}
                    </span>
                    <span className="text-body text-foreground-disabled">|</span>
                    <span className="text-body text-muted-foreground">{addr.recipientPhone}</span>
                  </div>

                  <p className="text-body text-muted-foreground">{addr.streetAddress}</p>
                  <p className="text-body text-muted-foreground">
                    {addr.wardName ? `${addr.wardName}, ` : ''}
                    {addr.provinceName}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {addr.isDefault && (
                      <span className="border-primary text-label text-primary rounded border px-2 py-0.5 font-medium">
                        {t('addresses.defaultBadge')}
                      </span>
                    )}
                    <span className="border-border-strong text-label text-muted-foreground rounded border px-2 py-0.5">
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
                      className="rounded-control bg-primary text-label text-primary-foreground hover:bg-primary-hover px-4 py-1.5 font-medium transition-colors"
                    >
                      {t('addresses.edit')}
                    </button>
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => {
                          handleDelete(addr.id, addr.isDefault);
                        }}
                        className="rounded-control border-border text-label text-muted-foreground hover:border-destructive-border hover:bg-destructive-light hover:text-destructive border px-3 py-1.5 font-medium transition-colors"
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
                      'rounded-control text-label border px-4 py-1.5 font-medium transition-colors',
                      addr.isDefault
                        ? 'border-border bg-muted text-foreground-disabled cursor-not-allowed'
                        : 'border-border-strong text-foreground-secondary hover:bg-muted',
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
