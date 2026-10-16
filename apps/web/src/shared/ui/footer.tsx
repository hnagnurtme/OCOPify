import { Mail, MapPin, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { OcopifyLogo } from '@/shared/ui/logo';

export function StorefrontFooter() {
  const { t } = useTranslation('home');

  return (
    <footer className="border-border text-foreground-secondary border-t bg-white">
      {/* 4-column Container matching Figma 185:3608 / 264:9814 */}
      <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          {/* Cột 1: Brand & Contact matching Figma 59:2843 */}
          <div className="flex flex-col">
            <OcopifyLogo variant="full" size="md" />
            <p className="text-muted-foreground text-label mt-4 leading-relaxed">
              {t('footer.brandDescription')}
            </p>

            <div className="text-label text-foreground-secondary mt-6 flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <Phone className="text-primary size-4 shrink-0" />
                <span>{t('footer.hotline')}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="text-primary size-4 shrink-0" />
                <span>{t('footer.email')}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="text-primary size-4 shrink-0" />
                <span>{t('footer.address')}</span>
              </div>
            </div>
          </div>

          {/* Cột 2: Hỗ trợ khách hàng matching Figma 59:2866 */}
          <div>
            <h4 className="text-foreground text-body font-bold">{t('footer.supportHeading')}</h4>
            <ul className="text-muted-foreground text-label mt-4 space-y-2.5">
              <li>
                <Link to="/help" className="hover:text-primary transition-colors">
                  {t('footer.helpFaq')}
                </Link>
              </li>
              <li>
                <Link to="/orders/tracking" className="hover:text-primary transition-colors">
                  {t('footer.orderTracking')}
                </Link>
              </li>
              <li>
                <Link to="/policies/returns" className="hover:text-primary transition-colors">
                  {t('footer.returnsPolicy')}
                </Link>
              </li>
              <li>
                <Link to="/policies/quality" className="hover:text-primary transition-colors">
                  {t('footer.qualityCommitment')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Cột 3: Về OCOPify matching Figma 59:2880 */}
          <div>
            <h4 className="text-foreground text-body font-bold">{t('footer.aboutHeading')}</h4>
            <ul className="text-muted-foreground text-label mt-4 space-y-2.5">
              <li>
                <Link to="/about" className="hover:text-primary transition-colors">
                  {t('footer.aboutProgram')}
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-primary transition-colors">
                  {t('footer.terms')}
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-primary transition-colors">
                  {t('footer.privacy')}
                </Link>
              </li>
              <li>
                <Link to="/news" className="hover:text-primary transition-colors">
                  {t('footer.news')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Cột 4: Hợp tác & Chứng nhận thanh toán matching Figma 59:2894 */}
          <div>
            <h4 className="text-foreground text-body font-bold">
              {t('footer.cooperationHeading')}
            </h4>
            <ul className="text-muted-foreground text-label mt-4 space-y-2.5">
              <li>
                <Link to="/vendor/register" className="hover:text-primary transition-colors">
                  {t('footer.vendorRegister')}
                </Link>
              </li>
              <li>
                <Link to="/ocop-standards" className="hover:text-primary transition-colors">
                  {t('footer.ocopStandards')}
                </Link>
              </li>
            </ul>

            <div className="mt-6">
              <h5 className="text-foreground text-[11px] font-bold uppercase tracking-wider">
                {t('footer.certificationsHeading')}
              </h5>

              {/* Logo Bộ Công Thương và Đối tác thanh toán ZaloPay, MoMo, VNPay, Visa, Mastercard, JCB từ Figma */}
              <div className="mt-3">
                <img
                  src="/footer-certifications-payments.png"
                  alt={t('footer.certificationsAlt')}
                  className="w-full max-w-[280px] object-contain"
                  loading="lazy"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar matching Figma */}
        <div className="border-border/60 text-muted-foreground text-label mt-10 border-t pt-6 text-center">
          <p>{t('footer.copyright')}</p>
        </div>
      </div>
    </footer>
  );
}
