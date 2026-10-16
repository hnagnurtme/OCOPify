import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  getWardsForProvince,
  useCreateUserAddress,
  useUpdateUserAddress,
  type UserAddressResponse,
} from '@/features/cart';
import { useProvinces } from '@/features/home';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

interface ProfileAddressModalProps {
  isOpen: boolean;
  onClose: () => void;
  addressToEdit?: UserAddressResponse | null;
}

export function ProfileAddressModal({ isOpen, onClose, addressToEdit }: ProfileAddressModalProps) {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const { data: provinces = [] } = useProvinces();

  const createAddressMutation = useCreateUserAddress();
  const updateAddressMutation = useUpdateUserAddress();

  const isEditing = Boolean(addressToEdit);

  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [provinceId, setProvinceId] = useState('');
  const [wardName, setWardName] = useState('');
  const [isCustomWard, setIsCustomWard] = useState(false);
  const [customWardText, setCustomWardText] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [addressType, setAddressType] = useState<'HOME' | 'OFFICE'>('HOME');
  const [isDefault, setIsDefault] = useState(false);

  useEffect(() => {
    if (addressToEdit) {
      setRecipientName(addressToEdit.recipientName);
      setRecipientPhone(addressToEdit.recipientPhone);
      setProvinceId(addressToEdit.provinceId);
      setWardName(addressToEdit.wardName);
      setStreetAddress(addressToEdit.streetAddress);
      setAddressType(addressToEdit.addressType);
      setIsDefault(addressToEdit.isDefault);
      setIsCustomWard(false);
      setCustomWardText('');
    } else {
      setRecipientName('');
      setRecipientPhone('');
      setProvinceId('');
      setWardName('');
      setIsCustomWard(false);
      setCustomWardText('');
      setStreetAddress('');
      setAddressType('HOME');
      setIsDefault(false);
    }
  }, [addressToEdit, isOpen]);

  const selectedProvince = useMemo(() => {
    return provinces.find((p) => p.id === provinceId);
  }, [provinces, provinceId]);

  const availableWards = useMemo(() => {
    return getWardsForProvince(selectedProvince?.name);
  }, [selectedProvince?.name]);

  if (!isOpen) return null;

  const handleProvinceChange = (newProvinceId: string) => {
    setProvinceId(newProvinceId);
    setWardName('');
    setIsCustomWard(false);
    setCustomWardText('');
  };

  const handleWardSelectChange = (val: string) => {
    if (val === '__CUSTOM__') {
      setIsCustomWard(true);
      setWardName('');
    } else {
      setIsCustomWard(false);
      setWardName(val);
    }
  };

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    const finalWard = isCustomWard ? customWardText.trim() : wardName.trim();

    if (
      !recipientName.trim() ||
      !recipientPhone.trim() ||
      !provinceId ||
      !finalWard ||
      !streetAddress.trim()
    ) {
      showToast({ type: 'error', message: 'Vui lòng điền đầy đủ các mục bắt buộc' });
      return;
    }

    if (isEditing && addressToEdit) {
      updateAddressMutation.mutate(
        {
          id: addressToEdit.id,
          data: {
            recipientName: recipientName.trim(),
            recipientPhone: recipientPhone.trim(),
            provinceId,
            wardName: finalWard,
            streetAddress: streetAddress.trim(),
            addressType,
            isDefault,
          },
        },
        {
          onSuccess: () => {
            showToast({ type: 'success', message: t('addresses.updateSuccess') });
            onClose();
          },
          onError: (err) => {
            showToast({ type: 'error', message: err.message || 'Lỗi khi cập nhật địa chỉ' });
          },
        },
      );
    } else {
      createAddressMutation.mutate(
        {
          recipientName: recipientName.trim(),
          recipientPhone: recipientPhone.trim(),
          provinceId,
          wardName: finalWard,
          streetAddress: streetAddress.trim(),
          addressType,
          isDefault,
        },
        {
          onSuccess: () => {
            showToast({ type: 'success', message: t('addresses.addSuccess') });
            onClose();
          },
          onError: (err) => {
            showToast({ type: 'error', message: err.message || 'Lỗi khi tạo địa chỉ mới' });
          },
        },
      );
    }
  };

  const isPending = createAddressMutation.isPending || updateAddressMutation.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-gray-100 bg-white p-6 shadow-xl sm:p-7">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <h2 className="text-lg font-bold text-gray-900">
            {isEditing ? t('addresses.modalEditTitle') : t('addresses.modalAddTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                {t('addresses.fullNamePlaceholder')} *
              </label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => {
                  setRecipientName(e.target.value);
                }}
                placeholder={t('addresses.fullNamePlaceholder')}
                className="w-full rounded-md border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                {t('addresses.phonePlaceholder')} *
              </label>
              <input
                type="text"
                required
                value={recipientPhone}
                onChange={(e) => {
                  setRecipientPhone(e.target.value);
                }}
                placeholder={t('addresses.phonePlaceholder')}
                className="w-full rounded-md border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
              {t('addresses.provincePlaceholder')} *
            </label>
            <select
              required
              value={provinceId}
              onChange={(e) => {
                handleProvinceChange(e.target.value);
              }}
              className="w-full rounded-md border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
            >
              <option value="">-- {t('addresses.provincePlaceholder')} --</option>
              {provinces.map((prov) => (
                <option key={prov.id} value={prov.id}>
                  {prov.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
              {t('addresses.wardPlaceholder')} *
            </label>
            {availableWards.length > 0 && !isCustomWard ? (
              <select
                required
                value={wardName}
                onChange={(e) => {
                  handleWardSelectChange(e.target.value);
                }}
                disabled={!provinceId}
                className="w-full rounded-md border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B] disabled:bg-gray-100 disabled:text-gray-400"
              >
                <option value="">-- {t('addresses.wardPlaceholder')} --</option>
                {availableWards.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
                <option value="__CUSTOM__">+ Nhập tên Xã/Phường khác...</option>
              </select>
            ) : (
              <div className="space-y-1.5">
                <input
                  type="text"
                  required
                  value={isCustomWard ? customWardText : wardName}
                  onChange={(e) => {
                    if (isCustomWard) setCustomWardText(e.target.value);
                    else setWardName(e.target.value);
                  }}
                  placeholder="Nhập tên Xã/Phường"
                  disabled={!provinceId}
                  className="w-full rounded-md border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B] disabled:bg-gray-100 disabled:text-gray-400"
                />
                {availableWards.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomWard(false);
                      setWardName('');
                    }}
                    className="text-xs font-semibold text-[#1E4D2B] hover:underline"
                  >
                    Chọn lại từ danh sách gợi ý
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
              {t('addresses.streetPlaceholder')} *
            </label>
            <input
              type="text"
              required
              value={streetAddress}
              onChange={(e) => {
                setStreetAddress(e.target.value);
              }}
              placeholder="VD: Số 123 Đường Nguyễn Văn Linh"
              className="w-full rounded-md border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
            />
          </div>

          {/* Loại địa chỉ: Nhà riêng / Văn phòng (Figma 492:36843) */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-gray-700">
              {t('addresses.addressType')}
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setAddressType('HOME');
                }}
                className={cn(
                  'rounded-md border px-4 py-2 text-xs font-semibold transition-all',
                  addressType === 'HOME'
                    ? 'border-[#1E4D2B] bg-[#E8F5E9] text-[#1E4D2B]'
                    : 'border-gray-200 text-gray-700 hover:bg-gray-50',
                )}
              >
                {t('addresses.home')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddressType('OFFICE');
                }}
                className={cn(
                  'rounded-md border px-4 py-2 text-xs font-semibold transition-all',
                  addressType === 'OFFICE'
                    ? 'border-[#1E4D2B] bg-[#E8F5E9] text-[#1E4D2B]'
                    : 'border-gray-200 text-gray-700 hover:bg-gray-50',
                )}
              >
                {t('addresses.office')}
              </button>
            </div>
          </div>

          {/* Đặt làm mặc định */}
          <div className="pt-1">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => {
                  setIsDefault(e.target.checked);
                }}
                className="h-4 w-4 rounded border-gray-300 accent-[#1E4D2B]"
              />
              <span className="text-xs font-medium text-gray-700">
                {t('addresses.setDefaultCheckbox')}
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-gray-300 px-5 py-2.5 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50"
            >
              {t('addresses.back')}
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-md bg-[#1E4D2B] px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#166534] disabled:opacity-50"
            >
              {isPending ? '...' : t('addresses.finish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
