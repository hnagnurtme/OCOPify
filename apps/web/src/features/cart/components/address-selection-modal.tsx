import { Check, MapPin, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import {
  useCreateUserAddress,
  useSetCartDeliveryAddress,
  useSetDefaultAddress,
  useUserAddresses,
} from '@/features/cart/api';
import { getWardsForProvince } from '@/features/cart/utils/vietnam-wards';
import { useProvinces } from '@/features/home';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

interface AddressSelectionModalProps {
  isOpen: boolean;
  currentAddressId?: string | undefined;
  onClose: () => void;
}

export function AddressSelectionModal({
  isOpen,
  currentAddressId,
  onClose,
}: AddressSelectionModalProps) {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  const { data: addresses = [], isLoading: isLoadingAddresses } = useUserAddresses();
  const { data: provinces = [] } = useProvinces();

  const setCartAddressMutation = useSetCartDeliveryAddress();
  const createAddressMutation = useCreateUserAddress();
  const setDefaultAddressMutation = useSetDefaultAddress();

  const [isAddingNew, setIsAddingNew] = useState(false);

  // Form states for new address (cấu trúc hành chính 3 cấp)
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [provinceId, setProvinceId] = useState('');
  const [wardName, setWardName] = useState('');
  const [isCustomWard, setIsCustomWard] = useState(false);
  const [customWardText, setCustomWardText] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  // Tỉnh/Thành phố đang chọn & danh sách xã/phường sau khi sáp nhập
  const selectedProvince = useMemo(() => {
    return provinces.find((p) => p.id === provinceId);
  }, [provinces, provinceId]);

  const availableWards = useMemo(() => {
    return getWardsForProvince(selectedProvince?.name);
  }, [selectedProvince?.name]);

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

  const resetForm = () => {
    setRecipientName('');
    setRecipientPhone('');
    setProvinceId('');
    setWardName('');
    setIsCustomWard(false);
    setCustomWardText('');
    setStreetAddress('');
    setIsDefault(false);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSelectAddress = (addressId: string) => {
    setCartAddressMutation.mutate(addressId, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message: t('address.updateSuccess'),
        });
        onClose();
      },
      onError: (err) => {
        showToast({
          type: 'error',
          message: err.message || t('address.updateError'),
        });
      },
    });
  };

  const handleSetDefault = (addressId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDefaultAddressMutation.mutate(addressId, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message: t('address.setDefaultSuccess'),
        });
      },
    });
  };

  const handleCreateAddress = (e: React.SyntheticEvent) => {
    e.preventDefault();
    const finalWardName = isCustomWard ? customWardText.trim() : wardName.trim();

    if (
      !recipientName.trim() ||
      !recipientPhone.trim() ||
      !provinceId ||
      !finalWardName ||
      !streetAddress.trim()
    ) {
      showToast({
        type: 'error',
        message: t('address.requiredFieldsError'),
      });
      return;
    }

    createAddressMutation.mutate(
      {
        recipientName: recipientName.trim(),
        recipientPhone: recipientPhone.trim(),
        provinceId,
        wardName: finalWardName,
        streetAddress: streetAddress.trim(),
        addressType: 'HOME',
        isDefault,
      },
      {
        onSuccess: (newAddr) => {
          showToast({
            type: 'success',
            message: t('address.createSuccess'),
          });
          resetForm();
          setIsAddingNew(false);
          // Auto select the new address for cart
          handleSelectAddress(newAddr.id);
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || t('address.createError'),
          });
        },
      },
    );
  };

  return createPortal(
    <div className="backdrop-blur-2xs fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div className="rounded-overlay border-border shadow-overlay relative flex max-h-[90vh] w-full max-w-lg flex-col border bg-white p-6">
        {/* Header */}
        <div className="border-border flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <MapPin className="text-primary size-5" />
            <h3 className="text-body text-foreground font-bold">{t('address.modalTitle')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-surface text-muted-foreground hover:bg-muted hover:text-muted-foreground p-1"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto py-4">
          {!isAuthenticated ? (
            <div className="rounded-overlay border-warning-border bg-warning-light border p-4 text-center">
              <p className="text-label text-warning font-medium leading-relaxed">
                {t('address.guestWarning')}
              </p>
              <div className="mt-3 flex justify-center gap-3">
                <Link
                  to="/login"
                  className="rounded-surface bg-primary text-label hover:bg-primary-hover px-4 py-2 font-bold text-white"
                >
                  {t('address.loginNow')}
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-surface border-border text-label text-muted-foreground hover:bg-background border px-4 py-2 font-semibold"
                >
                  {t('address.close')}
                </button>
              </div>
            </div>
          ) : isAddingNew ? (
            /* Add Address Form */
            <form onSubmit={handleCreateAddress} className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="address-recipient-name"
                    className="text-caption text-muted-foreground font-semibold"
                  >
                    {t('address.fullName')}
                  </label>
                  <input
                    id="address-recipient-name"
                    type="text"
                    value={recipientName}
                    onChange={(e) => {
                      setRecipientName(e.target.value);
                    }}
                    placeholder={t('address.fullNamePlaceholder')}
                    className="rounded-surface border-border text-label focus:border-primary mt-1 h-9 w-full border px-3 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="address-recipient-phone"
                    className="text-caption text-muted-foreground font-semibold"
                  >
                    {t('address.phone')}
                  </label>
                  <input
                    id="address-recipient-phone"
                    type="tel"
                    value={recipientPhone}
                    onChange={(e) => {
                      setRecipientPhone(e.target.value);
                    }}
                    placeholder={t('address.phonePlaceholder')}
                    className="rounded-surface border-border text-label focus:border-primary mt-1 h-9 w-full border px-3 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Cấp 1: Tỉnh / Thành phố */}
              <div>
                <label
                  htmlFor="address-province-id"
                  className="text-caption text-muted-foreground font-semibold"
                >
                  {t('address.province')}
                </label>
                <select
                  id="address-province-id"
                  value={provinceId}
                  onChange={(e) => {
                    handleProvinceChange(e.target.value);
                  }}
                  className="rounded-surface border-border text-label focus:border-primary mt-1 h-9 w-full cursor-pointer border bg-white px-2.5 focus:outline-none"
                  required
                >
                  <option value="">{t('address.selectProvince')}</option>
                  {provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Cấp 2: Phường / Xã (Sau sáp nhập) */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="address-ward-name"
                    className="text-caption text-muted-foreground font-semibold"
                  >
                    {t('address.ward')}
                  </label>
                  {provinceId && (
                    <span className="text-caption text-primary font-medium">
                      {availableWards.length > 0
                        ? t('address.wardsAvailable', { count: availableWards.length })
                        : t('address.manualInput')}
                    </span>
                  )}
                </div>

                {!isCustomWard ? (
                  <select
                    id="address-ward-name"
                    value={wardName}
                    disabled={!provinceId}
                    onChange={(e) => {
                      handleWardSelectChange(e.target.value);
                    }}
                    className="rounded-surface border-border text-label focus:border-primary disabled:bg-muted disabled:text-muted-foreground mt-1 h-9 w-full cursor-pointer border bg-white px-2.5 focus:outline-none"
                    required
                  >
                    <option value="">
                      {!provinceId
                        ? t('address.selectProvinceFirst')
                        : availableWards.length > 0
                          ? t('address.selectWard')
                          : t('address.noWardsMerged')}
                    </option>
                    {availableWards.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                    <option value="__CUSTOM__">{t('address.customWardOption')}</option>
                  </select>
                ) : (
                  <div className="mt-1 space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customWardText}
                        onChange={(e) => {
                          setCustomWardText(e.target.value);
                        }}
                        placeholder={t('address.customWardPlaceholder')}
                        className="rounded-surface border-border text-label focus:border-primary h-9 flex-1 border px-3 focus:outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomWard(false);
                          setCustomWardText('');
                        }}
                        className="rounded-surface border-border text-label text-muted-foreground hover:bg-background shrink-0 border px-2.5"
                      >
                        {t('address.selectFromList')}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Cấp 3: Địa chỉ cụ thể số nhà */}
              <div>
                <label
                  htmlFor="address-street-address"
                  className="text-caption text-muted-foreground font-semibold"
                >
                  {t('address.street')}
                </label>
                <input
                  id="address-street-address"
                  type="text"
                  value={streetAddress}
                  onChange={(e) => {
                    setStreetAddress(e.target.value);
                  }}
                  placeholder={t('address.streetPlaceholder')}
                  className="rounded-surface border-border text-label focus:border-primary mt-1 h-9 w-full border px-3 focus:outline-none"
                  required
                />
              </div>

              <label className="flex cursor-pointer select-none items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => {
                    setIsDefault(e.target.checked);
                  }}
                  className="border-border-strong text-primary focus:ring-primary size-4 rounded"
                />
                <span className="text-label text-muted-foreground">{t('address.setDefault')}</span>
              </label>

              <div className="border-border flex justify-end gap-2 border-t pt-3">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setIsAddingNew(false);
                  }}
                  className="rounded-surface border-border text-label text-muted-foreground hover:bg-background border px-4 py-2 font-semibold"
                >
                  {t('address.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={createAddressMutation.isPending}
                  className="rounded-surface bg-primary text-label hover:bg-primary-hover px-4 py-2 font-bold text-white disabled:opacity-50"
                >
                  {createAddressMutation.isPending ? t('address.saving') : t('address.save')}
                </button>
              </div>
            </form>
          ) : (
            /* Address List */
            <div className="space-y-3">
              {isLoadingAddresses ? (
                <div className="text-label text-muted-foreground py-8 text-center">
                  {t('address.loadingAddresses')}
                </div>
              ) : addresses.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-label text-muted-foreground">{t('address.emptyAddresses')}</p>
                </div>
              ) : (
                addresses.map((addr) => {
                  const isCurrent = addr.id === currentAddressId;
                  return (
                    <div
                      key={addr.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        handleSelectAddress(addr.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectAddress(addr.id);
                        }
                      }}
                      className={cn(
                        'rounded-overlay group relative flex cursor-pointer items-start justify-between border p-3.5 transition-all',
                        isCurrent
                          ? 'border-primary bg-primary-subtle/30 ring-primary ring-1'
                          : 'border-border hover:border-border-strong bg-white',
                      )}
                    >
                      <div className="flex-1 space-y-1 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="text-label text-foreground font-bold">
                            {addr.recipientName}
                          </span>
                          <span className="text-label text-muted-foreground">
                            • {addr.recipientPhone}
                          </span>
                          {addr.isDefault && (
                            <span className="rounded-control bg-primary-light text-caption text-primary px-1.5 py-0.5 font-bold">
                              {t('address.defaultBadge')}
                            </span>
                          )}
                        </div>
                        <p className="text-label text-muted-foreground leading-relaxed">
                          {addr.fullAddressText ||
                            (addr.districtName
                              ? `${addr.streetAddress}, ${addr.wardName}, ${addr.districtName}, ${addr.provinceName}`
                              : `${addr.streetAddress}, ${addr.wardName}, ${addr.provinceName}`)}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-2">
                        {isCurrent ? (
                          <div className="rounded-pill bg-primary flex size-5 items-center justify-center text-white">
                            <Check className="size-3 stroke-[3]" />
                          </div>
                        ) : (
                          <div className="rounded-pill border-border-strong size-5 border" />
                        )}

                        {!addr.isDefault && (
                          <button
                            type="button"
                            onClick={(e) => {
                              handleSetDefault(addr.id, e);
                            }}
                            className="text-caption text-muted-foreground hover:text-primary underline"
                          >
                            {t('address.setDefaultButton')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Add New Address Button */}
              <button
                type="button"
                onClick={() => {
                  setIsAddingNew(true);
                }}
                className="rounded-overlay border-border-strong text-label text-primary hover:border-primary hover:bg-primary-subtle/50 mt-2 flex w-full items-center justify-center gap-2 border border-dashed py-3 font-bold transition-all"
              >
                <Plus className="size-4" />
                <span>{t('address.addNew')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
