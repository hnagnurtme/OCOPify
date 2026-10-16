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
        <div className="border-primary h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      {/* 1. Header */}
      <div className="flex items-center justify-between pb-3">
        <h1 className="text-lg font-bold text-gray-900">{t('addresses.title')}</h1>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#1E4D2B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534]"
        >
          <Plus className="h-4 w-4" />
          <span>{t('addresses.addNewAddress')}</span>
        </button>
      </div>
      <div className="mb-2 border-b border-gray-100" />

      {/* 2. Address List */}
      {addresses.length === 0 ? (
        <div className="py-12 text-center text-sm text-gray-500">
          Bạn chưa lưu địa chỉ nhận hàng nào.
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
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
                    <span className="text-sm font-bold text-gray-900">{addr.recipientName}</span>
                    <span className="text-sm text-gray-400">|</span>
                    <span className="text-sm text-gray-500">{addr.recipientPhone}</span>
                  </div>

                  <p className="text-sm text-gray-600">{addr.streetAddress}</p>
                  <p className="text-sm text-gray-600">
                    {addr.wardName ? `${addr.wardName}, ` : ''}
                    {addr.provinceName}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {addr.isDefault && (
                      <span className="rounded border border-[#1E4D2B] px-2 py-0.5 text-xs font-medium text-[#1E4D2B]">
                        {t('addresses.defaultBadge')}
                      </span>
                    )}
                    <span className="rounded border border-gray-300 px-2 py-0.5 text-xs text-gray-500">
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
                      className="rounded-md bg-[#1E4D2B] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#166534]"
                    >
                      {t('addresses.edit')}
                    </button>
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => {
                          handleDelete(addr.id, addr.isDefault);
                        }}
                        className="rounded-md border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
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
                      'rounded-md border px-4 py-1.5 text-xs font-medium transition-colors',
                      addr.isDefault
                        ? 'cursor-not-allowed border-gray-200 bg-gray-50 text-gray-400'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50',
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
