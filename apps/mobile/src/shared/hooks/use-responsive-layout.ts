import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EdgeInsets } from 'react-native-safe-area-context';

import type { ResponsiveLayout } from '@/shared/hooks/responsive-layout';
import { getResponsiveLayout } from '@/shared/hooks/responsive-layout';

export interface ResponsiveLayoutWithWindow extends ResponsiveLayout {
  fontScale: number;
  height: number;
  insets: EdgeInsets;
}

export function useResponsiveLayout(gap = 8): ResponsiveLayoutWithWindow {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return {
    ...getResponsiveLayout(width, fontScale, insets.left, insets.right, gap),
    fontScale,
    height,
    insets,
  };
}
