import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getResponsiveLayout } from '@/shared/hooks/responsive-layout';

export function useResponsiveLayout(gap = 8) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return {
    ...getResponsiveLayout(width, fontScale, insets.left, insets.right, gap),
    fontScale,
    height,
    insets,
  };
}
