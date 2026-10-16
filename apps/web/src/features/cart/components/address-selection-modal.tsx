import { Check, MapPin, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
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

  if (!isOpen) return null;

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

  return (
    <div className="backdrop-blur-2xs fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-gray-100 bg-white p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#1E6915]" />
            <h3 className="text-base font-bold text-gray-900">{t('address.modalTitle')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto py-4">
          {!isAuthenticated ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
              <p className="text-xs font-medium leading-relaxed text-amber-800">
                {t('address.guestWarning')}
              </p>
              <div className="mt-3 flex justify-center gap-3">
                <Link
                  to="/login"
                  className="rounded-lg bg-[#1E6915] px-4 py-2 text-xs font-bold text-white hover:bg-[#165010]"
                >
                  {t('address.loginNow')}
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-gray-200 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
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
                    className="text-2xs font-semibold text-gray-700"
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
                    className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs focus:border-[#1E6915] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="address-recipient-phone"
                    className="text-2xs font-semibold text-gray-700"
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
                    className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs focus:border-[#1E6915] focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Cấp 1: Tỉnh / Thành phố */}
              <div>
                <label
                  htmlFor="address-province-id"
                  className="text-2xs font-semibold text-gray-700"
                >
                  {t('address.province')}
                </label>
                <select
                  id="address-province-id"
                  value={provinceId}
                  onChange={(e) => {
                    handleProvinceChange(e.target.value);
                  }}
                  className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-gray-200 bg-white px-2.5 text-xs focus:border-[#1E6915] focus:outline-none"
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
                    className="text-2xs font-semibold text-gray-700"
                  >
                    {t('address.ward')}
                  </label>
                  {provinceId && (
                    <span className="text-2xs font-medium text-[#1E6915]">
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
                    className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-gray-200 bg-white px-2.5 text-xs focus:border-[#1E6915] focus:outline-none disabled:bg-gray-100 disabled:text-gray-400"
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
                        className="h-9 flex-1 rounded-lg border border-gray-200 px-3 text-xs focus:border-[#1E6915] focus:outline-none"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomWard(false);
                          setCustomWardText('');
                        }}
                        className="shrink-0 rounded-lg border border-gray-200 px-2.5 text-xs text-gray-600 hover:bg-gray-50"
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
                  className="text-2xs font-semibold text-gray-700"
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
                  className="mt-1 h-9 w-full rounded-lg border border-gray-200 px-3 text-xs focus:border-[#1E6915] focus:outline-none"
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
                  className="h-4 w-4 rounded border-gray-300 text-[#1E6915] focus:ring-[#1E6915]"
                />
                <span className="text-xs text-gray-700">{t('address.setDefault')}</span>
              </label>

              <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setIsAddingNew(false);
                  }}
                  className="rounded-lg border border-gray-200 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  {t('address.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={createAddressMutation.isPending}
                  className="rounded-lg bg-[#1E6915] px-4 py-2 text-xs font-bold text-white hover:bg-[#165010] disabled:opacity-50"
                >
                  {createAddressMutation.isPending ? t('address.saving') : t('address.save')}
                </button>
              </div>
            </form>
          ) : (
            /* Address List */
            <div className="space-y-3">
              {isLoadingAddresses ? (
                <div className="py-8 text-center text-xs text-gray-400">
                  {t('address.loadingAddresses')}
                </div>
              ) : addresses.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-xs text-gray-500">{t('address.emptyAddresses')}</p>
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
                        'group relative flex cursor-pointer items-start justify-between rounded-xl border p-3.5 transition-all',
                        isCurrent
                          ? 'border-[#1E6915] bg-emerald-50/30 ring-1 ring-[#1E6915]'
                          : 'border-gray-200 bg-white hover:border-gray-300',
                      )}
                    >
                      <div className="flex-1 space-y-1 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-gray-900">
                            {addr.recipientName}
                          </span>
                          <span className="text-xs text-gray-500">• {addr.recipientPhone}</span>
                          {addr.isDefault && (
                            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              {t('address.defaultBadge')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-gray-600">
                          {addr.fullAddressText ||
                            (addr.districtName
                              ? `${addr.streetAddress}, ${addr.wardName}, ${addr.districtName}, ${addr.provinceName}`
                              : `${addr.streetAddress}, ${addr.wardName}, ${addr.provinceName}`)}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-2">
                        {isCurrent ? (
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1E6915] text-white">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </div>
                        ) : (
                          <div className="h-5 w-5 rounded-full border border-gray-300" />
                        )}

                        {!addr.isDefault && (
                          <button
                            type="button"
                            onClick={(e) => {
                              handleSetDefault(addr.id, e);
                            }}
                            className="text-[11px] text-gray-500 underline hover:text-[#1E6915]"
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
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 py-3 text-xs font-bold text-[#1E6915] transition-all hover:border-[#1E6915] hover:bg-emerald-50/50"
              >
                <Plus className="h-4 w-4" />
                <span>{t('address.addNew')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
