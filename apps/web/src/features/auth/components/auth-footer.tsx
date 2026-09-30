import { MapPin, Phone, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { HeaderBrand } from './header-brand';

export function AuthFooter() {
  const { t } = useTranslation('auth');

  return (
    <footer className="border-border bg-card text-foreground w-full border-t">
      <div className="mx-auto max-w-7xl px-6 py-12 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Cột 1: Thông tin thương hiệu & liên hệ */}
          <div className="flex flex-col gap-3">
            <HeaderBrand />
            <p className="text-muted-foreground text-xs leading-relaxed">{t('footer.slogan')}</p>
            <div className="text-muted-foreground mt-2 flex flex-col gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Phone className="text-primary h-3.5 w-3.5 shrink-0" />
                <span>{t('footer.hotline')}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="text-primary h-3.5 w-3.5 shrink-0" />
                <span>{t('footer.email')}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="text-primary h-3.5 w-3.5 shrink-0" />
                <span>{t('footer.address')}</span>
              </div>
            </div>
          </div>

          {/* Cột 2: Hỗ trợ khách hàng */}
          <div>
            <h4 className="text-foreground text-sm font-bold uppercase tracking-wider">
              {t('footer.customerSupport')}
            </h4>
            <ul className="text-muted-foreground mt-3 space-y-2 text-xs">
              <li>
                <a href="#faq" className="hover:text-primary transition-colors">
                  {t('footer.faq')}
                </a>
              </li>
              <li>
                <a href="#tracking" className="hover:text-primary transition-colors">
                  {t('footer.orderTracking')}
                </a>
              </li>
              <li>
                <a href="#return" className="hover:text-primary transition-colors">
                  {t('footer.returnPolicy')}
                </a>
              </li>
              <li>
                <a href="#delivery" className="hover:text-primary transition-colors">
                  {t('footer.deliveryMethods')}
                </a>
              </li>
              <li>
                <a href="#cert" className="hover:text-primary transition-colors">
                  {t('footer.certifications')}
                </a>
              </li>
            </ul>
          </div>

          {/* Cột 3: Về OCOPify */}
          <div>
            <h4 className="text-foreground text-sm font-bold uppercase tracking-wider">
              {t('footer.aboutOcopify')}
            </h4>
            <ul className="text-muted-foreground mt-3 space-y-2 text-xs">
              <li>
                <a href="#about" className="hover:text-primary transition-colors">
                  {t('footer.ocopIntro')}
                </a>
              </li>
              <li>
                <a href="#terms" className="hover:text-primary transition-colors">
                  {t('footer.terms')}
                </a>
              </li>
              <li>
                <a href="#privacy" className="hover:text-primary transition-colors">
                  {t('footer.privacy')}
                </a>
              </li>
              <li>
                <a href="#news" className="hover:text-primary transition-colors">
                  {t('footer.news')}
                </a>
              </li>
            </ul>
          </div>

          {/* Cột 4: Hợp tác & Chứng nhận & Thanh toán */}
          <div>
            <h4 className="text-foreground text-sm font-bold uppercase tracking-wider">
              {t('footer.cooperation')}
            </h4>
            <ul className="text-muted-foreground mt-3 space-y-2 text-xs">
              <li>
                <a href="#vendor-register" className="hover:text-primary transition-colors">
                  {t('footer.vendorRegister')}
                </a>
              </li>
              <li>
                <a href="#audit-process" className="hover:text-primary transition-colors">
                  {t('footer.starAuditProcess')}
                </a>
              </li>
            </ul>

            <div className="mt-5">
              <span className="text-foreground block text-[11px] font-bold uppercase tracking-wider">
                {t('footer.certPaymentHeading')}
              </span>
              <div className="mt-3">
                <img
                  src="/images/payment_cert_all.png"
                  alt="Chứng nhận Bộ Công Thương & Cổng thanh toán Visa, Mastercard, JCB, MoMo, ZaloPay, VNPay"
                  className="w-full max-w-[280px] object-contain"
                  width={280}
                  height={68}
                  loading="lazy"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="border-border text-muted-foreground mt-10 border-t pt-6 text-center text-xs">
          {t('footer.copyright', { year: new Date().getFullYear() })}
        </div>
      </div>
    </footer>
  );
}
