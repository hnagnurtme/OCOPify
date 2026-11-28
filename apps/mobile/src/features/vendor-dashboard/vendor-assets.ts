import type { ImageSourcePropType } from 'react-native';

export const VENDOR_ASSETS: Record<
  'logo' | 'bell' | 'warning' | 'search' | 'filters',
  ImageSourcePropType
> = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
  logo: require('../../../assets/images/vendor/logo.png') as ImageSourcePropType,
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
  bell: require('../../../assets/images/vendor/bell.png') as ImageSourcePropType,
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
  warning: require('../../../assets/images/vendor/warning.png') as ImageSourcePropType,
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
  search: require('../../../assets/images/vendor/search.png') as ImageSourcePropType,
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
  filters: require('../../../assets/images/vendor/filters.png') as ImageSourcePropType,
};
