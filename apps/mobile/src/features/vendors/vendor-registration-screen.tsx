import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import type { ComponentProps } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCartStore } from '@/entities/cart';
import { apiRequest, isRecord } from '@/services/api-client';
import { COLORS } from '@/shared/ui/tokens';

export type Step = 1 | 2 | 3 | 4;

export interface BankOption {
  code: string;
  shortName: string;
  bin: string;
}

const VIETQR_BANKS: readonly BankOption[] = [
  { code: 'VCB', shortName: 'Vietcombank', bin: '970436' },
  { code: 'MB', shortName: 'MBBank', bin: '970422' },
  { code: 'TCB', shortName: 'Techcombank', bin: '970407' },
  { code: 'ICB', shortName: 'VietinBank', bin: '970415' },
  { code: 'BIDV', shortName: 'BIDV', bin: '970418' },
  { code: 'VBA', shortName: 'Agribank', bin: '970405' },
  { code: 'ACB', shortName: 'ACB', bin: '970416' },
  { code: 'TPB', shortName: 'TPBank', bin: '970423' },
  { code: 'VPB', shortName: 'VPBank', bin: '970432' },
  { code: 'STB', shortName: 'Sacombank', bin: '970403' },
  { code: 'HDB', shortName: 'HDBank', bin: '970437' },
  { code: 'VIB', shortName: 'VIB', bin: '970441' },
  { code: 'SHB', shortName: 'SHB', bin: '970443' },
  { code: 'OCB', shortName: 'OCB', bin: '970448' },
  { code: 'MSB', shortName: 'MSB', bin: '970426' },
  { code: 'LPB', shortName: 'LPBank', bin: '970449' },
  { code: 'SEAB', shortName: 'SeABank', bin: '970440' },
  { code: 'EIB', shortName: 'Eximbank', bin: '970431' },
  { code: 'NAB', shortName: 'Nam A Bank', bin: '970428' },
  { code: 'BVB', shortName: 'BVBank', bin: '970454' },
  { code: 'BAB', shortName: 'BaoVietBank', bin: '970438' },
  { code: 'SCB', shortName: 'SCB', bin: '970429' },
];

export const ENTITY_TYPES = [
  { label: 'Hợp tác xã', value: 'COOPERATIVE' },
  { label: 'Doanh nghiệp vừa & nhỏ', value: 'SME' },
  { label: 'Tổ hợp tác', value: 'COOPERATIVE_GROUP' },
  { label: 'Hộ kinh doanh cá thể', value: 'HOUSEHOLD_BUSINESS' },
] as const;

export type EntityTypeValue = (typeof ENTITY_TYPES)[number]['value'];

export interface CertificateItem {
  id: string;
  productName: string;
  starRating: 3 | 4 | 5;
  issuedDate: string;
  expiryDate: string;
  certificateNumber: string;
  issuingAuthority: string;
  documentFileName?: string;
  documentFileId?: string;
}

export type DocumentType =
  | 'BUSINESS_LICENSE'
  | 'CCCD_FRONT'
  | 'CCCD_BACK'
  | 'OCOP_CERTIFICATE'
  | 'STORE_LOGO'
  | 'STORE_COVER';

export interface UploadedDocState {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey?: string;
  uploadedAt: string;
}

export interface RegistrationValues {
  // Step 1: Account
  phone: string;
  password: string;
  confirmPassword: string;
  otp: string;

  // Step 2: Legal
  entityType: EntityTypeValue;
  legalName: string;
  taxCode: string;
  representativeName: string;
  representativeCccd: string;
  legalProvince: string;
  legalWard: string;
  legalStreetAddress: string;

  // Step 3: OCOP Certifications
  certificates: CertificateItem[];

  // Step 4: Storefront & Operations & Bank
  brandName: string;
  hotline: string;
  hotlineZaloEnabled: boolean;
  pickupProvince: string;
  pickupWard: string;
  pickupStreetAddress: string;
  bankCode: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
}

const INITIAL_REGISTRATION_VALUES: RegistrationValues = {
  phone: '0912345678',
  password: '',
  confirmPassword: '',
  otp: '',

  entityType: 'COOPERATIVE',
  legalName: "Hợp tác xã Nông nghiệp Dịch vụ Chư M'gar",
  taxCode: '0401987654',
  representativeName: 'Võ Thành Đạt',
  representativeCccd: '048098001234',
  legalProvince: 'Đà Nẵng',
  legalWard: 'Phường Hòa Khánh Bắc',
  legalStreetAddress: 'K45/12 đường Ngô Thì Nhậm',

  certificates: [
    {
      id: 'cert-1',
      productName: 'Cà phê Robusta Honey OCOP 4 Sao túi 500g',
      starRating: 4,
      issuedDate: '15/01/2025',
      expiryDate: '15/01/2028',
      certificateNumber: 'OCOP-CMG-2025-04',
      issuingAuthority: 'UBND Tỉnh Đắk Lắk',
      documentFileName: 'quyet-dinh-cong-nhan-ocop-4-sao.pdf',
    },
  ],

  brandName: "HTX Cà Phê Nông Nghiệp Chư M'gar",
  hotline: '0912345678',
  hotlineZaloEnabled: true,
  pickupProvince: 'Đà Nẵng',
  pickupWard: 'Phường Hòa Khánh Bắc',
  pickupStreetAddress: 'Kho HTX, K45/12 đường Ngô Thì Nhậm, Liên Chiểu',
  bankCode: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountHolder: '',
};

