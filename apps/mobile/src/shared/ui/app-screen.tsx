import type { ComponentProps } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS } from './tokens';

export interface AppScreenProps {
  style?: ComponentProps<typeof SafeAreaView>['style'] | undefined;
  children: React.ReactNode;
}

export function AppScreen({ style, children }: AppScreenProps) {
  return (
    <SafeAreaView style={[{ backgroundColor: COLORS.background, flex: 1 }, style]}>
      {children}
    </SafeAreaView>
  );
}
