import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function HeroSection() {
  const { t } = useTranslation('home');

  return (
    <section className="border-border/40 w-full border-b">
      {/* 50/50 Split Grid matching Figma 53:399 with balanced 420px desktop height */}
      <div className="grid w-full grid-cols-1 lg:h-[420px] lg:grid-cols-2">
        {/* Phần 1 (Trái 50%): Khối Mint Editorial & Giá trị OCOP */}
        <div className="flex flex-col justify-center bg-[#DAE6DC] px-6 py-8 sm:px-10 lg:px-12 xl:px-16">
          <div className="w-full max-w-xl">
            {/* Top Badge matching Figma */}
            <div className="text-primary shadow-2xs border-border/40 inline-flex w-fit items-center gap-1.5 rounded-full border bg-white px-3.5 py-1 text-xs font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>{t('hero.topBadge')}</span>
            </div>

            {/* Heading matching Figma typography */}
            <h1 className="text-foreground mt-3.5 text-2xl font-black leading-tight tracking-tight sm:text-3xl lg:text-[34px]">
              {t('hero.titleLine1')}
              <br />
              <span>{t('hero.titleLine2')}</span>
            </h1>

            {/* Subtitle */}
            <p className="mt-2.5 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">
              {t('hero.subtitle')}
            </p>

            {/* 3 Checkpoint Pillars matching Figma */}
            <div className="text-primary mt-4 flex flex-wrap items-center gap-3.5 text-xs font-semibold">
              <div className="flex items-center gap-1">
                <Check className="h-3.5 w-3.5 stroke-[3] text-emerald-600" />
                <span>{t('hero.checkPillar1')}</span>
              </div>
              <div className="flex items-center gap-1">
                <Check className="h-3.5 w-3.5 stroke-[3] text-emerald-600" />
                <span>{t('hero.checkPillar2')}</span>
              </div>
              <div className="flex items-center gap-1">
                <Check className="h-3.5 w-3.5 stroke-[3] text-emerald-600" />
                <span>{t('hero.checkPillar3')}</span>
              </div>
            </div>

            {/* Action Buttons matching Figma 53:429 */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                to="/catalog"
                className="bg-primary shadow-xs hover:bg-primary-hover inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-all hover:gap-3"
              >
                <span>{t('hero.ctaExplore')}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                to="/ocop-standards"
                className="border-border text-foreground shadow-2xs inline-flex items-center rounded-xl border bg-white px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-slate-50"
              >
                {t('hero.ctaStandards')}
              </Link>
            </div>
          </div>
        </div>

        {/* Phần 2 (Phải 50%): Ảnh tĩnh Figma 184:1906 (Nông dân thu hoạch đồi chè nón lá) */}
        <div className="relative min-h-[280px] w-full overflow-hidden bg-slate-100 lg:min-h-full">
          <img
            src="/hero-tea-farm.png"
            alt={t('hero.imageAlt')}
            className="h-full w-full object-cover"
            loading="eager"
          />
        </div>
      </div>
    </section>
  );
}
