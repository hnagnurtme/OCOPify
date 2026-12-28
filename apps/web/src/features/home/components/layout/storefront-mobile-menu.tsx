import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

interface StorefrontMobileMenuProps {
  categories: readonly { id: string; slug: string; name: string }[];
  regions: readonly { code: string; name: string }[];
  isVendor: boolean;
  onClose: () => void;
}

interface MenuLink {
  to: string;
  label: string;
}

/**
 * The storefront menu below `xl`, where the one-line nav does not fit. It opens
 * under the header rather than in `Drawer`: the header's `backdrop-blur` makes
 * it the containing block of any `fixed` child (DR-0065).
 */
export function StorefrontMobileMenu({
  categories,
  regions,
  isVendor,
  onClose,
}: StorefrontMobileMenuProps) {
  const { t } = useTranslation('home');

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const mainLinks: MenuLink[] = [
    { to: '/', label: t('header.home') },
    { to: '/map', label: t('header.map') },
    { to: '/catalog?flashSale=true', label: t('header.deals') },
    { to: '/stories', label: t('header.stories') },
    ...(isVendor ? [{ to: '/vendor', label: t('header.vendorPortal') }] : []),
  ];

  const groups: { title: string; links: MenuLink[] }[] = [
    {
      title: t('header.categories'),
      links: [
        ...categories.map((category) => ({
          to: `/catalog?category=${category.slug}`,
          label: category.name,
        })),
        { to: '/catalog', label: t('header.viewAllCategories') },
      ],
    },
    {
      title: t('header.ocop'),
      links: [
        { to: '/catalog?star=5', label: 'OCOP 5 Sao Quốc Gia' },
        { to: '/catalog?star=4', label: 'OCOP 4 Sao Cấp Tỉnh' },
        { to: '/catalog?star=3', label: 'OCOP 3 Sao Địa Phương' },
      ],
    },
    {
      title: t('header.regions'),
      links: regions.map((region) => ({
        to: `/catalog?region=${region.code}`,
        label: region.name,
      })),
    },
  ];

  const renderLink = ({ to, label }: MenuLink) => (
    <li key={to}>
      <Link
        to={to}
        onClick={onClose}
        className="text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-body block px-3 py-2 font-medium transition-colors"
      >
        {label}
      </Link>
    </li>
  );

  return (
    <nav
      aria-label="Menu"
      className="border-border shadow-floating absolute inset-x-0 top-full max-h-[75dvh] overflow-y-auto border-t bg-white px-4 py-3 sm:px-6 xl:hidden"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ul>{mainLinks.map(renderLink)}</ul>
        {groups
          .filter((group) => group.links.length > 0)
          .map((group) => (
            <section key={group.title}>
              <p className="text-caption text-muted-foreground px-3 py-1.5 font-bold uppercase tracking-wider">
                {group.title}
              </p>
              <ul>{group.links.map(renderLink)}</ul>
            </section>
          ))}
      </div>
    </nav>
  );
}
