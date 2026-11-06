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
import { Button, CheckboxField, IconButton, Input, Label, Select, useToast } from '@/shared/ui';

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
    <div className="bg-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="border-border/80 rounded-overlay bg-card shadow-overlay max-h-[90vh] w-full max-w-lg overflow-y-auto border p-6 sm:p-7">
        {/* Header */}
        <div className="border-border/40 flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-heading font-semibold">
            {isEditing ? t('addresses.modalEditTitle') : t('addresses.modalAddTitle')}
          </h2>
          <IconButton
            label={t('addresses.back')}
            icon={<X className="size-5" />}
            onClick={onClose}
          />
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={t('addresses.fullNamePlaceholder')}
              isRequired
              type="text"
              required
              value={recipientName}
              onChange={(e) => {
                setRecipientName(e.target.value);
              }}
              placeholder={t('addresses.fullNamePlaceholder')}
            />
            <Input
              label={t('addresses.phonePlaceholder')}
              isRequired
              type="text"
              required
              value={recipientPhone}
              onChange={(e) => {
                setRecipientPhone(e.target.value);
              }}
              placeholder={t('addresses.phonePlaceholder')}
            />
          </div>

          <Select
            label={t('addresses.provincePlaceholder')}
            isRequired
            required
            value={provinceId}
            onChange={(e) => {
              handleProvinceChange(e.target.value);
            }}
            placeholder={`-- ${t('addresses.provincePlaceholder')} --`}
            options={provinces.map((prov) => ({ value: prov.id, label: prov.name }))}
          />

          {availableWards.length > 0 && !isCustomWard ? (
            <Select
              label={t('addresses.wardPlaceholder')}
              isRequired
              required
              value={wardName}
              onChange={(e) => {
                handleWardSelectChange(e.target.value);
              }}
              disabled={!provinceId}
              placeholder={`-- ${t('addresses.wardPlaceholder')} --`}
              options={[
                ...availableWards.map((w) => ({ value: w, label: w })),
                { value: '__CUSTOM__', label: '+ Nhập tên Xã/Phường khác...' },
              ]}
            />
          ) : (
            <div className="space-y-1.5">
              <Input
                label={t('addresses.wardPlaceholder')}
                isRequired
                type="text"
                required
                value={isCustomWard ? customWardText : wardName}
                onChange={(e) => {
                  if (isCustomWard) setCustomWardText(e.target.value);
                  else setWardName(e.target.value);
                }}
                placeholder="Nhập tên Xã/Phường"
                disabled={!provinceId}
              />
              {availableWards.length > 0 && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setIsCustomWard(false);
                    setWardName('');
                  }}
                >
                  Chọn lại từ danh sách gợi ý
                </Button>
              )}
            </div>
          )}

          <Input
            label={t('addresses.streetPlaceholder')}
            isRequired
            type="text"
            required
            value={streetAddress}
            onChange={(e) => {
              setStreetAddress(e.target.value);
            }}
            placeholder="VD: Số 123 Đường Nguyễn Văn Linh"
          />

          {/* Loại địa chỉ: Nhà riêng / Văn phòng (Figma 492:36843) */}
          <div className="space-y-2">
            <Label>{t('addresses.addressType')}</Label>
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                variant={addressType === 'HOME' ? 'secondary' : 'outline'}
                aria-pressed={addressType === 'HOME'}
                onClick={() => {
                  setAddressType('HOME');
                }}
              >
                {t('addresses.home')}
              </Button>
              <Button
                size="sm"
                variant={addressType === 'OFFICE' ? 'secondary' : 'outline'}
                aria-pressed={addressType === 'OFFICE'}
                onClick={() => {
                  setAddressType('OFFICE');
                }}
              >
                {t('addresses.office')}
              </Button>
            </div>
          </div>

          {/* Đặt làm mặc định */}
          <div className="pt-1">
            <CheckboxField
              id="profile-address-default"
              checked={isDefault}
              onChange={(e) => {
                setIsDefault(e.target.checked);
              }}
              label={t('addresses.setDefaultCheckbox')}
            />
          </div>

          <div className="border-border/40 flex items-center justify-end gap-3 border-t pt-4">
            <Button variant="outline" size="sm" onClick={onClose}>
              {t('addresses.back')}
            </Button>
            <Button type="submit" size="sm" isLoading={isPending}>
              {t('addresses.finish')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
