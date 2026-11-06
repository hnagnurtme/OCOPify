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
import { Badge, Button, useToast } from '@/shared/ui';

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
    <div className="bg-card rounded-surface border-border/60 shadow-xs border p-6 sm:p-8">
      {/* 1. Header */}
      <div className="flex items-center justify-between pb-4">
        <div>
          <h1 className="text-foreground text-heading font-semibold">{t('addresses.title')}</h1>
          <p className="text-muted-foreground text-body mt-0.5">
            Quản lý địa chỉ giao nhận hàng của bạn
          </p>
        </div>
        <Button onClick={handleOpenAdd}>
          <Plus className="size-4" />
          <span>{t('addresses.addNewAddress')}</span>
        </Button>
      </div>
      <div className="border-border/40 mb-4 border-b" />

      {/* 2. Address List */}
      {addresses.length === 0 ? (
        <div className="text-muted-foreground text-body py-12 text-center">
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
                    <span className="text-foreground text-body font-semibold">
                      {addr.recipientName}
                    </span>
                    <span className="text-muted-foreground/40 text-body">|</span>
                    <span className="text-muted-foreground text-body">{addr.recipientPhone}</span>
                  </div>

                  <p className="text-foreground-secondary text-body">{addr.streetAddress}</p>
                  <p className="text-muted-foreground text-body">
                    {addr.wardName ? `${addr.wardName}, ` : ''}
                    {addr.provinceName}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {addr.isDefault && (
                      <Badge tone="primary" className="font-medium">
                        {t('addresses.defaultBadge')}
                      </Badge>
                    )}
                    <Badge tone="neutral" className="font-medium">
                      {typeLabel}
                    </Badge>
                  </div>
                </div>

                {/* Right Actions */}
                <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        handleOpenEdit(addr);
                      }}
                    >
                      {t('addresses.edit')}
                    </Button>
                    {!addr.isDefault && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          handleDelete(addr.id, addr.isDefault);
                        }}
                      >
                        {t('addresses.delete')}
                      </Button>
                    )}
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={addr.isDefault || setDefaultMutation.isPending}
                    onClick={() => {
                      handleSetDefault(addr.id);
                    }}
                  >
                    {t('addresses.setDefault')}
                  </Button>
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