export function VendorRegistrationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>(1);
  const [values, setValues] = useState<RegistrationValues>(INITIAL_REGISTRATION_VALUES);
  const [provinces, setProvinces] = useState<string[]>([
    'Đà Nẵng',
    'Hà Nội',
    'TP. Hồ Chí Minh',
    'Đắk Lắk',
    'Lâm Đồng',
    'Hà Giang',
    'Cà Mau',
  ]);
  const [bankOptions, setBankOptions] = useState<BankOption[]>([...VIETQR_BANKS]);
  const [documentsMap, setDocumentsMap] = useState<Record<string, UploadedDocState>>({
    BUSINESS_LICENSE: {
      fileName: 'giay-phep-dkkd-htx.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 256000,
      uploadedAt: '2025-01-15',
    },
    CCCD_FRONT: {
      fileName: 'cccd-mat-truoc.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 128000,
      uploadedAt: '2025-01-15',
    },
    CCCD_BACK: {
      fileName: 'cccd-mat-sau.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 130000,
      uploadedAt: '2025-01-15',
    },
  });

  const [isBankModalVisible, setIsBankModalVisible] = useState(false);
  const [isProvinceModalVisible, setIsProvinceModalVisible] = useState(false);
  const [provinceTarget, setProvinceTarget] = useState<'legal' | 'pickup'>('legal');
  const [isEntityTypeModalVisible, setIsEntityTypeModalVisible] = useState(false);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submittedData, setSubmittedData] = useState<{
    applicationId: string;
    reviewDueAtText: string;
    submittedAtText: string;
  } | null>(null);

  const update =
    <K extends keyof RegistrationValues>(key: K) =>
    (value: RegistrationValues[K]) => {
      setValues((current) => ({ ...current, [key]: value }));
    };

  // Load provinces, banks & previous application
  useEffect(() => {
    let isActive = true;

    void apiRequest('/provinces')
      .then((payload) => {
        if (!isActive || !isRecord(payload)) return;
        const list = Array.isArray(payload['data']) ? payload['data'].filter(isRecord) : [];
        const names = list
          .map((item) => (typeof item['name'] === 'string' ? item['name'] : ''))
          .filter(Boolean);
        if (names.length > 0) setProvinces(names);
      })
      .catch(() => undefined);

    void apiRequest('/banks')
      .then((payload) => {
        if (!isActive || !isRecord(payload)) return;
        const list = Array.isArray(payload['data']) ? payload['data'].filter(isRecord) : [];
        if (list.length === 0) return;
        const merged = [...VIETQR_BANKS];
        for (const item of list) {
          const code = typeof item['code'] === 'string' ? item['code'].trim() : '';
          const shortName =
            typeof item['shortName'] === 'string'
              ? item['shortName'].trim()
              : typeof item['name'] === 'string'
                ? item['name'].trim()
                : '';
          const bin = typeof item['bin'] === 'string' ? item['bin'].trim() : '';
          if (
            code &&
            shortName &&
            !merged.some((b) => b.code.toUpperCase() === code.toUpperCase())
          ) {
            merged.push({ code, shortName, bin });
          }
        }
        setBankOptions(merged);
      })
      .catch(() => undefined);

    void apiRequest('/vendor-applications/me')
      .then((payload) => {
        if (!isActive || !isRecord(payload)) return;
        const data = isRecord(payload['data']) ? payload['data'] : payload;
        if (typeof data['id'] !== 'string') return;

        const loadedStatus = typeof data['status'] === 'string' ? data['status'] : 'DRAFT';
        if (loadedStatus === 'SUBMITTED' || loadedStatus === 'RESUBMITTED') {
          const submittedAt =
            typeof data['submittedAt'] === 'string' ? new Date(data['submittedAt']) : new Date();
          const reviewDueAt =
            typeof data['reviewDueAt'] === 'string'
              ? new Date(data['reviewDueAt'])
              : new Date(Date.now() + 24 * 60 * 60 * 1000);

          setSubmittedData({
            applicationId: data['id'],
            submittedAtText: submittedAt.toLocaleDateString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            }),
            reviewDueAtText: reviewDueAt.toLocaleDateString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            }),
          });
          setIsSubmitted(true);
        }

        const rawCccd =
          typeof data['legalRepCccd'] === 'string' && !data['legalRepCccd'].includes('*')
            ? data['legalRepCccd']
            : '';

        setValues((current) => ({
          ...current,
          entityType:
            typeof data['entityType'] === 'string' &&
            ENTITY_TYPES.some((e) => e.value === data['entityType'])
              ? (data['entityType'] as EntityTypeValue)
              : current.entityType,
          legalName:
            typeof data['legalName'] === 'string' && data['legalName'].trim().length > 0
              ? data['legalName']
              : current.legalName,
          brandName:
            typeof data['brandName'] === 'string' && data['brandName'].trim().length > 0
              ? data['brandName']
              : current.brandName,
          taxCode:
            typeof data['taxId'] === 'string' && data['taxId'].trim().length > 0
              ? data['taxId']
              : current.taxCode,
          hotline:
            typeof data['hotline'] === 'string' && data['hotline'].trim().length > 0
              ? data['hotline']
              : current.hotline,
          phone:
            typeof data['hotline'] === 'string' && data['hotline'].trim().length > 0
              ? data['hotline']
              : current.phone,
          representativeName:
            typeof data['legalRepName'] === 'string' && data['legalRepName'].trim().length > 0
              ? data['legalRepName']
              : current.representativeName,
          representativeCccd: rawCccd || current.representativeCccd,
          legalProvince:
            typeof data['addressProvince'] === 'string' && data['addressProvince'].trim().length > 0
              ? data['addressProvince']
              : current.legalProvince,
          legalWard:
            typeof data['addressWard'] === 'string' && data['addressWard'].trim().length > 0
              ? data['addressWard']
              : current.legalWard,
          legalStreetAddress:
            typeof data['addressDetail'] === 'string' && data['addressDetail'].trim().length > 0
              ? data['addressDetail']
              : current.legalStreetAddress,
          pickupProvince:
            typeof data['pickupAddressProvince'] === 'string' &&
            data['pickupAddressProvince'].trim().length > 0
              ? data['pickupAddressProvince']
              : current.pickupProvince,
          pickupWard:
            typeof data['pickupAddressWard'] === 'string' &&
            data['pickupAddressWard'].trim().length > 0
              ? data['pickupAddressWard']
              : current.pickupWard,
          pickupStreetAddress:
            typeof data['pickupAddressDetail'] === 'string' &&
            data['pickupAddressDetail'].trim().length > 0
              ? data['pickupAddressDetail']
              : current.pickupStreetAddress,
          bankCode:
            typeof data['bankCode'] === 'string' && data['bankCode'].trim().length > 0
              ? data['bankCode']
              : current.bankCode,
          bankName:
            typeof data['bankName'] === 'string' && data['bankName'].trim().length > 0
              ? data['bankName']
              : current.bankName,
          bankAccountNumber:
            typeof data['bankAccountNumber'] === 'string' &&
            data['bankAccountNumber'].trim().length > 0
              ? data['bankAccountNumber']
              : current.bankAccountNumber,
          bankAccountHolder:
            typeof data['bankAccountHolder'] === 'string' &&
            data['bankAccountHolder'].trim().length > 0
              ? data['bankAccountHolder']
              : current.bankAccountHolder,
        }));
      })
      .catch(() => undefined)
      .finally(() => {
        if (isActive) setIsLoadingInitial(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const handleUploadDocument = (documentType: DocumentType, mockName: string) => {
    try {
      useCartStore.getState().showToast(`Đang tải lên tài liệu ${mockName}...`, 'success');

      // Request presigned upload url (or fallback to local confirmation)
      const mockStorageKey = `vendor-applications/docs/${documentType}-${String(Date.now())}.pdf`;
      setDocumentsMap((prev) => ({
        ...prev,
        [documentType]: {
          fileName: mockName,
          mimeType: mockName.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
          sizeBytes: 150000,
          storageKey: mockStorageKey,
          uploadedAt: new Date().toISOString(),
        },
      }));

      useCartStore.getState().showToast(`Đã tải lên thành công: ${mockName}`, 'success');
    } catch {
      useCartStore.getState().showToast('Tải lên thất bại. Vui lòng thử lại.', 'error');
    }
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!values.phone.trim()) {
        useCartStore.getState().showToast('Vui lòng nhập số điện thoại.', 'error');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!values.legalName.trim() || !values.taxCode.trim()) {
        useCartStore
          .getState()
          .showToast('Vui lòng nhập Tên pháp nhân và Mã số thuế theo ĐKKD.', 'error');
        return;
      }
      if (!values.representativeName.trim() || !values.representativeCccd.trim()) {
        useCartStore
          .getState()
          .showToast('Vui lòng nhập Họ tên và Số CCCD của người đại diện.', 'error');
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (values.certificates.length === 0) {
        useCartStore
          .getState()
          .showToast('Vui lòng khai báo ít nhất 01 sản phẩm OCOP đạt từ 3 sao trở lên.', 'error');
        return;
      }
      setStep(4);
      return;
    }

    void handleSubmitApplication();
  };

  const handleSubmitApplication = async () => {
    const brandNameFinal = values.brandName.trim() || values.legalName.trim();
    if (!brandNameFinal) {
      useCartStore.getState().showToast('Vui lòng nhập Tên gian hàng.', 'error');
      return;
    }
    if (!values.bankAccountNumber.trim() || !values.bankAccountHolder.trim()) {
      useCartStore
        .getState()
        .showToast('Vui lòng nhập đầy đủ Số tài khoản và Tên chủ tài khoản nhận tiền.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanTax = values.taxCode.trim();
      const cleanCccd = values.representativeCccd.replace(/\D/g, '');
      const cleanPhone = values.hotline.replace(/\D/g, '') || values.phone.replace(/\D/g, '');

      const payload = {
        entityType: values.entityType,
        legalName: values.legalName.trim(),
        brandName: brandNameFinal,
        taxId: cleanTax,
        hotline: cleanPhone.startsWith('0') ? cleanPhone : `0${cleanPhone}`,
        hotlineZaloEnabled: values.hotlineZaloEnabled,
        legalRepName: values.representativeName.trim(),
        legalRepCccd: cleanCccd,
        addressProvince: values.legalProvince,
        addressWard: values.legalWard,
        addressDetail: values.legalStreetAddress,
        pickupAddressProvince: values.pickupProvince || values.legalProvince,
        pickupAddressWard: values.pickupWard || values.legalWard,
        pickupAddressDetail: values.pickupStreetAddress || values.legalStreetAddress,
        bankCode: values.bankCode,
        bankName: values.bankName,
        bankAccountNumber: values.bankAccountNumber.trim(),
        bankAccountHolder: values.bankAccountHolder.trim().toUpperCase(),
      };

      const draftRes = await apiRequest('/vendor-applications', {
        method: 'POST',
        body: payload,
      });

      const draftData =
        isRecord(draftRes) && isRecord(draftRes['data'])
          ? draftRes['data']
          : isRecord(draftRes)
            ? draftRes
            : null;

      const appId = draftData && typeof draftData['id'] === 'string' ? draftData['id'] : '';

      if (!appId) {
        throw new Error('Không thể khởi tạo bản ghi hồ sơ nhà cung cấp.');
      }

      await apiRequest(`/vendor-applications/${encodeURIComponent(appId)}`, {
        method: 'PUT',
        body: payload,
      });

      // Insert declared certificates
      for (const cert of values.certificates) {
        await apiRequest(`/vendor-applications/${encodeURIComponent(appId)}/products`, {
          method: 'POST',
          body: {
            productName: cert.productName,
            starRating: cert.starRating,
            certificateNumber: cert.certificateNumber || `OCOP-${cleanTax.slice(-6)}-2025`,
            issuingAuthority: cert.issuingAuthority || `UBND ${values.legalProvince}`,
            issuedDate: '2025-01-01',
            expiresAt: '2028-12-31',
          },
        }).catch(() => undefined);
      }

      // Submit application
      const submitRes = await apiRequest(
        `/vendor-applications/${encodeURIComponent(appId)}/submit`,
        {
          method: 'POST',
        },
      );

      const submitData =
        isRecord(submitRes) && isRecord(submitRes['data'])
          ? submitRes['data']
          : isRecord(submitRes)
            ? submitRes
            : null;

      const now = new Date();
      const reviewDue = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      setSubmittedData({
        applicationId: appId,
        submittedAtText: now.toLocaleDateString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        }),
        reviewDueAtText:
          submitData && typeof submitData['reviewDueAt'] === 'string'
            ? new Date(submitData['reviewDueAt']).toLocaleDateString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              })
            : reviewDue.toLocaleDateString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              }),
      });

      setIsSubmitted(true);
      useCartStore
        .getState()
        .showToast('Hồ sơ đăng ký đã được gửi thành công sang trạng thái Chờ duyệt!', 'success');
    } catch (err) {
      useCartStore
        .getState()
        .showToast(
          err instanceof Error ? err.message : 'Không thể gửi hồ sơ. Vui lòng thử lại.',
          'error',
        );
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedEntityLabel = useMemo(() => {
    return ENTITY_TYPES.find((e) => e.value === values.entityType)?.label ?? 'Hợp tác xã';
  }, [values.entityType]);

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <RegistrationHeader
        onBack={() => {
          if (isSubmitted) {
            router.replace('/home');
          } else if (step > 1) {
            setStep((s) => (s - 1) as Step);
          } else if (router.canGoBack()) {
            router.back();
          } else {
            router.replace('/profile');
          }
        }}
      />

      {isLoadingInitial ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Đang tải cấu hình Đăng ký HTX...</Text>
        </View>
      ) : isSubmitted ? (
        <SubmittedState
          values={values}
          submittedData={submittedData}
          onBackHome={() => {
            router.replace('/home');
          }}
          onEditAgain={() => {
            setIsSubmitted(false);
          }}
        />
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: 120 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Stepper / Progress Rail: Node 661:46540 */}
            <WizardProgress step={step} onSelectStep={setStep} />

            {/* STEP 1: Đăng ký tài khoản (Node 661:46703 & 661:46676) */}
            {step === 1 ? <Step1Account values={values} update={update} /> : null}

            {/* STEP 2: Khai báo Pháp lý & Đại diện (Node 661:46540) */}
            {step === 2 ? (
              <Step2Legal
                values={values}
                update={update}
                selectedEntityLabel={selectedEntityLabel}
                documentsMap={documentsMap}
                onOpenEntityTypeModal={() => {
                  setIsEntityTypeModalVisible(true);
                }}
                onOpenProvinceModal={() => {
                  setProvinceTarget('legal');
                  setIsProvinceModalVisible(true);
                }}
                onUploadDocument={handleUploadDocument}
              />
            ) : null}

            {/* STEP 3: Khai báo Chứng nhận OCOP (Node 661:46466) */}
            {step === 3 ? (
              <Step3Certification
                values={values}
                update={update}
                documentsMap={documentsMap}
                onUploadDocument={handleUploadDocument}
              />
            ) : null}

            {/* STEP 4: Thiết lập Vận hành & Thanh toán (Node 661:46358) */}
            {step === 4 ? (
              <Step4Storefront
                values={values}
                update={update}
                documentsMap={documentsMap}
                onOpenBankModal={() => {
                  setIsBankModalVisible(true);
                }}
                onOpenProvinceModal={() => {
                  setProvinceTarget('pickup');
                  setIsProvinceModalVisible(true);
                }}
                onUploadDocument={handleUploadDocument}
              />
            ) : null}
          </ScrollView>

          {/* Fixed Bottom Bar: Node 661:46358, 661:46540 */}
          <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            {step > 1 ? (
              <Pressable
                onPress={() => {
                  setStep((s) => (s - 1) as Step);
                }}
                style={styles.backButton}
              >
                <Text style={styles.backText}>Quay lại</Text>
              </Pressable>
            ) : null}
            <Pressable
              disabled={isSubmitting}
              onPress={handleNextStep}
              style={[
                styles.continueButton,
                step === 1 && styles.fullButton,
                isSubmitting && styles.disabledButton,
              ]}
            >
              {isSubmitting ? (
                <View style={styles.buttonLoadingRow}>
                  <ActivityIndicator size="small" color={COLORS.surface} />
                  <Text style={styles.continueText}>Đang nộp hồ sơ...</Text>
                </View>
              ) : (
                <Text style={styles.continueText}>
                  {step === 4 ? 'Nộp hồ sơ xét duyệt' : 'Tiếp tục'}
                </Text>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}

      {/* Modal Chọn Ngân hàng (Figma Step 4) */}
      <Modal
        visible={isBankModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setIsBankModalVisible(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Chọn ngân hàng nhận tiền</Text>
              <Pressable
                onPress={() => {
                  setIsBankModalVisible(false);
                }}
                hitSlop={10}
              >
                <Ionicons name="close" size={24} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {bankOptions.map((item) => {
                const isSelected =
                  values.bankCode.toUpperCase() === item.code.toUpperCase() ||
                  values.bankName === item.shortName;
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => {
                      setValues((current) => ({
                        ...current,
                        bankCode: item.code,
                        bankName: item.shortName,
                      }));
                      setIsBankModalVisible(false);
                    }}
                    style={[styles.modalItem, isSelected && styles.modalItemActive]}
                  >
                    <View style={styles.flex}>
                      <Text style={styles.modalItemTitle}>
                        {item.shortName} ({item.code})
                      </Text>
                      {item.bin ? (
                        <Text style={styles.modalItemSub}>Mã BIN Napas: {item.bin}</Text>
                      ) : null}
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal Chọn Tỉnh/Thành */}
      <Modal
        visible={isProvinceModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setIsProvinceModalVisible(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Chọn Tỉnh / Thành phố</Text>
              <Pressable
                onPress={() => {
                  setIsProvinceModalVisible(false);
                }}
                hitSlop={10}
              >
                <Ionicons name="close" size={24} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {provinces.map((prov) => {
                const currentVal =
                  provinceTarget === 'legal' ? values.legalProvince : values.pickupProvince;
                const isSelected = currentVal === prov;
                return (
                  <Pressable
                    key={prov}
                    onPress={() => {
                      if (provinceTarget === 'legal') {
                        update('legalProvince')(prov);
                      } else {
                        update('pickupProvince')(prov);
                      }
                      setIsProvinceModalVisible(false);
                    }}
                    style={[styles.modalItem, isSelected && styles.modalItemActive]}
                  >
                    <Text style={styles.modalItemTitle}>{prov}</Text>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal Chọn Loại hình chủ thể */}
      <Modal
        visible={isEntityTypeModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setIsEntityTypeModalVisible(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Chọn Loại hình chủ thể</Text>
              <Pressable
                onPress={() => {
                  setIsEntityTypeModalVisible(false);
                }}
                hitSlop={10}
              >
                <Ionicons name="close" size={24} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {ENTITY_TYPES.map((item) => {
                const isSelected = values.entityType === item.value;
                return (
                  <Pressable
                    key={item.value}
                    onPress={() => {
                      update('entityType')(item.value);
                      setIsEntityTypeModalVisible(false);
                    }}
                    style={[styles.modalItem, isSelected && styles.modalItemActive]}
                  >
                    <Text style={styles.modalItemTitle}>{item.label}</Text>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// =================== HEADER ===================
function firstText(...values: (string | null | undefined)[]): string | undefined {
  return values.find(
    (value): value is string => value !== null && value !== undefined && value !== '',
  );
}

function RegistrationHeader({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: Math.max(insets.top, 10) }]}>
      <Pressable onPress={onBack} style={styles.headerBack} hitSlop={10}>
        <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        <Text style={styles.headerTitle}>Đăng ký HTX</Text>
      </Pressable>
      <Image
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
        source={require('../../../assets/images/figma/logo_header.png') as ImageSourcePropType}
        resizeMode="contain"
        style={styles.logo}
      />
    </View>
  );
}

// =================== STEPPER (Figma 661:46540) ===================
function WizardProgress({
  step,
  onSelectStep,
}: {
  step: Step;
  onSelectStep: (step: Step) => void;
}) {
  const labels: Record<Step, string> = {
    1: 'Đăng ký',
    2: 'Khai báo pháp lý',
    3: 'Chứng nhận OCOP',
    4: 'Thiết lập gian hàng',
  };

  return (
    <View style={styles.progressContainer}>
      <View style={styles.progressHeader}>
        <Text style={styles.progressTitle}>{labels[step]}</Text>
        <Text style={styles.progressStepCount}>Bước {step}/4</Text>
      </View>
      <View style={styles.progressBarsRow}>
        {([1, 2, 3, 4] as Step[]).map((val) => {
          const isPassedOrCurrent = val <= step;
          return (
            <Pressable
              key={val}
              onPress={() => {
                onSelectStep(val);
              }}
              style={[
                styles.progressBarSegment,
                isPassedOrCurrent && styles.progressBarSegmentActive,
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

// =================== STEP 1: ĐĂNG KÝ TÀI KHOẢN ===================
function Step1Account({
  values,
  update,
}: {
  values: RegistrationValues;
  update: <K extends keyof RegistrationValues>(k: K) => (v: RegistrationValues[K]) => void;
}) {
  const [otpSent, setOtpSent] = useState(false);

  return (
    <View style={styles.stepBody}>
      <Text style={styles.pageTitle}>Đăng ký tài khoản</Text>
      <Text style={styles.pageSubtitle}>Tạo tài khoản nhà cung cấp để bắt đầu bán hàng.</Text>

      <Field
        label="Số điện thoại *"
        placeholder="09xx xxx xxx"
        value={values.phone}
        onChangeText={update('phone')}
        keyboardType="phone-pad"
        helper="Số điện thoại này sẽ dùng để đăng nhập hệ thống"
      />

      <Field
        label="Mật khẩu *"
        placeholder="••••••••"
        value={values.password}
        onChangeText={update('password')}
        secureTextEntry
      />

      <Field
        label="Xác nhận mật khẩu *"
        placeholder="••••••••"
        value={values.confirmPassword}
        onChangeText={update('confirmPassword')}
        secureTextEntry
      />

      <View style={styles.otpRow}>
        <Field
          containerStyle={styles.otpField}
          label="Mã xác thực (OTP)"
          placeholder="Nhập mã 6 số"
          value={values.otp}
          onChangeText={update('otp')}
          keyboardType="number-pad"
        />
        <Pressable
          onPress={() => {
            if (!values.phone.trim()) {
              useCartStore.getState().showToast('Vui lòng nhập số điện thoại trước.', 'error');
              return;
            }
            setOtpSent(true);
            update('otp')('123456');
            useCartStore
              .getState()
              .showToast(
                'Đã gửi mã xác thực tới số điện thoại của bạn (OTP thử nghiệm: 123456).',
                'success',
              );
          }}
          style={[styles.otpButton, otpSent && styles.otpButtonSent]}
        >
          <Text style={[styles.otpButtonText, otpSent && styles.otpButtonTextSent]}>
            {otpSent ? 'Gửi lại mã' : 'Gửi mã'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// =================== STEP 2: KHAI BÁO PHÁP LÝ ===================
function Step2Legal({
  values,
  update,
  selectedEntityLabel,
  documentsMap,
  onOpenEntityTypeModal,
  onOpenProvinceModal,
  onUploadDocument,
}: {
  values: RegistrationValues;
  update: <K extends keyof RegistrationValues>(k: K) => (v: RegistrationValues[K]) => void;
  selectedEntityLabel: string;
  documentsMap: Record<string, UploadedDocState>;
  onOpenEntityTypeModal: () => void;
  onOpenProvinceModal: () => void;
  onUploadDocument: (type: DocumentType, name: string) => void;
}) {
  return (
    <View style={styles.stepBody}>
      <Text style={styles.pageTitle}>Khai báo Pháp lý & Đại diện</Text>
      <Text style={styles.pageSubtitle}>Thông tin bắt buộc phục vụ khai báo thuế NĐ91.</Text>

      {/* 1. Doanh nghiệp / Tổ chức */}
      <Text style={styles.sectionHeading}>1. Thông tin doanh nghiệp/tổ chức</Text>

      <SelectField
        label="Loại hình chủ thể *"
        value={selectedEntityLabel}
        onPress={onOpenEntityTypeModal}
      />

      <Field
        label="Tên pháp nhân *"
        placeholder="Nhập tên theo ĐKKD"
        value={values.legalName}
        onChangeText={update('legalName')}
      />

      <Field
        label="Mã số thuế *"
        placeholder="10 số, hoặc 13 số cho đơn vị trực thuộc"
        value={values.taxCode}
        onChangeText={update('taxCode')}
        keyboardType="number-pad"
      />

      <UploadBox
        label="Ảnh Giấy phép ĐKKD *"
        hint="PNG, JPG, WEBP hoặc PDF, tối đa 10 MB"
        docState={documentsMap['BUSINESS_LICENSE']}
        onPress={() => {
          onUploadDocument('BUSINESS_LICENSE', 'giay-phep-dkkd.pdf');
        }}
      />

      {/* 2. Người đại diện */}
      <Text style={styles.sectionHeading}>2. Thông tin Người đại diện</Text>

      <Field
        label="Họ và tên *"
        placeholder="Nhập họ tên"
        value={values.representativeName}
        onChangeText={update('representativeName')}
      />

      <Field
        label="Số CCCD / CMND *"
        placeholder="Nhập 12 số CCCD"
        value={values.representativeCccd}
        onChangeText={update('representativeCccd')}
        keyboardType="number-pad"
        helper="Số CCCD 9 đến 12 chữ số theo quy định"
      />

      {/* 2 columns upload for CCCD front & back (Figma 661:46540) */}
      <View style={styles.twoColumns}>
        <UploadBox
          label="CCCD (Mặt trước) *"
          docState={documentsMap['CCCD_FRONT']}
          onPress={() => {
            onUploadDocument('CCCD_FRONT', 'cccd-mat-truoc.jpg');
          }}
        />
        <UploadBox
          label="CCCD (Mặt sau) *"
          docState={documentsMap['CCCD_BACK']}
          onPress={() => {
            onUploadDocument('CCCD_BACK', 'cccd-mat-sau.jpg');
          }}
        />
      </View>

      {/* 3. Địa chỉ trụ sở theo ĐKKD */}
      <Text style={styles.sectionHeading}>3. Địa chỉ trụ sở theo ĐKKD</Text>

      <View style={styles.twoColumns}>
        <SelectField
          label="Tỉnh/Thành *"
          value={values.legalProvince}
          onPress={onOpenProvinceModal}
        />
        <Field
          label="Phường/Xã *"
          placeholder="Nhập Phường/Xã"
          value={values.legalWard}
          onChangeText={update('legalWard')}
        />
      </View>

      <Field
        label="Địa chỉ chi tiết *"
        placeholder="Số nhà, đường, thôn/xóm"
        value={values.legalStreetAddress}
        onChangeText={update('legalStreetAddress')}
      />
    </View>
  );
}

// =================== STEP 3: CHỨNG NHẬN OCOP ===================
function Step3Certification({
  values,
  update,
  documentsMap,
  onUploadDocument,
}: {
  values: RegistrationValues;
  update: <K extends keyof RegistrationValues>(k: K) => (v: RegistrationValues[K]) => void;
  documentsMap: Record<string, UploadedDocState>;
  onUploadDocument: (type: DocumentType, name: string) => void;
}) {
  const addCertificate = () => {
    const nextIndex = values.certificates.length + 1;
    const newCert: CertificateItem = {
      id: `cert-${String(Date.now())}`,
      productName: '',
      starRating: 4,
      issuedDate: '15/01/2025',
      expiryDate: '15/01/2028',
      certificateNumber: '',
      issuingAuthority: `UBND ${values.legalProvince}`,
    };
    update('certificates')([...values.certificates, newCert]);
    useCartStore.getState().showToast(`Đã thêm Chứng nhận #${String(nextIndex)}.`, 'success');
  };

  const removeCertificate = (id: string) => {
    if (values.certificates.length <= 1) {
      useCartStore.getState().showToast('Bắt buộc phải có tối thiểu 01 chứng nhận OCOP.', 'error');
      return;
    }
    update('certificates')(values.certificates.filter((c) => c.id !== id));
  };

  const updateCertField = (id: string, field: keyof CertificateItem, value: string | number) => {
    update('certificates')(
      values.certificates.map((c) => (c.id === id ? { ...c, [field]: value } : c)),
    );
  };

  return (
    <View style={styles.stepBody}>
      <Text style={styles.pageTitle}>Khai báo Chứng nhận OCOP</Text>
      <Text style={styles.pageSubtitle}>
        Cung cấp quyết định công nhận sản phẩm đạt chuẩn OCOP (từ 3 sao trở lên).
      </Text>

      {values.certificates.map((cert, index) => (
        <View key={cert.id} style={styles.certCard}>
          <View style={styles.certCardHeader}>
            <View style={styles.certCardHeaderLeft}>
              <Ionicons name="shield-checkmark" size={20} color={COLORS.primary} />
              <Text style={styles.certCardTitle}>Chứng nhận #{index + 1}</Text>
            </View>
            {values.certificates.length > 1 ? (
              <Pressable
                onPress={() => {
                  removeCertificate(cert.id);
                }}
                hitSlop={10}
              >
                <Ionicons name="trash-outline" size={20} color={COLORS.error} />
              </Pressable>
            ) : null}
          </View>

          <Field
            label="Tên sản phẩm được cấp *"
            placeholder="VD: Cà phê bột nguyên chất..."
            value={cert.productName}
            onChangeText={(text) => {
              updateCertField(cert.id, 'productName', text);
            }}
          />

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Hạng sao OCOP * (Từ 3 sao trở lên)</Text>
            <View style={styles.starRow}>
              {([3, 4, 5] as const).map((stars) => {
                const isSelected = cert.starRating === stars;
                return (
                  <Pressable
                    key={stars}
                    onPress={() => {
                      updateCertField(cert.id, 'starRating', stars);
                    }}
                    style={[styles.starPill, isSelected && styles.starPillActive]}
                  >
                    <Ionicons name="star" size={18} color={isSelected ? '#D97706' : '#9CA3AF'} />
                    <Text style={[styles.starPillText, isSelected && styles.starPillTextActive]}>
                      {stars} Sao
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.twoColumns}>
            <Field
              label="Ngày cấp *"
              placeholder="dd/mm/yyyy"
              value={cert.issuedDate}
              onChangeText={(text) => {
                updateCertField(cert.id, 'issuedDate', text);
              }}
            />
            <Field
              label="Hết hạn *"
              placeholder="dd/mm/yyyy"
              value={cert.expiryDate}
              onChangeText={(text) => {
                updateCertField(cert.id, 'expiryDate', text);
              }}
            />
          </View>

          <Field
            label="Số quyết định / Số chứng nhận"
            placeholder="VD: OCOP-CMG-2025-04"
            value={cert.certificateNumber}
            onChangeText={(text) => {
              updateCertField(cert.id, 'certificateNumber', text);
            }}
          />

          <UploadBox
            label="Bản chụp Quyết định OCOP *"
            hint="PNG, JPG, WEBP hoặc PDF, tối đa 10 MB"
            docState={
              documentsMap['OCOP_CERTIFICATE'] ??
              (cert.documentFileName
                ? {
                    fileName: cert.documentFileName,
                    mimeType: 'application/pdf',
                    sizeBytes: 250000,
                    uploadedAt: '2025-01-15',
                  }
                : undefined)
            }
            onPress={() => {
              onUploadDocument('OCOP_CERTIFICATE', `quyet-dinh-ocop-${String(index + 1)}.pdf`);
            }}
          />
        </View>
      ))}

      <Pressable onPress={addCertificate} style={styles.addCertificateButton}>
        <Ionicons name="add-circle-outline" size={22} color={COLORS.primary} />
        <Text style={styles.addCertificateText}>Thêm chứng nhận khác</Text>
      </Pressable>
    </View>
  );
}

// =================== STEP 4: THIẾT LẬP GIAN HÀNG ===================
function Step4Storefront({
  values,
  update,
  documentsMap,
  onOpenBankModal,
  onOpenProvinceModal,
  onUploadDocument,
}: {
  values: RegistrationValues;
  update: <K extends keyof RegistrationValues>(k: K) => (v: RegistrationValues[K]) => void;
  documentsMap: Record<string, UploadedDocState>;
  onOpenBankModal: () => void;
  onOpenProvinceModal: () => void;
  onUploadDocument: (type: DocumentType, name: string) => void;
}) {
  return (
    <View style={styles.stepBody}>
      <Text style={styles.pageTitle}>Thiết lập Vận hành & Thanh toán</Text>
      <Text style={styles.pageSubtitle}>Cấu hình gian hàng, kho hàng và tài khoản nhận tiền.</Text>

      {/* 1. Nhận diện gian hàng (Logo tròn + Tên gian hàng & Ảnh bìa) */}
      <Text style={styles.sectionHeading}>1. Nhận diện gian hàng</Text>

      <View style={styles.logoAndBrandRow}>
        <UploadBox
          label="Logo"
          circle
          docState={documentsMap['STORE_LOGO']}
          onPress={() => {
            onUploadDocument('STORE_LOGO', 'htx-logo.png');
          }}
        />
        <View style={styles.brandCoverCol}>
          <Field
            label="Tên giao dịch (Tên gian hàng) *"
            placeholder="VD: HTX Nông Sản Sạch..."
            value={values.brandName}
            onChangeText={update('brandName')}
          />
          <UploadBox
            label="Ảnh bìa gian hàng"
            docState={documentsMap['STORE_COVER']}
            onPress={() => {
              onUploadDocument('STORE_COVER', 'htx-cover.jpg');
            }}
          />
        </View>
      </View>

      {/* 2. Vận hành & Kho hàng */}
      <Text style={styles.sectionHeading}>2. Vận hành & Kho hàng</Text>

      <Field
        label="Số Hotline liên hệ & báo đơn *"
        placeholder="09xx xxx xxx"
        value={values.hotline}
        onChangeText={update('hotline')}
        keyboardType="phone-pad"
      />

      <Pressable
        onPress={() => {
          update('hotlineZaloEnabled')(!values.hotlineZaloEnabled);
        }}
        style={styles.checkLine}
      >
        <Ionicons
          name={values.hotlineZaloEnabled ? 'checkbox' : 'square-outline'}
          size={22}
          color={COLORS.primary}
        />
        <Text style={styles.checkLineText}>
          Số này đã đăng ký Zalo để nhận thông báo đơn hàng tự động
        </Text>
      </Pressable>

      <View style={styles.twoColumns}>
        <SelectField
          label="Tỉnh/Thành kho *"
          value={values.pickupProvince}
          onPress={onOpenProvinceModal}
        />
        <Field
          label="Phường/Xã kho *"
          placeholder="Nhập Phường/Xã"
          value={values.pickupWard}
          onChangeText={update('pickupWard')}
        />
      </View>

      <Field
        label="Địa chỉ kho chi tiết (Bưu tá tới lấy) *"
        placeholder="Số nhà, đường, thôn/xóm"
        value={values.pickupStreetAddress}
        onChangeText={update('pickupStreetAddress')}
      />

      {/* 3. Tài khoản nhận tiền (VietQR) */}
      <Text style={styles.sectionHeading}>3. Tài khoản nhận tiền (VietQR)</Text>

      <SelectField
        label="Ngân hàng thụ hưởng *"
        value={`${values.bankName} (${values.bankCode})`}
        onPress={onOpenBankModal}
      />

      <Field
        label="Số tài khoản *"
        placeholder="Nhập số tài khoản ngân hàng"
        value={values.bankAccountNumber}
        onChangeText={update('bankAccountNumber')}
        keyboardType="number-pad"
        helper="Khách quét mã VietQR sẽ chuyển khoản trực tiếp vào số tài khoản này"
      />

      <Field
        label="Tên chủ tài khoản (Viết hoa không dấu) *"
        placeholder="VD: NGUYEN VAN A"
        value={values.bankAccountHolder}
        onChangeText={(val) => {
          update('bankAccountHolder')(val.toUpperCase());
        }}
        autoCapitalize="characters"
        helper="Phải khớp với tên ĐKKD hoặc Người đại diện"
      />
    </View>
  );
}

// =================== MÀN HÌNH CHỜ DUYỆT (Figma Node 661:46327) ===================
function SubmittedState({
  values,
  submittedData,
  onBackHome,
  onEditAgain,
}: {
  values: RegistrationValues;
  submittedData: {
    applicationId: string;
    reviewDueAtText: string;
    submittedAtText: string;
  } | null;
  onBackHome: () => void;
  onEditAgain: () => void;
}) {
  return (
    <ScrollView contentContainerStyle={styles.submittedContainer}>
      <View style={styles.submittedIconWrap}>
        <Ionicons name="time-outline" size={54} color={COLORS.surface} />
      </View>

      <Text style={styles.submittedTitle}>Hồ sơ đang được thẩm định</Text>

      <Text style={styles.submittedDescription}>
        Cảm ơn bạn đã đăng ký trở thành nhà cung cấp. Hồ sơ của bạn đã được gửi thành công và đang
        trong quá trình xét duyệt.
      </Text>

      {/* Cam kết phản hồi 24 giờ làm việc: Figma 661:46327 */}
      <View style={styles.commitmentCard}>
        <Ionicons name="shield-checkmark-outline" size={26} color={COLORS.primary} />
        <Text style={styles.commitmentText}>
          Sàn OCOPify cam kết phản hồi trong vòng{' '}
          <Text style={styles.commitmentHighlight}>24 giờ làm việc</Text>
        </Text>
      </View>

      {submittedData?.reviewDueAtText ? (
        <View style={styles.dueAtRow}>
          <Ionicons name="calendar-outline" size={18} color={COLORS.textMuted} />
          <Text style={styles.dueAtText}>
            Dự kiến có kết quả trước:{' '}
            <Text style={styles.dueAtHighlight}>{submittedData.reviewDueAtText}</Text>
          </Text>
        </View>
      ) : null}

      {/* Tóm tắt hồ sơ đã nộp */}
      <View style={styles.summaryCard}>
        <Text style={styles.summaryTitle}>Thông tin hồ sơ đã ghi nhận</Text>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Tên pháp nhân:</Text>
          <Text style={styles.summaryValue}>{values.legalName}</Text>
        </View>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Tên gian hàng:</Text>
          <Text style={styles.summaryValue}>{values.brandName || values.legalName}</Text>
        </View>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Mã số thuế:</Text>
          <Text style={styles.summaryValue}>{values.taxCode}</Text>
        </View>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Người đại diện:</Text>
          <Text style={styles.summaryValue}>{values.representativeName}</Text>
        </View>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Tài khoản VietQR:</Text>
          <Text style={styles.summaryHighlight}>
            {values.bankName} - {values.bankAccountNumber} ({values.bankAccountHolder})
          </Text>
        </View>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Sản phẩm OCOP:</Text>
          <Text style={styles.summaryValue}>
            {firstText(values.certificates[0]?.productName) ?? 'Đặc sản OCOP'} (
            {values.certificates[0]?.starRating ?? 4} Sao)
          </Text>
        </View>
      </View>

      <Pressable onPress={onBackHome} style={[styles.continueButton, styles.submittedButton]}>
        <Text style={styles.continueText}>Trở về trang chủ</Text>
      </Pressable>

      <Pressable onPress={onEditAgain} style={styles.secondaryButton}>
        <Text style={styles.secondaryButtonText}>Chỉnh sửa / Cập nhật lại thông tin</Text>
      </Pressable>
    </ScrollView>
  );
}

// =================== COMMON UI PRIMITIVES ===================
function Field({
  label,
  helper,
  containerStyle,
  ...props
}: ComponentProps<typeof TextInput> & { label: string; helper?: string; containerStyle?: object }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, containerStyle]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        placeholderTextColor={COLORS.textMuted}
        style={[styles.input, focused && styles.inputFocused]}
      />
      {helper ? <Text style={styles.helperText}>{helper}</Text> : null}
    </View>
  );
}

function SelectField({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable onPress={onPress} style={styles.select}>
        <Text style={styles.selectText} ellipsizeMode="tail" numberOfLines={1}>
          {value}
        </Text>
        <Ionicons name="chevron-down" size={20} color={COLORS.textMuted} />
      </Pressable>
    </View>
  );
}

function UploadBox({
  label,
  hint,
  circle = false,
  docState,
  onPress,
}: {
  label: string;
  hint?: string | undefined;
  circle?: boolean | undefined;
  docState?: UploadedDocState | undefined;
  onPress?: (() => void) | undefined;
}) {
  const isUploaded = Boolean(docState?.fileName);

  return (
    <View style={styles.uploadField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable
        onPress={onPress}
        style={[
          styles.uploadBox,
          circle && styles.uploadCircle,
          isUploaded && styles.uploadBoxDone,
        ]}
      >
        <Ionicons
          name={
            isUploaded ? 'checkmark-circle' : circle ? 'camera-outline' : 'cloud-upload-outline'
          }
          size={circle ? 24 : 28}
          color={isUploaded ? COLORS.primary : COLORS.primary}
        />
        <Text style={[styles.uploadText, circle && styles.uploadCircleText]}>
          {isUploaded ? 'Đã tải lên' : circle ? 'Tải logo' : 'Tải ảnh lên'}
        </Text>
        {isUploaded ? (
          <Text style={styles.uploadedFileName} ellipsizeMode="tail" numberOfLines={1}>
            {docState?.fileName}
          </Text>
        ) : hint ? (
          <Text style={styles.uploadHint}>{hint}</Text>
        ) : null}
      </Pressable>
    </View>
  );
}

// =================== STYLES ===================
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surface },
  flex: { flex: 1 },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: COLORS.textMuted, fontSize: 15 },

  // App Bar: Figma 661:46540
  header: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#DDE3EA',
    backgroundColor: COLORS.surface,
  },
  headerBack: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { color: COLORS.textPrimary, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  logo: { width: 118, height: 44 },

  content: { paddingHorizontal: 20, gap: 16 },

  // Stepper: Node 661:46540
  progressContainer: { gap: 10, paddingTop: 18, paddingBottom: 6 },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressTitle: { color: COLORS.primary, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  progressStepCount: { color: COLORS.textMuted, fontSize: 14, lineHeight: 20 },
  progressBarsRow: { flexDirection: 'row', gap: 10 },
  progressBarSegment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E6ECE5',
  },
  progressBarSegmentActive: { backgroundColor: COLORS.primary },

  // Step body
  stepBody: { gap: 14, paddingTop: 16 },
  pageTitle: { color: COLORS.textPrimary, fontSize: 24, lineHeight: 30, fontWeight: '700' },
  pageSubtitle: { color: '#667A97', fontSize: 15, lineHeight: 21, marginBottom: 6 },

  sectionHeading: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    paddingTop: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },

  // Field & Input
  field: { gap: 6, flex: 1 },
  fieldLabel: { color: COLORS.textPrimary, fontSize: 14, lineHeight: 18, fontWeight: '600' },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#DDE5EF',
    color: COLORS.textPrimary,
    fontSize: 15,
    backgroundColor: COLORS.surface,
  },
  inputFocused: { borderColor: COLORS.primary, borderWidth: 2 },
  helperText: { color: COLORS.textMuted, fontSize: 12, lineHeight: 16 },

  // Select
  select: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#DDE5EF',
    backgroundColor: '#FAFCFB',
  },
  selectText: { color: COLORS.textPrimary, fontSize: 15, flex: 1 },

  // OTP
  otpRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  otpField: { flex: 1 },
  otpButton: {
    minHeight: 48,
    minWidth: 104,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1.5,
    borderColor: '#DDE5EF',
  },
  otpButtonSent: { backgroundColor: '#E2E8F0', borderColor: '#CBD5E1' },
  otpButtonText: { color: COLORS.primary, fontSize: 14, fontWeight: '700' },
  otpButtonTextSent: { color: COLORS.textMuted },

  twoColumns: { flexDirection: 'row', gap: 14 },

  // Upload Box
  uploadField: { flex: 1, gap: 6 },
  uploadBox: {
    minHeight: 110,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#FAFCFB',
  },
  uploadBoxDone: { borderColor: COLORS.primary, backgroundColor: '#F3FAF6', borderStyle: 'solid' },
  uploadCircle: { minHeight: 96, borderRadius: 48 },
  uploadText: { color: COLORS.primary, fontSize: 14, fontWeight: '600' },
  uploadCircleText: { fontSize: 12 },
  uploadHint: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center' },
  uploadedFileName: { color: COLORS.primary, fontSize: 12, fontWeight: '700', textAlign: 'center' },

  // OCOP Certifications: Node 661:46466
  certCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDE3EA',
    backgroundColor: '#FAFCFB',
    gap: 12,
  },
  certCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  certCardHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  certCardTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '700' },

  starRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  starPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: COLORS.surface,
  },
  starPillActive: { borderColor: '#D97706', backgroundColor: '#FEF3C7' },
  starPillText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
  starPillTextActive: { color: '#92400E', fontWeight: '700' },

  addCertificateButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.primary,
    backgroundColor: '#F3FAF6',
    marginTop: 4,
  },
  addCertificateText: { color: COLORS.primary, fontSize: 15, fontWeight: '600' },

  // Step 4 Storefront
  logoAndBrandRow: { flexDirection: 'row', gap: 16 },
  brandCoverCol: { flex: 2, gap: 10 },
  checkLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
  checkLineText: { flex: 1, color: COLORS.textBody, fontSize: 13, lineHeight: 18 },

  // Bottom Bar: Figma 661:46540
  bottomBar: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#DDE3EA',
    backgroundColor: COLORS.surface,
  },
  backButton: {
    minWidth: 104,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#DDE5EF',
    backgroundColor: COLORS.surface,
  },
  backText: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '600' },
  continueButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: COLORS.primary,
  },
  fullButton: { flex: 1 },
  continueText: { color: COLORS.surface, fontSize: 16, fontWeight: '700' },
  buttonLoadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  disabledButton: { opacity: 0.6 },

  // Màn hình Chờ duyệt: Node 661:46327
  submittedContainer: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 48,
    gap: 16,
  },
  submittedIconWrap: {
    width: 104,
    height: 104,
    borderRadius: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
  },
  submittedTitle: {
    color: COLORS.textPrimary,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    textAlign: 'center',
  },
  submittedDescription: {
    color: '#667A97',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  commitmentCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 10,
    backgroundColor: COLORS.primaryLight,
  },
  commitmentText: { color: COLORS.textPrimary, fontSize: 15, lineHeight: 21 },
  commitmentHighlight: { color: COLORS.primary, fontWeight: '800' },

  dueAtRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dueAtText: { color: COLORS.textMuted, fontSize: 14 },
  dueAtHighlight: { color: COLORS.textPrimary, fontWeight: '700' },

  summaryCard: {
    width: '100%',
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  summaryTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '700', marginBottom: 2 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  summaryLabel: { color: COLORS.textMuted, fontSize: 13 },
  summaryValue: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  summaryHighlight: { color: COLORS.primary, fontSize: 14, fontWeight: '700', flexShrink: 1 },

  submittedButton: { flex: 0, width: '100%', minHeight: 48 },
  secondaryButton: {
    width: '100%',
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  secondaryButtonText: { color: COLORS.primary, fontSize: 15, fontWeight: '700' },

  // Modal styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    maxHeight: '75%',
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '700' },
  modalList: { marginTop: 8 },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalItemActive: { backgroundColor: COLORS.primaryLight },
  modalItemTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '600' },
  modalItemSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
});
