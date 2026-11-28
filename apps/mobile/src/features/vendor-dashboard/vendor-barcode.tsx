import { View } from 'react-native';

import { COLORS } from '@/shared/ui/tokens';

export function VendorBarcode({ value }: { value: string }): React.JSX.Element {
  const bars = Array.from(value).flatMap((character, index) => {
    const code = character.charCodeAt(0) + index;
    return [1, 2, 3, 4].map((step) => ({
      key: `${String(index)}-${String(step)}`,
      width: ((code * step) % 3) + 1,
      dark: (code + step) % 2 === 0,
    }));
  });
  return (
    <View
      accessibilityLabel={`Mã vạch vận đơn ${value}`}
      style={{
        flexDirection: 'row',
        alignItems: 'stretch',
        justifyContent: 'center',
        height: 96,
        gap: 1,
        backgroundColor: COLORS.surface,
        padding: 12,
      }}
    >
      {bars.map((bar) => (
        <View
          key={bar.key}
          style={{ width: bar.width, backgroundColor: bar.dark ? COLORS.text : COLORS.surface }}
        />
      ))}
    </View>
  );
}
