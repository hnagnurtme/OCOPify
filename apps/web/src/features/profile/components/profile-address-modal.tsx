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
      <div className="border-border/80 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border bg-white p-6 shadow-xl sm:p-7">
        {/* Header */}
        <div className="border-border/40 flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-lg font-bold">
            {isEditing ? t('addresses.modalEditTitle') : t('addresses.modalAddTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:bg-muted/40 hover:text-foreground rounded-lg p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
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
                className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
              />
            </div>
            <div>
              <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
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
                className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
              />
            </div>
          </div>

          <div>
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
              {t('addresses.provincePlaceholder')} *
            </label>
            <select
              required
              value={provinceId}
              onChange={(e) => {
                handleProvinceChange(e.target.value);
              }}
              className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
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
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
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
                className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 disabled:bg-muted/30 disabled:text-muted-foreground w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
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
                  className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 disabled:bg-muted/30 disabled:text-muted-foreground w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
                />
                {availableWards.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomWard(false);
                      setWardName('');
                    }}
                    className="text-primary text-xs font-semibold hover:underline"
                  >
                    Chọn lại từ danh sách gợi ý
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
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
              className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
            />
          </div>

          {/* Loại địa chỉ: Nhà riêng / Văn phòng (Figma 492:36843) */}
          <div>
            <label className="text-foreground-secondary mb-2 block text-xs font-semibold">
              {t('addresses.addressType')}
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setAddressType('HOME');
                }}
                className={cn(
                  'rounded-lg border px-4 py-2 text-xs font-semibold transition-all',
                  addressType === 'HOME'
                    ? 'border-primary/40 bg-primary-light text-primary'
                    : 'border-border text-foreground-secondary hover:bg-muted/30',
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
                  'rounded-lg border px-4 py-2 text-xs font-semibold transition-all',
                  addressType === 'OFFICE'
                    ? 'border-primary/40 bg-primary-light text-primary'
                    : 'border-border text-foreground-secondary hover:bg-muted/30',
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
                className="border-border accent-primary h-4 w-4 rounded"
              />
              <span className="text-foreground-secondary text-xs font-medium">
                {t('addresses.setDefaultCheckbox')}
              </span>
            </label>
          </div>

          <div className="border-border/40 flex items-center justify-end gap-3 border-t pt-4">
            <button
              type="button"
              onClick={onClose}
              className="border-border text-foreground-secondary hover:bg-muted/30 rounded-lg border bg-white px-5 py-2 text-xs font-semibold transition-colors"
            >
              {t('addresses.back')}
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="bg-primary hover:bg-primary-hover rounded-lg px-6 py-2 text-xs font-bold text-white transition-colors disabled:opacity-50"
              style={{ backgroundColor: '#1E4D2B' }}
            >
              {isPending ? '...' : t('addresses.finish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
